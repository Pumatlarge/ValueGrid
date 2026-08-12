const learning = (name, primary, drivers) => [
  { level: "概念", task: `理解${name}的收入形成、资产结构与现金流特征。` },
  { level: "判断", task: `识别何时采用${primary.join(" / ")}，以及方法失效的边界。` },
  { level: "建模", task: `用${drivers.join("、")}建立经营预测、估值与勾稽检查。` },
  { level: "实战", task: "完成三情景、关键敏感性、反向估值和证据缺口复盘。" }
];

const archetype = ({
  id,
  name,
  category,
  primary,
  secondary,
  crossCheck,
  logic,
  avoid,
  drivers,
  family,
  dataRequired,
  dataOptional,
  sensitivities,
  transaction,
  transactionScenarios
}) => ({
  id,
  name,
  category,
  primary,
  secondary,
  crossCheck,
  logic,
  avoid,
  drivers,
  family,
  dataRequired,
  dataOptional,
  sensitivities,
  transaction,
  transactionScenarios,
  learning: learning(name, primary, drivers)
});

export const expansionArchetypes = [
  archetype({
    id: "hospitality",
    name: "酒店餐饮与旅游",
    category: "消费服务",
    primary: ["单位经营驱动DCF", "EV/EBITDA"],
    secondary: ["P/E", "单房/单店/游客价值"],
    crossCheck: ["RevPAR/单店倍数", "反向DCF"],
    logic: "可售房晚、门店或景区承载量，叠加利用率、价格与成熟周期，决定收入、利润率和现金回收。",
    avoid: "只按总收入或静态P/E会混淆直营与加盟、成熟与新开资产，并忽略租赁负债和周期波动。",
    drivers: ["酒店/门店/景区数量", "入住率/翻台率/客流", "平均房价/客单价", "单体成熟周期", "加盟与直营结构", "租赁及维护资本开支"],
    family: "unit",
    dataRequired: ["3–5年门店或酒店分层数据", "同店、入住率和价格数据", "直营/加盟收入与利润", "租赁负债和资本开支", "淡旺季与区域结构"],
    dataOptional: ["预订渠道结构", "会员复购率", "在建项目和开店管线", "可比公司RevPAR/单店估值"],
    sensitivities: ["入住率/客流", "平均房价/客单价", "新开与成熟速度", "租赁及人工成本"],
    transaction: "IPO看同店与扩张质量；M&A看单体重叠和品牌协同；PPA关注品牌、特许经营权与客户关系；LBO仅适合成熟、现金流稳定的资产组合。",
    transactionScenarios: {
      IPO: "披露同店增长、成熟店利润率、直营/加盟结构和扩张回报。",
      "M&A": "逐单体评估区域重叠、品牌协同、租约和整合成本。",
      PPA: "识别品牌、管理合同、特许经营权和客户关系等无形资产。",
      LBO: "使用成熟资产现金流，压力测试需求、租金、维护资本开支和退出倍数。"
    }
  }),
  archetype({
    id: "distribution",
    name: "批发分销与医药商业",
    category: "渠道与流通",
    primary: ["营运资本驱动DCF", "EV/EBITDA"],
    secondary: ["P/E", "EV/Revenue"],
    crossCheck: ["ROIC-周转率框架", "反向DCF"],
    logic: "采购价差、库存和应收周转、客户覆盖与配送效率共同决定低毛利业务的资本回报和现金流。",
    avoid: "只比较收入规模或毛利率会忽略应收风险、两票制/集采影响、库存减值和供应商返利质量。",
    drivers: ["配送/分销量", "综合毛利率", "库存周转天数", "应收账款天数", "客户与终端覆盖", "配送及合规成本"],
    family: "working-capital",
    dataRequired: ["品类与区域收入", "采购与返利政策", "库存账龄", "应收账款账龄", "前五大客户/供应商", "经营现金流与授信"],
    dataOptional: ["终端覆盖数", "配送频次", "处方外流或集采影响", "可比公司周转率与ROIC"],
    sensitivities: ["毛利率", "应收账款天数", "库存周转天数", "坏账与库存减值"],
    transaction: "IPO重视收入真实性与周转；M&A重视区域网络和采购协同；PPA关注客户/供应商关系、牌照；LBO受低毛利和营运资本占用约束。",
    transactionScenarios: {
      IPO: "重点解释返利、收入确认、应收回款和库存账龄。",
      "M&A": "验证采购规模效应、区域网络协同和客户集中度。",
      PPA: "识别药品经营许可、客户合同和供应商关系。",
      LBO: "以现金转换周期而非会计利润约束杠杆，并压力测试授信收缩。"
    }
  }),
  archetype({
    id: "educationservices",
    name: "教育与专业服务",
    category: "消费服务",
    primary: ["合同/学员驱动DCF", "P/E"],
    secondary: ["EV/EBITDA", "EV/Revenue"],
    crossCheck: ["单学员/专业人员价值", "反向DCF"],
    logic: "招生或合同获取、续费、交付人员利用率、客单价与监管约束决定收入质量和经营杠杆。",
    avoid: "忽略预收款、合同负债、教师/顾问留存或监管变化的收入倍数，无法反映真实可持续性。",
    drivers: ["学员/合同数量", "续费率/合同留存", "客单价/费率", "教师/顾问利用率", "获客成本", "递延收入/合同负债"],
    family: "unit",
    dataRequired: ["学员或合同队列", "续费/留存数据", "收费与退款政策", "教师/顾问人数和薪酬", "获客费用", "监管与牌照状态"],
    dataOptional: ["课程/服务组合", "交付工时", "预收款期限结构", "可比公司单位经济"],
    sensitivities: ["续费/留存率", "客单价/费率", "获客成本", "人员利用率与薪酬率"],
    transaction: "IPO看收入确认与监管合规；M&A看关键人员和客户留存；PPA关注课程内容、品牌、合同与客户关系；LBO仅适合高续约、轻资产、现金转化稳定的业务。",
    transactionScenarios: {
      IPO: "解释预收款、退款、合同履约和监管许可。",
      "M&A": "设置关键人员、学员或客户留存及递延对价。",
      PPA: "识别课程内容、品牌、客户合同和竞业安排。",
      LBO: "以续费、预收现金和人员依赖程度决定杠杆承受力。"
    }
  }),
  archetype({
    id: "logisticsinfra",
    name: "物流、铁路与收费公路",
    category: "交通基础设施",
    primary: ["货量/车流驱动DCF", "EV/EBITDA"],
    secondary: ["项目NAV", "股息收益率"],
    crossCheck: ["单位线路/吞吐价值", "特许经营期DCF"],
    logic: "货量或车流、收费标准、线路/仓网利用率、特许经营期和维护资本开支决定基础设施现金流。",
    avoid: "不区分轻资产物流、重资产线路和特许经营权的统一P/E，会忽略期限、租赁与维保责任。",
    drivers: ["货量/车流量", "单票/通行费率", "仓网/线路利用率", "特许经营剩余期", "单位运输成本", "维护资本开支"],
    family: "infrastructure",
    dataRequired: ["线路/仓网/路产明细", "历史货量或车流", "收费政策与合同", "特许经营期限", "债务和租赁", "维护资本开支"],
    dataOptional: ["区域经济与货源结构", "客户集中度", "扩建项目", "可比基础设施交易"],
    sensitivities: ["货量/车流增长", "收费标准", "特许经营期", "资本开支与折现率"],
    transaction: "IPO披露同口径货量和路产期限；M&A逐资产估值；PPA关注特许经营权、客户合同；LBO适合长期可见现金流但受期限和债务契约约束。",
    transactionScenarios: {
      IPO: "分资产披露货量、收费、利用率和剩余经营期限。",
      "M&A": "逐线路、路产或仓网测算协同、债务和维护义务。",
      PPA: "识别特许经营权、客户合同和土地/线路相关权利。",
      LBO: "匹配债务期限与特许经营期，并压力测试货量和再融资。"
    }
  }),
  archetype({
    id: "fintech",
    name: "支付、金融科技与特色金融",
    category: "金融",
    primary: ["交易/AUM驱动DCF", "分部SOTP"],
    secondary: ["P/E", "EV/Revenue"],
    crossCheck: ["支付量/客户价值", "剩余收益或P/B-ROE"],
    logic: "支付或资产规模、费率、活跃客户、信用损失、监管资本与技术投入共同决定金融科技价值。",
    avoid: "把支付流水当收入、忽略备付金/信用风险，或对持牌信贷业务机械使用EV/Revenue都会高估价值。",
    drivers: ["交易支付额/AUM", "综合变现率", "活跃商户/客户", "获客与技术成本", "信用损失率", "监管资本/备付金"],
    family: "financial",
    dataRequired: ["分业务交易额或AUM", "费率和收入确认", "客户/商户留存", "信用资产质量", "监管资本与牌照", "科技及风控投入"],
    dataOptional: ["支付场景结构", "交叉销售率", "资金成本", "持牌同业可比估值"],
    sensitivities: ["支付量/AUM增长", "变现率", "信用损失率", "监管资本和资金成本"],
    transaction: "IPO需拆分技术与持牌金融业务；M&A看牌照、场景和数据协同；PPA关注客户关系、牌照与技术；传统LBO通常受监管资本和风险资产约束。",
    transactionScenarios: {
      IPO: "分拆支付、技术服务、信贷和资管口径，说明监管资本。",
      "M&A": "验证牌照可转移性、场景协同、数据合规和信用风险。",
      PPA: "识别客户关系、核心技术和合同，牌照通常需单独评估。",
      LBO: "持牌金融业务通常不适合传统杠杆收购；轻资产技术分部可单独分析。"
    }
  }),
  archetype({
    id: "defense",
    name: "航空航天与国防",
    category: "科技制造",
    primary: ["订单/型号驱动DCF", "EV/EBITDA"],
    secondary: ["P/E", "在手订单价值"],
    crossCheck: ["分部SOTP", "正常化利润倍数"],
    logic: "型号列装、在手订单、交付节奏、成本曲线和研发资本化决定军工企业的收入确认与长期盈利。",
    avoid: "只外推单年利润会忽略型号批产节奏、军品定价、验收回款、保密限制和一次性研发补偿。",
    drivers: ["在手订单", "型号交付量", "批产/验收节奏", "单套价格", "学习曲线与毛利率", "研发及产能投入"],
    family: "project",
    dataRequired: ["订单和合同负债", "主要型号与交付节点", "验收及收入确认政策", "客户和供应链集中", "研发及资本开支", "应收与回款周期"],
    dataOptional: ["列装规划", "产能利用率", "军贸订单", "同类型号或可比公司数据"],
    sensitivities: ["订单转化率", "交付/验收时点", "项目毛利率", "回款周期与研发投入"],
    transaction: "IPO重视订单可验证性和军品收入确认；M&A受保密、资质与审查约束；PPA关注资质、技术和订单关系；LBO通常受客户集中和现金流波动限制。",
    transactionScenarios: {
      IPO: "在合规边界内说明订单覆盖、交付、验收和回款。",
      "M&A": "评估军工资质、国家安全审查、技术协同和客户批准。",
      PPA: "识别技术、资质、订单关系和研发成果。",
      LBO: "采用低杠杆并压力测试订单延期、验收和回款。"
    }
  }),
  archetype({
    id: "processmaterials",
    name: "化工与流程材料",
    category: "资源与材料",
    primary: ["价差/产能周期DCF", "中周期EV/EBITDA"],
    secondary: ["P/B", "重置成本"],
    crossCheck: ["吨产能价值", "中周期ROIC"],
    logic: "产能、开工率、产品—原料价差、能源成本、良率与环保资本开支决定流程材料的中周期现金流。",
    avoid: "用现货价差下的单年P/E，或不区分商品材料与高附加值配方材料，会放大周期和产品结构偏差。",
    drivers: ["有效产能", "开工率", "产品价格", "原料与能源成本", "产品收率/结构", "维持及环保资本开支"],
    family: "cycle",
    dataRequired: ["分产品产能与产量", "历史价格和价差", "原料/能源采购", "开工率和收率", "库存与检修", "环保及维持资本开支"],
    dataOptional: ["行业新增产能", "成本曲线位置", "客户认证与配方壁垒", "重置成本与交易可比"],
    sensitivities: ["产品—原料价差", "开工率", "能源成本", "新增产能与资本开支"],
    transaction: "IPO需展示中周期盈利；M&A看产能、配方和成本协同；PPA关注配方、客户认证与产能许可；LBO必须使用低谷价差和环保资本开支压力测试。",
    transactionScenarios: {
      IPO: "披露分产品产能、价差、检修和中周期盈利。",
      "M&A": "验证成本协同、产能许可、客户认证和环保负债。",
      PPA: "识别专利/配方、客户关系和产能许可，审视环境义务。",
      LBO: "使用低谷价差、低开工率和高能源成本测算债务承受力。"
    }
  }),
  archetype({
    id: "midstreamrefining",
    name: "炼化、贸易与中游",
    category: "资源与材料",
    primary: ["分部SOTP", "中周期EV/EBITDA"],
    secondary: ["炼化价差DCF", "管网/仓储项目DCF"],
    crossCheck: ["重置成本", "单位加工/吞吐能力价值"],
    logic: "炼化加工量与价差、贸易周转、仓储管网吞吐和监管回报具有不同风险，应分部建模后汇总价值。",
    avoid: "对上游、炼化、贸易和管输采用同一油价敏感度或统一P/E，会掩盖库存损益、价差与监管现金流差异。",
    drivers: ["原油加工/吞吐量", "炼化综合价差", "成品率与产品结构", "贸易周转及单位利润", "仓储管网利用率", "库存与维持资本开支"],
    family: "sotp",
    dataRequired: ["炼化、贸易、中游分部数据", "加工量和产品收率", "采购/销售定价机制", "库存计价与套保", "管网/仓储合同", "分部资本开支与债务"],
    dataOptional: ["区域成品油供需", "裂解价差", "贸易对手方敞口", "管网监管回报与可比交易"],
    sensitivities: ["炼化价差", "加工/吞吐量", "库存损益", "油价与营运资本占用"],
    transaction: "IPO需拆分库存和分部利润；M&A逐资产和合同估值；PPA关注客户合同、仓储管网权利和环保义务；LBO更适合合同化中游资产，不宜用炼化峰值利润加杠杆。",
    transactionScenarios: {
      IPO: "分拆炼化、贸易、中游收入，剔除库存损益说明正常化盈利。",
      "M&A": "逐装置、仓储、管网和贸易合同评估协同、债务及环保负债。",
      PPA: "识别客户合同、特许/管输权利，并确认弃置和环境义务。",
      LBO: "合同化中游资产可按稳定现金流分析；炼化与贸易需按低谷价差限制杠杆。"
    }
  })
];

