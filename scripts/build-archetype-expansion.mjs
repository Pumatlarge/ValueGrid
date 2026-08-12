import fs from "node:fs/promises";
import path from "node:path";
import {
  expansionArchetypes,
  expansionCompanyIndustryRules,
  expansionIndustryMappings,
  expansionMetadata,
  expansionModelDefinitions,
  isAutomaticCandidateSegment,
  isManuallyVerifiedCompany,
  remapExpansionCompanyCandidate
} from "./archetype-expansion-definition.mjs";

const root = path.resolve(import.meta.dirname, "..");
const dataDir = path.join(root, "data");

const readJson = async (name) => JSON.parse(await fs.readFile(path.join(dataDir, name), "utf8"));
const mergeBy = (current, additions, key) => {
  const additionMap = new Map(additions.map((item) => [item[key], item]));
  const merged = current.map((item) => additionMap.get(item[key]) ?? item);
  const known = new Set(current.map((item) => item[key]));
  for (const item of additions) if (!known.has(item[key])) merged.push(item);
  return merged;
};
const unique = (items) => new Set(items).size === items.length;
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};
const atomicWriteJson = async (name, value) => {
  const target = path.join(dataDir, name);
  const temp = `${target}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await fs.rename(temp, target);
};

const [
  currentArchetypes,
  currentPlaybooks,
  currentManifest,
  currentMappings,
  currentMetadata,
  companies,
  globalUniverse
] = await Promise.all([
  readJson("archetypes-codex.json"),
  readJson("playbooks-codex.json"),
  readJson("model-manifest-codex.json"),
  readJson("industry-mappings-codex.json"),
  readJson("metadata-codex.json"),
  readJson("companies-codex.json"),
  readJson("global-company-universe-manifest-codex.json")
]);

assert(Array.isArray(currentArchetypes), "archetypes-codex.json必须是数组");
assert(Array.isArray(currentPlaybooks), "playbooks-codex.json必须是数组");
assert(Array.isArray(currentManifest), "model-manifest-codex.json必须是数组");
assert(Array.isArray(currentMappings), "industry-mappings-codex.json必须是数组");
assert(Array.isArray(companies), "companies-codex.json必须是数组");

const marketCounts = companies.reduce((counts, company) => {
  counts[company.market] = (counts[company.market] ?? 0) + 1;
  return counts;
}, {});
assert(companies.length === globalUniverse.counts.companies, `公司库安全检查失败：应为${globalUniverse.counts.companies}，实际${companies.length}`);
assert(marketCounts["A股"] === globalUniverse.counts.markets.A, `A股公司安全检查失败：应为${globalUniverse.counts.markets.A}，实际${marketCounts["A股"] ?? 0}`);
assert(marketCounts["港股"] === globalUniverse.counts.markets.HK, `港股公司安全检查失败：应为${globalUniverse.counts.markets.HK}，实际${marketCounts["港股"] ?? 0}`);
assert(marketCounts["美股"] === globalUniverse.counts.markets.US, `美股公司安全检查失败：应为${globalUniverse.counts.markets.US}，实际${marketCounts["美股"] ?? 0}`);
const manualCompaniesBefore = companies.filter(isManuallyVerifiedCompany);
const manualCompaniesSnapshot = JSON.stringify(manualCompaniesBefore);

for (const item of expansionArchetypes) {
  assert(item.primary.length >= 1, `${item.id}缺少主方法`);
  assert(item.secondary.length >= 1, `${item.id}缺少辅助方法`);
  assert(item.crossCheck.length >= 1, `${item.id}缺少交叉验证方法`);
  assert(item.logic && item.avoid, `${item.id}缺少适用逻辑或禁用条件`);
  assert(item.drivers.length === 6, `${item.id}必须有6项经营驱动`);
  assert(item.dataRequired.length >= 4 && item.dataOptional.length >= 2, `${item.id}数据需求不完整`);
  assert(item.sensitivities.length >= 3, `${item.id}敏感性不完整`);
  assert(Object.keys(item.transactionScenarios).length === 4, `${item.id}交易场景不完整`);
  assert(item.learning.length === 4, `${item.id}四层学习不完整`);
}

const expansionPlaybooks = expansionArchetypes.map((item) => ({
  archetypeId: item.id,
  summary: item.logic,
  whyApplicable: item.logic,
  whyNot: item.avoid,
  methods: {
    primary: item.primary,
    secondary: item.secondary,
    crossCheck: item.crossCheck
  },
  drivers: item.drivers,
  dataRequired: item.dataRequired,
  dataOptional: item.dataOptional,
  sensitivities: item.sensitivities,
  transaction: item.transaction,
  transactionScenarios: item.transactionScenarios,
  learning: item.learning,
  source: {
    status: "方法论/教学假设",
    asOf: expansionMetadata.asOf,
    version: expansionMetadata.version
  }
}));

const archetypes = mergeBy(currentArchetypes, expansionArchetypes, "id");
const playbooks = mergeBy(currentPlaybooks, expansionPlaybooks, "archetypeId");
const manifest = mergeBy(currentManifest, expansionModelDefinitions, "modelId");
const mappings = mergeBy(currentMappings, expansionIndustryMappings, "industryId");
const candidateCounts = Object.fromEntries(expansionArchetypes.map((item) => [item.id, 0]));
const changedThisRun = Object.fromEntries(expansionArchetypes.map((item) => [item.id, 0]));
const segmentChangesThisRun = Object.fromEntries(expansionArchetypes.map((item) => [item.id, 0]));
const marketCandidateCounts = Object.fromEntries([...new Set(companies.map((company) => company.market))].map((market) => [
  market,
  Object.fromEntries(expansionArchetypes.map((item) => [item.id, 0]))
]));
const remappedCompanies = companies.map((company) => {
  const result = remapExpansionCompanyCandidate(company);
  if (!result.rule) return company;
  candidateCounts[result.rule.archetypeId] += 1;
  marketCandidateCounts[company.market][result.rule.archetypeId] += 1;
  if (result.changed) changedThisRun[result.rule.archetypeId] += 1;
  if (result.segmentChanged) segmentChangesThisRun[result.rule.archetypeId] += 1;
  return result.company;
});
const remappedMarketCounts = remappedCompanies.reduce((counts, company) => {
  counts[company.market] = (counts[company.market] ?? 0) + 1;
  return counts;
}, {});
const manualCompaniesAfter = remappedCompanies.filter(isManuallyVerifiedCompany);
assert(JSON.stringify(manualCompaniesAfter) === manualCompaniesSnapshot, "人工核验公司发生变化，已中止保存");
assert(remappedCompanies.length === companies.length, "公司映射不得增删记录");
assert(remappedMarketCounts["A股"] === globalUniverse.counts.markets.A && remappedMarketCounts["港股"] === globalUniverse.counts.markets.HK && remappedMarketCounts["美股"] === globalUniverse.counts.markets.US, "公司映射不得改变三地数量");
assert(expansionCompanyIndustryRules.every((rule) => expansionArchetypes.some((item) => item.id === rule.archetypeId)), "公司行业规则引用了未知原型");
const immutableCompanyView = (company, originalCompany) => {
  const copy = structuredClone(company);
  delete copy.archetypeIds;
  if (isAutomaticCandidateSegment(originalCompany)) delete copy.segments[0].archetypeId;
  return copy;
};
for (let index = 0; index < companies.length; index += 1) {
  assert(
    JSON.stringify(immutableCompanyView(companies[index], companies[index])) === JSON.stringify(immutableCompanyView(remappedCompanies[index], companies[index])),
    `${companies[index].id}发生候选原型字段之外的变化，已中止保存`
  );
}
const metadata = {
  ...currentMetadata,
  version: expansionMetadata.version,
  asOf: expansionMetadata.asOf,
  counts: {
    ...currentMetadata.counts,
    archetypes: archetypes.length,
    companies: companies.length,
    markets: {
      A: marketCounts["A股"],
      HK: marketCounts["港股"],
      US: marketCounts["美股"]
    },
    newArchetypeCompanyCandidates: candidateCounts,
    newArchetypeCandidatesByMarket: marketCandidateCounts
  },
  limitations: [...new Set([
    ...(currentMetadata.limitations ?? []),
    expansionMetadata.note,
    "M33–M40已通过重开、必需工作表、公式与行业结构检查，模型清单状态为screen-grade。"
  ])]
};

assert(archetypes.length === 40, `原型合并后应为40，实际${archetypes.length}`);
assert(unique(archetypes.map((item) => item.id)), "原型ID不唯一");
assert(playbooks.length === 40, `作战卡合并后应为40，实际${playbooks.length}`);
assert(unique(playbooks.map((item) => item.archetypeId)), "作战卡原型ID不唯一");
assert(manifest.length === 40, `模型清单合并后应为40，实际${manifest.length}`);
assert(unique(manifest.map((item) => item.modelId)), "模型ID不唯一");
assert(unique(manifest.map((item) => item.archetypeId)), "模型清单原型ID不唯一");
assert(currentMappings.length === mappings.length, "行业映射只能覆盖现有节点，不能新增或删除节点");
for (const expected of expansionIndustryMappings) {
  const actual = mappings.find((item) => item.industryId === expected.industryId);
  assert(actual?.archetypeIds?.[0] === expected.archetypeIds[0], `${expected.industryId}映射未正确覆盖`);
}
for (const expected of expansionModelDefinitions) {
  const actual = manifest.find((item) => item.modelId === expected.modelId);
  assert(actual?.archetypeId === expected.archetypeId, `${expected.modelId}模型编号未正确登记`);
}

await Promise.all([
  atomicWriteJson("archetypes-codex.json", archetypes),
  atomicWriteJson("playbooks-codex.json", playbooks),
  atomicWriteJson("model-manifest-codex.json", manifest),
  atomicWriteJson("industry-mappings-codex.json", mappings),
  atomicWriteJson("metadata-codex.json", metadata),
  atomicWriteJson("companies-codex.json", remappedCompanies)
]);

console.log(JSON.stringify({
  archetypes: archetypes.length,
  playbooks: playbooks.length,
  models: manifest.length,
  mappings: mappings.length,
  updatedMappings: expansionIndustryMappings.length,
  companies: companies.length,
  markets: metadata.counts.markets,
  modelRange: `${expansionModelDefinitions[0].modelId}-${expansionModelDefinitions.at(-1).modelId}`,
  companyCandidates: candidateCounts,
  changedThisRun,
  segmentChangesThisRun,
  candidatesByMarket: marketCandidateCounts,
  manualCompaniesPreserved: manualCompaniesBefore.length
}, null, 2));
