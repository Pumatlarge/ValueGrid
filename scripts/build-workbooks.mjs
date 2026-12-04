import fs from "node:fs/promises";
import path from "node:path";
import {
  MODEL_DEFINITIONS,
  DEFINITION_BY_ID,
  validateDefinitions,
} from "./model-v3/definitions.mjs";
import {
  buildWorkbook,
  reopenAndScan,
  modelAuditRecord,
} from "./model-v3/engine.mjs";

const root = path.resolve(import.meta.dirname, "..");
const archetypes = JSON.parse(
  await fs.readFile(path.join(root, "data", "archetypes-codex.json"), "utf8"),
);
const manifest = JSON.parse(
  await fs.readFile(
    path.join(root, "data", "model-manifest-codex.json"),
    "utf8",
  ),
);
const outputDir = process.env.MODEL_OUTPUT_DIR
  ? path.resolve(root, process.env.MODEL_OUTPUT_DIR)
  : path.join(root, "workbooks", "models");
const qaPath = process.env.MODEL_QA_PATH
  ? path.resolve(root, process.env.MODEL_QA_PATH)
  : path.join(root, "qa", "reports", "workbook-build-v3-codex.json");
const requested = (process.env.MODEL_IDS || "")
  .split(",")
  .map((x) => x.trim())
  .filter(Boolean);
const selected = requested.length
  ? MODEL_DEFINITIONS.filter((x) => requested.includes(x.id))
  : MODEL_DEFINITIONS;
const manifestById = new Map(manifest.map((x) => [x.archetypeId, x]));
const archetypeById = new Map(archetypes.map((x) => [x.id, x]));
const definitionSummary = validateDefinitions(archetypes);
const unknown = requested.filter((id) => !DEFINITION_BY_ID.has(id));
if (unknown.length) throw new Error(`Unknown MODEL_IDS: ${unknown.join(", ")}`);

await fs.mkdir(outputDir, { recursive: true });
const records = [];
for (let i = 0; i < selected.length; i++) {
  const definition = selected[i],
    archetype = archetypeById.get(definition.id),
    model = manifestById.get(definition.id);
  if (!archetype || !model)
    throw new Error(`${definition.id}: missing archetype or manifest`);
  const built = await buildWorkbook({
    definition,
    archetype,
    manifest: model,
    outDir: outputDir,
    lastActualYear: 2025,
  });
  const scan = await reopenAndScan(built.file);
  records.push({
    ...modelAuditRecord({ ...built, definition, archetype, manifest: model }),
    formulaScan: scan.ok ? "OK" : "FAIL",
  });
  console.log(
    `${i + 1}/${selected.length} ${model.modelId} ${archetype.name} ${scan.ok ? "OK" : "FAIL"}`,
  );
}

const signatures = new Map();
for (const record of records) {
  const list = signatures.get(record.forecastSignature) || [];
  list.push(record.modelId);
  signatures.set(record.forecastSignature, list);
}
const duplicates = [...signatures.entries()]
  .filter(([, ids]) => ids.length > 1)
  .map(([signature, modelIds]) => ({ signature, modelIds }));
const report = {
  generatedAt: new Date().toISOString(),
  schemaVersion: "3.0",
  status:
    records.every((x) => x.formulaScan === "OK") && !duplicates.length
      ? "validated-template"
      : "review",
  scope: requested.length ? "filtered" : "full",
  definitionSummary,
  generatedModelCount: records.length,
  totalAvailableModels: MODEL_DEFINITIONS.length,
  duplicateForecastSignatures: duplicates,
  outputDirectory: path.relative(root, outputDir),
  models: records,
};
await fs.mkdir(path.dirname(qaPath), { recursive: true });
await fs.writeFile(qaPath, JSON.stringify(report, null, 2) + "\n", "utf8");
if (report.status !== "validated-template")
  throw new Error(
    `Workbook v3 build requires review: ${duplicates.length} duplicate signatures; ${records.filter((x) => x.formulaScan !== "OK").length} formula scans failed`,
  );
console.log(
  JSON.stringify(
    {
      status: report.status,
      models: records.length,
      definitions: definitionSummary,
    },
    null,
    2,
  ),
);
