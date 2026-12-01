# Website watchdog for Anita's Beauty Studio. Runs every 5 minutes from Task Scheduler (task
# "Anitas website monitor", installed by ops\install-monitor-task.ps1, runs as SYSTEM). Can also be
# run by hand: powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\monitor.ps1
#
# Checks: website and tunnel services; the website answers on this PC; the public site and the admin
# login answer through Cloudflare (as visitors see them); last night's backup; free disk space.
# Repairs: starts a stopped service; restarts the website if it stops answering (at most every 15 min).
# Reports: one line per change (and hourly) in logs\monitor.log, and a ping to healthchecks.io
# (HEALTHCHECK_URL in app\.env). healthchecks.io emails when a ping reports a problem, and also when
# pings stop arriving (PC off, internet down), which no script on this PC could report itself.
#
# Maintenance: while E:\anitas-beauty-studio\logs\maintenance.flag exists (less than 2 hours old), no
# repairs are attempted and service checks are skipped. ops\deploy.ps1 creates it automatically;
# create it by hand before stopping the website on purpose (e.g. moving day), and delete it afterwards.
param(
    [switch]$NoRepair,
    [string]$PublicUrl = 'https://anitasbeautystudio.in/',
    [string]$AdminUrl = 'https://admin.anitasbeautystudio.in/admin/login'
)

$ErrorActionPreference = 'Continue'
$root  = 'E:\anitas-beauty-studio'
$app   = "$root\app"
$logs  = "$root\logs"
$log   = "$logs\monitor.log"
$stateFile = "$logs\monitor-state.json"
$flag  = "$logs\maintenance.flag"
$curl  = "$env:SystemRoot\System32\curl.exe"
$now   = Get-Date
New-Item -ItemType Directory -Force $logs | Out-Null

function Get-HttpCode([string]$url, [switch]$Public) {
    $common = @('-s', '-o', 'NUL', '-w', '%{http_code}', '-m', '20', '-A', 'AnitasMonitor/1.0')
    if ($Public) {
        # Cloudflare's DNS first (the router's DNS cache once gave wrong answers), then normal DNS.
        $code = & $curl @common --doh-url https://1.1.1.1/dns-query $url 2>$null
        if ("$code" -ne '200') { $code = & $curl @common $url 2>$null }
    } else {
        $code = & $curl @common $url 2>$null
    }
    return "$code"
}
function Describe([string]$code) { if ($code -eq '000' -or -not $code) { 'no answer' } else { "HTTP $code" } }
function Wait-ServiceState([string]$name, [string]$want, [int]$seconds) {
    foreach ($i in 1..$seconds) { if ((Get-Service $name -ErrorAction SilentlyContinue).Status -eq $want) { return $true }; Start-Sleep -Seconds 1 }
    return $false
}

$state = @{ localFails = 0; lastRestart = '2000-01-01T00:00:00'; status = ''; lastLog = '2000-01-01T00:00:00' }
if (Test-Path $stateFile) {
    try { (Get-Content $stateFile -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $state[$_.Name] = $_.Value } } catch {}
}

$problems = New-Object System.Collections.Generic.List[string]
$actions  = New-Object System.Collections.Generic.List[string]
$maintenance = (Test-Path $flag) -and (($now - (Get-Item $flag).LastWriteTime).TotalHours -lt 2)
$repair = -not $NoRepair -and -not $maintenance

