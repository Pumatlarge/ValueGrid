import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { diagnosticEngine as engine } from "./diagnostic-engine-definition.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const benchmark = JSON.parse(await fs.readFile(path.join(root, "data/diagnostic-benchmarks-codex.json"), "utf8"));
const archetypes = JSON.parse(await fs.readFile(path.join(root, "data/archetypes-codex.json"), "utf8"));
const results = benchmark.cases.map((testCase) => {
  const scores = { ...(testCase.seedScores || {}) };
  const pack = engine.packs[testCase.packId];
  for (const answer of testCase.answers) {
    const question = pack?.questions.find((item) => item.id === answer.questionId);
    const option = question?.options?.[answer.optionIndex];
    Object.entries(option?.scores || {}).forEach(([id, value]) => { scores[id] = (scores[id] || 0) + value; });
  }
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return { id: testCase.id, expected: testCase.expectedPrimary, actual: ranked[0]?.[0] || null, ok: ranked[0]?.[0] === testCase.expectedPrimary };
});
const counts = Object.fromEntries(archetypes.map((archetype) => [archetype.id, benchmark.cases.filter((item) => item.archetypeId === archetype.id).length]));
const checks = [
  { name: "120 benchmark cases", ok: benchmark.cases.length === 120, detail: benchmark.cases.length },
  { name: "three cases for every archetype", ok: archetypes.every((item) => counts[item.id] === 3), detail: counts },
  { name: "all benchmark paths select expected primary", ok: results.every((item) => item.ok), detail: `${results.filter((item) => item.ok).length}/${results.length}` },
  { name: "evidence status is explicit", ok: benchmark.cases.every((item) => ["human-reviewed-company", "rule-benchmark-pending-human-evidence"].includes(item.reviewStatus)), detail: Object.fromEntries(Object.entries(Object.groupBy(benchmark.cases, (item) => item.reviewStatus)).map(([key, values]) => [key, values.length])) },
];
const output = { ok: checks.every((item) => item.ok), generatedAt: new Date().toISOString(), checks, failures: results.filter((item) => !item.ok) };
const reportDir = path.join(root, "qa", "reports");
await fs.mkdir(reportDir, { recursive: true });
await fs.writeFile(path.join(reportDir, "diagnostic-benchmark-report-codex.json"), `${JSON.stringify(output, null, 2)}\n`, "utf8");
console.log(JSON.stringify(output, null, 2));
if (!output.ok) process.exitCode = 1;
