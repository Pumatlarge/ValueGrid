import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const root=path.resolve(import.meta.dirname,"..");
const base=process.env.APP_URL||"http://127.0.0.1:4173/index.html";
const browser=await chromium.launch({headless:true,executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe"});
const page=await browser.newPage({viewport:{width:1400,height:820}});
await page.goto(`${base}?view=map`,{waitUntil:"networkidle"});

async function verifyVisibleSectors(){
 const sectors=await page.locator("[data-sector]").evaluateAll(nodes=>nodes.map(node=>({id:node.dataset.sector,name:node.textContent.trim()})));
 const results=[];
 for(const sector of sectors){
  await page.locator(`[data-sector="${sector.id}"]`).click();
  const images=await page.locator(".industry-visual-card .leaf-visual").evaluateAll(nodes=>nodes.map(node=>node.style.backgroundImage.match(/url\(["']?([^"')]+)/)?.[1]));
  assert.equal(new Set(images).size,images.length,`${sector.name} contains duplicate child images`);
  results.push({sector:sector.name,cards:images.length,uniqueImages:new Set(images).size});
 }
 return results;
}

const swResults=await verifyVisibleSectors();
await page.locator('[data-sector="SW-08"]').click();
const textile=await page.locator(".industry-visual-card").evaluateAll(nodes=>nodes.map(node=>({name:node.querySelector("b")?.textContent.trim(),image:node.querySelector(".leaf-visual")?.style.backgroundImage.match(/url\(["']?([^"')]+)/)?.[1]})));
assert.deepEqual(textile.map(x=>x.image),["assets/images/apparel.jpg","assets/images/textile.jpg","assets/images/jewelry.jpg"]);
await fs.mkdir(path.join(root,"qa","visual","playwright"),{recursive:true});
await page.screenshot({path:path.join(root,"qa","visual","playwright","textile-distinct-child-images-codex.png"),fullPage:true});
await page.locator("#mapStandard").selectOption("gics");
const gicsResults=await verifyVisibleSectors();
console.log(JSON.stringify({ok:true,swSectors:swResults.length,gicsSectors:gicsResults.length,textile,swResults,gicsResults},null,2));
await browser.close();