if (-not $maintenance) {
    # 1. Website service
    $svc = Get-Service AnitasStudioApp -ErrorAction SilentlyContinue
    if (-not $svc) { $problems.Add('Website service AnitasStudioApp is not installed') }
    elseif ($svc.Status -ne 'Running') {
        if ($repair) {
            try { Start-Service AnitasStudioApp -ErrorAction Stop; $actions.Add("Started the website service (it was $($svc.Status))"); Start-Sleep -Seconds 25 }
            catch { $problems.Add("Website service is $($svc.Status) and could not be started: $($_.Exception.Message)") }
        } else { $problems.Add("Website service is $($svc.Status)") }
    }

    # 2. The website answers on this PC
    $code = Get-HttpCode 'http://127.0.0.1:8096/'
    if ($code -ne '200') {
        $state.localFails = [int]$state.localFails + 1
        $sinceRestart = ($now - [datetime]$state.lastRestart).TotalMinutes
        if ($repair -and $state.localFails -ge 2 -and $sinceRestart -ge 15) {
            $state.lastRestart = $now.ToString('s')
            sc.exe stop AnitasStudioApp | Out-Null
            if (Wait-ServiceState AnitasStudioApp 'Stopped' 40) {
                sc.exe start AnitasStudioApp | Out-Null
                Start-Sleep -Seconds 30
                $code = Get-HttpCode 'http://127.0.0.1:8096/'
                $actions.Add("Restarted the website service (it had stopped answering); now $(Describe $code)")
            } else { $problems.Add('Website stopped answering and its service did not stop for a restart') }
        }
        if ($code -ne '200') { $problems.Add("Website does not answer on this PC ($(Describe $code))") } else { $state.localFails = 0 }
    } else { $state.localFails = 0 }

    # 3. Tunnel service
    $tun = Get-Service CloudflaredAnitas -ErrorAction SilentlyContinue
    if (-not $tun) { $problems.Add('Tunnel service CloudflaredAnitas is not installed') }
    elseif ($tun.Status -ne 'Running') {
        if ($repair) {
            try { Start-Service CloudflaredAnitas -ErrorAction Stop; $actions.Add("Started the tunnel service (it was $($tun.Status))"); Start-Sleep -Seconds 15 }
            catch { $problems.Add("Tunnel service is $($tun.Status) and could not be started: $($_.Exception.Message)") }
        } else { $problems.Add("Tunnel service is $($tun.Status)") }
    }

    # 4. Public site and admin through Cloudflare (one retry, to ride out a single dropped request)
    foreach ($check in @(@('Public website', $PublicUrl), @('Admin login page', $AdminUrl))) {
        $c = Get-HttpCode $check[1] -Public
        if ($c -ne '200') { Start-Sleep -Seconds 10; $c = Get-HttpCode $check[1] -Public }
        if ($c -ne '200') { $problems.Add("$($check[0]) $($check[1]) gives $(Describe $c)") }
    }
}

# 5. Backups (checked even during maintenance)
$lastOk = Get-Content "$logs\backup.log" -ErrorAction SilentlyContinue | Where-Object { $_ -match '^\S+ \S+\s+OK ' } | Select-Object -Last 1
if (-not $lastOk) { $problems.Add('No successful backup found in logs\backup.log') }
else {
    $okAt = [datetime]::ParseExact(($lastOk.Substring(0, 19)), 'yyyy-MM-dd HH:mm:ss', $null)
    if (($now - $okAt).TotalHours -gt 26) { $problems.Add("Last successful backup was $($okAt.ToString('d MMM HH:mm')) (more than 26 hours ago)") }
}
$failedMarker = 'E:\Backups\anitas-beauty-studio\LAST-BACKUP-FAILED.txt'
if (Test-Path $failedMarker) { $problems.Add("Backup problem: $((Get-Content $failedMarker -Raw).Trim())") }

# 6. Free disk space
foreach ($d in 'C', 'E') {
    $free = (Get-PSDrive $d -ErrorAction SilentlyContinue).Free
    if ($free -ne $null -and $free -lt 2GB) { $problems.Add(("Drive {0}: has only {1:N1} GB free" -f $d, ($free / 1GB))) }
}

# Report
$status = if ($problems.Count) { 'PROBLEM' } elseif ($maintenance) { 'MAINTENANCE' } else { 'OK' }
$details = @($problems) + @($actions)
$line = "{0}  {1,-11} {2}" -f $now.ToString('yyyy-MM-dd HH:mm:ss'), $status, $(if ($details.Count) { $details -join ' | ' } else { 'all checks passed' })
$hourly = ($now - [datetime]$state.lastLog).TotalMinutes -ge 60
if ($status -ne $state.status -or $actions.Count -or $problems.Count -or $hourly) {
    if ((Test-Path $log) -and (Get-Item $log).Length -gt 2MB) { Move-Item $log "$log.old" -Force }
    Add-Content -Path $log -Value $line -Encoding UTF8
    $state.lastLog = $now.ToString('s')
}
$state.status = $status
$state | ConvertTo-Json | Set-Content $stateFile -Encoding UTF8

$envLine = Get-Content "$app\.env" -ErrorAction SilentlyContinue | Where-Object { $_ -match '^HEALTHCHECK_URL=' } | Select-Object -First 1
$pingUrl = if ($envLine) { ($envLine -replace '^HEALTHCHECK_URL=', '').Trim() } else { '' }
if ($pingUrl) {
    $bodyFile = "$logs\monitor-ping.txt"
    Set-Content -Path $bodyFile -Value $(if ($details.Count) { $details -join "`n" } elseif ($maintenance) { 'Maintenance mode' } else { 'All checks passed' }) -Encoding UTF8
    $target = if ($problems.Count) { "$pingUrl/fail" } else { $pingUrl }
    & $curl -s -o NUL -m 15 --retry 3 --data-binary "@$bodyFile" $target 2>$null
}
Write-Output $line
