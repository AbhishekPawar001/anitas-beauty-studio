# Installs the Cloudflare tunnel connector for anitasbeautystudio.in as the Windows service
# "CloudflaredAnitas" (run by NSSM). The tunnel token is read from a protected file
# (C:\ProgramData\cloudflared\anitas-token, readable only by SYSTEM and Administrators) instead of
# being stored on the service command line. Run in an elevated PowerShell. Safe to re-run.
#
#   First time, or new token:  install-tunnel.ps1 -TokenSource C:\path\token.txt
#     (a text file containing only the token; it is moved into place and the original deleted)
#   Re-install with the stored token:  install-tunnel.ps1
#
# Requires: cloudflared installed (winget install --id Cloudflare.cloudflared), NSSM at
# E:\anitas-beauty-studio\runtime\nssm.exe, and the AnitasStudioApp service (install-app-service.ps1).
param([string]$TokenSource)

$ErrorActionPreference = 'Stop'
$root      = 'E:\anitas-beauty-studio'
$logs      = "$root\logs"
$svc       = 'CloudflaredAnitas'
$tokenFile = 'C:\ProgramData\cloudflared\anitas-token'
New-Item -ItemType Directory -Force $logs | Out-Null
Start-Transcript -Path "$logs\install-tunnel.log" -Force | Out-Null
try {
    $nssm = "$root\runtime\nssm.exe"
    if (-not (Test-Path $nssm)) { throw "NSSM not found at $nssm (see docs\SETUP.md, step 3)." }
    $cf = @('C:\Program Files (x86)\cloudflared\cloudflared.exe', 'C:\Program Files\cloudflared\cloudflared.exe',
            (Get-Command cloudflared -ErrorAction SilentlyContinue).Source) |
          Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
    if (-not $cf) { throw 'cloudflared.exe not found. Install it: winget install --id Cloudflare.cloudflared' }

    if ($TokenSource) {
        if (-not (Test-Path $TokenSource)) { throw "Token source $TokenSource not found." }
        New-Item -ItemType Directory -Force (Split-Path $tokenFile) | Out-Null
        Copy-Item $TokenSource $tokenFile -Force
        Remove-Item $TokenSource -Force
        Write-Output "Token stored in $tokenFile"
    }
    if (-not (Test-Path $tokenFile) -or (Get-Item $tokenFile).Length -lt 50) {
        throw "Token file $tokenFile is missing or empty. Run again with -TokenSource <file with the token>."
    }
    # Clean the file: keep only the token, even if the whole 'cloudflared service install <token>' line was pasted.
    $tok = ((Get-Content $tokenFile -Raw) -replace '(?s)^.*\binstall\s+', '').Trim()
    [IO.File]::WriteAllText($tokenFile, $tok)
    icacls $tokenFile /inheritance:r /grant:r 'SYSTEM:R' 'Administrators:F' | Out-Null

    if (Get-Service $svc -ErrorAction SilentlyContinue) {
        & $nssm stop $svc | Out-Null
        & $nssm remove $svc confirm | Out-Null
    }
    & $nssm install $svc $cf tunnel --no-autoupdate run --token-file $tokenFile | Out-Null
    & $nssm set $svc DisplayName "Cloudflare tunnel - Anita's Beauty Studio" | Out-Null
    & $nssm set $svc Description 'Connects anitasbeautystudio.in (Cloudflare tunnel anitas-salon) to the website on 127.0.0.1:8096.' | Out-Null
    & $nssm set $svc Start SERVICE_AUTO_START | Out-Null
    & $nssm set $svc DependOnService AnitasStudioApp | Out-Null
    # Separate files and no online rotation: a shared, online-rotated log once left NSSM stuck in STOP_PENDING.
    & $nssm set $svc AppStdout "$logs\tunnel.out.log" | Out-Null
    & $nssm set $svc AppStderr "$logs\tunnel.log" | Out-Null
    & $nssm set $svc AppRotateFiles 1 | Out-Null
    & $nssm set $svc AppRotateOnline 0 | Out-Null
    & $nssm set $svc AppRotateBytes 10485760 | Out-Null
    & $nssm set $svc AppRestartDelay 5000 | Out-Null
    & $nssm start $svc | Out-Null

    $ok = $false
    foreach ($i in 1..20) {
        Start-Sleep -Seconds 2
        if ((Test-Path "$logs\tunnel.log") -and (Select-String -Path "$logs\tunnel.log" -Pattern 'Registered tunnel connection' -Quiet)) { $ok = $true; break }
    }
    Write-Output "Service status: $(& $nssm status $svc)"
    if ($ok) { Write-Output 'OK: the tunnel is connected to Cloudflare.' }
    else { Write-Output 'Tunnel not connected yet. Last log lines:'; if (Test-Path "$logs\tunnel.log") { Get-Content "$logs\tunnel.log" -Tail 20 } }
} catch {
    Write-Output "FAILED: $($_.Exception.Message)"
} finally {
    Stop-Transcript | Out-Null
}
