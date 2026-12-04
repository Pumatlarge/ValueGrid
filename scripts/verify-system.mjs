import fs from "node:fs/promises";
import path from "node:path";
import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";
import { expansionIndustryMappings } from "./archetype-expansion-definition.mjs";

const root = path.resolve(import.meta.dirname, "..");
const dataPath = (name) => path.join(root, "data", name);
const readJson = async (name) => JSON.parse(await fs.readFile(dataPath(name), "utf8"));

const EXPECTED_ARCHETYPE_COUNT = 40;
const EXPECTED_QUESTION_COUNT = 135;
const EXPECTED_OVERLAY_COUNT = 8;
const FORECAST_MIN_FORMULAS = 20;
const VALUATION_MIN_FORMULAS = 4;

const EXPANSION_MODELS = Object.freeze({
  hospitality: "M33",
  distribution: "M34",
  educationservices: "M35",
  logisticsinfra: "M36",
  fintech: "M37",
  defense: "M38",
  processmaterials: "M39",
  midstreamrefining: "M40"
});

const EXPANSION_TERMS = Object.freeze({
  hospitality: ["RevPAR", "入住率", "门店", "客流", "平均房价", "翻台率", "客单价", "房晚", "景区"],
  distribution: ["应收", "库存", "周转", "分销量", "毛利", "配送", "客户覆盖", "现金转换"],
  educationservices: ["学员", "续费", "教师", "顾问", "合同", "留存", "客单价", "利用率"],
  logisticsinfra: ["货量", "车流", "通行费", "特许", "吞吐", "线路", "仓网", "单票"],
  fintech: ["TPV", "支付", "变现率", "信用损失", "AUM", "交易额", "活跃商户", "监管资本"],
  defense: ["订单", "型号", "交付", "验收", "学习曲线", "批产", "列装", "单套价格"],
  processmaterials: ["产能", "开工率", "价差", "收率", "能源", "原料", "吨", "环保资本开支"],
  midstreamrefining: ["加工量", "炼化", "价差", "吞吐", "贸易", "库存", "管网", "成品率"]
});

const REQUIRED_SHEETS = Object.freeze([
  "Cover",
  "Assumptions",
  "Drivers",
  "Forecast",
  "Valuation",
  "Scenarios",
  "Transaction",
  "Checks",
  "Sources"
]);

const [
  archetypes,
  industryNodes,
  industryMappings,
  companies,
  diagnostics,
  models,
  gics,
  metadata,
  universe,
  aShareUniverse
] = await Promise.all([
  readJson("archetypes-codex.json"),
  readJson("industry-nodes-codex.json"),
  readJson("industry-mappings-codex.json"),
  readJson("companies-codex.json"),
  readJson("diagnostic-rules-codex.json"),
  readJson("model-manifest-codex.json"),
  readJson("gics-2025-codex.json"),
  readJson("metadata-codex.json"),
  readJson("global-company-universe-manifest-codex.json"),
  readJson("a-share-universe-manifest-codex.json")
]);

const checks = [];
const add = (name, ok, detail) => checks.push({ name, status: ok ? "OK" : "FAIL", detail });
const unique = (values) => new Set(values).size === values.length;
const exists = async (filePath) => fs.stat(filePath).then(() => true).catch(() => false);
const parseNdjson = (value) => String(value || "")
  .split(/\r?\n/u)
  .filter(Boolean)
  .flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });

const marketCounts = {
  A: companies.filter((item) => item.market === "A股").length,
  HK: companies.filter((item) => item.market === "港股").length,
  US: companies.filter((item) => item.market === "美股").length
};
const aShares = companies.filter((item) => item.market === "A股");
const hkShares = companies.filter((item) => item.market === "港股");
const usShares = companies.filter((item) => item.market === "美股");
const aTickers = new Set(aShares.map((item) => item.ticker));
const boardCounts = Object.fromEntries(
  [...new Set(aShares.map((item) => item.board))]
    .filter(Boolean)
    .sort()
    .map((board) => [board, aShares.filter((item) => item.board === board).length])
);
const expectedMarkets = universe.counts.markets;
const expectedBoards = aShareUniverse.counts.aShareBoards;

