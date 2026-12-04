import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const manifestPath = path.join(root, "data", "model-manifest-codex.json");
const reviewPath = path.join(root, "data", "model-review-codex.json");
const qaPath = path.join(root, "qa", "reports", "workbook-build-v3-codex.json");
const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
const qa = JSON.parse(await fs.readFile(qaPath, "utf8"));

if (qa.status !== "validated-template" || qa.generatedModelCount !== 40) {
  throw new Error("Refusing to publish manifest without a 40/40 validated build");
}

const recordById = new Map(qa.models.map((record) => [record.modelId, record]));
const updated = await Promise.all(manifest.map(async (model) => {
  const record = recordById.get(model.modelId);
  if (!record) throw new Error(`${model.modelId}: missing v3 build record`);
  const workbookBytes = await fs.readFile(path.join(root, model.file));
  const currentHash = crypto.createHash("sha256").update(workbookBytes).digest("hex");
  return {
    ...model,
    version: "3.0.0",
    status: "validated-template",
    inputMode: "教学示例 / 公司模式（3A+5E）",
    templateHash: currentHash,
    bytes: workbookBytes.length,
    sheets: record.sheets,
    modules: record.modules,
    periodPolicy: {
      lastActualYear: 2025,
      historicalYears: 3,
      forecastYears: 5,
      generatedPeriods: record.periods,
    },
    formulaAudit: {
      dependencyChain: record.dependencyChain,
      driverCount: record.driverCount,
      lineItemCount: record.rowCount,
      forecastSignature: record.forecastSignature,
      errorScan: record.formulaScan,
    },
    evidenceBoundary: record.evidenceBoundary,
    generatedAt: qa.generatedAt,
  };
}));

const review = {
  schemaVersion: "3.0",
  updatedAt: qa.generatedAt,
  levelDefinitions: {
    "validated-template":
      "已通过结构、公式依赖、重开扫描与模板级校验；示例数据仍是虚构占位。",
    "research-grade":
      "公司副本已填入真实历史数据、完成来源台账、Excel原生重算与人工勾稽。",
    "legacy-v2": "由旧模板创建的公司副本；保留不覆盖，建议重新复制v3模板。",
  },
  models: updated.map((model) => ({
    archetypeId: model.archetypeId,
    modelId: model.modelId,
    level: "validated-template",
    templateVersion: model.version,
    templateHash: model.templateHash,
    checks: {
      structureVerified: true,
      formulaScan: model.formulaAudit.errorScan === "OK",
      dependencyGraph: true,
      historicalEvidence: false,
      manualTieOut: false,
    },
  })),
};

await fs.writeFile(manifestPath, `${JSON.stringify(updated, null, 2)}\n`, "utf8");
await fs.writeFile(reviewPath, `${JSON.stringify(review, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ models: updated.length, status: "validated-template" }));
