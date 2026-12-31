# Connects the API to its public address through a Cloudflare tunnel of its own.
# No port of the server is opened, and other tunnels on this server are not touched.
param(
  [Parameter(Mandatory)][string]$Cloudflared,
  # Made by "cloudflared tunnel login"
  [string]$Certificate = "$env:USERPROFILE\.cloudflared\cert.pem",
  [string]$Hostname = 'api.primeiis.com',
  [string]$TunnelName = 'prime-iis-api'
)
. "$PSScriptRoot\common.ps1"
Assert-Admin
$program = "$Root\tunnel\cloudflared.exe"
$credentials = "$Root\tunnel\credentials.json"
if (-not (Test-Path $program)) { Copy-Item $Cloudflared $program }
if (-not (Test-Path $credentials)) {
  & $program tunnel --origincert $Certificate create --credentials-file $credentials $TunnelName
  if ($LASTEXITCODE -ne 0) { throw 'The tunnel could not be created' }
}
$id = (Get-Content $credentials -Raw | ConvertFrom-Json).TunnelID
$config = @"
tunnel: $id
credentials-file: $credentials
metrics: 127.0.0.1:$($Port + 1)
no-autoupdate: true
ingress:
  - hostname: $Hostname
    service: http://127.0.0.1:$Port
  - service: http_status:404
"@
Write-Plain "$Root\tunnel\config.yml" $config
New-WindowsService $Tunnel 'PRIME IIS tunnel' $program "tunnel --config $Root\tunnel\config.yml run" "$Root\tunnel"
$account = "NT SERVICE\$Tunnel"
& icacls.exe $Root /grant "${account}:(RX)" /q | Out-Null
& icacls.exe "$Root\service" /grant "${account}:(OI)(CI)RX" /q | Out-Null
foreach ($name in 'logs', 'temp') { & icacls.exe "$Root\$name" /grant "${account}:(OI)(CI)M" /q | Out-Null }
Set-Private "$Root\tunnel" @{ $account = 'RX' }
Restart-Service $Tunnel
"Tunnel $id is running. DNS record: CNAME $Hostname -> $id.cfargotunnel.com, proxied"