const expansionIds = Object.keys(EXPANSION_MODELS);
const archetypeIds = archetypes.map((item) => item.id);
const expansionArchetypePresence = expansionIds.filter((id) => archetypeIds.includes(id));
add("40 valuation archetypes", archetypes.length === EXPECTED_ARCHETYPE_COUNT && unique(archetypeIds), {
  count: archetypes.length,
  uniqueIds: new Set(archetypeIds).size
});
add("M33-M40 archetypes registered", expansionArchetypePresence.length === expansionIds.length, {
  expected: expansionIds,
  found: expansionArchetypePresence,
  missing: expansionIds.filter((id) => !archetypeIds.includes(id))
});

add("expanded company records", companies.length === universe.counts.companies, companies.length);
add(
  "real security records",
  companies.every((item) => item.industryLabel && !item.name.includes("教学分部")),
  `${companies.filter((item) => item.industryLabel).length}/${companies.length} with market or pending-industry labels`
);
add(
  "market allocation",
  marketCounts.A === expectedMarkets.A && marketCounts.HK === expectedMarkets.HK && marketCounts.US === expectedMarkets.US,
  marketCounts
);
add("A-share unique tickers", aTickers.size === aShares.length, `${aTickers.size}/${aShares.length}`);
add(
  "A-share security metadata",
  aShares.every((item) => item.exchange && item.board && item.securitySnapshotDate && item.securitySourceUrl),
  `${aShares.filter((item) => item.exchange && item.board && item.securitySnapshotDate && item.securitySourceUrl).length}/${aShares.length}`
);
add(
  "A-share board allocation",
  Object.entries(expectedBoards).every(([board, count]) => boardCounts[board] === count),
  boardCounts
);
add(
  "A-share mapping status",
  aShares.every((item) => Number.isFinite(Number(item.mappingConfidence)) && item.mappingStatus && item.verificationStatus),
  `${aShares.filter((item) => Number.isFinite(Number(item.mappingConfidence)) && item.mappingStatus && item.verificationStatus).length}/${aShares.length}`
);
add("preserved representative A-shares", aShareUniverse.preservedExistingA >= 120, aShareUniverse.preservedExistingA);
add(
  "HK official security metadata",
  hkShares.length > 2500 && hkShares.every((item) => item.exchange === "HKEX" && item.securitySnapshotDate && item.securitySourceUrl?.includes("hkex.com.hk")),
  `${hkShares.length} HK company-type securities`
);
add(
  "US official security metadata",
  usShares.length > 5800 && usShares.every((item) => item.exchange && item.securitySnapshotDate && item.securitySourceUrl?.includes("nasdaqtrader.com")),
  `${usShares.length} US company-type securities`
);
add(
  "metadata synchronized",
  metadata.counts.archetypes === EXPECTED_ARCHETYPE_COUNT
    && metadata.counts.companies === companies.length
    && metadata.counts.markets?.A === aShares.length,
  metadata.counts
);
add(
  "mixed-company SOTP",
  companies.filter((item) => (item.segments || []).length > 1).length >= 5,
  `${companies.filter((item) => (item.segments || []).length > 1).length} mixed profiles`
);
add(
  "healthcare differentiation",
  companies.some((item) => /恒瑞医药/u.test(item.name) && item.archetypeIds?.includes("maturepharma"))
    && companies.some((item) => /百济神州/u.test(item.name) && item.archetypeIds?.includes("innovativepharma"))
    && companies.some((item) => /药明康德/u.test(item.name) && item.archetypeIds?.includes("crocmo"))
    && companies.some((item) => /迈瑞医疗/u.test(item.name) && item.archetypeIds?.includes("meddevice")),
  "mature / innovative / CRO-CDMO / device"
);

