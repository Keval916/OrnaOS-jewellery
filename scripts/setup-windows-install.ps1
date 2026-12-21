<#
  OrnaOS first-time setup for a Windows PC.

  What it does:
    1. Installs PostgreSQL 17 and Node.js LTS with winget (skipped if already present).
    2. Creates the "ornaos" database.
    3. Sets user environment variables the desktop app reads: DATABASE_URL, AUTH_SECRET,
       AUTH_TRUST_HOST, NEXTAUTH_URL. Nothing is written into the installed app folder.
    4. Creates the database tables from schema.sql (shipped next to this script in the installed app).

  The owner account is created in the app on first launch (the Setup screen).

  Usage (PowerShell, run as the user who will use the app):
    powershell -ExecutionPolicy Bypass -File scripts\setup-windows-install.ps1
    powershell -ExecutionPolicy Bypass -File scripts\setup-windows-install.ps1 -RepoPath C:\OrnaOS-jewellery
#>
param(
  [string]$RepoPath = "",
  [string]$SchemaFile = (Join-Path $PSScriptRoot "schema.sql"),
  [string]$PgSuperPassword = ""
)

$ErrorActionPreference = "Stop"
function Step($m) { Write-Host "`n== $m" -ForegroundColor Cyan }
function Ok($m) { Write-Host "  OK  $m" -ForegroundColor Green }
function Warn($m) { Write-Host "  !!  $m" -ForegroundColor Yellow }

function New-RandomSecret([int]$bytes, [string]$kind) {
  $buf = New-Object byte[] $bytes
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($buf)
  $rng.Dispose()
  if ($kind -eq "hex") { return -join ($buf | ForEach-Object { $_.ToString("x2") }) }
  return [Convert]::ToBase64String($buf)
}

function Find-Psql {
  $cmd = Get-Command psql.exe -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $candidates = Get-ChildItem "C:\Program Files\PostgreSQL" -Filter psql.exe -Recurse -ErrorAction SilentlyContinue | Sort-Object FullName -Descending
  if ($candidates) { return $candidates[0].FullName }
  return $null
}

if (-not (Get-Command winget.exe -ErrorAction SilentlyContinue)) {
  throw "winget is required (Windows 10 1809+ / Windows 11, or install 'App Installer' from the Microsoft Store)."
}

Step "1/5 Node.js LTS"
if (Get-Command node.exe -ErrorAction SilentlyContinue) {
  $major = [int]((node -v) -replace '^v(\d+).*', '$1')
  if ($major -ge 22) { Ok "Node $(node -v) found" } else { Warn "Node $(node -v) is older than 22. Installing LTS." ; winget install -e --id OpenJS.NodeJS.LTS --silent --accept-source-agreements --accept-package-agreements }
} else {
  winget install -e --id OpenJS.NodeJS.LTS --silent --accept-source-agreements --accept-package-agreements
}

Step "2/5 PostgreSQL 17"
$psql = Find-Psql
if (-not $psql) {
  if (-not $PgSuperPassword) { $PgSuperPassword = New-RandomSecret 18 "hex" }
  Write-Host "  Installing PostgreSQL 17 (this takes a few minutes)..."
  winget install -e --id PostgreSQL.PostgreSQL.17 --silent --accept-source-agreements --accept-package-agreements `
    --override "--mode unattended --unattendedmodeui none --superpassword $PgSuperPassword --serverport 5432"
  $psql = Find-Psql
  if (-not $psql) { throw "PostgreSQL installed but psql.exe was not found. Reopen PowerShell and run this script again." }
  Ok "PostgreSQL installed. Superuser password: $PgSuperPassword  (store it somewhere safe; it is not saved anywhere else)"
} else {
  Ok "PostgreSQL found at $psql"
  if (-not $PgSuperPassword) {
    $secure = Read-Host "Enter the PostgreSQL 'postgres' superuser password" -AsSecureString
    $PgSuperPassword = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
  }
}

Step "3/5 Database"
$env:PGPASSWORD = $PgSuperPassword
$exists = & $psql -h localhost -p 5432 -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname='ornaos'"
if ($exists -ne "1") {
  & $psql -h localhost -p 5432 -U postgres -c "CREATE DATABASE ornaos ENCODING 'UTF8';" | Out-Null
  Ok "Created database 'ornaos'"
} else { Ok "Database 'ornaos' already exists" }
$DbUrl = "postgresql://postgres:$([uri]::EscapeDataString($PgSuperPassword))@localhost:5432/ornaos?schema=public"
Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue

Step "4/5 App environment (user variables)"
$existingSecret = [Environment]::GetEnvironmentVariable("AUTH_SECRET", "User")
$authSecret = if ($existingSecret -and $existingSecret.Length -ge 32) { $existingSecret } else { New-RandomSecret 48 "b64" }
[Environment]::SetEnvironmentVariable("DATABASE_URL", $DbUrl, "User")
[Environment]::SetEnvironmentVariable("AUTH_SECRET", $authSecret, "User")
[Environment]::SetEnvironmentVariable("AUTH_TRUST_HOST", "true", "User")
[Environment]::SetEnvironmentVariable("NEXTAUTH_URL", "http://localhost:3000", "User")
Ok "DATABASE_URL, AUTH_SECRET, AUTH_TRUST_HOST, NEXTAUTH_URL saved for this Windows user"
Warn "Open OrnaOS again after this script finishes so it picks up the new variables."

Step "5/5 Database schema"
if (Test-Path $SchemaFile) {
  $env:PGPASSWORD = $PgSuperPassword
  & $psql -h localhost -p 5432 -U postgres -d ornaos -v ON_ERROR_STOP=1 -q -f $SchemaFile
  if ($LASTEXITCODE -ne 0) { throw "Applying the database schema failed. See the messages above." }
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
  Ok "Database tables created from $SchemaFile"
} elseif ($RepoPath) {
  if (-not (Test-Path (Join-Path $RepoPath "prisma\schema.prisma"))) { throw "No prisma\schema.prisma under $RepoPath" }
  Push-Location $RepoPath
  try {
    npm ci
    npx prisma generate
    npx prisma db push
    Ok "Schema pushed to 'ornaos'"
  } finally { Pop-Location }
} else {
  throw "Schema file not found: $SchemaFile"
}

Write-Host "`nSetup finished. Open OrnaOS; on first launch create the company and owner account." -ForegroundColor Green
