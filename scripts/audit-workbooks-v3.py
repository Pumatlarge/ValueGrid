from __future__ import annotations

import argparse
import hashlib
import json
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from openpyxl import load_workbook


ERROR_TOKENS = ("#REF!", "#DIV/0!", "#VALUE!", "#NAME?", "#N/A", "#NUM!", "#NULL!")
VOLATILE = re.compile(r"\b(OFFSET|INDIRECT|TODAY|NOW|RAND|RANDBETWEEN)\s*\(", re.I)


def formulas(sheet):
    if sheet is None:
        return []
    return [
        str(cell.value)
        for row in sheet.iter_rows()
        for cell in row
        if isinstance(cell.value, str) and cell.value.startswith("=")
    ]


def signature(items):
    normalized = [re.sub(r"\$?[A-Z]{1,3}\$?\d+", "CELL", value) for value in items]
    return hashlib.sha256("\n".join(normalized).encode("utf-8")).hexdigest()


def audit_folder(folder: Path):
    records = []
    signatures = Counter()
    for file in sorted(folder.glob("*.xlsx")):
        workbook = load_workbook(file, read_only=True, data_only=False, keep_links=True)
        all_formulas = []
        for sheet in workbook.worksheets:
            all_formulas.extend(formulas(sheet))
        forecast = formulas(workbook["Forecast"] if "Forecast" in workbook.sheetnames else None)
        valuation = formulas(workbook["Valuation"] if "Valuation" in workbook.sheetnames else None)
        scenarios = formulas(workbook["Scenarios"] if "Scenarios" in workbook.sheetnames else None)
        drivers = formulas(workbook["Drivers"] if "Drivers" in workbook.sheetnames else None)
        forecast_signature = signature(forecast)
        signatures[forecast_signature] += 1
        external = [value for value in all_formulas if re.search(r"\[[^\]]+\]", value)]
        errors = [value for value in all_formulas if any(token in value for token in ERROR_TOKENS)]
        volatile = [value for value in all_formulas if VOLATILE.search(value)]
        direct_scenario_multiplier = [
            value
            for value in scenarios
            if re.search(r"Valuation'?\!\$?B\$?(?:7|11)", value, re.I) and "*" in value
        ]
        record = {
            "file": file.name,
            "sheets": workbook.sheetnames,
            "formulaCount": len(all_formulas),
            "forecastFormulaCount": len(forecast),
            "forecastSignature": forecast_signature,
            "driversToForecastRefs": sum("Drivers" in value for value in forecast),
            "forecastToValuationRefs": sum("Forecast" in value for value in valuation),
            "driversAverageFormulaCount": sum("AVERAGE(" in value.upper() for value in drivers),
            "directFinalValueScenarioMultiplierCount": len(direct_scenario_multiplier),
            "externalFormulaLinkCount": len(external),
            "volatileFormulaCount": len(volatile),
            "formulaErrorTokenCount": len(errors),
            "hasModelMap": "ModelMap" in workbook.sheetnames,
            "hasHistorical": "Historical" in workbook.sheetnames,
            "hasReverseValuation": "ReverseValuation" in workbook.sheetnames,
            "has3A5E": False,
            "companyModeGuard": False,
        }
        if "Forecast" in workbook.sheetnames:
            years = [workbook["Forecast"].cell(4, column).value for column in range(3, 11)]
            record["has3A5E"] = len(years) == 8 and all(isinstance(year, int) for year in years)
        if "Valuation" in workbook.sheetnames:
            record["companyModeGuard"] = "COUNTBLANK" in str(workbook["Valuation"]["B6"].value)
        records.append(record)
        workbook.close()
    duplicate_groups = [count for count in signatures.values() if count > 1]
    return {
        "folder": str(folder),
        "workbooks": len(records),
        "records": records,
        "summary": {
            "uniqueForecastStructures": len(signatures),
            "duplicateForecastSignatureGroups": len(duplicate_groups),
            "modelsWithDriversToForecast": sum(x["driversToForecastRefs"] > 0 for x in records),
            "modelsWithForecastToValuation": sum(x["forecastToValuationRefs"] > 0 for x in records),
            "driversAverageFormulaCount": sum(x["driversAverageFormulaCount"] for x in records),
            "directFinalValueScenarioMultiplierCount": sum(x["directFinalValueScenarioMultiplierCount"] for x in records),
            "externalFormulaLinkCount": sum(x["externalFormulaLinkCount"] for x in records),
            "volatileFormulaCount": sum(x["volatileFormulaCount"] for x in records),
            "formulaErrorTokenCount": sum(x["formulaErrorTokenCount"] for x in records),
            "modelsWithModelMap": sum(x["hasModelMap"] for x in records),
            "modelsWith3A5E": sum(x["has3A5E"] for x in records),
            "modelsWithCompanyModeGuard": sum(x["companyModeGuard"] for x in records),
        },
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--before", required=True, type=Path)
    parser.add_argument("--after", required=True, type=Path)
    parser.add_argument("--json", required=True, type=Path)
    parser.add_argument("--markdown", required=True, type=Path)
    args = parser.parse_args()
    before = audit_folder(args.before)
    after = audit_folder(args.after)
    criteria = {
        "workbookCount": after["workbooks"] == 40,
        "independentForecastStructures": after["summary"]["uniqueForecastStructures"] == 40,
        "driversToForecast": after["summary"]["modelsWithDriversToForecast"] == 40,
        "forecastToValuation": after["summary"]["modelsWithForecastToValuation"] == 40,
        "noCrossDimensionAverage": after["summary"]["driversAverageFormulaCount"] == 0,
        "noFinalValueScenarioMultipliers": after["summary"]["directFinalValueScenarioMultiplierCount"] == 0,
        "noExternalLinks": after["summary"]["externalFormulaLinkCount"] == 0,
        "noVolatileFunctions": after["summary"]["volatileFormulaCount"] == 0,
        "noFormulaErrorTokens": after["summary"]["formulaErrorTokenCount"] == 0,
        "modelMap40": after["summary"]["modelsWithModelMap"] == 40,
        "periodPolicy40": after["summary"]["modelsWith3A5E"] == 40,
        "companyModeGuard40": after["summary"]["modelsWithCompanyModeGuard"] == 40,
    }
    report = {
        "schemaVersion": "3.0",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "verdict": "PASS" if all(criteria.values()) else "FAIL",
        "evidenceBoundary": "Template-level structural and formula audit only; no real company facts are asserted.",
        "before": before,
        "after": after,
        "criteria": criteria,
    }
    args.json.parent.mkdir(parents=True, exist_ok=True)
    args.json.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    b, a = before["summary"], after["summary"]
    markdown = f"""# ValueGrid v3 模型整改前后审计报告

- 结论：**{report['verdict']}**
- 证据边界：模板级结构与公式审计；不代表任何公司的真实历史数据或投资结论。
- 历史模型由维护者存放于独立 Archive/legacy-models；本审计通过命令行指定对比目录。

| 检查项 | v2.2.3 | v3.0.0 |
|---|---:|---:|
| 工作簿 | {before['workbooks']} | {after['workbooks']} |
| 独立Forecast结构 | {b['uniqueForecastStructures']} | {a['uniqueForecastStructures']} |
| Drivers进入Forecast的模型 | {b['modelsWithDriversToForecast']} | {a['modelsWithDriversToForecast']} |
| Forecast进入Valuation的模型 | {b['modelsWithForecastToValuation']} | {a['modelsWithForecastToValuation']} |
| Drivers中AVERAGE公式 | {b['driversAverageFormulaCount']} | {a['driversAverageFormulaCount']} |
| 情景直接乘最终价值公式 | {b['directFinalValueScenarioMultiplierCount']} | {a['directFinalValueScenarioMultiplierCount']} |
| ModelMap模型 | {b['modelsWithModelMap']} | {a['modelsWithModelMap']} |
| 3A+5E模型 | {b['modelsWith3A5E']} | {a['modelsWith3A5E']} |
| 公司模式缺口保护 | {b['modelsWithCompanyModeGuard']} | {a['modelsWithCompanyModeGuard']} |
| 外部公式链接 | {b['externalFormulaLinkCount']} | {a['externalFormulaLinkCount']} |
| 易失函数 | {b['volatileFormulaCount']} | {a['volatileFormulaCount']} |

## v3验收项

""" + "\n".join(f"- {'通过' if value else '失败'}：{key}" for key, value in criteria.items()) + "\n"
    args.markdown.write_text(markdown, encoding="utf-8")
    print(json.dumps({"verdict": report["verdict"], "criteria": criteria}, ensure_ascii=False))


if __name__ == "__main__":
    main()
