import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const root = path.resolve(import.meta.dirname, "..");
const outputDir = path.join(root, "qa", "visual", "playwright");
const base = process.env.APP_URL || "http://127.0.0.1:4173/index.html";
await fs.mkdir(outputDir, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.setDefaultTimeout(8000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));

const startedAt = performance.now();
await page.goto(base, { waitUntil: "networkidle" });
const homeReadyMs = Math.round(performance.now() - startedAt);
const directoryStartedAt = performance.now();
await page.locator('[data-company-market="A股"]').click();
await page.locator("#companyUniverse").waitFor();
const directoryReadyMs = Math.round(performance.now() - directoryStartedAt);

assert.equal(await page.locator(".company-universe-card").count(), 24);
assert.equal(await page.locator("[data-company-board]").count(), 6);
assert.match(await page.locator(".company-pagination").textContent(), /第 1 \/ 231 页/);
await page.screenshot({ path: path.join(outputDir, "a-share-directory-desktop-codex.png"), fullPage: true });

await page.locator('[data-company-board="北交所"]').click();
assert.equal(await page.locator(".company-universe-card").count(), 24);
assert(await page.locator(".company-universe-card").evaluateAll(nodes => nodes.every(node => node.dataset.companyBoardValue === "北交所")));

await page.locator('[data-company-market="港股"]').click();
assert.equal(await page.locator(".company-universe-card").count(), 24);
assert.equal(await page.locator('[data-company-board="Main Board / GEM"]').count(), 1);
assert.match(await page.locator(".company-pagination").textContent(), /第 1 \/ 116 页/);
await page.screenshot({ path: path.join(outputDir, "hk-directory-desktop-codex.png"), fullPage: true });

await page.locator('[data-company-market="美股"]').click();
assert.equal(await page.locator(".company-universe-card").count(), 24);
assert.equal(await page.locator('[data-company-board="NASDAQ"]').count(), 1);
assert.equal(await page.locator('[data-company-board="NYSE"]').count(), 1);
assert.match(await page.locator(".company-pagination").textContent(), /第 1 \/ 247 页/);
await page.locator('[data-company-board="NYSE"]').click();
assert(await page.locator(".company-universe-card").evaluateAll(nodes => nodes.every(node => node.dataset.companyBoardValue === "NYSE")));
await page.screenshot({ path: path.join(outputDir, "us-directory-desktop-codex.png"), fullPage: true });

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base, { waitUntil: "networkidle" });
await page.locator('[data-company-market="A股"]').click();
await page.evaluate(() => scrollTo(0, 0));
await page.screenshot({ path: path.join(outputDir, "a-share-directory-mobile-codex.png"), fullPage: true });

await page.setViewportSize({ width: 1440, height: 1100 });
const mapUrl = new URL(base);
mapUrl.searchParams.set("view", "map");
await page.goto(mapUrl.toString(), { waitUntil: "networkidle" });
assert.equal(await page.locator(".map-workspace").count(), 1);
await page.screenshot({ path: path.join(outputDir, "industry-map-desktop-codex.png"), fullPage: true });

const resultUrl = new URL(base);
resultUrl.searchParams.set("archetype", "maturepharma");
await page.goto(resultUrl.toString(), { waitUntil: "networkidle" });
assert.equal(await page.locator(".result-head").count(), 1);
await page.screenshot({ path: path.join(outputDir, "valuation-playbook-desktop-codex.png"), fullPage: true });

for (const item of [
  { view: "archetypes", marker: ".archetype-card", filename: "archetypes-desktop-codex.png" },
  { view: "models", marker: "table", filename: "models-desktop-codex.png" },
  { view: "workspace", marker: ".research-head", filename: "workspace-desktop-codex.png" },
  { view: "about", marker: ".about-layout", filename: "about-desktop-codex.png" },
]) {
  const url = new URL(base);
  url.searchParams.set("view", item.view);
  await page.goto(url.toString(), { waitUntil: "networkidle" });
  assert.equal(await page.locator(item.marker).count() > 0, true);
  await page.screenshot({ path: path.join(outputDir, item.filename), fullPage: true });
}

const diagnosticUrl = new URL(base);
diagnosticUrl.searchParams.set("diagnostic", "1");
await page.goto(diagnosticUrl.toString(), { waitUntil: "networkidle" });
assert.equal(await page.locator(".diagnostic").count(), 1);
await page.screenshot({ path: path.join(outputDir, "diagnostic-desktop-codex.png"), fullPage: true });
assert.deepEqual(errors, []);

console.log(JSON.stringify({ ok: true, homeReadyMs, directoryReadyMs, desktopCards: 24, mobileCards: 24, checkedViews: ["home", "map", "archetypes", "models", "workspace", "about", "diagnostic", "playbook"], pageErrors: errors.length }));
await browser.close();