const mapping = (industryId, archetypeId, reason) => ({
  industryId,
  archetypeIds: [archetypeId],
  weight: 1,
  rule: `行业经营特征初筛：${reason}；仍需结合商业模式、生命周期和业务分部问卷确认。`
});

export const expansionIndustryMappings = [
  mapping("SW-02-01", "processmaterials", "化学原料以产能、开工率和产品—原料价差驱动"),
  mapping("SW-02-02", "processmaterials", "化学制品需拆分产品结构、收率与配方溢价"),
  mapping("SW-02-03", "processmaterials", "农化品受产能周期、原料价差和库存影响"),
  mapping("SW-02-04", "processmaterials", "塑料属于典型流程材料与价差业务"),
  mapping("SW-02-05", "processmaterials", "橡胶受原料、加工价差和开工率驱动"),
  mapping("SW-05-05", "processmaterials", "电子化学品兼具流程产能和客户认证壁垒"),
  mapping("SW-10-06", "distribution", "医药商业为低毛利、高周转、强合规的分销业务"),
  mapping("SW-12-03", "logisticsinfra", "物流价值来自货量、单票收入、网络利用率和周转效率"),
  mapping("SW-12-04", "logisticsinfra", "铁路公路以车流/货流、收费和经营期限驱动"),
  mapping("SW-15-01", "hospitality", "旅游景区以客流、客单价、容量和季节性驱动"),
  mapping("SW-15-02", "hospitality", "酒店餐饮以单体数量、利用率、价格和成熟期驱动"),
  mapping("SW-15-03", "educationservices", "教育以学员、续费、客单价和交付资源驱动"),
  mapping("SW-15-04", "educationservices", "专业服务以合同留存、费率和专业人员利用率驱动"),
  mapping("SW-17-01", "processmaterials", "水泥为产能、开工、区域价格和能源成本驱动的流程材料"),
  mapping("SW-17-02", "processmaterials", "玻璃玻纤需按产线、价差、良率和能源成本建模"),
  mapping("SW-17-03", "processmaterials", "装修建材需识别产能、产品结构、渠道与原料成本"),
  mapping("SW-20-01", "defense", "航空装备以型号、订单、交付和验收驱动"),
  mapping("SW-20-02", "defense", "航海装备受军工订单、项目周期和验收回款驱动"),
  mapping("SW-20-03", "defense", "地面兵装以型号列装和批产学习曲线驱动"),
  mapping("SW-20-04", "defense", "军工电子以型号配套、订单和研发投入驱动"),
  mapping("SW-25-03", "fintech", "多元金融需拆分支付、科技、信贷和资管业务"),
  mapping("SW-29-03", "midstreamrefining", "炼化及贸易需分拆加工价差、贸易周转和中游资产")
];

