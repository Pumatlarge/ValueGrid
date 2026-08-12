param([string]$Version = "2.2.0", [int]$Port = 4197)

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
$executable = Join-Path $releaseRoot "ValueGrid-v$Version-portable\ValueGrid.exe"
if (-not (Test-Path -LiteralPath $executable)) { throw "Missing packaged executable: $executable" }
$arguments = '"{0}" --port {1}' -f $resolvedSmoke, $Port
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