const swLeaves = industryNodes.filter((item) => item.level === 3);
add(
  "all SW leaves mapped",
  swLeaves.every((leaf) => industryMappings.some((mapping) => mapping.industryId === leaf.id)),
  `${swLeaves.length} leaves`
);
const expansionMappingCoverage = expansionIndustryMappings.map((expected) => {
  const actual = industryMappings.find((item) => item.industryId === expected.industryId);
  return {
    industryId: expected.industryId,
    archetypeId: expected.archetypeIds[0],
    ok: Boolean(actual?.archetypeIds?.includes(expected.archetypeIds[0]))
  };
});
add(
  "22 SW expansion mappings",
  expansionIndustryMappings.length === 22
    && unique(expansionIndustryMappings.map((item) => item.industryId))
    && expansionMappingCoverage.every((item) => item.ok),
  {
    definitions: expansionIndustryMappings.length,
    covered: expansionMappingCoverage.filter((item) => item.ok).length,
    missingOrMismatched: expansionMappingCoverage.filter((item) => !item.ok)
  }
);
add("GICS snapshot", gics.length >= 160, gics.length);

const diagnosticV2 = !Array.isArray(diagnostics) && ["2.0", "2.1"].includes(diagnostics.schemaVersion);
const diagnosticPacks = Object.values(diagnostics.packs || {});
const diagnosticBoundaryPacks = Object.values(diagnostics.boundaryPacks || {});
const diagnosticQuestions = [
  ...(diagnostics.universal || []),
  ...diagnosticPacks.flatMap((pack) => pack.questions || []),
  ...diagnosticBoundaryPacks.flatMap((pack) => pack.questions || [])
];
const diagnosticQuestionIds = diagnosticQuestions.map((question) => question.id);
const routedArchetypes = archetypes.filter((item) => {
  const packId = diagnostics.archetypePacks?.[item.id];
  return Boolean(packId && diagnostics.packs?.[packId]);
});
const uncertainQuestions = diagnosticQuestions.filter((question) => question.options?.some((option) => (
  /不确定|不适用/u.test(option.label)
  && Object.keys(option.scores || {}).length === 0
)));
const overlays = Object.values(diagnostics.overlays || {});
const overlayIds = new Set(overlays.map((overlay) => overlay.id));
const scoredOverlayIds = diagnosticQuestions.flatMap((question) => (
  (question.options || []).flatMap((option) => Object.keys(option.overlayScores || {}))
));
const scoredOverlayIdSet = new Set(scoredOverlayIds);
const invalidOverlayScoreRefs = [...new Set(scoredOverlayIds.filter((id) => !overlayIds.has(id)))];
const invalidArchetypeScoreRefs = [...new Set(diagnosticQuestions.flatMap((question) => (
  (question.options || []).flatMap((option) => Object.keys(option.scores || {}))
)).filter((id) => !archetypeIds.includes(id)))];
const invalidOverlayRules = (diagnostics.overlayRules || []).filter((rule) => (
  !overlayIds.has(rule.overlayId)
  || rule.aggregation !== "sum_option_overlay_scores"
  || rule.baseArchetypeBehavior !== "augment_not_replace"
  || !Number.isFinite(Number(rule.threshold))
));
const knownPathLength = Number(diagnostics.policy?.packQuestionCount || 0);
const unknownPathLength = Number(diagnostics.policy?.universalCount || diagnostics.universal?.length || 0) + knownPathLength;
const liquorPackId = diagnostics.industryOverrides?.["SW-07-01"];
const liquorPack = diagnostics.packs?.[liquorPackId];
const medicalLeakPattern = /药品|临床|医疗|管线|患者|医院|器械|CRO|CDMO|Biotech/iu;
const expansionPackMetrics = expansionIds.map((id) => {
  const packId = diagnostics.archetypePacks?.[id];
  const pack = diagnostics.packs?.[packId];
  return {
    archetypeId: id,
    packId,
    questionCount: pack?.questions?.length || 0,
    scoresOwnArchetype: Boolean(pack?.questions?.every((question) => (
      question.options?.some((option) => Number(option.scores?.[id]) > 0)
    ))),
    ok: packId === id
      && pack?.id === id
      && pack?.questions?.length === 5
      && pack?.candidates?.includes(id)
      && pack.questions.every((question) => question.options?.some((option) => Number(option.scores?.[id]) > 0))
  };
});

