import fs from "node:fs/promises";
import path from "node:path";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const root = path.resolve(import.meta.dirname, "..");
const manifest = JSON.parse(
  await fs.readFile(path.join(root, "data", "model-manifest-codex.json"), "utf8"),
);
const selected = new Set(["M01", "M07", "M17", "M27", "M32"]);
const target = path.join(root, "qa", "artifacts", "model-v3-visual");
await fs.mkdir(target, { recursive: true });
const records = [];
for (const model of manifest.filter((item) => selected.has(item.modelId))) {
  const workbook = await SpreadsheetFile.importXlsx(
    await FileBlob.load(path.join(root, model.file)),
  );
  for (const sheetName of ["Drivers", "Forecast", "Valuation"]) {
    const preview = await workbook.render({ sheetName, autoCrop: "all", scale: 1 });
    const output = path.join(target, `${model.modelId}-${sheetName}.png`);
    await fs.writeFile(output, new Uint8Array(await preview.arrayBuffer()));
    records.push({ modelId: model.modelId, sheetName, output: path.relative(root, output) });
  }
}
await fs.writeFile(
  path.join(target, "visual-index-codex.json"),
  `${JSON.stringify({ generatedAt: new Date().toISOString(), records }, null, 2)}\n`,
  "utf8",
);
console.log(JSON.stringify({ rendered: records.length, target }));
