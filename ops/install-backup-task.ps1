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

# A task created from an elevated window is hidden from the user's normal (non-elevated) sessions.
# Let this Windows user read and run it without elevation, so it can be checked and started by hand.
$sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$scheduler = New-Object -ComObject Schedule.Service
$scheduler.Connect()
$registered = $scheduler.GetFolder('\').GetTask($name)
$dacl = $registered.GetSecurityDescriptor(4)   # 4 = access list only
if ($dacl -notmatch [regex]::Escape($sid)) {
    $registered.SetSecurityDescriptor(($dacl -replace '^D:(\w*)', "D:`$1(A;;FRFX;;;$sid)"), 0)
}
Write-Output 'Your normal (non-administrator) Windows sessions can now see and start this task.'

# Run one backup now through Task Scheduler, exactly as it will run at night, and show the result.
$log = 'E:\anitas-beauty-studio\logs\backup.log'
$before = @(Get-Content $log -ErrorAction SilentlyContinue).Count
Start-ScheduledTask -TaskName $name
Write-Output 'Test run started through Task Scheduler...'
foreach ($i in 1..90) {
    Start-Sleep -Seconds 2
    if ((Get-ScheduledTask -TaskName $name).State -ne 'Running' -and @(Get-Content $log -ErrorAction SilentlyContinue).Count -gt $before) { break }
}
$info = Get-ScheduledTaskInfo -TaskName $name
Write-Output ("Test run finished with code {0} (0 = success). Last log line:" -f $info.LastTaskResult)
Get-Content $log -Tail 1