add("diagnostic engine v2", diagnosticV2, diagnostics.schemaVersion || "legacy");
add("diagnostic paths are 5/9 base and at most 12 with boundary questions", knownPathLength === 5
  && unknownPathLength === 9
  && diagnostics.policy?.maxQuestions === 12
  && diagnostics.policy?.boundaryQuestionCount === 3
  && diagnostics.universal?.length === 4
  && diagnosticPacks.every((pack) => pack.questions?.length === 5), {
  knownIndustry: knownPathLength,
  unknownIndustry: unknownPathLength,
  maximumWithBoundary: diagnostics.policy?.maxQuestions,
  universalQuestions: diagnostics.universal?.length || 0,
  packLengths: [...new Set(diagnosticPacks.map((pack) => pack.questions?.length || 0))]
});
add(
  "135 unique diagnostic questions",
  diagnosticQuestions.length === EXPECTED_QUESTION_COUNT && unique(diagnosticQuestionIds),
  { count: diagnosticQuestions.length, uniqueIds: new Set(diagnosticQuestionIds).size, packs: diagnosticPacks.length, boundaryPacks: diagnosticBoundaryPacks.length }
);
add(
  "7 conditional boundary packs cover priority confusion families",
  diagnosticBoundaryPacks.length === 7
    && diagnosticBoundaryPacks.every((pack) => pack.questions?.length === 3)
    && diagnostics.boundaryRules?.length === 7
    && diagnostics.boundaryRules.every((rule) => diagnostics.boundaryPacks?.[rule.packId]
      && Number(rule.scoreRatio) === 0.8 && Number(rule.maxQuestions) === 3),
  {
    packs: diagnosticBoundaryPacks.map((pack) => ({ id: pack.id, candidates: pack.candidates, questions: pack.questions?.length || 0 })),
    rules: diagnostics.boundaryRules?.length || 0
  }
);
add(
  "all 40 archetypes routed",
  routedArchetypes.length === EXPECTED_ARCHETYPE_COUNT,
  `${routedArchetypes.length}/${archetypes.length}`
);
add(
  "uncertain option on every question",
  uncertainQuestions.length === diagnosticQuestions.length,
  `${uncertainQuestions.length}/${diagnosticQuestions.length}`
);
add(
  "8 non-exclusive diagnostic overlays",
  overlays.length === EXPECTED_OVERLAY_COUNT
    && unique(overlays.map((overlay) => overlay.id))
    && overlays.every((overlay) => overlay.nonExclusive === true && Number.isFinite(Number(overlay.threshold)))
    && (diagnostics.overlayRules || []).length === EXPECTED_OVERLAY_COUNT
    && invalidOverlayRules.length === 0
    && invalidOverlayScoreRefs.length === 0
    && overlays.every((overlay) => scoredOverlayIdSet.has(overlay.id)),
  {
    overlays: overlays.map((overlay) => overlay.id),
    rules: diagnostics.overlayRules?.length || 0,
    scoredOptions: diagnosticQuestions.filter((question) => question.options?.some((option) => Object.keys(option.overlayScores || {}).length > 0)).length,
    invalidRuleIds: invalidOverlayRules.map((rule) => rule.id),
    invalidScoreRefs: invalidOverlayScoreRefs,
    unscoredOverlays: overlays.filter((overlay) => !scoredOverlayIdSet.has(overlay.id)).map((overlay) => overlay.id)
  }
);
add("diagnostic score references", invalidArchetypeScoreRefs.length === 0, { invalidArchetypeScoreRefs });
add(
  "white-liquor questionnaire has no medical leakage",
  liquorPack?.id === "white_liquor"
    && liquorPack.questions?.length === 5
    && !medicalLeakPattern.test(JSON.stringify(liquorPack)),
  liquorPack?.label || "missing"
);
add(
  "M33-M40 independent diagnostic packs",
  expansionPackMetrics.every((item) => item.ok),
  expansionPackMetrics
);

