const files = {
  archetypes: "data/archetypes-codex.json",
  industries: "data/industry-nodes-codex.json",
  mappings: "data/industry-mappings-codex.json",
  companies: "data/companies-codex.json",
  rules: "data/diagnostic-rules-codex.json",
  playbooks: "data/playbooks-codex.json",
  models: "data/model-manifest-codex.json",
  metadata: "data/metadata-codex.json",
  gics: "data/gics-2025-codex.json",
  benchmarks: "data/diagnostic-benchmarks-codex.json",
  modelReviews: "data/model-review-codex.json",
};
const params = new URLSearchParams(location.search);
const state = {
  view: params.get("view") || "home",
  sector: null,
  query: "",
  category: "全部",
  mapStandard: params.get("standard") || "sw",
  diagnostic: null,
  workspaceTab: "list",
  editingCompanyId: null,
  selectedCompanyId: null,
  researchFilter: "",
  notice: "",
  importPreview: null,
  companyMarket: "all",
  companyBoard: "all",
  companyPage: 1,
  companyPageSize: 24,
  companyDirectoryOpen: false,
};
const emptyWorkspace = () => ({
  schemaVersion: "1.1",
  updatedAt: null,
  companies: [],
  evidence: [],
  valuationCases: [],
  diagnosticRuns: [],
  changes: [],
});
const data = { workspace: emptyWorkspace() };
const app = document.querySelector("#app");

