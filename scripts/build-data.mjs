import fs from "node:fs/promises";
import path from "node:path";
import { diagnosticEngine } from "./diagnostic-engine-definition.mjs";
import { expansionArchetypes, expansionIndustryMappings, remapExpansionCompanyCandidate } from "./archetype-expansion-definition.mjs";

const root = path.resolve(import.meta.dirname, "..");
const dataDir = path.join(root, "data");
await fs.mkdir(dataDir, { recursive: true });

const A=(id,name,category,primary,secondary,logic,avoid,drivers,family,transaction)=>({
  id,name,category,primary,secondary,logic,avoid,drivers,family,transaction,
  crossCheck:[secondary[0]||"历史区间",secondary[1]||"反向估值"],
  dataRequired:["3–5年历史财务","业务分部或经营KPI","净债务与股本","当前市场价格及日期"],
  dataOptional:["管理层指引","一致预期","行业供需数据","可比公司估值"],
  sensitivities: family==="rnpv"?["成功概率","峰值销售","上市时点","折现率"]:family==="nav"?["资产价格","折现率","单位成本","储量/面积"]:["收入/业务量","利润率","折现率或估值倍数"],
  learning:[
    {level:"概念",task:`理解${name}为何以${drivers.slice(0,2).join("、")}为价值起点。`},
    {level:"判断",task:`识别何时采用${primary.join(" / ")}以及失效条件。`},
    {level:"建模",task:`完成${drivers.join("、")}驱动的预测与估值。`},
    {level:"实战",task:"用代表公司做三情景、反向估值和证伪清单。"}
  ]
});

