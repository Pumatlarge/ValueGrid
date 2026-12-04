import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const base=process.env.APP_URL||"http://127.0.0.1:4173/index.html";
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
const page=await browser.newPage({viewport:{width:1400,height:820}});
await page.goto(`${base}?view=map`,{waitUntil:"networkidle"});

async function verifyVisibleSectors(){
 const sectors=await page.locator("[data-sector]").evaluateAll(nodes=>nodes.map(node=>({id:node.dataset.sector,name:node.textContent.trim()})));
 const results=[];
 for(const sector of sectors){
  await page.locator(`[data-sector="${sector.id}"]`).click();
  const images=await page.locator(".industry-visual-card .leaf-visual").evaluateAll(nodes=>nodes.map(node=>node.style.backgroundImage));
  assert.ok(images.every(image=>image.includes("data:image/svg+xml")),`${sector.name} must use bundled generated SVG artwork`);
  assert.equal(new Set(images).size,images.length,`${sector.name} contains duplicate child artwork`);
  results.push({sector:sector.name,cards:images.length,uniqueArtwork:new Set(images).size});
 }
 return results;
}

const swResults=await verifyVisibleSectors();
await page.locator('[data-sector="SW-08"]').click();
const textile=await page.locator(".industry-visual-card").evaluateAll(nodes=>nodes.map(node=>({name:node.querySelector("b")?.textContent.trim(),image:node.querySelector(".leaf-visual")?.style.backgroundImage})));
assert.equal(new Set(textile.map(x=>x.image)).size,textile.length,"textile child cards must have different generated artwork");
await page.locator("#mapStandard").selectOption("gics");
const gicsResults=await verifyVisibleSectors();
console.log(JSON.stringify({ok:true,swSectors:swResults.length,gicsSectors:gicsResults.length,textileChildren:textile.length,swResults,gicsResults},null,2));
await browser.close();
