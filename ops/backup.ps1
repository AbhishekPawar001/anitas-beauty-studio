# Nightly backup of the website's data. Runs from Task Scheduler (task "Anitas nightly backup",
# installed by ops\install-backup-task.ps1); can also be run by hand at any time:
#   powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\backup.ps1
#
# What it does (safe while the website is running):
#   1. Consistent copy of the database   -> E:\Backups\anitas-beauty-studio\nightly\<date_time>\content.db
#      and checks it (integrity + row counts). A damaged copy is reported as FAILED.
#   2. Photos                             -> E:\Backups\anitas-beauty-studio\nightly\media\
#      Logo & icon files                  -> E:\Backups\anitas-beauty-studio\nightly\brand\
#      (cumulative: files are added, never removed, so any older database copy can be restored with them)
#   3. .env (secret key)                  -> E:\Backups\anitas-beauty-studio\nightly\secrets\.env (when it changed)
#   4. Off-PC copy: a zip of the database + photos + logo/icon files (NOT .env) -> OneDrive\Backups\anitas-beauty-studio\
#      (C:, D: and E: are on the same physical disk; OneDrive protects against a disk failure or theft)
#   5. Keeps the last $KeepDays nightly copies on E: and the last $KeepCloud zips in OneDrive.
# Result lines go to E:\anitas-beauty-studio\logs\backup.log.
param([int]$KeepDays = 30, [int]$KeepCloud = 14, [string]$OneDrivePath)

$ErrorActionPreference = 'Stop'
$root   = 'E:\anitas-beauty-studio'
$app    = "$root\app"
$node   = "$root\runtime\node\node.exe"
$base   = 'E:\Backups\anitas-beauty-studio\nightly'
$log    = "$root\logs\backup.log"
$stamp  = Get-Date -Format 'yyyy-MM-dd_HHmm'
$dir    = Join-Path $base $stamp
# The scheduled task passes -OneDrivePath, because a task may run without the user's environment.
$oneDrive = @($OneDrivePath, $env:OneDrive, "$env:USERPROFILE\OneDrive") | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
$cloud  = if ($oneDrive) { Join-Path $oneDrive 'Backups\anitas-beauty-studio' } else { $null }

function Write-Log([string]$msg) {
    New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null
    Add-Content -Path $log -Value ("{0}  {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $msg) -Encoding UTF8
    Write-Output $msg
}

try {
    New-Item -ItemType Directory -Force $dir, "$base\media", "$base\secrets" | Out-Null

    # 1. Database copy + check
    Push-Location $app
    try {
        & $node 'ops\db-snapshot.cjs' "$dir\content.db" | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'database copy failed' }
        $check = & $node 'ops\db-check.cjs' "$dir\content.db"
        if ($LASTEXITCODE -ne 0) { throw "database copy is damaged: $check" }
    } finally { Pop-Location }
    $c = $check | ConvertFrom-Json
    Set-Content -Path "$dir\check.json" -Value $check -Encoding UTF8

    # 2. Photos (cumulative, never deletes)
    robocopy "$app\data\media" "$base\media" /E /XO /R:2 /W:5 /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "photo copy failed (robocopy code $LASTEXITCODE)" }
    $photosCopied = if ($LASTEXITCODE -band 1) { 'new photos copied' } else { 'no new photos' }

    # 2b. Logo & icon files (data\brand), same way
    if (Test-Path "$app\data\brand") {
        robocopy "$app\data\brand" "$base\brand" /E /XO /R:2 /W:5 /NFL /NDL /NJH /NJS /NP | Out-Null
        if ($LASTEXITCODE -ge 8) { throw "logo/icon copy failed (robocopy code $LASTEXITCODE)" }
    }

    # 3. Secret key, only when it changed
    $envSrc = "$app\.env"; $envDst = "$base\secrets\.env"
    if ((Test-Path $envSrc) -and (-not (Test-Path $envDst) -or (Get-FileHash $envSrc).Hash -ne (Get-FileHash $envDst).Hash)) {
        Copy-Item $envSrc $envDst -Force
    }

    # 4. Off-PC copy in OneDrive: database + the photos the website uses now (no secrets)
    $cloudNote = 'no OneDrive folder found, off-PC copy skipped'
    if ($cloud) {
        New-Item -ItemType Directory -Force $cloud | Out-Null
        $zip = Join-Path $cloud "anitas-backup-$stamp.zip"
        $parts = @("$dir\content.db", "$dir\check.json", "$app\data\media") + @(if (Test-Path "$app\data\brand") { "$app\data\brand" })
        Compress-Archive -Path $parts -DestinationPath $zip -CompressionLevel Optimal -Force
        $cloudNote = "OneDrive zip {0:N1} MB" -f ((Get-Item $zip).Length / 1MB)
        Get-ChildItem $cloud -Filter 'anitas-backup-*.zip' | Sort-Object Name -Descending | Select-Object -Skip $KeepCloud | Remove-Item -Force
    }

    # 5. Keep the last $KeepDays nightly copies on E:
    Get-ChildItem $base -Directory | Where-Object { $_.Name -match '^\d{4}-\d{2}-\d{2}_\d{4}$' } |
        Sort-Object Name -Descending | Select-Object -Skip $KeepDays | Remove-Item -Recurse -Force

    Write-Log ("OK    {0}: database {1:N1} MB (pages {2}, services {3}, offers {4}, bookings {5}, photos {6}, users {7}); {8}; {9}" -f `
        $stamp, ((Get-Item "$dir\content.db").Length / 1MB), $c.pages, $c.services, $c.offers, $c.bookings, $c.photos, $c.users, $photosCopied, $cloudNote)
    Remove-Item (Join-Path (Split-Path $base) 'LAST-BACKUP-FAILED.txt') -ErrorAction SilentlyContinue
    exit 0
} catch {
    Write-Log "FAILED $stamp : $($_.Exception.Message)"
    Set-Content -Path (Join-Path (Split-Path $base) 'LAST-BACKUP-FAILED.txt') -Value "Backup $stamp failed: $($_.Exception.Message). See $log" -Encoding UTF8
    exit 1
}
