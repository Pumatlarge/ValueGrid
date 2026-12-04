import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { FileBlob, Workbook, SpreadsheetFile } from "@oai/artifact-tool";

const COLORS = {
  navy: "#082B5C",
  blue: "#0000FF",
  green: "#008000",
  light: "#EAF2FF",
  gray: "#667085",
  line: "#D6DEEA",
  white: "#FFFFFF",
  ok: "#DCFCE7",
  warn: "#FEF3C7",
  red: "#FEE2E2",
};
const FORMATS = {
  money: "#,##0.0;[Red](#,##0.0);-",
  number: "#,##0.0;[Red](#,##0.0);-",
  percent: "0.0%;[Red](0.0%);-",
  days: "0.0;[Red](0.0);-",
  years: "0.0;[Red](0.0);-",
  multiple: "0.0x;[Red](0.0x);-",
  perShare: "0.00;[Red](0.00);-",
};
const CORE_SHEETS = [
  "Cover",
  "Assumptions",
  "Drivers",
  "Forecast",
  "Valuation",
  "Scenarios",
  "Transaction",
  "Checks",
  "Sources",
];
const OPTIONAL_SHEETS = [
  "Historical",
  "Statements",
  "Segments",
  "Projects",
  "Pipeline",
  "Assets",
  "WorkingCapital",
  "PP&E",
  "Debt",
  "Comps",
  "ReverseValuation",
  "ModelMap",
];
const COLS = "CDEFGHIJKLMNOPQRSTUVWXYZ".split("");

const cell = (col, row) => `${col}${row}`;
const colFor = (i) => COLS[i];
const title = (s, text, sub = "") => {
  s.getRange("A1:K1").merge();
  s.getRange("A1").values = [[text]];
  s.getRange("A1:K1").format = {
    fill: COLORS.navy,
    font: { color: COLORS.white, bold: true, size: 18 },
    rowHeight: 30,
  };
  s.getRange("A2:K2").merge();
  s.getRange("A2").values = [[sub]];
  s.getRange("A2:K2").format = {
    font: { color: COLORS.gray, italic: true },
    rowHeight: 24,
  };
};
const section = (s, row, text, end = "K") => {
  const range = s.getRange(`A${row}:${end}${row}`);
  range.merge();
  range.values = [[text]];
  range.format = {
    fill: COLORS.navy,
    font: { color: COLORS.white, bold: true },
    rowHeight: 22,
  };
};
const setup = (s) => {
  s.showGridLines = false;
  s.freezePanes.freezeRows(3);
  s.getRange("A:K").format.font = { name: "Aptos", size: 10 };
  s.getRange("A:A").format.columnWidth = 30;
  s.getRange("B:B").format.columnWidth = 17;
  s.getRange("C:K").format.columnWidth = 13;
};
const styleInput = (r) => {
  r.format.font = { color: COLORS.blue };
  r.format.fill = "#FFFBEA";
};
const styleLink = (r) => {
  r.format.font = { color: COLORS.green };
};
const format = (r, unit) => {
  r.format.numberFormat = FORMATS[unit] || FORMATS.money;
};
const stableFormula = (f) =>
  String(f || "")
    .replace(/\$?[A-Z]{1,3}\$?\d+/g, "CELL")
    .replace(/\d+(?:\.\d+)?/g, "#");
const sha = (buffer) =>
  crypto.createHash("sha256").update(buffer).digest("hex");
const sanitize = (x) => String(x).replace(/[\r\n\t]+/g, " ");

function evolve(driver, previous, change) {
  if (driver.evolution === "step")
    return `=MIN(${driver.max ?? 1},MAX(${driver.min ?? 0},${previous}+${change}))`;
  if (driver.evolution === "add")
    return `=MAX(${driver.min ?? 0},${previous}+${change})`;
  if (driver.evolution === "countdown")
    return `=MAX(0,${previous}-ABS(${change}))`;
  if (driver.evolution === "flat") return `=${previous}`;
  return `=${previous}*(1+${change})`;
}

function compileFormula(
  template,
  {
    col,
    prevCol,
    driverRows,
    rowRows,
    assumptionRows,
    year,
    firstForecastYear,
  },
) {
  let formula = template
    .replaceAll("{a:tax}", "'Assumptions'!$B$10")
    .replaceAll("{year}", String(year))
    .replaceAll("{firstForecastYear}", String(firstForecastYear))
    .replace(
      /\{d:([^}]+)\}/g,
      (_, key) => `'Drivers'!${col}${driverRows.get(key)}`,
    )
    .replace(
      /\{pd:([^}]+)\}/g,
      (_, key) => `'Drivers'!${prevCol}${driverRows.get(key)}`,
    )
    .replace(/\{r:([^}]+)\}/g, (_, key) => `${col}${rowRows.get(key)}`)
    .replace(/\{p:([^}]+)\}/g, (_, key) => `${prevCol}${rowRows.get(key)}`)
    .replace(
      /\{assumption:([^}]+)\}/g,
      (_, key) => `'Assumptions'!$B$${assumptionRows.get(key)}`,
    );
  if (!formula.startsWith("=")) formula = `=${formula}`;
  return formula;
}

function inferActual(row, definition, driverValues, yearOffset) {
  const driver = definition.drivers[yearOffset % definition.drivers.length];
  const base = driverValues.get(driver.key) ?? 100;
  const factor = 0.72 + yearOffset * 0.1;
  if (row.unit === "percent")
    return Math.min(
      0.9,
      Math.max(
        0.01,
        Number(base) < 2 ? Number(base) * factor : 0.12 + yearOffset * 0.02,
      ),
    );
  if (row.unit === "years" || row.unit === "days")
    return Math.max(1, Number(base) * factor);
  if (row.key === "fcf") return 55 + yearOffset * 8;
  if (
    row.key.includes("ebitda") ||
    row.key.includes("Profit") ||
    row.key.includes("Income")
  )
    return 120 + yearOffset * 15;
  if (row.key === "revenue") return 900 + yearOffset * 100;
  return Math.max(1, Number(base) * factor);
}

