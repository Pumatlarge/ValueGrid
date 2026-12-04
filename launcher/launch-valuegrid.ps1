param([switch]$NoBrowser)

$ErrorActionPreference = "Stop"

$launcherRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Split-Path -Parent $launcherRoot
$expectedVersion = (Get-Content -LiteralPath (Join-Path $projectRoot "package.json") -Raw | ConvertFrom-Json).version
$venvPython = Join-Path $projectRoot ".venv\Scripts\python.exe"
$stateDir = Join-Path $projectRoot ".launcher"
$stdoutLog = Join-Path $stateDir "server-output.log"
$serverLog = Join-Path $stateDir "server.log"
$launcherErrorLog = Join-Path $stateDir "launcher-error.log"
$pidFile = Join-Path $stateDir "server.pid"

New-Item -ItemType Directory -Path $stateDir -Force | Out-Null

function Test-AppReady([int]$port) {
    try {
        $response = Invoke-WebRequest -Uri "http://127.0.0.1:$port/api/health" -UseBasicParsing -TimeoutSec 1
        if ($response.StatusCode -ne 200) { return $false }
        $health = $response.Content | ConvertFrom-Json
        return $health.status -eq "ok" -and $health.appId -eq "valuegrid" -and $health.version -eq $expectedVersion -and $health.appRoot -eq $projectRoot -and $health.dataRoot -eq $projectRoot
    }
    catch {
        return $false
    }
}

function Test-PortAvailable([int]$port) {
    $listener = $null
    try {
        $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $port)
        $listener.Start()
        return $true
    }
    catch {
        return $false
    }
    finally {
        if ($null -ne $listener) {
            try { $listener.Stop() } catch {}
        }
    }
}

try {
    $existingPort = 4173..4299 | Where-Object { if (Test-PortAvailable $_) { $false } else { Test-AppReady $_ } } | Select-Object -First 1
    if ($null -ne $existingPort) {
        if (-not $NoBrowser) { Start-Process "http://127.0.0.1:$existingPort/index.html" }
        exit 0
    }

    $port = 4173
    if (-not (Test-PortAvailable $port)) {
        $port = (4174..4299 | Where-Object { Test-PortAvailable $_ } | Select-Object -First 1)
    }
    if ($null -eq $port) {
        throw "No available local port was found in the 4173-4299 range."
    }

    $python = $null
    if (Test-Path -LiteralPath $venvPython) {
        $python = $venvPython
    }
    else {
        $pythonCommand = Get-Command python.exe -ErrorAction SilentlyContinue
        if ($null -ne $pythonCommand) {
            $python = $pythonCommand.Source
        }
    }
    if ($null -eq $python) {
        throw "Python 3.11+ was not found. Install Python and follow README.md."
    }

    Remove-Item -LiteralPath $stdoutLog -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $serverLog -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $launcherErrorLog -Force -ErrorAction SilentlyContinue
    $serverScript = Join-Path $projectRoot "scripts\local-server.py"
    if (-not (Test-Path -LiteralPath $serverScript)) {
        throw "The local research server script was not found: $serverScript"
    }
    # Start-Process receives one command-line string here so paths containing
    # spaces (for example `Single Projects`) stay intact.
    $serverArguments = '"{0}" --root "{1}" --port {2}' -f $serverScript, $projectRoot, $port
    $server = Start-Process -FilePath $python -ArgumentList $serverArguments -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput $stdoutLog -RedirectStandardError $serverLog -PassThru
    Set-Content -LiteralPath $pidFile -Value $server.Id -Encoding ASCII

    $ready = $false
    for ($attempt = 0; $attempt -lt 30; $attempt++) {
        Start-Sleep -Milliseconds 250
        if (Test-AppReady $port) {
            $ready = $true
            break
        }
        if ($server.HasExited) {
            break
        }
    }
    if (-not $ready) {
        $detail = ""
        if (Test-Path -LiteralPath $serverLog) {
            $detail = (Get-Content -LiteralPath $serverLog -Raw -ErrorAction SilentlyContinue)
        }
        throw "The local server did not start. $detail"
    }

    if (-not $NoBrowser) { Start-Process "http://127.0.0.1:$port/index.html" }
    exit 0
}
catch {
    $message = $_.Exception.Message
    Set-Content -LiteralPath $launcherErrorLog -Value $message -Encoding UTF8
    # Keep this launcher source ASCII-only so Windows PowerShell 5.1 can parse
    # it reliably even when the project path contains Chinese characters.
    Write-Host "ValueGrid could not start." -ForegroundColor Red
    Write-Host $message
    Write-Host "Log: $launcherErrorLog"
    exit 1
}
