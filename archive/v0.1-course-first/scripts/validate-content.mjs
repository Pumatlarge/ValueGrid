import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root=path.resolve(fileURLToPath(new URL("..",import.meta.url)));
const errors=[];
async function readJson(rel){try{return JSON.parse(await fs.readFile(path.join(root,rel),"utf8"));}catch(e){errors.push(`${rel}: ${e.message}`);return null;}}
const curriculum=await readJson("data/curriculum-codex.json");
const methods=await readJson("data/methods-codex.json");
const cases=await readJson("data/cases-codex.json");
const cards=await readJson("data/review-cards-codex.json");
function unique(items,label,key="id"){const ids=items.map(x=>x[key]);const dup=ids.filter((id,i)=>ids.indexOf(id)!==i);if(dup.length)errors.push(`${label}: duplicate ids ${[...new Set(dup)].join(",")}`);}
if(curriculum){if(curriculum.weeks.length!==24)errors.push(`curriculum: expected 24 weeks, got ${curriculum.weeks.length}`);unique(curriculum.weeks,"weeks","week");if(curriculum.weeks.some(w=>!w.title||!w.focus||!w.methods?.length))errors.push("curriculum: missing title, focus or methods");}
if(methods){unique(methods.methods,"methods");if(methods.methods.some(m=>!m.name||!m.bestFor||!m.watch||!m.formula))errors.push("methods: incomplete method card");}
if(cases){unique(cases.cases,"cases");if(cases.cases.some(c=>!c.name||!c.family||!c.methods?.length||!c.source))errors.push("cases: incomplete case card");}
if(cards){unique(cards.cards,"review cards");}
const md=await fs.readdir(path.join(root,"knowledge"));if(md.filter(x=>x.endsWith(".md")&&!x.endsWith("-codex.md")).length)errors.push("knowledge: Markdown files must end with -codex.md");
if(errors.length){console.error(errors.join("\n"));process.exit(1);}console.log("Content validation passed:",JSON.stringify({weeks:curriculum.weeks.length,methods:methods.methods.length,cases:cases.cases.length,reviewCards:cards.cards.length}));