const companyRule = (ruleId, archetypeId, swLeafNames, gicsLabels, marketAliases, rationale) => ({
  ruleId,
  archetypeId,
  matchMode: "normalized-exact-label",
  swLeafNames,
  gicsLabels,
  marketAliases,
  rationale
});

export const expansionCompanyIndustryRules = [
  companyRule(
    "candidate-hospitality",
    "hospitality",
    ["旅游及景区", "酒店餐饮"],
    ["Hotels, Resorts & Cruise Lines", "Restaurants", "Casinos & Gaming", "Leisure Facilities", "Travel Services"],
    ["旅游及消闲设施", "酒店、餐馆与休闲", "酒店、度假村与豪华游轮", "餐馆"],
    "客流或单体利用率、价格与成熟周期是共同估值起点"
  ),
  companyRule(
    "candidate-distribution",
    "distribution",
    ["医药商业"],
    ["Health Care Distributors", "Trading Companies & Distributors", "Food Distributors"],
    ["医药商业Ⅱ", "医疗保健分销商", "贸易公司与经销商", "食品分销商"],
    "分销业务以价差、周转、终端覆盖和营运资本驱动"
  ),
  companyRule(
    "candidate-education-services",
    "educationservices",
    ["教育", "专业服务"],
    ["Education Services", "Research & Consulting Services", "Human Resource & Employment Services", "Diversified Support Services"],
    ["教育服务", "研究和咨询服务", "人力资源与就业服务", "综合支持服务"],
    "学员或合同留存、费率和专业人员利用率驱动价值"
  ),
  companyRule(
    "candidate-logistics-infrastructure",
    "logisticsinfra",
    ["物流", "铁路公路"],
    ["Air Freight & Logistics", "Cargo Ground Transportation", "Passenger Ground Transportation", "Rail Transportation", "Highways & Railtracks"],
    ["航空货运与物流", "货运地面运输", "客运地面运输", "铁路运输", "公路与铁路"],
    "货量或车流、费率、网络利用率和经营期限驱动价值"
  ),
  companyRule(
    "candidate-fintech",
    "fintech",
    ["多元金融"],
    ["Transaction & Payment Processing Services", "Financial Exchanges & Data", "Consumer Finance", "Specialized Finance", "Mortgage Finance"],
    ["交易与支付处理服务", "金融交易所和数据", "消费金融", "专业金融", "抵押金融"],
    "交易规模、费率、信用风险和监管资本共同决定价值"
  ),
  companyRule(
    "candidate-defense",
    "defense",
    ["航空装备", "航海装备", "地面兵装", "军工电子"],
    ["Aerospace & Defense"],
    ["航空装备Ⅱ", "航海装备Ⅱ", "地面兵装Ⅱ", "军工电子Ⅱ", "航空航天与国防"],
    "型号、订单、批产交付和验收回款决定军工企业价值"
  ),
  companyRule(
    "candidate-process-materials",
    "processmaterials",
    ["化学原料", "化学制品", "农化制品", "塑料", "橡胶", "电子化学品", "水泥", "玻璃玻纤", "装修建材"],
    ["Commodity Chemicals", "Diversified Chemicals", "Specialty Chemicals", "Industrial Gases", "Fertilizers & Agricultural Chemicals", "Construction Materials", "Paper Products"],
    ["基础化工", "电子化学品Ⅱ", "水泥Ⅱ", "玻璃玻纤", "装修建材", "商品化工", "多元化工", "特种化工", "工业气体", "化肥与农用化工", "建筑材料", "纸制品"],
    "产能、开工率、产品—原料价差、收率和环保资本开支驱动价值"
  ),
  companyRule(
    "candidate-midstream-refining",
    "midstreamrefining",
    ["炼化及贸易"],
    ["Oil & Gas Refining & Marketing", "Oil & Gas Storage & Transportation", "Integrated Oil & Gas"],
    ["炼化及贸易Ⅱ", "石油天然气炼制与营销", "石油天然气储运", "综合石油与天然气"],
    "炼化价差、贸易周转和合同化中游现金流需要分部估值"
  )
];

