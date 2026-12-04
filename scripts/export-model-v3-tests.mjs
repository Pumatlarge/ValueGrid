import fs from "node:fs/promises";
import path from "node:path";
import { MODEL_DEFINITIONS } from "./model-v3/definitions.mjs";

const root = path.resolve(import.meta.dirname, "..");
const manifest = JSON.parse(
  await fs.readFile(path.join(root, "data", "model-manifest-codex.json"), "utf8"),
);
const byArchetype = new Map(manifest.map((model) => [model.archetypeId, model]));
const payload = {
  schemaVersion: "3.0",
  generatedAt: new Date().toISOString(),
  cases: MODEL_DEFINITIONS.flatMap((definition) => {
    const model = byArchetype.get(definition.id);
    return definition.shockTests.map((test, testIndex) => {
      const [driverKey, direction, expected = "increase"] = test.split(":");
      const driverIndex = definition.drivers.findIndex(
        (driver) => driver.key === driverKey,
      );
      return {
        caseId: `${model.modelId}-S${testIndex + 1}`,
        modelId: model.modelId,
        archetypeId: definition.id,
        file: model.file,
        driverKey,
        driverStableId: `${definition.id}.driver.${driverKey}`,
        assumptionCell: `C${19 + driverIndex}`,
        direction,
        expectedValueDirection: expected,
      };
    });
  }),
};
if (payload.cases.length !== 120)
  throw new Error(`Expected 120 shock cases, found ${payload.cases.length}`);
const target = path.join(root, "qa", "model-v3-golden-cases-codex.json");
await fs.writeFile(target, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ cases: payload.cases.length, target }));
