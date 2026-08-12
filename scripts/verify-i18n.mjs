import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const languagePack = JSON.parse(fs.readFileSync(path.join(root, "data", "i18n-en-codex.json"), "utf8"));
const archetypes = JSON.parse(fs.readFileSync(path.join(root, "data", "archetypes-codex.json"), "utf8"));
const diagnostics = JSON.parse(fs.readFileSync(path.join(root, "data", "diagnostic-rules-codex.json"), "utf8"));
const failures = [];
const assert = (condition, message) => { if (!condition) failures.push(message); };
const needsTranslation = value => /[\u3400-\u9fff]/.test(value);

assert(Object.keys(languagePack).length >= 2200, "English language pack should contain at least 2,200 entries");
assert(archetypes.length === 40, "Expected 40 valuation archetypes");
for (const item of archetypes) {
  assert(Boolean(languagePack[item.name]), `Missing English archetype name: ${item.name}`);
  assert(Boolean(languagePack[item.logic]), `Missing English archetype logic: ${item.name}`);
  for (const driver of item.drivers) if (needsTranslation(driver)) assert(Boolean(languagePack[driver]), `Missing English driver: ${driver}`);
}

const questions = [
  ...diagnostics.universal,
  ...Object.values(diagnostics.packs).flatMap(pack => pack.questions || []),
  ...(diagnostics.boundaryQuestions || [])
];
for (const question of questions) {
  assert(Boolean(languagePack[question.text]), `Missing English diagnostic question: ${question.id}`);
  for (const option of question.options || []) {
    if (needsTranslation(option.label)) assert(Boolean(languagePack[option.label]), `Missing English diagnostic option in ${question.id}: ${option.label}`);
  }
}

for (const [source, translated] of Object.entries(languagePack)) {
  assert(typeof translated === "string" && translated.trim(), `Empty translation for ${JSON.stringify(source)}`);
}

const report = {
  ok: failures.length === 0,
  entries: Object.keys(languagePack).length,
  archetypes: archetypes.length,
  diagnosticQuestions: questions.length,
  failures
};
console.log(JSON.stringify(report, null, 2));
if (failures.length) process.exitCode = 1;
