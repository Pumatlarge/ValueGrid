param(
    [string]$Version = "",
    [switch]$SkipInstaller
)

$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$projectVersion = (Get-Content -LiteralPath (Join-Path $projectRoot "package.json") -Raw | ConvertFrom-Json).version
if (-not $Version) { $Version = $projectVersion }
if ($Version -ne $projectVersion) { throw "Release version must match package.json ($projectVersion)." }
$generatedRoot = Join-Path $projectRoot ".cache\build"
$buildRoot = Join-Path $generatedRoot "release"
$pyinstallerRoot = Join-Path $buildRoot "pyinstaller"
$modelPackageRoot = Join-Path $buildRoot "models"
$releaseFolderName = "Release"
$releaseRoot = [IO.Path]::GetFullPath((Join-Path (Split-Path $projectRoot -Parent) $releaseFolderName))
$portableName = "ValueGrid-v$Version-portable"
$portableRoot = Join-Path $releaseRoot $portableName
$zipPath = Join-Path $releaseRoot "$portableName.zip"

function Reset-GeneratedDirectory([string]$Path, [string]$AllowedRoot) {
    $fullPath = [System.IO.Path]::GetFullPath($Path)
    $fullAllowedRoot = [System.IO.Path]::GetFullPath($AllowedRoot).TrimEnd('\') + '\'
    if (-not $fullPath.StartsWith($fullAllowedRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "Refusing to reset path outside generated root: $fullPath"
    }
    if (Test-Path -LiteralPath $fullPath) {
        Remove-Item -LiteralPath $fullPath -Recurse -Force
    }
    New-Item -ItemType Directory -Path $fullPath -Force | Out-Null
}

function Find-PackagingPython {
    $candidates = @(
        $env:VALUEGRID_PACKAGING_PYTHON,
        (Join-Path $projectRoot ".venv\Scripts\python.exe"),
        (Join-Path $projectRoot ".cache\envs\packaging-venv\Scripts\python.exe"),
        (Get-Command python.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -First 1)
    ) | Where-Object { $_ -and (Test-Path -LiteralPath $_) }
    foreach ($candidate in $candidates) {
        & $candidate -m PyInstaller --version *> $null
        if ($LASTEXITCODE -eq 0) { return $candidate }
    }
    throw "Python with PyInstaller was not found. Install PyInstaller 6 or newer."
}

function Find-InnoCompiler {
    $candidates = @(
        (Join-Path $env:LOCALAPPDATA "Programs\Inno Setup 7\ISCC.exe"),
        (Join-Path $env:LOCALAPPDATA "Programs\Inno Setup 6\ISCC.exe"),
        "C:\Program Files\Inno Setup 7\ISCC.exe",
        "C:\Program Files (x86)\Inno Setup 6\ISCC.exe"
    )
    return $candidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
}

Reset-GeneratedDirectory $buildRoot $generatedRoot
$modelFiles = @(Get-ChildItem -LiteralPath (Join-Path $projectRoot "workbooks\models") -Filter "*.xlsx" -File)
if ($modelFiles.Count -ne 40) { throw "Expected 40 model templates, found $($modelFiles.Count)." }
New-Item -ItemType Directory -Path $modelPackageRoot -Force | Out-Null
foreach ($modelFile in $modelFiles) { Copy-Item -LiteralPath $modelFile.FullName -Destination $modelPackageRoot }
if (Test-Path -LiteralPath $portableRoot) {
    $resolvedRelease = [System.IO.Path]::GetFullPath($releaseRoot).TrimEnd('\') + '\'
    $resolvedPortable = [System.IO.Path]::GetFullPath($portableRoot)
    if (-not $resolvedPortable.StartsWith($resolvedRelease, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "Refusing to replace portable output outside the release directory."
    }
    Remove-Item -LiteralPath $portableRoot -Recurse -Force
}
New-Item -ItemType Directory -Path $releaseRoot -Force | Out-Null

$iconPath = Join-Path $PSScriptRoot "valuation-desk.ico"
$magick = Get-Command magick.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -First 1
if ($magick) {
    & $magick (Join-Path $projectRoot "src\favicon.svg") -background none -define icon:auto-resize=256,128,64,48,32,16 $iconPath
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $iconPath)) { throw "Application icon generation failed." }
} elseif (-not (Test-Path -LiteralPath $iconPath) -or (Get-Item -LiteralPath $iconPath).Length -lt 1024) {
    throw "ImageMagick is unavailable and the checked-in ValueGrid icon is missing or invalid."
} else {
    Write-Host "ImageMagick not found; using the checked-in ValueGrid icon."
}

$python = Find-PackagingPython
$dataFiles = @(
    "archetypes-codex.json",
    "industry-nodes-codex.json",
    "industry-mappings-codex.json",
    "companies-codex.json",
    "diagnostic-rules-codex.json",
    "playbooks-codex.json",
    "model-manifest-codex.json",
    "metadata-codex.json",
    "gics-2025-codex.json",
    "diagnostic-benchmarks-codex.json",
    "model-review-codex.json",
    "i18n-en-codex.json"
)

$arguments = @(
    "-m", "PyInstaller",
    "--noconfirm", "--clean", "--onedir", "--windowed",
    "--name", "ValueGrid",
    "--icon", $iconPath,
    "--version-file", (Join-Path $PSScriptRoot "version-info.txt"),
    "--distpath", (Join-Path $pyinstallerRoot "dist"),
    "--workpath", (Join-Path $pyinstallerRoot "work"),
    "--specpath", (Join-Path $pyinstallerRoot "spec"),
    "--collect-all", "openpyxl",
    "--add-data", "$(Join-Path $projectRoot 'src\index.html');src",
    "--add-data", "$(Join-Path $projectRoot 'src\app.js');src",
    "--add-data", "$(Join-Path $projectRoot 'src\i18n.js');src",
    "--add-data", "$(Join-Path $projectRoot 'src\styles.css');src",
    "--add-data", "$(Join-Path $projectRoot 'src\favicon.svg');src",
    "--add-data", "$iconPath;.",
    "--add-data", "$(Join-Path $projectRoot 'src\assets');src\assets",
    "--add-data", "$(Join-Path $projectRoot 'LICENSE');.",
    "--add-data", "$(Join-Path $projectRoot 'NOTICE.md');.",
    "--add-data", "$(Join-Path $projectRoot 'package.json');.",
    "--add-data", "$modelPackageRoot;workbooks\models",
    "--add-data", "$(Join-Path $PSScriptRoot 'README-release.md');."
)
foreach ($file in $dataFiles) {
    $arguments += @("--add-data", "$(Join-Path $projectRoot "data\$file");data")
}
$arguments += (Join-Path $projectRoot "scripts\local-server.py")

& $python @arguments
if ($LASTEXITCODE -ne 0) { throw "PyInstaller build failed with exit code $LASTEXITCODE." }

$builtApplication = Join-Path $pyinstallerRoot "dist\ValueGrid"
if (-not (Test-Path -LiteralPath (Join-Path $builtApplication "ValueGrid.exe"))) {
    throw "Packaged application executable was not generated."
}
Copy-Item -LiteralPath $builtApplication -Destination $portableRoot -Recurse -Force

if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
Compress-Archive -Path (Join-Path $portableRoot "*") -DestinationPath $zipPath -CompressionLevel Optimal

if (-not $SkipInstaller) {
    $iscc = Find-InnoCompiler
    if (-not $iscc) { throw "Inno Setup compiler was not found. Install Inno Setup 6 or 7, or use -SkipInstaller." }
    & $iscc "/DAppVersion=$Version" "/DSourceDir=$portableRoot" "/DOutputDir=$releaseRoot" (Join-Path $PSScriptRoot "valuation-desk.iss")
    if ($LASTEXITCODE -ne 0) { throw "Inno Setup build failed with exit code $LASTEXITCODE." }
}

$artifacts = Get-ChildItem -LiteralPath $releaseRoot -File | Where-Object { $_.Name -like "*$Version*" }
$hashLines = foreach ($artifact in $artifacts) {
    $hash = Get-FileHash -LiteralPath $artifact.FullName -Algorithm SHA256
    "$($hash.Hash.ToLowerInvariant())  $($artifact.Name)"
}
$hashLines | Set-Content -LiteralPath (Join-Path $releaseRoot "SHA256SUMS.txt") -Encoding UTF8
$artifacts | Select-Object Name, Length, LastWriteTime
