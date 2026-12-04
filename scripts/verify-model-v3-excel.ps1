param(
  [string]$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")),
  [string]$CasesFile = "qa/model-v3-golden-cases-codex.json",
  [string]$ReportFile = "qa/reports/model-v3-excel-native-codex.json",
  [string]$ModelIds = ""
)

$ErrorActionPreference = "Stop"
$rootPath = [System.IO.Path]::GetFullPath($Root)
$casesPath = Join-Path $rootPath $CasesFile
$reportPath = Join-Path $rootPath $ReportFile
$manifest = Get-Content (Join-Path $rootPath "data/model-manifest-codex.json") -Raw -Encoding UTF8 | ConvertFrom-Json
if (-not [string]::IsNullOrWhiteSpace($ModelIds)) {
  $selectedIds = @($ModelIds.Split(",") | ForEach-Object { $_.Trim() })
  $manifest = @($manifest | Where-Object { $selectedIds -contains $_.modelId })
}
$cases = (Get-Content $casesPath -Raw -Encoding UTF8 | ConvertFrom-Json).cases
$caseGroups = $cases | Group-Object modelId
$results = [System.Collections.Generic.List[object]]::new()
$excel = $null

function Is-NumericValue($value) {
  return $null -ne $value -and $value -isnot [string] -and $value -isnot [System.DBNull]
}

function Calculate-ModelChain($workbook) {
  foreach ($name in @("Drivers", "Forecast", "Valuation", "Scenarios", "ReverseValuation", "Statements", "Checks", "Cover")) {
    try { $workbook.Worksheets.Item($name).Calculate() } catch {}
  }
}

try {
  $excel = New-Object -ComObject Excel.Application
  $excel.Visible = $false
  $excel.DisplayAlerts = $false
  $excel.AskToUpdateLinks = $false
  $excelVersion = $excel.Version

  foreach ($model in $manifest) {
    $fullPath = Join-Path $rootPath $model.file
    $workbook = $excel.Workbooks.Open($fullPath, 0, $false)
    Calculate-ModelChain $workbook
    $workbook.Save()
    $workbook.Close($true)
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($workbook) | Out-Null

    $workbook = $excel.Workbooks.Open($fullPath, 0, $false)
    Calculate-ModelChain $workbook
    $valuation = $workbook.Worksheets.Item("Valuation")
    $assumptions = $workbook.Worksheets.Item("Assumptions")
    $historical = $workbook.Worksheets.Item("Historical")
    $checks = $workbook.Worksheets.Item("Checks")
    $baseValue = $valuation.Range("B15").Value2
    $shockResults = [System.Collections.Generic.List[object]]::new()

    foreach ($test in ($caseGroups | Where-Object Name -eq $model.modelId).Group) {
      $input = $assumptions.Range($test.assumptionCell)
      $original = $input.Value2
      $numericOriginal = [double]$original
      $magnitude = if ([math]::Abs($numericOriginal) -lt 0.000001) { 0.1 } else { [math]::Abs($numericOriginal) * 0.10 }
      $input.Value2 = if ($test.direction -eq "+") { $numericOriginal + $magnitude } else { $numericOriginal - $magnitude }
      Calculate-ModelChain $workbook
      $shocked = $valuation.Range("B15").Value2
      $delta = if ((Is-NumericValue $baseValue) -and (Is-NumericValue $shocked)) { [double]$shocked - [double]$baseValue } else { $null }
      $passed = $null -ne $delta -and $(if ($test.expectedValueDirection -eq "decrease") { $delta -lt -0.0000001 } else { $delta -gt 0.0000001 })
      $shockResults.Add([ordered]@{
        caseId = $test.caseId
        driver = $test.driverStableId
        inputDirection = $test.direction
        expectedValueDirection = $test.expectedValueDirection
        baseValue = $baseValue
        shockedValue = $shocked
        delta = $delta
        passed = $passed
      })
      $input.Value2 = $original
      Calculate-ModelChain $workbook
      [System.Runtime.InteropServices.Marshal]::ReleaseComObject($input) | Out-Null
    }

    $formulaErrorCount = 0
    foreach ($sheet in $workbook.Worksheets) {
      try {
        $errorCells = $sheet.UsedRange.SpecialCells(-4123, 16)
        $formulaErrorCount += [int]$errorCells.Count
        [System.Runtime.InteropServices.Marshal]::ReleaseComObject($errorCells) | Out-Null
      } catch {}
      [System.Runtime.InteropServices.Marshal]::ReleaseComObject($sheet) | Out-Null
    }
    $baselineCheckStatus = $checks.Range("E16").Value2
    $driverCount = [int]$model.formulaAudit.driverCount
    $historyRange = $historical.Range("C5:E$($driverCount + 4)")
    $assumptions.Range("B5").Value2 = "Company"
    $historyRange.ClearContents()
    Calculate-ModelChain $workbook
    $companyMissingValue = $valuation.Range("B15").Value2
    $companyGuardPassed = $null -eq $companyMissingValue -or [string]::IsNullOrWhiteSpace([string]$companyMissingValue)
    $companyMissingCheckStatus = $checks.Range("E16").Value2
    $links = $workbook.LinkSources(1)
    $externalLinkCount = if ($null -eq $links) { 0 } elseif ($links -is [array]) { $links.Count } else { 1 }
    $workbook.Close($false)

    $results.Add([ordered]@{
      modelId = $model.modelId
      archetypeId = $model.archetypeId
      baseValue = $baseValue
      nativeReopen = $true
      formulaErrorCount = $formulaErrorCount
      externalLinkCount = $externalLinkCount
      baselineCheckStatus = $baselineCheckStatus
      companyMissingCheckStatus = $companyMissingCheckStatus
      companyModeMissingDataGuard = $companyGuardPassed
      shocks = $shockResults
    })
    foreach ($item in @($valuation, $assumptions, $historical, $checks, $historyRange, $workbook)) {
      if ($null -ne $item) { [System.Runtime.InteropServices.Marshal]::ReleaseComObject($item) | Out-Null }
    }
    Write-Host "$($model.modelId) native Excel complete"
  }
} finally {
  if ($null -ne $excel) {
    $excel.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($excel) | Out-Null
  }
  [gc]::Collect()
  [gc]::WaitForPendingFinalizers()
}

