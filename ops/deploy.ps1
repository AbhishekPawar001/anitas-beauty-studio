# Rolls out the build in .next-staging to the running service, with automatic rollback.
# Build first:  $env:NEXT_DIST_DIR='.next-staging'; npm run build
# No admin rights needed (install-app-service.ps1 grants start/stop of this one service).
#
# Whatever goes wrong, the script ends with the website running: the new build if it works,
# otherwise the previous one.
#
# NOTE: security software that watches script behaviour (e.g. 360 Total Security) may quarantine
# this file after it runs, because it stops a service and renames folders. Exclude
# E:\anitas-beauty-studio in that software (docs\SETUP.md, troubleshooting). It is also in git:
#   git -C E:\anitas-beauty-studio\app checkout -- ops/deploy.ps1
$ErrorActionPreference = 'Stop'
$app  = 'E:\anitas-beauty-studio\app'
$svc  = 'AnitasStudioApp'
$port = 8096
$flag = 'E:\anitas-beauty-studio\logs\maintenance.flag'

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
# Right after the website stops, Windows (virus scanner, search indexer) may still hold files in the
# build folder for a moment, which makes a rename fail with "access denied". Retry for up to 40 s.
function Rename-WithRetry([string]$path, [string]$newName) {
    foreach ($i in 1..20) {
        try { Rename-Item $path $newName -ErrorAction Stop; return } catch { Start-Sleep -Seconds 2 }
    }
    throw "Could not rename $path to $newName (a program is still using files in it)"
}
function Start-Website {
    sc.exe start $svc | Out-Null
    return (Test-Up)
}

if (-not (Test-Path "$app\.next-staging\BUILD_ID")) { throw 'No build in .next-staging. Run the staging build first.' }

# Maintenance mode: the website monitor (ops\monitor.ps1) won't restart the service while we swap builds.
Set-Content -Path $flag -Value "deploy started $(Get-Date -Format s)"
$swapped = $false
try {
    sc.exe stop $svc | Out-Null
    if (-not (Wait-Status 'Stopped' 30)) { throw "$svc did not stop within 30 s" }
    Start-Sleep -Seconds 3

    if (Test-Path "$app\.next-previous") { Remove-Item -Recurse -Force "$app\.next-previous" }
    Rename-WithRetry "$app\.next" '.next-previous'
    try { Rename-WithRetry "$app\.next-staging" '.next' }
    catch { Rename-WithRetry "$app\.next-previous" '.next'; throw }
    $swapped = $true

    if (Start-Website) { Write-Output "OK: new build is live on http://127.0.0.1:$port (previous build kept in .next-previous)"; exit 0 }

    Write-Output 'New build did not answer; rolling back.'
    sc.exe stop $svc | Out-Null
    Wait-Status 'Stopped' 30 | Out-Null
    Start-Sleep -Seconds 3
    if (Test-Path "$app\.next-failed") { Remove-Item -Recurse -Force "$app\.next-failed" }
    Rename-WithRetry "$app\.next" '.next-failed'
    Rename-WithRetry "$app\.next-previous" '.next'
    if (Start-Website) { Write-Output 'ROLLED BACK: the previous build is live again. The failed build is in .next-failed.' }
    else { Write-Output 'ROLLBACK ALSO NOT ANSWERING. Check E:\anitas-beauty-studio\logs\app.err.log' }
    exit 1
} catch {
    Write-Output "DEPLOY FAILED: $($_.Exception.Message)"
    # Never leave the website stopped: start it with whichever build is in place.
    if ((Get-Service $svc).Status -ne 'Running') {
        if (Start-Website) { Write-Output "The website is running again on the $(if ($swapped) { 'new' } else { 'previous' }) build." }
        else { Write-Output 'WEBSITE NOT ANSWERING. Check E:\anitas-beauty-studio\logs\app.err.log' }
    }
    exit 1
} finally {
    Remove-Item $flag -ErrorAction SilentlyContinue
}
