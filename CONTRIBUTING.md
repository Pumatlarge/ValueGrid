# Contributing to ValueGrid

Thank you for helping improve ValueGrid. Issues and pull requests should be focused, reproducible, and respectful of the project's data and licensing boundaries.

## Before submitting

- Search existing issues and avoid including personal research workspaces, private attachments, credentials, or confidential company materials.
- For data changes, record source, retrieval/as-of date, transformations, and reuse terms. Do not assume the MIT software license covers source-derived data.
- For valuation/model changes, state the affected archetype, economic rationale, units, dependencies, source expectations, and failure conditions.
- Include a reproducible test or before/after example. A model change should demonstrate the driver-to-forecast-to-valuation path and retain relevant checks.
- Keep UI copy bilingual when it is user-facing and update localization checks as needed.

## Local checks

Use Node.js 20+ and Python 3.11+. From PowerShell run the relevant checks, normally:

```powershell
npm.cmd run verify:i18n
npm.cmd run verify:diagnostics
npm.cmd run verify:diagnostic-benchmarks
npm.cmd run verify:global-universe
npm.cmd run verify
```

Do not commit generated build folders, caches, user workspace data, company-specific model copies, or local credentials. See `README.md` for packaging requirements.
