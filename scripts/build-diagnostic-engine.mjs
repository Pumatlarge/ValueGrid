import fs from "node:fs/promises";
import path from "node:path";
import { diagnosticEngine } from "./diagnostic-engine-definition.mjs";

const root = path.resolve(import.meta.dirname, "..");
const output = path.join(root, "data", "diagnostic-rules-codex.json");
const temp = `${output}.tmp`;
await fs.writeFile(temp, `${JSON.stringify(diagnosticEngine, null, 2)}\n`, "utf8");
await fs.rename(temp, output);
console.log(JSON.stringify({
  ok: true,
  schemaVersion: diagnosticEngine.schemaVersion,
  universalQuestions: diagnosticEngine.universal.length,
  packs: Object.keys(diagnosticEngine.packs).length,
  packQuestions: Object.values(diagnosticEngine.packs).reduce((sum, pack) => sum + pack.questions.length, 0),
  boundaryPacks: Object.keys(diagnosticEngine.boundaryPacks || {}).length,
  boundaryQuestions: Object.values(diagnosticEngine.boundaryPacks || {}).reduce((sum, pack) => sum + pack.questions.length, 0),
  archetypeRoutes: Object.keys(diagnosticEngine.archetypePacks).length,
  industryOverrides: Object.keys(diagnosticEngine.industryOverrides).length,
  overlays: Object.keys(diagnosticEngine.overlays || {}).length,
  output,
}));
