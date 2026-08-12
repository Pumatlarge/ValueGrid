import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const root = path.resolve(import.meta.dirname, "..");
const outputFile = path.join(root, "data", "i18n-en-codex.json");
const partialFile = `${outputFile}.partial`;
const sourceFiles = [
  "archetypes-codex.json",
  "playbooks-codex.json",
  "diagnostic-rules-codex.json",
  "industry-nodes-codex.json",
  "model-manifest-codex.json",
  "model-review-codex.json"
];
const hasChinese = value => /[\u3400-\u9fff]/.test(value);
const strings = new Set();

function collect(value, key = "") {
  if (typeof value === "string") {
    const text = value.trim();
    if (hasChinese(text) && text.length <= 800 && !["id", "code", "parentId"].includes(key)) strings.add(text);
    return;
  }
  if (Array.isArray(value)) return value.forEach(item => collect(item, key));
  if (value && typeof value === "object") Object.entries(value).forEach(([childKey, child]) => collect(child, childKey));
}

const archetypeNames = {
  stable: "Stable Operating Company", brand: "Branded Consumer", retail: "Retail & Store Network",
  saas: "SaaS Subscription", platform: "Marketplace Platform", media: "Advertising, Content & Gaming",
  semiconductor: "Semiconductors", hardware: "Electronic Hardware", cyclical: "Cyclical Manufacturing",
  engineering: "Engineering & Projects", auto: "Automotive & EV", airline: "Airlines", shipping: "Shipping",
  utility: "Utilities", renewable: "Renewable Energy Projects", telecom: "Telecom & Towers", bank: "Banking",
  insurance: "Insurance", broker: "Securities & Exchanges", assetmgmt: "Asset Management",
  developer: "Property Development", reit: "REITs & Income-Producing Real Estate", holding: "Holding Company / Conglomerate",
  mining: "Mining", oilgas: "Oil & Gas E&P", maturepharma: "Mature Pharma", innovativepharma: "Innovative Pharma",
  biotech: "Pre-Revenue Biotech", crocmo: "CRO / CDMO", meddevice: "Medical Devices",
  healthservice: "Hospitals & Healthcare Services", distressed: "Distressed & Turnaround",
  hospitality: "Hotels, Restaurants & Tourism", distribution: "Wholesale & Pharma Distribution",
  educationservices: "Education & Professional Services", logisticsinfra: "Logistics, Rail & Toll Roads",
  fintech: "Payments, Fintech & Specialty Finance", defense: "Aerospace & Defense",
  processmaterials: "Chemicals & Process Materials", midstreamrefining: "Refining, Trading & Midstream"
};

const overrides = {
  "通用经营": "General Operations", "科技制造": "Technology & Manufacturing", "交通公用": "Transport & Utilities",
  "金融": "Financials", "地产资产": "Real Estate & Assets", "资源": "Resources", "医疗": "Healthcare",
  "特殊状态": "Special Situations", "申万研究映射": "SWS Research Mapping", "申万研究映射为中文主入口": "SWS Research Mapping is the primary Chinese-language classification entry.",
  "官方名称骨架/内部估值映射": "Official classification names / internal valuation mapping",
  "方法论/教学假设": "Methodology / teaching assumptions", "反向DCF": "Reverse DCF", "品牌分部SOTP": "Brand-segment SOTP",
  "逐管线rNPV": "Pipeline-by-pipeline rNPV", "管线rNPV": "Pipeline rNPV", "分部SOTP": "Segment SOTP",
  "中周期EV/EBITDA": "Mid-cycle EV/EBITDA", "订单驱动DCF": "Order-driven DCF", "订阅驱动DCF": "Subscription-driven DCF",
  "产品驱动DCF": "Product-driven DCF", "装机耗材DCF": "Installed-base & consumables DCF", "床位/门店DCF": "Bed / site-driven DCF",
  "不确定 / 不适用": "Uncertain / Not Applicable", "不强制归类，记录为待补充信息": "No forced classification; record as an information gap.",
  "商业模式初筛": "Business-model screen", "生命周期判断": "Lifecycle assessment", "预测结构初筛": "Forecast-structure screen",
  "结构与风险判断": "Structure and risk assessment", "概念": "Concept", "判断": "Judgment", "建模": "Modeling", "实战": "Casework",
  "事实": "Fact", "管理层指引": "Management Guidance", "市场预期": "Market Expectations", "内部假设": "Internal Assumption",
  "公式推导": "Formula Derivation", "教学演示版": "Teaching Demo", "研究候选版": "Research Candidate", "研究可用版": "Research Ready",
  "成熟盈利，经营现金流稳定": "Mature and profitable with stable operating cash flow",
  "快速扩张，已盈利但再投资较高": "Rapid expansion; profitable but reinvestment remains high",
  "尚未盈利，价值依赖研发或规模兑现": "Pre-profit; value depends on R&D success or scale realization",
  "处于周期低谷，利润显著偏离中枢": "At a cyclical trough with earnings materially below mid-cycle",
  "回报受监管资本或准许收益约束": "Returns constrained by regulatory capital or allowed returns",
  "流动性紧张、债务重组或持续经营承压": "Liquidity stress, debt restructuring, or going-concern pressure",
  "公司的核心价值主要来自哪种经营机制？": "Which operating mechanism is the primary source of company value?",
  "公司目前处于怎样的盈利与现金流阶段？": "What is the company’s current profitability and cash-flow stage?",
  "最适合采用哪一种自下而上的预测单位？": "Which bottom-up forecasting unit best fits the business?",
  "业务结构和风险中，哪项最需要单独处理？": "Which business-structure or risk factor requires separate treatment?"
};

