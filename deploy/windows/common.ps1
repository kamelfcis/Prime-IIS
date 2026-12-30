# Shared by the other scripts. Everything lives in one folder, so nothing else on the server is touched.
$ErrorActionPreference = 'Stop'
$Root = 'C:\PrimeIIS'
$Api = 'prime-iis-api'
$Tunnel = 'prime-iis-tunnel'
$Port = 4310
$Node = "$Root\node\node.exe"
$EnvFile = "$Root\config\api.env"
$Current = "$Root\current"

function Assert-Admin {
  $me = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
  if (-not $me.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw 'Open PowerShell as administrator'
  }
}

# Runs one command of a release with the settings of the server
function Invoke-Release([string]$Release, [string]$Script, [string[]]$Arguments) {
  & $Node "--env-file=$EnvFile" "$Release\dist\$Script.js" @Arguments
  if ($LASTEXITCODE -ne 0) { throw "$Script $Arguments failed" }
}

function Write-Plain([string]$Path, [string]$Text) {
  [IO.File]::WriteAllText($Path, $Text, (New-Object Text.UTF8Encoding $false))
}

# Only administrators and the system, and the given accounts with the given rights
function Set-Private([string]$Path, [hashtable]$Others = @{}) {
  $grants = @('*S-1-5-18:(OI)(CI)F', '*S-1-5-32-544:(OI)(CI)F')
  foreach ($name in $Others.Keys) { $grants += "${name}:(OI)(CI)$($Others[$name])" }
  & icacls.exe $Path /inheritance:r /grant:r @grants /q | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "The rights of $Path could not be set" }
}

function Wait-Ready([int]$Seconds = 60) {
  $end = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $end) {
    try {
      $answer = Invoke-RestMethod "http://127.0.0.1:$Port/ready" -TimeoutSec 10
      if ($answer.status -eq 'ready') { return $true }
    } catch { }
    Start-Sleep -Seconds 2
  }
  return $false
}

function New-WindowsService([string]$Name, [string]$Title, [string]$Program, [string]$Arguments, [string]$Folder) {
  $xml = @"
<service>
  <id>$Name</id>
  <name>$Title</name>
  <description>$Title. Managed by the scripts of the project.</description>
  <executable>$Program</executable>
  <arguments>$Arguments</arguments>
  <workingdirectory>$Folder</workingdirectory>
  <env name="TEMP" value="$Root\temp" />
  <env name="TMP" value="$Root\temp" />
  <startmode>Automatic</startmode>
  <delayedAutoStart>true</delayedAutoStart>
  <priority>BelowNormal</priority>
  <stoptimeout>20 sec</stoptimeout>
  <onfailure action="restart" delay="5 sec" />
  <onfailure action="restart" delay="30 sec" />
  <resetfailure>1 hour</resetfailure>
  <logpath>$Root\logs</logpath>
  <log mode="roll-by-size"><sizeThreshold>10240</sizeThreshold><keepFiles>8</keepFiles></log>
</service>
"@
  Write-Plain "$Root\service\$Name.xml" $xml
  if (-not (Get-Service $Name -ErrorAction SilentlyContinue)) {
    & "$Root\service\$Name.exe" install
    if ($LASTEXITCODE -ne 0) { throw "The service $Name could not be installed" }
    # An account of its own, without a password and without rights elsewhere
    & sc.exe config $Name obj= "NT SERVICE\$Name" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "The account of $Name could not be set" }
  }
}
