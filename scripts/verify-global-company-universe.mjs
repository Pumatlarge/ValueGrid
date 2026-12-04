import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = name => fs.readFile(path.join(root, "data", name), "utf8").then(JSON.parse);
const hash = value => crypto.createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex");
const normalize = value => String(value || "").trim().toUpperCase().replace(/[._\-/]/g, "");
const [companies, hk, us, metadata, manifest, workspaceRaw] = await Promise.all([
  read("companies-codex.json"), read("companies-hk-universe-codex.json"), read("companies-us-universe-codex.json"),
  read("metadata-codex.json"), read("global-company-universe-manifest-codex.json"),
  fs.readFile(path.join(root, "data", "user-workspace-codex.json"), "utf8").catch(error => { if (error.code === "ENOENT") return null; throw error; }),
]);

const checks = [];
const add = (name, pass, detail) => checks.push({ name, pass: Boolean(pass), detail });
const a = companies.filter(row => row.market === "A股");
const keys = companies.map(row => `${row.market}:${normalize(row.ticker)}`);
const manualTickers = ["00700", "09988", "03690", "00941", "00005", "01299", "02318", "AAPL", "MSFT", "GOOGL", "AMZN", "META", "NVDA", "TSM", "JPM", "V", "WMT", "COST", "KO", "XOM"];
const allTickerSet = new Set(companies.map(row => normalize(row.ticker)));

add("total count matches manifest", companies.length === manifest.counts.companies, `${companies.length}/${manifest.counts.companies}`);
add("A-share universe preserved", a.length === 5533 && hash(a) === manifest.preservation.aShareHash, `${a.length}; ${hash(a)}`);
add("HK company-type universe loaded", hk.length === manifest.counts.markets.HK && hk.length > 2500, hk.length);
add("US company-type universe loaded", us.length === manifest.counts.markets.US && us.length > 5800, us.length);
add("market files merge exactly", companies.length === a.length + hk.length + us.length, `${a.length}+${hk.length}+${us.length}`);
add("unique market ticker keys", new Set(keys).size === keys.length, `${new Set(keys).size}/${keys.length}`);
add("metadata counts synchronized", metadata.counts.companies === companies.length && metadata.counts.markets.A === a.length && metadata.counts.markets.HK === hk.length && metadata.counts.markets.US === us.length, metadata.counts);
add("HK official source metadata", hk.every(row => row.exchange === "HKEX" && row.securitySourceUrl?.includes("hkex.com.hk")), `${hk.filter(row => row.exchange === "HKEX").length}/${hk.length}`);
add("HK duplicate RMB counters excluded", !hk.some(row => row.currency === "CNY" || Number(row.ticker) >= 80000), manifest.filters.hk.excluded);
add("US official source metadata", us.every(row => row.securitySourceUrl?.includes("nasdaqtrader.com")), `${us.filter(row => row.securitySourceUrl?.includes("nasdaqtrader.com")).length}/${us.length}`);
add("US exchange scope", us.every(row => ["NASDAQ", "NYSE", "NYSE American", "NYSE Arca", "Cboe", "IEX"].includes(row.exchange)), [...new Set(us.map(row => row.exchange))]);
add("US instrument exclusions enforced", !us.some(row => /\b(warrants?|rights?|preferred|preference|ETF|ETN)\b/i.test(row.name)) && !us.some(row => /\bUnits?\b/i.test(row.name) && !/(american depositary|common units|beneficial interest|limited partnership)/i.test(row.name)), manifest.filters.us.excluded);
add("SEC CIK coverage above 98%", us.filter(row => row.cik).length / us.length > 0.98, `${us.filter(row => row.cik).length}/${us.length}`);
add("representative company tickers retained", manualTickers.every(ticker => allTickerSet.has(normalize(ticker))), manualTickers.filter(ticker => !allTickerSet.has(normalize(ticker))));
add("new records expose diagnostic boundary", [...hk, ...us].filter(row => row.mappingStatus === "自动初筛").every(row => Number(row.mappingConfidence) < 70 && row.classificationStatus === "行业待补充"), "automatic records remain candidates");
const workspaceAfter = await fs.readFile(path.join(root, "data", "user-workspace-codex.json"), "utf8").catch(error => { if (error.code === "ENOENT") return null; throw error; });
add("verification leaves the workspace unchanged", workspaceAfter === workspaceRaw, workspaceRaw === null ? "no private workspace required" : "local workspace preserved");

const report = { generatedAt: new Date().toISOString(), summary: { passed: checks.filter(check => check.pass).length, total: checks.length }, checks };
const reportDir = path.join(root, "qa", "reports");
await fs.mkdir(reportDir, { recursive: true });
await fs.writeFile(path.join(reportDir, "global-company-universe-report-codex.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
for (const check of checks) console.log(`${check.pass ? "PASS" : "FAIL"} ${check.name}: ${typeof check.detail === "string" ? check.detail : JSON.stringify(check.detail)}`);
if (checks.some(check => !check.pass)) process.exitCode = 1;
