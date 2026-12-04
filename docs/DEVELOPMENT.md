# Development / 开发说明

## Standard environment

Install Python 3.11+ and Node.js 20.11+ (or a newer supported LTS). On Windows, from the repository root:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
npm.cmd ci
npm.cmd test
python scripts/local-server.py --open-browser
```

The checked-in workbook templates are usable and the read-only inspection tests run with public dependencies. No user workspace or Codex runtime is needed. To execute browser tests, run `npx playwright install chromium` and start a fresh server with a disposable data root. Alternatively, set the `PLAYWRIGHT_CHROMIUM_EXECUTABLE` environment variable to your local Chromium executable.

## Maintainer workflows

- `build:models`, model rendering and the A-share workbook importer currently use a separately supplied authoring runtime (`@oai/artifact-tool`). They are not yet reproducible through the public dependency set. The declarative model definitions and all 40 validated templates remain available; replacement of the generator is a later migration, not a silent change in financial formulas.
- `build:i18n` uses optional Argos Translate and a separately installed Chinese-to-English model. Existing static bilingual resources are included.
- Desktop Excel is required for native recalculation and Excel-specific acceptance scripts; the public workbook inspection checks sheets, formulas, errors and structure without Excel.
- For Windows packaging install `requirements-build.txt` and Inno Setup. The checked-in icon is used when ImageMagick is unavailable.
- Use the isolated local workspace for tests. Do not commit research records, source credentials, private attachments, or generated previews.

Historical development materials live in the maintainer's sibling `Archive` directory and are not required to run the current application.
