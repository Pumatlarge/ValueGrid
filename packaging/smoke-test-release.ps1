param([string]$Version = "3.0.1", [int]$Port = 4287)

$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$generatedRoot = Join-Path $projectRoot ".cache\build"
$smokeRoot = Join-Path $generatedRoot "release-smoke-valuegrid"
$resolvedSmoke = [System.IO.Path]::GetFullPath($smokeRoot)
$allowedRoot = [System.IO.Path]::GetFullPath($generatedRoot).TrimEnd('\') + '\'
if (-not $resolvedSmoke.StartsWith($allowedRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Unsafe smoke-test path: $resolvedSmoke"
}
if (Test-Path -LiteralPath $resolvedSmoke) {
    Remove-Item -LiteralPath $resolvedSmoke -Recurse -Force
}
New-Item -ItemType Directory -Path $resolvedSmoke -Force | Out-Null

$releaseFolderName = "Release"
$releaseRoot = (Resolve-Path (Join-Path (Split-Path $projectRoot -Parent) $releaseFolderName)).Path
$portableZip = Join-Path $releaseRoot "ValueGrid-v$Version-portable.zip"
if (-not (Test-Path -LiteralPath $portableZip)) { throw "Missing portable ZIP: $portableZip" }
$zipExtractRoot = Join-Path $generatedRoot "release-smoke-zip-valuegrid"
$resolvedZipExtract = [System.IO.Path]::GetFullPath($zipExtractRoot)
if (-not $resolvedZipExtract.StartsWith($allowedRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Unsafe ZIP extraction path: $resolvedZipExtract"
}
if (Test-Path -LiteralPath $resolvedZipExtract) {
    Remove-Item -LiteralPath $resolvedZipExtract -Recurse -Force
}
New-Item -ItemType Directory -Path $resolvedZipExtract -Force | Out-Null
Expand-Archive -LiteralPath $portableZip -DestinationPath $resolvedZipExtract
$executable = Join-Path $resolvedZipExtract "ValueGrid.exe"
if (-not (Test-Path -LiteralPath $executable)) { throw "Missing packaged executable: $executable" }
$arguments = '"{0}" --port {1} --no-open-browser' -f $resolvedSmoke, $Port
$process = Start-Process -FilePath $executable -ArgumentList "--data-root $arguments" -WindowStyle Hidden -PassThru
try {
    $health = $null
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        Start-Sleep -Milliseconds 250
        try {
            $health = Invoke-RestMethod "http://127.0.0.1:$Port/api/health" -TimeoutSec 1
            break
        } catch {}
    }
    if ($null -eq $health) { throw "Packaged ValueGrid did not become ready." }
    $languagePack = Invoke-RestMethod "http://127.0.0.1:$Port/data/i18n-en-codex.json" -TimeoutSec 5
    $html = Invoke-WebRequest "http://127.0.0.1:$Port/index.html" -UseBasicParsing -TimeoutSec 5
    [pscustomobject]@{
        HealthAppId = $health.appId
        Version = $health.version
        LanguageEntries = @($languagePack.PSObject.Properties).Count
        HtmlBrand = $html.Content -match "VALUEGRID"
        WorkspaceCreated = Test-Path (Join-Path $resolvedSmoke "data\user-workspace-codex.json")
    }
} finally {
    if (-not $process.HasExited) { Stop-Process -Id $process.Id -Force }
}

$doubleClickRoot = Join-Path $generatedRoot "release-double-click-valuegrid"
$doubleClickMarker = Join-Path $doubleClickRoot "browser-opened.txt"
$doubleClickLocalAppData = Join-Path $doubleClickRoot "LocalAppData"
if (Test-Path -LiteralPath $doubleClickRoot) {
    Remove-Item -LiteralPath $doubleClickRoot -Recurse -Force
}
New-Item -ItemType Directory -Path $doubleClickRoot -Force | Out-Null
$previousMarker = $env:VALUEGRID_BROWSER_OPEN_MARKER
$previousLocalAppData = $env:LOCALAPPDATA
$env:VALUEGRID_BROWSER_OPEN_MARKER = $doubleClickMarker
$env:LOCALAPPDATA = $doubleClickLocalAppData
$doubleClickProcess = Start-Process -FilePath $executable -WorkingDirectory $resolvedZipExtract -WindowStyle Hidden -PassThru
try {
    $doubleClickHealth = $null
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        Start-Sleep -Milliseconds 250
        if (-not (Test-Path -LiteralPath $doubleClickMarker)) { continue }
        $openedUrl = (Get-Content -LiteralPath $doubleClickMarker -Raw).Trim()
        try { $doubleClickHealth = Invoke-RestMethod ($openedUrl -replace '/index\.html$', '/api/health') -TimeoutSec 1 } catch {}
        if ($null -ne $doubleClickHealth) { break }
    }
    if ($null -eq $doubleClickHealth) { throw "Double-click ValueGrid did not become ready." }
    if (-not (Test-Path -LiteralPath $doubleClickMarker)) { throw "Double-click ValueGrid did not request a browser open." }
    $openedUrl = (Get-Content -LiteralPath $doubleClickMarker -Raw).Trim()
    if ($openedUrl -notmatch '^http://127\.0\.0\.1:(41(?:7[3-9]|[89][0-9])|42[0-9]{2})/index\.html$') {
        throw "Double-click ValueGrid requested an unexpected URL: $openedUrl"
    }
    $doubleClickWorkspace = Join-Path $doubleClickLocalAppData "ValueGrid\data\user-workspace-codex.json"
    if (-not (Test-Path -LiteralPath $doubleClickWorkspace)) { throw "Double-click ValueGrid did not create its local workspace." }
    [pscustomobject]@{
        DoubleClickAppId = $doubleClickHealth.appId
        DoubleClickBrowserTriggered = $true
        DoubleClickBrowserUrl = $openedUrl
        DoubleClickWorkspaceCreated = $true
    }
} finally {
    if (-not $doubleClickProcess.HasExited) { Stop-Process -Id $doubleClickProcess.Id -Force }
    if ($null -eq $previousMarker) {
        Remove-Item Env:VALUEGRID_BROWSER_OPEN_MARKER -ErrorAction SilentlyContinue
    } else {
        $env:VALUEGRID_BROWSER_OPEN_MARKER = $previousMarker
    }
    if ($null -eq $previousLocalAppData) {
        Remove-Item Env:LOCALAPPDATA -ErrorAction SilentlyContinue
    } else {
        $env:LOCALAPPDATA = $previousLocalAppData
    }
}
