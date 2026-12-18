param(
    [string]$Url,
    [Security.SecureString]$SigningKey,
    [string]$EventId = [guid]::NewGuid().ToString(),
    [string]$Json = '{"message":"Hello from PowerShell","approved":true,"order":{"total":75}}'
)
$ErrorActionPreference = 'Stop'
if (!$Url) { $Url = Read-Host 'Local Relay webhook URL' }
if ($Url -cnotmatch '^http://127\.0\.0\.1:3100/api/webhooks/[0-9a-f-]{36}\z') { throw 'Use the local Relay URL from Versions.' }
if ($EventId -cnotmatch '^[A-Za-z0-9_.:-]{1,128}\z') { throw 'Invalid event ID.' }
$bytes = [Text.Encoding]::UTF8.GetBytes($Json)
if ($bytes.Length -gt 16000) { throw 'JSON exceeds 16000 bytes.' }
if (!$SigningKey) { $SigningKey = Read-Host 'Private signing key' -AsSecureString }
$plain = [Net.NetworkCredential]::new('', $SigningKey).Password
if ($plain -cnotmatch '^[0-9a-f]{64}\z') { throw 'Check the signing key.' }
$timestamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds().ToString()
$mac = [Security.Cryptography.HMACSHA256]::new([Text.Encoding]::ASCII.GetBytes($plain))
$plain = $null
try {
    $signed = [Text.Encoding]::UTF8.GetBytes("$timestamp.$EventId.$Json")
    $signature = [BitConverter]::ToString($mac.ComputeHash($signed)).Replace('-', '').ToLowerInvariant()
} finally { $mac.Dispose() }
$headers = @{ 'X-Relay-Timestamp' = $timestamp; 'X-Relay-Event' = $EventId; 'X-Relay-Signature' = $signature }
Invoke-RestMethod -Method Post -Uri $Url -ContentType 'application/json' -Body $bytes -Headers $headers -MaximumRedirection 0 -TimeoutSec 15
