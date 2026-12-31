# Prepares the server once: folders, an own copy of Node and the service. Starts nothing.
param(
  [string]$NodeVersion = '24.24.0',
  # The Windows Service Wrapper (WinSW 2.12), copied and never changed
  [Parameter(Mandatory)][string]$ServiceWrapper
)
. "$PSScriptRoot\common.ps1"
Assert-Admin

$busy = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($busy -and -not (Get-Service $Api -ErrorAction SilentlyContinue)) {
  throw "Port $Port is used by another program"
}
foreach ($name in 'service', 'releases', 'config', 'logs', 'temp', 'backups', 'tunnel') {
  New-Item "$Root\$name" -ItemType Directory -Force | Out-Null
}

# Node comes from its makers and is compared with their list of checksums
if (-not (Test-Path $Node) -or (& $Node --version) -ne "v$NodeVersion") {
  if (Test-Path $Node) { throw 'Another version of Node is in use. Stop the service and remove the folder "node" first' }
  $ProgressPreference = 'SilentlyContinue'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $file = "node-v$NodeVersion-win-x64.zip"
  $from = "https://nodejs.org/dist/v$NodeVersion"
  Invoke-WebRequest "$from/$file" -OutFile "$Root\temp\$file" -UseBasicParsing
  Invoke-WebRequest "$from/SHASUMS256.txt" -OutFile "$Root\temp\SHASUMS256.txt" -UseBasicParsing
  $line = Get-Content "$Root\temp\SHASUMS256.txt" | Where-Object { $_ -match "\s$([regex]::Escape($file))$" }
  $hash = (Get-FileHash "$Root\temp\$file" -Algorithm SHA256).Hash
  if (-not $line -or ($line -split '\s+')[0] -ne $hash) { throw 'The download of Node is damaged' }
  Expand-Archive "$Root\temp\$file" "$Root\temp\node" -Force
  Move-Item "$Root\temp\node\node-v$NodeVersion-win-x64" "$Root\node"
  Remove-Item "$Root\temp\node", "$Root\temp\$file", "$Root\temp\SHASUMS256.txt" -Recurse
}

if (-not (Test-Path "$Root\service\$Api.exe")) { Copy-Item $ServiceWrapper "$Root\service\$Api.exe" }
if (-not (Test-Path "$Root\service\$Tunnel.exe")) { Copy-Item $ServiceWrapper "$Root\service\$Tunnel.exe" }
# The limit protects the other programs on this server
New-WindowsService $Api 'PRIME IIS API' $Node "--max-old-space-size=512 --env-file=$EnvFile $Current\dist\server.js" $Root

$account = "NT SERVICE\$Api"
Set-Private $Root @{ $account = 'RX' }
Set-Private "$Root\config" @{ $account = 'R' }
Set-Private "$Root\logs" @{ $account = 'M' }
Set-Private "$Root\temp" @{ $account = 'M' }
Set-Private "$Root\backups"
Set-Private "$Root\tunnel"
"Ready. Node $(& $Node --version), service $Api (stopped)"
