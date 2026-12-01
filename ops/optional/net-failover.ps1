# Network failover watchdog for the Anita's Beauty Studio tunnel.
#
# The original PC had two internet connections: Ethernet (Excitel broadband) and Wi-Fi (Excitel
# Wi-Fi or a phone hotspot). The wired adapter must be named "Ethernet" ($wired below). Windows gives both the same priority and splits traffic between them, so
# when the broadband is down, about half the connections (including the Cloudflare tunnel's) go
# into a dead link. This script prefers Ethernet while it can reach Cloudflare and demotes it when it
# cannot. It does not restart the tunnel: cloudflared retries failed connections by itself (at most
# ~1 min apart), and those retries go out on the new route. (A scripted restart once hung NSSM.)
#
# Runs as the NSSM service "NetFailoverWatchdog" (LocalSystem), installed by install-net-failover.ps1.
# Only useful on a PC with BOTH a wired and a Wi-Fi internet connection. To undo everything:
#   E:\anitas-beauty-studio\runtime\nssm.exe remove NetFailoverWatchdog confirm
#   Set-NetIPInterface -InterfaceAlias Ethernet -AddressFamily IPv4 -AutomaticMetric Enabled
$ErrorActionPreference = 'Continue'
$wired         = 'Ethernet'
$preferMetric  = 10      # below Wi-Fi's automatic metric (~35): Ethernet wins while it works
$demoteMetric  = 500     # far above Wi-Fi: Ethernet is used only if nothing else is connected
$failsToDemote = 2       # consecutive failed checks before demoting (~40 s)
$oksToPromote  = 3       # consecutive good checks before promoting back (~60 s)
$interval      = 20      # seconds between checks
$log           = 'E:\anitas-beauty-studio\logs\net-failover.log'
# Cloudflare tunnel edge servers (both regions) plus Cloudflare DNS: "up" means any one answers.
$targets = @(@('198.41.192.107', 7844), @('198.41.200.193', 7844), @('198.41.192.37', 7844), @('1.1.1.1', 443))

function Write-Log([string]$msg) {
    try {
        if ((Test-Path $log) -and (Get-Item $log).Length -gt 1MB) { Move-Item $log "$log.old" -Force }
        Add-Content -Path $log -Value ("{0} {1}" -f (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'), $msg)
    } catch {}
}

# TCP-connect to the targets with the source address pinned to one connection's IP, so the test
# goes out through that connection only (Windows' strong host model).
function Test-InternetVia([string]$localIp) {
    foreach ($t in $targets) {
        $c = $null
        try {
            $c = New-Object Net.Sockets.TcpClient([Net.IPEndPoint]::new([Net.IPAddress]::Parse($localIp), 0))
            if ($c.ConnectAsync($t[0], $t[1]).Wait(3000) -and $c.Connected) { return $true }
        } catch {
        } finally { if ($c) { $c.Close() } }
    }
    return $false
}

function Set-WiredMetric([int]$metric, [string]$why) {
    try {
        Set-NetIPInterface -InterfaceAlias $wired -AddressFamily IPv4 -InterfaceMetric $metric -ErrorAction Stop
        Write-Log "$why -> Ethernet metric $metric"
    } catch { Write-Log "ERROR switching route: $($_.Exception.Message)" }
}

Write-Log "watchdog started"
$fails = 0; $oks = 0
while ($true) {
    try {
        $addr = Get-NetIPAddress -InterfaceAlias $wired -AddressFamily IPv4 -ErrorAction SilentlyContinue |
            Where-Object { $_.AddressState -eq 'Preferred' -and $_.IPAddress -notlike '169.254.*' } | Select-Object -First 1
        if (-not $addr) {
            # Cable unplugged or no address: Windows already routes around it.
            $fails = 0; $oks = 0
        } else {
            if (Test-InternetVia $addr.IPAddress) { $oks++; $fails = 0 } else { $fails++; $oks = 0 }
            $metric = (Get-NetIPInterface -InterfaceAlias $wired -AddressFamily IPv4).InterfaceMetric
            if ($fails -ge $failsToDemote -and $metric -ne $demoteMetric) {
                Set-WiredMetric $demoteMetric 'Ethernet cannot reach Cloudflare (broadband down)'
            } elseif ($oks -ge $oksToPromote -and $metric -ne $preferMetric) {
                Set-WiredMetric $preferMetric 'Ethernet reaches Cloudflare again'
            }
        }
    } catch { Write-Log "ERROR in check: $($_.Exception.Message)" }
    Start-Sleep -Seconds $interval
}
