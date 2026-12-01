# Makes a consistent copy of the live database that is safe to open in a database viewer
# (e.g. DB Browser for SQLite) while the website keeps running. No admin rights needed.
# Usage:  powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\db-snapshot.ps1
$ErrorActionPreference = 'Stop'
$app  = 'E:\anitas-beauty-studio\app'
$dir  = 'E:\Backups\anitas-beauty-studio\snapshots'
$node = 'E:\anitas-beauty-studio\runtime\node\node.exe'
New-Item -ItemType Directory -Force $dir | Out-Null
$file = Join-Path $dir ("content-{0}.db" -f (Get-Date -Format 'yyyy-MM-dd_HHmm'))
if (Test-Path $file) { Remove-Item $file }
Push-Location $app
try {
    & $node 'ops\db-snapshot.cjs' $file | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Snapshot failed' }
} finally { Pop-Location }
Write-Output "Snapshot ready: $file"
Write-Output 'Open this copy in DB Browser for SQLite. Changes made to the copy do NOT affect the website.'