function polish(text) {
  return text
    .replace(/valuation prototype/gi, "valuation archetype")
    .replace(/reverse valuation/gi, "reverse DCF")
    .replace(/Shenwan/gi, "SWS")
    .replace(/price-to-earnings ratio/gi, "P/E")
    .replace(/enterprise value\/EBITDA/gi, "EV/EBITDA")
    .replace(/sum-of-the-parts/gi, "SOTP")
    .replace(/research and development/gi, "R&D")
    .replace(/net present value/gi, "NPV")
    .replace(/risk-adjusted NPV/gi, "rNPV")
    .replace(/\s+/g, " ")
    .trim();
}

async function translateRaw(text, attempt = 0) {
  try {
    const query = new URLSearchParams({ client: "gtx", sl: "zh-CN", tl: "en", dt: "t", q: text });
    const { stdout } = await execFileAsync("curl.exe", [
      "-L", "-sS", "--fail", "--max-time", "25",
      `https://translate.googleapis.com/translate_a/single?${query}`
    ], { encoding: "utf8", maxBuffer: 2 * 1024 * 1024 });
    const payload = JSON.parse(stdout);
    const result = payload?.[0]?.map(item => item?.[0] || "").join("");
    if (!result) throw new Error("empty translation");
    return polish(result);
  } catch (error) {
    if (attempt < 3) {
      await new Promise(resolve => setTimeout(resolve, 700 * (attempt + 1)));
      return translateRaw(text, attempt + 1);
    }
    throw new Error(`Failed to translate ${JSON.stringify(text)}: ${error.message}`);
  }
}

async function translateBatch(items) {
  const separator = "__VGSEP_7F3A__";
  const translated = await translateRaw(items.join(`\n${separator}\n`));
  const parts = translated.split(separator).map(item => item.trim());
  if (parts.length !== items.length) throw new Error(`Batch translation mismatch: expected ${items.length}, received ${parts.length}`);
  return parts;
}

for (const file of sourceFiles) {
  const payload = JSON.parse(await fs.readFile(path.join(root, "data", file), "utf8"));
  collect(payload);
  if (file === "archetypes-codex.json") {
    for (const item of payload) if (archetypeNames[item.id]) overrides[item.name] = archetypeNames[item.id];
  }
}

let output = {};
try { output = JSON.parse(await fs.readFile(outputFile, "utf8")); }
catch { try { output = JSON.parse(await fs.readFile(partialFile, "utf8")); } catch {} }
Object.assign(output, overrides);
const pending = [...strings].filter(text => !output[text]);
const batches = [];
let batch = [];
let batchCharacters = 0;
for (const text of pending) {
  if (batch.length >= 20 || batchCharacters + text.length > 2200) {
    batches.push(batch);
    batch = [];
    batchCharacters = 0;
  }
  batch.push(text);
  batchCharacters += text.length;
}
if (batch.length) batches.push(batch);
let cursor = 0;
let completed = 0;
const workers = Array.from({ length: Math.min(2, batches.length || 1) }, async () => {
  while (cursor < batches.length) {
    const index = cursor++;
    const current = batches[index];
    const translations = await translateBatch(current);
    current.forEach((source, itemIndex) => { output[source] = polish(translations[itemIndex]); });
    completed += current.length;
    await fs.writeFile(partialFile, `${JSON.stringify(output, null, 2)}\n`, "utf8");
    process.stdout.write(`translated ${completed}/${pending.length}\n`);
    await new Promise(resolve => setTimeout(resolve, 350));
  }
});
await Promise.all(workers);
output = Object.fromEntries(Object.entries(output).sort(([a], [b]) => a.localeCompare(b, "zh-CN")));
const tempFile = `${outputFile}.tmp`;
await fs.writeFile(tempFile, `${JSON.stringify(output, null, 2)}\n`, "utf8");
await fs.rename(tempFile, outputFile);
await fs.rm(partialFile, { force: true });
console.log(JSON.stringify({ outputFile, sourceStrings: strings.size, translatedNow: pending.length, total: Object.keys(output).length }));