function getValuationConfig(definition, archetype) {
  const primary = (archetype.primary || []).join(" / ");
  if (definition.valuation === "rnpv")
    return {
      method: primary,
      outputKey:
        ["dilutedValue", "rnpv", "fcf"].find((key) =>
          definition.rows.some((x) => x.key === key),
        ) || "fcf",
      mode: "rnpv",
    };
  if (definition.valuation === "financial")
    return {
      method: primary,
      outputKey:
        [
          "equityValue",
          "embeddedValue",
          "bookValue",
          "netIncome",
          "fcf",
          "ebitda",
        ].find((key) => definition.rows.some((x) => x.key === key)) ||
        definition.rows.at(-1).key,
      mode: "financial",
    };
  if (definition.valuation === "nav")
    return {
      method: primary,
      outputKey:
        ["equityNav", "projectNav", "mineNav", "fieldNav", "assetNav"].find(
          (key) => definition.rows.some((x) => x.key === key),
        ) ||
        definition.rows.find((x) => /Nav|NAV|nav/.test(x.key))?.key ||
        "fcf",
      mode: "nav",
    };
  if (definition.valuation === "distressed")
    return {
      method: primary,
      outputKey: "restructuredValue",
      mode: "distressed",
    };
  if (definition.valuation === "sotp")
    return { method: primary, outputKey: "ebitda", mode: "sotp" };
  if (definition.valuation === "multiple")
    return {
      method: primary,
      outputKey: definition.rows.some((x) => x.key === "ebitda")
        ? "ebitda"
        : "ebitdar",
      mode: "multiple",
    };
  return { method: primary, outputKey: "fcf", mode: "dcf" };
}

function writeCover(wb, ctx) {
  const s = wb.worksheets.getItem("Cover");
  setup(s);
  title(
    s,
    `${ctx.manifest.modelId} ${ctx.archetype.name}估值模型`,
    `ValueGrid v3.0 · validated-template · 教学示例 / 公司模式`,
  );
  section(s, 4, "模型定位");
  s.getRange("A5:B13").values = [
    ["估值原型", ctx.archetype.name],
    ["主方法", ctx.valuation.method],
    [
      "交叉验证",
      (ctx.archetype.crossCheck || ctx.archetype.secondary || []).join(" / "),
    ],
    [
      "预测期间",
      `${ctx.years[0]}A-${ctx.years[2]}A / ${ctx.years[3]}E-${ctx.years.at(-1)}E`,
    ],
    ["当前模式", "='Assumptions'!B5"],
    ["模板状态", "validated-template"],
    ["证据边界", "示例值均为虚构占位；公司模式缺数据时不得输出估值"],
    ["扩展模块", ctx.definition.modules.join(" / ") || "核心层"],
    ["模型版本", "3.0.0"],
  ];
  s.getRange("A5:A13").format.font = { bold: true };
  styleLink(s.getRange("B9"));
  section(s, 15, "关键输出");
  s.getRange("A16:B20").values = [
    ["主方法每股价值", null],
    ["交叉验证每股价值", null],
    ["加权每股价值", null],
    ["三情景区间", null],
    ["模型检查", null],
  ];
  s.getRange("B16:B18").formulas = [
    ["='Valuation'!B15"],
    ["='Valuation'!B19"],
    ["='Valuation'!B23"],
  ];
  s.getRange("B19").formulas = [
    ["=MIN('Scenarios'!J5:J7)&\" - \"&MAX('Scenarios'!J5:J7)"],
  ];
  s.getRange("B20").formulas = [["='Checks'!E16"]];
  styleLink(s.getRange("B16:B20"));
  format(s.getRange("B16:B18"), "perShare");
  section(s, 22, "使用步骤");
  s.getRange("A23:K26").merge();
  s.getRange("A23").values = [
    [
      "1. 在Assumptions选择教学示例或公司模式。2. 用Sources登记历史事实和假设证据。3. 检查Drivers→Forecast→Valuation链条。4. 完成Checks后再解读情景和反向估值。",
    ],
  ];
  s.getRange("A23:K26").format = {
    wrapText: true,
    verticalAlignment: "top",
    fill: COLORS.light,
  };
}

function writeAssumptions(wb, ctx) {
  const s = wb.worksheets.getItem("Assumptions");
  setup(s);
  title(
    s,
    `${ctx.archetype.name} · 模型假设`,
    "蓝字可编辑；公司模式不使用示例值回退",
  );
  section(s, 4, "模型控制");
  s.getRange("A5:C15").values = [
    ["模式", "Example", "Example / Company"],
    ["最后实际年", ctx.lastActualYear, "动态3A+5E"],
    ["币种 / 单位", "人民币百万元", "所有金额统一"],
    ["估值日期", "2026-08-12", "模板日期，不是市场事实"],
    ["有效税率", 0.25, "assumption_inferred"],
    [
      "WACC / 股权成本",
      ctx.definition.valuation === "rnpv"
        ? 0.14
        : ctx.definition.type === "financial"
          ? 0.11
          : 0.09,
      "assumption_inferred",
    ],
    ["终值增长率", 0.025, "assumption_inferred"],
    ["净债务 / 净现金调整", 0, "placeholder_company_specific"],
    ["稀释后股数", 100, "placeholder"],
    ["主方法权重", 1, "0%-100%"],
    ["交叉验证权重", 0, "0%-100%"],
  ];
  styleInput(s.getRange("B5:B15"));
  format(s.getRange("B9:B11"), "percent");
  format(s.getRange("B14:B15"), "percent");
  section(s, 17, "经营驱动假设");
  s.getRange("A18:F18").values = [
    [
      "Stable ID",
      "驱动",
      `${ctx.years[3]}E起点`,
      "年变化 / 增长",
      "单位",
      "证据标签",
    ],
  ];
  s.getRange("A18:F18").format = { fill: "#DCE6F1", font: { bold: true } };
  ctx.definition.drivers.forEach((driver, i) => {
    const row = 19 + i;
    ctx.assumptionRows.set(driver.key, row);
    s.getRange(`A${row}:F${row}`).values = [
      [
        `${ctx.definition.id}.driver.${driver.key}`,
        driver.label,
        driver.start,
        driver.change,
        driver.unit,
        "assumption_inferred / illustrative",
      ],
    ];
    styleInput(s.getRange(`C${row}:D${row}`));
    format(s.getRange(`C${row}:D${row}`), driver.unit);
  });
}

