import { chromium } from "playwright";
import assert from "node:assert/strict";

const base = process.env.APP_URL || "http://127.0.0.1:4173/index.html";
const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
});
const page = await browser.newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));

await page.goto(base, { waitUntil: "networkidle" });
assert.equal(await page.locator("#representativeCompanies").count(), 1);
assert.equal(await page.locator("[data-company-market]").count(), 4);
const marketCounts = await page.locator("[data-company-market]").evaluateAll(nodes => nodes.map(node => node.textContent.trim()));
assert.deepEqual(marketCounts, ["全部 14,220", "A股 5,533", "港股 2,778", "美股 5,909"]);
for (const [index, market] of [[1, "A股"], [2, "港股"], [3, "美股"]]) {
  await page.locator("[data-company-market]").nth(index).click();
  assert.equal(await page.locator(".representative-group").count(), 1);
  const cards = await page.locator(".representative-company-meta").allTextContents();
  assert.equal(cards.length, 4);
  assert(cards.every(text => text.includes(market)));
}
await page.locator('[data-company-market="A股"]').click();
assert.equal(await page.locator("#companyUniverse").count(), 1);
assert.equal(await page.locator("[data-company-board]").count(), 6);
assert.equal(await page.locator(".company-universe-card").count(), 24);
assert.match(await page.locator(".company-pagination").textContent(), /第 1 \/ 231 页/);
await page.locator('[data-company-board="北交所"]').click();
assert.equal(await page.locator(".company-universe-card").count(), 24);
assert((await page.locator(".company-universe-card").evaluateAll(nodes => nodes.every(node => node.dataset.companyBoardValue === "北交所"))));
await page.locator('[data-company-board="all"]').click();
await page.locator("#companySearch").fill("000002");
await page.locator("#companyMatches [data-company]").first().click();
assert.equal(await page.locator(".diagnostic").count(), 1);
assert.match(await page.locator(".diagnostic h1").textContent(), /万\s*科/);
await page.locator("[data-reset]").click();
await page.locator("[data-company-market]").first().click();
await page.locator("#companySearch").fill("0700");
await page.locator("#companyMatches [data-company]").first().click();
assert.equal(await page.locator(".peer-market-group").count(), 3);
assert.deepEqual(await page.locator(".peer-market-head b").allTextContents(), ["A股", "港股", "美股"]);
await page.locator('[data-nav="about"]').click();
assert.equal(await page.locator(".about-steps li").count(), 6);
await page.locator('[data-nav="workspace"]').first().click();
await page.locator('[data-nav="workspace"]').click();
await page.locator('[data-workspace-action="new"]').first().click();
await page.locator('[name="companyName"]').fill("回归测试医药公司");
await page.locator('[name="ticker"]').fill("QA1001");
await page.locator('[name="market"]').selectOption({ label: "A股" });
await page.locator('[data-segment-archetype]').selectOption("maturepharma");
await page.locator('[data-template-field]').first().fill("产品A");
await page.locator('#companyForm button[type="submit"]').click();
await page.locator("h1").filter({ hasText: "回归测试医药公司" }).waitFor();

await page.locator('[data-workspace-action="add-evidence"]').click();
await page.locator('[name="title"]').fill("回归测试附件");
await page.locator('[name="sourceUrl"]').fill("https://example.com/manual-source");
await page.locator('[name="file"]').setInputFiles("qa/fixtures/evidence-smoke.txt");
await page.locator('#evidenceForm button[type="submit"]').click();
await page.getByText("回归测试附件", { exact: true }).waitFor();

await page.locator('[data-case-archetype="maturepharma"]').click();
await page.getByText("原始模板保持不变").waitFor();

const workspace = await page.evaluate(async () => (await fetch("api/workspace")).json());
assert.equal(workspace.ok, true);
assert.equal(workspace.workspace.companies.length, 1);
assert.equal(workspace.workspace.evidence.length, 1);
assert.match(workspace.workspace.evidence[0].localPath, /data\/user-files/);
assert.equal(workspace.workspace.valuationCases.length, 1);
assert.match(workspace.workspace.valuationCases[0].modelPath, /workspace\/models/);

await page.locator('[data-nav="workspace"]').click();
await page.locator('#companyImportFile').setInputFiles("qa/fixtures/company-import-smoke.csv");
await page.locator("h1").filter({ hasText: "确认公司清单" }).waitFor();
assert.equal(await page.getByText("测试医药公司").count(), 1);
await page.locator('[data-workspace-action="commit-import"]').click();
await page.locator("h1").filter({ hasText: "我的研究" }).waitFor();

const afterImport = await page.evaluate(async () => (await fetch("api/workspace")).json());
assert.equal(afterImport.workspace.companies.length, 2);
assert.deepEqual(errors, []);
console.log(JSON.stringify({ ok: true, companies: afterImport.workspace.companies.length, evidence: afterImport.workspace.evidence.length, cases: afterImport.workspace.valuationCases.length }));
await browser.close();
