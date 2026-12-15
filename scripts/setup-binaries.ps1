param(
    [string]$SingBoxVersion = "1.14.4",
    [string]$WintunVersion = "0.14.1",
    [switch]$Force
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

# Ensure TLS 1.2 / 1.3 for GitHub Releases & Wintun downloads in Windows PowerShell 5.1+
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 -bor 3072
Add-Type -AssemblyName System.IO.Compression.FileSystem

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$EmbeddedDir = Join-Path $ProjectRoot "src-tauri\embedded"

if (-not (Test-Path $EmbeddedDir)) {
    New-Item -ItemType Directory -Path $EmbeddedDir -Force | Out-Null
}

$SingBoxExe = Join-Path $EmbeddedDir "sing-box.exe"
$WintunDll  = Join-Path $EmbeddedDir "wintun.dll"

$NeedSingBox = $Force -or (-not (Test-Path $SingBoxExe)) -or ((Get-Item $SingBoxExe).Length -lt 1000000)
$NeedWintun  = $Force -or (-not (Test-Path $WintunDll))  -or ((Get-Item $WintunDll).Length -lt 100000)

if ((-not $NeedSingBox) -and (-not $NeedWintun)) {
    Write-Host "[Manja VPN] Embedded binaries (sing-box.exe & wintun.dll) are already installed." -ForegroundColor Green
    exit 0
}

$TempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("manja_vpn_setup_" + [System.Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $TempDir -Force | Out-Null

try {
    if ($NeedSingBox) {
        $SingBoxUrl = "https://github.com/SagerNet/sing-box/releases/download/v$SingBoxVersion/sing-box-$SingBoxVersion-windows-amd64.zip"
        $SingBoxZip = Join-Path $TempDir "sing-box.zip"
        $SingBoxExtract = Join-Path $TempDir "sing-box"

        Write-Host "[Manja VPN] Downloading sing-box v$SingBoxVersion (windows-amd64)..." -ForegroundColor Cyan
        Invoke-WebRequest -Uri $SingBoxUrl -OutFile $SingBoxZip -UseBasicParsing

        Write-Host "[Manja VPN] Extracting sing-box.exe to src-tauri/embedded/..." -ForegroundColor Cyan
        [System.IO.Compression.ZipFile]::ExtractToDirectory($SingBoxZip, $SingBoxExtract)

        $ExtractedExe = Get-ChildItem -Path $SingBoxExtract -Filter "sing-box.exe" -Recurse | Select-Object -First 1
        if (-not $ExtractedExe) {
            throw "sing-box.exe was not found inside downloaded archive."
        }

        Copy-Item -Path $ExtractedExe.FullName -Destination $SingBoxExe -Force
        Write-Host "[OK] Installed src-tauri/embedded/sing-box.exe" -ForegroundColor Green
    } else {
        Write-Host "[OK] src-tauri/embedded/sing-box.exe already exists (skipping)." -ForegroundColor DarkGreen
    }

    if ($NeedWintun) {
        $WintunUrl = "https://www.wintun.net/builds/wintun-$WintunVersion.zip"
        $WintunZip = Join-Path $TempDir "wintun.zip"
        $WintunExtract = Join-Path $TempDir "wintun"

        Write-Host "[Manja VPN] Downloading Wintun v$WintunVersion kernel driver..." -ForegroundColor Cyan
        Invoke-WebRequest -Uri $WintunUrl -OutFile $WintunZip -UseBasicParsing

        Write-Host "[Manja VPN] Extracting amd64 wintun.dll to src-tauri/embedded/..." -ForegroundColor Cyan
        [System.IO.Compression.ZipFile]::ExtractToDirectory($WintunZip, $WintunExtract)

        $ExtractedDll = Join-Path $WintunExtract "wintun\bin\amd64\wintun.dll"
        if (-not (Test-Path $ExtractedDll)) {
            $FallbackDll = Get-ChildItem -Path $WintunExtract -Filter "wintun.dll" -Recurse | Where-Object { $_.FullName -match "amd64" } | Select-Object -First 1
            if (-not $FallbackDll) {
                throw "amd64 wintun.dll was not found inside downloaded archive."
            }
            $ExtractedDll = $FallbackDll.FullName
        }

        Copy-Item -Path $ExtractedDll -Destination $WintunDll -Force
        Write-Host "[OK] Installed src-tauri/embedded/wintun.dll" -ForegroundColor Green
    } else {
        Write-Host "[OK] src-tauri/embedded/wintun.dll already exists (skipping)." -ForegroundColor DarkGreen
    }

    Write-Host ""
    Write-Host "[Manja VPN] All required core binaries are ready in src-tauri/embedded/!" -ForegroundColor Green
}
finally {
    if (Test-Path $TempDir) {
        Remove-Item -Path $TempDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