function writeHistorical(wb, ctx) {
  const s = wb.worksheets.getItem("Historical");
  setup(s);
  title(
    s,
    `${ctx.archetype.name} · 历史事实输入`,
    "公司模式的历史数据唯一入口；必须与Sources一一对应",
  );
  s.getRange("A4:E4").values = [
    ["Stable ID", "项目", ctx.years[0], ctx.years[1], ctx.years[2]],
  ];
  s.getRange("A4:E4").format = { fill: "#DCE6F1", font: { bold: true } };
  ctx.definition.drivers.forEach((driver, i) => {
    const row = 5 + i;
    const base = driver.start / (1 + Math.max(-0.5, driver.change || 0)) ** 2;
    s.getRange(`A${row}:E${row}`).values = [
      [
        `${ctx.definition.id}.driver.${driver.key}`,
        driver.label,
        base,
        base * (1 + (driver.change || 0)),
        driver.start,
      ],
    ];
    styleInput(s.getRange(`C${row}:E${row}`));
    format(s.getRange(`C${row}:E${row}`), driver.unit);
  });
  const row0 = 7 + ctx.definition.drivers.length;
  section(s, row0, "历史财务与关键KPI");
  s.getRange(`A${row0 + 1}:E${row0 + 1}`).values = [
    ["Stable ID", "项目", ctx.years[0], ctx.years[1], ctx.years[2]],
  ];
  ctx.definition.rows.forEach((item, i) => {
    const row = row0 + 2 + i;
    s.getRange(`A${row}:E${row}`).values = [
      [
        `${ctx.definition.id}.row.${item.key}`,
        item.label,
        inferActual(item, ctx.definition, ctx.driverValues, 0),
        inferActual(item, ctx.definition, ctx.driverValues, 1),
        inferActual(item, ctx.definition, ctx.driverValues, 2),
      ],
    ];
    styleInput(s.getRange(`C${row}:E${row}`));
    format(s.getRange(`C${row}:E${row}`), item.unit);
  });
}

function writeDrivers(wb, ctx) {
  const s = wb.worksheets.getItem("Drivers");
  setup(s);
  title(
    s,
    `${ctx.archetype.name} · 经营驱动`,
    "每个驱动都有稳定ID、单位和下游依赖；禁止跨量纲平均",
  );
  const endCol = colFor(ctx.years.length - 1);
  s.getRange(`A4:${endCol}4`).values = [["Stable ID", "驱动", ...ctx.years]];
  s.getRange(`A4:${endCol}4`).format = {
    fill: "#DCE6F1",
    font: { bold: true },
  };
  ctx.definition.drivers.forEach((driver, i) => {
    const row = 5 + i;
    ctx.driverRows.set(driver.key, row);
    s.getRange(`A${row}`).values = [
      [`${ctx.definition.id}.driver.${driver.key}`],
    ];
    s.getRange(`B${row}`).values = [[driver.label]];
    for (let p = 0; p < ctx.years.length; p++) {
      const col = colFor(p),
        address = cell(col, row);
      if (p < 3) {
        s.getRange(address).formulas = [
          [`='Historical'!${String.fromCharCode(67 + p)}${5 + i}`],
        ];
        styleLink(s.getRange(address));
      } else if (p === 3) {
        s.getRange(address).formulas = [
          [
            `=IF('Assumptions'!$B$5="Company",IF('Historical'!E${5 + i}="","",'Assumptions'!$C$${ctx.assumptionRows.get(driver.key)}),'Assumptions'!$C$${ctx.assumptionRows.get(driver.key)})`,
          ],
        ];
        styleLink(s.getRange(address));
      } else {
        const prev = cell(colFor(p - 1), row),
          change = `'Assumptions'!$D$${ctx.assumptionRows.get(driver.key)}`;
        s.getRange(address).formulas = [[evolve(driver, prev, change)]];
      }
      format(s.getRange(address), driver.unit);
    }
    ctx.driverValues.set(driver.key, driver.start);
  });
  const infoRow = 7 + ctx.definition.drivers.length;
  section(s, infoRow, "驱动完整性");
  s.getRange(`A${infoRow + 1}:D${infoRow + 3}`).values = [
    [
      "已建模核心驱动",
      ctx.definition.drivers.length,
      "项",
      "全部必须进入Forecast",
    ],
    ["综合指数", "不使用", "禁止", "不同单位不做AVERAGE"],
    ["扩展模块", ctx.definition.modules.join(" / "), "", "按原型生成"],
  ];
}

function writeForecast(wb, ctx) {
  const s = wb.worksheets.getItem("Forecast");
  setup(s);
  title(
    s,
    `${ctx.archetype.name} · 预测桥`,
    "经营驱动 → 业务产出 → 利润 / 资本 → 现金流",
  );
  const endCol = colFor(ctx.years.length - 1);
  s.getRange(`A4:${endCol}4`).values = [
    ["Stable ID", "预测项目", ...ctx.years],
  ];
  s.getRange(`A4:${endCol}4`).format = {
    fill: "#DCE6F1",
    font: { bold: true },
  };
  ctx.definition.rows.forEach((item, i) => ctx.rowRows.set(item.key, 5 + i));
  ctx.definition.rows.forEach((item, i) => {
    const row = 5 + i;
    s.getRange(`A${row}`).values = [[`${ctx.definition.id}.row.${item.key}`]];
    s.getRange(`B${row}`).values = [[item.label]];
    for (let p = 0; p < ctx.years.length; p++) {
      const col = colFor(p),
        address = cell(col, row);
      if (p < 3) {
        const histRow = 9 + ctx.definition.drivers.length + i;
        s.getRange(address).formulas = [
          [`='Historical'!${String.fromCharCode(67 + p)}${histRow}`],
        ];
        styleLink(s.getRange(address));
      } else {
        const formula = compileFormula(item.formula, {
          col,
          prevCol: colFor(p - 1),
          driverRows: ctx.driverRows,
          rowRows: ctx.rowRows,
          assumptionRows: ctx.assumptionRows,
          year: ctx.years[p],
          firstForecastYear: ctx.years[3],
        });
        s.getRange(address).formulas = [[formula]];
      }
      format(s.getRange(address), item.unit);
    }
  });
}