export const normalizeCompanyIndustryLabel = (value) => String(value ?? "")
  .normalize("NFKC")
  .trim()
  .toLocaleLowerCase("en-US")
  .replace(/\s+/g, " ")
  .replace(/[ⅡⅢⅣ]+$/u, "");

const companyRuleLabelSets = new Map(expansionCompanyIndustryRules.map((rule) => [
  rule.ruleId,
  new Set([...rule.swLeafNames, ...rule.gicsLabels, ...rule.marketAliases].map(normalizeCompanyIndustryLabel))
]));

export const matchExpansionCompanyIndustry = (industryLabel) => {
  const normalized = normalizeCompanyIndustryLabel(industryLabel);
  if (!normalized) return null;
  return expansionCompanyIndustryRules.find((rule) => companyRuleLabelSets.get(rule.ruleId).has(normalized)) ?? null;
};

export const isManuallyVerifiedCompany = (company) => [
  company.verificationStatus,
  company.mappingStatus,
  company.classificationStatus
].some((value) => String(value ?? "").includes("人工核验"));

export const isAutomaticCandidateSegment = (company) => Array.isArray(company.segments)
  && company.segments.length === 1
  && /(自动初筛|行业初筛)/u.test(String(company.segments[0]?.name ?? ""));

export const remapExpansionCompanyCandidate = (company) => {
  if (isManuallyVerifiedCompany(company)) return { company, rule: null, changed: false, segmentChanged: false };
  const rule = matchExpansionCompanyIndustry(company.industryLabel);
  if (!rule) return { company, rule: null, changed: false, segmentChanged: false };
  const archetypeIdsChanged = company.archetypeIds?.length !== 1 || company.archetypeIds[0] !== rule.archetypeId;
  const segmentEligible = isAutomaticCandidateSegment(company);
  const segmentChanged = segmentEligible && company.segments[0].archetypeId !== rule.archetypeId;
  if (!archetypeIdsChanged && !segmentChanged) return { company, rule, changed: false, segmentChanged: false };
  return {
    company: {
      ...company,
      archetypeIds: [rule.archetypeId],
      ...(segmentChanged ? {
        segments: [{ ...company.segments[0], archetypeId: rule.archetypeId }]
      } : {})
    },
    rule,
    changed: true,
    segmentChanged
  };
};

export const expansionModelDefinitions = expansionArchetypes.map((item, index) => ({
  modelId: `M${String(index + 33).padStart(2, "0")}`,
  archetypeId: item.id,
  name: item.name,
  file: `workbooks/models/${String(index + 33).padStart(2, "0")}-${item.id}-${item.name}.xlsx`,
  version: "2.1",
  status: "screen-grade",
  inputMode: "手工输入+教学示例",
  sheets: ["Cover", "Assumptions", "Drivers", "Forecast", "Valuation", "Scenarios", "Transaction", "Checks", "Sources"]
}));

export const expansionMetadata = {
  version: "2.1",
  asOf: "2026-08-11",
  archetypeCount: 40,
  note: "在原32类估值原型上增量增加8类基础原型；行业映射仍需通过商业模式、生命周期和分部诊断确认。"
};
