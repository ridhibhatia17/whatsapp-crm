$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    $first = Read-Host 'New CRM admin password (15 or more characters)' -AsSecureString
    $again = Read-Host 'Repeat password' -AsSecureString
    $secret = [System.Net.NetworkCredential]::new('', $first).Password
    if ($secret -cne [System.Net.NetworkCredential]::new('', $again).Password) { throw 'Passwords do not match' }
    $env:CRM_NEW_SECRET = $secret
    node change-admin.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Password change failed' }
} finally {
    Remove-Item Env:CRM_NEW_SECRET -ErrorAction SilentlyContinue
    $secret = $null
    Pop-Location
}
