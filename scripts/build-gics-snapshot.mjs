import fs from "node:fs/promises";
import path from "node:path";
const input=process.argv[2];
if(!input)throw new Error("Usage: node build-gics-snapshot.mjs <gics-extracted-text>");
const text=await fs.readFile(input,"utf8");
const sectorNames={10:"Energy",15:"Materials",20:"Industrials",25:"Consumer Discretionary",30:"Consumer Staples",35:"Health Care",40:"Financials",45:"Information Technology",50:"Communication Services",55:"Utilities",60:"Real Estate"};
const seen=new Map();
for(const line of text.split(/\r?\n/)){
 const m=line.trim().match(/^(\d{8})\s+(.+?)\s*$/);if(!m)continue;
 const name=m[2].replace(/\s{2,}.*/,"").trim();if(name.length<3||name.length>90)continue;
 if(!seen.has(m[1]))seen.set(m[1],{id:`GICS-${m[1]}`,standard:"GICS",version:"2025-02",level:4,code:m[1],name,sector:sectorNames[Number(m[1].slice(0,2))]||"Unknown",parentCode:m[1].slice(0,6),source:"MSCI GICS Methodology February 2025"});
}
const out=[...seen.values()].sort((a,b)=>a.code.localeCompare(b.code));
await fs.writeFile(path.resolve(import.meta.dirname,"..","data","gics-2025-codex.json"),JSON.stringify(out,null,2),"utf8");
console.log(`GICS sub-industries: ${out.length}`);
