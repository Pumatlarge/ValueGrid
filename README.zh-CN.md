# ValueGrid / 估值矩阵

**Current version: v0.1.1** · **当前版本：v0.1.1**

**ValueGrid** is a local-first, bilingual industry valuation research desk. It helps users move from an industry or company profile to a reasoned valuation framework, operating model, and evidence trail.

**ValueGrid** 是一套本地运行的中英双语行业估值研究工作台，帮助用户从行业或公司画像出发，形成有依据的估值框架、经营模型和证据记录。

[English](README.md) · [简体中文](#简体中文) · [Releases / 下载](https://github.com/Pumatlarge/ValueGrid/releases) · [License / 许可证](LICENSE)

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

## 简体中文

### 项目简介

ValueGrid 不会把行业名称直接等同于估值方法。它结合商业模式、生命周期、资本投入和业务分部，推荐估值方法，并说明所需假设、失效条件和证据要求。

`识别行业或公司 → 判断经营特征 → 匹配估值原型 → 选择主方法与交叉验证 → 建立 Excel 模型 → 复核证据`

### 主要功能

- 提供带版本快照的 GICS 分类和申万研究行业映射。
- 支持搜索 A 股、港股和美股上市证券教学库。
- 覆盖 40 类估值原型，包含行业专属问题组和边界判断题。
- 估值作战卡说明方法逻辑、失效条件、经营驱动、数据要求、情景和交叉验证。
- 提供 40 套经营结构各异的 Excel 模板，包含稳定项目 ID、ModelMap 依赖索引以及教学示例/公司模式。
- 提供本地研究工作区，维护公司画像、业务分部、证据、估值案例和模型副本。
- 网页支持中英文切换；本地服务只绑定 `127.0.0.1`。
- 不依赖付费数据接口，也不自动抓取实时财务数据。

### 模型状态与数据边界

40 套模板标记为 `validated-template`，表示其结构和公式依赖已复核，完成了 120 个驱动冲击案例，并在桌面版 Excel 中重算、关闭和重开。模板中的示例数字是教学占位数据，不代表公司最新事实。公司模型只有填入真实历史数据、登记来源并完成手工勾稽后，才适合标记为 `research-grade`。

公司库用于识别与教学；自动行业映射是候选结果，不代表每家公司都经过逐一人工研究。ValueGrid 输出估值框架和证据边界，不提供投资建议。

### 下载 Windows 版本

前往 [GitHub Releases](https://github.com/Pumatlarge/ValueGrid/releases) 下载便携 ZIP 或 Windows 安装包。便携版解压后运行 `ValueGrid.exe`；安装版会添加 Windows 应用入口。研究数据保存在本地，应用不会将其上传。

### Windows 源码启动

要求：Windows 10/11。发布版已包含运行环境。若从源码启动，请安装 Python 3.11+ 和 Node.js 20+。

```powershell
git clone https://github.com/Pumatlarge/ValueGrid.git
cd ValueGrid
python -m pip install -r requirements.txt
.\启动ValueGrid.cmd
```

程序会在默认浏览器打开，服务仅监听 `127.0.0.1`，并在 4173–4299 范围内选择可用端口。在 PowerShell 中运行检查或重新生成模型时，请使用 `npm.cmd`；更多说明见下方开发章节。

### 本地数据与隐私

研究工作区、证据附件和公司专属模型副本保存在本机。仓库忽略用户工作区文件、附件、生成的公司模型、缓存、构建产物和依赖目录。更换电脑或卸载应用前，请另行备份本地研究资料。

### 开发

要求：Node.js 20+、Python 3.11+；原生 Excel 重算检查需要安装 Microsoft Excel。在 PowerShell 中执行：

```powershell
python -m pip install -r requirements.txt
npm.cmd ci
npm.cmd test
```

40 套现成模型可独立使用及验证；重新生成模型目前仍需要另行提供的 `@oai/artifact-tool` 创作运行库，不随 npm 安装。详见[开发说明](docs/DEVELOPMENT.md)。构建 Windows 安装包和便携包：

```powershell
python -m pip install -r requirements-build.txt
powershell.exe -NoProfile -ExecutionPolicy Bypass -File packaging\build-release.ps1
```

部分数据导入和完整工作簿验收脚本需要额外 Python 依赖或 Windows 桌面版 Excel；运行前请查看对应脚本和 `packaging/` 说明。

### 项目目录

| 路径 | 用途 |
| --- | --- |
| `src/` | 双语网页界面和程序生成的 SVG 视觉 |
| `data/` | 行业分类、公司库、诊断、方法论和模型清单 |
| `scripts/` | 本地服务、数据构建、模型引擎和验证脚本 |
| `scripts/model-v3/` | 声明式模型定义和通用工作簿引擎 |
| `workbooks/models/` | 40 套教学模型模板 |
| `docs/` | 开发说明、版本规范与界面截图 |
| `packaging/` | Windows 安装包和便携版构建配置 |

### 参与贡献

欢迎提交问题和 Pull Request。涉及模型逻辑时，请说明对应原型、公式背后的经济逻辑、单位和数据来源要求，并提供可复现的检查，展示关键驱动如何进入预测和估值结果。请勿在 Issue 或 Pull Request 中上传个人研究工作区、保密公司材料或私人附件。

### 许可证

ValueGrid 软件使用 MIT License，详见 [LICENSE](LICENSE)。外部来源参考数据不因软件许可证自动获得再许可，参见 [NOTICE.md](NOTICE.md) 和[数据政策](docs/DATA_POLICY.md)。历史开发资料独立归档，不再包含于当前源码树。产品版本与模型版本的区别见[版本规范](docs/VERSIONING.md)。