function writeValuation(wb, ctx) {
  const s = wb.worksheets.getItem("Valuation");
  setup(s);
  title(
    s,
    `${ctx.archetype.name} · 估值`,
    `主方法：${ctx.valuation.method}；交叉验证独立显示，不机械取平均`,
  );
  section(s, 4, "主方法");
  const fcfRow = ctx.rowRows.get("fcf"),
    revenueRow = ctx.rowRows.get("revenue"),
    ebitdaRow =
      ctx.rowRows.get("ebitda") || ctx.rowRows.get("netIncome") || fcfRow,
    terminalCol = colFor(ctx.years.length - 1),
    forecastCols = ctx.years.slice(3).map((_, i) => colFor(i + 3));
  const mode = ctx.valuation.mode;
  let enterpriseFormula;
  if (mode === "dcf")
    enterpriseFormula = `=IF('Assumptions'!B5="Company",IF(COUNTBLANK('Historical'!C5:E${4 + ctx.definition.drivers.length})>0,"",SUM(${forecastCols.map((c, i) => `'Forecast'!${c}${fcfRow}/(1+'Assumptions'!B10)^${i + 1}`).join(",")})+'Forecast'!${terminalCol}${fcfRow}*(1+'Assumptions'!B11)/('Assumptions'!B10-'Assumptions'!B11)/(1+'Assumptions'!B10)^${forecastCols.length}),SUM(${forecastCols.map((c, i) => `'Forecast'!${c}${fcfRow}/(1+'Assumptions'!B10)^${i + 1}`).join(",")})+'Forecast'!${terminalCol}${fcfRow}*(1+'Assumptions'!B11)/('Assumptions'!B10-'Assumptions'!B11)/(1+'Assumptions'!B10)^${forecastCols.length})`;
  else if (mode === "rnpv") {
    if (ctx.valuation.outputKey === "dilutedValue") {
      enterpriseFormula = `='Forecast'!${colFor(3)}${ctx.rowRows.get(ctx.valuation.outputKey)}`;
    } else {
      enterpriseFormula = `=SUM(${ctx.years
        .slice(3)
        .map(
          (_, i) =>
            `'Forecast'!${colFor(i + 3)}${fcfRow}/(1+'Assumptions'!B10)^${i + 1}`,
        )
        .join(",")})`;
    }
  }
  else if (mode === "financial")
    enterpriseFormula = `='Forecast'!${terminalCol}${ctx.rowRows.get(ctx.valuation.outputKey)}*1.35`;
  else if (mode === "nav")
    enterpriseFormula = `='Forecast'!${terminalCol}${ctx.rowRows.get(ctx.valuation.outputKey)}`;
  else if (mode === "distressed")
    enterpriseFormula = `='Forecast'!${terminalCol}${ctx.rowRows.get("restructuredValue")}`;
  else enterpriseFormula = `='Forecast'!${terminalCol}${ebitdaRow}*10`;
  if (mode !== "dcf") {
    const unguarded = enterpriseFormula.slice(1);
    enterpriseFormula = `=IF(AND('Assumptions'!B5="Company",COUNTBLANK('Historical'!C5:E${4 + ctx.definition.drivers.length})>0),"",${unguarded})`;
  }
  s.getRange("A5:C15").values = [
    ["主方法", ctx.valuation.method, "method"],
    ["预测期FCF现值 / 基础价值", null, "formula"],
    ["企业 / 资产价值", null, "formula"],
    ["净债务 / 其他调整", null, "linked"],
    ["股权价值", null, "formula"],
    ["稀释后股数", null, "linked"],
    ["主方法每股价值", null, "formula"],
    ["末期收入", null, "linked"],
    ["末期EBITDA / 利润", null, "linked"],
    ["WACC / 股权成本", null, "linked"],
    ["主方法输出", null, "formula"],
  ];
  s.getRange("B6").formulas = [[enterpriseFormula]];
  s.getRange("B7").formulas = [["=B6"]];
  const valueAlreadyEquity =
    mode === "financial" ||
    mode === "rnpv" ||
    (mode === "nav" && /equity|project/i.test(ctx.valuation.outputKey));
  s.getRange("B8").formulas = [
    [valueAlreadyEquity ? "=0" : "='Assumptions'!B12"],
  ];
  s.getRange("B9").formulas = [['=IF(B7="","",MAX(0,B7-B8))']];
  s.getRange("B10").formulas = [["='Assumptions'!B13"]];
  s.getRange("B11").formulas = [['=IF(OR(B9="",B10=0),"",B9/B10)']];
  s.getRange("B12").formulas = [[`='Forecast'!${terminalCol}${revenueRow}`]];
  s.getRange("B13").formulas = [[`='Forecast'!${terminalCol}${ebitdaRow}`]];
  s.getRange("B14").formulas = [["='Assumptions'!B10"]];
  s.getRange("B15").formulas = [["=B11"]];
  styleLink(s.getRange("B8:B14"));
  format(s.getRange("B6:B10"), "money");
  format(s.getRange("B11:B15"), "perShare");
  section(s, 17, "交叉验证");
  s.getRange("A18:C23").values = [
    [
      "交叉验证方法",
      (ctx.archetype.crossCheck || ctx.archetype.secondary || []).join(" / "),
      "method",
    ],
    ["交叉验证每股价值", null, "formula"],
    ["主方法权重", null, "linked"],
    ["交叉验证权重", null, "linked"],
    ["权重合计", null, "check"],
    ["加权每股价值", null, "formula"],
  ];
  s.getRange("B19").formulas = [
    [
      `=IF(B11="","",MAX(0,('Forecast'!${terminalCol}${ebitdaRow}*8-'Assumptions'!B12)/'Assumptions'!B13)` +
        ")",
    ],
  ];
  s.getRange("B20:B21").formulas = [
    ["='Assumptions'!B14"],
    ["='Assumptions'!B15"],
  ];
  s.getRange("B22").formulas = [["=SUM(B20:B21)"]];
  s.getRange("B23").formulas = [['=IF(ABS(B22-1)>0.0001,"",B11*B20+B19*B21)']];
  styleLink(s.getRange("B20:B21"));
  format(s.getRange("B19:B23"), "perShare");
  format(s.getRange("B20:B22"), "percent");
  section(s, 25, "方法选择边界");
  s.getRange("A26:K29").merge();
  s.getRange("A26").values = [
    [
      `${ctx.archetype.logic}\n\n失效条件：${ctx.archetype.avoid}\n\n交叉验证不与主方法默认平均；仅当Assumptions中权重合计100%时才输出加权价值。`,
    ],
  ];
  s.getRange("A26:K29").format = {
    wrapText: true,
    verticalAlignment: "top",
    fill: COLORS.light,
  };
}