const archetypes=[
 A("stable","稳定经营企业","通用经营",["FCFF DCF","P/E"],["EV/EBITDA","反向DCF"],"现金流可见且资本结构常规，经营预测可以落到收入、利润率和再投资。","亏损、现金流剧烈波动或资产价值主导时，静态P/E会失真。",["销量/客户","单价","毛利率","费用率","资本开支","营运资本"],"dcf","IPO/M&A适用；PPA视无形资产而定；LBO取决于现金流稳定性。"),
 A("brand","品牌消费","通用经营",["P/E","FCFF DCF"],["EV/EBITDA","品牌分部SOTP"],"品牌、渠道和复购决定定价权与利润率持续性。","只按账面资产或短期利润估值会忽略品牌投入和渠道变化。",["销量","均价","渠道结构","复购率","毛利率","销售费用率"],"dcf","消费并购需评估品牌无形资产、渠道协同和控制权溢价。"),
 A("retail","零售与门店","通用经营",["门店驱动DCF","EV/EBITDA"],["P/E","单店价值"],"门店数、同店增长、坪效和成熟期可形成可审计的单位经济模型。","仅用收入增速会掩盖开店、闭店和新店爬坡差异。",["期初门店","净开店","同店增长","客单价","成熟店利润率","租赁负债"],"unit","LBO常关注稳定店群现金流；并购需处理租赁和门店重叠。"),
 A("saas","SaaS订阅","通用经营",["订阅驱动DCF","EV/Revenue"],["Rule of 40","反向DCF"],"ARR、留存、获客和毛利率决定长期单位经济与经营杠杆。","亏损期P/E无意义；只用收入倍数而不看留存和增长质量会误判。",["期初ARR","新增ARR","净收入留存率","流失率","毛利率","销售效率"],"unit","IPO重视增长质量；并购重视交叉销售和客户留存；LBO通常受现金流约束。"),
 A("platform","平台与市场","通用经营",["GMV驱动DCF","EV/Revenue"],["SOTP","反向DCF"],"交易规模、抽佣率、买卖双方留存和履约成本决定平台价值。","把GMV当收入或忽略补贴和履约成本会严重高估。",["活跃用户","交易频次","客单价","GMV","抽佣率","履约/获客成本"],"unit","并购需区分网络效应协同与补贴维持成本。"),
 A("media","广告内容与游戏","通用经营",["分部SOTP","FCFF DCF"],["EV/EBITDA","用户价值"],"用户时长、流量变现、内容管线和递延收入共同驱动。","单一P/E无法处理爆款、版号、内容周期和平台分部差异。",["MAU/付费用户","ARPU","广告加载率","内容上线","递延收入","内容成本"],"sotp","PPA重点为内容版权和用户关系；并购需审视流量协同。"),
 A("semiconductor","半导体","科技制造",["周期化DCF","EV/EBITDA"],["P/E","重置成本"],"出货、ASP、产能利用率、良率和制程决定收入与利润弹性。","峰值利润P/E会低估周期风险；忽略资本开支会高估自由现金流。",["晶圆/芯片出货","ASP","产能","利用率","良率","资本开支"],"cycle","并购需考虑技术节点、客户认证和监管；LBO通常资本开支压力大。"),
 A("hardware","电子硬件","科技制造",["产品驱动DCF","P/E"],["EV/EBITDA","SOTP"],"产品周期、出货、ASP、BOM和库存决定盈利。","只外推历史毛利率会忽略新品切换和库存减值。",["出货量","ASP","产品组合","BOM成本","库存周转","研发费用"],"unit","PPA关注技术与客户关系；并购关注供应链协同。"),
 A("cyclical","周期制造","科技制造",["中周期EV/EBITDA","周期化DCF"],["P/B","重置成本"],"价格、开工率、单位成本和库存周期决定中周期盈利。","用现货峰值利润或单年P/E会放大估值偏差。",["产能","开工率","产品价格","单位成本","库存","维持性资本开支"],"cycle","并购看产能位置和协同；LBO需用中周期现金流与压力测试。"),
 A("engineering","工程与项目","科技制造",["订单驱动DCF","EV/EBITDA"],["P/E","在手订单价值"],"在手订单、转化、项目毛利和回款决定盈利与现金流。","只看收入利润会忽略合同资产、垫资和项目风险。",["新签订单","在手订单","转化率","项目毛利率","回款周期","合同资产"],"project","并购需逐项目尽调；LBO受回款波动与担保约束。"),
 A("auto","汽车与新能源车","科技制造",["产品/SOTP DCF","EV/EBITDA"],["P/S","P/E"],"销量、价格、车型结构、电池成本和软件服务决定价值。","仅按整车销量或P/S会忽略价格战、资本开支和售后价值。",["车型销量","ASP","单车毛利","电池成本","产能利用率","软件/售后收入"],"unit","并购关注平台与供应链；PPA关注品牌、技术和经销网络。"),
 A("airline","航空","交通公用",["中周期EV/EBITDAR","机队DCF"],["P/B","单位机队价值"],"ASK/RPK、客座率、票价、燃油与租赁决定盈利。","正常P/E在周期低谷或高峰不可比；需还原租赁负债。",["ASK","客座率","收益率","燃油价格","机队","租赁成本"],"asset","并购需考虑航权与机队；LBO受周期和资本密集约束。"),
 A("shipping","航运","交通公用",["NAV","中周期EV/EBITDA"],["P/B","周期化DCF"],"运力、运价、利用率和船舶价值共同驱动。","峰值运价下P/E会产生错误便宜信号。",["可用运力","运价","利用率","燃油成本","船龄","二手船价"],"nav","交易估值应逐船审视债务、租约和残值。"),
 A("utility","公用事业","交通公用",["DDM/FCFE","EV/EBITDA"],["P/B","监管资产基础"],"监管回报、装机、利用小时、燃料和资本开支决定可分配现金。","不考虑监管定价和负债结构的通用DCF会低估风险。",["装机/供给量","利用率","上网/服务价格","燃料成本","监管回报","资本开支"],"regulated","基础设施并购和LBO取决于监管现金流与债务期限。"),
 A("renewable","可再生能源项目","交通公用",["项目DCF","NAV"],["EV/EBITDA","股息收益率"],"逐项目装机、发电量、电价、补贴和债务摊还决定股权价值。","合并口径P/E会掩盖不同项目年限和融资结构。",["项目装机","利用小时","电价","弃电率","项目债务","剩余年限"],"project","项目融资、并购和PPA高度适用；LBO按项目现金瀑布分析。"),
 A("telecom","通信与铁塔","交通公用",["FCFF DCF","EV/EBITDA"],["股息收益率","P/E"],"用户、ARPU、流失、站址和资本开支决定现金流。","忽略频谱、租赁和资本开支的P/E比较不完整。",["用户/站址","ARPU/租户率","流失率","网络成本","资本开支","频谱/租赁"],"regulated","铁塔适合基础设施交易；运营商需处理频谱和监管。"),
 A("bank","银行","金融",["P/B-ROE","DDM/FCFE"],["P/E","剩余收益"],"净息差、资产增长、信用成本、资本充足率与ROE共同决定价值。","EV/EBITDA、FCFF及净债务桥不适用于金融负债。",["生息资产","净息差","手续费","不良率","信用成本","核心一级资本"],"financial","并购看账面质量、资本和协同；PPA/LBO逻辑与非金融企业不同。"),
 A("insurance","保险","金融",["P/EV","DDM"],["P/B","新业务价值"],"有效业务价值、新业务价值、投资收益和偿付能力决定价值。","通用EV/EBITDA和简单P/E无法反映准备金与资本约束。",["新单保费","新业务价值率","续期率","投资收益率","综合成本率","偿付能力"],"financial","并购重点为准备金、渠道和监管资本；传统LBO通常不适用。"),
 A("broker","券商与交易所","金融",["分部P/E","P/B"],["DDM","SOTP"],"交易量、佣金率、投行、资管和自营风险敞口驱动。","单一利润倍数会掩盖自营波动与资本占用。",["市场成交额","佣金率","投行业务量","资管规模","自营收益","净资本"],"financial","交易需分拆牌照、资本与业务线；PPA受监管限制。"),
 A("assetmgmt","资产管理","金融",["AUM驱动DCF","P/E"],["EV/EBITDA","管理费率价值"],"AUM、净流入、市场涨跌、费率和业绩报酬决定收入。","只按期末AUM或当期业绩报酬估值会放大周期。",["期初AUM","净流入","市场表现","管理费率","业绩报酬","薪酬率"],"unit","并购通常按AUM留存、关键人员和客户流失设置对价。"),
 A("developer","房地产开发","地产资产",["RNAV","P/NAV"],["P/B","清算价值"],"土储、售价、去化、建安成本、净债务和项目周期决定股权价值。","P/E会受结转节奏影响；忽略债务和受限现金会高估。",["可售货值","售价","去化率","建安成本","净债务","项目折现"],"nav","并购逐项目评估债务、税费和少数股东；LBO需谨慎。"),
 A("reit","REIT与经营性物业","地产资产",["NAV","FFO/AFFO倍数"],["股息收益率","资本化率"],"出租率、租金、资本化率、维护资本开支和债务决定价值。","P/E受折旧和公允价值变动影响，不宜作为唯一方法。",["可出租面积","出租率","单位租金","NOI率","资本化率","净债务"],"nav","资产交易和PPA高度适用；LBO按稳定NOI与再融资压力测试。"),
 A("holding","控股集团","地产资产",["SOTP/NAV","折价分析"],["穿透P/E","清算价值"],"上市/非上市资产价值、净债务、税费和控股折价决定。","合并报表P/E无法反映资产组合与少数股东。",["分部价值","持股比例","净债务","潜在税费","少数股东","控股折价"],"sotp","交易重点为分部出售、税务和控制权；可构建拆分情景。"),
 A("mining","矿业","资源",["矿山NAV","中周期EV/EBITDA"],["P/NAV","储量价值"],"储量、品位、产量、商品价格、单位成本和矿山寿命决定价值。","现货价格下P/E和忽略维持资本开支的DCF会失真。",["可采储量","品位","产量","商品价格","现金成本","矿山寿命"],"nav","并购需技术报告、复垦义务和资源税；LBO用压力商品价。"),
 A("oilgas","油气勘探生产","资源",["分区NAV","EV/2P储量"],["中周期EV/EBITDA","产量DCF"],"储量、产量递减、实现油价、单位成本和开发资本开支决定价值。","静态P/E忽略储量耗竭和商品周期。",["2P储量","产量","递减率","实现价格","单位成本","开发资本开支"],"nav","交易需逐区块评估权益、弃置义务和对冲。"),
 A("maturepharma","成熟制药","医疗",["产品DCF","P/E"],["EV/EBITDA","产品SOTP"],"在售产品销量、价格、专利期、区域和销售投入形成可预测现金流。","仅看总收入增速会掩盖专利悬崖和单品集中。",["产品患者/销量","治疗价格","市场份额","专利剩余期","毛利率","销售/研发费用"],"dcf","并购需评估产品权利、专利和协同；PPA关注技术与品牌。"),
 A("innovativepharma","创新药","医疗",["管线rNPV","产品SOTP"],["EV/Pipeline","授权交易法"],"每条管线的适应症、阶段成功率、上市时点和峰值销售决定价值。","亏损期P/E、简单P/S和不分阶段的DCF均缺乏经济含义。",["目标患者","渗透率","治疗价格","研发成功率","上市时点","专利/独占期"],"rnpv","授权与并购需拆分首付款、里程碑、销售分成和控制权。"),
 A("biotech","未盈利Biotech","医疗",["管线rNPV","现金调整价值"],["可比交易","融资情景"],"临床事件概率、现金跑道、融资稀释和失败情景共同决定股权价值。","P/E/EV EBITDA不可用；忽略融资稀释会显著高估每股价值。",["临床阶段","成功概率","里程碑时间","现金消耗","现金余额","融资稀释"],"rnpv","并购按管线和或有对价；LBO通常不适用。"),
 A("crocmo","CRO/CDMO","医疗",["订单产能DCF","EV/EBITDA"],["P/E","订单价值"],"在手订单、项目转化、产能利用率、客户阶段和利润率驱动。","把订单全部当收入或忽略客户取消/阶段失败会高估。",["在手订单","新增订单","转化率","产能","利用率","项目毛利率"],"project","并购关注客户集中、产能协同与质量体系；PPA关注客户关系。"),
 A("meddevice","医疗器械","医疗",["装机耗材DCF","P/E"],["EV/EBITDA","产品SOTP"],"设备装机、耗材复购、手术量、价格和产品组合决定价值。","只看设备收入会忽略装机基数与后续耗材，也可能漏看集采。",["新增装机","累计装机","单机耗材量","耗材价格","产品组合","研发/注册投入"],"unit","并购与PPA关注技术、注册证和客户关系。"),
 A("healthservice","医院与医疗服务","医疗",["床位/门店DCF","EV/EBITDA"],["P/E","单体资产价值"],"床位或门店数、利用率、客单价、成熟周期与医生资源决定单位经济。","只按收入倍数会忽略新院爬坡、租赁和医生成本。",["床位/门店","利用率","就诊量","客单价","成熟期","医护成本率"],"unit","并购需逐机构评估牌照、医保、医生和租赁；LBO看成熟资产现金流。"),
 A("distressed","困境与扭亏企业","特殊状态",["情景清算价值","重组SOTP"],["正常化EV/EBITDA","期权价值"],"流动性、债务到期、资产可变现价值和扭亏路径决定剩余股权。","常规P/E与持续经营DCF会掩盖破产、稀释和重组风险。",["现金跑道","债务到期","资产处置价值","重组成本","正常化利润","稀释比例"],"distressed","重组与并购适用；传统LBO不适用，需单独债权/股权瀑布。"),
 ...expansionArchetypes
];

