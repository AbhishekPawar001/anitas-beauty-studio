# Installs the scheduled task "Anitas website monitor": runs ops\monitor.ps1 every 5 minutes as
# SYSTEM (so it can start stopped services, also when nobody is signed in). Run in an elevated
# PowerShell. Safe to re-run.
#
#   install-monitor-task.ps1 -PingUrl https://hc-ping.com/<your-check-uuid>
#     stores the healthchecks.io ping URL as HEALTHCHECK_URL in app\.env (email alerts come from there)
#   install-monitor-task.ps1
#     keeps the URL already in .env (or runs without alerts if there is none)
param([string]$PingUrl)

$ErrorActionPreference = 'Stop'
$name   = 'Anitas website monitor'
$app    = 'E:\anitas-beauty-studio\app'
$script = "$app\ops\monitor.ps1"
$log    = 'E:\anitas-beauty-studio\logs\monitor.log'

if ($PingUrl) {
    $PingUrl = $PingUrl.Trim().TrimEnd('/')
    if ($PingUrl -notmatch '^https://hc-ping\.com/[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)?$') { throw "That doesn't look like a healthchecks.io ping URL: $PingUrl" }
    $envFile = "$app\.env"
    $comment = '# healthchecks.io ping URL used by ops\monitor.ps1 for alerts'
    $lines = @(Get-Content $envFile | Where-Object { $_ -notmatch '^HEALTHCHECK_URL=' -and $_ -ne $comment })
    $lines += $comment, "HEALTHCHECK_URL=$PingUrl"
    [IO.File]::WriteAllText($envFile, ($lines -join "`n") + "`n")   # UTF-8 without BOM, LF line ends
    Write-Output 'Ping URL saved in app\.env'
}

$action    = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" `
                -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$script`""
$trigger   = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5)
$settings  = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
                -ExecutionTimeLimit (New-TimeSpan -Minutes 4) -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force `
    -Description "Every 5 minutes: checks the Anita's Beauty Studio website, tunnel, backups and disk space, repairs simple problems, reports to healthchecks.io. Log: $log" | Out-Null
Write-Output "Task '$name' registered: every 5 minutes, runs as SYSTEM."

# Let this Windows user see and start the task without elevation.
$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$scheduler = New-Object -ComObject Schedule.Service
$scheduler.Connect()
$registered = $scheduler.GetFolder('\').GetTask($name)
$dacl = $registered.GetSecurityDescriptor(4)
if ($dacl -notmatch [regex]::Escape($sid)) { $registered.SetSecurityDescriptor(($dacl -replace '^D:(\w*)', "D:`$1(A;;FRFX;;;$sid)"), 0) }

# Run one check now through Task Scheduler and show the result.
$before = @(Get-Content $log -ErrorAction SilentlyContinue).Count
Start-ScheduledTask -TaskName $name
Write-Output 'Test check started through Task Scheduler...'
foreach ($i in 1..60) {
    Start-Sleep -Seconds 2
    if ((Get-ScheduledTask -TaskName $name).State -ne 'Running' -and @(Get-Content $log -ErrorAction SilentlyContinue).Count -gt $before) { break }
}
Write-Output ("Test check finished with code {0} (0 = success). Result:" -f (Get-ScheduledTaskInfo -TaskName $name).LastTaskResult)
Get-Content $log -Tail 1
$hasUrl = Get-Content "$app\.env" | Where-Object { $_ -match '^HEALTHCHECK_URL=https' }
if ($hasUrl) { Write-Output 'Alerts: on (healthchecks.io). Its dashboard should now show the check as "up".' }
else { Write-Output 'Alerts: OFF. Run again with -PingUrl <your healthchecks.io ping URL> to get email alerts.' }