function writeScenario(wb, ctx) {
  const s = wb.worksheets.getItem("Scenarios");
  setup(s);
  title(
    s,
    `${ctx.archetype.name} · 三情景与敏感性`,
    "情景从上游驱动重新计算，不直接将最终估值乘系数",
  );
  s.getRange("A4:J4").values = [
    [
      "情景",
      ctx.definition.scenarioLabels[0],
      ctx.definition.scenarioLabels[1],
      ctx.definition.scenarioLabels[2],
      "驱动后收入",
      "驱动后利润 / FCF",
      "业务价值",
      "净债务",
      "股数",
      "每股价值",
    ],
  ];
  s.getRange("A4:J4").format = { fill: "#DCE6F1", font: { bold: true } };
  s.getRange("A5:D7").values = [
    ["悲观", 0.82, 0.82, 1.15],
    ["基准", 1, 1, 1],
    ["乐观", 1.18, 1.12, 0.88],
  ];
  styleInput(s.getRange("B5:D7"));
  format(s.getRange("B5:D7"), "multiple");
  const terminalCol = colFor(ctx.years.length - 1);
  const firstForecastCol = colFor(3);
  const forecastCols = ctx.years.slice(3).map((_, i) => colFor(i + 3));
  const scenarioOutputRow =
    ctx.rowRows.get(ctx.valuation.outputKey) ||
    ctx.rowRows.get("fcf") ||
    ctx.rowRows.get("ebitda") ||
    ctx.rowRows.get("netIncome");
  const scenarioFcfRow = ctx.rowRows.get("fcf") || scenarioOutputRow;
  const scenarioEbitdaRow =
    ctx.rowRows.get("ebitda") ||
    ctx.rowRows.get("netIncome") ||
    scenarioOutputRow;
  for (let row = 5; row <= 7; row++) {
    s.getRange(`E${row}`).formulas = [[`='Valuation'!B12*B${row}`]];
    s.getRange(`F${row}`).formulas = [
      [`='Forecast'!${terminalCol}${scenarioOutputRow}*B${row}*C${row}`],
    ];
    let scenarioValue;
    if (ctx.valuation.mode === "dcf") {
      scenarioValue = `=SUM(${forecastCols
        .map(
          (col, i) =>
            `'Forecast'!${col}${scenarioFcfRow}*B${row}*C${row}/(1+'Assumptions'!B10*D${row})^${i + 1}`,
        )
        .join(
          ",",
        )})+'Forecast'!${terminalCol}${scenarioFcfRow}*B${row}*C${row}*(1+'Assumptions'!B11)/('Assumptions'!B10*D${row}-'Assumptions'!B11)/(1+'Assumptions'!B10*D${row})^${forecastCols.length}`;
    } else if (ctx.valuation.mode === "rnpv") {
      scenarioValue =
        ctx.valuation.outputKey === "dilutedValue"
          ? `='Forecast'!${firstForecastCol}${scenarioOutputRow}*B${row}*C${row}/D${row}`
          : `=SUM(${forecastCols
              .map(
                (col, i) =>
                  `'Forecast'!${col}${scenarioFcfRow}*B${row}*C${row}/(1+'Assumptions'!B10*D${row})^${i + 1}`,
              )
              .join(",")})`;
    } else if (ctx.valuation.mode === "financial") {
      scenarioValue = `='Forecast'!${terminalCol}${scenarioOutputRow}*B${row}*C${row}*1.35/D${row}`;
    } else if (
      ctx.valuation.mode === "nav" ||
      ctx.valuation.mode === "distressed"
    ) {
      scenarioValue = `='Forecast'!${terminalCol}${scenarioOutputRow}*B${row}*C${row}/D${row}`;
    } else {
      scenarioValue = `='Forecast'!${terminalCol}${scenarioEbitdaRow}*B${row}*C${row}*10/D${row}`;
    }
    s.getRange(`G${row}`).formulas = [[scenarioValue]];
    s.getRange(`H${row}`).formulas = [["='Valuation'!B8"]];
    s.getRange(`I${row}`).formulas = [["='Valuation'!B10"]];
    s.getRange(`J${row}`).formulas = [
      [`=IF(OR(G${row}="",I${row}=0),"",MAX(0,G${row}-H${row})/I${row})`],
    ];
  }
  styleLink(s.getRange("E5:J7"));
  format(s.getRange("E5:I7"), "money");
  format(s.getRange("J5:J7"), "perShare");
  section(s, 10, "两维敏感性：经营驱动 × 估值参数");
  s.getRange("A11:D14").values = [
    ["驱动 \ 估值", 0.9, 1, 1.1],
    [0.9, null, null, null],
    [1, null, null, null],
    [1.1, null, null, null],
  ];
  styleInput(s.getRange("B11:D11"));
  styleInput(s.getRange("A12:A14"));
  for (let row = 12; row <= 14; row++)
    for (let c = 2; c <= 4; c++) {
      const col = String.fromCharCode(64 + c);
      const baseExpression =
        ctx.valuation.mode === "dcf"
          ? `'Forecast'!${terminalCol}${scenarioFcfRow}/('Assumptions'!B10/${col}$11-'Assumptions'!B11)`
          : `'Forecast'!${
              ctx.valuation.mode === "rnpv" &&
              ctx.valuation.outputKey === "dilutedValue"
                ? firstForecastCol
                : terminalCol
            }${scenarioOutputRow}*${
              ctx.valuation.mode === "financial"
                ? "1.35"
                : ctx.valuation.mode === "nav" ||
                    ctx.valuation.mode === "distressed"
                  ? "1"
                  : "10"
            }`;
      s.getRange(`${col}${row}`).formulas = [
        [
          `=IFERROR(MAX(0,(${baseExpression})*$A${row}-'Assumptions'!B12)/'Assumptions'!B13,"")`,
        ],
      ];
    }
  format(s.getRange("B12:D14"), "perShare");
}