const modelIds = models.map((item) => item.modelId);
const modelArchetypeIds = models.map((item) => item.archetypeId);
const expansionManifestMetrics = expansionIds.map((archetypeId) => {
  const expectedModelId = EXPANSION_MODELS[archetypeId];
  const model = models.find((item) => item.archetypeId === archetypeId);
  return {
    archetypeId,
    expectedModelId,
    actualModelId: model?.modelId || null,
    status: model?.status || null,
    requiredSheetsDeclared: REQUIRED_SHEETS.every((sheet) => model?.sheets?.includes(sheet)),
    ok: model?.modelId === expectedModelId
      && model.status === "validated-template"
      && model.version === "3.0.0"
      && /^[a-f0-9]{64}$/u.test(model.templateHash || "")
      && REQUIRED_SHEETS.every((sheet) => model.sheets?.includes(sheet))
  };
});
add(
  "40-model manifest",
  models.length === EXPECTED_ARCHETYPE_COUNT
    && unique(modelIds)
    && unique(modelArchetypeIds)
    && archetypeIds.every((id) => modelArchetypeIds.includes(id))
    && models.every((item) => REQUIRED_SHEETS.every((sheet) => item.sheets?.includes(sheet))),
  { count: models.length, uniqueModelIds: new Set(modelIds).size, uniqueArchetypeIds: new Set(modelArchetypeIds).size }
);
add(
  "M33-M40 manifest is validated-template v3",
  expansionManifestMetrics.every((item) => item.ok),
  expansionManifestMetrics
);
add(
  "all model statuses are validated-template",
  models.every((item) => item.status === "validated-template" && item.version === "3.0.0"),
  Object.fromEntries([...new Set(models.map((item) => item.status))].sort().map((status) => [
    status,
    models.filter((item) => item.status === status).length
  ]))
);

const readRange = (workbook, sheetName, address = "A1:Z200") => {
  const range = workbook.worksheets.getItem(sheetName).getRange(address);
  return {
    values: range.values || [],
    formulas: range.formulas || []
  };
};
const formulaCount = (matrix) => matrix.flat().filter((value) => typeof value === "string" && value.startsWith("=")).length;
const rangeText = (range) => [...range.values.flat(), ...range.formulas.flat()]
  .filter((value) => value !== null && value !== undefined && value !== "")
  .map(String)
  .join("\n")
  .toLocaleLowerCase("en-US");
