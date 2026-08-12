# ValueGrid / 估值矩阵 v2.2.0

ValueGrid 是一套面向行业研究、估值方法选择、Excel 建模和证据复盘的本地研究应用。系统不会把行业分类机械等同于估值方法，而是结合商业模式、生命周期、资产结构和业务分部，生成可解释的估值路径。

核心流程：

` 行业或公司识别 → 经营特征诊断 → 估值原型匹配 → 主辅方法选择 → Excel 建模 → 证据复盘 `

## 快速开始

- 在源码目录中双击 `启动ValueGrid.cmd`。
- 安装版和便携版位于 `Development` 同级的 `../Release/`。
- 网页右上角可在中文和 English 之间切换，语言选择会保存在当前浏览器中。
- 本地服务仅绑定 `127.0.0.1`，启动器会在 4173–4183 之间选择可用端口。

旧版“课程优先”系统已完整保存在 `archive/v0.1-course-first/`，不再作为默认首页。

## 主要功能

### 行业与公司诊断

- 支持申万研究映射和 GICS 2025 子行业快照。
- 公司库包含 14,220 个公司型上市证券记录：A股 5,533家、港股 2,778家、美股 5,909家。
- 已识别行业或高置信度公司直接进入专业题组；未知公司先进行通用分流，再进入原型家族题组。
- 诊断覆盖 40 类估值原型、22 个专业题组、7 个条件式边界题组和 8 个非互斥状态覆盖层。
- 白酒等特定行业使用行业专属题组，不会调用无关的医疗或其他行业问题。
- 边界模糊时展示候选原型、匹配度、证据完整度和需要补充的信息，不将匹配度解释为投资结论的可靠性。

### 估值作战卡

每次诊断会输出：

- 行业分类、估值原型和匹配依据。
- 主方法、辅助方法、交叉验证和交易场景方法。
- 为什么适用、什么情况下失效，以及不应使用哪些方法。
- 经营驱动、核心 KPI、必需数据、可选数据和数据缺口。
- 悲观、基准、乐观三种情景，关键敏感性和反向估值要求。
- 对应 Excel 模型、代表案例和概念—判断—建模—实战四层学习入口。

### 40 类估值原型与 Excel 模型

每类原型都配有独立的方法论和 Excel 预测结构，不是将同一个通用 DCF 模板重复改名。模型位于 `workbooks/models/`，至少包含：

`Cover` · `Assumptions` · `Drivers` · `Forecast` · `Valuation` · `Scenarios` · `Transaction` · `Checks` · `Sources`

模型颜色约定：

- 蓝字：用户输入或内部假设。
- 黑字：公式与模型推导。
- 绿字：外部历史事实或跨工作表引用。
- 黄底：需要关注、补充或替换的假设。

当前模型为 `screen-grade`：核心结构、公式和检查项已可用于学习、初筛和研究建模，但不等同于已完成某家公司的投资级尽调或审批级模型。

### 我的研究

“我的研究”用于持续维护公司估值档案，支持：

- 新建、编辑和删除本地研究项目。
- 通过网页表单或 Excel/CSV 批量导入公司档案。
- 登记事实、管理层指引、市场预期、内部假设和公式推导。
- 添加来源链接、披露日期、页码或章节、本地附件和核验状态。
- 保存诊断记录、估值案例版本和前后变化。
- 从原始模板复制公司专属 Excel 模型，不覆盖教学模板。

本地数据默认保存在：

- 主工作区：`data/user-workspace-codex.json`
- 证据附件：`data/user-files/`
- 公司专属模型：`workspace/models/`

保存时会先写入临时文件，再替换正式文件。如果本地 API 暂时不可用，网页会保留浏览器草稿，并提供 JSON 导入和导出作为备份手段。

## 数据与证据边界

- 系统不自动抓取实时行情、财务报表或付费数据库内容。
- 外部网页链接仅供用户手工打开和摘录，系统不自动读取网页。
- 示例数字和 Excel 预填数据不代表最新公司事实。
- 公司库中的自动初筛是估值原型候选，不是人工核验的行业结论。
- 港美股“全量”指官方证券主表中适合公司估值的公司型证券，已排除 ETF、权证、权利、优先股、债券和港股重复人民币柜台。
- 系统只输出方法选择、估值框架和证据边界，不直接生成投资建议。

## 项目结构

- `src/`：前端页面、样式、中英文界面、图标和行业图片。
- `launcher/`：本地启动器实现；根目录只保留双击入口 `启动ValueGrid.cmd`。
- `data/`：行业、公司、诊断、估值原型和本地工作区数据。
- `scripts/`：数据生成、本地服务、诊断、公司库、模型和验收脚本。
- `workbooks/models/`：40 套估值模型模板。
- `workspace/models/`：用户生成的公司专属模型。
- `archive/v0.1-course-first/`：旧版课程优先系统。
- `packaging/`：Windows 发布和安装包配置。
- `qa/`：按 `fixtures/`、`reports/`、`visual/` 和 `artifacts/` 分类的验收资料。
- `.cache/`：可重建的 Python 环境、打包中间文件和工具缓存，不进入 Git。
- `../Release/`：与 `Development` 目录物理分离，保存当前安装包、便携版 ZIP、SHA256 校验文件和历史版本。

## 开发与验收

Windows PowerShell 下建议使用 `npm.cmd`：

```powershell
npm.cmd run build:data
npm.cmd run build:diagnostics
npm.cmd run build:diagnostic-benchmarks
npm.cmd run build:archetype-expansion
npm.cmd run build:a-share
npm.cmd run build:global-universe
npm.cmd run build:models
```

常用验收命令：

```powershell
npm.cmd run verify:i18n
npm.cmd run verify:diagnostics
npm.cmd run verify:diagnostic-benchmarks
npm.cmd run verify:global-universe
npm.cmd run verify
```

`verify` 会检查三地公司库、40 类估值原型与行业映射、40 套 Excel 模型的重开与结构差异、诊断题库和本地启动器。

## Windows 发布

构建 v2.2.0 安装版和便携版：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File packaging\build-release.ps1 -Version 2.2.0
```

发布产物：

- `../Release/ValueGrid-估值矩阵-v2.2.0-Setup.exe`
- `../Release/ValueGrid-v2.2.0-portable.zip`
- `../Release/SHA256SUMS.txt`

## 使用提示

ValueGrid 是学习与研究辅助工具，不构成投资建议。在将结果用于真实公司研究前，请使用最新公司披露、可比公司数据和交易日参数替换示例内容，并保留完整的来源、日期、假设和判断记录。