const swSectors={
 "农林牧渔":["种植业","养殖业","饲料","农产品加工","动物保健"],"基础化工":["化学原料","化学制品","农化制品","塑料","橡胶"],"钢铁":["普钢","特钢","冶钢原料"],"有色金属":["工业金属","贵金属","能源金属","小金属","金属新材料"],"电子":["半导体","消费电子","元件","光学光电子","电子化学品"],"家用电器":["白色家电","黑色家电","小家电","厨卫电器","照明设备"],"食品饮料":["白酒","非白酒","饮料乳品","休闲食品","调味发酵品"],"纺织服饰":["服装家纺","纺织制造","饰品"],"轻工制造":["造纸","包装印刷","家居用品","文娱用品"],"医药生物":["化学制药","中药","生物制品","医疗器械","医疗服务","医药商业"],"公用事业":["电力","燃气","环境治理","水务"],"交通运输":["航空机场","航运港口","物流","铁路公路"],"房地产":["房地产开发","房地产服务"],"商贸零售":["一般零售","专业连锁","互联网电商","旅游零售"],"社会服务":["旅游及景区","酒店餐饮","教育","专业服务","体育"],"综合":["综合"],"建筑材料":["水泥","玻璃玻纤","装修建材"],"建筑装饰":["房屋建设","基础建设","专业工程","工程咨询服务"],"电力设备":["电机","电网设备","光伏设备","风电设备","电池"],"国防军工":["航空装备","航海装备","地面兵装","军工电子"],"计算机":["计算机设备","软件开发","IT服务"],"传媒":["游戏","广告营销","影视院线","数字媒体","出版"],"通信":["通信服务","通信设备"],"银行":["国有大型银行","股份制银行","城商行","农商行"],"非银金融":["证券","保险","多元金融"],"汽车":["乘用车","商用车","汽车零部件","汽车服务","摩托车"],"机械设备":["通用设备","专用设备","轨交设备","工程机械","自动化设备"],"煤炭":["煤炭开采","焦炭"],"石油石化":["油气开采","油服工程","炼化及贸易"],"环保":["环境治理","环保设备"],"美容护理":["化妆品","医疗美容","个护用品"]
};

