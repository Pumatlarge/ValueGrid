import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const workbookDir = path.join(root, "workbooks");
const outputDir = path.join(workbookDir, "outputs", "2026-08-10");
const previewDir = path.join(workbookDir, "previews", "2026-08-10");
await fs.mkdir(outputDir, { recursive: true });
await fs.mkdir(previewDir, { recursive: true });

const publicCases = [
  ["midea", "美的集团", "A股/H股", "制造与消费耐用品", ["FCFF DCF", "PE", "EV/EBITDA"], "https://www.midea.com/global/news/midea-group-reports-q1-2025-results-revenue-hits-rmb-128-4b-with-38-0-net-profit-growth", 100000, 0.07, 0.15, 0.25, 0.035, 0.085, 0.025, 0.02, 8.5, 20000, 7000],
  ["tencent", "腾讯", "港股", "互联网平台与SOTP", ["SOTP", "DCF", "EV/GMV"], "https://www.tencent.com.cn/en-us/investors/financial-reports.html", 650000, 0.10, 0.30, 0.20, 0.04, 0.085, 0.025, 0.02, 12.0, -300000, 9500],
  ["microsoft", "Microsoft", "美股", "软件与云", ["DCF", "EV/Revenue", "FCF Yield"], "https://www.microsoft.com/en-us/investor/annual-reports", 250000, 0.12, 0.42, 0.18, 0.05, 0.085, 0.03, 0.02, 16.0, -50000, 7500],
  ["cmb", "招商银行", "A股/H股", "银行", ["P/B-ROE", "Residual Income", "DDM"], "https://english.cmbchina.com/CmbIR/intro.aspx?type=report", 370000, 0.06, 0.35, 0.25, 0.01, 0.095, 0.02, 0.01, 1.05, 0, 39000],
  ["aia", "友邦保险", "港股", "保险", ["P/EV", "VNB Multiple", "DDM"], "https://www.aia.com/en/investor-relations/overview/results-presentations", 38000, 0.08, 0.20, 0.20, 0.02, 0.09, 0.015, 0.01, 1.2, 0, 12000],
  ["exxon", "Exxon Mobil", "美股", "能源与资源", ["NAV", "Mid-cycle DCF", "EV/EBITDA"], "https://investor.exxonmobil.com/sec-filings/annual-reports", 340000, 0.04, 0.22, 0.22, 0.03, 0.10, 0.04, 0.03, 7.0, 40000, 4000],
  ["linkreit", "领展REIT", "港股", "REIT与地产", ["NAV", "Cap Rate", "P/FFO"], "https://www.linkreit.com/en/investor-relations/financial-reports/", 13000, 0.05, 0.65, 0.16, 0.00, 0.085, 0.04, 0.02, 12.0, 80000, 8000],
  ["vertex", "Vertex Pharmaceuticals", "美股", "医药与生物科技", ["rNPV", "SOTP", "DCF"], "https://investors.vrtx.com/", 11000, 0.10, 0.45, 0.18, 0.04, 0.09, 0.035, 0.02, 14.0, -3000, 260],
  ["tsmc-capstone", "台积电（结业案例）", "台股/美股ADR", "半导体周期", ["DCF", "Mid-cycle", "EV/EBITDA"], "https://investor.tsmc.com/english/financial-reports", 130000, 0.16, 0.52, 0.20, 0.06, 0.095, 0.06, 0.04, 12.0, -30000, 5200]
];
const transactionCases = [
  ["private-core", "成熟私企估值", "Private", "成熟私企", ["DCF", "Trading Comps", "Precedent Transactions"], "internal training dataset", 450, 0.08, 0.24, 0.25, 0.03, 0.14, 0.04, 0.03, 8.0, 900, 100],
  ["startup-vc", "创业公司与VC法", "Private", "创业公司", ["VC Method", "Scenario", "Option Pool"], "internal training dataset", 80, 0.45, 0.12, 0.20, 0.02, 0.22, 0.05, 0.04, 10.0, -20, 20],
  ["ipo", "IPO估值与稀释", "Private", "IPO", ["IPO Comps", "DCF", "Dilution"], "internal training dataset", 1200, 0.18, 0.30, 0.22, 0.04, 0.12, 0.04, 0.03, 11.0, 150, 180],
  ["merger", "并购增厚摊薄", "Transaction", "并购", ["Merger Model", "SOTP", "Accretion/Dilution"], "internal training dataset", 1800, 0.08, 0.28, 0.24, 0.03, 0.12, 0.03, 0.02, 9.0, 500, 210],
  ["ppa", "PPA与商誉", "Transaction", "购买会计", ["PPA", "Purchase Accounting"], "internal training dataset", 1800, 0.08, 0.28, 0.24, 0.03, 0.12, 0.03, 0.02, 9.0, 500, 210],
  ["lbo", "LBO结构与回报", "Transaction", "Sponsor LBO", ["LBO", "Debt Schedule", "Sensitivity"], "internal training dataset", 900, 0.06, 0.25, 0.25, 0.03, 0.14, 0.03, 0.02, 9.0, 1500, 100],
  ["transaction-capstone", "Atlas Components（仿真结业）", "Private", "交易估值综合", ["Merger Model", "PPA", "LBO"], "internal training dataset", 1800, 0.08, 0.28, 0.24, 0.03, 0.12, 0.03, 0.02, 9.0, 500, 210]
];

