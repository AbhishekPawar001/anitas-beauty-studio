# Installs (or reinstalls) the Windows service "AnitasStudioApp": the new website + admin
# (Next.js + Payload) on http://127.0.0.1:8096. Run in an elevated PowerShell. Safe to re-run.
#
# The service runs under its own low-privilege account (NT SERVICE\AnitasStudioApp), which can only
# change the app folder and its logs, not the rest of this computer.
# If the service will not start under that account, re-run with -RunAsSystem.
param([switch]$RunAsSystem)

$ErrorActionPreference = 'Stop'
$root = 'E:\anitas-beauty-studio'
$app  = "$root\app"
$logs = "$root\logs"
$svc  = 'AnitasStudioApp'
$port = 8096
New-Item -ItemType Directory -Force $logs | Out-Null
Start-Transcript -Path "$logs\install-app-service.log" -Force | Out-Null
try {
    # NSSM: use a copy kept next to the app (the original lives in Downloads).
    $nssm = "$root\runtime\nssm.exe"
    $legacy = 'C:\Users\user\Downloads\nssm-2.24-101-g897c7ad\nssm-2.24-101-g897c7ad\win64\nssm.exe'
    if (-not (Test-Path $nssm) -and (Test-Path $legacy)) { Copy-Item $legacy $nssm }
    if (-not (Test-Path $nssm)) { throw "NSSM not found. Put the 64-bit nssm.exe at $nssm (see docs\SETUP.md, step 3)." }
    $node = "$root\runtime\node\node.exe"
    foreach ($p in $nssm, $node, "$app\.env") { if (-not (Test-Path $p)) { throw "Missing $p" } }

    if (Get-Service $svc -ErrorAction SilentlyContinue) {
        & $nssm stop $svc | Out-Null
        & $nssm remove $svc confirm | Out-Null
    }

    # A newer build waiting in .next-staging (see ops/deploy.ps1) goes live now; the old one is kept as .next-previous.
    if (Test-Path "$app\.next-staging\BUILD_ID") {
        if (Test-Path "$app\.next-previous") { Remove-Item -Recurse -Force "$app\.next-previous" }
        if (Test-Path "$app\.next") { Rename-Item "$app\.next" '.next-previous' }
        Rename-Item "$app\.next-staging" '.next'
        Write-Output 'Deployed the build from .next-staging (previous build kept in .next-previous)'
    }
    if (-not (Test-Path "$app\.next\BUILD_ID")) { throw "Missing $app\.next\BUILD_ID (run npm run build first)" }

    # Free the port if a test server (not a service) is still using it.
    Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object {
        Write-Output "Stopping process $($_.OwningProcess) that was using port $port"
        Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
    }

    & $nssm install $svc $node "node_modules\next\dist\bin\next" start -H 127.0.0.1 -p $port | Out-Null
    & $nssm set $svc DisplayName "Anita's Beauty Studio - website and admin" | Out-Null
    & $nssm set $svc Description 'Next.js + Payload CMS on 127.0.0.1:8096 (public site, admin, bookings inbox). Data: E:\anitas-beauty-studio\app\data' | Out-Null
    & $nssm set $svc AppDirectory $app | Out-Null
    & $nssm set $svc AppEnvironmentExtra 'NODE_ENV=production' 'NODE_OPTIONS=--no-deprecation' 'NEXT_TELEMETRY_DISABLED=1' | Out-Null
    & $nssm set $svc Start SERVICE_AUTO_START | Out-Null
    & $nssm set $svc AppStdout "$logs\app.out.log" | Out-Null
    & $nssm set $svc AppStderr "$logs\app.err.log" | Out-Null
    & $nssm set $svc AppRotateFiles 1 | Out-Null
    & $nssm set $svc AppRotateOnline 0 | Out-Null
    & $nssm set $svc AppRotateBytes 10485760 | Out-Null
    & $nssm set $svc AppExit Default Restart | Out-Null
    & $nssm set $svc AppRestartDelay 5000 | Out-Null
    & $nssm set $svc AppStopMethodSkip 0 | Out-Null
    & $nssm set $svc AppStopMethodConsole 5000 | Out-Null

    if (-not $RunAsSystem) {
        $account = "NT SERVICE\$svc"
        sc.exe config $svc obj= $account | Out-Null
        icacls $root /grant "${account}:(RX)" | Out-Null                       # traverse only
        icacls "$root\runtime" /grant "${account}:(OI)(CI)RX" /Q | Out-Null  # run node
        icacls $app /grant "${account}:(OI)(CI)M" /Q | Out-Null             # .next cache, data\, uploads
        icacls $logs /grant "${account}:(OI)(CI)M" /Q | Out-Null
        Write-Output "Service account: $account"
    } else {
        Write-Output 'Service account: LocalSystem'
    }

    # Let the Windows user who runs this installer start/stop this one service without elevation,
    # so ops/deploy.ps1 can roll out new builds. (RP = start, WP = stop, LC = query, RC = read.)
    $userSid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $sddl = ((sc.exe sdshow $svc) -join '').Trim()
    if ($sddl -match '^D:' -and $sddl -notmatch [regex]::Escape($userSid)) {
        sc.exe sdset $svc ($sddl -replace '^D:', "D:(A;;RPWPLCRC;;;$userSid)") | Out-Null
        Write-Output "Granted start/stop of $svc to $([System.Security.Principal.WindowsIdentity]::GetCurrent().Name)"
    }

    & $nssm start $svc | Out-Null
    $ok = $false
    foreach ($i in 1..45) {
        Start-Sleep -Seconds 2
        try { $r = Invoke-WebRequest "http://127.0.0.1:$port/admin" -UseBasicParsing -TimeoutSec 5; if ($r.StatusCode -eq 200) { $ok = $true; break } } catch {}
    }
    Write-Output "Service status: $(& $nssm status $svc)"
    if ($ok) { Write-Output "OK: http://localhost:$port/admin is answering." }
    else {
        Write-Output "NOT ANSWERING on port $port. Last log lines:"
        if (Test-Path "$logs\app.err.log") { Get-Content "$logs\app.err.log" -Tail 25 }
        if (Test-Path "$logs\app.out.log") { Get-Content "$logs\app.out.log" -Tail 15 }
    }
} catch {
    Write-Output "FAILED: $($_.Exception.Message)"
} finally {
    Stop-Transcript | Out-Null
}
