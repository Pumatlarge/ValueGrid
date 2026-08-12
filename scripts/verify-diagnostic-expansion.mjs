import { diagnosticEngine as engine } from "./diagnostic-engine-definition.mjs";

const originalArchetypes = [
  "stable", "brand", "retail", "saas", "platform", "media", "semiconductor", "hardware",
  "cyclical", "engineering", "auto", "airline", "shipping", "utility", "renewable", "telecom",
  "bank", "insurance", "broker", "assetmgmt", "developer", "reit", "holding", "mining", "oilgas",
  "maturepharma", "innovativepharma", "biotech", "crocmo", "meddevice", "healthservice", "distressed",
];
const addedArchetypes = [
  "hospitality", "distribution", "educationservices", "logisticsinfra",
  "fintech", "defense", "processmaterials", "midstreamrefining",
];
const allArchetypes = [...originalArchetypes, ...addedArchetypes];
const requiredOverlays = [
  "pre_revenue", "distressed", "cyclical", "regulated", "conglomerate",
  "project_financed", "high_leverage", "dilution_risk",
];
const requiredUniversalSignals = [
  "distressed", "cyclical", "regulated", "conglomerate", "project_financed", "dilution_risk",
];
const expectedIndustryOverrides = {
  "SW-07-01": "white_liquor",
  "SW-14-04": "hospitality",
  "SW-15-01": "hospitality",
  "SW-15-02": "hospitality",
  "SW-10-06": "distribution",
  "SW-15-03": "educationservices",
  "SW-15-04": "educationservices",
  "SW-12-03": "logisticsinfra",
  "SW-12-04": "logisticsinfra",
  "SW-25-03": "fintech",
  "SW-20-01": "defense",
  "SW-20-02": "defense",
  "SW-20-03": "defense",
  "SW-20-04": "defense",
  "SW-02-01": "processmaterials",
  "SW-02-02": "processmaterials",
  "SW-02-03": "processmaterials",
  "SW-02-04": "processmaterials",
  "SW-02-05": "processmaterials",
  "SW-17-01": "processmaterials",
  "SW-17-02": "processmaterials",
  "SW-17-03": "processmaterials",
  "SW-29-03": "midstreamrefining",
};

const packs = Object.values(engine.packs);
const boundaryPacks = Object.values(engine.boundaryPacks || {});
const allQuestions = [...engine.universal, ...packs.flatMap((pack) => pack.questions), ...boundaryPacks.flatMap((pack) => pack.questions)];
const allOptions = allQuestions.flatMap((question) => question.options);
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), detail });

