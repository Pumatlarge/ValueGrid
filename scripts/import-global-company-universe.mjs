import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const dataDir = path.join(root, "data");
const companiesPath = path.join(dataDir, "companies-codex.json");
const metadataPath = path.join(dataDir, "metadata-codex.json");
const aManifestPath = path.join(dataDir, "a-share-universe-manifest-codex.json");
const workspacePath = path.join(dataDir, "user-workspace-codex.json");
const hkPath = path.join(dataDir, "companies-hk-universe-codex.json");
const usPath = path.join(dataDir, "companies-us-universe-codex.json");
const manifestPath = path.join(dataDir, "global-company-universe-manifest-codex.json");

const SOURCES = {
  hkPage: "https://www.hkex.com.hk/Market-Data/Securities-Prices/Equities?sc_lang=en",
  hkApi: "https://www1.hkex.com.hk/hkexwidget/data/getequityfilter",
  nasdaq: "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt",
  other: "https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt",
  sec: "https://www.sec.gov/files/company_tickers_exchange.json",
};

const headers = {
  "user-agent": "ValuationLearningSystem/2.1 local-research-workspace",
  accept: "*/*",
};

const hash = value => crypto.createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex");
const safeId = value => String(value).replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
const normalizeTicker = value => String(value || "").trim().toUpperCase().replace(/[._\-/]/g, "");

async function fetchText(url, attempts = 3) {
  let error;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, { headers });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      return await response.text();
    } catch (caught) {
      error = caught;
      if (attempt < attempts) await new Promise(resolve => setTimeout(resolve, 500 * attempt));
    }
  }
  throw new Error(`无法读取官方数据源 ${url}: ${error?.message || error}`);
}

async function writeAtomic(filePath, payload) {
  const tempPath = `${filePath}.tmp`;
  await fs.writeFile(tempPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  await fs.rename(tempPath, filePath);
}

function parsePipe(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  const columns = lines.shift().split("|");
  return lines
    .filter(line => !/^File Creation Time\|/i.test(line))
    .map(line => Object.fromEntries(columns.map((column, index) => [column, line.split("|")[index] ?? ""])));
}

function inferArchetype(name) {
  const text = String(name || "").toLowerCase();
  const rules = [
    [/bank|bancorp|financial institution/, "bank", 35],
    [/insurance|assurance/, "insurance", 35],
    [/pharma|therapeutics|biotech|bioscience/, "biotech", 30],
    [/hospital|health system|medical center/, "healthservice", 32],
    [/medical device|diagnostic|surgical/, "meddevice", 30],
    [/semiconductor|microelectronics|chip/, "semiconductor", 35],
    [/software|cloud|cyber|digital/, "saas", 28],
    [/hotel|resort|restaurant|casino|cruise/, "hospitality", 35],
    [/airline|airways/, "airline", 38],
    [/shipping|marine|tanker/, "shipping", 35],
    [/realty|properties|real estate/, "reit", 25],
    [/energy|electric|water utility|gas utility/, "utility", 25],
    [/mining|gold|silver|copper/, "mining", 32],
    [/oil|petroleum|lng|pipeline/, "midstreamrefining", 27],
    [/aerospace|defense/, "defense", 35],
    [/chemical|materials/, "processmaterials", 30],
    [/education|learning/, "educationservices", 32],
    [/logistics|railway|railroad|toll road/, "logisticsinfra", 32],
    [/payment|fintech/, "fintech", 32],
    [/retail|stores|market/, "retail", 25],
    [/beverage|foods|consumer/, "brand", 26],
  ];
  const hit = rules.find(([pattern]) => pattern.test(text));
  return hit ? { id: hit[1], confidence: hit[2], basis: "证券名称关键词初筛，必须结合最新披露复核" } : { id: "stable", confidence: 15, basis: "证券主表不含主营信息，暂用通用经营占位并进入动态诊断" };
}

function usSecurityDecision(name, etf, testIssue) {
  const value = String(name || "").trim();
  if (etf === "Y") return { keep: false, reason: "ETF" };
  if (testIssue === "Y") return { keep: false, reason: "Test issue" };
  const exclusions = [
    [/\bwarrants?\b/i, "Warrant"], [/\brights?\b/i, "Right"],
    [/\b(preferred|preference)\b/i, "Preferred"],
    [/depositary shares.*preferred/i, "Preferred depositary share"],
    [/\b(notes?|bonds?|debentures?|subordinated|senior debt)\b/i, "Debt"],
    [/\b(ETF|ETN|exchange.traded|closed.end fund|portfolio|index fund)\b/i, "Fund/ETP"],
    [/\bUnits?\b.*\b(consist|comprised|warrant|right)\b/i, "SPAC/composite unit"],
  ];
  const excluded = exclusions.find(([pattern]) => pattern.test(value));
  if (excluded) return { keep: false, reason: excluded[1] };
  if (/\bUnits?\b/i.test(value) && !/(american depositary|common units|beneficial interest|limited partnership)/i.test(value)) return { keep: false, reason: "SPAC/composite unit" };
  return { keep: true, reason: "Company-type security" };
}

async function loadHkUniverse() {
  const page = await fetchText(SOURCES.hkPage);
  const token = page.match(/return\s+"(evLtsLsBNAUVTPxtGqVeG[^"]+)"/)?.[1];
  if (!token) throw new Error("未能从港交所页面解析股票筛选令牌");
  const normalizedToken = (() => { try { return decodeURIComponent(token); } catch { return token; } })();
  const raw = await fetchText(`${SOURCES.hkApi}?lang=eng&token=${encodeURIComponent(normalizedToken)}&sort=0&order=1&all=1&qid=1&callback=valuationCb`);
  const payload = JSON.parse(raw.slice(raw.indexOf("(") + 1, raw.lastIndexOf(")")));
  const rows = payload?.data?.stocklist;
  if (!Array.isArray(rows) || rows.length < 2000) throw new Error(`港交所股票主表行数异常：${rows?.length || 0}`);
  const excluded = {};
  const kept = rows.filter(row => {
    let reason = null;
    if (!["ODSH", "UNIT", "DPRC"].includes(row.asset_subtype)) reason = `asset_subtype:${row.asset_subtype || "blank"}`;
    else if (row.ccy === "CNY" || Number(row.sym) >= 80000) reason = "RMB duplicate counter";
    if (reason) excluded[reason] = (excluded[reason] || 0) + 1;
    return !reason;
  });
  return { rows: kept, excluded, sourceRows: rows.length, snapshot: payload.data.lastupd };
}