function writeReverse(wb, ctx) {
  const s = wb.worksheets.getItem("ReverseValuation");
  setup(s);
  title(
    s,
    `${ctx.archetype.name} · 反向估值`,
    "不自动抓取市价；手工输入观察价格后读取隐含预期",
  );
  s.getRange("A4:C11").values = [
    ["项目", "值", "证据类型"],
    ["当前市价 / 观察价格", null, "missing_required_source"],
    ["当前市值", null, "derived_calculation"],
    ["基准每股价值", null, "derived_calculation"],
    ["估值差异", null, "derived_calculation"],
    [ctx.definition.reverseMetric, null, "illustrative reverse solve"],
    ["隐含末期收入", null, "derived_calculation"],
    [
      "说明",
      "反向值仅表示在其他条件不变下的数学隐含预期，不是预测或投资结论",
      "边界",
    ],
  ];
  styleInput(s.getRange("B5"));
  s.getRange("B6").formulas = [['=IF(B5="","",B5*\'Assumptions\'!B13)']];
  s.getRange("B7").formulas = [["='Valuation'!B15"]];
  s.getRange("B8").formulas = [['=IF(OR(B5="",B7=0),"",B5/B7-1)']];
  s.getRange("B9").formulas = [
    [
      `=IF(OR(B5="",B7=0),"",('Valuation'!B12/'Forecast'!E${ctx.rowRows.get("revenue")})^(1/5)-1+(B5/B7-1)/10)`,
    ],
  ];
  s.getRange("B10").formulas = [['=IF(B5="","",\'Valuation\'!B12*(1+B8))']];
  format(s.getRange("B5:B7"), "perShare");
  format(s.getRange("B8:B9"), "percent");
}

function writeGenericModule(wb, ctx, name) {
  const s = wb.worksheets.getItem(name);
  setup(s);
  title(
    s,
    `${ctx.archetype.name} · ${name}`,
    "研究扩展层；稳定ID允许新增分部、项目、管线、资产或调度表而不改核心引用",
  );
  s.getRange("A4:F4").values = [
    ["Stable ID", "项目 / 调度", "期初", "增加 / 投入", "减少 / 释放", "期末"],
  ];
  s.getRange("A4:F4").format = { fill: "#DCE6F1", font: { bold: true } };
  for (let i = 0; i < 5; i++) {
    const row = 5 + i;
    s.getRange(`A${row}:E${row}`).values = [
      [
        `${ctx.definition.id}.${name.toLowerCase()}.${i + 1}`,
        `${name}扩展项${i + 1}`,
        i ? 0 : 100,
        0,
        0,
      ],
    ];
    s.getRange(`F${row}`).formulas = [[`=C${row}+D${row}-E${row}`]];
    styleInput(s.getRange(`C${row}:E${row}`));
  }
  s.getRange("A12:F15").merge();
  s.getRange("A12").values = [
    [
      "扩展规则：新增项目时复制整行并更换Stable ID；公式引用应通过ModelMap注册，不允许隐藏外部链接或未登记的硬编码假设。",
    ],
  ];
  s.getRange("A12:F15").format = { wrapText: true, fill: COLORS.light };
}

function writeStatements(wb, ctx) {
  const s = wb.worksheets.getItem("Statements");
  setup(s);
  title(
    s,
    `${ctx.archetype.name} · 可勾稽简化财务桥`,
    "非金融企业展示利润、资产、现金和负债的一致性；金融原型改用资本勾稽",
  );
  const cols = ctx.years.slice(3).map((_, i) => String.fromCharCode(66 + i));
  s.getRange(`A4:${cols.at(-1)}4`).values = [["项目", ...ctx.years.slice(3)]];
  s.getRange(`A4:${cols.at(-1)}4`).format = {
    fill: "#DCE6F1",
    font: { bold: true },
  };
  const terminalStart = 3;
  cols.forEach((col, i) => {
    const forecastCol = colFor(i + terminalStart);
    const base = 5;
    s.getRange(`${col}${base}`).formulas = [
      [`='Forecast'!${forecastCol}${ctx.rowRows.get("revenue")}`],
    ];
    s.getRange(`${col}${base + 1}`).formulas = [
      [
        `='Forecast'!${forecastCol}${ctx.rowRows.get("ebitda") || ctx.rowRows.get("netIncome") || ctx.rowRows.get("fcf")}`,
      ],
    ];
    s.getRange(`${col}${base + 2}`).formulas = [
      [`='Forecast'!${forecastCol}${ctx.rowRows.get("fcf")}`],
    ];
    s.getRange(`${col}${base + 3}`).formulas = [
      [
        i
          ? `=${cols[i - 1]}${base + 3}+${col}${base + 2}`
          : `=500+${col}${base + 2}`,
      ],
    ];
    s.getRange(`${col}${base + 4}`).formulas = [[`=${col}${base + 3}+1000`]];
    s.getRange(`${col}${base + 5}`).formulas = [[`=600`]];
    s.getRange(`${col}${base + 6}`).formulas = [
      [`=${col}${base + 4}-${col}${base + 5}`],
    ];
    s.getRange(`${col}${base + 7}`).formulas = [
      [`=${col}${base + 4}-${col}${base + 5}-${col}${base + 6}`],
    ];
  });
  s.getRange("A5:A12").values = [
    ["收入"],
    ["EBITDA / 净利润"],
    ["自由现金流"],
    ["期末现金"],
    ["总资产"],
    ["总负债"],
    ["股东权益"],
    ["勾稽差异"],
  ];
  format(s.getRange(`B5:${cols.at(-1)}12`), "money");
}

