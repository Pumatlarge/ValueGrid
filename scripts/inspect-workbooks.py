"""Independent workbook inspection using the public openpyxl library."""
import json
import sys
from pathlib import Path
from openpyxl import load_workbook

ERRORS = {"#REF!", "#DIV/0!", "#VALUE!", "#NAME?", "#N/A", "#NUM!", "#NULL!"}

def inspect(root, item):
    path = root / item["file"]
    if not path.is_file():
        return {"error": "workbook file is missing"}
    try:
        with_formulas = load_workbook(path, read_only=True, data_only=False)
        cached = load_workbook(path, read_only=True, data_only=True)
        try:
            errors = []
            ranges = {}
            for sheet in with_formulas:
                for row in sheet.iter_rows():
                    for cell in row:
                        if cell.data_type == "e" or (cell.data_type == "f" and "#REF!" in str(cell.value)):
                            errors.append({"sheet": sheet.title, "cell": cell.coordinate, "value": cell.value})
                if sheet.title in {"Drivers", "Forecast", "Valuation"}:
                    rows = list(sheet.iter_rows(min_row=1, max_row=min(sheet.max_row or 200, 200), max_col=26, values_only=True))
                    ranges[sheet.title] = {"values": rows, "formulas": [[v if isinstance(v, str) and v.startswith("=") else None for v in row] for row in rows]}
            for sheet in cached:
                for row in sheet.iter_rows():
                    for cell in row:
                        if cell.data_type == "e" or (isinstance(cell.value, str) and cell.value in ERRORS):
                            errors.append({"sheet": sheet.title, "cell": cell.coordinate, "value": cell.value})
            return {"sheetNames": with_formulas.sheetnames, "formulaErrors": errors, "ranges": ranges}
        finally:
            with_formulas.close()
            cached.close()
    except Exception as exc:
        return {"error": str(exc)}

if __name__ == "__main__":
    root = Path(sys.argv[1]).resolve()
    items = json.loads((root / "data/model-manifest-codex.json").read_text(encoding="utf-8"))
    result = {item["modelId"]: inspect(root, item) for item in items}
    sys.stdout.buffer.write(json.dumps(result, ensure_ascii=False, default=str).encode("utf-8"))