$allShocks = @($results | ForEach-Object { $_.shocks })
$summary = [ordered]@{
  models = $results.Count
  shockCases = $allShocks.Count
  shockPassed = @($allShocks | Where-Object passed).Count
  shockFailed = @($allShocks | Where-Object { -not $_.passed }).Count
  nativeReopenPassed = @($results | Where-Object nativeReopen).Count
  companyModeGuardPassed = @($results | Where-Object companyModeMissingDataGuard).Count
  baselineChecksPassed = @($results | Where-Object { $_['baselineCheckStatus'] -eq "OK" }).Count
  formulaErrorCount = (@($results | ForEach-Object { [int]$_['formulaErrorCount'] }) | Measure-Object -Sum).Sum
  externalLinkCount = (@($results | ForEach-Object { [int]$_['externalLinkCount'] }) | Measure-Object -Sum).Sum
}
$report = [ordered]@{
  schemaVersion = "3.0"
  generatedAt = [DateTime]::UtcNow.ToString("o")
  excelVersion = $excelVersion
  verdict = if ($summary.models -eq $manifest.Count -and $summary.shockPassed -eq ($manifest.Count * 3) -and $summary.companyModeGuardPassed -eq $manifest.Count -and $summary.baselineChecksPassed -eq $manifest.Count -and $summary.formulaErrorCount -eq 0 -and $summary.externalLinkCount -eq 0) { "PASS" } else { "FAIL" }
  evidenceBoundary = "Native Excel template calculation with illustrative placeholders; not company research-grade evidence."
  summary = $summary
  models = $results
}
New-Item -ItemType Directory -Force -Path (Split-Path $reportPath) | Out-Null
$report | ConvertTo-Json -Depth 12 | Set-Content $reportPath -Encoding UTF8
$report | ConvertTo-Json -Depth 4
if ($report.verdict -ne "PASS") { exit 1 }
