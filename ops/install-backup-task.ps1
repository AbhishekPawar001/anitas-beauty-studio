# Registers the Windows scheduled task "Anitas nightly backup": every day at 02:30 it runs
# ops\backup.ps1 as this Windows user, also when nobody is signed in (no password is stored), and
# catches up as soon as possible if the PC was off at that time. Safe to re-run.
#   powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\install-backup-task.ps1
# If Windows refuses ("Access is denied"), run it once in an elevated PowerShell.
param([string]$At = '02:30')

$ErrorActionPreference = 'Stop'
$name   = 'Anitas nightly backup'
$script = 'E:\anitas-beauty-studio\app\ops\backup.ps1'
$cloud  = if ($env:OneDrive -and (Test-Path $env:OneDrive)) { $env:OneDrive } else { '' }
$taskArgs = "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$script`"" + $(if ($cloud) { " -OneDrivePath `"$cloud`"" } else { '' })

$action    = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument $taskArgs
$trigger   = New-ScheduledTaskTrigger -Daily -At $At
$settings  = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
                -ExecutionTimeLimit (New-TimeSpan -Hours 1) -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType S4U -RunLevel Limited
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force `
    -Description "Nightly backup of Anita's Beauty Studio (database, photos, .env) to E:\Backups and OneDrive. Log: E:\anitas-beauty-studio\logs\backup.log" | Out-Null

$t = Get-ScheduledTask -TaskName $name
Write-Output ("Task '{0}' registered: daily at {1}, runs as {2} (whether signed in or not). OneDrive copy: {3}" -f `
    $name, $At, $t.Principal.UserId, $(if ($cloud) { $cloud } else { 'none (no OneDrive folder found)' }))
