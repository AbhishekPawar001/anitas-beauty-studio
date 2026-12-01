# Rolls out the build in .next-staging to the running service, with automatic rollback.
# Build first:  $env:NEXT_DIST_DIR='.next-staging'; npm run build
# No admin rights needed (install-app-service.ps1 grants start/stop of this one service).
$ErrorActionPreference = 'Stop'
$app = 'E:\anitas-beauty-studio\app'
$svc = 'AnitasStudioApp'
$port = 8096

function Wait-Status([string]$want, [int]$seconds) {
    foreach ($i in 1..$seconds) { if ((Get-Service $svc).Status -eq $want) { return $true }; Start-Sleep -Seconds 1 }
    return $false
}
function Test-Up {
    foreach ($i in 1..45) {
        Start-Sleep -Seconds 2
        try { if ((Invoke-WebRequest "http://127.0.0.1:$port/admin" -UseBasicParsing -TimeoutSec 5).StatusCode -eq 200) { return $true } } catch {}
    }
    return $false
}

if (-not (Test-Path "$app\.next-staging\BUILD_ID")) { throw 'No build in .next-staging. Run the staging build first.' }

# Maintenance mode: the website monitor (ops\monitor.ps1) won't restart the service while we swap builds.
$flag = 'E:\anitas-beauty-studio\logs\maintenance.flag'
Set-Content -Path $flag -Value "deploy started $(Get-Date -Format s)"
try {
    sc.exe stop $svc | Out-Null
    if (-not (Wait-Status 'Stopped' 30)) { throw "$svc did not stop within 30 s" }

    if (Test-Path "$app\.next-previous") { Remove-Item -Recurse -Force "$app\.next-previous" }
    Rename-Item "$app\.next" '.next-previous'
    Rename-Item "$app\.next-staging" '.next'

    sc.exe start $svc | Out-Null
    if (Test-Up) { Write-Output "OK: new build is live on http://127.0.0.1:$port (previous build kept in .next-previous)"; exit 0 }

    Write-Output 'New build did not answer; rolling back.'
    sc.exe stop $svc | Out-Null
    Wait-Status 'Stopped' 30 | Out-Null
    if (Test-Path "$app\.next-failed") { Remove-Item -Recurse -Force "$app\.next-failed" }
    Rename-Item "$app\.next" '.next-failed'
    Rename-Item "$app\.next-previous" '.next'
    sc.exe start $svc | Out-Null
    if (Test-Up) { Write-Output 'ROLLED BACK: the previous build is live again. The failed build is in .next-failed.' }
    else { Write-Output 'ROLLBACK ALSO NOT ANSWERING. Check E:\anitas-beauty-studio\logs\app.err.log' }
    exit 1
} finally {
    Remove-Item $flag -ErrorAction SilentlyContinue
}