async function loadUsUniverse() {
  const [nasdaqText, otherText, secText] = await Promise.all([
    fetchText(SOURCES.nasdaq), fetchText(SOURCES.other), fetchText(SOURCES.sec),
  ]);
  const nasdaqRows = parsePipe(nasdaqText).map(row => ({
    ticker: row.Symbol, name: row["Security Name"], exchange: "NASDAQ",
    board: ({ Q: "Nasdaq Global Select", G: "Nasdaq Global Market", S: "Nasdaq Capital Market" })[row["Market Category"]] || "NASDAQ",
    etf: row.ETF, testIssue: row["Test Issue"], raw: row,
  }));
  const exchangeNames = { A: "NYSE American", N: "NYSE", P: "NYSE Arca", Z: "Cboe", V: "IEX" };
  const otherRows = parsePipe(otherText).map(row => ({
    ticker: row["ACT Symbol"], name: row["Security Name"], exchange: exchangeNames[row.Exchange] || row.Exchange || "Other US",
    board: exchangeNames[row.Exchange] || row.Exchange || "Other US", etf: row.ETF, testIssue: row["Test Issue"], raw: row,
  }));
  const excluded = {};
  const combined = [...nasdaqRows, ...otherRows].filter(row => {
    const decision = usSecurityDecision(row.name, row.etf, row.testIssue);
    if (!decision.keep) excluded[decision.reason] = (excluded[decision.reason] || 0) + 1;
    row.securityType = decision.reason;
    return decision.keep;
  });
  const seen = new Set();
  const rows = combined.filter(row => {
    const key = normalizeTicker(row.ticker);
    if (seen.has(key)) { excluded["Duplicate normalized ticker"] = (excluded["Duplicate normalized ticker"] || 0) + 1; return false; }
    seen.add(key); return true;
  });
  const secPayload = JSON.parse(secText);
  const fields = secPayload.fields || ["cik", "name", "ticker", "exchange"];
  const secMap = new Map((secPayload.data || []).map(values => {
    const item = Object.fromEntries(fields.map((field, index) => [field, values[index]]));
    return [normalizeTicker(item.ticker), item];
  }));
  return { rows, excluded, sourceRows: nasdaqRows.length + otherRows.length, secMap, snapshot: new Date().toISOString() };
}