const keywordMap=[
 [/创新药|生物制品|疫苗/,"innovativepharma"],[/医疗研发外包|CRO|CDMO/,"crocmo"],[/医疗器械|医疗设备|医疗耗材|体外诊断/,"meddevice"],[/医院|医疗服务|医疗美容/,"healthservice"],[/化学制药|中药|医药商业/,"maturepharma"],[/银行/,"bank"],[/保险/,"insurance"],[/证券|期货|交易所/,"broker"],[/资产管理|信托/,"assetmgmt"],[/房地产开发/,"developer"],[/房产租赁|物业管理|REIT/,"reit"],[/煤炭|金属|采矿|贵金属|工业金属|能源金属/,"mining"],[/油气开采/,"oilgas"],[/航空/,"airline"],[/航运|港口/,"shipping"],[/电力|燃气|水务/,"utility"],[/光伏|风电|电池/,"renewable"],[/通信服务|铁塔/,"telecom"],[/半导体/,"semiconductor"],[/消费电子|计算机设备|通信设备|电子/,"hardware"],[/软件|IT服务/,"saas"],[/游戏|广告|影视|媒体|出版/,"media"],[/互联网电商/,"platform"],[/零售|连锁/,"retail"],[/白酒|饮料|食品|乳品|服装|化妆品|家电/,"brand"],[/汽车/,"auto"],[/工程|建筑|基础建设/,"engineering"],[/钢铁|化工|水泥|玻璃|造纸|机械|工业/,"cyclical"],[/综合/,"holding"],[/环保/,"utility"],[/.*/,"stable"]
];
const infer=(text)=>keywordMap.find(([re])=>re.test(text))[1];
let industryNodes=[];let mappings=[];let n=0;
for(const [sector,leaves] of Object.entries(swSectors)){
 const sId=`SW-${String(++n).padStart(2,"0")}`;
 industryNodes.push({id:sId,standard:"申万研究映射",version:"2021-snapshot",level:1,code:sId,name:sector,parentId:null,sourceStatus:"官方名称骨架/内部估值映射"});
 leaves.forEach((leaf,i)=>{const id=`${sId}-${String(i+1).padStart(2,"0")}`;industryNodes.push({id,standard:"申万研究映射",version:"2021-snapshot",level:3,code:id,name:leaf,parentId:sId,aliases:[]});mappings.push({industryId:id,archetypeIds:[infer(`${sector}${leaf}`)],weight:1,rule:"行业初筛；仍需结合商业模式与生命周期问卷"});});
}
const expansionMappingById=new Map(expansionIndustryMappings.map(item=>[item.industryId,item]));
mappings=mappings.map(item=>expansionMappingById.get(item.industryId)||item);

