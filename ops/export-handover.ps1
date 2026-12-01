# Creates a handover package for moving the website to another Windows PC (see docs\SETUP.md).
# Safe to run while the website is running. No admin rights needed.
#
#   powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\export-handover.ps1
#   ... -IncludeSecrets   also copies .env (the secret key). Then hand the package over privately.
#
# Package contents (E:\Backups\anitas-beauty-studio\handover-<date>_<time>\):
#   repo.bundle        all committed code with full git history (clone it with: git clone repo.bundle app)
#   data\content.db    consistent copy of the database (pages, prices, offers, bookings, admin users)
#   data\media\        uploaded photos
#   data\brand\        logo and icon files (Website → Logo & icons)
#   tools\nssm.exe     the service manager used by the install scripts
#   secrets\.env       only with -IncludeSecrets
param([switch]$IncludeSecrets, [string]$OutRoot = 'E:\Backups\anitas-beauty-studio')

$ErrorActionPreference = 'Stop'
$root = 'E:\anitas-beauty-studio'
$app  = "$root\app"
$node = "$root\runtime\node\node.exe"
$out  = Join-Path $OutRoot ('handover-' + (Get-Date -Format 'yyyy-MM-dd_HHmm'))
New-Item -ItemType Directory -Force "$out\data", "$out\tools" | Out-Null

Push-Location $app
try {
    $dirty = git status --porcelain
    if ($dirty) {
        Write-Output 'NOTE: these uncommitted changes are NOT in the package (only committed code is):'
        $dirty | ForEach-Object { Write-Output "  $_" }
    }
    git bundle create --quiet "$out\repo.bundle" --all
    if ($LASTEXITCODE -ne 0) { throw 'git bundle failed' }
    & $node 'ops\db-snapshot.cjs' "$out\data\content.db" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Database copy failed' }
} finally { Pop-Location }

Copy-Item "$app\data\media" "$out\data\media" -Recurse
if (Test-Path "$app\data\brand") { Copy-Item "$app\data\brand" "$out\data\brand" -Recurse }
Copy-Item "$root\runtime\nssm.exe" "$out\tools\nssm.exe"
if ($IncludeSecrets) {
    New-Item -ItemType Directory -Force "$out\secrets" | Out-Null
    Copy-Item "$app\.env" "$out\secrets\.env"
}

$readme = @"
Anita's Beauty Studio - handover package, created $(Get-Date -Format 'd MMM yyyy, h:mm tt')

repo.bundle       all code and git history. Clone with:  git clone repo.bundle E:\anitas-beauty-studio\app
data\content.db   the database (copy to E:\anitas-beauty-studio\app\data\content.db)
data\media\       the photos   (copy to E:\anitas-beauty-studio\app\data\media\)
data\brand\       logo & icons (copy to E:\anitas-beauty-studio\app\data\brand\)
tools\nssm.exe    copy to E:\anitas-beauty-studio\runtime\nssm.exe
$(if ($IncludeSecrets) { 'secrets\.env      copy to E:\anitas-beauty-studio\app\.env   KEEP PRIVATE' } else { 'No secrets included: create a new .env from .env.example (docs\SETUP.md, step 5).' })

Full instructions: docs\SETUP.md inside the code.
The database contains customers' names, phone numbers and addresses and the admin accounts: keep this package private.
"@
Set-Content -Path "$out\README.txt" -Value $readme -Encoding UTF8

$size = (Get-ChildItem $out -Recurse -File | Measure-Object Length -Sum).Sum / 1MB
Write-Output ("Handover package ready: {0}  ({1:N1} MB){2}" -f $out, $size, $(if ($IncludeSecrets) { '  - contains secrets\.env, keep it private' } else { '' }))