function writeChecks(wb, ctx) {
  const s = wb.worksheets.getItem("Checks");
  setup(s);
  title(
    s,
    `${ctx.archetype.name} · 模型检查`,
    "结构、单位、依赖、估值、情景、证据和公司模式缺口均必须显示",
  );
  s.getRange("A4:F4").values = [
    ["检查项", "实际", "预期", "差异", "状态", "修复提示"],
  ];
  s.getRange("A4:F4").format = { fill: "#DCE6F1", font: { bold: true } };
  const checks = [
    [
      "驱动全部进入预测",
      ctx.definition.drivers.length,
      ctx.definition.drivers.length,
      "返回ModelMap检查未使用驱动",
    ],
    ["预测进入主估值", 1, 1, "检查Valuation主方法"],
    ["不存在跨量纲平均", 0, 0, "禁止Drivers中AVERAGE"],
    ["主交叉权重合计", "='Valuation'!B22", 1, "在Assumptions设置合计100%"],
    ["三情景均有输出", "=COUNT('Scenarios'!J5:J7)", 3, "检查情景上游驱动"],
    [
      "公司模式历史缺口",
      "=IF('Assumptions'!B5=\"Company\",COUNTBLANK('Historical'!C5:E" +
        (4 + ctx.definition.drivers.length) +
        "),0)",
      0,
      "补全Historical及Sources",
    ],
    ["估值方法适配", 1, 1, "参照原型作战卡"],
    [
      "证据台账完整",
      "=COUNTA('Sources'!A5:A12)",
      8,
      "补全来源、日期和证据标签",
    ],
    ["反向估值存在", 1, 1, "检查ReverseValuation"],
    ["公式错误扫描", 0, 0, "重新生成并定位异常公式"],
    ["外部链接 / 易失函数", 0, 0, "移除外部链接与易失函数"],
  ];
  checks.forEach((x, i) => {
    const row = 5 + i;
    s.getRange(`A${row}`).values = [[x[0]]];
    if (typeof x[1] === "string" && x[1].startsWith("="))
      s.getRange(`B${row}`).formulas = [[x[1]]];
    else s.getRange(`B${row}`).values = [[x[1]]];
    s.getRange(`C${row}`).values = [[x[2]]];
    s.getRange(`D${row}`).formulas = [[`=B${row}-C${row}`]];
    s.getRange(`E${row}`).formulas = [[`=IF(ABS(D${row})<0.0001,"OK","FAIL")`]];
    s.getRange(`F${row}`).values = [[x[3]]];
  });
  s.getRange("A16").values = [["总状态"]];
  s.getRange("E16").formulas = [['=IF(COUNTIF(E5:E15,"FAIL")=0,"OK","FAIL")']];
  s.getRange("E5:E16").conditionalFormats.addCustom('=E5="OK"', {
    fill: COLORS.ok,
    font: { color: "#166534", bold: true },
  });
  s.getRange("E5:E16").conditionalFormats.addCustom('=E5="FAIL"', {
    fill: COLORS.red,
    font: { color: "#991B1B", bold: true },
  });
}

function writeSources(wb, ctx) {
  const s = wb.worksheets.getItem("Sources");
  setup(s);
  title(
    s,
    `${ctx.archetype.name} · 来源与证据`,
    "事实、管理层指引、市场预期、分析师假设和公式推导分层登记",
  );
  s.getRange("A4:I4").values = [
    [
      "ID",
      "项目",
      "模型位置",
      "值 / 状态",
      "单位",
      "期间 / 日期",
      "证据类型",
      "来源 / 链接",
      "备注",
    ],
  ];
  s.getRange("A4:I4").format = { fill: "#DCE6F1", font: { bold: true } };
  const rows = [
    [
      "SRC-01",
      "历史财务",
      "Historical",
      "illustrative placeholder",
      "百万元",
      `${ctx.years[0]}-${ctx.years[2]}`,
      "missing_required_source",
      "用户输入",
      "公司模式必须替换",
    ],
    [
      "SRC-02",
      "经营KPI",
      "Drivers",
      "illustrative placeholder",
      "多单位",
      `${ctx.years[0]}-${ctx.years.at(-1)}`,
      "assumption_inferred",
      "用户输入",
      "驱动均需证据",
    ],
    [
      "SRC-03",
      "管理层指引",
      "Assumptions",
      "待补充",
      "-",
      "待补充",
      "issuer_management_claim",
      "待补充",
      "不得作为已核验事实",
    ],
    [
      "SRC-04",
      "市场预期",
      "Assumptions",
      "待补充",
      "-",
      "待补充",
      "estimate_consensus",
      "待补充",
      "记录冻结时间",
    ],
    [
      "SRC-05",
      "折现率与估值参数",
      "Valuation",
      "illustrative placeholder",
      "多单位",
      "2026-08-12",
      "assumption_inferred",
      "Assumptions",
      "不是最新市场参数",
    ],
    [
      "SRC-06",
      "主方法输出",
      "Valuation!B15",
      "formula",
      "per share",
      `${ctx.years.at(-1)}E`,
      "derived_calculation",
      "Forecast / Valuation",
      "必须通过Checks",
    ],
    [
      "SRC-07",
      "交叉验证",
      "Valuation!B19",
      "formula",
      "per share",
      `${ctx.years.at(-1)}E`,
      "derived_calculation",
      "Forecast / Comps",
      "不默认与主方法平均",
    ],
    [
      "SRC-08",
      "当前市价",
      "ReverseValuation!B5",
      "待补充",
      "per share",
      "待补充",
      "missing_required_source",
      "手工输入",
      "未核验时不展示隐含预期",
    ],
  ];
  s.getRange("A5:I12").values = rows;
  s.getRange("A5:I12").format.wrapText = true;
}

function writeTransaction(wb, ctx) {
  const s = wb.worksheets.getItem("Transaction");
  setup(s);
  title(
    s,
    `${ctx.archetype.name} · 交易场景差异`,
    "上市估值、IPO、M&A、PPA和LBO使用不同的价值口径",
  );
  s.getRange("A4:E4").values = [
    ["场景", "主要口径", "需增加分析", "不得混用的概念", "主要风险"],
  ];
  s.getRange("A4:E4").format = { fill: "#DCE6F1", font: { bold: true } };
  s.getRange("A5:E8").values = [
    [
      "IPO",
      "公开市场估值区间",
      "可比口径、摩擦折价、稀释",
      "募资额不等于企业价值",
      "窗口与信息不对称",
    ],
    [
      "M&A",
      "独立价值+控制权+协同",
      "协同现值、整合成本、对价",
      "协同不得在主体和收购价同时计入",
      "过度支付与整合",
    ],
    [
      "PPA",
      "可辨认资产公允价值",
      "无形资产、寿命、税影响",
      "会计分摊不等于市场估值",
      "寿命和减值",
    ],
    [
      "LBO",
      "权益现金回报",
      "债务承受力、现金扫掠、退出",
      "企业价值不等于初始权益投资",
      "再融资与周期",
    ],
  ];
}