const exemplars={
 "A股":[["600519","贵州茅台","brand"],["000858","五粮液","brand"],["000333","美的集团","brand"],["000651","格力电器","brand"],["600036","招商银行","bank"],["601398","工商银行","bank"],["601318","中国平安","insurance"],["300750","宁德时代","auto"],["002594","比亚迪","auto"],["688981","中芯国际","semiconductor"],["603986","兆易创新","semiconductor"],["600276","恒瑞医药","maturepharma"],["688235","百济神州","innovativepharma"],["603259","药明康德","crocmo"],["300760","迈瑞医疗","meddevice"],["600763","通策医疗","healthservice"],["600900","长江电力","utility"],["601012","隆基绿能","renewable"],["600028","中国石化","oilgas"],["601899","紫金矿业","mining"]],
 "港股":[["00700","腾讯控股","media"],["09988","阿里巴巴-SW","platform"],["03690","美团-W","platform"],["00941","中国移动","telecom"],["00005","汇丰控股","bank"],["01299","友邦保险","insurance"],["02318","中国平安","insurance"],["01211","比亚迪股份","auto"],["02015","理想汽车-W","auto"],["01810","小米集团-W","hardware"],["02269","药明生物","crocmo"],["06160","百济神州","innovativepharma"],["01093","石药集团","maturepharma"],["01177","中国生物制药","maturepharma"],["00853","微创医疗","meddevice"],["00669","创科实业","hardware"],["00883","中国海洋石油","oilgas"],["02600","中国铝业","mining"],["00823","领展房产基金","reit"],["00016","新鸿基地产","developer"]],
 "美股":[["AAPL","Apple","hardware"],["MSFT","Microsoft","saas"],["GOOGL","Alphabet","media"],["AMZN","Amazon","platform"],["META","Meta Platforms","media"],["NVDA","NVIDIA","semiconductor"],["TSM","TSMC ADR","semiconductor"],["JPM","JPMorgan Chase","bank"],["BRK.B","Berkshire Hathaway","holding"],["V","Visa","platform"],["WMT","Walmart","retail"],["COST","Costco","retail"],["KO","Coca-Cola","brand"],["XOM","Exxon Mobil","oilgas"],["NEE","NextEra Energy","renewable"],["AMT","American Tower","telecom"],["PLD","Prologis","reit"],["LLY","Eli Lilly","maturepharma"],["VRTX","Vertex Pharmaceuticals","innovativepharma"],["MRNA","Moderna","biotech"]]
};
const targets={"A股":120,"港股":80,"美股":100};
const marketCodes={"A股":"CN","港股":"HK","美股":"US"};
let companies=[];
for(const [market,seeds] of Object.entries(exemplars)){
  for(let i=0;i<targets[market];i++){
    const seed=seeds[i%seeds.length];const cycle=Math.floor(i/seeds.length);
    companies.push({id:`${marketCodes[market]}-${String(i+1).padStart(3,"0")}`,ticker:cycle===0?seed[0]:`${seed[0]}-教学分部${cycle+1}`,name:cycle===0?seed[1]:`${seed[1]} · 教学分部${cycle+1}`,market,archetypeIds:[seed[2]],segments:cycle===0?[{name:"主营业务",archetypeId:seed[2],weight:1}]:[{name:`教学业务分部${cycle+1}`,archetypeId:seed[2],weight:1}],lifecycle:"按诊断确认",verificationStatus:cycle===0?"人工核验代表公司":"教学扩展记录-需以最新披露复核",sourceDate:"2026-08-10",sourceType:"教学公司库，不含实时财务"});
  }
}
try{
 const currentCompanies=JSON.parse(await fs.readFile(path.join(dataDir,"companies-codex.json"),"utf8"));
 if(Array.isArray(currentCompanies)&&currentCompanies.length>=companies.length)companies=currentCompanies;
}catch{}
if(companies.length===300){
 try{
  const marketSnapshot=JSON.parse(await fs.readFile(path.join(dataDir,"companies-market-snapshot-codex.json"),"utf8"));
  if(Array.isArray(marketSnapshot)&&marketSnapshot.length===300)companies=marketSnapshot;
 }catch{}
}
companies=companies.map(company=>remapExpansionCompanyCandidate(company).company);

