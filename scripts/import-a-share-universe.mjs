import fs from "node:fs/promises";
import path from "node:path";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const root = path.resolve(import.meta.dirname, "..");
const defaultSource = path.resolve(
  root,
  "..",
  "..",
  "Category Projects",
  "01-个股研究",
  "A股全市场研究系统",
  "outputs",
  "01_A股研究系统",
  "A股研究主工作簿.xlsx",
);
const sourcePath = path.resolve(process.argv[2] || defaultSource);

const companiesPath = path.join(root, "data", "companies-codex.json");
const aSharePath = path.join(root, "data", "companies-a-share-universe-codex.json");
const metadataPath = path.join(root, "data", "metadata-codex.json");
const manifestPath = path.join(root, "data", "a-share-universe-manifest-codex.json");

const mappingRules = [
  { re: /\*ST|退市|ST[^A-Za-z]/i, id: "distressed", confidence: 72, basis: "证券简称特殊状态标记" },
  { re: /银行|农商行|城商行/, id: "bank", confidence: 62, basis: "证券简称行业关键词" },
  { re: /证券|期货|资本|金控/, id: "broker", confidence: 55, basis: "证券简称行业关键词" },
  { re: /保险|人寿|财险/, id: "insurance", confidence: 62, basis: "证券简称行业关键词" },
  { re: /药明|泰格医药|凯莱英|康龙化成|昭衍新药|博腾|九洲药业/, id: "crocmo", confidence: 60, basis: "医药服务公司简称规则" },
  { re: /医院|眼科|口腔|医疗服务/, id: "healthservice", confidence: 55, basis: "医疗服务公司简称规则" },
  { re: /医疗|医械|生物医学|医用|诊断/, id: "meddevice", confidence: 45, basis: "医疗器械简称关键词" },
  { re: /生物|创新药|疫苗/, id: "biotech", confidence: 42, basis: "生命科学简称关键词" },
  { re: /制药|医药|药业|药房/, id: "maturepharma", confidence: 42, basis: "医药简称关键词" },
  { re: /半导体|芯片|微电子|集成电路|光刻|晶圆/, id: "semiconductor", confidence: 58, basis: "科技制造简称关键词" },
  { re: /软件|信息|数据|网络|科技|数码|智能/, id: "saas", confidence: 34, basis: "软件科技简称关键词，业务模式待核验" },
  { re: /传媒|影视|文化|游戏|广告|出版|视听/, id: "media", confidence: 48, basis: "传媒内容简称关键词" },
  { re: /电商|商城|在线|互联网/, id: "platform", confidence: 42, basis: "平台业务简称关键词" },
  { re: /汽车|汽配|车轮|轮胎/, id: "auto", confidence: 50, basis: "汽车产业简称关键词" },
  { re: /航空|机场/, id: "airline", confidence: 55, basis: "航空机场简称关键词" },
  { re: /航运|海运|港口|物流|快递/, id: "shipping", confidence: 52, basis: "交通物流简称关键词" },
  { re: /电力|水电|核电|燃气|水务|能源/, id: "utility", confidence: 40, basis: "公用事业简称关键词，能源类型待核验" },
  { re: /光伏|风电|太阳能|新能源/, id: "renewable", confidence: 50, basis: "可再生能源简称关键词" },
  { re: /石油|石化|油气/, id: "oilgas", confidence: 55, basis: "油气简称关键词" },
  { re: /矿业|煤业|黄金|铜业|铝业|稀土|资源/, id: "mining", confidence: 50, basis: "资源品简称关键词" },
  { re: /地产|置业|城建|房地产/, id: "developer", confidence: 52, basis: "房地产开发简称关键词" },
  { re: /商业|百货|超市|连锁|零售/, id: "retail", confidence: 44, basis: "零售简称关键词" },
  { re: /食品|饮料|乳业|酒业|家居|家电|服饰|服装|珠宝/, id: "brand", confidence: 45, basis: "消费品牌简称关键词" },
  { re: /通信|电信|铁塔/, id: "telecom", confidence: 48, basis: "通信简称关键词" },
  { re: /建筑|工程|建设|路桥|园林/, id: "engineering", confidence: 44, basis: "工程项目简称关键词" },
  { re: /电子|光电|精密|显示|连接器|元件/, id: "hardware", confidence: 38, basis: "电子硬件简称关键词" },
  { re: /机械|重工|装备|机床|工业|材料|化工|钢铁/, id: "cyclical", confidence: 38, basis: "周期制造简称关键词" },
];

