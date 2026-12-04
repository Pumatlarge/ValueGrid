const d = (
  key,
  label,
  unit,
  start,
  change,
  evolution = "growth",
  options = {},
) => ({
  key,
  label,
  unit,
  start,
  change,
  evolution,
  required: true,
  ...options,
});
const r = (key, label, unit, formula, options = {}) => ({
  key,
  label,
  unit,
  formula,
  ...options,
});
const def = (id, type, valuation, drivers, rows, options = {}) => ({
  id,
  type,
  valuation,
  drivers,
  rows,
  periods: { historical: 3, forecast: 5, longTail: options.longTail || 0 },
  modules: options.modules || [],
  shockTests: options.shockTests || [],
  scenarioLabels: options.scenarioLabels || [
    "业务量 / 规模",
    "利润率 / 现金转化",
    "折现率 / 估值参数",
  ],
  reverseMetric: options.reverseMetric || "隐含收入增长率",
  ...options,
});

const tax = "{a:tax}";

export const MODEL_DEFINITIONS = [
  def(
    "stable",
    "operating",
    "dcf",
    [
      d("volume", "销量 / 客户数", "number", 100, 0.06),
      d("price", "单价", "money", 10, 0.03),
      d("grossMargin", "毛利率", "percent", 0.42, 0.005, "step"),
      d("opexRate", "费用率", "percent", 0.22, -0.003, "step"),
      d("capex", "资本开支", "money", 55, 0.04),
      d("nwcDays", "净营运资本天数", "days", 35, -1, "add"),
    ],
    [
      r("revenue", "营业收入", "money", "{d:volume}*{d:price}"),
      r("grossProfit", "毛利", "money", "{r:revenue}*{d:grossMargin}"),
      r("opex", "经营费用", "money", "-{r:revenue}*{d:opexRate}"),
      r("ebitda", "EBITDA", "money", "{r:grossProfit}+{r:opex}"),
      r("nwc", "净营运资本", "money", "{r:revenue}*{d:nwcDays}/365"),
      r("changeNwc", "净营运资本变动", "money", "-({r:nwc}-{p:nwc})"),
      r("capex", "资本开支", "money", "-{d:capex}"),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")+{r:changeNwc}+{r:capex}",
      ),
    ],
    {
      modules: ["WorkingCapital", "PP&E", "Debt", "Statements"],
      shockTests: ["volume:+", "grossMargin:+", "capex:-"],
    },
  ),

  def(
    "brand",
    "operating",
    "dcf",
    [
      d("volume", "销量", "number", 105, 0.07),
      d("price", "均价", "money", 12, 0.04),
      d("channelMix", "直营 / 高毛利渠道占比", "percent", 0.35, 0.02, "step"),
      d("repeatRate", "复购率", "percent", 0.58, 0.015, "step"),
      d("grossMargin", "毛利率", "percent", 0.58, 0.004, "step"),
      d("sellingRate", "销售费用率", "percent", 0.24, -0.002, "step"),
    ],
    [
      r(
        "effectiveVolume",
        "复购调整销量",
        "number",
        "{d:volume}*(0.65+{d:repeatRate})",
      ),
      r(
        "revenue",
        "品牌收入",
        "money",
        "{r:effectiveVolume}*{d:price}*(1+{d:channelMix}*0.08)",
      ),
      r("grossProfit", "毛利", "money", "{r:revenue}*{d:grossMargin}"),
      r("selling", "销售与品牌投放", "money", "-{r:revenue}*{d:sellingRate}"),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:grossProfit}+{r:selling}-{r:revenue}*0.08",
      ),
      r("capex", "维持性资本开支", "money", "-{r:revenue}*0.025"),
      r(
        "changeNwc",
        "渠道营运资本变动",
        "money",
        "-({r:revenue}-{p:revenue})*0.08",
      ),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")+{r:capex}+{r:changeNwc}",
      ),
    ],
    {
      modules: ["Segments", "WorkingCapital", "Statements"],
      shockTests: ["volume:+", "grossMargin:+", "sellingRate:-"],
      scenarioLabels: ["销量与复购", "均价与渠道毛利", "品牌估值参数"],
    },
  ),

  def(
    "retail",
    "unit",
    "dcf",
    [
      d("openingStores", "期初门店", "number", 500, 0.05),
      d("netOpenings", "净开店", "number", 35, 0.03),
      d("sameStore", "同店增长", "percent", 0.04, 0, "flat"),
      d("ticket", "客单价", "money", 85, 0.03),
      d("matureMargin", "成熟店EBITDA率", "percent", 0.16, 0.005, "step"),
      d("leaseRate", "租赁及店务成本率", "percent", 0.09, 0, "flat"),
    ],
    [
      r("stores", "期末门店", "number", "{d:openingStores}+{d:netOpenings}"),
      r(
        "matureSales",
        "成熟店销售额",
        "money",
        "{d:openingStores}*{d:ticket}*(1+{d:sameStore})",
      ),
      r("newSales", "新店销售额", "money", "{d:netOpenings}*{d:ticket}*0.45"),
      r("revenue", "营业收入", "money", "{r:matureSales}+{r:newSales}"),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:revenue}*{d:matureMargin}-{r:revenue}*{d:leaseRate}",
      ),
      r(
        "capex",
        "新店及维护资本开支",
        "money",
        "-{d:netOpenings}*1.8-{r:revenue}*0.02",
      ),
      r("fcf", "自由现金流", "money", "{r:ebitda}*(1-" + tax + ")+{r:capex}"),
    ],
    {
      modules: ["Segments", "PP&E", "Debt", "Statements"],
      shockTests: ["netOpenings:+", "sameStore:+", "leaseRate:-"],
      scenarioLabels: [
        "净开店与同店",
        "客单价与成熟店利润",
        "租赁 / EV-EBITDA",
      ],
    },
  ),

  def(
    "saas",
    "subscription",
    "dcf",
    [
      d("beginArr", "期初ARR", "money", 900, 0.12),
      d("newArr", "新增ARR", "money", 180, 0.08),
      d("nrr", "净收入留存率", "percent", 1.08, 0.01, "step", { max: 1.5 }),
      d("churn", "流失率", "percent", 0.08, -0.005, "step"),
      d("grossMargin", "毛利率", "percent", 0.78, 0.005, "step"),
      d(
        "salesEfficiency",
        "销售效率（新增ARR/获客支出）",
        "multiple",
        0.85,
        0.03,
        "add",
      ),
    ],
    [
      r(
        "startArr",
        "期初ARR",
        "money",
        "IF({year}={firstForecastYear},{d:beginArr},{p:endArr})",
      ),
      r(
        "expansion",
        "扩容ARR",
        "money",
        "{r:startArr}*MAX(0,{d:nrr}-1+{d:churn})",
      ),
      r("lostArr", "流失ARR", "money", "-{r:startArr}*{d:churn}"),
      r(
        "endArr",
        "期末ARR",
        "money",
        "{r:startArr}+{d:newArr}+{r:expansion}+{r:lostArr}",
      ),
      r("revenue", "订阅收入", "money", "({r:startArr}+{r:endArr})/2"),
      r("grossProfit", "毛利", "money", "{r:revenue}*{d:grossMargin}"),
      r(
        "sales",
        "获客支出",
        "money",
        "-{d:newArr}/MAX(0.1,{d:salesEfficiency})",
      ),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:grossProfit}+{r:sales}-{r:revenue}*0.22",
      ),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")-{r:revenue}*0.04",
      ),
    ],
    {
      modules: ["Segments", "Statements"],
      shockTests: ["newArr:+", "nrr:+", "grossMargin:+"],
      scenarioLabels: ["新增ARR与留存", "毛利与销售效率", "EV/Revenue与WACC"],
      reverseMetric: "隐含净收入留存率",
    },
  ),

  def(
    "platform",
    "platform",
    "dcf",
    [
      d("users", "活跃用户", "number", 120, 0.1),
      d("frequency", "交易频次", "number", 18, 0.04),
      d("ticket", "客单价", "money", 65, 0.03),
      d("gmv", "其他GMV调整", "percent", 0.02, 0, "flat"),
      d("takeRate", "抽佣率", "percent", 0.035, 0.001, "step"),
      d("fulfillmentRate", "履约与获客成本率", "percent", 0.58, -0.01, "step"),
    ],
    [
      r(
        "gmv",
        "平台GMV",
        "money",
        "{d:users}*{d:frequency}*{d:ticket}*(1+{d:gmv})",
      ),
      r("revenue", "平台收入", "money", "{r:gmv}*{d:takeRate}"),
      r(
        "transactionCost",
        "履约与获客成本",
        "money",
        "-{r:revenue}*{d:fulfillmentRate}",
      ),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:revenue}+{r:transactionCost}-{r:revenue}*0.12",
      ),
      r("capex", "技术投入", "money", "-{r:revenue}*0.05"),
      r("fcf", "自由现金流", "money", "{r:ebitda}*(1-" + tax + ")+{r:capex}"),
    ],
    {
      modules: ["Segments", "Statements"],
      shockTests: ["users:+", "takeRate:+", "fulfillmentRate:-"],
      reverseMetric: "隐含平台变现率",
    },
  ),

  def(
    "media",
    "segments",
    "sotp",
    [
      d("users", "月活 / 付费用户", "number", 180, 0.08),
      d("arpu", "ARPU", "money", 28, 0.04),
      d("adLoad", "广告加载率", "percent", 0.18, 0.01, "step"),
      d("contentLaunch", "内容 / 游戏上线数", "number", 24, 0.05),
      d("deferredRate", "递延收入占比", "percent", 0.16, 0, "flat"),
      d("contentCost", "内容成本率", "percent", 0.42, -0.005, "step"),
    ],
    [
      r("userRevenue", "用户变现收入", "money", "{d:users}*{d:arpu}"),
      r("adRevenue", "广告收入", "money", "{d:users}*{d:arpu}*{d:adLoad}"),
      r("contentRevenue", "内容与游戏收入", "money", "{d:contentLaunch}*18"),
      r(
        "revenue",
        "确认收入",
        "money",
        "({r:userRevenue}+{r:adRevenue}+{r:contentRevenue})*(1-{d:deferredRate})",
      ),
      r("contentExpense", "内容成本", "money", "-{r:revenue}*{d:contentCost}"),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:revenue}+{r:contentExpense}-{r:revenue}*0.2",
      ),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")-{r:revenue}*0.05",
      ),
    ],
    {
      modules: ["Segments", "Statements"],
      shockTests: ["users:+", "arpu:+", "contentCost:-"],
      scenarioLabels: ["用户与ARPU", "内容成本与递延", "分部估值倍数"],
    },
  ),

  def(
    "semiconductor",
    "cycle",
    "dcf",
    [
      d("shipments", "晶圆 / 芯片出货", "number", 100, 0.08),
      d("asp", "ASP", "money", 22, 0.02),
      d("capacity", "产能", "number", 125, 0.05),
      d("utilization", "利用率", "percent", 0.78, 0.015, "step"),
      d("yield", "良率", "percent", 0.91, 0.005, "step"),
      d("capex", "资本开支", "money", 420, -0.03),
    ],
    [
      r(
        "availableUnits",
        "可售产出",
        "number",
        "MIN({d:shipments},{d:capacity}*{d:utilization}*{d:yield})",
      ),
      r("revenue", "营业收入", "money", "{r:availableUnits}*{d:asp}"),
      r(
        "variableCost",
        "变动成本",
        "money",
        "-{r:revenue}*(0.28+0.18*(1-{d:yield}))",
      ),
      r("fixedCost", "固定制造成本", "money", "-{d:capacity}*3.2"),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:revenue}+{r:variableCost}+{r:fixedCost}",
      ),
      r("depreciation", "折旧", "money", "-{d:capex}*0.55"),
      r("capex", "资本开支", "money", "-{d:capex}"),
      r(
        "fcf",
        "自由现金流",
        "money",
        "({r:ebitda}+{r:depreciation})*(1-" +
          tax +
          ")-{r:depreciation}+{r:capex}",
      ),
    ],
    {
      modules: ["PP&E", "WorkingCapital", "Debt", "Statements"],
      shockTests: ["asp:+", "yield:+", "capex:-"],
      scenarioLabels: ["出货与利用率", "ASP与良率", "WACC与中周期倍数"],
      reverseMetric: "隐含晶圆厂利用率",
    },
  ),

  def(
    "hardware",
    "unit",
    "dcf",
    [
      d("units", "出货量", "number", 140, 0.06),
      d("asp", "ASP", "money", 16, 0.01),
      d("premiumMix", "高端产品占比", "percent", 0.32, 0.02, "step"),
      d("bom", "单位BOM成本", "money", 8.2, -0.01),
      d("inventoryDays", "库存周转天数", "days", 52, -2, "add"),
      d("rndRate", "研发费用率", "percent", 0.11, 0, "flat"),
    ],
    [
      r("blendedAsp", "组合ASP", "money", "{d:asp}*(1+{d:premiumMix}*0.15)"),
      r("revenue", "营业收入", "money", "{d:units}*{r:blendedAsp}"),
      r("bomCost", "BOM与制造成本", "money", "-{d:units}*{d:bom}"),
      r("rnd", "研发费用", "money", "-{r:revenue}*{d:rndRate}"),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:revenue}+{r:bomCost}+{r:rnd}-{r:revenue}*0.12",
      ),
      r("inventory", "库存占用", "money", "-{r:revenue}*{d:inventoryDays}/365"),
      r("capex", "资本开支", "money", "-{r:revenue}*0.035"),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")+({r:inventory}-{p:inventory})+{r:capex}",
      ),
    ],
    {
      modules: ["Segments", "WorkingCapital", "Statements"],
      shockTests: ["units:+", "premiumMix:+", "bom:-"],
    },
  ),

  def(
    "cyclical",
    "cycle",
    "dcf",
    [
      d("capacity", "有效产能", "number", 1000, 0.02),
      d("utilization", "开工率", "percent", 0.78, 0.01, "step"),
      d("price", "产品价格", "money", 1.25, 0.01),
      d("unitCost", "单位成本", "money", 0.78, 0.015),
      d("inventoryDays", "库存天数", "days", 48, -1, "add"),
      d("maintenanceCapex", "维持性资本开支", "money", 85, 0.02),
    ],
    [
      r("production", "产量", "number", "{d:capacity}*{d:utilization}"),
      r("revenue", "营业收入", "money", "{r:production}*{d:price}"),
      r("cashCost", "现金成本", "money", "-{r:production}*{d:unitCost}"),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:revenue}+{r:cashCost}-{d:capacity}*0.08",
      ),
      r("inventory", "库存占用", "money", "{r:revenue}*{d:inventoryDays}/365"),
      r(
        "changeInventory",
        "库存变动",
        "money",
        "-({r:inventory}-{p:inventory})",
      ),
      r("capex", "维持性资本开支", "money", "-{d:maintenanceCapex}"),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")+{r:changeInventory}+{r:capex}",
      ),
    ],
    {
      modules: ["WorkingCapital", "PP&E", "Statements"],
      shockTests: ["utilization:+", "price:+", "unitCost:-"],
      scenarioLabels: ["产能与开工率", "价格与单位成本", "中周期倍数"],
    },
  ),

  def(
    "engineering",
    "backlog",
    "dcf",
    [
      d("newOrders", "新签订单", "money", 900, 0.08),
      d("backlog", "期初在手订单", "money", 2400, 0.05),
      d("conversion", "订单转化率", "percent", 0.32, 0.015, "step"),
      d("projectMargin", "项目毛利率", "percent", 0.22, 0.005, "step"),
      d("collectionDays", "回款周期", "days", 140, -4, "add"),
      d(
        "contractAssetRate",
        "合同资产占收入比",
        "percent",
        0.18,
        -0.005,
        "step",
      ),
    ],
    [
      r(
        "startBacklog",
        "期初在手订单",
        "money",
        "IF({year}={firstForecastYear},{d:backlog},{p:endBacklog})",
      ),
      r("revenue", "项目确认收入", "money", "{r:startBacklog}*{d:conversion}"),
      r(
        "endBacklog",
        "期末在手订单",
        "money",
        "{r:startBacklog}+{d:newOrders}-{r:revenue}",
      ),
      r("grossProfit", "项目毛利", "money", "{r:revenue}*{d:projectMargin}"),
      r("ebitda", "EBITDA", "money", "{r:grossProfit}-{r:revenue}*0.1"),
      r(
        "receivables",
        "应收及合同资产",
        "money",
        "{r:revenue}*{d:collectionDays}/365+{r:revenue}*{d:contractAssetRate}",
      ),
      r(
        "cashConversion",
        "回款变动",
        "money",
        "-({r:receivables}-{p:receivables})",
      ),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")+{r:cashConversion}-{r:revenue}*0.025",
      ),
    ],
    {
      modules: ["Projects", "WorkingCapital", "Statements"],
      shockTests: ["newOrders:+", "projectMargin:+", "collectionDays:-"],
    },
  ),

  def(
    "auto",
    "unit",
    "sotp",
    [
      d("vehicleSales", "车型销量", "number", 180, 0.12),
      d("asp", "ASP", "money", 145, 0.01),
      d("unitMargin", "单车毛利", "money", 24, 0.04),
      d("batteryCost", "单车电池成本", "money", 38, -0.05),
      d("utilization", "产能利用率", "percent", 0.72, 0.03, "step"),
      d("softwareRevenue", "软件 / 售后单车收入", "money", 5.5, 0.15),
    ],
    [
      r(
        "delivered",
        "有效交付量",
        "number",
        "{d:vehicleSales}*{d:utilization}",
      ),
      r("vehicleRevenue", "整车收入", "money", "{r:delivered}*{d:asp}"),
      r(
        "software",
        "软件与售后收入",
        "money",
        "{r:delivered}*{d:softwareRevenue}",
      ),
      r(
        "grossProfit",
        "整车毛利",
        "money",
        "{r:delivered}*({d:unitMargin}-{d:batteryCost}*0.08)",
      ),
      r("revenue", "总收入", "money", "{r:vehicleRevenue}+{r:software}"),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:grossProfit}+{r:software}*0.65-{r:revenue}*0.1",
      ),
      r("capex", "产能与平台投入", "money", "-{r:revenue}*0.08"),
      r("fcf", "自由现金流", "money", "{r:ebitda}*(1-" + tax + ")+{r:capex}"),
    ],
    {
      modules: ["Segments", "PP&E", "Statements"],
      shockTests: ["vehicleSales:+", "unitMargin:+", "batteryCost:-"],
    },
  ),

  def(
    "airline",
    "asset",
    "multiple",
    [
      d("ask", "ASK", "number", 1200, 0.06),
      d("loadFactor", "客座率", "percent", 0.82, 0.01, "step"),
      d("yield", "客公里收益", "money", 0.55, 0.02),
      d("fuelPrice", "单位燃油价格", "money", 0.18, 0.02),
      d("fleet", "机队规模", "number", 180, 0.04),
      d("leaseCost", "单机租赁成本", "money", 0.28, 0.02),
    ],
    [
      r("rpk", "RPK", "number", "{d:ask}*{d:loadFactor}"),
      r("revenue", "客运收入", "money", "{r:rpk}*{d:yield}"),
      r("fuel", "燃油成本", "money", "-{d:ask}*{d:fuelPrice}"),
      r("lease", "租赁成本", "money", "-{d:fleet}*{d:leaseCost}"),
      r("ebitdar", "EBITDAR", "money", "{r:revenue}+{r:fuel}-{r:revenue}*0.38"),
      r("ebitda", "EBITDA", "money", "{r:ebitdar}+{r:lease}"),
      r("capex", "机队与维修资本开支", "money", "-{d:fleet}*1.6"),
      r("fcf", "自由现金流", "money", "{r:ebitda}*(1-" + tax + ")+{r:capex}"),
    ],
    {
      modules: ["Assets", "PP&E", "Debt", "Statements"],
      shockTests: ["loadFactor:+", "yield:+", "fuelPrice:-"],
      scenarioLabels: ["ASK与客座率", "票价与燃油", "中周期EV/EBITDAR"],
    },
  ),

  def(
    "shipping",
    "asset",
    "nav",
    [
      d("capacity", "可用运力", "number", 85, 0.03),
      d("freightRate", "日租金 / 运价", "money", 28, 0.01),
      d("utilization", "利用率", "percent", 0.92, 0, "flat"),
      d("fuelCost", "单位燃油成本", "money", 8, 0.02),
      d("vesselAge", "平均船龄", "years", 9, 1, "add"),
      d("secondhandValue", "单船二手价值", "money", 32, -0.02),
    ],
    [
      r(
        "earningDays",
        "有效营运天数",
        "number",
        "{d:capacity}*365*{d:utilization}",
      ),
      r("revenue", "航运收入", "money", "{r:earningDays}*{d:freightRate}/1000"),
      r(
        "fuel",
        "燃油与航次成本",
        "money",
        "-{r:earningDays}*{d:fuelCost}/1000",
      ),
      r("ebitda", "EBITDA", "money", "{r:revenue}+{r:fuel}-{d:capacity}*1.4"),
      r(
        "fleetNav",
        "机队NAV",
        "money",
        "{d:capacity}*{d:secondhandValue}*(1-MIN(0.5,{d:vesselAge}/60))",
      ),
      r("drydock", "坞修与更新支出", "money", "-{d:capacity}*0.6"),
      r("fcf", "自由现金流", "money", "{r:ebitda}*(1-" + tax + ")+{r:drydock}"),
      r(
        "equityNav",
        "周期调整股权NAV",
        "money",
        "MAX(0,{r:fleetNav}+{r:fcf}*4)",
      ),
    ],
    {
      modules: ["Assets", "Debt", "Statements"],
      shockTests: ["freightRate:+", "utilization:+", "fuelCost:-"],
    },
  ),

  def(
    "utility",
    "regulated",
    "financial",
    [
      d("capacity", "装机 / 供给量", "number", 620, 0.04),
      d("utilization", "利用率", "percent", 0.68, 0.005, "step"),
      d("tariff", "上网 / 服务价格", "money", 0.62, 0.01),
      d("fuelCost", "单位燃料成本", "money", 0.22, 0.015),
      d("allowedReturn", "监管允许回报率", "percent", 0.075, 0, "flat"),
      d("capex", "资本开支", "money", 180, 0.04),
    ],
    [
      r(
        "generation",
        "有效发电 / 供给量",
        "number",
        "{d:capacity}*{d:utilization}",
      ),
      r("revenue", "营业收入", "money", "{r:generation}*{d:tariff}"),
      r("fuel", "燃料成本", "money", "-{r:generation}*{d:fuelCost}"),
      r("rab", "监管资产基础", "money", "{p:rab}+{d:capex}-{p:rab}*0.04"),
      r("allowedProfit", "允许税前收益", "money", "{r:rab}*{d:allowedReturn}"),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "MAX({r:allowedProfit},{r:revenue}+{r:fuel}-{r:revenue}*0.18)",
      ),
      r("capex", "资本开支", "money", "-{d:capex}"),
      r(
        "fcf",
        "股权自由现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")+{r:capex}+{d:capex}*0.55",
      ),
    ],
    {
      modules: ["Assets", "PP&E", "Debt", "Statements"],
      shockTests: ["tariff:+", "utilization:+", "fuelCost:-"],
    },
  ),

  def(
    "renewable",
    "project",
    "nav",
    [
      d("capacity", "项目装机", "number", 800, 0.08),
      d("hours", "利用小时", "number", 1850, 0.01),
      d("tariff", "电价", "money", 0.42, -0.005),
      d("curtailment", "弃电率", "percent", 0.05, -0.005, "step"),
      d("projectDebt", "项目债务", "money", 1200, -0.06),
      d("remainingLife", "剩余年限", "years", 18, -1, "countdown"),
    ],
    [
      r(
        "generation",
        "上网电量",
        "number",
        "{d:capacity}*{d:hours}*(1-{d:curtailment})/1000",
      ),
      r("revenue", "售电收入", "money", "{r:generation}*{d:tariff}"),
      r("ebitda", "EBITDA", "money", "{r:revenue}*0.72"),
      r(
        "debtService",
        "项目债务偿付",
        "money",
        "-{d:projectDebt}/MAX(1,{d:remainingLife})",
      ),
      r("maintenance", "维护资本开支", "money", "-{d:capacity}*0.035"),
      r(
        "fcf",
        "项目股权现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")+{r:debtService}+{r:maintenance}",
      ),
    ],
    {
      modules: ["Projects", "Debt", "Statements"],
      longTail: 15,
      shockTests: ["hours:+", "tariff:+", "capacity:+"],
      scenarioLabels: ["装机与利用小时", "电价与弃电", "项目WACC与剩余年限"],
    },
  ),

  def(
    "telecom",
    "regulated",
    "dcf",
    [
      d("subscribers", "用户 / 站址", "number", 300, 0.05),
      d("arpu", "ARPU / 租户率", "money", 48, 0.02),
      d("churn", "流失率", "percent", 0.09, -0.005, "step"),
      d("networkCost", "网络成本率", "percent", 0.28, -0.004, "step"),
      d("capexRate", "资本开支率", "percent", 0.18, -0.005, "step"),
      d("spectrumLease", "频谱 / 租赁成本", "money", 90, 0.02),
    ],
    [
      r(
        "retained",
        "有效用户 / 站址",
        "number",
        "{d:subscribers}*(1-{d:churn})",
      ),
      r("revenue", "通信服务收入", "money", "{r:retained}*{d:arpu}"),
      r("network", "网络运营成本", "money", "-{r:revenue}*{d:networkCost}"),
      r("lease", "频谱与租赁成本", "money", "-{d:spectrumLease}"),
      r("ebitda", "EBITDA", "money", "{r:revenue}+{r:network}+{r:lease}"),
      r("capex", "网络资本开支", "money", "-{r:revenue}*{d:capexRate}"),
      r("fcf", "自由现金流", "money", "{r:ebitda}*(1-" + tax + ")+{r:capex}"),
    ],
    {
      modules: ["Assets", "PP&E", "Debt", "Statements"],
      shockTests: ["subscribers:+", "arpu:+", "churn:-"],
    },
  ),

  def(
    "bank",
    "bank",
    "financial",
    [
      d("earningAssets", "生息资产", "money", 12000, 0.07),
      d("nim", "净息差", "percent", 0.021, -0.0005, "step"),
      d("fees", "手续费及佣金收入", "money", 180, 0.05),
      d("npl", "不良率", "percent", 0.014, 0, "flat"),
      d("creditCost", "信用成本率", "percent", 0.009, 0.0002, "step"),
      d("cet1", "核心一级资本充足率", "percent", 0.115, 0.002, "step"),
    ],
    [
      r("netInterest", "净利息收入", "money", "{d:earningAssets}*{d:nim}"),
      r("revenue", "营业收入", "money", "{r:netInterest}+{d:fees}"),
      r(
        "preProvision",
        "拨备前利润",
        "money",
        "{r:revenue}-{d:earningAssets}*0.009",
      ),
      r(
        "impairment",
        "信用减值",
        "money",
        "-{d:earningAssets}*({d:creditCost}+{d:npl}*0.08)",
      ),
      r(
        "netIncome",
        "净利润",
        "money",
        "({r:preProvision}+{r:impairment})*(1-" + tax + ")",
      ),
      r("bookValue", "核心账面价值", "money", "{d:earningAssets}*{d:cet1}"),
      r("roe", "可持续ROE", "percent", "{r:netIncome}/MAX(1,{r:bookValue})"),
      r(
        "equityValue",
        "资本约束下股权价值",
        "money",
        "{r:bookValue}*MAX(0.4,0.65+{r:roe}*5)",
      ),
      r(
        "fcf",
        "可分配盈余",
        "money",
        "MAX(0,{r:netIncome}-{r:bookValue}*0.04)",
      ),
    ],
    {
      modules: ["Statements", "Segments"],
      shockTests: ["nim:+", "creditCost:-", "cet1:+"],
      scenarioLabels: [
        "资产增长与净息差",
        "信用成本与费用",
        "目标P/B与资本要求",
      ],
      reverseMetric: "隐含可持续ROE",
    },
  ),

  def(
    "insurance",
    "insurance",
    "financial",
    [
      d("newPremium", "新单保费", "money", 850, 0.08),
      d("nbvMargin", "新业务价值率", "percent", 0.32, 0.01, "step"),
      d("renewal", "续期率", "percent", 0.88, 0.005, "step"),
      d("investmentYield", "投资收益率", "percent", 0.045, 0, "flat"),
      d("combinedRatio", "综合成本率", "percent", 0.96, -0.005, "step"),
      d("solvency", "偿付能力充足率", "percent", 1.9, 0.02, "step", { max: 3 }),
    ],
    [
      r("renewalPremium", "续期保费", "money", "{p:totalPremium}*{d:renewal}"),
      r("totalPremium", "总保费", "money", "{d:newPremium}+{r:renewalPremium}"),
      r(
        "revenue",
        "保费及投资收入代理",
        "money",
        "{r:totalPremium}+{p:embeddedValue}*{d:investmentYield}",
      ),
      r("nbv", "新业务价值", "money", "{d:newPremium}*{d:nbvMargin}"),
      r(
        "underwriting",
        "承保利润",
        "money",
        "{r:totalPremium}*(1-{d:combinedRatio})",
      ),
      r(
        "investmentIncome",
        "投资收益",
        "money",
        "{p:embeddedValue}*{d:investmentYield}",
      ),
      r(
        "netIncome",
        "净利润",
        "money",
        "({r:underwriting}+{r:investmentIncome})*(1-" + tax + ")",
      ),
      r(
        "embeddedValue",
        "内含价值",
        "money",
        "{p:embeddedValue}+({r:nbv}+{r:netIncome}*0.35)*MIN(1,{d:solvency}/1.5)",
      ),
      r(
        "fcf",
        "可分配盈余",
        "money",
        "MAX(0,{r:netIncome}*MIN(0.6,{d:solvency}/3))",
      ),
    ],
    {
      modules: ["Statements", "Segments"],
      shockTests: ["newPremium:+", "nbvMargin:+", "combinedRatio:-"],
      scenarioLabels: ["新单与续期", "价值率与综合成本率", "P/EV与投资收益"],
      reverseMetric: "隐含新业务价值率",
    },
  ),

  def(
    "broker",
    "financial",
    "financial",
    [
      d("turnover", "市场成交额", "money", 45000, 0.06),
      d("commission", "佣金率", "percent", 0.00022, -0.00001, "step"),
      d("ibVolume", "投行业务量", "money", 520, 0.08),
      d("aum", "资管规模", "money", 3800, 0.09),
      d("tradingReturn", "自营收益率", "percent", 0.055, 0, "flat"),
      d("netCapital", "净资本", "money", 1200, 0.05),
    ],
    [
      r("brokerage", "经纪收入", "money", "{d:turnover}*{d:commission}"),
      r("ibRevenue", "投行收入", "money", "{d:ibVolume}*0.04"),
      r("assetMgmt", "资管收入", "money", "{d:aum}*0.007"),
      r("trading", "自营收益", "money", "{d:netCapital}*{d:tradingReturn}"),
      r(
        "revenue",
        "营业收入",
        "money",
        "SUM({r:brokerage},{r:ibRevenue},{r:assetMgmt},{r:trading})",
      ),
      r("netIncome", "净利润", "money", "{r:revenue}*0.36*(1-" + tax + ")"),
      r(
        "roe",
        "净资产收益率",
        "percent",
        "{r:netIncome}/MAX(1,{d:netCapital})",
      ),
      r("fcf", "可分配盈余", "money", "{r:netIncome}*0.45"),
    ],
    {
      modules: ["Segments", "Statements"],
      shockTests: ["turnover:+", "tradingReturn:+", "commission:+"],
    },
  ),

  def(
    "assetmgmt",
    "subscription",
    "financial",
    [
      d("beginAum", "期初AUM", "money", 6000, 0.06),
      d("netFlow", "净流入", "money", 260, 0.08),
      d("marketReturn", "市场表现", "percent", 0.07, 0, "flat"),
      d("feeRate", "管理费率", "percent", 0.008, -0.0001, "step"),
      d("performanceFee", "业绩报酬率", "percent", 0.0015, 0, "flat"),
      d("compRate", "薪酬费用率", "percent", 0.42, -0.005, "step"),
    ],
    [
      r(
        "startAum",
        "期初AUM",
        "money",
        "IF({year}={firstForecastYear},{d:beginAum},{p:endAum})",
      ),
      r("marketGain", "市场增值", "money", "{r:startAum}*{d:marketReturn}"),
      r(
        "endAum",
        "期末AUM",
        "money",
        "{r:startAum}+{d:netFlow}+{r:marketGain}",
      ),
      r("avgAum", "平均AUM", "money", "({r:startAum}+{r:endAum})/2"),
      r(
        "revenue",
        "管理及业绩报酬",
        "money",
        "{r:avgAum}*({d:feeRate}+{d:performanceFee})",
      ),
      r("comp", "薪酬费用", "money", "-{r:revenue}*{d:compRate}"),
      r(
        "netIncome",
        "净利润",
        "money",
        "({r:revenue}+{r:comp}-{r:revenue}*0.18)*(1-" + tax + ")",
      ),
      r("fcf", "自由现金流", "money", "{r:netIncome}*0.9"),
    ],
    {
      modules: ["Segments", "Statements"],
      shockTests: ["netFlow:+", "feeRate:+", "compRate:-"],
      reverseMetric: "隐含净流入率",
    },
  ),

  def(
    "developer",
    "project",
    "nav",
    [
      d("saleableValue", "可售货值", "money", 8000, 0.05),
      d("sellingPrice", "售价指数", "percent", 1, 0.02, "step", { max: 2 }),
      d("sellThrough", "去化率", "percent", 0.42, 0.02, "step"),
      d("constructionCost", "建安成本率", "percent", 0.46, 0.005, "step"),
      d("netDebt", "净债务", "money", 2600, -0.08),
      d("projectDiscount", "项目折现率", "percent", 0.12, 0, "flat"),
    ],
    [
      r(
        "contractSales",
        "合同销售额",
        "money",
        "{d:saleableValue}*{d:sellThrough}*{d:sellingPrice}",
      ),
      r("revenue", "结转收入", "money", "{r:contractSales}*0.72"),
      r(
        "construction",
        "建安及土地成本",
        "money",
        "-{r:revenue}*{d:constructionCost}",
      ),
      r(
        "ebitda",
        "项目税前利润",
        "money",
        "{r:revenue}+{r:construction}-{r:revenue}*0.08",
      ),
      r(
        "projectNav",
        "项目RNAV",
        "money",
        "MAX(0,({d:saleableValue}*{d:sellingPrice}*(1-{d:constructionCost}))/(1+{d:projectDiscount})^(1/MAX(0.1,{d:sellThrough}))-{d:netDebt})",
      ),
      r(
        "fcf",
        "回笼现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")-{r:contractSales}*0.05",
      ),
    ],
    {
      modules: ["Projects", "Debt", "Statements"],
      longTail: 5,
      shockTests: ["sellThrough:+", "sellingPrice:+", "constructionCost:-"],
    },
  ),

  def(
    "reit",
    "asset",
    "nav",
    [
      d("area", "可出租面积", "number", 900, 0.03),
      d("occupancy", "出租率", "percent", 0.92, 0.005, "step"),
      d("rent", "单位租金", "money", 2.8, 0.03),
      d("noiMargin", "NOI率", "percent", 0.68, 0.005, "step"),
      d("capRate", "资本化率", "percent", 0.055, 0, "flat"),
      d("netDebt", "净债务", "money", 1800, -0.03),
    ],
    [
      r("occupiedArea", "已出租面积", "number", "{d:area}*{d:occupancy}"),
      r("revenue", "租金收入", "money", "{r:occupiedArea}*{d:rent}"),
      r("noi", "NOI", "money", "{r:revenue}*{d:noiMargin}"),
      r("ffo", "FFO", "money", "{r:noi}*(1-" + tax + ")-{r:revenue}*0.04"),
      r("affo", "AFFO", "money", "{r:ffo}-{r:revenue}*0.06"),
      r("assetNav", "物业公允价值", "money", "{r:noi}/MAX(0.01,{d:capRate})"),
      r("equityNav", "股权NAV", "money", "MAX(0,{r:assetNav}-{d:netDebt})"),
      r("fcf", "可分配现金流", "money", "{r:affo}"),
    ],
    {
      modules: ["Assets", "Debt", "Statements"],
      shockTests: ["occupancy:+", "rent:+", "capRate:-"],
      reverseMetric: "隐含资本化率",
    },
  ),

  def(
    "holding",
    "segments",
    "nav",
    [
      d("segmentValue", "分部总价值", "money", 7200, 0.06),
      d("ownership", "平均持股比例", "percent", 0.62, 0, "flat"),
      d("netDebt", "总部净债务", "money", 900, -0.05),
      d("taxLeakage", "潜在税费率", "percent", 0.06, 0, "flat"),
      d("minority", "少数股东调整", "money", 240, 0.02),
      d("holdingDiscount", "控股折价", "percent", 0.18, 0, "flat"),
    ],
    [
      r(
        "attributableValue",
        "归属持股价值",
        "money",
        "{d:segmentValue}*{d:ownership}",
      ),
      r("tax", "潜在税费", "money", "-{r:attributableValue}*{d:taxLeakage}"),
      r(
        "preDiscountNav",
        "折价前NAV",
        "money",
        "{r:attributableValue}+{r:tax}-{d:netDebt}-{d:minority}",
      ),
      r(
        "equityNav",
        "折价后股权价值",
        "money",
        "MAX(0,{r:preDiscountNav}*(1-{d:holdingDiscount}))",
      ),
      r(
        "revenue",
        "分部价值增量",
        "money",
        "{d:segmentValue}-{pd:segmentValue}",
      ),
      r("ebitda", "总部经常性收益", "money", "{r:attributableValue}*0.035"),
      r("fcf", "可分配现金", "money", "{r:ebitda}*(1-" + tax + ")"),
    ],
    {
      modules: ["Segments", "Debt"],
      shockTests: ["segmentValue:+", "ownership:+", "holdingDiscount:-"],
    },
  ),

  def(
    "mining",
    "asset",
    "nav",
    [
      d("reserves", "可采储量", "number", 650, 0),
      d("grade", "品位", "percent", 0.015, -0.0002, "step"),
      d("production", "矿石产量", "number", 45, 0.03),
      d("commodityPrice", "商品价格", "money", 7800, 0.01),
      d("cashCost", "现金成本", "money", 4200, 0.02),
      d("mineLife", "矿山寿命", "years", 16, -1, "countdown"),
    ],
    [
      r(
        "payableMetal",
        "可销售金属量",
        "number",
        "MIN({d:reserves}/MAX(1,{d:mineLife}),{d:production})*{d:grade}*100",
      ),
      r(
        "revenue",
        "矿山收入",
        "money",
        "{r:payableMetal}*{d:commodityPrice}/1000",
      ),
      r(
        "operatingCost",
        "现金成本",
        "money",
        "-{r:payableMetal}*{d:cashCost}/1000",
      ),
      r("ebitda", "EBITDA", "money", "{r:revenue}+{r:operatingCost}"),
      r("sustaining", "维持资本开支", "money", "-{r:revenue}*0.12"),
      r(
        "closure",
        "关闭及复垦准备",
        "money",
        "-{r:revenue}/MAX(5,{d:mineLife})*0.08",
      ),
      r(
        "fcf",
        "矿山现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")+{r:sustaining}+{r:closure}",
      ),
    ],
    {
      modules: ["Assets", "Projects", "PP&E", "Statements"],
      longTail: 15,
      shockTests: ["commodityPrice:+", "production:+", "cashCost:-"],
      scenarioLabels: ["产量与品位", "商品价格与现金成本", "矿山WACC与寿命"],
      reverseMetric: "隐含商品价格",
    },
  ),

  def(
    "oilgas",
    "asset",
    "nav",
    [
      d("reserves", "可采2P储量", "number", 520, 0),
      d("production", "油气产量", "number", 48, 0.02),
      d("decline", "递减率", "percent", 0.12, -0.005, "step"),
      d("realizedPrice", "实现价格", "money", 72, 0.01),
      d("unitCost", "单位现金成本", "money", 28, 0.02),
      d("developmentCapex", "开发资本开支", "money", 360, 0.03),
    ],
    [
      r(
        "production",
        "当期产量",
        "number",
        "MIN({d:production},{d:reserves}*(1-{d:decline})/8)",
      ),
      r("revenue", "油气收入", "money", "{r:production}*{d:realizedPrice}"),
      r("liftingCost", "开采成本", "money", "-{r:production}*{d:unitCost}"),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:revenue}+{r:liftingCost}-{r:revenue}*0.08",
      ),
      r("capex", "开发资本开支", "money", "-{d:developmentCapex}"),
      r("abandonment", "弃置费用准备", "money", "-{r:revenue}*0.02"),
      r(
        "fcf",
        "油气田现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")+{r:capex}+{r:abandonment}",
      ),
    ],
    {
      modules: ["Assets", "Projects", "PP&E", "Statements"],
      longTail: 15,
      shockTests: ["realizedPrice:+", "reserves:+", "unitCost:-"],
      reverseMetric: "隐含油价",
    },
  ),

  def(
    "maturepharma",
    "product",
    "dcf",
    [
      d("patients", "产品患者 / 销量", "number", 180, 0.05),
      d("price", "治疗价格", "money", 9.5, 0.01),
      d("share", "市场份额", "percent", 0.24, 0.01, "step"),
      d("patentLife", "专利剩余期", "years", 7, -1, "countdown"),
      d("grossMargin", "毛利率", "percent", 0.72, 0, "flat"),
      d(
        "commercialRndRate",
        "销售及研发费用率",
        "percent",
        0.34,
        -0.005,
        "step",
      ),
    ],
    [
      r("treated", "有效治疗人次", "number", "{d:patients}*{d:share}"),
      r(
        "patentFactor",
        "专利保护因子",
        "percent",
        "IF({d:patentLife}>0,1,0.35)",
      ),
      r(
        "revenue",
        "产品收入",
        "money",
        "{r:treated}*{d:price}*{r:patentFactor}",
      ),
      r("grossProfit", "毛利", "money", "{r:revenue}*{d:grossMargin}"),
      r(
        "commercialRnd",
        "销售与研发费用",
        "money",
        "-{r:revenue}*{d:commercialRndRate}",
      ),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:grossProfit}+{r:commercialRnd}-{r:revenue}*0.08",
      ),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")-{r:revenue}*0.03",
      ),
    ],
    {
      modules: ["Segments", "Statements"],
      longTail: 5,
      shockTests: ["patients:+", "share:+", "commercialRndRate:-"],
      scenarioLabels: ["患者与市占率", "价格与专利悬崖", "产品DCF与P/E"],
    },
  ),

  def(
    "innovativepharma",
    "rnpv",
    "rnpv",
    [
      d("patients", "目标患者", "number", 420, 0.03),
      d("penetration", "峰值渗透率", "percent", 0.18, 0.02, "step"),
      d("price", "治疗价格", "money", 65, 0.01),
      d("probability", "研发成功率", "percent", 0.38, 0.02, "step"),
      d("launchDelay", "距上市年数", "years", 3, -1, "countdown"),
      d("exclusivity", "专利 / 独占期", "years", 10, -1, "countdown"),
    ],
    [
      r("eligible", "可治疗患者", "number", "{d:patients}*{d:penetration}"),
      r("launchFactor", "上市时间因子", "percent", "IF({d:launchDelay}>0,0,1)"),
      r("peakSales", "峰值销售", "money", "{r:eligible}*{d:price}"),
      r(
        "riskAdjustedSales",
        "风险调整销售",
        "money",
        "{r:peakSales}*{d:probability}*MAX(0.1,{r:launchFactor})",
      ),
      r("revenue", "风险调整收入", "money", "{r:riskAdjustedSales}"),
      r(
        "operatingProfit",
        "风险调整经营利润",
        "money",
        "{r:riskAdjustedSales}*0.32",
      ),
      r(
        "developmentCost",
        "后续研发投入",
        "money",
        "-{r:peakSales}*0.06/MAX(1,{d:exclusivity})",
      ),
      r(
        "fcf",
        "管线风险调整现金流",
        "money",
        "{r:operatingProfit}*(1-" + tax + ")+{r:developmentCost}",
      ),
    ],
    {
      modules: ["Pipeline", "Statements"],
      longTail: 15,
      shockTests: ["probability:+", "penetration:+", "price:+"],
      scenarioLabels: [
        "成功概率与上市时点",
        "患者与峰值渗透",
        "折现率与独占期",
      ],
      reverseMetric: "隐含综合成功概率",
    },
  ),

  def(
    "biotech",
    "rnpv",
    "rnpv",
    [
      d("stage", "临床阶段系数", "percent", 0.45, 0.05, "step"),
      d("probability", "成功概率", "percent", 0.24, 0.02, "step"),
      d("milestone", "距里程碑年数", "years", 2, -1, "countdown"),
      d("cashBurn", "年现金消耗", "money", 180, 0.05),
      d("cash", "现金余额", "money", 620, -0.12),
      d("dilution", "预期融资稀释率", "percent", 0.18, 0.02, "step"),
    ],
    [
      r("pipelineGross", "管线未调整价值", "money", "1200*{d:stage}"),
      r("revenue", "里程碑收入代理", "money", "{r:pipelineGross}*0.08"),
      r(
        "rnpv",
        "管线rNPV",
        "money",
        "{r:pipelineGross}*{d:probability}/(1+0.14)^MAX(0,{d:milestone})",
      ),
      r("runway", "现金跑道（年）", "years", "{d:cash}/MAX(1,{d:cashBurn})"),
      r(
        "financingNeed",
        "融资缺口",
        "money",
        "-MAX(0,{d:cashBurn}*3-{d:cash})",
      ),
      r(
        "equityValue",
        "稀释前股权价值",
        "money",
        "MAX(0,{r:rnpv}+{d:cash}+{r:financingNeed})",
      ),
      r(
        "dilutedValue",
        "稀释后股权价值",
        "money",
        "{r:equityValue}*(1-{d:dilution})",
      ),
      r("fcf", "现金消耗", "money", "-{d:cashBurn}"),
    ],
    {
      modules: ["Pipeline", "Debt"],
      longTail: 15,
      shockTests: ["probability:+", "cash:+", "dilution:-"],
      scenarioLabels: ["临床成功与里程碑", "现金跑道与融资", "折现率与稀释"],
      reverseMetric: "隐含成功概率",
    },
  ),

  def(
    "crocmo",
    "backlog",
    "dcf",
    [
      d("backlog", "期初在手订单", "money", 1800, 0.08),
      d("newOrders", "新增订单", "money", 780, 0.1),
      d("conversion", "订单转化率", "percent", 0.36, 0.02, "step"),
      d("capacity", "产能", "number", 900, 0.08),
      d("utilization", "利用率", "percent", 0.74, 0.025, "step"),
      d("projectMargin", "项目毛利率", "percent", 0.31, 0.008, "step"),
    ],
    [
      r(
        "startBacklog",
        "期初在手订单",
        "money",
        "IF({year}={firstForecastYear},{d:backlog},{p:endBacklog})",
      ),
      r("capacityLimit", "可交付产值", "money", "{d:capacity}*{d:utilization}"),
      r(
        "revenue",
        "项目确认收入",
        "money",
        "MIN({r:startBacklog}*{d:conversion},{r:capacityLimit})",
      ),
      r(
        "endBacklog",
        "期末在手订单",
        "money",
        "{r:startBacklog}+{d:newOrders}-{r:revenue}",
      ),
      r("grossProfit", "项目毛利", "money", "{r:revenue}*{d:projectMargin}"),
      r("ebitda", "EBITDA", "money", "{r:grossProfit}-{r:revenue}*0.13"),
      r("capex", "产能投入", "money", "-{d:capacity}*0.04"),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" +
          tax +
          ")+{r:capex}-({r:endBacklog}-{p:endBacklog})*0.02",
      ),
    ],
    {
      modules: ["Projects", "PP&E", "Statements"],
      shockTests: ["newOrders:+", "capacity:+:decrease", "projectMargin:+"],
    },
  ),

  def(
    "meddevice",
    "unit",
    "dcf",
    [
      d("newInstalled", "新增装机", "number", 650, 0.1),
      d("installedBase", "期初累计装机", "number", 4200, 0.08),
      d("consumables", "单机耗材量", "number", 24, 0.03),
      d("consumablePrice", "耗材价格", "money", 0.8, -0.01),
      d("premiumMix", "高值产品占比", "percent", 0.28, 0.02, "step"),
      d("rndRegRate", "研发 / 注册投入率", "percent", 0.12, 0, "flat"),
    ],
    [
      r(
        "endInstalled",
        "期末装机",
        "number",
        "{d:installedBase}+{d:newInstalled}",
      ),
      r(
        "equipmentRevenue",
        "设备收入",
        "money",
        "{d:newInstalled}*18*(1+{d:premiumMix}*0.2)",
      ),
      r(
        "consumableRevenue",
        "耗材收入",
        "money",
        "{r:endInstalled}*{d:consumables}*{d:consumablePrice}",
      ),
      r(
        "revenue",
        "营业收入",
        "money",
        "{r:equipmentRevenue}+{r:consumableRevenue}",
      ),
      r("rnd", "研发与注册投入", "money", "-{r:revenue}*{d:rndRegRate}"),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:equipmentRevenue}*0.22+{r:consumableRevenue}*0.58+{r:rnd}",
      ),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")-{r:revenue}*0.04",
      ),
    ],
    {
      modules: ["Segments", "PP&E", "Statements"],
      shockTests: ["newInstalled:+", "consumables:+", "rndRegRate:-"],
    },
  ),

  def(
    "healthservice",
    "unit",
    "dcf",
    [
      d("bedsStores", "床位 / 门店", "number", 1200, 0.08),
      d("utilization", "利用率", "percent", 0.72, 0.02, "step"),
      d("visits", "单床 / 单店就诊量", "number", 18, 0.04),
      d("ticket", "客单价", "money", 1.1, 0.03),
      d("maturity", "成熟单体占比", "percent", 0.68, 0.03, "step"),
      d("laborRate", "医护成本率", "percent", 0.36, -0.005, "step"),
    ],
    [
      r(
        "effectiveCapacity",
        "有效服务能力",
        "number",
        "{d:bedsStores}*{d:utilization}*{d:maturity}",
      ),
      r(
        "serviceVolume",
        "服务量",
        "number",
        "{r:effectiveCapacity}*{d:visits}",
      ),
      r("revenue", "医疗服务收入", "money", "{r:serviceVolume}*{d:ticket}"),
      r("labor", "医护成本", "money", "-{r:revenue}*{d:laborRate}"),
      r("rent", "租赁与运营成本", "money", "-{r:revenue}*0.22"),
      r("ebitda", "EBITDA", "money", "{r:revenue}+{r:labor}+{r:rent}"),
      r("capex", "扩建与维护支出", "money", "-{d:bedsStores}*0.08"),
      r("fcf", "自由现金流", "money", "{r:ebitda}*(1-" + tax + ")+{r:capex}"),
    ],
    {
      modules: ["Segments", "PP&E", "Debt", "Statements"],
      shockTests: ["utilization:+", "ticket:+", "laborRate:-"],
    },
  ),

  def(
    "distressed",
    "distressed",
    "distressed",
    [
      d("cash", "现金余额", "money", 260, -0.15),
      d("maturingDebt", "未来12个月到期债务", "money", 420, -0.08),
      d("assetRecovery", "资产处置可回收价值", "money", 700, -0.03),
      d("restructuringCost", "重组成本", "money", 120, 0.02),
      d("normalizedProfit", "正常化利润", "money", 90, 0.08),
      d("dilution", "债转股 / 融资稀释率", "percent", 0.35, 0.02, "step"),
    ],
    [
      r("liquidityGap", "短期流动性缺口", "money", "{d:cash}-{d:maturingDebt}"),
      r(
        "liquidationValue",
        "清算情景股权价值",
        "money",
        "MAX(0,{d:assetRecovery}-{d:maturingDebt}-{d:restructuringCost})",
      ),
      r(
        "goingConcern",
        "持续经营价值",
        "money",
        "MAX(0,{d:normalizedProfit}*8+{d:cash}-{d:maturingDebt})",
      ),
      r(
        "restructuredValue",
        "重组后股权价值",
        "money",
        "MAX(0,({r:goingConcern}*0.7+{r:liquidationValue}*0.3)*(1-{d:dilution})-{d:restructuringCost})",
      ),
      r("revenue", "恢复期收入代理", "money", "{d:normalizedProfit}*5"),
      r("ebitda", "正常化EBITDA代理", "money", "{d:normalizedProfit}*1.25"),
      r(
        "fcf",
        "现金变动",
        "money",
        "{d:normalizedProfit}-{d:restructuringCost}/3",
      ),
    ],
    {
      modules: ["Debt", "Statements"],
      shockTests: ["cash:+", "assetRecovery:+", "maturingDebt:-"],
      scenarioLabels: [
        "现金跑道与到期债务",
        "资产回收与重组成本",
        "扭亏成功率与稀释",
      ],
      reverseMetric: "隐含扭亏成功率",
    },
  ),

  def(
    "hospitality",
    "unit",
    "dcf",
    [
      d("units", "酒店 / 门店 / 景区数量", "number", 520, 0.08),
      d("occupancy", "入住率 / 翻台率", "percent", 0.68, 0.015, "step"),
      d("adr", "平均房价 / 客单价", "money", 460, 0.03),
      d("mature", "成熟单体占比", "percent", 0.82, 0.02, "step"),
      d("franchise", "加盟 / 委托管理占比", "percent", 0.58, 0.03, "step"),
      d("maintenance", "租赁及维护资本开支率", "percent", 0.035, 0, "flat"),
    ],
    [
      r(
        "availableNights",
        "可售房晚 / 服务容量",
        "number",
        "{d:units}*365*{d:mature}",
      ),
      r(
        "systemSales",
        "系统销售额",
        "money",
        "{r:availableNights}*{d:occupancy}*{d:adr}/1000",
      ),
      r(
        "ownedRevenue",
        "直营收入",
        "money",
        "{r:systemSales}*(1-{d:franchise})",
      ),
      r(
        "franchiseRevenue",
        "加盟管理费收入",
        "money",
        "{r:systemSales}*{d:franchise}*0.08",
      ),
      r(
        "revenue",
        "确认收入",
        "money",
        "{r:ownedRevenue}+{r:franchiseRevenue}",
      ),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:ownedRevenue}*0.28+{r:franchiseRevenue}*0.7",
      ),
      r("capex", "租赁及维护资本开支", "money", "-{r:revenue}*{d:maintenance}"),
      r("fcf", "自由现金流", "money", "{r:ebitda}*(1-" + tax + ")+{r:capex}"),
    ],
    {
      modules: ["Segments", "PP&E", "Debt", "Statements"],
      shockTests: ["occupancy:+", "adr:+", "maintenance:-"],
      scenarioLabels: [
        "入住率与成熟单体",
        "ADR / 客单价",
        "EV/EBITDA与FCF收益率",
      ],
    },
  ),

  def(
    "distribution",
    "working-capital",
    "dcf",
    [
      d("volume", "配送 / 分销量", "number", 1300, 0.07),
      d("price", "平均配送单价", "money", 0.85, 0.02),
      d("grossMargin", "综合毛利率", "percent", 0.075, 0.002, "step"),
      d("inventoryDays", "库存天数", "days", 38, -1, "add"),
      d("receivableDays", "应收账款天数", "days", 52, -1.5, "add"),
      d("deliveryCost", "配送及合规成本率", "percent", 0.045, -0.001, "step"),
    ],
    [
      r("revenue", "营业收入", "money", "{d:volume}*{d:price}"),
      r("grossProfit", "毛利", "money", "{r:revenue}*{d:grossMargin}"),
      r("delivery", "配送及合规成本", "money", "-{r:revenue}*{d:deliveryCost}"),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:grossProfit}+{r:delivery}-{r:revenue}*0.012",
      ),
      r(
        "nwc",
        "净营运资本",
        "money",
        "{r:revenue}*({d:inventoryDays}+{d:receivableDays}-35)/365",
      ),
      r("changeNwc", "营运资本变动", "money", "-({r:nwc}-{p:nwc})"),
      r("capex", "仓配资本开支", "money", "-{r:revenue}*0.012"),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")+{r:changeNwc}+{r:capex}",
      ),
    ],
    {
      modules: ["WorkingCapital", "Statements"],
      shockTests: ["volume:+", "grossMargin:+", "receivableDays:-"],
    },
  ),

  def(
    "educationservices",
    "unit",
    "dcf",
    [
      d("learners", "学员 / 有效合同数", "number", 120, 0.1),
      d("retention", "续费 / 合同留存率", "percent", 0.78, 0.015, "step"),
      d("arpu", "客单价 / 费率", "money", 8.5, 0.03),
      d("capacity", "教师 / 顾问交付容量", "number", 150, 0.08),
      d("utilization", "交付利用率", "percent", 0.72, 0.02, "step"),
      d("cac", "单个新增学员 / 合同获客成本", "money", 1.2, -0.02),
    ],
    [
      r(
        "effectiveLearners",
        "可交付学员 / 合同",
        "number",
        "MIN({d:learners}*(0.5+{d:retention}),{d:capacity}*{d:utilization})",
      ),
      r(
        "revenue",
        "教育 / 专业服务收入",
        "money",
        "{r:effectiveLearners}*{d:arpu}",
      ),
      r("deliveryCost", "教师 / 顾问成本", "money", "-{r:revenue}*0.48"),
      r(
        "acquisition",
        "获客支出",
        "money",
        "-{d:learners}*(1-{d:retention})*{d:cac}",
      ),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:revenue}+{r:deliveryCost}+{r:acquisition}-{r:revenue}*0.1",
      ),
      r("deferredRevenue", "递延收入", "money", "{r:revenue}*0.12"),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" +
          tax +
          ")+({r:deferredRevenue}-{p:deferredRevenue})-{r:revenue}*0.025",
      ),
    ],
    {
      modules: ["Segments", "WorkingCapital", "Statements"],
      shockTests: ["arpu:+", "retention:+", "cac:-"],
    },
  ),

  def(
    "logisticsinfra",
    "infrastructure",
    "dcf",
    [
      d("volume", "货量 / 车流量", "number", 180, 0.05),
      d("tariff", "单票 / 通行费率", "money", 12, 0.02),
      d("utilization", "仓网 / 线路利用率", "percent", 0.75, 0.015, "step"),
      d("concessionLife", "特许经营剩余期", "years", 22, -1, "countdown"),
      d("unitCost", "单位运输 / 运营成本", "money", 6.5, 0.015),
      d("maintenanceRate", "维护资本开支率", "percent", 0.08, 0, "flat"),
    ],
    [
      r(
        "billableVolume",
        "计费货量 / 车流",
        "number",
        "{d:volume}*{d:utilization}",
      ),
      r("revenue", "运输 / 收费收入", "money", "{r:billableVolume}*{d:tariff}"),
      r(
        "operatingCost",
        "运输与运营成本",
        "money",
        "-{r:billableVolume}*{d:unitCost}",
      ),
      r("ebitda", "EBITDA", "money", "{r:revenue}+{r:operatingCost}"),
      r(
        "concessionFactor",
        "特许期价值因子",
        "percent",
        "MIN(1,{d:concessionLife}/20)",
      ),
      r(
        "maintenance",
        "维护资本开支",
        "money",
        "-{r:revenue}*{d:maintenanceRate}",
      ),
      r(
        "fcf",
        "特许经营现金流",
        "money",
        "({r:ebitda}*(1-" + tax + ")+{r:maintenance})*{r:concessionFactor}",
      ),
    ],
    {
      modules: ["Assets", "Projects", "Debt", "Statements"],
      longTail: 15,
      shockTests: ["volume:+", "tariff:+", "unitCost:-"],
    },
  ),

  def(
    "fintech",
    "financial",
    "sotp",
    [
      d("tpv", "TPV / AUM", "money", 9000, 0.15),
      d("takeRate", "综合变现率", "percent", 0.0085, 0.0002, "step"),
      d("clients", "活跃商户 / 客户", "number", 240, 0.12),
      d("techCost", "通道、获客与技术成本率", "percent", 0.63, -0.02, "step"),
      d("creditLoss", "信用损失率", "percent", 0.018, 0.0005, "step"),
      d("regCapital", "监管资本 / 备付金", "money", 250, 0.08),
    ],
    [
      r("paymentRevenue", "支付与平台收入", "money", "{d:tpv}*{d:takeRate}"),
      r("clientRevenue", "客户增值服务", "money", "{d:clients}*0.12"),
      r(
        "revenue",
        "净营业收入",
        "money",
        "{r:paymentRevenue}+{r:clientRevenue}",
      ),
      r(
        "operatingCost",
        "通道、获客与技术成本",
        "money",
        "-{r:revenue}*{d:techCost}",
      ),
      r("creditLoss", "信用损失", "money", "-{d:regCapital}*{d:creditLoss}"),
      r(
        "ebitda",
        "EBITDA / 风险前利润",
        "money",
        "{r:revenue}+{r:operatingCost}+{r:creditLoss}",
      ),
      r(
        "capitalIncrease",
        "监管资本增加",
        "money",
        "-({d:regCapital}-{pd:regCapital})",
      ),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")+{r:capitalIncrease}",
      ),
    ],
    {
      modules: ["Segments", "Statements"],
      shockTests: ["tpv:+", "takeRate:+", "creditLoss:-"],
    },
  ),

  def(
    "defense",
    "backlog",
    "dcf",
    [
      d("backlog", "期初在手订单", "money", 3000, 0.05),
      d("deliveries", "型号交付量", "number", 115, 0.08),
      d("acceptance", "批产 / 验收转化率", "percent", 0.88, 0.015, "step"),
      d("unitPrice", "单套 / 单批价格", "money", 8.5, 0.02),
      d("grossMargin", "学习曲线后毛利率", "percent", 0.3, 0.01, "step"),
      d("rndCapexRate", "研发及产能投入率", "percent", 0.08, -0.003, "step"),
    ],
    [
      r(
        "acceptedUnits",
        "验收交付量",
        "number",
        "{d:deliveries}*{d:acceptance}",
      ),
      r(
        "revenue",
        "确认收入",
        "money",
        "MIN({d:backlog},{r:acceptedUnits}*{d:unitPrice})",
      ),
      r(
        "endBacklog",
        "期末在手订单",
        "money",
        "MAX(0,{d:backlog}+{r:revenue}*1.15-{r:revenue})",
      ),
      r("grossProfit", "毛利", "money", "{r:revenue}*{d:grossMargin}"),
      r("rndCapex", "研发及产能投入", "money", "-{r:revenue}*{d:rndCapexRate}"),
      r("ebitda", "EBITDA", "money", "{r:grossProfit}-{r:revenue}*0.11"),
      r("receivables", "验收应收账款", "money", "{r:revenue}*0.38"),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" +
          tax +
          ")+{r:rndCapex}-({r:receivables}-{p:receivables})",
      ),
    ],
    {
      modules: ["Projects", "WorkingCapital", "PP&E", "Statements"],
      shockTests: ["deliveries:+", "grossMargin:+", "rndCapexRate:-"],
    },
  ),

  def(
    "processmaterials",
    "cycle",
    "dcf",
    [
      d("capacity", "有效产能", "number", 1500, 0.02),
      d("utilization", "开工率", "percent", 0.8, 0.02, "step"),
      d("productPrice", "产品价格", "money", 1.1, 0.01),
      d("feedEnergyCost", "单位原料与能源成本", "money", 0.67, 0.015),
      d("yield", "产品收率 / 结构", "percent", 0.92, 0.005, "step"),
      d("maintenanceRate", "维持及环保资本开支率", "percent", 0.055, 0, "flat"),
    ],
    [
      r(
        "saleable",
        "可售产量",
        "number",
        "{d:capacity}*{d:utilization}*{d:yield}",
      ),
      r("revenue", "营业收入", "money", "{r:saleable}*{d:productPrice}"),
      r(
        "variableCost",
        "原料与能源成本",
        "money",
        "-{r:saleable}*{d:feedEnergyCost}",
      ),
      r(
        "ebitda",
        "EBITDA",
        "money",
        "{r:revenue}+{r:variableCost}-{d:capacity}*0.11",
      ),
      r(
        "maintenance",
        "维持及环保资本开支",
        "money",
        "-{r:revenue}*{d:maintenanceRate}",
      ),
      r("inventory", "库存占用", "money", "{r:revenue}*0.1"),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" +
          tax +
          ")+{r:maintenance}-({r:inventory}-{p:inventory})",
      ),
    ],
    {
      modules: ["WorkingCapital", "PP&E", "Statements"],
      shockTests: ["utilization:+", "productPrice:+", "feedEnergyCost:-"],
    },
  ),

  def(
    "midstreamrefining",
    "segments",
    "sotp",
    [
      d("throughput", "原油加工 / 吞吐量", "number", 1000, 0.02),
      d("crackSpread", "炼化综合裂解价差", "money", 0.18, 0.005, "add"),
      d("tradeVolume", "贸易周转量", "number", 800, 0.04),
      d("tradeMargin", "贸易单位利润", "money", 0.025, 0.001, "add"),
      d(
        "midstreamUtilization",
        "仓储管网利用率",
        "percent",
        0.82,
        0.01,
        "step",
      ),
      d("maintenanceRate", "维持资本开支 / EBITDA", "percent", 0.12, 0, "flat"),
    ],
    [
      r(
        "refiningEbitda",
        "炼化分部EBITDA",
        "money",
        "{d:throughput}*{d:crackSpread}",
      ),
      r(
        "tradeEbitda",
        "贸易分部EBITDA",
        "money",
        "{d:tradeVolume}*{d:tradeMargin}",
      ),
      r(
        "midstreamEbitda",
        "中游分部EBITDA",
        "money",
        "{d:throughput}*0.08*{d:midstreamUtilization}",
      ),
      r(
        "revenue",
        "分部收入代理",
        "money",
        "{d:throughput}*0.6+{d:tradeVolume}*0.2",
      ),
      r(
        "ebitda",
        "合计EBITDA",
        "money",
        "SUM({r:refiningEbitda},{r:tradeEbitda},{r:midstreamEbitda})*(1-{d:maintenanceRate})",
      ),
      r(
        "maintenance",
        "维持资本开支",
        "money",
        "-{r:ebitda}*{d:maintenanceRate}",
      ),
      r(
        "fcf",
        "自由现金流",
        "money",
        "{r:ebitda}*(1-" + tax + ")+{r:maintenance}",
      ),
    ],
    {
      modules: ["Segments", "WorkingCapital", "PP&E", "Statements"],
      shockTests: ["throughput:+", "crackSpread:+", "maintenanceRate:-"],
      scenarioLabels: [
        "加工与吞吐量",
        "裂解价差与贸易利润",
        "炼化 / 贸易 / 中游倍数",
      ],
    },
  ),
];

