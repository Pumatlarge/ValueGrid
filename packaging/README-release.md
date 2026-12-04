# ValueGrid / 估值矩阵 v3.0.1

## 启动 / Launch

- 安装版：双击桌面的“ValueGrid 估值矩阵”。
- 便携版：解压完整目录后，双击 `ValueGrid.exe`。
- The application binds only to `127.0.0.1`; research APIs are not exposed to the LAN or internet.
- 点击页眉右上角的“中 / EN”按钮切换语言；设置会保存在本机。

## 数据位置 / User data

研究档案、附件和公司专属模型保存在 `%LOCALAPPDATA%\ValueGrid`。首次启动时，如检测到旧版 `%LOCALAPPDATA%\ValuationDesk` 数据，会自动复制到新目录。卸载或覆盖安装不会删除研究数据。

Company dossiers, attachments, and company-specific models are stored under `%LOCALAPPDATA%\ValueGrid`. Existing ValuationDesk data are migrated on first launch. Uninstalling or upgrading does not remove research data.

## 数据边界 / Data boundary

- 公司库和示例财务数据不代表最新市场事实。
- 系统不自动抓取行情或财务数据。
- 系统输出估值方法、模型结构和证据边界，不构成投资建议。
- Company records and sample financials may not reflect current facts.
- ValueGrid does not fetch live market or financial data and does not provide investment advice.

## 故障排查 / Troubleshooting

若浏览器没有自动打开，请再次双击启动图标。程序会在 `4173-4299` 中自动选择本地端口；不同版本不会互相复用旧服务。

若程序启动失败，会显示错误提示，并将日志保存到 `%LOCALAPPDATA%\ValueGrid\logs\startup-error.log`。

If the browser does not open automatically, launch ValueGrid again. It selects an available local port from `4173-4299`; a newer build will not reuse an older running service.

If startup fails, ValueGrid shows an error and writes `%LOCALAPPDATA%\ValueGrid\logs\startup-error.log`.
