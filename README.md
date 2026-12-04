# ValueGrid / 估值矩阵

**Current version: v0.1.1** · **当前版本：v0.1.1**

**ValueGrid** is a local-first, bilingual industry valuation research desk. It helps users move from an industry or company profile to a reasoned valuation framework, operating model, and evidence trail.

**ValueGrid** 是一套本地运行的中英双语行业估值研究工作台，帮助用户从行业或公司画像出发，形成有依据的估值框架、经营模型和证据记录。

[English](#english) · [简体中文](README.zh-CN.md) · [Releases / 下载](https://github.com/Pumatlarge/ValueGrid/releases) · [License / 许可证](LICENSE)

## Screenshots / 界面预览

Captured from the local ValueGrid v0.1.0 app at 1440 × 1000. The research workspace image uses a clean, empty profile; no personal research records are shown.

<table>
  <tr>
    <td width="50%"><a href="docs/screenshots/home.png"><img src="docs/screenshots/home.png" alt="ValueGrid home screen" width="100%"></a><br><sub>首页 · Home</sub></td>
    <td width="50%"><a href="docs/screenshots/industry-map.png"><img src="docs/screenshots/industry-map.png" alt="Industry map with distinct child-industry cards" width="100%"></a><br><sub>行业地图 · Industry map</sub></td>
  </tr>
  <tr>
    <td width="50%"><a href="docs/screenshots/valuation-archetypes.png"><img src="docs/screenshots/valuation-archetypes.png" alt="Valuation archetype card library" width="100%"></a><br><sub>估值原型 · Valuation archetypes</sub></td>
    <td width="50%"><a href="docs/screenshots/mature-pharma-playbook.png"><img src="docs/screenshots/mature-pharma-playbook.png" alt="Mature pharma valuation playbook" width="100%"></a><br><sub>成熟制药估值作战卡 · Mature pharma playbook</sub></td>
  </tr>
  <tr>
    <td width="50%"><a href="docs/screenshots/model-library.png"><img src="docs/screenshots/model-library.png" alt="40-model Excel template library" width="100%"></a><br><sub>40 套 Excel 模型库 · Model library</sub></td>
    <td width="50%"><a href="docs/screenshots/research-workspace-empty.png"><img src="docs/screenshots/research-workspace-empty.png" alt="Empty local research workspace" width="100%"></a><br><sub>本地研究工作台 · Local research workspace</sub></td>
  </tr>
</table>

---

## English

### What it does

ValueGrid does not equate an industry label with a valuation method. It combines business model, lifecycle, capital intensity, and segment mix to recommend valuation approaches and explain their assumptions, limitations, and required evidence.

`Identify industry or company → Diagnose economics → Match an archetype → Select primary and cross-check methods → Build an Excel model → Review evidence`

### Features

- Industry navigation based on a versioned GICS snapshot and Shenwan research mappings.
- A searchable teaching universe of A-share, Hong Kong, and US listed securities.
- Diagnostic flows for 40 valuation archetypes, including industry-specific question sets and boundary cases.
- Valuation playbooks covering method rationale, failure conditions, operating drivers, data requirements, scenarios, and cross-checks.
- 40 Excel templates with distinct operating structures, stable line-item IDs, a ModelMap dependency index, and Example/Company modes.
- A local research workspace for company profiles, segments, evidence, valuation cases, and model copies.
- Chinese and English interface; local-only service bound to `127.0.0.1`.
- No paid data API and no automatic retrieval of live financial data.

### Model status and data limits

The 40 templates are marked `validated-template`. This means their structures and formula dependencies were reviewed, 120 driver-shock cases were exercised, and the workbooks were recalculated and reopened in desktop Excel. Example values are illustrative placeholders, not current company facts. A company workbook should only be treated as `research-grade` after real historical data, source references, and manual tie-outs are added.

Company coverage is an identification and teaching universe. Automatic industry mappings are candidates, not a claim that every security has been individually researched. ValueGrid provides valuation frameworks and evidence boundaries; it does not provide investment recommendations.

### Download a Windows build

Get the latest portable ZIP or Windows installer from [GitHub Releases](https://github.com/Pumatlarge/ValueGrid/releases). The portable build can be extracted and launched with `ValueGrid.exe`. The installer creates a Windows application entry. User research data is stored locally and is not uploaded by the application.

### Run from source (Windows)

Requirements: Windows 10/11. The released desktop build includes its runtime. To run the source version, install Python 3.11+ and Node.js 20+.

```powershell
git clone https://github.com/Pumatlarge/ValueGrid.git
cd ValueGrid
python -m pip install -r requirements.txt
.\启动ValueGrid.cmd
```

The app opens in your default browser and binds only to `127.0.0.1`. It selects an available port in the 4173–4299 range. To run checks or regenerate model workbooks, use `npm.cmd` in PowerShell; see the development section below.

### Local data and privacy

Research workspace data, evidence attachments, and company-specific model copies are kept locally. The repository excludes user workspace files, attachments, generated company models, caches, build outputs, and dependency folders. Back up your local research data separately before changing machines or removing the application.

### Development

Requirements: Node.js 20+, Python 3.11+, and Microsoft Excel for native recalculation checks. From PowerShell:

```powershell
python -m pip install -r requirements.txt
npm.cmd ci
npm.cmd test
```

The existing 40 templates can be used and inspected without Codex. Regenerating them currently requires the separately supplied `@oai/artifact-tool` authoring runtime, which is **not** included or installed by npm. See [development notes](docs/DEVELOPMENT.md). Build the Windows installer and portable archive with:

```powershell
python -m pip install -r requirements-build.txt
powershell.exe -NoProfile -ExecutionPolicy Bypass -File packaging\build-release.ps1
```

Some data-import and full workbook-validation scripts require additional Python packages or Windows desktop Excel; inspect each script and `packaging/` instructions before running those workflows.

### Project layout

| Path | Purpose |
| --- | --- |
| `src/` | Bilingual web interface and generated SVG artwork |
| `data/` | Industry taxonomy, company universe, diagnostics, playbooks, and model manifest |
| `scripts/` | Local server, data builders, model engine, and verification scripts |
| `scripts/model-v3/` | Declarative model definitions and shared workbook engine |
| `workbooks/models/` | 40 teaching templates |
| `docs/` | Developer notes, version policy, and interface screenshots |
| `packaging/` | Windows installer and portable-build configuration |

### Contributing

Bug reports and pull requests are welcome. For model changes, include the affected archetype, the economic reason for the formula, units and source expectations, and a reproducible check showing how key drivers flow into forecast and valuation outputs. Do not include personal research workspaces, confidential company materials, or private attachments in issues or pull requests.

### License

The ValueGrid software is distributed under the MIT License. See [LICENSE](LICENSE). Third-party reference data are not relicensed; review [NOTICE.md](NOTICE.md) and [data policy](docs/DATA_POLICY.md). Historical development material stays outside the current source tree. See the [version policy](docs/VERSIONING.md).