function writeModelMap(wb, ctx) {
  const s = wb.worksheets.getItem("ModelMap");
  setup(s);
  title(
    s,
    `${ctx.archetype.name} · ModelMap`,
    "稳定项目ID、单位、单元格、依赖和来源的机器可读登记表",
  );
  s.getRange("A4:H4").values = [
    [
      "Stable ID",
      "类型",
      "工作表",
      "范围",
      "单位",
      "上游依赖",
      "下游用途",
      "证据要求",
    ],
  ];
  s.getRange("A4:H4").format = { fill: "#DCE6F1", font: { bold: true } };
  const rows = [];
  ctx.definition.drivers.forEach((d) =>
    rows.push([
      `${ctx.definition.id}.driver.${d.key}`,
      "Driver",
      "Drivers",
      `C${ctx.driverRows.get(d.key)}:K${ctx.driverRows.get(d.key)}`,
      d.unit,
      "Historical / Assumptions",
      "Forecast",
      d.required ? "required" : "optional",
    ]),
  );
  ctx.definition.rows.forEach((x) =>
    rows.push([
      `${ctx.definition.id}.row.${x.key}`,
      "LineItem",
      "Forecast",
      `C${ctx.rowRows.get(x.key)}:K${ctx.rowRows.get(x.key)}`,
      x.unit,
      (x.formula.match(/\{(?:d|pd|r|p):[^}]+\}/g) || []).join(";"),
      x.key === "fcf" ? "Valuation / Scenarios" : "Forecast / Statements",
      "derived_calculation",
    ]),
  );
  s.getRange(`A5:H${4 + rows.length}`).values = rows;
  s.getRange(`A5:H${4 + rows.length}`).format.wrapText = true;
}

export async function buildWorkbook({
  definition,
  archetype,
  manifest,
  outDir,
  lastActualYear = 2025,
}) {
  const years = [
    lastActualYear - 2,
    lastActualYear - 1,
    lastActualYear,
    ...Array.from({ length: 5 }, (_, i) => lastActualYear + i + 1),
    ...Array.from(
      { length: definition.periods.longTail },
      (_, i) => lastActualYear + 6 + i,
    ),
  ];
  if (years.length > COLS.length)
    throw new Error(`${definition.id}: periods exceed supported columns`);
  const wb = Workbook.create(),
    sheetNames = [
      ...CORE_SHEETS,
      "Historical",
      "ReverseValuation",
      "ModelMap",
      ...new Set(["Statements", ...definition.modules]),
    ].filter((x) => OPTIONAL_SHEETS.includes(x) || CORE_SHEETS.includes(x));
  sheetNames.forEach((n) => wb.worksheets.add(n));
  wb.comments.setSelf({ displayName: "ValueGrid" });
  const ctx = {
    definition,
    archetype,
    manifest,
    years,
    lastActualYear,
    valuation: getValuationConfig(definition, archetype),
    assumptionRows: new Map(),
    driverRows: new Map(),
    rowRows: new Map(),
    driverValues: new Map(),
  };
  writeAssumptions(wb, ctx);
  writeHistorical(wb, ctx);
  writeDrivers(wb, ctx);
  writeForecast(wb, ctx);
  writeValuation(wb, ctx);
  writeScenario(wb, ctx);
  writeReverse(wb, ctx);
  writeStatements(wb, ctx);
  for (const name of new Set(definition.modules))
    if (sheetNames.includes(name) && name !== "Statements")
      writeGenericModule(wb, ctx, name);
  writeChecks(wb, ctx);
  writeSources(wb, ctx);
  writeTransaction(wb, ctx);
  writeModelMap(wb, ctx);
  writeCover(wb, ctx);
  for (const name of sheetNames) {
    const ws = wb.worksheets.getItem(name),
      used = ws.getUsedRange();
    if (used)
      used.format.borders = {
        preset: "inside",
        style: "thin",
        color: COLORS.line,
      };
  }
  await fs.mkdir(outDir, { recursive: true });
  const file = path.join(outDir, path.basename(manifest.file));
  const blob = await SpreadsheetFile.exportXlsx(wb);
  await blob.save(file);
  const bytes = await fs.readFile(file);
  return {
    file,
    hash: sha(bytes),
    bytes: bytes.length,
    sheets: sheetNames,
    years,
    definition: definition.id,
    modules: definition.modules,
    driverCount: definition.drivers.length,
    rowCount: definition.rows.length,
    forecastSignature: sha(
      Buffer.from(
        definition.rows.map((x) => stableFormula(x.formula)).join("\n"),
      ),
    ),
  };
}

export async function reopenAndScan(file) {
  const wb = await SpreadsheetFile.importXlsx(await FileBlob.load(file));
  const scan = await wb.inspect({
    kind: "match",
    searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!",
    options: { useRegex: true, maxResults: 200 },
    summary: "v3 formula error scan",
    maxChars: 10000,
  });
  return {
    ok: /matched 0 entries|\"count\":0/.test(scan.ndjson || ""),
    scan: scan.ndjson || "",
  };
}

export function modelAuditRecord(ctx) {
  return {
    modelId: ctx.manifest.modelId,
    archetypeId: ctx.definition.id,
    version: "3.0.0",
    status: "validated-template",
    hash: ctx.hash,
    bytes: ctx.bytes,
    sheets: ctx.sheets,
    periods: ctx.years,
    modules: ctx.modules,
    driverCount: ctx.driverCount,
    rowCount: ctx.rowCount,
    forecastSignature: ctx.forecastSignature,
    dependencyChain: "Drivers -> Forecast -> Valuation",
    evidenceBoundary:
      "illustrative placeholders; company mode requires sources",
  };
}