function enrichPreserved(prior, security) {
  return {
    ...prior,
    exchange: prior.exchange || security.exchange,
    board: prior.board || security.board,
    listingStatus: prior.listingStatus || "上市",
    securityType: prior.securityType || security.securityType || "Company-type security",
    securitySnapshotDate: security.securitySnapshotDate,
    securitySourceUrl: security.securitySourceUrl,
    cik: prior.cik || security.cik || null,
  };
}

const beforeCompaniesRaw = await fs.readFile(companiesPath, "utf8");
const existing = JSON.parse(beforeCompaniesRaw);
const workspaceRaw = await fs.readFile(workspacePath, "utf8");
const aShares = existing.filter(row => row.market === "A股");
const existingHk = new Map(existing.filter(row => row.market === "港股").map(row => [String(row.ticker).padStart(5, "0"), row]));
const existingUs = new Map(existing.filter(row => row.market === "美股").map(row => [normalizeTicker(row.ticker), row]));
const invariant = {
  aShareHashBefore: hash(aShares), workspaceHashBefore: hash(workspaceRaw),
  existingHkHashBefore: hash([...existingHk.values()]), existingUsHashBefore: hash([...existingUs.values()]),
};

const [hkSource, usSource] = await Promise.all([loadHkUniverse(), loadUsUniverse()]);

const hk = hkSource.rows.map(row => {
  const ticker = String(row.sym).padStart(5, "0");
  const base = {
    ticker, exchange: "HKEX", board: row.asset_subtype === "UNIT" ? "Stapled/Unit" : row.asset_subtype === "DPRC" ? "Depositary Receipt" : "Main Board / GEM",
    securityType: ({ ODSH: "Ordinary shares", UNIT: "Stapled/Unit", DPRC: "Depositary Receipt" })[row.asset_subtype],
    listingStatus: "上市", currency: row.ccy, securitySnapshotDate: hkSource.snapshot,
    securitySourceUrl: SOURCES.hkPage,
  };
  const prior = existingHk.get(ticker);
  if (prior) return enrichPreserved(prior, base);
  const inferred = inferArchetype(row.nm);
  return {
    id: `HK-ALL-${ticker}`, ticker, name: String(row.nm || ticker).trim(), market: "港股", ...base,
    industryLabel: `${base.board} · 行业待补充`, archetypeIds: [inferred.id],
    segments: [{ name: "主营业务（全市场自动初筛）", archetypeId: inferred.id, weight: 1 }],
    lifecycle: "需结合最新披露诊断", verificationStatus: "港交所证券主表已导入-行业与原型待诊断",
    mappingStatus: "自动初筛", mappingConfidence: inferred.confidence, mappingBasis: inferred.basis,
    classificationStatus: "行业待补充", sourceDate: new Date().toISOString().slice(0, 10),
    sourceType: "港交所官方股票筛选主表；不写入实时财务或投资结论",
  };
});

const us = usSource.rows.map(row => {
  const ticker = String(row.ticker).trim().toUpperCase();
  const sec = usSource.secMap.get(normalizeTicker(ticker));
  const base = {
    ticker, exchange: row.exchange, board: row.board, listingStatus: "上市", securityType: row.securityType,
    securitySnapshotDate: usSource.snapshot, securitySourceUrl: row.exchange === "NASDAQ" ? SOURCES.nasdaq : SOURCES.other,
    cik: sec?.cik ? String(sec.cik).padStart(10, "0") : null,
  };
  const prior = existingUs.get(normalizeTicker(ticker));
  if (prior) return enrichPreserved(prior, base);
  const inferred = /berkshire hathaway/i.test(row.name) ? { id: "holding", confidence: 55, basis: "多元控股集团名称规则，仍需按分部SOTP复核" } : inferArchetype(row.name);
  const spac = /acquisition|blank check/i.test(row.name);
  return {
    id: `US-ALL-${safeId(ticker)}`, ticker, name: String(row.name || ticker).trim(), market: "美股", ...base,
    industryLabel: `${row.exchange} · 行业待补充`, archetypeIds: [spac ? "holding" : inferred.id],
    segments: [{ name: "主营业务（全市场自动初筛）", archetypeId: spac ? "holding" : inferred.id, weight: 1 }],
    lifecycle: spac ? "SPAC/待并购" : "需结合最新披露诊断",
    verificationStatus: "Nasdaq Trader证券主表已导入-行业与原型待诊断",
    mappingStatus: "自动初筛", mappingConfidence: spac ? 20 : inferred.confidence,
    mappingBasis: spac ? "证券名称显示为并购目的公司，交易完成前按控股/现金壳结构诊断" : inferred.basis,
    classificationStatus: "行业待补充", sourceDate: new Date().toISOString().slice(0, 10),
    sourceType: "Nasdaq Trader官方证券目录；SEC清单仅补充CIK；不写入实时财务或投资结论",
  };
});