export const DEFINITION_BY_ID = new Map(
  MODEL_DEFINITIONS.map((x) => [x.id, x]),
);

export function validateDefinitions(archetypes) {
  const ids = new Set();
  const errors = [];
  for (const definition of MODEL_DEFINITIONS) {
    if (ids.has(definition.id))
      errors.push(`duplicate definition ${definition.id}`);
    ids.add(definition.id);
    const driverKeys = new Set(definition.drivers.map((x) => x.key));
    const rowKeys = new Set(definition.rows.map((x) => x.key));
    if (driverKeys.size !== definition.drivers.length)
      errors.push(`${definition.id}: duplicate driver key`);
    if (rowKeys.size !== definition.rows.length)
      errors.push(`${definition.id}: duplicate row key`);
    const formulaText = definition.rows.map((x) => x.formula).join("\n");
    for (const driver of definition.drivers)
      if (!formulaText.includes(`{d:${driver.key}}`))
        errors.push(`${definition.id}: unused driver ${driver.key}`);
    if (!rowKeys.has("fcf")) errors.push(`${definition.id}: missing fcf row`);
    if (!rowKeys.has("revenue"))
      errors.push(`${definition.id}: missing revenue row`);
    for (const test of definition.shockTests) {
      const key = test.split(":")[0];
      if (!driverKeys.has(key))
        errors.push(`${definition.id}: shock references unknown driver ${key}`);
    }
    const outputKey =
      definition.valuation === "rnpv"
        ? ["dilutedValue", "rnpv", "fcf"].find((key) => rowKeys.has(key))
        : definition.valuation === "financial"
          ? [
              "equityValue",
              "embeddedValue",
              "bookValue",
              "netIncome",
              "fcf",
              "ebitda",
            ].find((key) => rowKeys.has(key))
          : definition.valuation === "nav"
            ? [
                "equityNav",
                "projectNav",
                "mineNav",
                "fieldNav",
                "assetNav",
              ].find((key) => rowKeys.has(key)) ||
              definition.rows.find((x) => /Nav|NAV|nav/.test(x.key))?.key ||
              "fcf"
            : definition.valuation === "distressed"
              ? "restructuredValue"
              : definition.valuation === "sotp"
                ? "ebitda"
                : definition.valuation === "multiple"
                  ? rowKeys.has("ebitda")
                    ? "ebitda"
                    : "ebitdar"
                  : "fcf";
    const reachableRows = new Set([outputKey]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const row of definition.rows) {
        if (!reachableRows.has(row.key)) continue;
        for (const match of row.formula.matchAll(/\{(?:r|p):([^}]+)\}/g)) {
          if (!reachableRows.has(match[1])) {
            reachableRows.add(match[1]);
            changed = true;
          }
        }
      }
    }
    for (const driver of definition.drivers) {
      const reachesValuation = definition.rows.some(
        (row) =>
          reachableRows.has(row.key) &&
          (row.formula.includes(`{d:${driver.key}}`) ||
            row.formula.includes(`{pd:${driver.key}}`)),
      );
      if (!reachesValuation)
        errors.push(
          `${definition.id}: driver not linked to valuation ${driver.key}`,
        );
    }
  }
  const archetypeIds = new Set(archetypes.map((x) => x.id));
  for (const id of ids)
    if (!archetypeIds.has(id))
      errors.push(`definition without archetype ${id}`);
  for (const id of archetypeIds)
    if (!ids.has(id)) errors.push(`archetype without definition ${id}`);
  if (errors.length)
    throw new Error(
      `Model v3 definition validation failed:\n${errors.join("\n")}`,
    );
  return {
    models: MODEL_DEFINITIONS.length,
    drivers: MODEL_DEFINITIONS.reduce((n, x) => n + x.drivers.length, 0),
    rows: MODEL_DEFINITIONS.reduce((n, x) => n + x.rows.length, 0),
  };
}
