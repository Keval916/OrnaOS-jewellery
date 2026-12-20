param([switch]$Demo)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $Root

Write-Host "=== OrnaOS Local Environment Setup (Nexovio Digital Solutions) ===" -ForegroundColor Cyan

# 1. Portable PostgreSQL 17 setup if not present
$PgBin = "$Root\runtime\pgsql\bin"
$PgData = "$Root\data\pgdata"
if (!(Test-Path "$PgBin\postgres.exe")) {
  Write-Host "[1/5] Downloading PostgreSQL 17.12 Windows binaries..."
  New-Item -ItemType Directory -Force -Path "$Root\runtime\downloads" | Out-Null
  $PgZip = "$Root\runtime\downloads\pgsql17.zip"
  curl.exe -L -s -S "https://get.enterprisedb.com/postgresql/postgresql-17.12-4-windows-x64-binaries.zip" -o $PgZip
  New-Item -ItemType Directory -Force -Path "$Root\runtime\pg_fast" | Out-Null
  tar.exe -xf $PgZip -C "$Root\runtime\pg_fast" --exclude="pgsql/pgAdmin 4*" --exclude="pgsql/doc*"
  Move-Item "$Root\runtime\pg_fast\pgsql" "$Root\runtime\pgsql" -Force
  Remove-Item "$Root\runtime\pg_fast" -Recurse -Force -ErrorAction SilentlyContinue
}

if (!(Test-Path "$PgData\PG_VERSION")) {
  Write-Host "[2/5] Initializing local PostgreSQL database cluster..."
  New-Item -ItemType Directory -Force -Path "$Root\data" | Out-Null
  $PwFile = "$Root\runtime\pg_pw.txt"
  Set-Content -Path $PwFile -Value "ornaos_local" -NoNewline -Encoding ASCII
  & "$PgBin\initdb.exe" -D $PgData -U postgres -A scram-sha-256 --pwfile=$PwFile -E UTF8 --locale=C
  Remove-Item $PwFile -Force
}

& "$PgBin\pg_ctl.exe" -D $PgData -l "$Root\data\postgres.log" -o "-p 5432" start
$env:PGPASSWORD = "ornaos_local"
$dbExists = & "$PgBin\psql.exe" -h 127.0.0.1 -p 5432 -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname='ornaos'"
if ($dbExists -ne "1") {
  & "$PgBin\createdb.exe" -h 127.0.0.1 -p 5432 -U postgres ornaos
}

$EnvFile = "$Root\.env"
if (!(Test-Path $EnvFile)) {
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $secretBytes = New-Object byte[] 48
  $rng.GetBytes($secretBytes)
  $rng.Dispose()
  $authSecret = [Convert]::ToBase64String($secretBytes)
  @(
    'DATABASE_URL="postgresql://postgres:ornaos_local@localhost:5432/ornaos?schema=public"'
    "AUTH_SECRET=`"$authSecret`""
    'AUTH_TRUST_HOST=true'
    'NEXTAUTH_URL="http://localhost:3000"'
    'PG_BIN_DIR="./runtime/pgsql/bin"'
  ) | Set-Content -Path $EnvFile -Encoding ASCII
  Write-Host "Generated a unique AUTH_SECRET in .env. Keep this file private." -ForegroundColor Green
} else {
  $envText = Get-Content $EnvFile -Raw
  if ($envText -notmatch '(?m)^AUTH_SECRET=') {
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $secretBytes = New-Object byte[] 48
    $rng.GetBytes($secretBytes)
    $rng.Dispose()
    $authSecret = [Convert]::ToBase64String($secretBytes)
    Add-Content -Path $EnvFile -Value "`nAUTH_SECRET=`"$authSecret`"" -Encoding ASCII
    Write-Host "Generated an AUTH_SECRET in the existing .env. Keep this file private." -ForegroundColor Green
  } elseif ($envText -match '(?i)change[-_]in[-_]production|replace[-_]me|development[-_]only') {
    Write-Warning "AUTH_SECRET is a placeholder. Replace it with a unique random value before using owner setup."
  }
}

# 2. Whisper.cpp binary + multilingual tiny model
$WhisperDir = "$Root\runtime\whisper"
if (!(Test-Path "$WhisperDir\whisper-cli.exe")) {
  Write-Host "[3/5] Setting up local whisper.cpp runtime..."
  New-Item -ItemType Directory -Force -Path $WhisperDir | Out-Null
  try {
    $rels = Invoke-RestMethod -Uri "https://api.github.com/repos/ggml-org/whisper.cpp/releases?per_page=5" -TimeoutSec 15
    $asset = $null
    foreach ($r in $rels) {
      $asset = $r.assets | Where-Object { $_.name -eq 'whisper-bin-x64.zip' } | Select-Object -First 1
      if ($asset) { break }
    }
    if ($asset) {
      $wZip = "$Root\runtime\downloads\whisper-bin-x64.zip"
      curl.exe -L -s -S $asset.browser_download_url -o $wZip
      tar.exe -xf $wZip -C $WhisperDir
      if (Test-Path "$WhisperDir\Release\whisper-cli.exe") {
        Copy-Item "$WhisperDir\Release\*" $WhisperDir -Force
      }
    }
    if (!(Test-Path "$WhisperDir\ggml-tiny.bin")) {
      curl.exe -L -s -S "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin" -o "$WhisperDir\ggml-tiny.bin"
    }
  } catch {
    Write-Warning "Could not download whisper.cpp automatically; browser/text voice fallback remains available."
  }
}

# 3. Ollama models
$OllamaExe = "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe"
if (Test-Path $OllamaExe) {
  Write-Host "[4/5] Pulling local Ollama AI models (qwen2.5:1.5b & moondream)..."
  Start-Process -FilePath $OllamaExe -ArgumentList "serve" -WindowStyle Hidden -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 2
  & $OllamaExe pull qwen2.5:1.5b
  & $OllamaExe pull moondream
} else {
  Write-Warning "Ollama not found at $OllamaExe. Install Ollama for local LLM/Vision features."
}

# 4. Node packages, Prisma & Seed
Write-Host "[5/5] Installing Node dependencies, pushing schema, and seeding demo data..."
if (!(Test-Path "$Root\node_modules")) {
  npm install --legacy-peer-deps
}
npx prisma generate
npx prisma db push
if ($Demo) {
  if (!$env:DEMO_PASSWORD -or $env:DEMO_PASSWORD.Length -lt 12) {
    throw "Set DEMO_PASSWORD to a unique 12+ character value before using -Demo."
  }
  $env:DEMO_MODE = "true"
  $env:NEXT_PUBLIC_DEMO_MODE = "true"
  $env:NEXT_PUBLIC_DEMO_PASSWORD = $env:DEMO_PASSWORD
  npx tsx prisma/seed.ts
} else {
  Write-Host "Skipping demo seed. The first launch will create an owner at http://localhost:3000/setup."
}
npm run build

Write-Host "Setup complete! Double-click start-ornaos.bat to launch OrnaOS." -ForegroundColor Green
