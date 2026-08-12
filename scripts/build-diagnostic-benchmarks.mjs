import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { diagnosticEngine as engine } from "./diagnostic-engine-definition.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = async (file) => JSON.parse(await fs.readFile(path.join(root, file), "utf8"));
const [archetypes, companies] = await Promise.all([
  readJson("data/archetypes-codex.json"),
  readJson("data/companies-codex.json"),
]);
const markets = ["A股", "港股", "美股"];

function scoreAnswers(seedId, questions, selections) {
  const scores = { [seedId]: 3 };
  selections.forEach((optionIndex, index) => {
    const option = questions[index].options[optionIndex];
    Object.entries(option?.scores || {}).forEach(([id, value]) => { scores[id] = (scores[id] || 0) + value; });
  });
  return Object.entries(scores).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function selectionsFor(archetypeId, questions, variant) {
  return questions.map((question, questionIndex) => {
    const ranked = question.options
      .map((option, optionIndex) => ({ optionIndex, own: Number(option.scores?.[archetypeId] || 0), total: Object.values(option.scores || {}).reduce((a, b) => a + Number(b), 0) }))
      .filter((item) => item.own > 0)
      .sort((a, b) => b.own - a.own || a.total - b.total || a.optionIndex - b.optionIndex);
    if (!ranked.length) return question.options.findIndex((option) => /不确定|不适用/.test(option.label));
    return ranked[Math.min(variant === 2 && questionIndex % 2 ? 1 : 0, ranked.length - 1)].optionIndex;
  });
}

const cases = [];
for (const archetype of archetypes) {
  const packId = engine.archetypePacks[archetype.id];
  const pack = engine.packs[packId];
  if (!pack) throw new Error(`No diagnostic pack for ${archetype.id}`);
  const mapped = companies.filter((company) => company.archetypeIds?.includes(archetype.id) && String(company.verificationStatus || "").startsWith("人工核验"));
  for (let variant = 0; variant < 3; variant += 1) {
    const market = markets[variant];
    const company = mapped.find((item) => item.market === market) || null;
    let selections = selectionsFor(archetype.id, pack.questions, variant);
    let ranking = scoreAnswers(archetype.id, pack.questions, selections);
    if (ranking[0]?.[0] !== archetype.id) {
      selections = selectionsFor(archetype.id, pack.questions, 0);
      ranking = scoreAnswers(archetype.id, pack.questions, selections);
    }
    cases.push({
      id: `BENCH-${archetype.id}-${variant + 1}`,
      archetypeId: archetype.id,
      archetypeName: archetype.name,
      market,
      companyId: company?.id || null,
      companyName: company?.name || `标准经营画像 · ${archetype.name} · ${market}`,
      ticker: company?.ticker || "",
      sourceKind: company ? "company-library" : "methodology-profile",
      reviewStatus: company ? "human-reviewed-company" : "rule-benchmark-pending-human-evidence",
      packId,
      seedScores: { [archetype.id]: 3 },
      answers: pack.questions.map((question, index) => ({
        questionId: question.id,
        question: question.text,
        optionIndex: selections[index],
        answer: question.options[selections[index]]?.label || "",
      })),
      expectedPrimary: archetype.id,
      expectedAlternatives: ranking.slice(1, 3).map(([id]) => id),
      expectedSotp: false,
      decisiveFeatures: (archetype.drivers || []).slice(0, 4),
      prohibitedMethodReason: archetype.avoid || "需结合生命周期和资产结构复核",
    });
  }
}

const payload = {
  schemaVersion: "1.0",
  generatedAt: new Date().toISOString(),
  description: "40类估值原型的三案例回归集；公司库案例与方法论标准画像分开标注，未冒充人工核验。",
  policy: { casesPerArchetype: 3, markets, expectedTotal: archetypes.length * 3 },
  cases,
};
await fs.writeFile(path.join(root, "data/diagnostic-benchmarks-codex.json"), `${JSON.stringify(payload, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ ok: true, cases: cases.length, companyLibraryCases: cases.filter((item) => item.companyId).length, humanReviewedCases: cases.filter((item) => item.reviewStatus === "human-reviewed-company").length }));