const inspectWorkbook = async (item) => {
  const workbookPath = path.join(root, item.file);
  const base = {
    modelId: item.modelId,
    archetypeId: item.archetypeId,
    file: item.file,
    exists: await exists(workbookPath),
    ok: false
  };
  if (!base.exists) return { ...base, error: "workbook file is missing" };

  try {
    const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(workbookPath));
    const sheetInspection = await workbook.inspect({ kind: "sheet", include: "name", maxChars: 8000 });
    const sheetNames = parseNdjson(sheetInspection.ndjson)
      .filter((entry) => entry.kind === "sheet")
      .map((entry) => entry.name);
    const requiredSheets = [...new Set([...REQUIRED_SHEETS, ...(item.sheets || [])])];
    const missingSheets = requiredSheets.filter((sheet) => !sheetNames.includes(sheet));
    const errorInspection = await workbook.inspect({
      kind: "match",
      searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!",
      options: { useRegex: true, maxResults: 100 },
      summary: "formula errors"
    });
    const formulaErrors = parseNdjson(errorInspection.ndjson).filter((entry) => entry.kind !== "notice");

    let structure = null;
    if (Object.hasOwn(EXPANSION_MODELS, item.archetypeId) && missingSheets.length === 0) {
      const drivers = readRange(workbook, "Drivers");
      const forecast = readRange(workbook, "Forecast");
      const valuation = readRange(workbook, "Valuation");
      const combinedText = `${rangeText(drivers)}\n${rangeText(forecast)}`;
      const matchedTerms = EXPANSION_TERMS[item.archetypeId].filter((term) => (
        combinedText.includes(term.toLocaleLowerCase("en-US"))
      ));
      const forecastFormulaCount = formulaCount(forecast.formulas);
      const valuationFormulaCount = formulaCount(valuation.formulas);
      structure = {
        matchedTerms,
        matchedTermCount: matchedTerms.length,
        forecastFormulaCount,
        valuationFormulaCount,
        forecastFormulaMinimum: FORECAST_MIN_FORMULAS,
        valuationFormulaMinimum: VALUATION_MIN_FORMULAS,
        ok: matchedTerms.length >= 2
          && forecastFormulaCount >= FORECAST_MIN_FORMULAS
          && valuationFormulaCount >= VALUATION_MIN_FORMULAS
      };
    }

    return {
      ...base,
      sheetNames,
      missingSheets,
      requiredSheets: missingSheets.length === 0,
      formulaErrors,
      structure,
      ok: missingSheets.length === 0 && formulaErrors.length === 0 && (!structure || structure.ok)
    };
  } catch (error) {
    return { ...base, error: error instanceof Error ? error.message : String(error) };
  }
};

const mapWithConcurrency = async (items, concurrency, worker) => {
  const results = new Array(items.length);
  let cursor = 0;
  const run = async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run));
  return results;
};

const workbookResults = await mapWithConcurrency(models, 2, inspectWorkbook);
const expansionWorkbookResults = workbookResults.filter((item) => Object.hasOwn(EXPANSION_MODELS, item.archetypeId));
add(
  "40 workbooks reopen with required sheets and no formula errors",
  workbookResults.length === EXPECTED_ARCHETYPE_COUNT && workbookResults.every((item) => item.ok),
  {
    checked: workbookResults.length,
    passed: workbookResults.filter((item) => item.ok).length,
    failed: workbookResults.filter((item) => !item.ok).map((item) => ({
      modelId: item.modelId,
      error: item.error || null,
      missingSheets: item.missingSheets || [],
      formulaErrorCount: item.formulaErrors?.length || 0
    }))
  }
);
add(
  "M33-M40 industry-distinct workbook structures",
  expansionWorkbookResults.length === expansionIds.length
    && expansionWorkbookResults.every((item) => item.structure?.ok),
  expansionWorkbookResults.map((item) => ({
    modelId: item.modelId,
    archetypeId: item.archetypeId,
    exists: item.exists,
    matchedTerms: item.structure?.matchedTerms || [],
    matchedTermCount: item.structure?.matchedTermCount || 0,
    forecastFormulaCount: item.structure?.forecastFormulaCount || 0,
    valuationFormulaCount: item.structure?.valuationFormulaCount || 0,
    ok: item.structure?.ok || false
  }))
);

const launcherFiles = [
  "启动ValueGrid.cmd",
  "launcher/launch-valuegrid.ps1",
  "scripts/local-server.py"
];
const launcherFileStatus = Object.fromEntries(await Promise.all(launcherFiles.map(async (file) => [
  file,
  await exists(path.join(root, file))
])));
add("launcher files", Object.values(launcherFileStatus).every(Boolean), launcherFileStatus);

