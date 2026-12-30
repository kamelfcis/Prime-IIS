# Puts a release on the air, or goes back to an earlier one.
#   release.ps1 -Name prime-iis-... -Sha256 ...    download, check, update the database, switch
#   release.ps1 -Back                              the release before this one
#   release.ps1 -Name prime-iis-...                one that is already here
param([string]$Name, [string]$Sha256, [string]$File, [switch]$Back, [int]$Keep = 5)
. "$PSScriptRoot\common.ps1"
Assert-Admin
$repository = 'https://github.com/kamelfcis/Prime-IIS/releases/download'
$historyFile = "$Root\releases\history.txt"
$history = @(if (Test-Path $historyFile) { Get-Content $historyFile })
$before = if (Test-Path $Current) { (Get-Item $Current).Target | Select-Object -First 1 }

if ($Back) {
  $Name = $history | Where-Object { $_ -ne (Split-Path $before -Leaf) } | Select-Object -Last 1
  if (-not $Name) { throw 'There is no earlier release' }
}
if ($Name -notmatch '^prime-iis-\d{8}-\d{4}-[0-9a-f]{7}$') { throw 'Add -Name with the name of a release' }
$release = "$Root\releases\$Name"

if (-not (Test-Path "$release\dist\server.js")) {
  if ($Sha256 -notmatch '^[0-9a-fA-F]{64}$') { throw 'Add -Sha256, the checksum of the release' }
  $zip = "$Root\temp\$Name.zip"
  if ($File) { Copy-Item $File $zip -Force }
  else {
    $ProgressPreference = 'SilentlyContinue'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest "$repository/$Name/$Name.zip" -OutFile $zip -UseBasicParsing
  }
  if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $Sha256) {
    Remove-Item $zip
    throw 'The checksum is different, so this file is not the release'
  }
  & "$env:SystemRoot\System32\tar.exe" -xf $zip -C "$Root\releases"
  if ($LASTEXITCODE -ne 0) { throw 'The release could not be unpacked' }
  Remove-Item $zip
}

if (-not $Back) {
  # A copy first, so a failed change of the database can be undone
  if ($before) { Invoke-Release $before 'db' @('backup', '--to', "$Root\backups") }
  Invoke-Release $release 'db' @('migrate')
  Invoke-Release $release 'db' @('seed')
}

function Switch-To([string]$Folder) {
  Stop-Service $Api -ErrorAction SilentlyContinue
  # Removes the link only, never the release behind it
  if (Test-Path $Current) { [IO.Directory]::Delete($Current) }
  New-Item $Current -ItemType Junction -Value $Folder | Out-Null
  Start-Service $Api
  return Wait-Ready
}

if (-not (Switch-To $release)) {
  if ($before) {
    $isBack = Switch-To $before
    throw "$Name did not start. Back to $(Split-Path $before -Leaf), ready: $isBack. See $Root\logs"
  }
  Stop-Service $Api
  throw "$Name did not start. See $Root\logs"
}
if (-not $Back) {
  $history = @($history | Where-Object { $_ -ne $Name }) + $Name
  foreach ($old in $history | Select-Object -SkipLast $Keep) {
    if ("$Root\releases\$old" -ne $before) { Remove-Item "$Root\releases\$old" -Recurse -Force -ErrorAction SilentlyContinue }
  }
  $history | Select-Object -Last $Keep | Set-Content $historyFile
}
"$Name is on the air"
