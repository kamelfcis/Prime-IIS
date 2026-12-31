# Writes a copy of the whole database into C:\PrimeIIS\backups and keeps the newest 30.
#   backup.ps1             now
#   backup.ps1 -Schedule   every day. The server is ten hours behind Egypt, so 16:20 there is 02:20 at night
param([switch]$Schedule, [string]$At = '16:20')
. "$PSScriptRoot\common.ps1"
Assert-Admin
if ($Schedule) {
  # Beside the releases, so it stays the same when a release goes away
  Copy-Item "$PSScriptRoot\common.ps1", "$PSScriptRoot\backup.ps1" "$Root\service" -Force
  # The old tool, because it also works where Windows has lost the newer commands
  & schtasks.exe /Create /F /TN 'PRIME IIS backup' /SC DAILY /ST $At /RU SYSTEM /RL HIGHEST /TR "powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $Root\service\backup.ps1"
  if ($LASTEXITCODE -ne 0) { throw 'The nightly copy could not be planned' }
  "A copy is made every day at $At, server time"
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
