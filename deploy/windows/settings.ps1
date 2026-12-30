# Asks for the settings and writes them into one private file. Keys are not shown while typing.
# Press Enter to keep the value that is already stored.
param(
  [string]$R2AccountId,
  [string]$WebOrigins = 'https://www.primeiis.com',
  [string]$AssetsUrl = 'https://assets.primeiis.com',
  [string]$Chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
)
. "$PSScriptRoot\common.ps1"
Assert-Admin
if (-not (Test-Path $Chrome)) { throw 'Chrome is missing. It makes the PDF files' }

$old = @{}
if (Test-Path $EnvFile) {
  foreach ($line in [IO.File]::ReadAllLines($EnvFile)) {
    if ($line -match '^([A-Z0-9_]+)=(.*)$') { $old[$Matches[1]] = $Matches[2].Trim("'") }
  }
}

function Read-Setting([string]$Name, [string]$Label, [string]$Pattern, [switch]$Visible, [switch]$Optional) {
  while ($true) {
    $hint = if ($old[$Name]) { ' (Enter keeps the stored one)' } elseif ($Optional) { ' (Enter skips it)' } else { '' }
    if ($Visible) { $value = Read-Host "$Label$hint" }
    else {
      $secure = Read-Host "$Label$hint" -AsSecureString
      $value = (New-Object Net.NetworkCredential '', $secure).Password
    }
    $value = $value.Trim()
    if (-not $value) {
      if ($old[$Name] -or $Optional) { return $old[$Name] }
      continue
    }
    if ($value -match $Pattern) { return $value }
    Write-Host 'This does not look right. Please copy it again.' -ForegroundColor Yellow
  }
}

if (-not $R2AccountId) { $R2AccountId = $old['R2_ACCOUNT_ID'] }
if ($R2AccountId -notmatch '^[0-9a-f]{32}$') { throw 'Add -R2AccountId' }
$url = Read-Setting 'DATABASE_URL' '1. Turso database address (libsql://...)' '^libsql://[^/?#\s]+$' -Visible
$token = Read-Setting 'DATABASE_AUTH_TOKEN' '2. Turso database token' '^[\w.\-]{40,}$'
$keyId = Read-Setting 'R2_ACCESS_KEY_ID' '3. R2 Access Key ID' '^[0-9a-f]{32}$'
$secret = Read-Setting 'R2_SECRET_ACCESS_KEY' '4. R2 Secret Access Key' '^[0-9a-f]{64}$'
$resend = Read-Setting 'RESEND_API_KEY' '5. Resend key' '^re_\w+$' -Optional

# Made here once. Nobody needs to know it
$hashKey = $old['HASH_SECRET']
if (-not $hashKey) {
  $bytes = New-Object byte[] 32
  $random = [Security.Cryptography.RandomNumberGenerator]::Create()
  $random.GetBytes($bytes)
  $hashKey = ($bytes | ForEach-Object { $_.ToString('x2') }) -join ''
}

$lines = [ordered]@{
  NODE_ENV = 'production'; HOST = '127.0.0.1'; PORT = $Port; LOG_LEVEL = 'info'
  WEB_ORIGINS = $WebOrigins
  # Beside the program inside each release
  WEBSITE_DIR = '../website'
  CHROMIUM_PATH = $Chrome
  HASH_SECRET = $hashKey
  DATABASE_URL = $url; DATABASE_AUTH_TOKEN = $token
  R2_ACCOUNT_ID = $R2AccountId; R2_ACCESS_KEY_ID = $keyId; R2_SECRET_ACCESS_KEY = $secret
  R2_PUBLIC_BUCKET = 'primeiis-public'; R2_PRIVATE_BUCKET = 'primeiis-private'; R2_SITE_BUCKET = 'primeiis-site'
  R2_PUBLIC_BASE_URL = $AssetsUrl
  EMAIL_FROM = 'PRIME IIS <sales@primeiis.com>'
  RESEND_API_KEY = $resend
}
# Single quotes: Node takes everything between them as it is
$text = ($lines.GetEnumerator() | ForEach-Object { "$($_.Key)='$($_.Value)'" }) -join "`n"
Write-Plain $EnvFile "$text`n"
'Saved. The keys stay on this server only.'