function excelDate(serial) {
  if (!Number.isFinite(Number(serial))) return null;
  return new Date(Date.UTC(1899, 11, 30) + Number(serial) * 86400000).toISOString().slice(0, 10);
}

function normalizeTicker(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits.padStart(6, "0").slice(-6);
}

function inferBoard(ticker) {
  if (/^(920|8|4)/.test(ticker)) return { exchange: "BSE", board: "北交所" };
  if (/^(688|689)/.test(ticker)) return { exchange: "SSE", board: "科创板" };
  if (/^(300|301)/.test(ticker)) return { exchange: "SZSE", board: "创业板" };
  if (/^6/.test(ticker)) return { exchange: "SSE", board: "沪市主板" };
  return { exchange: "SZSE", board: "深市主板" };
}

function inferArchetype(name, stFlag) {
  const text = `${stFlag === "是" ? "*ST " : ""}${name || ""}`;
  const hit = mappingRules.find(rule => rule.re.test(text));
  return hit || { id: "stable", confidence: 15, basis: "缺少行业与主营字段，暂用通用经营占位并进入动态诊断" };
}

function existingConfidence(company) {
  if (Number.isFinite(Number(company.mappingConfidence))) return Number(company.mappingConfidence);
  if (String(company.verificationStatus || "").startsWith("人工核验")) return 85;
  if (String(company.verificationStatus || "").includes("细分已校正")) return 68;
  return 55;
}

async function writeAtomic(filePath, payload) {
  const tempPath = `${filePath}.tmp`;
  await fs.writeFile(tempPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  await fs.rename(tempPath, filePath);
}

const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(sourcePath));
const universeSheet = workbook.worksheets.getItem("Universe");
const used = universeSheet.getUsedRange(true);
if (!used || used.rowCount < 4 || used.columnCount < 20) throw new Error("Universe工作表结构不符合预期");

const matrix = universeSheet.getRange(`A3:T${used.rowCount}`).values;
const headers = matrix[0];
const records = matrix
  .slice(1)
  .map(row => Object.fromEntries(headers.map((header, index) => [header, row[index]])))
  .filter(row => row["证券代码"] != null && row["证券简称"]);

const existing = JSON.parse(await fs.readFile(companiesPath, "utf8"));
const existingA = new Map(existing.filter(row => row.market === "A股").map(row => [row.ticker, row]));
const otherMarkets = existing.filter(row => row.market !== "A股");
const sourceTickers = new Set();
const imported = [];

for (const row of records) {
  const ticker = normalizeTicker(row["证券代码"]);
  if (sourceTickers.has(ticker)) throw new Error(`Universe存在重复证券代码：${ticker}`);
  sourceTickers.add(ticker);
  const prior = existingA.get(ticker);
  const boardInfo = { exchange: row["交易所"] || inferBoard(ticker).exchange, board: row["板块"] || inferBoard(ticker).board };
  const snapshotDate = excelDate(row["抓取日期"]) || "2026-08-01";

  if (prior) {
    imported.push({
      ...prior,
      ...boardInfo,
      listingStatus: row["上市状态"] || "上市",
      stFlag: row["ST标记"] || (/ST/i.test(row["证券简称"]) ? "是" : "否"),
      lastPrice: Number.isFinite(Number(row["最新价(元)"])) ? Number(row["最新价(元)"]) : null,
      marketCapCnyBn: Number.isFinite(Number(row["总市值(亿元)"])) ? Number(row["总市值(亿元)"]) : null,
      securitySnapshotDate: snapshotDate,
      securitySourceUrl: row["来源URL"] || "",
      mappingConfidence: existingConfidence(prior),
      mappingStatus: String(prior.verificationStatus || "").startsWith("人工核验") ? "人工核验代表公司" : "已有行业标签初筛",
      classificationStatus: prior.industryLabel ? "已有行业标签，仍需按最新披露复核" : "行业待补充",
    });
    continue;
  }

  const stFlag = row["ST标记"] || (/ST/i.test(row["证券简称"]) ? "是" : "否");
  const inferred = inferArchetype(row["证券简称"], stFlag);
  imported.push({
    id: `CN-A-${ticker}`,
    ticker,
    name: String(row["证券简称"]).trim(),
    market: "A股",
    ...boardInfo,
    listingStatus: row["上市状态"] || "上市",
    stFlag,
    industryLabel: `${boardInfo.board} · 行业待补充`,
    archetypeIds: [inferred.id],
    segments: [{ name: "主营业务（全市场自动初筛）", archetypeId: inferred.id, weight: 1 }],
    lifecycle: stFlag === "是" ? "特殊状态待复核" : "需结合最新披露诊断",
    verificationStatus: "全市场证券主表已导入-行业与原型待诊断",
    mappingStatus: "自动初筛",
    mappingConfidence: inferred.confidence,
    mappingBasis: inferred.basis,
    classificationStatus: "行业待补充",
    sourceDate: snapshotDate,
    sourceType: "本地A股全市场研究主工作簿；原始名单来自新浪公开行情接口；无实时财务写入",
    securitySnapshotDate: snapshotDate,
    securitySourceUrl: row["来源URL"] || "",
    lastPrice: Number.isFinite(Number(row["最新价(元)"])) ? Number(row["最新价(元)"]) : null,
    marketCapCnyBn: Number.isFinite(Number(row["总市值(亿元)"])) ? Number(row["总市值(亿元)"]) : null,
  });
}