check(
  "40 archetypes route to an existing pack",
  allArchetypes.length === 40 && allArchetypes.every((id) => engine.packs[engine.archetypePacks[id]]),
  `${allArchetypes.filter((id) => engine.packs[engine.archetypePacks[id]]).length}/40`,
);
check(
  "eight added archetypes have independent five-question packs",
  addedArchetypes.every((id) => engine.archetypePacks[id] === id && engine.packs[id]?.questions.length === 5 && engine.packs[id]?.candidates.includes(id)),
  addedArchetypes.map((id) => `${id}:${engine.packs[id]?.questions.length ?? 0}`).join(", "),
);
const universalArchetypeIds = new Set(engine.universal.flatMap((question) => question.options.flatMap((option) => Object.keys(option.scores || {}))));
check(
  "unknown-company universal questions can nominate every added archetype",
  addedArchetypes.every((id) => universalArchetypeIds.has(id)),
  addedArchetypes.map((id) => `${id}:${universalArchetypeIds.has(id) ? "yes" : "no"}`).join(", "),
);
const unknownPaths = {
  hospitality: [/门店、床位、装机/, /成熟盈利/, /门店\/床位\/运力/, /单一主营/],
  distribution: [/品牌、产品销售/, /成熟盈利/, /销量 × 价格/, /库存、应收账款/],
  educationservices: [/门店、床位、装机/, /成熟盈利/, /门店\/床位\/运力/, /办学牌照/],
  logisticsinfra: [/门店、床位、装机/, /成熟盈利/, /门店\/床位\/运力/, /单个项目可独立融资/],
  fintech: [/金融资产、利差/, /回报受监管资本/, /资产负债表\/AUM/, /支付牌照/],
  defense: [/项目、订单、产能/, /成熟盈利/, /订单\/项目/, /单一主营/],
  processmaterials: [/商品价格、矿产储量/, /处于周期低谷/, /销量 × 价格/, /产能、产品价差/],
  midstreamrefining: [/商品价格、矿产储量/, /处于周期低谷/, /销量 × 价格/, /炼化检修/],
};
const scoreUnknownPath = (patterns) => {
  const scores = {};
  patterns.forEach((pattern, index) => {
    const option = engine.universal[index].options.find((item) => pattern.test(item.label));
    if (!option) throw new Error(`Missing universal option for ${pattern}`);
    Object.entries(option.scores || {}).forEach(([id, score]) => { scores[id] = (scores[id] || 0) + score; });
  });
  return Object.entries(scores).sort((left, right) => right[1] - left[1])[0]?.[0];
};
const unknownPathWinners = Object.fromEntries(Object.entries(unknownPaths).map(([id, patterns]) => [id, scoreUnknownPath(patterns)]));
check(
  "representative unknown-company paths select each added archetype",
  addedArchetypes.every((id) => unknownPathWinners[id] === id),
  addedArchetypes.map((id) => `${id}->${unknownPathWinners[id]}`).join(", "),
);
check(
  "every question has an unscored uncertain option",
  allQuestions.every((question) => question.options.some((option) => /不确定|不适用/.test(option.label) && Object.keys(option.scores || {}).length === 0 && Object.keys(option.overlayScores || {}).length === 0)),
  `${allQuestions.filter((question) => question.options.some((option) => /不确定|不适用/.test(option.label))).length}/${allQuestions.length}`,
);
check(
  "known path has five questions and unknown path has nine",
  engine.policy.packQuestionCount === 5 && packs.every((pack) => pack.questions.length === 5) && engine.universal.length + engine.policy.packQuestionCount === 9,
  `known ${engine.policy.packQuestionCount} / unknown ${engine.universal.length + engine.policy.packQuestionCount}`,
);
check(
  "seven conditional boundary packs add at most three questions",
  boundaryPacks.length === 7
    && boundaryPacks.every((pack) => pack.questions.length === 3 && pack.candidates.length >= 3)
    && engine.boundaryRules?.length === 7
    && engine.boundaryRules.every((rule) => engine.boundaryPacks[rule.packId]
      && rule.maxQuestions === 3 && rule.scoreRatio === 0.8)
    && engine.policy.maxQuestions === 12,
  `${boundaryPacks.length} packs / ${boundaryPacks.reduce((sum, pack) => sum + pack.questions.length, 0)} questions / max ${engine.policy.maxQuestions}`,
);
check(
  "boundary rules cover the seven priority confusion families",
  [
    ["brand", "retail", "stable"],
    ["saas", "platform", "media", "fintech"],
    ["semiconductor", "hardware", "cyclical"],
    ["bank", "insurance", "broker", "assetmgmt", "fintech"],
    ["developer", "reit", "holding"],
    ["maturepharma", "innovativepharma", "biotech", "crocmo"],
    ["utility", "renewable", "logisticsinfra"],
  ].every((family) => engine.boundaryRules.some((rule) => family.every((id) => rule.candidates.includes(id)))),
  engine.boundaryRules.map((rule) => `${rule.packId}:${rule.candidates.join("/")}`).join(", "),
);
check(
  "required industry overrides route correctly",
  Object.entries(expectedIndustryOverrides).every(([industryId, packId]) => engine.industryOverrides[industryId] === packId),
  `${Object.entries(expectedIndustryOverrides).filter(([industryId, packId]) => engine.industryOverrides[industryId] === packId).length}/${Object.keys(expectedIndustryOverrides).length}`,
);
check(
  "non-medical new packs contain no medical questionnaire leakage",
  addedArchetypes.filter((id) => id !== "distribution").every((id) => !/药品|临床|医院|医疗器械|医药商业/.test(JSON.stringify(engine.packs[id]))),
  addedArchetypes.filter((id) => id !== "distribution").filter((id) => /药品|临床|医院|医疗器械|医药商业/.test(JSON.stringify(engine.packs[id]))).join(", ") || "none",
);
check(
  "eight non-exclusive overlays are machine-readable",
  requiredOverlays.every((id) => {
    const overlay = engine.overlays[id];
    return overlay?.id === id && overlay.label && overlay.description && Number.isFinite(overlay.threshold) && overlay.threshold >= 1
      && overlay.nonExclusive === true && Array.isArray(overlay.inputSignals) && overlay.inputSignals.length
      && overlay.methodImpact?.primary?.length && overlay.methodImpact?.required?.length;
  }),
  `${requiredOverlays.filter((id) => engine.overlays[id]).length}/${requiredOverlays.length}`,
);
check(
  "overlay option scores reference valid overlays",
  allOptions.every((option) => Object.entries(option.overlayScores || {}).every(([id, score]) => engine.overlays[id] && Number.isFinite(score) && score > 0)),
  `${allOptions.filter((option) => option.overlayScores).length} options with overlay signals`,
);
const universalOverlayIds = new Set(engine.universal.flatMap((question) => question.options.flatMap((option) => Object.keys(option.overlayScores || {}))));
check(
  "universal questions emit required routing overlay signals",
  requiredUniversalSignals.every((id) => universalOverlayIds.has(id)),
  requiredUniversalSignals.map((id) => `${id}:${universalOverlayIds.has(id) ? "yes" : "no"}`).join(", "),
);
const specialistOverlayIds = new Set(packs.flatMap((pack) => pack.questions.flatMap((question) => question.options.flatMap((option) => Object.keys(option.overlayScores || {})))));
check(
  "specialist packs supplement pre-revenue and high-leverage signals",
  specialistOverlayIds.has("pre_revenue") && specialistOverlayIds.has("high_leverage"),
  `pre_revenue:${specialistOverlayIds.has("pre_revenue")} high_leverage:${specialistOverlayIds.has("high_leverage")}`,
);
check(
  "overlay rules preserve rather than replace the base archetype",
  requiredOverlays.every((id) => engine.overlayRules.some((rule) => rule.overlayId === id && rule.baseArchetypeBehavior === "augment_not_replace" && rule.threshold === engine.overlays[id].threshold)),
  `${engine.overlayRules.length} rules`,
);

const failures = checks.filter((item) => !item.ok);
console.log(JSON.stringify({
  ok: failures.length === 0,
  schemaVersion: engine.schemaVersion,
  archetypes: allArchetypes.length,
  addedArchetypes,
  packs: packs.length,
  boundaryPacks: boundaryPacks.length,
  questions: allQuestions.length,
  overlays: Object.keys(engine.overlays).length,
  checks,
}, null, 2));

if (failures.length) process.exitCode = 1;