async function load() {
  try {
    await window.ValueGridI18n?.ready;
    const healthResponse = await fetch("api/health", { cache: "no-store" });
    if (!healthResponse.ok) throw new Error("ValueGrid local service is unavailable");
    data.health = await healthResponse.json();
    const appVersion = document.querySelector("#appVersion");
    if (appVersion) appVersion.textContent = `v${data.health.version || "—"}`;
    for (const [k, url] of Object.entries(files)) {
      const r = await fetch(url);
      data[k] = r.ok
        ? await r.json()
        : k === "benchmarks"
          ? { cases: [] }
          : k === "modelReviews"
            ? { models: [] }
            : [];
    }
    const modelCount = document.querySelector("#marketModelCount");
    if (modelCount)
      modelCount.textContent = String(
        data.models.length || data.metadata?.counts?.archetypes || "—",
      );
    for (const [id, key] of [
      ["marketACount", "A"],
      ["marketHKCount", "HK"],
      ["marketUSCount", "US"],
    ]) {
      const node = document.querySelector(`#${id}`);
      if (node)
        node.textContent = Number(
          data.metadata?.counts?.markets?.[key] || 0,
        ).toLocaleString(
          window.ValueGridI18n?.lang === "en" ? "en-US" : "zh-CN",
        );
    }
    await loadWorkspace();
    if (params.get("company")) {
      startCompany(params.get("company"));
      return;
    }
    if (params.get("archetype")) {
      showResult([{ id: params.get("archetype"), score: 10 }], {
        source: "原型深链",
      });
      return;
    }
    if (params.has("diagnostic")) {
      startDiagnostic({ source: "未知公司" });
      return;
    }
    render();
  } catch (e) {
    app.innerHTML = `<div class="panel"><h2>数据加载失败</h2><p>请通过“启动ValueGrid.cmd”打开，不要直接双击 index.html。</p><pre>${escapeHtml(e.message)}</pre></div>`;
  }
}
async function loadWorkspace() {
  try {
    const r = await fetch("api/workspace", { cache: "no-store" });
    const payload = await r.json();
    data.workspace = payload.workspace || emptyWorkspace();
  } catch (e) {
    try {
      data.workspace =
        JSON.parse(
          localStorage.getItem("industry-valuation-workspace") || "",
        ) || emptyWorkspace();
    } catch {
      data.workspace = emptyWorkspace();
    }
    state.notice = "本地服务暂不可用，当前使用浏览器草稿；保存后可导出JSON。";
  }
}
const escapeHtml = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const arch = (id) => data.archetypes.find((x) => x.id === id);
const model = (id) => data.models.find((x) => x.archetypeId === id);
const playbook = (id) => data.playbooks.find((x) => x.archetypeId === id);
const mapping = (id) => data.mappings.find((x) => x.industryId === id);
const gicsArchetype = (node) => {
  const t = `${node?.name || ""} ${node?.sector || ""}`.toLowerCase();
  const rules = [
    [/life sciences tools|research services/, "crocmo"],
    [/pharmaceutical|biotechnology/, "innovativepharma"],
    [/health care equipment|medical device|health care supplies/, "meddevice"],
    [
      /health care providers|health care facilities|health care services/,
      "healthservice",
    ],
    [
      /hotels|restaurants|leisure facilities|casinos|cruise lines/,
      "hospitality",
    ],
    [/distributors|health care distributors|trading companies/, "distribution"],
    [
      /education services|human resource|professional services/,
      "educationservices",
    ],
    [
      /cargo ground transportation|passenger ground transportation|highways|railtracks|rail transportation/,
      "logisticsinfra",
    ],
    [
      /transaction.*payment processing|consumer finance|specialized finance/,
      "fintech",
    ],
    [/aerospace|defense/, "defense"],
    [
      /commodity chemicals|diversified chemicals|specialty chemicals|construction materials/,
      "processmaterials",
    ],
    [
      /oil.*refining|oil.*marketing|oil.*storage|oil.*transportation/,
      "midstreamrefining",
    ],
    [/banks|diversified financials/, "bank"],
    [/insurance/, "insurance"],
    [/capital markets|financial exchanges|broker/, "broker"],
    [/software|it services|interactive home entertainment/, "saas"],
    [
      /semiconductors|electronic equipment|technology hardware/,
      "semiconductor",
    ],
    [/automobiles|motorcycle|auto components/, "auto"],
    [/air freight|passenger airlines|airlines/, "airline"],
    [/marine|shipping/, "shipping"],
    [
      /electric utilities|gas utilities|water utilities|independent power/,
      "utility",
    ],
    [/renewable electricity|renewable/, "renewable"],
    [/telecommunication services|communication equipment|wireless/, "telecom"],
    [/real estate management|reit|real estate investment/, "reit"],
    [/real estate development|homebuilding/, "developer"],
    [/oil & gas/, "oilgas"],
    [/metals|mining|coal/, "mining"],
    [/media|interactive media|entertainment|movies|broadcasting/, "media"],
    [
      /retailing|consumer staples|beverages|food products|household products|apparel/,
      "brand",
    ],
    [/commercial services|construction|engineering/, "engineering"],
    [/machinery|industrial conglomerates/, "cyclical"],
  ];
  return (rules.find(([re]) => re.test(t)) || [null, "stable"])[1];
};
const uid = (prefix) =>
  `${prefix}-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
const now = () => new Date().toISOString();
const medicalTemplates = {
  maturepharma: {
    name: "成熟制药",
    fields: [
      "产品/区域销售",
      "患者或销量",
      "治疗价格",
      "市场份额",
      "专利剩余期",
      "毛利率",
      "销售费用率",
      "研发费用率",
    ],
  },
  innovativepharma: {
    name: "创新药",
    fields: [
      "管线/适应症",
      "临床阶段",
      "研发成功概率",
      "预计上市时点",
      "峰值销售",
      "专利/独占期",
      "里程碑付款",
      "区域权益",
    ],
  },
  biotech: {
    name: "未盈利Biotech",
    fields: [
      "核心管线",
      "临床阶段",
      "现金余额",
      "现金消耗",
      "现金跑道",
      "融资稀释",
      "关键里程碑",
      "失败情景",
    ],
  },
  crocmo: {
    name: "CRO/CDMO",
    fields: [
      "在手订单",
      "新增订单",
      "项目转化率",
      "产能",
      "利用率",
      "客户集中度",
      "项目阶段结构",
      "项目利润率",
    ],
  },
  meddevice: {
    name: "医疗器械",
    fields: [
      "新增装机",
      "累计装机",
      "耗材复购",
      "设备利用率",
      "设备/耗材价格",
      "集采/报销状态",
      "注册证",
      "研发投入",
    ],
  },
  healthservice: {
    name: "医疗服务",
    fields: [
      "床位/门店数",
      "利用率",
      "就诊量",
      "客单价",
      "成熟周期",
      "医生资源",
      "租赁成本",
      "医护成本率",
    ],
  },
};
const archetypeVisuals = {
  stable: "finance.jpg",
  brand: "retail.jpg",
  retail: "retail.jpg",
  saas: "digital.jpg",
  platform: "digital.jpg",
  media: "digital.jpg",
  semiconductor: "semiconductor.jpg",
  hardware: "semiconductor.jpg",
  cyclical: "manufacturing.jpg",
  engineering: "manufacturing.jpg",
  auto: "auto.jpg",
  airline: "airline.jpg",
  shipping: "logistics.jpg",
  utility: "energy.jpg",
  renewable: "renewable.jpg",
  telecom: "digital.jpg",
  bank: "finance.jpg",
  insurance: "finance.jpg",
  broker: "finance.jpg",
  assetmgmt: "finance.jpg",
  developer: "real-estate.jpg",
  reit: "real-estate.jpg",
  holding: "finance.jpg",
  mining: "mining.jpg",
  oilgas: "energy.jpg",
  maturepharma: "healthcare.jpg",
  innovativepharma: "biotech.jpg",
  biotech: "biotech.jpg",
  crocmo: "biotech.jpg",
  meddevice: "healthcare.jpg",
  healthservice: "healthcare.jpg",
  distressed: "real-estate.jpg",
  hospitality: "hospitality.jpg",
  distribution: "logistics.jpg",
  educationservices: "digital.jpg",
  logisticsinfra: "logistics.jpg",
  fintech: "digital.jpg",
  defense: "manufacturing.jpg",
  processmaterials: "manufacturing.jpg",
  midstreamrefining: "energy.jpg",
};
const archetypeVisual = (id) =>
  `assets/images/${archetypeVisuals[id] || "finance.jpg"}`;
function industryVisual(node, archetypeId, isGics = false) {
  const parentNode = isGics
      ? null
      : data.industries.find((x) => x.id === node?.parentId),
    parent = isGics ? node?.sector : parentNode?.name,
    label = `${parent || ""} ${node?.name || ""}`.toLowerCase();
  const leafRules = [
    [/服装家纺|apparel/, "apparel.jpg"],
    [/纺织制造|textile/, "textile.jpg"],
    [/饰品|jewelry/, "jewelry.jpg"],
    [/半导体|semiconductor/, "semiconductor.jpg"],
    [/航空机场|airlines?|airport/, "airline.jpg"],
    [/航运港口|物流|transportation|cargo|marine/, "logistics.jpg"],
    [/乘用车|商用车|汽车零部件|automobiles?/, "auto.jpg"],
    [/生物制品|biotech/, "biotech.jpg"],
    [/医疗器械|医疗服务|health care/, "healthcare.jpg"],
    [/光伏|风电|电池|renewable/, "renewable.jpg"],
    [/旅游|酒店餐饮|hotels?|restaurants?|leisure/, "hospitality.jpg"],
    [/房地产|房屋建设|real estate/, "real-estate.jpg"],
  ];
  const parentRules = [
    [/农林牧渔|agriculture|food products/, "agriculture.jpg"],
    [/基础化工|钢铁|有色金属|煤炭|materials|chemicals|metals/, "mining.jpg"],
    [
      /电子|计算机|传媒|通信|information technology|communication services/,
      "digital.jpg",
    ],
    [
      /家用电器|食品饮料|纺织服饰|轻工制造|商贸零售|美容护理|consumer staples|consumer discretionary/,
      "retail.jpg",
    ],
    [/医药生物|health care/, "healthcare.jpg"],
    [/公用事业|石油石化|energy|utilities/, "energy.jpg"],
    [/交通运输|industrials/, "logistics.jpg"],
    [/建筑材料|建筑装饰|real estate/, "real-estate.jpg"],
    [/社会服务|综合|hotels|restaurants|leisure/, "hospitality.jpg"],
    [/电力设备|环保|renewable/, "renewable.jpg"],
    [/国防军工|机械设备|aerospace|defense|capital goods/, "manufacturing.jpg"],
    [/银行|非银金融|financials/, "finance.jpg"],
    [/汽车|automobiles/, "auto.jpg"],
  ];
  const base = (parentRules.find(([pattern]) =>
      pattern.test(String(parent || "").toLowerCase()),
    ) || [null, archetypeVisuals[archetypeId] || "finance.jpg"])[1],
    visualPool = [
      "apparel.jpg",
      "textile.jpg",
      "jewelry.jpg",
      "agriculture.jpg",
      "mining.jpg",
      "digital.jpg",
      "retail.jpg",
      "healthcare.jpg",
      "energy.jpg",
      "logistics.jpg",
      "real-estate.jpg",
      "hospitality.jpg",
      "renewable.jpg",
      "manufacturing.jpg",
      "finance.jpg",
      "auto.jpg",
      "semiconductor.jpg",
      "airline.jpg",
      "biotech.jpg",
      "office.jpg",
      "office-team.jpg",
      "construction.jpg",
      "warehouse.jpg",
      "laboratory.jpg",
      "network.jpg",
      "food.jpg",
      "city.jpg",
    ];
  const siblings = isGics
      ? data.gics.filter((x) => x.sector === node?.sector)
      : data.industries.filter(
          (x) => x.level === 3 && x.parentId === node?.parentId,
        ),
    index = Math.max(
      0,
      siblings.findIndex((x) => x.id === node?.id),
    ),
    used = new Set();
  let selected = base;
  for (let i = 0; i <= index; i++) {
    const sibling = siblings[i],
      siblingLabel = `${parent || ""} ${sibling?.name || ""}`.toLowerCase(),
      preferred =
        (leafRules.find(([pattern]) => pattern.test(siblingLabel)) || [])[1] ||
        base,
      choices = [preferred, base, ...visualPool],
      choice =
        choices.find((image) => !used.has(image)) ||
        visualPool[i % visualPool.length];
    used.add(choice);
    selected = choice;
  }
  return `assets/images/${selected}`;
}
const userCompany = (id) =>
  (data.workspace.companies || []).find((x) => x.id === id);
const industryOptions = () => [
  ...data.industries
    .filter((x) => x.level === 3)
    .map((x) => ({
      id: x.id,
      name: `申万 · ${x.name}`,
      standard: "申万研究映射",
    })),
  ...data.gics.map((x) => ({
    id: x.id,
    name: `GICS · ${x.name}`,
    standard: "GICS",
  })),
];
function freshCompany(seed = {}) {
  const first = seed.segments?.[0] || {};
  return {
    id: seed.id || uid("USR"),
    name: seed.name || "",
    ticker: seed.ticker || "",
    market: seed.market || "A股",
    industryStandard: seed.industryStandard || "申万研究映射",
    industryNodeId: seed.industryNodeId || "",
    industryLabel: seed.industryLabel || "",
    lifecycle: seed.lifecycle || "待诊断",
    segments: seed.segments?.length
      ? structuredClone(seed.segments)
      : [
          {
            id: uid("SEG"),
            name: "主营业务",
            archetypeId: first.archetypeId || "",
            weight: first.weight || 1,
          },
        ],
    archetypeIds: seed.archetypeIds || [],
    diagnosticAnswers: seed.diagnosticAnswers || [],
    diagnosticCandidates: seed.diagnosticCandidates || [],
    diagnosticReview: seed.diagnosticReview || null,
    diagnosticQuality: seed.diagnosticQuality || null,
    valuationOverlays: seed.valuationOverlays || [],
    confidence: seed.confidence ?? null,
    status: seed.status || "待诊断",
    researchReviewedAt: seed.researchReviewedAt || null,
    sourceDate: seed.sourceDate || "",
    sourceType: seed.sourceType || "用户录入",
    templateData: seed.templateData || {},
    createdAt: seed.createdAt || now(),
    updatedAt: seed.updatedAt || now(),
  };
}
async function persistWorkspace(summary = "更新研究工作区") {
  data.workspace.updatedAt = now();
  data.workspace.changes = data.workspace.changes || [];
  data.workspace.changes.push({
    id: uid("CHG"),
    objectType: "workspace",
    objectId: "workspace",
    changedAt: now(),
    summary,
    fromVersion: data.workspace.changes.length,
    toVersion: data.workspace.changes.length + 1,
  });
  try {
    const r = await fetch("api/workspace", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data.workspace),
    });
    if (!r.ok) throw new Error("本地服务未响应");
    const payload = await r.json();
    data.workspace = payload.workspace || data.workspace;
    state.notice = "已保存到项目本地研究档案。";
  } catch (e) {
    localStorage.setItem(
      "industry-valuation-workspace",
      JSON.stringify(data.workspace),
    );
    state.notice = "本地接口不可用，已保存到浏览器草稿；请及时导出JSON备份。";
  }
}
function recordDiagnosticRun(
  company,
  diagnostic,
  finalArchetypeId,
  corrected = false,
) {
  data.workspace.diagnosticRuns = data.workspace.diagnosticRuns || [];
  let run =
    diagnostic.runId &&
    data.workspace.diagnosticRuns.find((x) => x.id === diagnostic.runId);
  if (!run) {
    run = {
      id: uid("RUN"),
      companyId: company.id,
      companyName: company.name,
      market: company.market,
      startedAt: diagnostic.startedAt || now(),
      createdAt: now(),
    };
    data.workspace.diagnosticRuns.push(run);
    diagnostic.runId = run.id;
  }
  Object.assign(run, {
    originalArchetypeId:
      diagnostic.candidates?.[0]?.id || diagnostic.ranked?.[0]?.id || null,
    finalArchetypeId,
    corrected,
    correctionReason: diagnostic.review?.reason || "",
    candidateIds: (diagnostic.candidates || []).map((x) => x.id),
    candidateScores: (diagnostic.candidates || []).map((x) => ({
      id: x.id,
      score: x.score,
    })),
    answers: structuredClone(diagnostic.answers || []),
    versions: structuredClone(diagnostic.versions || []),
    quality: { ...(diagnostic.quality || {}) },
    updatedAt: now(),
  });
}
function downloadFile(filename, content, type = "application/octet-stream") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
function downloadJson(filename, payload) {
  if (filename.toLowerCase().endsWith(".csv"))
    return downloadFile(filename, String(payload), "text/csv;charset=utf-8");
  downloadFile(
    filename,
    JSON.stringify(payload, null, 2),
    "application/json;charset=utf-8",
  );
}
function companyFromLibrary(c) {
  return freshCompany({
    name: c.name,
    ticker: c.ticker,
    market: c.market,
    industryLabel: c.industryLabel,
    industryStandard: "公司库初筛",
    lifecycle: c.lifecycle,
    segments: (c.segments || []).map((s) => ({ ...s, id: uid("SEG") })),
    archetypeIds: c.archetypeIds,
    sourceDate: c.sourceDate,
    sourceType: c.sourceType,
    status: "待补数据",
  });
}
async function saveResultCompany() {
  const diagnostic = state.diagnostic || {},
    source = diagnostic.context?.company;
  if (!source) return;
  const existing = (data.workspace.companies || []).find(
    (x) => x.ticker && x.ticker === source.ticker && x.market === source.market,
  );
  const applyDiagnostic = (company) => {
    company.diagnosticAnswers =
      diagnostic.answers || company.diagnosticAnswers || [];
    company.diagnosticCandidates = (
      diagnostic.candidates ||
      diagnostic.ranked ||
      []
    ).map((x) => ({ id: x.id, score: x.score }));
    company.diagnosticReview =
      diagnostic.review || company.diagnosticReview || null;
    company.diagnosticQuality = { ...(diagnostic.quality || {}) };
    company.valuationOverlays = (diagnostic.overlays || []).map((x) => x.id);
    company.archetypeIds = (diagnostic.ranked || [])
      .map((x) => x.id)
      .filter((id) => arch(id));
    company.confidence = diagnostic.clarity ?? company.confidence ?? null;
    company.updatedAt = now();
    recordDiagnosticRun(
      company,
      diagnostic,
      company.archetypeIds[0],
      Boolean(diagnostic.review),
    );
  };
  if (existing) {
    applyDiagnostic(existing);
    state.selectedCompanyId = existing.id;
    await persistWorkspace(`更新公司诊断：${existing.name}`);
  } else {
    const company = companyFromLibrary(source);
    applyDiagnostic(company);
    data.workspace.companies.unshift(company);
    state.selectedCompanyId = company.id;
    await persistWorkspace(`保存公司档案：${company.name}`);
  }
  state.workspaceTab = "detail";
  setView("company");
}
function setView(view) {
  state.view = view;
  window.scrollTo({ top: 0, behavior: "smooth" });
  render();
  if (view === "company") enhanceCompanyDossier();
}
document.addEventListener("click", (e) => {
  const nav = e.target.closest("[data-nav]");
  if (nav) {
    setView(nav.dataset.nav);
    return;
  }
  const sector = e.target.closest("[data-sector]");
  if (sector) {
    updateMapSector(sector.dataset.sector);
    return;
  }
  const industry = e.target.closest("[data-industry]");
  if (industry) {
    startIndustry(industry.dataset.industry);
    return;
  }
  const a = e.target.closest("[data-archetype]");
  if (a) {
    showResult([{ id: a.dataset.archetype, score: 10 }], {
      source: "原型浏览",
    });
    return;
  }
  const companyMarket = e.target.closest("[data-company-market]");
  if (companyMarket) {
    state.companyMarket = companyMarket.dataset.companyMarket;
    state.companyBoard = "all";
    state.companyPage = 1;
    state.companyDirectoryOpen = state.companyMarket !== "all";
    renderRepresentativeCompanies();
    renderCompanyMatches();
    return;
  }
  const companyBoard = e.target.closest("[data-company-board]");
  if (companyBoard) {
    state.companyBoard = companyBoard.dataset.companyBoard;
    state.companyPage = 1;
    renderRepresentativeCompanies();
    return;
  }
  const companyPage = e.target.closest("[data-company-page]");
  if (companyPage) {
    state.companyPage = Number(companyPage.dataset.companyPage) || 1;
    renderRepresentativeCompanies();
    document
      .querySelector("#companyUniverse")
      ?.scrollIntoView({ block: "start", behavior: "smooth" });
    return;
  }
  const companyDirectory = e.target.closest("[data-company-directory]");
  if (companyDirectory) {
    state.companyMarket =
      companyDirectory.dataset.companyDirectory ||
      (state.companyMarket !== "all" && state.companyMarket) ||
      "A股";
    state.companyBoard = "all";
    state.companyPage = 1;
    state.companyDirectoryOpen = true;
    renderRepresentativeCompanies();
    renderCompanyMatches();
    requestAnimationFrame(() =>
      document
        .querySelector("#companyUniverse")
        ?.scrollIntoView({ block: "start", behavior: "smooth" }),
    );
    return;
  }
  const c = e.target.closest("[data-company]");
  if (c) {
    startCompany(c.dataset.company);
    return;
  }
  const action = e.target.closest("[data-workspace-action]");
  if (action) {
    if (action.dataset.workspaceAction === "save-result-company") {
      saveResultCompany();
      return;
    }
    if (action.dataset.workspaceAction === "delete-company") {
      deleteCompanyProject(action.dataset.companyId || state.selectedCompanyId);
      return;
    }
    handleWorkspaceAction(action.dataset.workspaceAction, action);
    return;
  }
  const record = e.target.closest("[data-user-company]");
  if (record) {
    state.selectedCompanyId = record.dataset.userCompany;
    state.workspaceTab = "detail";
    setView("company");
    return;
  }
  const caseButton = e.target.closest("[data-case-archetype]");
  if (caseButton) {
    createValuationCase(caseButton.dataset.caseArchetype);
    return;
  }
  const answer = e.target.closest("[data-answer]");
  if (answer) {
    answerQuestion(Number(answer.dataset.answer));
    return;
  }
  const editAnswer = e.target.closest("[data-edit-answer]");
  if (editAnswer) {
    editDiagnosticAnswer(Number(editAnswer.dataset.editAnswer));
    return;
  }
  const reviseAnswer = e.target.closest("[data-revise-answer]");
  if (reviseAnswer) {
    reviseDiagnosticAnswer(Number(reviseAnswer.dataset.reviseAnswer));
    return;
  }
  const learning = e.target.closest("[data-learning]");
  if (learning) {
    const level = learning.dataset.learning;
    document
      .querySelectorAll("[data-learning]")
      .forEach((x) =>
        x.classList.toggle("active", x.dataset.learning === level),
      );
    document
      .querySelectorAll("[data-learning-panel]")
      .forEach((x) =>
        x.classList.toggle("active", x.dataset.learningPanel === level),
      );
    return;
  }
  const reset = e.target.closest("[data-reset]");
  if (reset) {
    state.diagnostic = null;
    setView("home");
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "companySearch") {
    state.query = e.target.value;
    renderCompanyMatches();
  }
  if (e.target.id === "mapSearch") {
    state.query = e.target.value;
    render();
  }
  if (e.target.id === "researchSearch") {
    state.researchFilter = e.target.value;
    render();
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "mapStandard") {
    state.mapStandard = e.target.value;
    state.sector = null;
    state.query = "";
    render();
  }
  if (e.target.id === "mapSectorSelect") {
    updateMapSector(e.target.value);
  }
  if (e.target.matches("[data-segment-archetype]")) {
    const form = document.querySelector("#companyForm");
    if (form) captureCompanyDraft(form);
    const row = e.target.closest(".workspace-segment");
    const i = Number(row?.dataset.segmentIndex);
    if (Number.isInteger(i) && state.workspaceDraft?.segments?.[i]) {
      state.workspaceDraft.segments[i].archetypeId = e.target.value;
      render();
    }
  }
});
document.addEventListener("submit", (e) => {
  if (e.target.matches("#companyForm")) {
    e.preventDefault();
    saveCompanyForm(e.target);
  }
  if (e.target.matches("#evidenceForm")) {
    e.preventDefault();
    saveEvidenceFormFixed(e.target);
  }
  if (e.target.matches("#diagnosticCorrectionForm")) {
    e.preventDefault();
    saveDiagnosticCorrection(e.target);
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "companyImportFile" && e.target.files?.[0])
    previewCompanyImport(e.target.files[0]);
});
document.addEventListener("change", (e) => {
  if (e.target.id === "workspaceJsonImport" && e.target.files?.[0]) {
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const payload = JSON.parse(reader.result);
        if (!payload || !Array.isArray(payload.companies))
          throw new Error("JSON缺少companies数组");
        data.workspace = { ...emptyWorkspace(), ...payload };
        await persistWorkspace("导入研究工作区JSON");
        state.workspaceTab = "list";
        render();
      } catch (err) {
        state.notice = `JSON导入失败：${err.message}`;
        render();
      }
    };
    reader.readAsText(e.target.files[0], "utf-8");
  }
});

function render() {
  document
    .querySelectorAll("[data-nav]")
    .forEach((x) => x.classList.toggle("active", x.dataset.nav === state.view));
  if (state.view === "home") {
    home();
    enhanceHomeCompanyDirectory();
    return;
  }
  if (state.view === "map") return mapView();
  if (state.view === "archetypes") return archetypesView();
  if (state.view === "models") return modelsView();
  if (state.view === "workspace") return workspaceView();
  if (state.view === "company") return companyWorkspaceView();
  if (state.view === "about") return aboutView();
  if (state.view === "diagnostic") return diagnosticView();
  if (state.view === "result") return resultView();
}
function home() {
  const m = data.metadata.counts;
  const marketCounts = m.markets || {
    A: data.companies.filter((x) => x.market === "A股").length,
    HK: data.companies.filter((x) => x.market === "港股").length,
    US: data.companies.filter((x) => x.market === "美股").length,
  };
  app.innerHTML = `<section class="hero"><div class="hero-content"><div class="eyebrow"><span></span>VALUATION INTELLIGENCE / 本地研究终端</div><h1>从行业判断到<br><em>可解释的估值模型</em></h1><p>识别商业模式、生命周期、资产结构与业务分部，匹配主辅方法、失效条件、关键驱动和对应Excel模型。</p><div class="hero-actions"><button class="hero-primary" data-nav="map">进入行业诊断 <b>→</b></button><button class="hero-secondary" data-company-directory="A股">浏览三地全量公司</button></div><div class="flow">${["识别", "诊断", "原型匹配", "方法决策", "Excel建模", "证据复盘"].map((x, i) => `<span><b>0${i + 1}</b>${x}</span>`).join("")}</div></div><aside class="hero-terminal"><div class="terminal-head"><span>MODEL ROUTING MONITOR</span><i>LIVE</i></div><div class="terminal-metric"><span>覆盖证券</span><strong>${m.companies.toLocaleString()}</strong><small>CN / HK / US</small></div><div class="terminal-grid"><div><span>A-SHARE</span><b>${marketCounts.A.toLocaleString()}</b></div><div><span>HK</span><b>${marketCounts.HK.toLocaleString()}</b></div><div><span>US</span><b>${marketCounts.US.toLocaleString()}</b></div><div><span>MODELS</span><b>${m.archetypes}</b></div></div><div class="terminal-rule"><span>METHOD</span><b>行业 × 商业模式 × 生命周期</b></div><div class="terminal-foot"><i></i>LOCAL DATA · NO PAID API</div></aside></section>
 <section class="entry-grid"><article class="entry-card"><div class="entry-card-index">01 / INDUSTRY</div><span class="tag">行业驱动入口</span><h2>我知道行业</h2><p>从申万研究分类或GICS子行业进入，再通过经营特征校正估值原型。</p><div class="search-row"><button class="primary" data-nav="map">选择行业</button><button class="secondary" data-nav="archetypes">查看${m.archetypes}类原型</button></div></article>
 <article class="entry-card company-entry"><div class="entry-card-index">02 / COMPANY</div><span class="tag">公司驱动入口</span><h2>我知道公司</h2><p>搜索A股、港股和美股全量公司型上市证券；自动初筛记录先完成动态诊断。</p><div class="search-row"><input id="companySearch" placeholder="公司名称 / 证券代码"><button class="primary" id="unknownCompany">诊断公司</button></div><div id="companyMatches"></div></article></section>
 <section class="stats"><div class="stat"><small>VALUATION ARCHETYPES</small><strong>${m.archetypes}</strong><span>估值原型与独立模型</span><i></i></div><div class="stat"><small>SECURITY UNIVERSE</small><strong>${m.companies.toLocaleString()}</strong><span>上市证券与研究记录</span><i></i></div><div class="stat"><small>SW INDUSTRY NODES</small><strong>${m.swNodes}</strong><span>申万研究映射节点</span><i></i></div><div class="stat"><small>GICS SUB-INDUSTRIES</small><strong>${data.gics.length || 163}</strong><span>GICS子行业快照</span><i></i></div></section>
 <div class="notice compliance-notice"><b>DATA BOUNDARY</b><span>公司库含${data.companies.length.toLocaleString()}个公司型上市证券记录：A股${marketCounts.A.toLocaleString()}、港股${marketCounts.HK.toLocaleString()}、美股${marketCounts.US.toLocaleString()}。已剔除ETF、权证、权利、优先股和债券；自动初筛只提供候选，低置信度公司必须先完成诊断并以最新披露复核。</span></div>`;
  document.querySelector("#unknownCompany").onclick = () =>
    startDiagnostic({ source: "未知公司" });
  renderCompanyMatches();
}
function renderCompanyMatches() {
  const box = document.querySelector("#companyMatches");
  if (!box) return;
  const q = (document.querySelector("#companySearch")?.value || "")
    .trim()
    .toLowerCase();
  if (!q) {
    box.innerHTML = "";
    return;
  }
  const numericQ = /^\d+$/.test(q) ? String(Number(q)) : null;
  const score = (x) => {
    const ticker = String(x.ticker || "").toLowerCase(),
      name = String(x.name || "").toLowerCase();
    let value =
      ticker === q || name === q
        ? 100
        : name.startsWith(q) || ticker.startsWith(q)
          ? 70
          : name.includes(q) || ticker.includes(q)
            ? 50
            : 0;
    if (numericQ && /^\d+$/.test(ticker) && String(Number(ticker)) === numericQ)
      value = Math.max(value, 90);
    if (String(x.verificationStatus || "").startsWith("人工核验")) value += 10;
    return value;
  };
  const hits = data.companies
    .filter(
      (x) =>
        `${x.ticker} ${x.name}`.toLowerCase().includes(q) ||
        (numericQ &&
          /^\d+$/.test(String(x.ticker || "")) &&
          String(Number(x.ticker)) === numericQ),
    )
    .map((x) => ({ x, score: score(x) }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        String(a.x.ticker).localeCompare(String(b.x.ticker)),
    )
    .slice(0, 12)
    .map((item) => item.x);
  box.innerHTML = hits.length
    ? `<div class="option-list company-search-results">${hits.map((x) => `<button class="option" data-company="${x.id}"><b>${escapeHtml(x.name)}</b> · ${escapeHtml(x.ticker)}<br><small>${escapeHtml([x.market, x.board, x.exchange].filter(Boolean).join(" · "))} · ${escapeHtml(companyQualityLabel(x))}${Number.isFinite(Number(x.mappingConfidence)) ? ` · 置信度 ${Number(x.mappingConfidence)}%` : ""}</small></button>`).join("")}</div>`
    : `<p class="empty">三地公司库未找到该名称或代码，可点击“诊断公司”建立未知公司诊断。</p>`;
}
function mapContext() {
  const isGics = state.mapStandard === "gics";
  const sectors = isGics
    ? [...new Set(data.gics.map((x) => x.sector))].map((x) => ({
        id: x,
        name: x,
      }))
    : data.industries.filter((x) => x.level === 1);
  if (!sectors.some((x) => x.id === state.sector))
    state.sector = sectors[0]?.id;
  const q = state.query.trim().toLowerCase();
  const leaves = isGics
    ? data.gics.filter(
        (x) =>
          x.sector === state.sector ||
          (q && `${x.name} ${x.sector}`.toLowerCase().includes(q)),
      )
    : data.industries.filter(
        (x) =>
          x.level === 3 &&
          (x.parentId === state.sector ||
            (q && x.name.toLowerCase().includes(q))),
      );
  return {
    isGics,
    sectors,
    leaves,
    current: sectors.find((x) => x.id === state.sector),
  };
}
function mapResultsMarkup(context) {
  const { isGics, leaves, current } = context;
  return `<div class="map-results-head"><div><h2>${isGics ? "GICS子行业" : "三级行业"}</h2><p>选择行业卡片进入商业模式与生命周期诊断。</p></div><span class="selection-hint">当前：${escapeHtml(current?.name || "未选择")}</span></div><div class="leaf-list">${
    leaves
      .map((x) => {
        const inferred = isGics
          ? gicsArchetype(x)
          : mapping(x.id)?.archetypeIds?.[0];
        const a = arch(inferred);
        return `<button class="leaf industry-visual-card" data-industry="${escapeHtml(x.id)}"><span class="leaf-visual" style="background-image:linear-gradient(120deg,rgba(0,27,68,.08),rgba(0,45,114,.72)),url('${industryVisual(x, inferred, isGics)}')"><i>${isGics ? "GICS" : "申万三级"}</i></span><span class="leaf-content"><b>${escapeHtml(x.name)}</b><small>初筛：${escapeHtml(a?.name || "待诊断")}</small><em>${escapeHtml(a?.primary?.[0] || "进入动态诊断")}<strong>→</strong></em></span></button>`;
      })
      .join("") || '<div class="empty">没有匹配行业</div>'
  }</div><p class="notice">${isGics ? "GICS 2025子行业快照来自官方方法论版本；当前估值原型为关键词初筛，仍需诊断确认。" : "申万研究映射为中文主入口；行业名称只做初筛，最终原型取决于商业模式与生命周期。"}</p>`;
}
function updateMapSector(id) {
  state.sector = id;
  const list = document.querySelector(".sector-list"),
    scrollTop = list?.scrollTop || 0;
  document
    .querySelectorAll("[data-sector]")
    .forEach((button) =>
      button.classList.toggle("active", button.dataset.sector === id),
    );
  const select = document.querySelector("#mapSectorSelect");
  if (select) select.value = id;
  const results = document.querySelector(".map-results");
  if (results) {
    results.innerHTML = mapResultsMarkup(mapContext());
    results.scrollTop = 0;
  }
  if (list) list.scrollTop = scrollTop;
}
function mapView() {
  const context = mapContext(),
    { isGics, sectors } = context;
  app.innerHTML = `<div class="section-head"><div><h1>行业地图</h1><p>先选分类标准和一级行业，再用商业模式与生命周期校正估值原型。</p></div><div class="filters"><select id="mapStandard"><option value="sw" ${!isGics ? "selected" : ""}>申万研究映射</option><option value="gics" ${isGics ? "selected" : ""}>GICS 2025</option></select><input id="mapSearch" value="${escapeHtml(state.query)}" placeholder="搜索${isGics ? "GICS子行业" : "三级行业"}"></div></div><div class="map-workspace"><aside class="panel sector-list"><label class="sector-select-label"><span>选择${isGics ? "GICS板块" : "一级行业"}</span><select id="mapSectorSelect" aria-label="选择${isGics ? "GICS板块" : "一级行业"}">${sectors.map((x) => `<option value="${escapeHtml(x.id)}" ${x.id === state.sector ? "selected" : ""}>${escapeHtml(x.name)}</option>`).join("")}</select></label><div class="sector-buttons"><div class="panel-label">选择${isGics ? "GICS板块" : "一级行业"}</div>${sectors.map((x) => `<button class="${x.id === state.sector ? "active" : ""}" data-sector="${escapeHtml(x.id)}">${escapeHtml(x.name)}</button>`).join("")}</div></aside><section class="panel map-results">${mapResultsMarkup(context)}</section></div>`;
}
function archetypesView() {
  const cats = ["全部", ...new Set(data.archetypes.map((x) => x.category))];
  app.innerHTML = `<div class="section-head"><div><h1>${data.archetypes.length}类估值原型</h1><p>每类都有对应行业视觉、独立经营驱动、估值逻辑与Excel模型。</p></div><div class="filters"><select id="categoryFilter">${cats.map((x) => `<option ${x === state.category ? "selected" : ""}>${x}</option>`).join("")}</select></div></div><div class="grid archetype-visual-grid">${data.archetypes
    .filter((x) => state.category === "全部" || x.category === state.category)
    .map(
      (x) =>
        `<article class="archetype-card archetype-visual-card" data-archetype="${x.id}"><div class="archetype-card-image" style="background-image:linear-gradient(180deg,rgba(0,27,68,.06),rgba(0,27,68,.82)),url('${archetypeVisual(x.id)}')"><span class="tag">${escapeHtml(x.category)}</span><b>${escapeHtml(x.name)}</b></div><div class="archetype-card-body"><div class="method">${escapeHtml(x.primary.join(" · "))}</div><p>${escapeHtml(x.logic)}</p><div class="kpis">${x.drivers
          .slice(0, 3)
          .map((k) => `<span>${escapeHtml(k)}</span>`)
          .join("")}</div></div></article>`,
    )
    .join("")}</div>`;
  document.querySelector("#categoryFilter").onchange = (e) => {
    state.category = e.target.value;
    const scrollY = window.scrollY;
    archetypesView();
    window.scrollTo({ top: scrollY });
  };
}
function modelsView() {
  const reviews = data.modelReviews?.models || [],
    definitions = data.modelReviews?.levelDefinitions || {},
    levelName = {
      "validated-template": "已验证模板",
      "research-grade": "研究可用版",
      "legacy-v2": "旧版公司副本",
    };
  app.innerHTML = `<div class="section-head"><div><h1>Excel模型库</h1><p>${data.models.length}套v3公式模型；模板验证与公司研究证据等级严格区分。</p></div></div><div class="model-level-legend">${Object.entries(
    definitions,
  )
    .map(
      ([id, text]) =>
        `<div><b>${levelName[id] || id}</b><span>${escapeHtml(text)}</span></div>`,
    )
    .join(
      "",
    )}</div><div class="panel model-table-wrap"><table><thead><tr><th>编号</th><th>估值原型</th><th>首选方法</th><th>核心驱动</th><th>质量等级</th><th></th></tr></thead><tbody>${data.models
    .map((m) => {
      const a = arch(m.archetypeId),
        review = reviews.find((x) => x.archetypeId === m.archetypeId),
        level = review?.level || m.status || "validated-template";
      return `<tr><td>${m.modelId}</td><td>${a.name}</td><td>${a.primary.join(" / ")}</td><td>${a.drivers.slice(0, 3).join("、")}</td><td><span class="tag model-level ${level}">${levelName[level] || level}</span></td><td><a class="archive-link" href="${encodeURI(m.file)}">打开模型</a></td></tr>`;
    })
    .join("")}</tbody></table></div>`;
}
function startIndustry(id) {
  const m = mapping(id);
  const industry = data.industries.find((x) => x.id === id);
  if (industry)
    return startDiagnostic({
      source: "申万行业",
      industry,
      seed: m?.archetypeIds || [],
    });
  const gics = data.gics.find((x) => x.id === id);
  if (gics)
    return startDiagnostic({
      source: "GICS行业",
      industry: gics,
      seed: [gicsArchetype(gics)],
    });
}
function startCompany(id) {
  const c = data.companies.find((x) => x.id === id);
  if (!c) return;
  const ids = (c.archetypeIds || []).filter((id) => arch(id));
  const needsDiagnostic =
    Number(c.mappingConfidence ?? 100) < 60 ||
    c.mappingStatus === "自动初筛" ||
    c.classificationStatus === "行业待补充" ||
    !ids.length;
  if (needsDiagnostic)
    return startDiagnostic({
      source: "全市场公司自动初筛",
      company: c,
      seed: ids,
    });
  const scores = Object.fromEntries(ids.map((x) => [x, 8]));
  if ((c.segments || []).length > 1)
    return showResult(
      Object.entries(scores).map(([id, score]) => ({ id, score })),
      { source: "公司分部", company: c },
    );
  showResult(
    Object.entries(scores).map(([id, score]) => ({ id, score })),
    { source: "公司库", company: c },
  );
}
const diagnosticEngine = () =>
  Array.isArray(data.rules)
    ? {
        schemaVersion: "1.0",
        universal: data.rules,
        packs: {
          legacy: { id: "legacy", label: "通用诊断", questions: data.rules },
        },
        boundaryPacks: {},
        boundaryRules: [],
        archetypePacks: {},
        industryOverrides: {},
        policy: {
          minQuestions: 5,
          maxQuestions: data.rules.length,
          universalCount: data.rules.length,
          packQuestionCount: 0,
          boundaryQuestionCount: 0,
        },
      }
    : data.rules;
const rankedScores = (scores) =>
  Object.entries(scores)
    .filter(([id]) => arch(id))
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score);
function hasReliableDiagnosticSeed(context) {
  if (context.industry) return true;
  if (context.source === "研究档案重新诊断")
    return (context.seed || []).length > 0;
  if (context.company)
    return (
      context.company.mappingStatus !== "自动初筛" &&
      context.company.classificationStatus !== "行业待补充" &&
      Number(context.company.mappingConfidence ?? 100) >= 60 &&
      (context.seed || []).length > 0
    );
  return false;
}
function diagnosticPackId(context, scores = {}) {
  const engine = diagnosticEngine();
  const override =
    context.industry?.id && engine.industryOverrides?.[context.industry.id];
  if (override) return override;
  const seeded = (context.seed || []).find((id) => engine.archetypePacks?.[id]);
  if (seeded) return engine.archetypePacks[seeded];
  const top = rankedScores(scores)[0]?.id;
  return engine.archetypePacks?.[top] || "stable";
}
function diagnosticBoundaryPack(scores = {}) {
  const engine = diagnosticEngine(),
    ranked = rankedScores(scores),
    top = ranked[0],
    second = ranked[1];
  if (!top || !second || Number(top.score) <= 0) return null;
  const defaultRatio = Number(engine.policy?.boundaryScoreRatio || 0.8),
    rules = engine.boundaryRules || [];
  return (
    rules.find((rule) => {
      const ratio = Number(second.score) / Number(top.score),
        threshold = Number(rule.scoreRatio || defaultRatio);
      return (
        ratio >= threshold &&
        rule.candidates?.includes(top.id) &&
        rule.candidates?.includes(second.id) &&
        engine.boundaryPacks?.[rule.packId]
      );
    }) || null
  );
}
function appendDiagnosticBoundary(d) {
  const engine = diagnosticEngine();
  if (d.stage === "boundary" || d.boundaryEvaluated) return false;
  d.boundaryEvaluated = true;
  const rule = diagnosticBoundaryPack(d.scores);
  if (!rule) return false;
  const pack = engine.boundaryPacks?.[rule.packId],
    remaining = Math.max(
      0,
      Number(engine.policy?.maxQuestions || 12) - d.questions.length,
    ),
    limit = Math.min(
      Number(rule.maxQuestions || engine.policy?.boundaryQuestionCount || 3),
      remaining,
    );
  if (!pack?.questions?.length || limit <= 0) return false;
  d.boundaryPackId = pack.id;
  d.stage = "boundary";
  d.questions.push(...pack.questions.slice(0, limit));
  d.expectedTotal = d.questions.length;
  return true;
}
function overlayDefinitions() {
  const raw = diagnosticEngine().overlays || {};
  return Array.isArray(raw) ? raw : Object.values(raw);
}
function resolveDiagnosticOverlays(scores = {}, context = {}, ranked = []) {
  const totals = { ...scores };
  if ((context.company?.segments || []).length > 1)
    totals.conglomerate = Math.max(totals.conglomerate || 0, 3);
  const lifecycle = String(context.company?.lifecycle || "");
  if (/未盈利|临床前|临床期|商业化前/.test(lifecycle))
    totals.pre_revenue = Math.max(totals.pre_revenue || 0, 3);
  if (/困境|扭亏|重组|流动性/.test(lifecycle))
    totals.distressed = Math.max(totals.distressed || 0, 3);
  return overlayDefinitions()
    .filter((item) => (totals[item.id] || 0) >= (item.threshold ?? 3))
    .map((item) => ({ ...item, score: totals[item.id] }));
}
function overlayImpactText(item = {}) {
  const impact = item.methodImpact;
  if (typeof impact === "string") return impact;
  if (!impact) return "需单独校正方法";
  const primary = (impact.primary || []).join(" / "),
    required = (impact.required || []).join("、"),
    avoid = (impact.avoidAsPrimary || []).join(" / ");
  return (
    [
      primary && `主方法：${primary}`,
      required && `补充：${required}`,
      avoid && `避免单独使用：${avoid}`,
    ]
      .filter(Boolean)
      .join("；") || "需单独校正方法"
  );
}
function startDiagnostic(context = {}) {
  const engine = diagnosticEngine(),
    reliable = hasReliableDiagnosticSeed(context),
    scores = {};
  (context.seed || []).forEach(
    (id) => (scores[id] = (scores[id] || 0) + (reliable ? 3 : 1)),
  );
  const packId = reliable ? diagnosticPackId(context, scores) : null;
  const pack = packId && engine.packs?.[packId];
  const questions =
    reliable && pack ? [...pack.questions] : [...(engine.universal || [])];
  const fallbackQuestions = questions.length
    ? questions
    : [...(engine.packs?.stable?.questions || [])];
  state.diagnostic = {
    context,
    index: 0,
    scores,
    baseScores: { ...scores },
    overlayScores: {},
    answers: [],
    questions: fallbackQuestions,
    stage: reliable ? "pack" : "universal",
    packId: packId || null,
    expectedTotal: reliable
      ? fallbackQuestions.length
      : fallbackQuestions.length + (engine.policy?.packQuestionCount || 5),
    missing: [],
    versions: [],
    startedAt: now(),
  };
  setView("diagnostic");
}
function diagnosticView() {
  const d = state.diagnostic;
  if (!d) return setView("home");
  const engine = diagnosticEngine(),
    editing = Number.isInteger(d.editingIndex),
    q = editing ? d.questions[d.editingIndex] : d.questions[d.index];
  if (!q) return setView("home");
  const packLabel = editing
    ? "修改历史答案"
    : d.stage === "universal"
      ? "通用分流"
      : d.stage === "boundary"
        ? engine.boundaryPacks?.[d.boundaryPackId]?.label || "候选边界辨析"
        : engine.packs?.[d.packId]?.label || "原型家族复核";
  const pct = editing ? 100 : Math.round((d.index / d.expectedTotal) * 100),
    packHelp = editing
      ? "修改答案后会重新计算专业题组和边界题；不再适用的旧答案会被移除。"
      : d.stage === "universal"
        ? "先判断商业模式与价值来源，随后自动进入最相关的专业题组。"
        : d.stage === "boundary"
          ? "前两名候选分差较小；以下问题只用于辨析两种建模逻辑，答完即结束。"
          : "当前问题只围绕该行业或估值原型的关键经营变量。";
  app.innerHTML = `<div class="diagnostic"><div class="section-head"><div><span class="tag">${editing ? "诊断复算" : d.stage === "boundary" ? "边界辨析" : "动态诊断"}</span><h1>${escapeHtml(d.context.industry?.name || d.context.company?.name || "未知公司")}</h1><p>${editing ? `修改第 ${d.editingIndex + 1} 题后，系统将重新计算候选并保留前后版本。` : `第 ${d.index + 1} / ${d.expectedTotal} 题 · 根据回答匹配相关题组，不再套用固定问卷`}</p></div></div><div class="diagnostic-pack"><b>${escapeHtml(packLabel)}</b><span>${packHelp}</span></div><div class="progress"><span style="width:${pct}%"></span></div><section class="question"><span class="question-purpose">${escapeHtml(q.purpose || "经营特征判断")}</span><h2>${escapeHtml(q.text)}</h2><div class="option-list">${q.options.map((o, i) => `<button class="option ${editing && d.answers[d.editingIndex]?.optionIndex === i ? "selected" : ""}" ${editing ? `data-revise-answer="${i}"` : `data-answer="${i}"`}><b>${escapeHtml(o.label)}</b>${o.note ? `<small class="option-note">${escapeHtml(o.note)}</small>` : ""}</button>`).join("")}</div><button class="secondary" ${editing ? `data-nav="result"` : `data-reset`}>${editing ? "取消修改" : "退出诊断"}</button></section></div>`;
}
function answerQuestion(i) {
  const d = state.diagnostic,
    engine = diagnosticEngine(),
    q = d.questions[d.index],
    o = q?.options?.[i];
  if (!q || !o) return;
  const scores = o.scores || {};
  for (const [id, score] of Object.entries(scores))
    d.scores[id] = (d.scores[id] || 0) + score;
  for (const [id, score] of Object.entries(o.overlayScores || {}))
    d.overlayScores[id] = (d.overlayScores[id] || 0) + score;
  const needsInfo =
    !Object.keys(scores).length && !Object.keys(o.overlayScores || {}).length;
  d.answers.push({
    questionId: q.id,
    question: q.text,
    answer: o.label,
    optionIndex: i,
    purpose: q.purpose || "",
    needsInfo,
    contributions: Object.entries(scores)
      .map(([id, score]) => ({ id, score }))
      .filter((x) => arch(x.id)),
  });
  if (needsInfo) d.missing.push(q.text);
  d.index++;
  if (d.stage === "universal" && d.index >= d.questions.length) {
    if (!rankedScores(d.scores).length) d.scores.stable = 1;
    const packId = diagnosticPackId(d.context, d.scores),
      pack = engine.packs?.[packId] || engine.packs?.stable;
    if (pack?.questions?.length) {
      d.packId = pack.id;
      d.stage = "pack";
      d.questions.push(...pack.questions);
      d.expectedTotal = d.questions.length;
      return render();
    }
  }
  if (d.index >= d.questions.length) {
    if (appendDiagnosticBoundary(d)) return render();
    const ranked = rankedScores(d.scores);
    if (!ranked.length) ranked.push({ id: "stable", score: 1 });
    const selected = ranked.slice(
      0,
      ranked[1] && ranked[1].score >= ranked[0].score * 0.7 ? 2 : 1,
    );
    showResult(
      selected,
      d.context,
      d.answers,
      resolveDiagnosticOverlays(d.overlayScores, d.context, selected),
      {
        candidates: ranked.slice(0, 4),
        missing: d.missing || [],
        questionCount: d.questions.length,
        questions: d.questions,
        scoreMap: d.scores,
        baseScores: d.baseScores,
        versions: d.versions || [],
        startedAt: d.startedAt,
      },
    );
    return;
  }
  render();
}
function editDiagnosticAnswer(index) {
  const d = state.diagnostic;
  if (!d?.questions?.[index] || !d.answers?.[index]) return;
  d.editingIndex = index;
  setView("diagnostic");
}
function scoreDiagnosticAnswers(baseScores, questions, answers) {
  const scores = { ...(baseScores || {}) },
    overlayScores = {},
    normalized = [];
  for (const answer of answers) {
    const question = questions.find((item) => item.id === answer.questionId),
      option = question?.options?.[answer.optionIndex];
    if (!question || !option) continue;
    Object.entries(option.scores || {}).forEach(
      ([id, value]) => (scores[id] = (scores[id] || 0) + value),
    );
    Object.entries(option.overlayScores || {}).forEach(
      ([id, value]) => (overlayScores[id] = (overlayScores[id] || 0) + value),
    );
    const needsInfo =
      !Object.keys(option.scores || {}).length &&
      !Object.keys(option.overlayScores || {}).length;
    normalized.push({
      questionId: question.id,
      question: question.text,
      answer: option.label,
      optionIndex: answer.optionIndex,
      purpose: question.purpose || "",
      needsInfo,
      contributions: Object.entries(option.scores || {})
        .map(([id, score]) => ({ id, score }))
        .filter((x) => arch(x.id)),
    });
  }
  return { scores, overlayScores, answers: normalized };
}
function reviseDiagnosticAnswer(optionIndex) {
  const d = state.diagnostic,
    index = d?.editingIndex,
    q = d?.questions?.[index],
    option = q?.options?.[optionIndex];
  if (!q || !option) return;
  const before = {
    at: now(),
    primaryId: d.ranked?.[0]?.id || null,
    answers: structuredClone(d.answers || []),
  };
  const answerMap = new Map(
    (d.answers || []).map((item) => [item.questionId, { ...item }]),
  );
  answerMap.set(q.id, { questionId: q.id, optionIndex });
  const engine = diagnosticEngine(),
    reliable = hasReliableDiagnosticSeed(d.context),
    universal = engine.universal || [];
  let questions;
  if (reliable) {
    const packId = diagnosticPackId(d.context, d.baseScores || {}),
      pack = engine.packs?.[packId] || engine.packs?.stable;
    questions = [...(pack?.questions || [])];
    d.packId = pack?.id || packId;
  } else {
    const universalAnswers = universal
        .map((item) => answerMap.get(item.id))
        .filter(Boolean),
      pre = scoreDiagnosticAnswers(d.baseScores, universal, universalAnswers),
      packId = diagnosticPackId(d.context, pre.scores),
      pack = engine.packs?.[packId] || engine.packs?.stable;
    questions = [...universal, ...(pack?.questions || [])];
    d.packId = pack?.id || packId;
  }
  const baseAnswers = questions
      .map((item) => answerMap.get(item.id))
      .filter(Boolean),
    baseScored = scoreDiagnosticAnswers(d.baseScores, questions, baseAnswers),
    boundaryRule = diagnosticBoundaryPack(baseScored.scores),
    boundaryPack = boundaryRule && engine.boundaryPacks?.[boundaryRule.packId],
    remaining = Math.max(
      0,
      Number(engine.policy?.maxQuestions || 12) - questions.length,
    ),
    boundaryLimit = Math.min(
      Number(
        boundaryRule?.maxQuestions || engine.policy?.boundaryQuestionCount || 3,
      ),
      remaining,
    );
  if (boundaryPack?.questions?.length && boundaryLimit > 0) {
    questions.push(...boundaryPack.questions.slice(0, boundaryLimit));
    d.boundaryPackId = boundaryPack.id;
    d.stage = "boundary";
  } else {
    d.boundaryPackId = null;
    d.stage = "pack";
  }
  const retained = questions
      .map((item) => answerMap.get(item.id))
      .filter(Boolean),
    scored = scoreDiagnosticAnswers(d.baseScores, questions, retained);
  d.questions = questions;
  d.answers = scored.answers;
  d.scores = scored.scores;
  d.overlayScores = scored.overlayScores;
  d.expectedTotal = questions.length;
  d.boundaryEvaluated = true;
  d.missing = scored.answers
    .filter((item) => item.needsInfo)
    .map((item) => item.question);
  d.index = retained.length;
  d.editingIndex = null;
  d.versions = [...(d.versions || []), before];
  if (retained.length < questions.length) {
    state.notice =
      d.stage === "boundary"
        ? "候选边界已变化，请补答新的辨析题。"
        : "专业题组已重新路由，请补答尚未完成的问题。";
    return setView("diagnostic");
  }
  const ranked = rankedScores(d.scores);
  if (!ranked.length) ranked.push({ id: "stable", score: 1 });
  const selected = ranked.slice(
    0,
    ranked[1] && ranked[1].score >= ranked[0].score * 0.7 ? 2 : 1,
  );
  showResult(
    selected,
    d.context,
    d.answers,
    resolveDiagnosticOverlays(d.overlayScores, d.context, selected),
    {
      candidates: ranked.slice(0, 4),
      missing: d.missing,
      questionCount: questions.length,
      questions,
      scoreMap: d.scores,
      baseScores: d.baseScores,
      versions: d.versions,
      startedAt: d.startedAt,
    },
  );
}
function diagnosticClarity(candidates = [], answers = []) {
  const top = Number(candidates[0]?.score) || 0,
    second = Number(candidates[1]?.score) || 0;
  if (!top) return 0;
  const gap = Math.max(0, Math.min(1, (top - second) / top));
  const completeness = answers.length
    ? answers.filter((x) => !x.needsInfo).length / answers.length
    : 1;
  return Math.max(
    35,
    Math.min(95, Math.round(35 + 50 * gap + 10 * completeness)),
  );
}
function clarityLabel(value) {
  if (value >= 75) return "较清晰";
  if (value >= 55) return "存在竞争候选";
  return "边界模糊";
}
function diagnosticQuality(
  context,
  answers = [],
  questionCount = 0,
  clarity = 0,
) {
  const answered = answers.filter((x) => !x.needsInfo).length;
  let completeness = questionCount
    ? Math.round((answered / questionCount) * 75)
    : 35;
  const company = context.company;
  const profileFields = [
    company?.industryLabel,
    company?.lifecycle,
    company?.segments?.length,
  ].filter(Boolean).length;
  completeness = Math.min(100, completeness + profileFields * 8);
  let evidenceReliability = 15;
  const workspaceCompany =
    company &&
    (data.workspace.companies || []).find(
      (x) =>
        x.id === company.id ||
        (x.ticker &&
          x.ticker === company.ticker &&
          x.market === company.market),
    );
  const evidence = workspaceCompany
    ? (data.workspace.evidence || []).filter(
        (x) => x.companyId === workspaceCompany.id,
      )
    : [];
  if (evidence.length) {
    const typeWeight = {
      事实: 18,
      管理层指引: 15,
      市场预期: 12,
      内部假设: 6,
      公式推导: 8,
    };
    evidenceReliability = Math.min(
      95,
      20 +
        evidence.reduce(
          (sum, item) =>
            sum + (typeWeight[item.type] || 6) + (item.verified ? 8 : 0),
          0,
        ),
    );
  } else if (String(company?.verificationStatus || "").startsWith("人工核验"))
    evidenceReliability = 60;
  else if (company) evidenceReliability = 30;
  return { clarity, completeness, evidenceReliability };
}
function qualityLabel(value) {
  if (value >= 75) return "高";
  if (value >= 50) return "中";
  return "低";
}
function diagnosticCounterfactuals(d) {
  const questions = d.questions || [],
    answers = d.answers || [],
    baseline = { ...(d.scoreMap || {}) },
    baselineId = d.candidates?.[0]?.id || d.ranked?.[0]?.id;
  const results = [];
  answers.forEach((answer, index) => {
    const question = questions.find((item) => item.id === answer.questionId),
      current = question?.options?.[answer.optionIndex];
    if (!question || !current) return;
    for (
      let optionIndex = 0;
      optionIndex < question.options.length;
      optionIndex++
    ) {
      if (optionIndex === answer.optionIndex) continue;
      const option = question.options[optionIndex],
        scores = { ...baseline };
      Object.entries(current.scores || {}).forEach(
        ([id, value]) => (scores[id] = (scores[id] || 0) - value),
      );
      Object.entries(option.scores || {}).forEach(
        ([id, value]) => (scores[id] = (scores[id] || 0) + value),
      );
      const winner = Object.entries(scores)
        .filter(([id]) => arch(id))
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
      if (winner && winner !== baselineId) {
        results.push({
          answerIndex: index,
          question: question.text,
          from: current.label,
          to: option.label,
          winnerId: winner,
        });
        break;
      }
    }
  });
  return results.slice(0, 4);
}
function showResult(
  ranked,
  context = {},
  answers = [],
  overlays = null,
  analysis = {},
) {
  const resolvedOverlays =
    overlays || resolveDiagnosticOverlays({}, context, ranked);
  const candidates = (analysis.candidates || ranked || []).filter((x) =>
    arch(x.id),
  );
  state.diagnostic = {
    ranked,
    context,
    answers,
    overlays: resolvedOverlays,
    candidates,
    missing: analysis.missing || [],
    questionCount: analysis.questionCount || answers.length,
    questions: analysis.questions || [],
    scoreMap:
      analysis.scoreMap ||
      Object.fromEntries(candidates.map((x) => [x.id, x.score])),
    baseScores: analysis.baseScores || {},
    versions: analysis.versions || [],
    startedAt: analysis.startedAt || now(),
    review: analysis.review || null,
  };
  state.diagnostic.clarity = diagnosticClarity(candidates, answers);
  state.diagnostic.quality = diagnosticQuality(
    context,
    answers,
    state.diagnostic.questionCount,
    state.diagnostic.clarity,
  );
  setView("result");
}
async function saveDiagnosticCorrection(form) {
  const d = state.diagnostic || {},
    selectedId = form.elements.correctedArchetype?.value,
    reason = form.elements.correctionReason?.value.trim();
  if (!arch(selectedId) || !reason) {
    state.notice = "请选择修正原型并填写修正理由。";
    return render();
  }
  const previousId = d.ranked?.[0]?.id || "";
  const selectedCandidate = (d.candidates || []).find(
    (x) => x.id === selectedId,
  );
  d.review = {
    previousArchetypeId: previousId,
    selectedArchetypeId: selectedId,
    reason,
    reviewedAt: now(),
    reviewer: "本地用户",
  };
  d.ranked = [
    {
      id: selectedId,
      score: selectedCandidate?.score || d.candidates?.[0]?.score || 1,
    },
  ];
  d.clarity = diagnosticClarity(d.candidates, d.answers || []);
  d.quality = diagnosticQuality(
    d.context,
    d.answers || [],
    d.questionCount,
    d.clarity,
  );
  const source = d.context?.company;
  if (source) {
    let company = (data.workspace.companies || []).find(
      (x) =>
        x.ticker && x.ticker === source.ticker && x.market === source.market,
    );
    if (!company) {
      company = companyFromLibrary(source);
      data.workspace.companies.unshift(company);
    }
    company.diagnosticAnswers = d.answers || [];
    company.diagnosticCandidates = (d.candidates || []).map((x) => ({
      id: x.id,
      score: x.score,
    }));
    company.diagnosticReview = d.review;
    company.diagnosticQuality = { ...d.quality };
    company.archetypeIds = [selectedId];
    company.confidence = d.clarity;
    company.valuationOverlays = (d.overlays || []).map((x) => x.id);
    company.status = "人工复核";
    company.updatedAt = now();
    recordDiagnosticRun(company, d, selectedId, true);
    data.workspace.changes = data.workspace.changes || [];
    data.workspace.changes.push({
      id: uid("CHG"),
      objectType: "diagnosticReview",
      objectId: company.id,
      changedAt: now(),
      summary: `人工修正原型：${arch(previousId)?.name || previousId} → ${arch(selectedId).name}；${reason}`,
      fromVersion: data.workspace.changes.length,
      toVersion: data.workspace.changes.length + 1,
      operator: "本地用户",
    });
    await persistWorkspace(`保存人工诊断修正：${company.name}`);
  } else {
    state.notice = "本次人工修正已应用于当前作战卡；建立公司档案后可永久保存。";
  }
  render();
}
function resultView() {
  const {
    ranked,
    context = {},
    answers = [],
    overlays = [],
    candidates = [],
    missing: diagnosticMissing = [],
    review = null,
    versions = [],
  } = state.diagnostic || {};
  const usable = (ranked || []).filter((x) => arch(x.id));
  if (!usable.length) return setView("home");
  const primary = arch(usable[0].id),
    guide = playbook(primary.id) || {},
    primaryModel = model(primary.id) || {},
    max = usable[0].score || 1;
  const clarity =
    state.diagnostic?.clarity ??
    diagnosticClarity(candidates.length ? candidates : usable, answers);
  state.diagnostic.clarity = clarity;
  const isSotp = (context.company?.segments?.length || 0) > 1;
  const hasAlternative = (candidates.length ? candidates : usable).length > 1;
  const methods = guide.methods || {
    primary: primary.primary,
    secondary: primary.secondary,
    crossCheck: primary.crossCheck,
  };
  const required = guide.dataRequired || primary.dataRequired || [];
  const optional = guide.dataOptional || primary.dataOptional || [];
  const learning = guide.learning || primary.learning || [];
  const peerMarkets = ["A股", "港股", "美股"];
  const peerArchetypeIds = usable.map((r) => r.id);
  const peerFamilies = [
    ...new Set(peerArchetypeIds.map((id) => arch(id)?.family).filter(Boolean)),
  ];
  const peerCategories = [
    ...new Set(
      peerArchetypeIds.map((id) => arch(id)?.category).filter(Boolean),
    ),
  ];
  const peerGroups = peerMarkets.map((market) => ({
    market,
    items: selectPeerCompanies(
      market,
      peerArchetypeIds,
      peerFamilies,
      peerCategories,
      3,
    ),
  }));
  const source = guide.source || {
    status: "方法论/教学假设",
    asOf: data.metadata?.asOf || "未标注",
    version: data.metadata?.version || "2.0",
  };
  const familyNames = {
    dcf: "经营DCF",
    unit: "单位经济",
    sotp: "分部SOTP",
    cycle: "周期化",
    project: "项目DCF",
    asset: "资产/机队",
    regulated: "监管现金流",
    financial: "金融资本",
    nav: "资产NAV",
    rnpv: "管线rNPV",
    distressed: "困境情景",
    "working-capital": "营运资本回报",
    infrastructure: "基础设施现金流",
  };
  const indicatorDefinitions = {
    dcf: "收入、利润率和再投资落到FCFF，再按WACC折现。",
    unit: "经营单元数 × 单元产出/价格，叠加成熟期、留存和单位利润。",
    sotp: "各分部独立预测并按各自方法估值，再加总并扣净债务和总部成本。",
    cycle: "价格 × 产量/利用率，使用中周期盈利而非单年峰值。",
    project: "订单/项目储备 × 转化率 × 项目利润率，并校验回款和合同资产。",
    asset: "资产数量 × 单位价值，扣处置成本、净债务和资本承诺。",
    regulated: "受监管资产基数 × 准许回报/利用率，核对资本约束和续期。",
    financial: "资产负债表、资本充足/偿付能力和可持续ROE共同决定股权价值。",
    nav: "可识别资产按单位价值重估，扣开发/处置成本、净债务和优先项。",
    rnpv: "各管线现金流 × 研发成功概率，按上市时点折现并考虑现金和稀释。",
    distressed: "清算价值与持续经营价值按情景加权，沿债务瀑布计算剩余股权。",
    "working-capital":
      "分销量 × 单位毛利，联动库存、应收、应付周转和坏账，推导现金转换与ROIC。",
    infrastructure:
      "货量/车流 × 费率，联动利用率、特许经营期限、维持资本开支和项目债务。",
  };
  const classification = context.industry
    ? `${context.industry.standard || "行业分类"} · ${context.industry.name}`
    : context.company
      ? `${context.company.market || "市场"} · ${context.company.industryLabel || "公司行业待复核"}`
      : context.source === "原型浏览" || context.source === "原型深链"
        ? `原型浏览 · ${primary.name}`
        : "动态诊断 · 未收录公司";
  const indicatorDefinition =
    guide.driverDefinitions ||
    indicatorDefinitions[primary.family] ||
    "先定义经营单位、价格/利用率、利润率和再投资，再连接估值公式。";
  const profile = context.company
    ? `<div class="profile-grid"><div><span>公司</span><b>${escapeHtml(context.company.name)}</b></div><div><span>市场/代码</span><b>${escapeHtml(context.company.market)} · ${escapeHtml(context.company.ticker)}</b></div><div><span>生命周期</span><b>${escapeHtml(context.company.lifecycle || "待补充")}</b></div><div><span>资料状态</span><b>${escapeHtml(context.company.verificationStatus || "待复核")}</b></div></div>`
    : context.industry
      ? `<div class="profile-grid"><div><span>行业标准</span><b>${escapeHtml(context.industry.standard || "申万")}</b></div><div><span>行业代码</span><b>${escapeHtml(context.industry.code || "内部映射")}</b></div><div><span>分类版本</span><b>${escapeHtml(context.industry.version || "2021")}</b></div><div><span>行业角色</span><b>初筛入口，需继续诊断</b></div></div>`
      : `<div class="notice">未收录公司通过动态诊断得到候选原型；补充业务分部、生命周期和现金流信息后再确认。</div>`;
  const allCandidates = (candidates.length ? candidates : usable).slice(0, 4),
    candidateMax = Number(allCandidates[0]?.score) || 1;
  const quality =
      state.diagnostic.quality ||
      diagnosticQuality(
        context,
        answers,
        state.diagnostic.questionCount,
        clarity,
      ),
    counterfactuals = diagnosticCounterfactuals(state.diagnostic);
  const answerEvidence = answers.length
    ? `<div class="answer-evidence"><div class="answer-evidence-head"><b>问卷判断依据</b><span>${versions.length ? `已修改 ${versions.length} 次，保留前后版本` : "点击任意答案可重新计算"}</span></div>${answers.map((x, index) => `<span class="answer-evidence-row"><i>${escapeHtml(x.purpose || "经营特征")}</i><span>${escapeHtml(x.question)}：<strong>${escapeHtml(x.answer)}</strong></span>${x.needsInfo ? `<em>待补充</em>` : (x.contributions || []).length ? `<small>${x.contributions.map((c) => `${escapeHtml(arch(c.id)?.name || c.id)} +${c.score}`).join(" / ")}</small>` : ""}<button data-edit-answer="${index}">修改</button></span>`).join("")}</div>`
    : "";
  const overlayPanel = overlays.length
    ? `<div class="overlay-panel"><b>状态 / 结构覆盖层</b><div>${overlays.map((item) => `<span class="overlay-chip" title="${escapeHtml(item.description || "")}">${escapeHtml(item.label)} · ${escapeHtml(overlayImpactText(item))}</span>`).join("")}</div></div>`
    : "";
  const missingItems = [
    ...new Set([
      ...(diagnosticMissing || []),
      "最新3–5年历史财务",
      "当前市场价格及日期",
      "可比公司估值口径",
    ]),
  ];
  const missing = missingItems
    .map((x) => `<span class="missing-chip">${escapeHtml(x)}</span>`)
    .join("");
  const topDrivers = new Set(primary.drivers || []),
    runner = arch(allCandidates[1]?.id),
    runnerDrivers = (runner?.drivers || [])
      .filter((x) => !topDrivers.has(x))
      .slice(0, 3);
  const differentiator = runner
    ? `首选“${primary.name}”相对“${runner.name}”的领先依据来自问卷得分差；下一步重点核验${runnerDrivers.length ? runnerDrivers.join("、") : "收入来源、资产结构与生命周期"}，这些信息可能改变排序。`
    : `当前只有一个有效候选，仍需用真实分部与历史财务验证。`;
  const candidatePanel = `<article class="result-card decision-audit"><div class="card-kicker">判断审计</div><h2>候选原型、分界与可变信息</h2><div class="quality-grid"><div><span>匹配清晰度</span><strong>${quality.clarity}%</strong><em>${qualityLabel(quality.clarity)}</em></div><div><span>信息完整度</span><strong>${quality.completeness}%</strong><em>${qualityLabel(quality.completeness)}</em></div><div><span>证据可靠度</span><strong>${quality.evidenceReliability}%</strong><em>${qualityLabel(quality.evidenceReliability)}</em></div></div><p class="quality-warning">三个指标分别衡量规则分差、已回答信息和证据基础；都不是估值正确率或投资成功概率。</p><div class="candidate-ranking">${allCandidates
    .map((item, index) => {
      const a = arch(item.id),
        width = Math.max(
          5,
          Math.round((Number(item.score || 0) / candidateMax) * 100),
        );
      return `<div class="candidate-row"><div><b>${index + 1}. ${escapeHtml(a.name)}</b><span>${Number(item.score || 0)} 分</span></div><div class="candidate-track"><i style="width:${width}%"></i></div><small>${escapeHtml((playbook(item.id) || {}).whyApplicable || a.logic || "")}</small></div>`;
    })
    .join(
      "",
    )}</div><div class="candidate-boundary"><b>关键分界</b><p>${escapeHtml(differentiator)}</p></div><div class="missing-data"><b>补充后可能改变判断</b><div>${missing}</div></div>${isSotp ? `<div class="sotp-advice yes"><b>建议SOTP</b><span>公司已有多个业务分部，应分别匹配原型后加总，不因候选接近而自动做SOTP。</span></div>` : `<div class="sotp-advice"><b>当前不自动建议SOTP</b><span>${hasAlternative ? "多个候选表示方法边界仍需核验，不等于公司存在多个可独立估值分部。" : "尚未识别出多个可独立估值分部。"}</span></div>`}</article>`;
  const counterfactualPanel = counterfactuals.length
    ? `<article class="result-card counterfactual-card"><div class="card-kicker">反事实检查</div><h2>哪些答案变化会改变结论</h2><div class="counterfactual-list">${counterfactuals.map((item) => `<div><b>若“${escapeHtml(item.question)}”</b><span>从“${escapeHtml(item.from)}”改为“${escapeHtml(item.to)}”</span><em>首选可能切换为 ${escapeHtml(arch(item.winnerId)?.name || item.winnerId)}</em></div>`).join("")}</div><p>这是单题替换测试，只用于定位关键分界；真实复核仍需结合多项信息。</p></article>`
    : `<article class="result-card counterfactual-card"><div class="card-kicker">反事实检查</div><h2>当前没有单题即可翻转的结论</h2><p>这不代表判断必然正确；可能需要同时改变多项经营特征，或补充新的分部和生命周期信息。</p></article>`;
  const correctionPanel = `<article class="result-card correction-card"><div class="card-kicker">人工复核</div><h2>系统判断不对？保留修正理由</h2>${review ? `<div class="review-saved"><b>已人工修正为 ${escapeHtml(arch(review.selectedArchetypeId)?.name || review.selectedArchetypeId)}</b><span>${escapeHtml(review.reason)} · ${escapeHtml(review.reviewedAt?.slice(0, 19).replace("T", " ") || "")}</span></div>` : ""}<form id="diagnosticCorrectionForm"><label>确认采用的估值原型<select name="correctedArchetype">${data.archetypes.map((a) => `<option value="${a.id}" ${a.id === primary.id ? "selected" : ""}>${escapeHtml(a.name)}</option>`).join("")}</select></label><label>修正理由<textarea name="correctionReason" required rows="3" placeholder="例如：收入主要由高端品牌和经销渠道驱动，不是通用稳定经营模式"></textarea></label><button class="secondary" type="submit">应用人工修正${context.company ? "并保存记录" : ""}</button></form><p class="correction-note">系统原始候选、人工选择和理由会分开保留，便于后续复盘规则。</p></article>`;
  app.innerHTML = `<section class="result-head"><span class="eyebrow">估值作战卡 · ${escapeHtml(context.source || "诊断")}</span><h1>${isSotp ? "分部识别 + SOTP" : "估值原型：" + escapeHtml(primary.name)}</h1><div class="result-meta"><span>分类：${escapeHtml(classification)}</span><span>方法族：${familyNames[primary.family] || escapeHtml(primary.family || "待定")}</span></div><div class="result-head-actions"><div class="confidence">匹配 ${quality.clarity}% · 信息 ${quality.completeness}% · 证据 ${quality.evidenceReliability}% · 均非统计概率</div>${context.company ? `<button class="secondary result-save-action" data-workspace-action="save-result-company">保存为研究档案</button>` : ""}</div>${overlayPanel}</section><div class="result-grid"><div>${candidatePanel}${counterfactualPanel}
 <article class="result-card"><div class="card-kicker">方法决策</div><h2>主方法、辅助方法与禁用条件</h2><p class="playbook-summary">${escapeHtml(guide.summary || primary.logic)}</p>${(isSotp
   ? usable
   : [usable[0]]
 )
   .map((r, idx) => {
     const a = arch(r.id),
       g = playbook(r.id) || {},
       m = g.methods || {
         primary: a.primary,
         secondary: a.secondary,
         crossCheck: a.crossCheck,
       };
     return `<div class="method-block"><div class="method-block-head"><span class="role-tag ${idx === 0 ? "primary-role" : "support-role"}">${idx === 0 ? "首选原型" : "分部原型"}</span><b>${escapeHtml(a.name)}</b></div><div class="method-pills">${(m.primary || []).map((x) => `<span>${escapeHtml(x)}</span>`).join("")}</div><p><b>为什么适用：</b>${escapeHtml(g.whyApplicable || a.logic)}</p><p><b>为什么其他方法不适用：</b>${escapeHtml(g.whyNot || a.avoid)}</p><p class="cross-check"><b>交叉验证：</b>${escapeHtml([...(m.secondary || []), ...(m.crossCheck || [])].filter((x, i, self) => self.indexOf(x) === i).join(" / ") || "待补充")}</p></div>`;
   })
   .join("")}</article>
 <article class="result-card"><div class="card-kicker">经营与数据</div><h2>核心驱动、指标与数据缺口</h2><div class="kpis">${[...new Set(usable.flatMap((r) => arch(r.id).drivers || []))].map((x) => `<span>${escapeHtml(x)}</span>`).join("")}</div><div class="indicator-definition"><b>指标定义：</b>${escapeHtml(indicatorDefinition)}</div><div class="playbook-grid"><div><h3>必需数据</h3><ul class="compact-list">${required.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul></div><div><h3>可选数据</h3><ul class="compact-list">${optional.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}</ul></div></div><div class="missing-data"><b>当前未输入 / 需复核</b><div>${missing}</div></div></article>
 <article class="result-card"><div class="card-kicker">情景与敏感性</div><h2>悲观、基准、乐观怎么切换</h2><div class="scenario-grid"><div class="scenario-card bear"><b>悲观</b><p>经营驱动下修、利润率或成功概率折减，估值倍数收缩。</p></div><div class="scenario-card base"><b>基准</b><p>按主方法和核心KPI预测，所有假设均需有来源标签。</p></div><div class="scenario-card bull"><b>乐观</b><p>经营驱动改善、执行兑现，检查上行是否依赖单一变量。</p></div></div><h3>关键敏感性</h3><div class="kpis">${(guide.sensitivities || primary.sensitivities || []).map((x) => `<span>${escapeHtml(x)}</span>`).join("")}</div></article>
 <article class="result-card"><div class="card-kicker">学习路径</div><h2>从概念到实战</h2><div class="learning-tabs">${learning.map((x, i) => `<button class="learning-tab ${i === 0 ? "active" : ""}" data-learning="${escapeHtml(x.level)}">${escapeHtml(x.level)}</button>`).join("")}</div><div class="learning-panels">${learning.map((x, i) => `<div class="learning-panel ${i === 0 ? "active" : ""}" data-learning-panel="${escapeHtml(x.level)}"><b>${escapeHtml(x.level)}任务</b><p>${escapeHtml(x.task)}</p></div>`).join("")}</div></article></div><aside>
 <article class="result-card model-card"><span class="tag">推荐模型</span><h2>${escapeHtml(primaryModel.modelId || "模型待补充")} · ${escapeHtml(primary.name)}</h2><p>${familyNames[primary.family] || escapeHtml(primary.family || "")}结构，包含假设、经营驱动、预测、估值、情景、交易差异和检查。</p><div class="sheet-list">${(primaryModel.sheets || []).map((x) => `<span>${escapeHtml(x)}</span>`).join("")}</div>${primaryModel.file ? `<a class="model-link" href="${encodeURI(primaryModel.file)}">打开Excel模型</a>` : ""}</article>
 <article class="result-card"><div class="card-kicker">识别上下文</div><h2>行业 / 公司资料</h2>${profile}${answerEvidence}</article>
 <article class="result-card"><div class="card-kicker">代表案例</div><h2>A股 / 港股 / 美股可比提示</h2><p>优先按商业模式、生命周期、资产结构和核心KPI筛选；“同方法族/同板块”仅作拓展候选，必须再核验业务可比性。</p><div class="peer-market-groups">${peerGroups.map((group) => `<section class="peer-market-group"><div class="peer-market-head"><b>${escapeHtml(group.market)}</b><span>${group.items.length} 家匹配</span></div><ul class="peer-list">${group.items.length ? group.items.map((x) => `<li><b>${escapeHtml(x.name)}</b><div class="peer-company-meta"><span>${escapeHtml(x.ticker)} · ${escapeHtml(x.lifecycle || "待复核")}</span><em class="${x.peerMatch === "同原型" ? "exact" : "related"}">${escapeHtml(x.peerMatch)}</em></div></li>`).join("") : `<li class="peer-empty">当前公司库暂无同原型、同方法族或同板块候选，建议按经营特征跨市场补充。</li>`}</ul></section>`).join("")}</div></article>
 <article class="result-card"><div class="card-kicker">交易差异</div><h2>IPO / M&A / PPA / LBO</h2><p>${escapeHtml(guide.transaction || primary.transaction)}</p><ul class="compact-list"><li>IPO：检查预测可信度、可比口径和摊薄。</li><li>M&A：加入控制权、协同和交易倍数。</li><li>PPA：识别技术、品牌、客户关系等无形资产。</li><li>LBO：${["rnpv", "financial", "distressed"].includes(primary.family) ? "通常不适用，改用管线、资本监管或重组框架。" : "仅在稳定现金流和债务承受力成立时采用。"}</li></ul></article>
 ${correctionPanel}<article class="result-card"><div class="card-kicker">来源与证据边界</div><h2>这张卡如何被复核</h2><div class="source-meta"><span>状态：${escapeHtml(source.status || "待标注")}</span><span>版本：${escapeHtml(source.version || "未标注")}</span><span>日期：${escapeHtml(source.asOf || "未标注")}</span></div><div class="evidence-tags"><span class="fact-tag">事实</span><span class="guidance-tag">管理层指引</span><span class="market-tag">市场预期</span><span class="assumption-tag">内部假设</span><span class="formula-tag">公式推导</span></div><div class="notice">本结果是方法选择，不是投资结论。当前价格与最新财务需另行输入。</div></article></aside></div>`;
}
function workspaceView() {
  if (state.workspaceTab === "review") return diagnosticReviewView();
  if (state.workspaceTab === "editor") return companyEditorView();
  if (state.workspaceTab === "import") return importPreviewView();
  const companies = data.workspace.companies || [];
  const q = state.researchFilter.trim().toLowerCase();
  const filtered = companies.filter(
    (c) =>
      !q ||
      `${c.name} ${c.ticker} ${c.market} ${c.industryLabel || ""}`
        .toLowerCase()
        .includes(q),
  );
  app.innerHTML = `<div class="section-head research-head"><div><span class="tag">本地研究工作台</span><h1>我的研究</h1><p>公司档案、证据台账、估值案例和版本记录保存在项目本地。</p></div><div class="research-actions"><button class="primary" data-workspace-action="new">新建公司</button><button class="secondary" data-workspace-action="review-diagnostics">诊断复盘</button><label class="secondary file-button">导入 Excel/CSV<input id="companyImportFile" type="file" accept=".csv,.xlsx,.xlsm" hidden></label><button class="secondary" data-workspace-action="download-template">下载导入模板</button><button class="secondary" data-workspace-action="export">导出JSON</button><label class="secondary file-button">导入JSON<input id="workspaceJsonImport" type="file" accept=".json" hidden></label></div></div>${state.notice ? `<div class="notice workspace-notice">${escapeHtml(state.notice)}</div>` : ""}<section class="research-stats"><div><strong>${companies.length}</strong><span>研究公司</span></div><div><strong>${data.workspace.evidence?.length || 0}</strong><span>证据记录</span></div><div><strong>${data.workspace.valuationCases?.length || 0}</strong><span>估值案例</span></div><div><strong>${data.workspace.diagnosticRuns?.length || 0}</strong><span>诊断版本</span></div></section><div class="research-toolbar"><input id="researchSearch" value="${escapeHtml(state.researchFilter)}" placeholder="搜索公司名称、代码或行业"><span>共 ${filtered.length} 条</span></div><section class="research-grid">${
    filtered
      .map(
        (c) =>
          `<article class="research-card" data-user-company="${escapeHtml(c.id)}"><div class="research-card-top"><span class="tag">${escapeHtml(c.status || "待诊断")}</span><span>${escapeHtml(c.updatedAt?.slice(0, 10) || "未更新")}</span></div><h2>${escapeHtml(c.name || "未命名公司")}</h2><p>${escapeHtml(c.market || "未标市场")} · ${escapeHtml(c.ticker || "未填代码")} · ${escapeHtml(c.industryLabel || c.industryStandard || "行业待定")}</p><div class="research-segments">${
            (c.segments || [])
              .slice(0, 3)
              .map(
                (s) =>
                  `<span>${escapeHtml(s.name || "分部")} · ${escapeHtml(arch(s.archetypeId)?.name || "待诊断")}</span>`,
              )
              .join("") || "<span>尚未建立业务分部</span>"
          }</div><div class="research-card-footer"><span>来源：${escapeHtml(c.sourceType || "用户录入")}</span><div class="research-card-actions"><b>打开档案 →</b><button type="button" class="delete-project-button" data-workspace-action="delete-company" data-company-id="${escapeHtml(c.id)}">删除</button></div></div></article>`,
      )
      .join("") ||
    `<div class="empty research-empty"><h2>还没有研究档案</h2><p>先新建一家医药公司，或导入已有的Excel/CSV清单。</p><button class="primary" data-workspace-action="new">创建第一家公司</button></div>`
  }</section></main>`;
}
function diagnosticReviewView() {
  const runs = data.workspace.diagnosticRuns || [],
    reviewed = runs.filter((x) => x.corrected),
    agreements = reviewed.filter(
      (x) => x.originalArchetypeId === x.finalArchetypeId,
    ).length,
    corrections = reviewed.filter(
      (x) => x.originalArchetypeId !== x.finalArchetypeId,
    );
  const pairCounts = {};
  corrections.forEach((x) => {
    const key = `${x.originalArchetypeId}->${x.finalArchetypeId}`;
    pairCounts[key] = (pairCounts[key] || 0) + 1;
  });
  const pairs = Object.entries(pairCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  const questionCounts = {};
  runs.forEach((run) =>
    (run.versions || []).forEach((version) =>
      (version.answers || []).forEach((old) => {
        const current = (run.answers || []).find(
          (x) => x.questionId === old.questionId,
        );
        if (current && current.optionIndex !== old.optionIndex)
          questionCounts[old.question] =
            (questionCounts[old.question] || 0) + 1;
      }),
    ),
  );
  const questions = Object.entries(questionCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8),
    benchmarks = data.benchmarks?.cases || [];
  app.innerHTML = `<div class="section-head research-head"><div><span class="tag">诊断质量控制</span><h1>诊断复盘</h1><p>查看系统判断与人工复核之间的差异，定位最容易混淆的原型和问题。</p></div><button class="secondary" data-workspace-action="back-workspace">返回我的研究</button></div><section class="research-stats"><div><strong>${runs.length}</strong><span>已保存诊断</span></div><div><strong>${reviewed.length}</strong><span>人工复核</span></div><div><strong>${reviewed.length ? Math.round((agreements / reviewed.length) * 100) : "—"}${reviewed.length ? "%" : ""}</strong><span>系统/人工一致率</span></div><div><strong>${benchmarks.length}</strong><span>标准回归案例</span></div></section><div class="review-dashboard"><article class="result-card"><div class="card-kicker">混淆矩阵</div><h2>最常被修正的原型组合</h2><div class="review-list">${
    pairs
      .map(([pair, count]) => {
        const [from, to] = pair.split("->");
        return `<div><span>${escapeHtml(arch(from)?.name || from)} → ${escapeHtml(arch(to)?.name || to)}</span><b>${count} 次</b></div>`;
      })
      .join("") ||
    `<div class="empty">尚无人工修正记录；完成公司诊断并复核后自动统计。</div>`
  }</div></article><article class="result-card"><div class="card-kicker">问题质量</div><h2>最常被修改的答案</h2><div class="review-list">${questions.map(([question, count]) => `<div><span>${escapeHtml(question)}</span><b>${count} 次</b></div>`).join("") || `<div class="empty">尚无答案修改记录。</div>`}</div></article><article class="result-card full-review-card"><div class="card-kicker">标准案例</div><h2>40类 × 3案例回归覆盖</h2><div class="benchmark-summary"><span>人工核验公司 ${benchmarks.filter((x) => x.reviewStatus === "human-reviewed-company").length}</span><span>标准经营画像 ${benchmarks.filter((x) => x.reviewStatus !== "human-reviewed-company").length}</span><span>覆盖原型 ${new Set(benchmarks.map((x) => x.archetypeId)).size}</span></div><p>标准经营画像用于规则回归，不冒充真实公司研究；只有带人工核验标记的公司案例才计入证据验证。</p></article></div>`;
}
function companyEditorView() {
  const d = state.workspaceDraft || freshCompany();
  const options = industryOptions();
  const templateKey = d.segments?.[0]?.archetypeId || "";
  const template = medicalTemplates[templateKey];
  const segmentRows = d.segments?.length
    ? d.segments
    : [{ id: uid("SEG"), name: "主营业务", archetypeId: "", weight: 1 }];
  app.innerHTML = `<div class="section-head"><div><span class="tag">${state.editingCompanyId ? "编辑档案" : "新建档案"}</span><h1>${state.editingCompanyId ? "编辑公司研究档案" : "创建公司研究档案"}</h1><p>先填写已知信息；未知字段保留为空，之后可继续诊断和补证据。</p></div><button class="secondary" data-workspace-action="back-workspace">返回我的研究</button></div><form id="companyForm" class="research-form" data-company-id="${escapeHtml(d.id)}"><section class="result-card"><h2>公司基本信息</h2><div class="form-grid"><label>公司名称<input name="companyName" value="${escapeHtml(d.name)}" required placeholder="例如：恒瑞医药"></label><label>代码<input name="ticker" value="${escapeHtml(d.ticker)}" placeholder="例如：600276"></label><label>市场<select name="market">${["A股", "港股", "美股", "其他"].map((x) => `<option ${x === d.market ? "selected" : ""}>${x}</option>`).join("")}</select></label><label>生命周期<select name="lifecycle">${["待诊断", "临床前/研发期", "高增长期", "成熟经营", "周期低谷/扭亏", "重组/困境"].map((x) => `<option ${x === d.lifecycle ? "selected" : ""}>${x}</option>`).join("")}</select></label><label>行业标准<select name="industryStandard"><option ${d.industryStandard === "申万研究映射" ? "selected" : ""}>申万研究映射</option><option ${d.industryStandard === "GICS" ? "selected" : ""}>GICS</option><option ${d.industryStandard === "公司库初筛" ? "selected" : ""}>公司库初筛</option></select></label><label>行业节点<select name="industryNodeId"><option value="">待选择</option>${options.map((x) => `<option value="${escapeHtml(x.id)}" ${x.id === d.industryNodeId ? "selected" : ""}>${escapeHtml(x.name)}</option>`).join("")}</select></label></div></section><section class="result-card"><div class="section-inline"><div><h2>业务分部与原型</h2><p>同一公司可建立多个分部，系统会在档案中保留SOTP结构。</p></div><button type="button" class="secondary" data-workspace-action="add-segment">增加分部</button></div><div id="segmentRows">${segmentRows.map((s, i) => `<div class="workspace-segment" data-segment-index="${i}"><div class="form-grid"><label>分部名称<input data-segment-name value="${escapeHtml(s.name || "")}" placeholder="主营业务/管线/地区"></label><label>估值原型<select data-segment-archetype><option value="">待诊断</option>${data.archetypes.map((a) => `<option value="${a.id}" ${a.id === s.archetypeId ? "selected" : ""}>${escapeHtml(a.name)}</option>`).join("")}</select></label><label>分部权重<input data-segment-weight type="number" min="0" max="1" step="0.01" value="${Number(s.weight ?? 1)}"></label><button type="button" class="danger-button" data-workspace-action="remove-segment" data-segment-index="${i}" ${segmentRows.length === 1 ? "disabled" : ""}>删除分部</button></div></div>`).join("")}</div></section><section class="result-card"><h2>医药六类专属字段</h2><p class="form-help">选择成熟制药、创新药、Biotech、CRO/CDMO、器械或医疗服务后，这里会显示对应研究字段。</p>${template ? `<div class="template-badge">当前模板：${escapeHtml(template.name)}</div><div class="template-fields">${template.fields.map((f) => `<label>${escapeHtml(f)}<input data-template-field="${escapeHtml(f)}" value="${escapeHtml(d.templateData?.[templateKey]?.[f] || "")}" placeholder="待补充"></label>`).join("")}</div>` : `<div class="empty">先在上方为分部选择医药原型，系统再显示专属字段。</div>`}</section><div class="form-actions"><button type="submit" class="primary">保存研究档案</button><button type="button" class="secondary" data-workspace-action="back-workspace">取消</button></div></form>`;
}
function importPreviewView() {
  const p = state.importPreview || {};
  const result = p.result || {};
  app.innerHTML = `<div class="section-head"><div><span class="tag">导入预览</span><h1>确认公司清单</h1><p>${escapeHtml(p.fileName || "待导入文件")} · 接受 ${result.accepted?.length || 0} 条，冲突 ${result.conflicts?.length || 0} 条，错误 ${result.errors?.length || 0} 条。</p></div><button class="secondary" data-workspace-action="back-workspace">返回</button></div><div class="import-summary"><div><b>将新增</b><span>${result.accepted?.length || 0} 家</span></div><div><b>冲突待处理</b><span>${result.conflicts?.length || 0} 条</span></div><div><b>错误保留</b><span>${result.errors?.length || 0} 条</span></div></div><section class="result-card"><h2>预览</h2><table><thead><tr><th>公司</th><th>市场/代码</th><th>行业</th><th>原型</th><th>状态</th></tr></thead><tbody>${
    (result.accepted || [])
      .slice(0, 20)
      .map(
        (c) =>
          `<tr><td>${escapeHtml(c.name || "未命名")}</td><td>${escapeHtml(c.market)} · ${escapeHtml(c.ticker)}</td><td>${escapeHtml(c.industryLabel || c.industryStandard || "待定")}</td><td>${escapeHtml(arch(c.archetypeIds?.[0])?.name || "待诊断")}</td><td><span class="tag">${escapeHtml(c.status)}</span></td></tr>`,
      )
      .join("") || `<tr><td colspan="5">没有可新增记录</td></tr>`
  }</tbody></table></section><div class="form-actions"><button class="primary" data-workspace-action="commit-import" ${result.accepted?.length ? "" : "disabled"}>确认导入 ${result.accepted?.length || 0} 家</button><button class="secondary" data-workspace-action="back-workspace">取消</button></div>`;
}
function companyResearchWorkflow(c) {
  const evidence = (data.workspace.evidence || []).filter(
      (x) => x.companyId === c.id,
    ),
    cases = (data.workspace.valuationCases || []).filter(
      (x) => x.companyId === c.id,
    ),
    templateValues = Object.values(c.templateData || {})
      .flatMap((item) => Object.values(item || {}))
      .filter((value) => String(value || "").trim());
  return [
    {
      id: "diagnosis",
      label: "完成诊断",
      done: Boolean(c.diagnosticAnswers?.length || c.diagnosticReview),
      hint: "完成问卷并确认行业、生命周期和估值原型",
    },
    {
      id: "data",
      label: "补充关键数据",
      done: Boolean(c.sourceDate || templateValues.length >= 3),
      hint: "填写历史数据、经营KPI和数据日期",
    },
    {
      id: "evidence",
      label: "登记证据",
      done: evidence.length > 0,
      hint: "至少登记一条事实或披露来源",
    },
    {
      id: "model",
      label: "创建Excel副本",
      done: cases.length > 0,
      hint: "从原型模板创建公司专属模型",
    },
    {
      id: "scenario",
      label: "完成情景",
      done: cases.some((x) => x.scenario && x.status !== "草稿"),
      hint: "填写悲观、基准、乐观假设并更新案例状态",
    },
    {
      id: "review",
      label: "人工复核",
      done: Boolean(c.researchReviewedAt),
      hint: "核对证据、公式、勾稽和结论边界",
    },
  ];
}
function companyWorkspaceView() {
  const c = userCompany(state.selectedCompanyId);
  if (!c) {
    state.workspaceTab = "list";
    return setView("workspace");
  }
  if (state.workspaceTab === "evidence") return evidenceFormView(c);
  const evidence = (data.workspace.evidence || []).filter(
    (x) => x.companyId === c.id,
  );
  const cases = (data.workspace.valuationCases || []).filter(
    (x) => x.companyId === c.id,
  );
  const changes = (data.workspace.changes || [])
    .filter((x) => x.objectId === c.id || x.objectType === "workspace")
    .slice(-8)
    .reverse();
  const review = c.diagnosticReview,
    quality = {
      ...(c.diagnosticQuality || {
        clarity: c.confidence || 0,
        completeness: 0,
        evidenceReliability: 0,
      }),
    };
  quality.evidenceReliability = diagnosticQuality(
    { company: c },
    c.diagnosticAnswers || [],
    c.diagnosticAnswers?.length || 0,
    quality.clarity,
  ).evidenceReliability;
  const workflow = companyResearchWorkflow(c),
    reviewReady = workflow.slice(0, 5).every((x) => x.done),
    progress = Math.round(
      (workflow.filter((x) => x.done).length / workflow.length) * 100,
    );
  const candidateSummary = (c.diagnosticCandidates || [])
    .slice(0, 3)
    .map((x, i) => `${i + 1}. ${arch(x.id)?.name || x.id} ${x.score}分`)
    .join(" / ");
  app.innerHTML = `<div class="section-head"><div><span class="tag">公司估值档案</span><h1>${escapeHtml(c.name || "未命名公司")}</h1><p>${escapeHtml(c.market)} · ${escapeHtml(c.ticker)} · ${escapeHtml(c.industryLabel || c.industryStandard || "行业待定")} · ${escapeHtml(c.status || "待诊断")}</p></div><div class="research-actions"><button class="primary" data-workspace-action="edit-company">编辑</button><button class="secondary" data-workspace-action="add-evidence">登记证据</button>${!c.researchReviewedAt ? `<button class="secondary" data-workspace-action="mark-reviewed" ${reviewReady ? "" : 'disabled title="请先完成前五步"'}>标记已复核</button>` : ""}<button class="secondary" data-workspace-action="export-company">导出档案</button><button class="delete-project-button" data-workspace-action="delete-company" data-company-id="${escapeHtml(c.id)}">删除项目</button><button class="secondary" data-workspace-action="back-workspace">返回列表</button></div></div>${state.notice ? `<div class="notice workspace-notice">${escapeHtml(state.notice)}</div>` : ""}<div class="dossier-grid"><div><article class="result-card"><div class="card-kicker">公司画像</div><h2>基本信息与判断状态</h2><div class="profile-grid"><div><span>生命周期</span><b>${escapeHtml(c.lifecycle || "待诊断")}</b></div><div><span>行业标准</span><b>${escapeHtml(c.industryStandard || "待定")}</b></div><div><span>匹配 / 信息 / 证据</span><b>${quality.clarity || 0}% / ${quality.completeness || 0}% / ${quality.evidenceReliability || 0}%</b></div><div><span>来源日期</span><b>${escapeHtml(c.sourceDate || "未填写")}</b></div></div>${candidateSummary ? `<div class="dossier-diagnostic"><b>系统原始候选</b><span>${escapeHtml(candidateSummary)}</span></div>` : ""}${review ? `<div class="review-saved"><b>人工修正：${escapeHtml(arch(review.selectedArchetypeId)?.name || review.selectedArchetypeId)}</b><span>${escapeHtml(review.reason)} · ${escapeHtml(review.reviewedAt?.slice(0, 19).replace("T", " ") || "")}</span></div>` : ""}<div class="dossier-tags"><span>三项质量指标均不是正确率</span><span>最新财务需手工补充</span><span>不自动抓取</span></div></article><article class="result-card research-workflow"><div class="section-inline"><div><div class="card-kicker">研究流程</div><h2>当前完成 ${progress}%</h2></div><span>${workflow.filter((x) => x.done).length} / ${workflow.length} 步</span></div><div class="workflow-track"><i style="width:${progress}%"></i></div><div class="workflow-steps">${workflow.map((step, index) => `<div class="${step.done ? "done" : "pending"}"><b>${step.done ? "✓" : "○"} ${index + 1}. ${step.label}</b><span>${escapeHtml(step.hint)}</span></div>`).join("")}</div></article><article class="result-card"><div class="section-inline"><div><div class="card-kicker">分部与原型</div><h2>分部估值路径</h2></div><button class="secondary" data-workspace-action="diagnose-company">重新诊断</button></div><div class="dossier-segments">${
    (c.segments || [])
      .map((s) => {
        const a = arch(s.archetypeId);
        return `<div class="dossier-segment"><div><b>${escapeHtml(s.name || "未命名分部")}</b><span>权重 ${Math.round((Number(s.weight) || 0) * 100)}%</span></div><p>${escapeHtml(a?.name || "待诊断")} · ${escapeHtml(a?.primary?.join(" / ") || "完成诊断后生成主方法")}</p>${a ? `<button class="model-link small-link" data-case-archetype="${a.id}">建立估值案例并复制模型</button>` : ""}</div>`;
      })
      .join("") || `<div class="empty">尚未建立分部，请编辑档案。</div>`
  }</div></article><article class="result-card"><div class="card-kicker">证据台账</div><h2>来源与附件</h2><div class="evidence-list">${evidence.map((x) => `<div class="evidence-row"><div><b>${escapeHtml(x.title || "未命名证据")}</b><span>${escapeHtml(x.type || "事实")} · ${escapeHtml(x.date || "未标日期")} ${x.page ? `· 第${escapeHtml(x.page)}页` : ""}</span></div><div>${x.sourceUrl ? `<a href="${escapeHtml(x.sourceUrl)}" target="_blank" rel="noreferrer">打开链接</a>` : ""}${x.localPath ? `<a href="${encodeURI(x.localPath)}" target="_blank">打开附件</a>` : ""}</div></div>`).join("") || `<div class="empty">还没有证据记录。</div>`}</div></article></div><aside><article class="result-card"><div class="card-kicker">估值案例</div><h2>模型与版本</h2>${cases.map((x) => `<div class="case-row"><b>${escapeHtml(arch(x.archetypeId)?.name || x.archetypeId)}</b><span>${escapeHtml(x.status || "草稿")} · ${escapeHtml(x.asOf?.slice(0, 10) || "")}</span>${x.modelPath ? `<a class="archive-link" href="${encodeURI(x.modelPath)}" target="_blank">打开公司模型副本</a>` : ""}${x.status === "草稿" ? `<button class="secondary mini-action" data-workspace-action="mark-scenario" data-case-id="${x.id}">标记情景已填写</button>` : ""}</div>`).join("") || `<div class="empty">选择分部后建立第一个估值案例。</div>`}</article><article class="result-card"><div class="card-kicker">版本复盘</div><h2>最近变更</h2><div class="timeline">${changes.map((x) => `<div><b>${escapeHtml(x.summary || "更新")}</b><span>${escapeHtml(x.changedAt?.slice(0, 19).replace("T", " ") || "")}</span></div>`).join("") || `<div class="empty">保存档案后会在这里记录版本。</div>`}</div></article></aside></div>`;
}
function evidenceFormView(c) {
  app.innerHTML = `<div class="section-head"><div><span class="tag">证据台账</span><h1>登记来源与附件</h1><p>${escapeHtml(c.name)} · 不自动抓取，保留手工摘录和本地材料。</p></div><button class="secondary" data-workspace-action="back-company">返回公司档案</button></div><form id="evidenceForm" class="research-form" data-company-id="${escapeHtml(c.id)}"><section class="result-card"><div class="form-grid"><label>证据类型<select name="type"><option>事实</option><option>管理层指引</option><option>市场预期</option><option>内部假设</option><option>公式推导</option></select></label><label>标题<input name="title" required placeholder="例如：2024年年报产品收入"></label><label>披露/记录日期<input name="date" type="date"></label><label>页码/章节<input name="page" placeholder="例如：第 72 页"></label><label class="full-span">网页链接<input name="sourceUrl" type="url" placeholder="https://..."></label><label class="full-span">摘要与备注<textarea name="notes" rows="5" placeholder="记录口径、单位、判断边界和需要复核的地方"></textarea></label><label class="full-span">本地附件<input name="file" id="evidenceFile" type="file" accept=".pdf,.xlsx,.xls,.csv,.docx,.doc,.txt,.html,.htm"></label></div></section><div class="form-actions"><button class="primary" type="submit">保存证据</button><button class="secondary" type="button" data-workspace-action="back-company">取消</button></div></form>`;
}
async function saveCompanyForm(form) {
  const d = state.workspaceDraft || freshCompany();
  const segments = [...document.querySelectorAll(".workspace-segment")].map(
    (row) => ({
      id: row.dataset.segmentId || uid("SEG"),
      name:
        row.querySelector("[data-segment-name]")?.value.trim() || "未命名分部",
      archetypeId: row.querySelector("[data-segment-archetype]")?.value || "",
      weight: Math.max(
        0,
        Math.min(
          1,
          Number(row.querySelector("[data-segment-weight]")?.value || 1),
        ),
      ),
    }),
  );
  d.name = form.elements.companyName.value.trim();
  d.ticker = form.elements.ticker.value.trim();
  d.market = form.elements.market.value;
  d.lifecycle = form.elements.lifecycle.value;
  d.industryStandard = form.elements.industryStandard.value;
  d.industryNodeId = form.elements.industryNodeId.value;
  const node = industryOptions().find((x) => x.id === d.industryNodeId);
  d.industryLabel =
    node?.name?.replace(/^申万 · |^GICS · /, "") || d.industryLabel;
  d.segments = segments;
  d.archetypeIds = [
    ...new Set(segments.map((x) => x.archetypeId).filter(Boolean)),
  ];
  d.templateData = d.templateData || {};
  const templateKey = segments[0]?.archetypeId;
  if (templateKey) {
    d.templateData[templateKey] = d.templateData[templateKey] || {};
    document
      .querySelectorAll("[data-template-field]")
      .forEach(
        (x) =>
          (d.templateData[templateKey][x.dataset.templateField] =
            x.value.trim()),
      );
  }
  d.updatedAt = now();
  d.status = d.archetypeIds.length ? "待补数据" : "待诊断";
  const index = data.workspace.companies.findIndex((x) => x.id === d.id);
  if (index >= 0) data.workspace.companies[index] = d;
  else data.workspace.companies.unshift(d);
  state.selectedCompanyId = d.id;
  state.workspaceDraft = null;
  state.workspaceTab = "detail";
  await persistWorkspace(
    index >= 0 ? `更新公司档案：${d.name}` : `新建公司档案：${d.name}`,
  );
  setView("company");
}
async function saveEvidenceForm(form) {
  const c = userCompany(form.dataset.companyId);
  if (!c) return;
  const evidence = {
    id: uid("EVD"),
    companyId: c.id,
    type: form.elements.type.value,
    title: form.elements.title.value.trim(),
    date: form.elements.date.value,
    page: form.elements.page.value.trim(),
    sourceUrl: form.elements.sourceUrl.value.trim(),
    notes: form.elements.notes.value.trim(),
    localPath: "",
    verified: false,
    createdAt: now(),
  };
  data.workspace.evidence = data.workspace.evidence || [];
  data.workspace.evidence.push(evidence);
  await persistWorkspace(`新增证据：${evidence.title || c.name}`);
  const file = form.elements.file.files?.[0];
  if (file) {
    const fd = new FormData();
    fd.append("companyId", c.id);
    fd.append("evidenceId", evidence.id);
    fd.append("file", file);
    try {
      const r = await fetch("api/attachments", { method: "POST", body: fd });
      if (r.ok) {
        const payload = await r.json();
        evidence.localPath = payload.path;
        await persistWorkspace(`上传附件：${file.name}`);
      }
    } catch {
      state.notice = "附件接口不可用，证据文字已保存；请稍后重试附件上传。";
    }
  }
  state.workspaceTab = "detail";
  setView("company");
}
async function previewCompanyImport(file) {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("mode", "preview");
  try {
    const r = await fetch("api/import/companies", { method: "POST", body: fd });
    if (!r.ok) throw new Error("导入服务未响应");
    state.importPreview = { fileName: file.name, file, result: await r.json() };
    state.workspaceTab = "import";
    setView("workspace");
  } catch (e) {
    state.notice = `导入失败：${e.message}`;
    render();
  }
}
async function commitCompanyImport() {
  const file = state.importPreview?.file;
  if (!file) return;
  const fd = new FormData();
  fd.append("file", file);
  fd.append("mode", "commit");
  try {
    const r = await fetch("api/import/companies", { method: "POST", body: fd });
    if (!r.ok) throw new Error("导入提交失败");
    const payload = await r.json();
    data.workspace = payload.workspace || data.workspace;
    state.importPreview = null;
    state.workspaceTab = "list";
    state.notice = `已导入 ${payload.accepted?.length || 0} 家公司。`;
    setView("workspace");
  } catch (e) {
    state.notice = `导入提交失败：${e.message}`;
    render();
  }
}
async function createValuationCase(archetypeId) {
  const c = userCompany(state.selectedCompanyId);
  const a = arch(archetypeId);
  const m = model(archetypeId);
  if (!c || !a || !m) return;
  const caseId = uid("CASE");
  let modelPath = m.file,
    templateVersion = m.version || "3.0.0",
    templateHash = m.templateHash || "",
    modelMode = "Example";
  try {
    const r = await fetch(`api/cases/${caseId}/clone-model`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sourceFile: m.file, companyName: c.name }),
    });
    if (r.ok) {
      const payload = await r.json();
      modelPath = payload.path;
      templateVersion = payload.templateVersion || templateVersion;
      templateHash = payload.templateHash || templateHash;
      modelMode = payload.mode || "Company";
    }
  } catch {}
  const record = {
    id: caseId,
    companyId: c.id,
    archetypeId,
    modelId: m.modelId,
    templateVersion,
    templateHash,
    modelMode,
    asOf: now(),
    status: "草稿",
    scenario: {
      bear: "经营驱动下修、倍数收缩",
      base: "按核心KPI和主方法预测",
      bull: "经营驱动改善、执行兑现",
    },
    missingData: a.dataRequired || [],
    evidenceIds: [],
    modelPath,
    createdAt: now(),
    updatedAt: now(),
  };
  data.workspace.valuationCases = data.workspace.valuationCases || [];
  data.workspace.valuationCases.push(record);
  await persistWorkspace(`建立估值案例：${c.name} · ${a.name}`);
  state.notice =
    modelMode === "Company"
      ? "v3公司模式副本已建立；缺少必填历史数据时不会输出估值。"
      : "估值案例已建立；本地接口不可用时请确认模型副本模式。";
  setView("company");
}
function removeCompanyRecords(companyId) {
  const before = {
    evidence: (data.workspace.evidence || []).length,
    cases: (data.workspace.valuationCases || []).length,
    runs: (data.workspace.diagnosticRuns || []).length,
  };
  data.workspace.companies = (data.workspace.companies || []).filter(
    (x) => x.id !== companyId,
  );
  data.workspace.evidence = (data.workspace.evidence || []).filter(
    (x) => x.companyId !== companyId,
  );
  data.workspace.valuationCases = (data.workspace.valuationCases || []).filter(
    (x) => x.companyId !== companyId,
  );
  data.workspace.diagnosticRuns = (data.workspace.diagnosticRuns || []).filter(
    (x) => x.companyId !== companyId,
  );
  data.workspace.changes = (data.workspace.changes || []).filter(
    (x) => x.objectId !== companyId,
  );
  return {
    evidence: before.evidence - data.workspace.evidence.length,
    cases: before.cases - data.workspace.valuationCases.length,
    runs: before.runs - data.workspace.diagnosticRuns.length,
  };
}
async function deleteCompanyProject(companyId) {
  const company = userCompany(companyId);
  if (!company) return;
  const evidenceCount = (data.workspace.evidence || []).filter(
    (x) => x.companyId === companyId,
  ).length;
  const caseCount = (data.workspace.valuationCases || []).filter(
    (x) => x.companyId === companyId,
  ).length;
  const runCount = (data.workspace.diagnosticRuns || []).filter(
    (x) => x.companyId === companyId,
  ).length;
  const confirmed = window.confirm(
    `确认删除“${company.name || "未命名公司"}”研究项目？\n\n将同时删除 ${evidenceCount} 条证据、${caseCount} 个估值案例和 ${runCount} 个诊断版本。此操作无法撤销。`,
  );
  if (!confirmed) return;
  try {
    const response = await fetch(
      `api/companies/${encodeURIComponent(companyId)}`,
      { method: "DELETE" },
    );
    if (!response.ok) throw new Error("本地删除接口未响应");
    const payload = await response.json();
    data.workspace = payload.workspace || data.workspace;
  } catch {
    const removed = removeCompanyRecords(companyId);
    await persistWorkspace(
      `删除研究项目：${company.name}（证据${removed.evidence}、案例${removed.cases}、诊断${removed.runs}）`,
    );
  }
  state.selectedCompanyId = null;
  state.workspaceTab = "list";
  state.notice = `已删除“${company.name || "未命名公司"}”研究项目及关联记录。`;
  setView("workspace");
}
function handleWorkspaceAction(action, element) {
  if (action === "new") {
    state.workspaceDraft = freshCompany();
    state.editingCompanyId = null;
    state.workspaceTab = "editor";
    return setView("workspace");
  }
  if (action === "edit-company") {
    state.workspaceDraft = freshCompany(
      userCompany(state.selectedCompanyId) || {},
    );
    state.editingCompanyId = state.selectedCompanyId;
    state.workspaceTab = "editor";
    return setView("workspace");
  }
  if (action === "review-diagnostics") {
    state.workspaceTab = "review";
    return setView("workspace");
  }
  if (action === "back-workspace") {
    state.workspaceTab = "list";
    state.notice = "";
    return setView("workspace");
  }
  if (action === "back-company") {
    state.workspaceTab = "detail";
    return setView("company");
  }
  if (action === "add-evidence") {
    state.workspaceTab = "evidence";
    return setView("company");
  }
  if (action === "add-segment") {
    state.workspaceDraft = state.workspaceDraft || freshCompany();
    state.workspaceDraft.segments.push({
      id: uid("SEG"),
      name: "新分部",
      archetypeId: "",
      weight: 0,
    });
    return render();
  }
  if (action === "remove-segment") {
    const i = Number(element.dataset.segmentIndex);
    if (state.workspaceDraft?.segments?.length > 1)
      state.workspaceDraft.segments.splice(i, 1);
    return render();
  }
  if (action === "commit-import") return commitCompanyImport();
  if (action === "export")
    return downloadJson("industry-valuation-workspace.json", data.workspace);
  if (action === "export-company") {
    const c = userCompany(state.selectedCompanyId);
    if (c)
      downloadJson(`${c.ticker || c.name}-研究档案.json`, {
        company: c,
        evidence: data.workspace.evidence.filter((x) => x.companyId === c.id),
        valuationCases: data.workspace.valuationCases.filter(
          (x) => x.companyId === c.id,
        ),
        diagnosticRuns: (data.workspace.diagnosticRuns || []).filter(
          (x) => x.companyId === c.id,
        ),
        changes: data.workspace.changes.filter((x) => x.objectId === c.id),
      });
    return;
  }
  if (action === "download-template") {
    const csv =
      "name,ticker,market,industryStandard,industryNodeId,lifecycle,segmentName,archetypeId,segmentWeight,sourceDate,sourceType\n恒瑞医药,600276,A股,申万研究映射,SW-10-01,成熟经营,主营业务,maturepharma,1,2026-08-10,年报\n";
    downloadJson("company-import-template.csv", csv);
    return;
  }
  if (action === "diagnose-company") {
    const c = userCompany(state.selectedCompanyId);
    if (c)
      startDiagnostic({
        source: "研究档案重新诊断",
        company: c,
        seed: c.archetypeIds || [],
      });
    return;
  }
  if (action === "mark-scenario") {
    const record = (data.workspace.valuationCases || []).find(
      (x) => x.id === element.dataset.caseId,
    );
    if (record) {
      record.status = "情景已填写";
      record.updatedAt = now();
      persistWorkspace(
        `完成三情景：${userCompany(record.companyId)?.name || record.companyId}`,
      ).then(() => setView("company"));
    }
    return;
  }
  if (action === "mark-reviewed") {
    const c = userCompany(state.selectedCompanyId);
    if (c) {
      c.researchReviewedAt = now();
      c.status = "已复核";
      persistWorkspace(`标记研究已复核：${c.name}`).then(() =>
        setView("company"),
      );
    }
    return;
  }
}
load();

function captureCompanyDraft(form) {
  const d = state.workspaceDraft || freshCompany();
  d.name = form.elements.companyName?.value.trim() || "";
  d.ticker = form.elements.ticker?.value.trim() || "";
  d.market = form.elements.market?.value || d.market;
  d.lifecycle = form.elements.lifecycle?.value || d.lifecycle;
  d.industryStandard =
    form.elements.industryStandard?.value || d.industryStandard;
  d.industryNodeId = form.elements.industryNodeId?.value || d.industryNodeId;
  d.segments = [...form.querySelectorAll(".workspace-segment")].map((row) => ({
    id: row.dataset.segmentId || uid("SEG"),
    name:
      row.querySelector("[data-segment-name]")?.value.trim() || "未命名分部",
    archetypeId: row.querySelector("[data-segment-archetype]")?.value || "",
    weight: Math.max(
      0,
      Math.min(
        1,
        Number(row.querySelector("[data-segment-weight]")?.value || 1),
      ),
    ),
  }));
  d.archetypeIds = [
    ...new Set(d.segments.map((x) => x.archetypeId).filter(Boolean)),
  ];
  return d;
}

// Keep the persisted evidence object in sync after the API replaces the workspace payload.
async function saveEvidenceFormFixed(form) {
  const c = userCompany(form.dataset.companyId);
  if (!c) return;
  const evidence = {
    id: uid("EVD"),
    companyId: c.id,
    type: form.elements.type.value,
    title: form.elements.title.value.trim(),
    date: form.elements.date.value,
    page: form.elements.page.value.trim(),
    sourceUrl: form.elements.sourceUrl.value.trim(),
    notes: form.elements.notes.value.trim(),
    localPath: "",
    verified: false,
    createdAt: now(),
  };
  data.workspace.evidence = data.workspace.evidence || [];
  data.workspace.evidence.push(evidence);
  await persistWorkspace(`新增证据：${evidence.title || c.name}`);
  const file = form.elements.file.files?.[0];
  if (file) {
    const fd = new FormData();
    fd.append("companyId", c.id);
    fd.append("evidenceId", evidence.id);
    fd.append("file", file);
    try {
      const r = await fetch("api/attachments", { method: "POST", body: fd });
      if (!r.ok) throw new Error("附件上传失败");
      const payload = await r.json();
      const stored = data.workspace.evidence.find((x) => x.id === evidence.id);
      if (stored) stored.localPath = payload.path;
      await persistWorkspace(`上传附件：${file.name}`);
    } catch {
      state.notice = "附件接口不可用，证据文字已保存；请稍后重试附件上传。";
    }
  }
  state.workspaceTab = "detail";
  setView("company");
}

function enhanceCompanyDossier() {
  const c = userCompany(state.selectedCompanyId);
  if (!c) return;
  app.querySelectorAll(".dossier-segment").forEach((card, index) => {
    if (card.querySelector(".dossier-method-summary")) return;
    const a = arch(c.segments?.[index]?.archetypeId);
    if (!a) return;
    const g = playbook(a.id) || {};
    const m = g.methods || {};
    const block = document.createElement("div");
    block.className = "dossier-method-summary";
    block.innerHTML = `<p><b>主方法：</b>${escapeHtml((m.primary || a.primary || []).join(" / "))}</p><p><b>辅助/交叉：</b>${escapeHtml([...(m.secondary || a.secondary || []), ...(m.crossCheck || a.crossCheck || [])].filter((x, i, s) => s.indexOf(x) === i).join(" / ") || "待补充")}</p><p><b>禁用条件：</b>${escapeHtml(g.whyNot || a.avoid || "需结合生命周期和现金流复核")}</p>`;
    const button = card.querySelector("button");
    button ? card.insertBefore(block, button) : card.appendChild(block);
  });
  const cases = (data.workspace.valuationCases || []).filter(
    (record) => record.companyId === c.id,
  );
  app.querySelectorAll(".case-row").forEach((card, index) => {
    const record = cases[index];
    if (!record || card.querySelector(".case-template-version")) return;
    const version = document.createElement("span");
    version.className = "case-template-version";
    const isV3 = String(record.templateVersion || "").startsWith("3.");
    version.textContent = isV3
      ? `模板 v${record.templateVersion} · ${record.modelMode || "Company"}`
      : "v2旧副本 · 保留不覆盖";
    card.insertBefore(version, card.querySelector("a,button"));
    if (!isV3) {
      const recopy = document.createElement("button");
      recopy.className = "secondary mini-action";
      recopy.dataset.caseArchetype = record.archetypeId;
      recopy.textContent = "重新复制v3模板";
      card.appendChild(recopy);
    }
  });
}

function aboutView() {
  app.innerHTML = `<div class="section-head"><div><span class="tag">使用说明</span><h1>如何使用行业估值导航器</h1><p>先识别行业或公司，再判断商业模式、生命周期和分部结构，最后选择估值方法与Excel模型。</p></div><div class="research-actions"><button class="primary" data-nav="map">选择行业</button><button class="secondary" data-nav="workspace">我的研究</button></div></div><div class="about-layout"><section class="result-card about-card"><div class="card-kicker">推荐流程</div><h2>从行业判断到公司估值档案</h2><ol class="about-steps"><li><b>选择行业或输入公司</b><span>行业地图支持申万和GICS；公司入口支持公司库搜索和未知公司诊断。</span></li><li><b>识别商业模式与生命周期</b><span>不要只按行业名称套方法，要看收入来源、现金流阶段、资产结构、周期性和监管约束。</span></li><li><b>必要时完成边界辨析</b><span>基础路径为已知行业5题、未知公司9题；只有前两名候选接近时追加3题，单次最多12题。</span></li><li><b>查看并复核作战卡</b><span>比较候选原型、关键分界和反事实提示；答案有误可单题修改并自动重新路由。</span></li><li><b>进入Excel模型</b><span>教学模板只读；在“我的研究”中建立估值案例时，系统会复制公司专属模型副本。</span></li><li><b>登记证据并复盘版本</b><span>手工记录来源、页码和事实/假设标签，完成三情景、人工复核和版本复盘。</span></li></ol></section><aside class="result-card about-card"><div class="card-kicker">两个主要入口</div><h2>先从你知道的开始</h2><div class="about-entry"><b>我知道行业</b><p>适合先学习“某行业通常用什么方法、为什么适用、何时失效”。</p><button class="secondary" data-nav="map">打开行业地图</button></div><div class="about-entry"><b>我知道公司</b><p>适合直接建立公司档案，补充业务分部，再生成估值案例。</p><button class="secondary" data-nav="workspace">打开我的研究</button></div></aside></div><div class="about-layout"><section class="result-card about-card"><div class="card-kicker">我的研究</div><h2>公司档案怎么建立</h2><ul class="compact-list"><li>按“诊断、数据、证据、模型、情景、复核”六步推进。</li><li>同一家公司可以添加多个业务分部，并分别选择估值原型；混合业务保留SOTP结构。</li><li>匹配清晰度、信息完整度和证据可靠度是三个不同指标，都不是正确率。</li><li>在“诊断复盘”查看一致率、混淆原型和最常修改的问题。</li></ul><div class="form-actions"><button class="primary" data-workspace-action="new">新建公司档案</button><button class="secondary" data-workspace-action="review-diagnostics">打开诊断复盘</button></div></section><section class="result-card about-card"><div class="card-kicker">导入与证据</div><h2>CSV/XLSX和附件</h2><ul class="compact-list"><li>导入前会预览接受、重复冲突和错误行，不会直接覆盖已有档案。</li><li>来源类型分为事实、管理层指引、市场预期、内部假设和公式推导。</li><li>网页只支持手动打开和摘录，不会自动抓取数据。</li><li>所有工作区数据保存在项目本地，可导出JSON作为备份。</li></ul><div class="notice">系统不自动生成投资结论，只输出方法选择、建模框架和证据边界。</div></section></div><section class="result-card about-card"><div class="card-kicker">模型等级</div><h2>教学演示版、研究候选版和研究可用版</h2><ul class="compact-list"><li>教学演示版：结构和公式可运行，示例数据不代表最新事实。</li><li>研究候选版：进入重点升级清单，但真实数据和人工勾稽尚未完成。</li><li>研究可用版：只有真实披露、来源台账、关键公式和估值勾稽全部人工复核后才能标记。</li></ul></section><section class="result-card about-card"><div class="card-kicker">学习与归档</div><h2>如何继续深入</h2><div class="learning-tabs"><div><b>概念</b><p>理解估值方法的经济含义。</p></div><div><b>判断</b><p>学习为什么适用、何时失效。</p></div><div><b>建模</b><p>按经营驱动填写对应Excel模型。</p></div><div><b>实战</b><p>登记来源、做情景和版本复盘。</p></div></div><p class="form-help">旧版课程和交易内容仍保存在项目内的 archive/v0.1-course-first，不作为默认入口。</p></section>`;
}

function enhanceHomeCompanyDirectory() {
  const grid = document.querySelector(".entry-grid");
  if (!grid) return;
  if (!document.querySelector("#representativeCompanies")) {
    grid.insertAdjacentHTML(
      "afterend",
      `<section id="representativeCompanies" class="representative-directory"></section>`,
    );
  }
  renderRepresentativeCompanies();
}
function representativeCompanies(market, limit = 4) {
  const rows = data.companies.filter((x) => x.market === market);
  const picked = [];
  const seen = new Set();
  for (const row of rows.filter((x) =>
    String(x.verificationStatus || "").startsWith("人工核验"),
  )) {
    const key = row.archetypeIds?.[0] || row.industryLabel || row.id;
    if (!seen.has(key)) {
      picked.push(row);
      seen.add(key);
    }
    if (picked.length >= limit) break;
  }
  for (const row of rows) {
    if (picked.length >= limit) break;
    if (!picked.some((x) => x.id === row.id)) picked.push(row);
  }
  return picked.slice(0, limit);
}
function selectPeerCompanies(
  market,
  archetypeIds,
  families,
  categories,
  limit = 3,
) {
  const ids = new Set(archetypeIds || []);
  const familySet = new Set(families || []);
  const categorySet = new Set(categories || []);
  const rank = (rows) =>
    rows.sort(
      (a, b) =>
        Number(String(b.verificationStatus || "").startsWith("人工核验")) -
        Number(String(a.verificationStatus || "").startsWith("人工核验")),
    );
  const exact = rank(
    data.companies.filter(
      (x) => x.market === market && x.archetypeIds?.some((id) => ids.has(id)),
    ),
  ).map((x) => ({ ...x, peerMatch: "同原型" }));
  const exactIds = new Set(exact.map((x) => x.id));
  const related = rank(
    data.companies.filter(
      (x) =>
        x.market === market &&
        !exactIds.has(x.id) &&
        x.archetypeIds?.some((id) => familySet.has(arch(id)?.family)),
    ),
  ).map((x) => ({ ...x, peerMatch: "同方法族·待复核" }));
  const usedIds = new Set([...exact, ...related].map((x) => x.id));
  const adjacent = rank(
    data.companies.filter(
      (x) =>
        x.market === market &&
        !usedIds.has(x.id) &&
        x.archetypeIds?.some((id) => categorySet.has(arch(id)?.category)),
    ),
  ).map((x) => ({ ...x, peerMatch: "同板块·待重分类" }));
  return [...exact, ...related, ...adjacent].slice(0, limit);
}
function companyQualityLabel(company) {
  if (String(company.verificationStatus || "").startsWith("人工核验"))
    return "人工核验代表公司";
  if (
    company.mappingStatus === "自动初筛" ||
    company.classificationStatus === "行业待补充"
  )
    return "原型待诊断";
  return company.verificationStatus || "待复核";
}
function confidenceBand(company) {
  const value = Number(company.mappingConfidence);
  if (!Number.isFinite(value)) return { label: "未评分", tone: "low" };
  if (value >= 70) return { label: `高 ${value}%`, tone: "high" };
  if (value >= 40) return { label: `中 ${value}%`, tone: "medium" };
  return { label: `低 ${value}%`, tone: "low" };
}
const companyMarketConfig = {
  A股: {
    tag: "沪深北全量证券主表",
    boards: ["all", "沪市主板", "深市主板", "科创板", "创业板", "北交所"],
  },
  港股: {
    tag: "HKEX 公司型证券主表",
    boards: ["all", "Main Board / GEM", "Stapled/Unit", "Depositary Receipt"],
  },
  美股: {
    tag: "NASDAQ / NYSE 公司型证券主表",
    boards: [
      "all",
      "NASDAQ",
      "NYSE",
      "NYSE American",
      "NYSE Arca",
      "Cboe",
      "IEX",
    ],
    field: "exchange",
  },
};
function companyDirectory() {
  const config =
    companyMarketConfig[state.companyMarket] || companyMarketConfig["A股"];
  const field = config.field || "board";
  return data.companies
    .filter(
      (x) =>
        x.market === state.companyMarket &&
        (state.companyBoard === "all" || x[field] === state.companyBoard),
    )
    .sort(
      (a, b) =>
        Number(String(b.verificationStatus || "").startsWith("人工核验")) -
          Number(String(a.verificationStatus || "").startsWith("人工核验")) ||
        String(a.exchange || "").localeCompare(String(b.exchange || "")) ||
        String(a.ticker || "").localeCompare(String(b.ticker || "")),
    );
}
function renderCompanyUniverse() {
  if (state.companyMarket === "all" || !state.companyDirectoryOpen) return "";
  const config = companyMarketConfig[state.companyMarket];
  const field = config.field || "board";
  const rows = companyDirectory();
  const marketRows = data.companies.filter(
    (x) => x.market === state.companyMarket,
  );
  const totalPages = Math.max(
    1,
    Math.ceil(rows.length / state.companyPageSize),
  );
  state.companyPage = Math.min(Math.max(1, state.companyPage), totalPages);
  const start = (state.companyPage - 1) * state.companyPageSize;
  const pageRows = rows.slice(start, start + state.companyPageSize);
  const first = Math.max(1, Math.min(state.companyPage - 2, totalPages - 4));
  const last = Math.min(totalPages, first + 4);
  const pages = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  return `<section id="companyUniverse" class="company-universe-browser"><div class="company-universe-head"><div><span class="tag">${config.tag}</span><h3>${state.companyMarket}公司目录</h3><p>当前筛选 ${rows.length.toLocaleString()} 条；只展示公司型证券，自动初筛记录点击后先完成经营特征诊断。</p></div><div class="company-board-tabs">${config.boards
    .map((board) => {
      const label = board === "all" ? "全部" : board;
      const count =
        board === "all"
          ? marketRows.length
          : marketRows.filter((x) => x[field] === board).length;
      return `<button class="company-board-tab ${state.companyBoard === board ? "active" : ""}" data-company-board="${escapeHtml(board)}">${escapeHtml(label)} ${count.toLocaleString()}</button>`;
    })
    .join("")}</div></div><div class="company-universe-grid">${pageRows
    .map((x) => {
      const confidence = confidenceBand(x);
      return `<button class="company-universe-card" data-company="${x.id}" data-company-board-value="${escapeHtml(x[field] || "")}"><span class="company-universe-card-head"><b>${escapeHtml(x.name)}</b><span class="confidence-badge ${confidence.tone}">${escapeHtml(confidence.label)}</span></span><span class="company-universe-code">${escapeHtml(x.ticker)} · ${escapeHtml(x.exchange || "")} · ${escapeHtml(x.board || "板块待补")}</span><span class="company-universe-archetype">${escapeHtml(arch(x.archetypeIds?.[0])?.name || "估值原型待诊断")}</span><span class="company-universe-status">${escapeHtml(companyQualityLabel(x))}</span></button>`;
    })
    .join(
      "",
    )}</div><div class="company-pagination"><button class="secondary" data-company-page="${Math.max(1, state.companyPage - 1)}" ${state.companyPage === 1 ? "disabled" : ""}>上一页</button><div class="company-page-numbers">${pages.map((page) => `<button class="company-page-number ${page === state.companyPage ? "active" : ""}" data-company-page="${page}">${page}</button>`).join("")}</div><span>第 ${state.companyPage} / ${totalPages} 页</span><button class="secondary" data-company-page="${Math.min(totalPages, state.companyPage + 1)}" ${state.companyPage === totalPages ? "disabled" : ""}>下一页</button></div></section>`;
}
function renderRepresentativeCompanies() {
  const root = document.querySelector("#representativeCompanies");
  if (!root) return;
  const markets = [
    { key: "A股", label: "A股" },
    { key: "港股", label: "港股" },
    { key: "美股", label: "美股" },
  ];
  const active = state.companyMarket;
  const counts = Object.fromEntries(
    markets.map((m) => [
      m.key,
      data.companies.filter((x) => x.market === m.key).length,
    ]),
  );
  const groups = (
    active === "all" ? markets : markets.filter((m) => m.key === active)
  )
    .map((m) => {
      const rows = representativeCompanies(m.key, 4);
      return `<section class="representative-group"><div class="representative-group-head"><div><span class="tag">${m.label}</span><h3>${m.label}代表公司</h3></div><span class="representative-count">公司库 ${counts[m.key].toLocaleString()} 家</span></div><div class="representative-company-grid">${rows.map((x) => `<button class="representative-company" data-company="${x.id}"><span class="representative-company-name">${escapeHtml(x.name)}</span><span class="representative-company-meta">${escapeHtml(x.ticker)} · ${m.label}${x.board ? ` · ${escapeHtml(x.board)}` : ""}</span><span class="representative-company-type">${escapeHtml(arch(x.archetypeIds?.[0])?.name || x.industryLabel || "待诊断")}</span></button>`).join("")}</div></section>`;
    })
    .join("");
  const directoryAction =
    active !== "all"
      ? `<button class="secondary" data-company-directory="${active}">浏览全部${active}</button>`
      : "";
  root.innerHTML = `<div class="representative-head"><div><span class="eyebrow">Company universe</span><h2>三地全量公司库</h2><p>A股覆盖沪深北，港股来自HKEX，美股来自Nasdaq Trader的交易所证券目录；仅保留公司型证券。代表案例可直接看作战卡，自动初筛记录先进入诊断。</p></div><div class="company-directory-actions"><div class="company-market-tabs"><button class="company-market-tab ${active === "all" ? "active" : ""}" data-company-market="all">全部 ${data.companies.length.toLocaleString()}</button>${markets.map((m) => `<button class="company-market-tab ${active === m.key ? "active" : ""}" data-company-market="${m.key}">${m.label} ${counts[m.key].toLocaleString()}</button>`).join("")}</div>${directoryAction}</div></div><div class="representative-groups">${groups}</div>${renderCompanyUniverse()}`;
}