const snapshotMissing = [...existingA.values()]
  .filter(company => !sourceTickers.has(company.ticker))
  .map(company => ({
    ...company,
    ...inferBoard(company.ticker),
    listingStatus: company.listingStatus || "未在2026-08-01全市场快照中匹配",
    securitySnapshotDate: company.securitySnapshotDate || company.sourceDate || "2026-08-10",
    mappingConfidence: existingConfidence(company),
    mappingStatus: String(company.verificationStatus || "").startsWith("人工核验") ? "人工核验代表公司" : "已有行业标签初筛",
    classificationStatus: company.industryLabel ? "已有行业标签，仍需按最新披露复核" : "行业待补充",
  }));

const aShares = [...imported, ...snapshotMissing];
const companies = [...aShares, ...otherMarkets];
const tickerKeys = companies.map(row => `${row.market}:${row.ticker}`);
const duplicateKeys = [...new Set(tickerKeys.filter((key, index) => tickerKeys.indexOf(key) !== index))];
if (duplicateKeys.length) throw new Error(`合并后存在重复证券：${duplicateKeys.slice(0, 10).join(", ")}`);

const boardCounts = Object.fromEntries([...new Set(aShares.map(row => row.board))].sort().map(board => [board, aShares.filter(row => row.board === board).length]));
const confidenceBands = {
  high: aShares.filter(row => Number(row.mappingConfidence) >= 70).length,
  medium: aShares.filter(row => Number(row.mappingConfidence) >= 40 && Number(row.mappingConfidence) < 70).length,
  low: aShares.filter(row => Number(row.mappingConfidence) < 40).length,
};
const marketCounts = {
  A: aShares.length,
  HK: otherMarkets.filter(row => row.market === "港股").length,
  US: otherMarkets.filter(row => row.market === "美股").length,
};

const metadata = JSON.parse(await fs.readFile(metadataPath, "utf8"));
metadata.asOf = aShares.map(row => row.securitySnapshotDate).filter(Boolean).sort().at(-1) || metadata.asOf;
metadata.counts.companies = companies.length;
metadata.counts.markets = marketCounts;
metadata.counts.aShareBoards = boardCounts;
metadata.limitations = [...new Set([
  ...(metadata.limitations || []),
  "A股全量证券主表与估值原型分层管理：自动初筛不是人工核验结论",
  "低置信度公司点击后先进入动态诊断，不直接给出确定估值方法",
])];

const manifest = {
  schemaVersion: "1.0",
  generatedAt: new Date().toISOString(),
  sourceWorkbook: path.relative(root, sourcePath).replaceAll("\\", "/"),
  sourceSheet: "Universe",
  sourceRows: records.length,
  sourceSnapshotDate: records.map(row => excelDate(row["抓取日期"])).filter(Boolean).sort().at(-1) || null,
  sourceDescription: "本地A股全市场研究主工作簿；原始名单来自新浪公开行情接口，字段范围按交易所名单继续复核",
  counts: { companies: companies.length, markets: marketCounts, aShareBoards: boardCounts },
  mappingConfidenceBands: confidenceBands,
  preservedExistingA: imported.filter(row => existingA.has(row.ticker)).length,
  snapshotMissingPreserved: snapshotMissing.map(row => ({ ticker: row.ticker, name: row.name })),
  rules: {
    high: "mappingConfidence >= 70，人工核验代表或特殊状态规则",
    medium: "40–69，已有行业标签或较明确简称关键词",
    low: "< 40，仅作候选，点击后进入动态诊断",
  },
};

await writeAtomic(aSharePath, aShares);
await writeAtomic(companiesPath, companies);
await writeAtomic(metadataPath, metadata);
await writeAtomic(manifestPath, manifest);
console.log(JSON.stringify(manifest, null, 2));
