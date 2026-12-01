# OPTIONAL. Installs the NetFailoverWatchdog service that runs net-failover.ps1 (see the comments in
# that file). Only for a PC with both a wired and a Wi-Fi internet connection where the wired one
# sometimes stays "connected" while the broadband is down. Run in an elevated PowerShell.
$ErrorActionPreference = 'Stop'
$root = 'E:\anitas-beauty-studio'
$logs = "$root\logs"
New-Item -ItemType Directory -Force $logs | Out-Null
Start-Transcript -Path "$logs\install-net-failover.log" -Force | Out-Null
try {
    $nssm = "$root\runtime\nssm.exe"
    if (-not (Test-Path $nssm)) { throw "NSSM not found at $nssm" }
    $svc    = 'NetFailoverWatchdog'
    $ps     = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
    $script = Join-Path $PSScriptRoot 'net-failover.ps1'
    if (Get-Service $svc -ErrorAction SilentlyContinue) {
        & $nssm stop $svc | Out-Null
        & $nssm remove $svc confirm | Out-Null
    }
    & $nssm install $svc $ps -NoProfile -ExecutionPolicy Bypass -File $script | Out-Null
    & $nssm set $svc DisplayName 'Network failover watchdog (Anitas tunnel)' | Out-Null
    & $nssm set $svc Description 'Demotes the Ethernet route when the broadband cannot reach Cloudflare, so the website tunnel uses Wi-Fi; restores it when it recovers.' | Out-Null
    & $nssm set $svc Start SERVICE_AUTO_START | Out-Null
    & $nssm set $svc AppStdout "$logs\net-failover.out.log" | Out-Null
    & $nssm set $svc AppStderr "$logs\net-failover.err.log" | Out-Null
    & $nssm set $svc AppRotateFiles 1 | Out-Null
    & $nssm set $svc AppRotateOnline 0 | Out-Null
    & $nssm set $svc AppRotateBytes 1048576 | Out-Null
    & $nssm set $svc AppRestartDelay 5000 | Out-Null
    & $nssm start $svc | Out-Null
    Start-Sleep -Seconds 3
    Write-Output "Service status: $(& $nssm status $svc)"
} catch {
    Write-Output "FAILED: $($_.Exception.Message)"
} finally {
    Stop-Transcript | Out-Null
}