const combined = [...aShares, ...hk, ...us];
const keys = combined.map(row => `${row.market}:${normalizeTicker(row.ticker)}`);
const duplicateKeys = [...new Set(keys.filter((key, index) => keys.indexOf(key) !== index))];
if (duplicateKeys.length) throw new Error(`合并后存在重复证券：${duplicateKeys.slice(0, 20).join(", ")}`);
if (hash(aShares) !== invariant.aShareHashBefore) throw new Error("A股记录在港美股扩展过程中发生变化");

const marketCounts = { A: aShares.length, HK: hk.length, US: us.length };
const metadata = JSON.parse(await fs.readFile(metadataPath, "utf8"));
metadata.asOf = new Date().toISOString().slice(0, 10);
metadata.counts.companies = combined.length;
metadata.counts.markets = marketCounts;
metadata.counts.hkBoards = Object.fromEntries([...new Set(hk.map(row => row.board))].sort().map(board => [board, hk.filter(row => row.board === board).length]));
metadata.counts.usExchanges = Object.fromEntries([...new Set(us.map(row => row.exchange))].sort().map(exchange => [exchange, us.filter(row => row.exchange === exchange).length]));
metadata.limitations = [...new Set([...(metadata.limitations || []), "港美股全量目录仅覆盖公司型上市证券；ETF、权证、权利、优先股、债券及港股重复人民币柜台已排除", "港美股新增记录只完成证券身份导入与低置信度原型初筛，行业、主营、分部和生命周期仍须按最新披露诊断"] )];

let aManifest = null;
try { aManifest = JSON.parse(await fs.readFile(aManifestPath, "utf8")); } catch {}
if (aManifest?.counts) { aManifest.counts.companies = combined.length; aManifest.counts.markets = marketCounts; }

const manifest = {
  schemaVersion: "1.0", generatedAt: new Date().toISOString(), definition: "官方交易所名录中的公司型证券",
  counts: { companies: combined.length, markets: marketCounts, hkSourceRows: hkSource.sourceRows, usSourceRows: usSource.sourceRows },
  sources: {
    hk: { page: SOURCES.hkPage, api: SOURCES.hkApi, snapshot: hkSource.snapshot },
    us: { nasdaq: SOURCES.nasdaq, otherListed: SOURCES.other, secTickerExchange: SOURCES.sec, snapshot: usSource.snapshot },
  },
  filters: {
    hk: { includedAssetSubtypes: ["ODSH", "UNIT", "DPRC"], excluded: hkSource.excluded },
    us: { rule: "ETF=N、Test Issue=N，并排除权证/权利/优先股/债务/基金ETP/组合单位", excluded: usSource.excluded },
  },
  preservation: {
    aShares: aShares.length, existingHkMatched: hk.filter(row => existingHk.has(String(row.ticker).padStart(5, "0"))).length,
    existingUsMatched: us.filter(row => existingUs.has(normalizeTicker(row.ticker))).length,
    aShareHash: invariant.aShareHashBefore, workspaceHash: invariant.workspaceHashBefore,
  },
  quality: { secCikCoverage: us.filter(row => row.cik).length, secCikCoverageRate: Number((us.filter(row => row.cik).length / us.length).toFixed(4)) },
};

await writeAtomic(hkPath, hk);
await writeAtomic(usPath, us);
await writeAtomic(companiesPath, combined);
await writeAtomic(metadataPath, metadata);
if (aManifest) await writeAtomic(aManifestPath, aManifest);
await writeAtomic(manifestPath, manifest);

const afterWorkspaceRaw = await fs.readFile(workspacePath, "utf8");
if (hash(afterWorkspaceRaw) !== invariant.workspaceHashBefore) throw new Error("用户研究工作区发生变化");
console.log(JSON.stringify(manifest, null, 2));