const appSource = await fs.readFile(path.join(root, "src/app.js"), "utf8");
const diagnosticBenchmarks = JSON.parse(await fs.readFile(path.join(root, "data/diagnostic-benchmarks-codex.json"), "utf8"));
const modelReviews = JSON.parse(await fs.readFile(path.join(root, "data/model-review-codex.json"), "utf8"));
const diagnosticReviewSignals = {
  clarityLabel: appSource.includes("匹配清晰度"),
  candidateRanking: appSource.includes("candidate-ranking"),
  missingInformation: appSource.includes("补充后可能改变判断"),
  manualCorrection: appSource.includes("diagnosticCorrectionForm") && appSource.includes("diagnosticReview"),
  preservesOriginalCandidates: appSource.includes("diagnosticCandidates"),
  nonStatisticalWarning: appSource.includes("非统计概率"),
  sotpUsesSegments: /const\s+isSotp\s*=\s*\(context\.company\?\.segments\?\.length\s*\|\|\s*0\)\s*>\s*1/u.test(appSource)
};
add(
  "diagnostic result is explainable and correctable",
  Object.values(diagnosticReviewSignals).every(Boolean),
  diagnosticReviewSignals
);
const diagnosticLearningSignals = {
  answerRevision: appSource.includes("editDiagnosticAnswer") && appSource.includes("reviseDiagnosticAnswer"),
  versionHistory: appSource.includes("versions") && appSource.includes("已修改"),
  counterfactuals: appSource.includes("diagnosticCounterfactuals") && appSource.includes("哪些答案变化会改变结论"),
  conditionalBoundaryRouting: appSource.includes("appendDiagnosticBoundary")
    && appSource.includes("diagnosticBoundaryPack")
    && appSource.includes("前两名候选分差较小"),
  threeQualityDimensions: ["匹配清晰度", "信息完整度", "证据可靠度"].every((label) => appSource.includes(label)),
  reviewDashboard: appSource.includes("diagnosticReviewView") && appSource.includes("系统/人工一致率"),
  researchWorkflow: appSource.includes("companyResearchWorkflow") && appSource.includes("完成情景")
};
add("diagnostic learning and review workflow", Object.values(diagnosticLearningSignals).every(Boolean), diagnosticLearningSignals);
add(
  "120 diagnostic benchmark cases",
  diagnosticBenchmarks.cases?.length === 120 && archetypes.every((archetype) => diagnosticBenchmarks.cases.filter((item) => item.archetypeId === archetype.id).length === 3),
  {
    count: diagnosticBenchmarks.cases?.length || 0,
    archetypes: new Set((diagnosticBenchmarks.cases || []).map((item) => item.archetypeId)).size,
    humanReviewed: (diagnosticBenchmarks.cases || []).filter((item) => item.reviewStatus === "human-reviewed-company").length
  }
);
add(
  "40-model validated-template register",
  modelReviews.models?.length === 40 && modelReviews.models.every((item) => item.level === "validated-template" && item.checks?.structureVerified && item.checks?.formulaScan && item.checks?.dependencyGraph && !item.checks?.historicalEvidence && !item.checks?.manualTieOut),
  { count: modelReviews.models?.length || 0, level: "validated-template", evidenceBoundaryPreserved: true }
);

const report = {
  generatedAt: new Date().toISOString(),
  schemaVersion: "3.0",
  expected: {
    archetypes: EXPECTED_ARCHETYPE_COUNT,
    models: EXPECTED_ARCHETYPE_COUNT,
    questions: EXPECTED_QUESTION_COUNT,
    overlays: EXPECTED_OVERLAY_COUNT,
    swExpansionMappings: 22,
    expansionModels: EXPANSION_MODELS,
    structuralThresholds: {
      matchedIndustryTerms: 2,
      forecastFormulas: FORECAST_MIN_FORMULAS,
      valuationFormulas: VALUATION_MIN_FORMULAS
    }
  },
  overall: checks.every((item) => item.status === "OK") ? "OK" : "FAIL",
  checks,
  workbookResults
};
const qaDir = path.join(root, "qa", "reports");
await fs.mkdir(qaDir, { recursive: true });
await fs.writeFile(path.join(qaDir, "verification-report-codex.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
await new Promise((resolve) => process.stdout.write(`${JSON.stringify(report, null, 2)}\n`, resolve));
process.exit(report.overall === "OK" ? 0 : 1);
