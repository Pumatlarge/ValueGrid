param([string]$Version = "2.2.1", [int]$Port = 4198)

$ErrorActionPreference = "Stop"
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$buildRoot = [System.IO.Path]::GetFullPath((Join-Path $projectRoot ".cache\build"))
$installRoot = Join-Path $buildRoot "installer-smoke-valuegrid"
$dataRoot = Join-Path $buildRoot "installer-smoke-data"
foreach ($target in @($installRoot, $dataRoot)) {
    $resolved = [System.IO.Path]::GetFullPath($target)
    $allowed = $buildRoot.TrimEnd('\') + '\'
    if (-not $resolved.StartsWith($allowed, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "Unsafe installer smoke-test path: $resolved"
    }
    if (Test-Path -LiteralPath $resolved) { Remove-Item -LiteralPath $resolved -Recurse -Force }
}

$releaseFolderName = "Release"
$releaseRoot = (Resolve-Path (Join-Path (Split-Path $projectRoot -Parent) $releaseFolderName)).Path
$installer = Get-ChildItem -LiteralPath $releaseRoot -File |
    Where-Object { $_.Name -like "ValueGrid-*v$Version-Setup.exe" } |
    Select-Object -ExpandProperty FullName -First 1
if (-not $installer) { throw "Missing ValueGrid v$Version installer." }
$installArguments = '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /MERGETASKS="!desktopicon" /DIR="{0}"' -f $installRoot
$install = Start-Process -FilePath $installer -ArgumentList $installArguments -Wait -PassThru
if ($install.ExitCode -ne 0) { throw "Installer failed with exit code $($install.ExitCode)." }

$executable = Join-Path $installRoot "ValueGrid.exe"
$uninstaller = Join-Path $installRoot "unins000.exe"
if (-not (Test-Path -LiteralPath $executable)) { throw "Installed executable is missing." }
$serverArguments = '--data-root "{0}" --port {1} --no-open-browser' -f $dataRoot, $Port
$process = Start-Process -FilePath $executable -ArgumentList $serverArguments -WindowStyle Hidden -PassThru
try {
    $health = $null
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        Start-Sleep -Milliseconds 250
        try { $health = Invoke-RestMethod "http://127.0.0.1:$Port/api/health" -TimeoutSec 1; break } catch {}
    }
    if ($null -eq $health) { throw "Installed ValueGrid did not become ready." }
    [pscustomobject]@{
        Installed = $true
        HealthAppId = $health.appId
        Version = $health.version
        WorkspaceCreated = Test-Path (Join-Path $dataRoot "data\user-workspace-codex.json")
    }
} finally {
    if (-not $process.HasExited) { Stop-Process -Id $process.Id -Force }
    if (Test-Path -LiteralPath $uninstaller) {
        $uninstall = Start-Process -FilePath $uninstaller -ArgumentList "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART" -Wait -PassThru
        if ($uninstall.ExitCode -ne 0) { throw "Uninstaller failed with exit code $($uninstall.ExitCode)." }
    }
}