function cleanName(s){return s.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");}
function setHeader(range, fill="#12283d"){range.format={fill,font:{bold:true,color:"#FFFFFF"},horizontalAlignment:"left",verticalAlignment:"center"};}
function setSection(range){range.format={fill:"#eaf1ff",font:{bold:true,color:"#1f4d9b"},borders:{preset:"outside",style:"thin",color:"#cbd8ea"}};}
function setNumber(range, fmt){range.format.numberFormat=fmt;range.format.horizontalAlignment="right";}
function writeInputRow(sheet,row,label,value,unit,status,notes,blank){sheet.getRange(`A${row}:E${row}`).values=[[label,blank?null:value,unit,status,notes]];sheet.getRange(`A${row}`).format.font={bold:true,color:"#17212b"};sheet.getRange(`B${row}`).format.font={color:blank?"#1f55b4":"#1f55b4"};}

async function buildOne(meta, blank){
  const [id,name,market,family,methods,source,baseRevenue,growth,margin,tax,da, wacc, capex, nwc, exitMultiple, netDebt, shares] = meta;
  const wb=Workbook.create();
  const cover=wb.worksheets.add("Cover");
  const inputs=wb.worksheets.add("Inputs");
  const operating=wb.worksheets.add("Operating Model");
  const valuation=wb.worksheets.add("Valuation");
  const sensitivity=wb.worksheets.add("Sensitivity");
  const checks=wb.worksheets.add("Checks");
  const sources=wb.worksheets.add("Sources");
  for(const s of [cover,inputs,operating,valuation,sensitivity,checks,sources]){s.showGridLines=false;}

  cover.getRange("A1:H1").merge();cover.getRange("A1").values=[[`${name} · ${family} · ${blank?"Blank Practice":"Answer Model"}`]];cover.getRange("A1:H1").format={fill:"#12283d",font:{bold:true,color:"#FFFFFF",size:16},horizontalAlignment:"left",verticalAlignment:"center"};cover.getRange("A3:B10").values=[["Model purpose","Industry valuation training"],["Case",name],["Market",market],["Valuation family",family],["Methods",methods.join(" / ")],["Valuation date","2026-08-07"],["Data status",blank?"blank practice inputs":"illustrative training dataset"],["Model version","v0.1.0"]];cover.getRange("A3:A10").format.font={bold:true,color:"#667687"};cover.getRange("A3:B10").format.borders={preset:"outside",style:"thin",color:"#dfe6ed"};cover.getRange("A12:H14").merge();cover.getRange("A12").values=[["使用说明：先完成 Inputs 中的蓝色输入，再检查 Operating Model、Valuation、Sensitivity 和 Checks。所有数值均应在 Sources 中保留来源、日期、单位和状态。illustrative 数值仅用于学习模型结构，不构成实时投资建议。"]];cover.getRange("A12:H14").format={fill:"#f5f8fb",wrapText:true,font:{color:"#526477",size:10},verticalAlignment:"top"};cover.getRange("A:A").format.columnWidth=20;cover.getRange("B:B").format.columnWidth=32;cover.getRange("C:H").format.columnWidth=14;

  inputs.getRange("A1:E1").merge();inputs.getRange("A1").values=[["Inputs · Source-backed assumptions and training drivers"]];setHeader(inputs.getRange("A1:E1"));inputs.getRange("A3:E3").values=[["Input","Value","Unit","Status","Notes"]];setSection(inputs.getRange("A3:E3"));
  const rows=[
    [5,"Valuation date","2026-08-07","date","source_snapshot","same-date market reference"],
    [6,"Currency / unit",market==="美股"?"USD mm":"Local currency mm","text","metadata","do not mix units"],
    [7,"Base revenue",baseRevenue,"mm","illustrative","replace with official historical revenue"],
    [8,"Revenue growth",growth,"%","internal_assumption","visible forecast driver"],
    [9,"EBITDA margin",margin,"%","internal_assumption","visible forecast driver"],
    [10,"Cash tax rate",tax,"%","internal_assumption","normalized tax rate"],
    [11,"D&A / Revenue",da,"%","internal_assumption","non-cash add-back"],
    [12,"WACC",wacc,"%","internal_assumption","must exceed terminal growth"],
    [13,"Capex / Revenue",capex,"%","internal_assumption","cash investment"],
    [14,"NWC / Revenue",nwc,"%","internal_assumption","operating working capital"],
    [15,"Terminal growth",0.02,"%","internal_assumption","long-term steady state"],
    [16,"Exit EBITDA multiple",exitMultiple,"x","market_expectation","cross-check only"],
    [17,"Net debt / (net cash)",netDebt,"mm","illustrative","bridge from EV to equity"],
    [18,"Diluted shares",shares,"mm","illustrative","per-share bridge"],
    [20,"Entry / purchase multiple",exitMultiple,"x","internal_assumption","transaction extension"],
    [21,"Debt as % of purchase",0.45,"%","internal_assumption","LBO / transaction extension"],
    [22,"Synergy / operating uplift",0.05,"%","internal_assumption","merger extension"]
  ];
  rows.forEach(([r,l,v,u,st,n])=>writeInputRow(inputs,r,l,v,u,st,n,blank));
  setNumber(inputs.getRange("B7:B7"),"#,##0;[Red](#,##0);-");setNumber(inputs.getRange("B8:B15"),"0.0%;[Red](0.0%);-");setNumber(inputs.getRange("B16:B16"),"0.0x;[Red](0.0x);-");setNumber(inputs.getRange("B17:B18"),"#,##0;[Red](#,##0);-");setNumber(inputs.getRange("B20:B20"),"0.0x;[Red](0.0x);-");setNumber(inputs.getRange("B21:B22"),"0.0%;[Red](0.0%);-");inputs.getRange("A:A").format.columnWidth=26;inputs.getRange("B:B").format.columnWidth=18;inputs.getRange("C:C").format.columnWidth=15;inputs.getRange("D:D").format.columnWidth=20;inputs.getRange("E:E").format.columnWidth=38;inputs.freezePanes.freezeRows(3);
  try{wb.comments.setSelf({displayName:"Codex"});wb.comments.addThread({cell:inputs.getRange("B7")},`Source status: ${blank?"blank practice input":"illustrative training dataset"}. Replace with official source snapshot before investment use.`);}catch{}

  operating.getRange("A1:G1").merge();operating.getRange("A1").values=[["Operating Model · Driver-based forecast"]];setHeader(operating.getRange("A1:G1"));operating.getRange("A3:G3").values=[["Metric","2025A","2026E","2027E","2028E","2029E","2030E"]];setSection(operating.getRange("A3:G3"));
  const labels=[[5,"Revenue"],[6,"Growth"],[7,"EBITDA margin"],[8,"EBITDA"],[9,"D&A"],[10,"EBIT"],[11,"Cash Taxes"],[12,"NOPAT"],[13,"Capex"],[14,"Change in NWC"],[15,"UFCF"],[16,"Discount Period"],[17,"Discount Factor"],[18,"PV of UFCF"]];
  labels.forEach(([r,l])=>operating.getRange(`A${r}`).values=[[l]]);operating.getRange("A5:A18").format.font={bold:true};
  operating.getRange("B5").formulas=[["=IF('Inputs'!B7=\"\",\"\",'Inputs'!B7)"]];operating.getRange("C5").formulas=[["=IF(B5=\"\",\"\",B5*(1+'Inputs'!B8))"]];operating.getRange("C5:G5").fillRight();operating.getRange("B6").values=[[null]];operating.getRange("C6").formulas=[["=IF('Inputs'!B8=\"\",\"\",'Inputs'!B8)"]];operating.getRange("C6:G6").fillRight();operating.getRange("B7").formulas=[["=IF('Inputs'!B9=\"\",\"\",'Inputs'!B9)"]];operating.getRange("C7:G7").formulas=[["=IF('Inputs'!B9=\"\",\"\",'Inputs'!B9)"]];operating.getRange("B7:G7").fillRight();
  operating.getRange("B8").formulas=[["=IF(B5=\"\",\"\",B5*B7)"]];operating.getRange("B8:G8").fillRight();operating.getRange("B9").formulas=[["=IF(B5=\"\",\"\",B5*'Inputs'!B11)"]];operating.getRange("B9:G9").fillRight();operating.getRange("B10").formulas=[["=IF(B8=\"\",\"\",B8-B9)"]];operating.getRange("B10:G10").fillRight();operating.getRange("B11").formulas=[["=IF(B10=\"\",\"\",B10*'Inputs'!B10)"]];operating.getRange("B11:G11").fillRight();operating.getRange("B12").formulas=[["=IF(B10=\"\",\"\",B10-B11)"]];operating.getRange("B12:G12").fillRight();operating.getRange("B13").formulas=[["=IF(B5=\"\",\"\",B5*'Inputs'!B13)"]];operating.getRange("B13:G13").fillRight();operating.getRange("B14").values=[[null]];operating.getRange("C14").formulas=[["=IF(C5=\"\",\"\",(C5-B5)*'Inputs'!B14)"]];operating.getRange("C14:G14").fillRight();operating.getRange("B15").formulas=[["=IF(B12=\"\",\"\",B12+B9-B13)"]];operating.getRange("C15").formulas=[["=IF(C12=\"\",\"\",C12+C9-C13-C14)"]];operating.getRange("B15:G15").fillRight();operating.getRange("B16").values=[[0]];operating.getRange("C16:G16").values=[[1,2,3,4,5]];operating.getRange("B17").formulas=[["=IF('Inputs'!B12=\"\",\"\",1)"]];operating.getRange("C17").formulas=[["=IF('Inputs'!B12=\"\",\"\",1/(1+'Inputs'!B12)^C16)"]];operating.getRange("C17:G17").fillRight();operating.getRange("B18").formulas=[["=IF(B15=\"\",\"\",B15*B17)"]];operating.getRange("B18:G18").fillRight();setNumber(operating.getRange("B5:G5"),"#,##0;[Red](#,##0);-");setNumber(operating.getRange("B8:G15"),"#,##0;[Red](#,##0);-");setNumber(operating.getRange("B18:G18"),"#,##0;[Red](#,##0);-");setNumber(operating.getRange("B6:G7"),"0.0%;[Red](0.0%);-");setNumber(operating.getRange("B17:G17"),"0.000x");operating.getRange("A:A").format.columnWidth=24;operating.getRange("B:G").format.columnWidth=15;operating.freezePanes.freezeRows(3);

  valuation.getRange("A1:B1").merge();valuation.getRange("A1").values=[["Valuation · EV to Equity Value bridge"]];setHeader(valuation.getRange("A1:B1"));valuation.getRange("A3:B3").values=[["Output","Value"]];setSection(valuation.getRange("A3:B3"));valuation.getRange("A5:A14").values=[["PV of Forecast UFCF"],["Terminal UFCF"],["Terminal Value - Gordon Growth"],["PV of Terminal Value"],["Enterprise Value"],["Net Debt / (Net Cash)"],["Equity Value"],["Diluted Shares"],["Implied Share Value"],["Exit Multiple Cross-check EV"]];valuation.getRange("B5").formulas=[["=IF('Inputs'!B7=\"\",\"\",SUM('Operating Model'!C18:G18))"]];valuation.getRange("B6").formulas=[["=IF('Operating Model'!G15=\"\",\"\",'Operating Model'!G15)"]];valuation.getRange("B7").formulas=[["=IF(OR('Inputs'!B12=\"\",'Inputs'!B15=\"\"),\"\",B6*(1+'Inputs'!B15)/('Inputs'!B12-'Inputs'!B15))"]];valuation.getRange("B8").formulas=[["=IF(B7=\"\",\"\",B7*'Operating Model'!G17)"]];valuation.getRange("B9").formulas=[["=IF(B5=\"\",\"\",B5+B8)"]];valuation.getRange("B10").formulas=[["=IF('Inputs'!B17=\"\",\"\",'Inputs'!B17)"]];valuation.getRange("B11").formulas=[["=IF(OR(B9=\"\",B10=\"\"),\"\",B9-B10)"]];valuation.getRange("B12").formulas=[["=IF('Inputs'!B18=\"\",\"\",'Inputs'!B18)"]];valuation.getRange("B13").formulas=[["=IF(OR(B11=\"\",B12=\"\"),\"\",B11/B12)"]];valuation.getRange("B14").formulas=[["=IF('Inputs'!B16=\"\",\"\",'Operating Model'!G8*'Inputs'!B16)"]];setNumber(valuation.getRange("B5:B11"),"#,##0;[Red](#,##0);-");setNumber(valuation.getRange("B12:B12"),"#,##0;[Red](#,##0);-");setNumber(valuation.getRange("B13:B13"),"#,##0.00;[Red](#,##0.00);-");setNumber(valuation.getRange("B14:B14"),"#,##0;[Red](#,##0);-");valuation.getRange("A:A").format.columnWidth=34;valuation.getRange("B:B").format.columnWidth=20;

  sensitivity.getRange("A1:G1").merge();sensitivity.getRange("A1").values=[["Sensitivity · Implied share value"]];setHeader(sensitivity.getRange("A1:G1"));sensitivity.getRange("A3:G3").values=[["WACC / g","1.0%","1.5%","2.0%","2.5%","3.0%","Notes"]];setSection(sensitivity.getRange("A3:G3"));sensitivity.getRange("A4:A8").values=[[0.07],[0.08],[0.09],[0.10],[0.11]];setNumber(sensitivity.getRange("A4:A8"),"0.0%");const gs=["B","C","D","E","F"];for(let r=4;r<=8;r++){for(const col of gs){sensitivity.getRange(`${col}${r}`).formulas=[[`=IF(OR('Inputs'!B18=\"\",'Operating Model'!G15=\"\"),\"\",(SUM('Operating Model'!C18:G18)+('Operating Model'!G15*(1+${col}$3)/(\$A${r}-${col}$3))*'Operating Model'!G17-'Inputs'!B17)/'Inputs'!B18)`]];}}sensitivity.getRange("G4:G8").values=[["Rows = WACC"],["Columns = terminal growth"],["Formula-driven"],["Blank inputs remain blank"],["Use as range, not point target"]];setNumber(sensitivity.getRange("B4:F8"),"#,##0.00;[Red](#,##0.00);-");sensitivity.getRange("A:A").format.columnWidth=18;sensitivity.getRange("B:F").format.columnWidth=16;sensitivity.getRange("G:G").format.columnWidth=25;

  checks.getRange("A1:F1").merge();checks.getRange("A1").values=[["Checks · Formula and bridge quality control"]];setHeader(checks.getRange("A1:F1"));checks.getRange("A3:F3").values=[["Check","Actual","Expected","Difference","Status","Fix hint"]];setSection(checks.getRange("A3:F3"));checks.getRange("A5:A9").values=[["Input completeness"],["WACC > terminal growth"],["UFCF tie-out"],["EV bridge"],["Model status"]];checks.getRange("B5").formulas=[["=COUNTA('Inputs'!B7:B18)"]];checks.getRange("C5").values=[[12]];checks.getRange("D5").formulas=[["=B5-C5"]];checks.getRange("E5").formulas=[["=IF(B5=C5,\"OK\",\"CHECK\")"]];checks.getRange("F5").values=[["Complete the blue input cells"]];checks.getRange("B6").formulas=[["='Inputs'!B12"]];checks.getRange("C6").formulas=[["='Inputs'!B15"]];checks.getRange("D6").formulas=[["=B6-C6"]];checks.getRange("E6").formulas=[["=IF(B6>C6,\"OK\",\"CHECK\")"]];checks.getRange("F6").values=[["WACC must exceed terminal growth"]];checks.getRange("B7").formulas=[["='Operating Model'!B15"]];checks.getRange("C7").formulas=[["='Operating Model'!B12+'Operating Model'!B9-'Operating Model'!B13-'Operating Model'!B14"]];checks.getRange("D7").formulas=[["=B7-C7"]];checks.getRange("E7").formulas=[["=IF(ABS(D7)<0.1,\"OK\",\"CHECK\")"]];checks.getRange("F7").values=[["Trace UFCF components"]];checks.getRange("B8").formulas=[["='Valuation'!B9"]];checks.getRange("C8").formulas=[["='Valuation'!B5+'Valuation'!B8"]];checks.getRange("D8").formulas=[["=B8-C8"]];checks.getRange("E8").formulas=[["=IF(ABS(D8)<0.1,\"OK\",\"CHECK\")"]];checks.getRange("F8").values=[["Review forecast PV and terminal PV"]];checks.getRange("B9").formulas=[["=COUNTIF(E5:E8,\"CHECK\")"]];checks.getRange("C9").values=[[0]];checks.getRange("D9").formulas=[["=B9-C9"]];checks.getRange("E9").formulas=[["=IF(B9=0,\"OK\",\"CHECK\")"]];checks.getRange("F9").values=[["Model status is OK when all checks pass"]];setNumber(checks.getRange("B5:D9"),"#,##0.00;[Red](#,##0.00);-");checks.getRange("E5:E9").conditionalFormats.add("containsText",{text:"OK",format:{fill:"#e6f7f3",font:{color:"#11796c",bold:true}}});checks.getRange("E5:E9").conditionalFormats.add("containsText",{text:"CHECK",format:{fill:"#fdeaea",font:{color:"#ad4747",bold:true}}});checks.getRange("A:A").format.columnWidth=26;checks.getRange("B:D").format.columnWidth=16;checks.getRange("E:E").format.columnWidth=14;checks.getRange("F:F").format.columnWidth=34;

  sources.getRange("A1:G1").merge();sources.getRange("A1").values=[["Sources · Audit trail and data status"]];setHeader(sources.getRange("A1:G1"));sources.getRange("A3:G3").values=[["Source ID","Item","Period / date","Source type","URL / location","Status","Notes"]];setSection(sources.getRange("A3:G3"));sources.getRange("A4:G7").values=[["SRC-001","Company report / IR entry","2026-08-07","Company IR",source,"available","Use official report before replacing illustrative inputs"],["SRC-002","Model assumptions","2026-08-07","internal_assumption","Inputs sheet","illustrative","Visible assumptions, not consensus"],["SRC-003","Valuation date","2026-08-07","market_data","User-defined snapshot date","source_snapshot","Use same date across comparable companies"],["SRC-004","Model status","v0.1.0","model_control","Checks sheet","pending","All checks should be OK after completing inputs"]];sources.getRange("A:A").format.columnWidth=14;sources.getRange("B:B").format.columnWidth=28;sources.getRange("C:C").format.columnWidth=18;sources.getRange("D:D").format.columnWidth=18;sources.getRange("E:E").format.columnWidth=48;sources.getRange("F:F").format.columnWidth=16;sources.getRange("G:G").format.columnWidth=42;sources.getRange("A4:G7").format.wrapText=true;

  // Re-seed horizontally filled formulas with absolute input references. This prevents fillRight from shifting Inputs!Bxx into text columns.
  operating.getRange("B5").formulas=[["=IF('Inputs'!$B$7=\"\",\"\",'Inputs'!$B$7)"]];
  operating.getRange("C5").formulas=[["=IF(B5=\"\",\"\",B5*(1+'Inputs'!$B$8))"]];operating.getRange("C5:G5").fillRight();
  operating.getRange("C6").formulas=[["=IF('Inputs'!$B$8=\"\",\"\",'Inputs'!$B$8)"]];operating.getRange("C6:G6").fillRight();
  operating.getRange("B7").formulas=[["=IF('Inputs'!$B$9=\"\",\"\",'Inputs'!$B$9)"]];operating.getRange("B7:G7").fillRight();
  operating.getRange("B9").formulas=[["=IF(B5=\"\",\"\",B5*'Inputs'!$B$11)"]];operating.getRange("B9:G9").fillRight();
  operating.getRange("B11").formulas=[["=IF(B10=\"\",\"\",B10*'Inputs'!$B$10)"]];operating.getRange("B11:G11").fillRight();
  operating.getRange("B13").formulas=[["=IF(B5=\"\",\"\",B5*'Inputs'!$B$13)"]];operating.getRange("B13:G13").fillRight();
  operating.getRange("C14").formulas=[["=IF(C5=\"\",\"\",(C5-B5)*'Inputs'!$B$14)"]];operating.getRange("C14:G14").fillRight();
  operating.getRange("B17").formulas=[["=IF('Inputs'!$B$12=\"\",\"\",1)"]];operating.getRange("C17").formulas=[["=IF('Inputs'!$B$12=\"\",\"\",1/(1+'Inputs'!$B$12)^C16)"]];operating.getRange("C17:G17").fillRight();
  valuation.getRange("B5").formulas=[["=IF('Inputs'!$B$7=\"\",\"\",SUM('Operating Model'!C18:G18))"]];
  valuation.getRange("B7").formulas=[["=IF(OR('Inputs'!$B$12=\"\",'Inputs'!$B$15=\"\"),\"\",B6*(1+'Inputs'!$B$15)/('Inputs'!$B$12-'Inputs'!$B$15))"]];
  valuation.getRange("B10").formulas=[["=IF('Inputs'!$B$17=\"\",\"\",'Inputs'!$B$17)"]];valuation.getRange("B12").formulas=[["=IF('Inputs'!$B$18=\"\",\"\",'Inputs'!$B$18)"]];valuation.getRange("B14").formulas=[["=IF('Inputs'!$B$16=\"\",\"\",'Operating Model'!G8*'Inputs'!$B$16)"]];
  sensitivity.getRange("B3:F3").values=[[0.01,0.015,0.02,0.025,0.03]];setNumber(sensitivity.getRange("B3:F3"),"0.0%");
  const fileBase=`${cleanName(id)}-${blank?"blank":"answer"}`;const file=path.join(outputDir,`${fileBase}.xlsx`);const xlsx=await SpreadsheetFile.exportXlsx(wb);await xlsx.save(file);
  const pdir=path.join(previewDir,fileBase);await fs.mkdir(pdir,{recursive:true});for(const s of [cover,inputs,operating,valuation,sensitivity,checks,sources]){try{const blob=await wb.render({sheetName:s.name,autoCrop:"all",scale:1,format:"png"});await fs.writeFile(path.join(pdir,`${cleanName(s.name)}.png`),new Uint8Array(await blob.arrayBuffer()));}catch(e){console.warn(`render skipped ${fileBase}/${s.name}:`,e.message);}}
  const inspect=await wb.inspect({kind:"table",sheetId:"Checks",range:"A3:F9",include:"values,formulas",tableMaxRows:10,tableMaxCols:8,maxChars:3000});await fs.writeFile(path.join(pdir,"checks.ndjson"),inspect.ndjson||"");
  return file;
}

const files=[];for(const meta of [...publicCases,...transactionCases]){files.push(await buildOne(meta,false));files.push(await buildOne(meta,true));}
await fs.writeFile(path.join(workbookDir,"workbook-manifest-codex.json"),JSON.stringify({version:"0.1.0",generatedAt:new Date().toISOString(),files:files.map(f=>path.relative(root,f))},null,2));
console.log(`Generated ${files.length} workbook files in ${outputDir}`);