const questions=diagnosticEngine;

const playbooks=archetypes.map(a=>({archetypeId:a.id,summary:a.logic,whyApplicable:a.logic,whyNot:a.avoid,methods:{primary:a.primary,secondary:a.secondary,crossCheck:a.crossCheck},drivers:a.drivers,dataRequired:a.dataRequired,dataOptional:a.dataOptional,sensitivities:a.sensitivities,transaction:a.transaction,transactionScenarios:a.transactionScenarios,learning:a.learning,source:{status:"方法论/教学假设",asOf:"2026-08-11",version:"2.1"}}));
const manifest=archetypes.map((a,i)=>({modelId:`M${String(i+1).padStart(2,"0")}`,archetypeId:a.id,name:a.name,file:`workbooks/models/${String(i+1).padStart(2,"0")}-${a.id}-${a.name.replace(/[\\/:*?\"<>|]/g,"-")}.xlsx`,version:i<32?"2.0":"2.1",status:"screen-grade",inputMode:"手工输入+教学示例",sheets:["Cover","Assumptions","Drivers","Forecast","Valuation","Scenarios","Transaction","Checks","Sources"]}));
const metadata={version:"2.1",asOf:"2026-08-11",classification:{gics:"GICS methodology February 2025; official sub-industry snapshot generated separately",sw:"申万行业分类标准2021名称骨架；代码为本系统内部研究代码，非授权官方代码文件"},counts:{archetypes:archetypes.length,companies:companies.length,markets:{A:companies.filter(x=>x.market==="A股").length,HK:companies.filter(x=>x.market==="港股").length,US:companies.filter(x=>x.market==="美股").length},swNodes:industryNodes.length},limitations:["公司教学扩展记录不是独立上市主体，使用前必须按最新披露复核","系统不提供实时价格、财务和一致预期","行业标签只是入口，最终原型取决于商业模式与生命周期","原32类估值原型已增量增加8类基础原型；行业映射仍需通过商业模式、生命周期和分部诊断确认"]};
await Promise.all([
 fs.writeFile(path.join(dataDir,"archetypes-codex.json"),JSON.stringify(archetypes,null,2),"utf8"),
 fs.writeFile(path.join(dataDir,"industry-nodes-codex.json"),JSON.stringify(industryNodes,null,2),"utf8"),
 fs.writeFile(path.join(dataDir,"industry-mappings-codex.json"),JSON.stringify(mappings,null,2),"utf8"),
 fs.writeFile(path.join(dataDir,"companies-codex.json"),JSON.stringify(companies,null,2),"utf8"),
 fs.writeFile(path.join(dataDir,"diagnostic-rules-codex.json"),JSON.stringify(questions,null,2),"utf8"),
 fs.writeFile(path.join(dataDir,"playbooks-codex.json"),JSON.stringify(playbooks,null,2),"utf8"),
 fs.writeFile(path.join(dataDir,"model-manifest-codex.json"),JSON.stringify(manifest,null,2),"utf8"),
 fs.writeFile(path.join(dataDir,"metadata-codex.json"),JSON.stringify(metadata,null,2),"utf8")
]);
console.log(JSON.stringify(metadata.counts));
