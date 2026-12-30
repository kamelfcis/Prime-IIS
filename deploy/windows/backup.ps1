# Writes a copy of the whole database into C:\PrimeIIS\backups and keeps the newest 30.
#   backup.ps1             now
#   backup.ps1 -Schedule   every night at 03:20, server time
param([switch]$Schedule)
. "$PSScriptRoot\common.ps1"
Assert-Admin
if ($Schedule) {
  # Beside the releases, so it stays the same when a release goes away
  Copy-Item "$PSScriptRoot\common.ps1", "$PSScriptRoot\backup.ps1" "$Root\service" -Force
  $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File $Root\service\backup.ps1"
  $trigger = New-ScheduledTaskTrigger -Daily -At '03:20'
  $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
  Register-ScheduledTask 'PRIME IIS backup' -Action $action -Trigger $trigger -Settings $settings -User 'SYSTEM' -RunLevel Highest -Force | Out-Null
  'A copy is made every night at 03:20'
  return
}
$log = "$Root\logs\backup.log"
try {
  $line = Invoke-Release $Current 'db' @('backup', '--to', "$Root\backups")
  Add-Content $log "$(Get-Date -Format s) $line"
  $line
} catch {
  Add-Content $log "$(Get-Date -Format s) FAILED $_"
  throw
}
