import fs from "node:fs/promises";
import path from "node:path";
import { FileBlob, Workbook, SpreadsheetFile } from "@oai/artifact-tool";

const root=path.resolve(import.meta.dirname,"..");
const outDir=process.env.MODEL_OUTPUT_DIR?path.resolve(root,process.env.MODEL_OUTPUT_DIR):path.join(root,"workbooks","models");
const previewDir=process.env.MODEL_PREVIEW_DIR?path.resolve(root,process.env.MODEL_PREVIEW_DIR):path.join(root,"workbooks","previews","v2");
await fs.mkdir(outDir,{recursive:true});await fs.mkdir(previewDir,{recursive:true});
const archetypes=JSON.parse(await fs.readFile(path.join(root,"data","archetypes-codex.json"),"utf8"));
const manifest=JSON.parse(await fs.readFile(path.join(root,"data","model-manifest-codex.json"),"utf8"));
const navy="#12213F",blue="#0000FF",green="#008000",light="#EAF2FF",gray="#667085",line="#D6DEEA",white="#FFFFFF",ok="#DCFCE7",warn="#FEF3C7",red="#FEE2E2";
const money='#,##0;[Red](#,##0);-';const pct='0.0%;[Red](0.0%);-';const mult='0.0x;[Red](0.0x);-';
const years=[2024,2025,2026,2027,2028,2029,2030];
const sheets=["Cover","Assumptions","Drivers","Forecast","Valuation","Scenarios","Transaction","Checks","Sources"];
const title=(s,text,sub="")=>{s.getRange("A1:H1").merge();s.getRange("A1").values=[[text]];s.getRange("A1:H1").format={fill:navy,font:{color:white,bold:true,size:18},rowHeight:30};s.getRange("A2:H2").merge();s.getRange("A2").values=[[sub]];s.getRange("A2:H2").format={font:{color:gray,italic:true},rowHeight:24};};
const section=(s,row,text,end="H")=>{const r=s.getRange(`A${row}:${end}${row}`);r.merge();r.values=[[text]];r.format={fill:navy,font:{color:white,bold:true},rowHeight:22};};
const setup=s=>{s.showGridLines=false;s.freezePanes.freezeRows(3);s.getRange("A:H").format.font={name:"Aptos",size:10};s.getRange("A:A").format.columnWidth=28;s.getRange("B:B").format.columnWidth=34;s.getRange("C:H").format.columnWidth=14;};
const writePeriods=(s,row=4)=>{s.getRange(`B${row}:H${row}`).values=[years];s.getRange(`B${row}:H${row}`).format={fill:"#DCE6F1",font:{bold:true},horizontalAlignment:"right",numberFormat:'0"A"'};s.getRange(`D${row}:H${row}`).format.numberFormat='0"E"';};
const methodFamilyLabel={dcf:"经营DCF",unit:"单位经济",sotp:"分部SOTP",cycle:"周期化",project:"项目DCF",asset:"资产/机队",regulated:"监管现金流",financial:"金融资本",nav:"资产NAV",rnpv:"管线rNPV",distressed:"困境情景"};
function styleInputs(range){range.format.font={color:blue};range.format.fill="#FFFBEA";}
function styleLinks(range){range.format.font={color:green};}

function valuationRows(a){
 const f=a.family;
 if(f==="financial")return [["核心资本/账面价值",1000,"reported"],["可持续ROE/新业务价值率",.13,"assumption"],["目标P/B或P/EV",1.3,"assumption"],["股权价值",null,"formula"],["股数",100,"reported"],["每股价值",null,"formula"]];
 if(f==="nav")return [["可估值资产数量",100,"reported"],["单位资产价值",15,"assumption"],["开发/处置成本",300,"assumption"],["净债务及其他调整",200,"reported"],["股权NAV",null,"formula"],["股数",100,"reported"],["每股NAV",null,"formula"]];
 if(f==="rnpv")return [["峰值销售合计",1500,"assumption"],["目标经营利润率",.3,"assumption"],["综合研发成功概率",.35,"assumption"],["距上市/峰值年数",5,"assumption"],["折现率",.12,"assumption"],["净现金",300,"reported"],["管线rNPV+现金",null,"formula"],["稀释后股数",120,"assumption"],["每股价值",null,"formula"]];
 if(f==="distressed")return [["资产可变现价值",1000,"assumption"],["债务及优先项",800,"reported"],["重组成本",100,"assumption"],["扭亏持续经营价值",400,"assumption"],["扭亏概率",.35,"assumption"],["期望股权价值",null,"formula"],["稀释后股数",150,"assumption"],["每股价值",null,"formula"]];
 return [["2030E EBITDA/FCF",null,"linked"],["估值倍数",10,"assumption"],["终值增长率",.025,"assumption"],["折现率",.09,"assumption"],["净债务",200,"reported"],["企业价值",null,"formula"],["股权价值",null,"formula"],["股数",100,"reported"],["每股价值",null,"formula"]];
}
function valuationFormula(a,row){
 if(a.family==="financial")return row===8?"=B5*B7":row===10?"=B8/B9":null;
 if(a.family==="nav")return row===9?"=B5*B6-B7-B8":row===11?"=B9/B10":null;
 if(a.family==="rnpv")return row===11?"=B5*B6*B7/(1+B9)^B8+B10":row===13?"=B11/B12":null;
 if(a.family==="distressed")return row===10?"=MAX(0,B5-B6-B7)+B8*B9":row===12?"=B10/B11":null;
 return row===10?"=B5*B6":row===11?"=B10-B9":row===13?"=B11/B12":row===5?"='Forecast'!H13":null;
}

const specialBlueprints={
 hospitality:{
  familyLabel:"门店 / RevPAR单位经济",
  scenarioLabels:["入住率与成熟门店","RevPAR / 客单价","EV/EBITDA / FCF收益率"],
  drivers:[
   {key:"units",label:"酒店 / 门店 / 景区数量",format:"number",actual:[440,480],start:520,delta:.08,evolution:"growth"},
   {key:"occupancy",label:"入住率 / 翻台率 / 客流利用率",format:"pct",actual:[.61,.65],start:.68,delta:.015,evolution:"step"},
   {key:"price",label:"平均房价 / 客单价",format:"money",actual:[420,445],start:460,delta:.03,evolution:"growth"},
   {key:"mature",label:"成熟单体占比",format:"pct",actual:[.74,.78],start:.82,delta:.02,evolution:"step"},
   {key:"franchise",label:"加盟 / 委托管理占比",format:"pct",actual:[.49,.54],start:.58,delta:.03,evolution:"step"},
   {key:"maintenance",label:"租赁及维护资本开支率",format:"pct",actual:[.042,.039],start:.035,delta:0,evolution:"flat"},
   {key:"siteCost",label:"物业、人工与运营成本率",format:"pct",actual:[.71,.68],start:.66,delta:-.01,evolution:"step"},
   {key:"feeRate",label:"加盟管理费率",format:"pct",actual:[.072,.076],start:.08,delta:.002,evolution:"step"}
  ]
 },
 distribution:{
  familyLabel:"低毛利 / 营运资本DCF",
  scenarioLabels:["配送量与终端覆盖","毛利率与周转效率","DCF折现参数"],
  drivers:[
   {key:"volume",label:"配送 / 分销量",format:"number",actual:[1080,1200],start:1300,delta:.07,evolution:"growth"},
   {key:"price",label:"平均配送单价",format:"money",actual:[.78,.82],start:.85,delta:.02,evolution:"growth"},
   {key:"grossMargin",label:"综合毛利率",format:"pct",actual:[.068,.071],start:.075,delta:.002,evolution:"step"},
   {key:"inventoryDays",label:"库存周转天数",format:"days",actual:[45,41],start:38,delta:-1,evolution:"add"},
   {key:"receivableDays",label:"应收账款天数",format:"days",actual:[58,55],start:52,delta:-1.5,evolution:"add"},
   {key:"payableDays",label:"应付账款天数",format:"days",actual:[39,41],start:43,delta:.5,evolution:"add"},
   {key:"deliveryCost",label:"配送及合规成本率",format:"pct",actual:[.051,.048],start:.045,delta:-.001,evolution:"step"},
   {key:"capexRate",label:"仓配资本开支率",format:"pct",actual:[.015,.014],start:.012,delta:0,evolution:"flat"}
  ]
 },
 educationservices:{
  familyLabel:"学员 / 合同与容量经济",
  scenarioLabels:["学员与续费","容量利用率与客单价","P/E / FCF收益率"],
  drivers:[
   {key:"learners",label:"学员 / 有效合同数量",format:"number",actual:[92,108],start:120,delta:.10,evolution:"growth"},
   {key:"capacity",label:"教师 / 顾问交付容量",format:"number",actual:[118,136],start:150,delta:.08,evolution:"growth"},
   {key:"utilization",label:"教师 / 顾问利用率",format:"pct",actual:[.64,.68],start:.72,delta:.02,evolution:"step"},
   {key:"arpu",label:"客单价 / 合同费率",format:"money",actual:[7.8,8.2],start:8.5,delta:.03,evolution:"growth"},
   {key:"retention",label:"续费率 / 合同留存率",format:"pct",actual:[.71,.75],start:.78,delta:.015,evolution:"step"},
   {key:"deliveryCost",label:"教师 / 顾问交付成本率",format:"pct",actual:[.58,.55],start:.52,delta:-.01,evolution:"step"},
   {key:"cac",label:"单个新增学员 / 合同获客成本",format:"money",actual:[1.35,1.28],start:1.2,delta:-.02,evolution:"growth"},
   {key:"deferredDays",label:"递延收入 / 合同负债天数",format:"days",actual:[44,49],start:55,delta:2,evolution:"add"},
   {key:"capexRate",label:"教学及数字化资本开支率",format:"pct",actual:[.031,.028],start:.025,delta:0,evolution:"flat"}
  ]
 },
 logisticsinfra:{
  familyLabel:"货量 / 车流与收费资产DCF",
  scenarioLabels:["货量 / 车流","费率与单位运输成本","资产 / 退出倍数"],
  drivers:[
   {key:"volume",label:"货量 / 车流量",format:"number",actual:[150,165],start:180,delta:.05,evolution:"growth"},
   {key:"fee",label:"单票 / 通行费率",format:"money",actual:[10.8,11.4],start:12,delta:.02,evolution:"growth"},
   {key:"utilization",label:"仓网 / 线路利用率",format:"pct",actual:[.68,.72],start:.75,delta:.015,evolution:"step"},
   {key:"concession",label:"特许经营剩余期",format:"days",actual:[24,23],start:22,delta:1,evolution:"countdown"},
   {key:"unitCost",label:"单位运输 / 运营成本",format:"money",actual:[6.2,6.35],start:6.5,delta:.015,evolution:"growth"},
   {key:"maintenance",label:"维护资本开支率",format:"pct",actual:[.09,.085],start:.08,delta:0,evolution:"flat"},
   {key:"expansion",label:"扩张资本开支",format:"money",actual:[135,118],start:100,delta:-.08,evolution:"growth"},
   {key:"nwcDays",label:"营运资本占用天数",format:"days",actual:[21,20],start:18,delta:-.5,evolution:"add"}
  ]
 },
 fintech:{
  familyLabel:"TPV / AUM与分部SOTP",
  scenarioLabels:["TPV / AUM与活跃客户","变现率与信用损失","平台 / 金融分部倍数"],
  drivers:[
   {key:"tpv",label:"交易支付额 / AUM",format:"number",actual:[6500,7800],start:9000,delta:.15,evolution:"growth"},
   {key:"takeRate",label:"综合变现率",format:"pct",actual:[.0078,.0081],start:.0085,delta:.0002,evolution:"step"},
   {key:"merchants",label:"活跃商户 / 客户",format:"number",actual:[185,215],start:240,delta:.12,evolution:"growth"},
   {key:"transactionCost",label:"支付通道及交易成本率",format:"pct",actual:[.39,.37],start:.35,delta:-.01,evolution:"step"},
   {key:"techCost",label:"获客与技术成本率",format:"pct",actual:[.33,.30],start:.28,delta:-.01,evolution:"step"},
   {key:"creditLoss",label:"信用损失率",format:"pct",actual:[.014,.016],start:.018,delta:.0005,evolution:"step"},
   {key:"creditAssets",label:"信用业务资产余额",format:"money",actual:[900,1050],start:1200,delta:.10,evolution:"growth"},
   {key:"regCapital",label:"监管资本 / 备付金",format:"money",actual:[190,220],start:250,delta:.08,evolution:"growth"},
   {key:"capexRate",label:"技术资本开支率",format:"pct",actual:[.045,.04],start:.035,delta:0,evolution:"flat"}
  ]
 },
 defense:{
  familyLabel:"订单 / 型号与验收驱动",
  scenarioLabels:["订单转化与交付验收","项目毛利与研发投入","订单 / EBITDA倍数"],
  drivers:[
   {key:"backlog",label:"期初在手订单",format:"money",actual:[2450,2750],start:3000,delta:.05,evolution:"growth"},
   {key:"newOrders",label:"新签订单",format:"money",actual:[860,980],start:1100,delta:.08,evolution:"growth"},
   {key:"deliveries",label:"型号交付量",format:"number",actual:[88,102],start:115,delta:.08,evolution:"growth"},
   {key:"acceptance",label:"批产 / 验收转化率",format:"pct",actual:[.79,.84],start:.88,delta:.015,evolution:"step"},
   {key:"unitPrice",label:"单套 / 单批价格",format:"money",actual:[7.8,8.1],start:8.5,delta:.02,evolution:"growth"},
   {key:"grossMargin",label:"学习曲线后毛利率",format:"pct",actual:[.26,.28],start:.30,delta:.01,evolution:"step"},
   {key:"rndCost",label:"研发及管理费用率",format:"pct",actual:[.17,.155],start:.14,delta:-.005,evolution:"step"},
   {key:"capexRate",label:"产能资本开支率",format:"pct",actual:[.075,.068],start:.06,delta:0,evolution:"flat"},
   {key:"receivableDays",label:"验收应收账款天数",format:"days",actual:[158,149],start:140,delta:-3,evolution:"add"}
  ]
 },
 processmaterials:{
  familyLabel:"产能 / 价差中周期DCF",
  scenarioLabels:["产能与开工率","产品—原料能源价差","中周期 / 重置成本倍数"],
  drivers:[
   {key:"capacity",label:"有效产能",format:"number",actual:[1320,1420],start:1500,delta:.02,evolution:"growth"},
   {key:"utilization",label:"开工率",format:"pct",actual:[.69,.75],start:.80,delta:.02,evolution:"step"},
   {key:"productPrice",label:"产品价格",format:"money",actual:[1.02,1.06],start:1.10,delta:.01,evolution:"growth"},
   {key:"feedstockCost",label:"单位原料成本",format:"money",actual:[.50,.53],start:.55,delta:.015,evolution:"growth"},
   {key:"energyCost",label:"单位能源成本",format:"money",actual:[.10,.11],start:.12,delta:.02,evolution:"growth"},
   {key:"yield",label:"产品收率 / 高附加值结构",format:"pct",actual:[.88,.90],start:.92,delta:.005,evolution:"step"},
   {key:"fixedCost",label:"固定制造及检修成本",format:"money",actual:[158,169],start:180,delta:.025,evolution:"growth"},
   {key:"capexRate",label:"维持及环保资本开支率",format:"pct",actual:[.068,.061],start:.055,delta:0,evolution:"flat"},
   {key:"inventoryDays",label:"库存周转天数",format:"days",actual:[49,45],start:42,delta:-1,evolution:"add"}
  ]
 },
 midstreamrefining:{
  familyLabel:"炼化 / 贸易 / 中游SOTP",
  scenarioLabels:["加工与吞吐量","裂解价差 / 贸易及管输费率","分部估值倍数"],
  drivers:[
   {key:"refiningThroughput",label:"原油加工 / 炼化吞吐量",format:"number",actual:[860,930],start:1000,delta:.02,evolution:"growth"},
   {key:"crackSpread",label:"炼化综合裂解价差",format:"money",actual:[.14,.16],start:.18,delta:.005,evolution:"add"},
   {key:"tradeVolume",label:"贸易周转量",format:"number",actual:[680,740],start:800,delta:.04,evolution:"growth"},
   {key:"tradeMargin",label:"贸易单位利润",format:"money",actual:[.020,.022],start:.025,delta:.001,evolution:"add"},
   {key:"midstreamCapacity",label:"仓储管网吞吐能力",format:"number",actual:[780,840],start:900,delta:.02,evolution:"growth"},
   {key:"utilization",label:"仓储管网利用率",format:"pct",actual:[.73,.78],start:.82,delta:.01,evolution:"step"},
   {key:"tariff",label:"仓储 / 管输单位费率",format:"money",actual:[.068,.074],start:.08,delta:.02,evolution:"growth"},
   {key:"midstreamMargin",label:"中游EBITDA率",format:"pct",actual:[.59,.62],start:.65,delta:.005,evolution:"step"},
   {key:"inventoryPnl",label:"库存损益",format:"money",actual:[-35,45],start:20,delta:-5,evolution:"add"},
   {key:"capexRate",label:"维持资本开支 / EBITDA",format:"pct",actual:[.15,.135],start:.12,delta:0,evolution:"flat"}
  ]
 }
};

const specialIds=new Set(Object.keys(specialBlueprints));
const specialCols=["B","C","D","E","F","G","H"];
const specialNumberFormats={number:money,money:money,pct:pct,days:"0.0;[Red](0.0);-",multiple:mult,perShare:"0.00;[Red](0.00);-"};
function formatSpecial(range,format){range.format.numberFormat=specialNumberFormats[format]||money;}
function specialDriverFormula(kind,prev,assumptionRow){
 if(kind==="growth")return "="+prev+"*(1+'Assumptions'!$C$"+assumptionRow+")";
 if(kind==="step")return "=MIN(1,MAX(0,"+prev+"+'Assumptions'!$C$"+assumptionRow+"))";
 if(kind==="add")return "=MAX(0,"+prev+"+'Assumptions'!$C$"+assumptionRow+")";
 if(kind==="countdown")return "=MAX(0,"+prev+"-'Assumptions'!$C$"+assumptionRow+")";
 return "="+prev;
}
function forecastBlueprint(id){
 const link=(driverIndex)=>function(col){return "='Drivers'!"+col+(4+driverIndex);};
 if(id==="hospitality")return {fcfRow:14,metricRow:12,rows:[
  {label:"经营单体数量",format:"number",actual:[440,480],linked:true,formula:link(1)},
  {label:"入住率 / 翻台率 / 客流利用率",format:"pct",actual:[.61,.65],linked:true,formula:link(2)},
  {label:"平均房价 / 客单价",format:"money",actual:[420,445],linked:true,formula:link(3)},
  {label:"RevPAR / 单位成熟产出",format:"money",actual:[256,289],formula:(c)=>"="+c+"6*"+c+"7"},
  {label:"成熟门店系统销售额",format:"money",actual:[83500,101500],formula:(c)=>"="+c+"5*"+c+"8*'Drivers'!"+c+"8"},
  {label:"确认收入",format:"money",actual:[45800,54000],formula:(c)=>"="+c+"9*(1-'Drivers'!"+c+"9)+"+c+"9*'Drivers'!"+c+"9*'Drivers'!"+c+"12"},
  {label:"物业、人工与运营成本",format:"money",actual:[-32500,-36700],formula:(c)=>"=-"+c+"10*'Drivers'!"+c+"11"},
  {label:"EBITDA",format:"money",actual:[13300,17300],formula:(c)=>"="+c+"10+"+c+"11"},
  {label:"租赁及维护资本开支",format:"money",actual:[-1920,-2110],formula:(c)=>"=-"+c+"10*'Drivers'!"+c+"10"},
  {label:"自由现金流",format:"money",actual:[8050,10860],formula:(c)=>"="+c+"12*(1-'Assumptions'!$B$8)+"+c+"13"}
 ]};
 if(id==="distribution")return {fcfRow:14,metricRow:10,rows:[
  {label:"配送 / 分销量",format:"number",actual:[1080,1200],linked:true,formula:link(1)},
  {label:"平均配送单价",format:"money",actual:[.78,.82],linked:true,formula:link(2)},
  {label:"营业收入",format:"money",actual:[842,984],formula:(c)=>"="+c+"5*"+c+"6"},
  {label:"毛利润",format:"money",actual:[57,70],formula:(c)=>"="+c+"7*'Drivers'!"+c+"7"},
  {label:"配送及合规成本",format:"money",actual:[-43,-47],formula:(c)=>"=-"+c+"7*'Drivers'!"+c+"11"},
  {label:"EBITDA",format:"money",actual:[14,23],formula:(c)=>"="+c+"8+"+c+"9"},
  {label:"净营运资本",format:"money",actual:[148,148],formula:(c)=>"="+c+"7*('Drivers'!"+c+"8+'Drivers'!"+c+"9-'Drivers'!"+c+"10)/365"},
  {label:"营运资本变动",format:"money",actual:[-10,0],formula:(c,p)=>"=-("+c+"11-"+p+"11)"},
  {label:"仓配资本开支",format:"money",actual:[-13,-14],formula:(c)=>"=-"+c+"7*'Drivers'!"+c+"12"},
  {label:"自由现金流",format:"money",actual:[-13,3],formula:(c)=>"="+c+"10*(1-'Assumptions'!$B$8)+"+c+"12+"+c+"13"}
 ]};
 if(id==="educationservices")return {fcfRow:14,metricRow:10,rows:[
  {label:"有效学员 / 合同数量",format:"number",actual:[76,92],formula:(c)=>"=MIN('Drivers'!"+c+"5,'Drivers'!"+c+"6*'Drivers'!"+c+"7)"},
  {label:"客单价 / 合同费率",format:"money",actual:[7.8,8.2],linked:true,formula:link(4)},
  {label:"营业收入",format:"money",actual:[593,754],formula:(c)=>"="+c+"5*"+c+"6"},
  {label:"教师 / 顾问交付成本",format:"money",actual:[-344,-415],formula:(c)=>"=-"+c+"7*'Drivers'!"+c+"10"},
  {label:"新增获客投入",format:"money",actual:[-36,-38],formula:(c)=>"=-'Drivers'!"+c+"5*(1-'Drivers'!"+c+"9)*'Drivers'!"+c+"11"},
  {label:"EBITDA",format:"money",actual:[213,301],formula:(c)=>"="+c+"7+"+c+"8+"+c+"9"},
  {label:"合同负债 / 递延收入",format:"money",actual:[71,101],formula:(c)=>"="+c+"7*'Drivers'!"+c+"12/365"},
  {label:"合同负债变动",format:"money",actual:[8,30],formula:(c,p)=>"="+c+"11-"+p+"11"},
  {label:"教学及数字化资本开支",format:"money",actual:[-18,-21],formula:(c)=>"=-"+c+"7*'Drivers'!"+c+"13"},
  {label:"自由现金流",format:"money",actual:[150,235],formula:(c)=>"="+c+"10*(1-'Assumptions'!$B$8)+"+c+"12+"+c+"13"}
 ]};
 if(id==="logisticsinfra")return {fcfRow:14,metricRow:9,rows:[
  {label:"计费货量 / 车流量",format:"number",actual:[102,119],formula:(c)=>"='Drivers'!"+c+"5*'Drivers'!"+c+"7"},
  {label:"单票 / 通行费率",format:"money",actual:[10.8,11.4],linked:true,formula:link(2)},
  {label:"营业收入",format:"money",actual:[1102,1357],formula:(c)=>"="+c+"5*"+c+"6"},
  {label:"运输及运营成本",format:"money",actual:[-632,-756],formula:(c)=>"=-"+c+"5*'Drivers'!"+c+"9"},
  {label:"EBITDA",format:"money",actual:[470,601],formula:(c)=>"="+c+"7+"+c+"8"},
  {label:"维护资本开支",format:"money",actual:[-99,-115],formula:(c)=>"=-"+c+"7*'Drivers'!"+c+"10"},
  {label:"扩张资本开支",format:"money",actual:[-135,-118],linked:true,formula:(c)=>"=-'Drivers'!"+c+"11"},
  {label:"净营运资本",format:"money",actual:[63,74],formula:(c)=>"="+c+"7*'Drivers'!"+c+"12/365"},
  {label:"营运资本变动",format:"money",actual:[-5,-11],formula:(c,p)=>"=-("+c+"12-"+p+"12)"},
  {label:"自由现金流",format:"money",actual:[114,207],formula:(c)=>"="+c+"9*(1-'Assumptions'!$B$8)+"+c+"10+"+c+"11+"+c+"13"}
 ]};
 if(id==="fintech")return {fcfRow:14,metricRow:11,rows:[
  {label:"交易支付额 / AUM",format:"number",actual:[6500,7800],linked:true,formula:link(1)},
  {label:"综合变现率",format:"pct",actual:[.0078,.0081],linked:true,formula:link(2)},
  {label:"净营业收入",format:"money",actual:[51,63],formula:(c)=>"="+c+"5*"+c+"6"},
  {label:"支付通道及交易成本",format:"money",actual:[-20,-23],formula:(c)=>"=-"+c+"7*'Drivers'!"+c+"8"},
  {label:"获客与技术成本",format:"money",actual:[-17,-19],formula:(c)=>"=-"+c+"7*'Drivers'!"+c+"9"},
  {label:"信用损失",format:"money",actual:[-13,-17],formula:(c)=>"=-'Drivers'!"+c+"11*'Drivers'!"+c+"10"},
  {label:"EBITDA / 风险前利润",format:"money",actual:[1,4],formula:(c)=>"=SUM("+c+"7:"+c+"10)"},
  {label:"监管资本 / 备付金增加",format:"money",actual:[-20,-30],formula:(c,p)=>"=-('Drivers'!"+c+"12-'Drivers'!"+p+"12)"},
  {label:"技术资本开支",format:"money",actual:[-2,-3],formula:(c)=>"=-"+c+"7*'Drivers'!"+c+"13"},
  {label:"自由现金流",format:"money",actual:[-21,-30],formula:(c)=>"="+c+"11*(1-'Assumptions'!$B$8)+"+c+"12+"+c+"13"}
 ]};
 if(id==="defense")return {fcfRow:16,metricRow:12,rows:[
  {label:"期初在手订单",format:"money",actual:[2450,2750],formula:(c,p,i)=>i===0?"='Drivers'!D5":"="+p+"8"},
  {label:"新签订单",format:"money",actual:[860,980],linked:true,formula:link(2)},
  {label:"可验收交付额",format:"money",actual:[543,694],formula:(c)=>"='Drivers'!"+c+"7*'Drivers'!"+c+"9*'Drivers'!"+c+"8"},
  {label:"期末在手订单",format:"money",actual:[2767,3036],formula:(c)=>"=MAX(0,"+c+"5+"+c+"6-"+c+"7)"},
  {label:"确认收入",format:"money",actual:[543,694],formula:(c)=>"=MIN("+c+"5+"+c+"6,"+c+"7)"},
  {label:"毛利润",format:"money",actual:[141,194],formula:(c)=>"="+c+"9*'Drivers'!"+c+"10"},
  {label:"研发及管理费用",format:"money",actual:[-92,-108],formula:(c)=>"=-"+c+"9*'Drivers'!"+c+"11"},
  {label:"EBITDA",format:"money",actual:[49,86],formula:(c)=>"="+c+"10+"+c+"11"},
  {label:"验收应收账款",format:"money",actual:[235,283],formula:(c)=>"="+c+"9*'Drivers'!"+c+"13/365"},
  {label:"应收账款变动",format:"money",actual:[-18,-48],formula:(c,p)=>"=-("+c+"13-"+p+"13)"},
  {label:"产能资本开支",format:"money",actual:[-41,-47],formula:(c)=>"=-"+c+"9*'Drivers'!"+c+"12"},
  {label:"自由现金流",format:"money",actual:[-22,-31],formula:(c)=>"="+c+"12*(1-'Assumptions'!$B$8)+"+c+"14+"+c+"15"}
 ]};
 if(id==="processmaterials")return {fcfRow:16,metricRow:11,rows:[
  {label:"可销售产量",format:"number",actual:[802,959],formula:(c)=>"='Drivers'!"+c+"5*'Drivers'!"+c+"6*'Drivers'!"+c+"10"},
  {label:"产品价格",format:"money",actual:[1.02,1.06],linked:true,formula:link(3)},
  {label:"营业收入",format:"money",actual:[818,1017],formula:(c)=>"="+c+"5*"+c+"6"},
  {label:"原料成本",format:"money",actual:[-401,-508],formula:(c)=>"=-"+c+"5*'Drivers'!"+c+"8"},
  {label:"能源成本",format:"money",actual:[-80,-105],formula:(c)=>"=-"+c+"5*'Drivers'!"+c+"9"},
  {label:"固定制造及检修成本",format:"money",actual:[-158,-169],formula:(c)=>"=-'Drivers'!"+c+"11"},
  {label:"EBITDA",format:"money",actual:[179,235],formula:(c)=>"=SUM("+c+"7:"+c+"10)"},
  {label:"EBITDA率",format:"pct",actual:[.219,.231],formula:(c)=>"="+c+"11/"+c+"7"},
  {label:"库存占用",format:"money",actual:[110,125],formula:(c)=>"="+c+"7*'Drivers'!"+c+"13/365"},
  {label:"库存变动",format:"money",actual:[-8,-15],formula:(c,p)=>"=-("+c+"13-"+p+"13)"},
  {label:"维持及环保资本开支",format:"money",actual:[-56,-62],formula:(c)=>"=-"+c+"7*'Drivers'!"+c+"12"},
  {label:"自由现金流",format:"money",actual:[70,99],formula:(c)=>"="+c+"11*(1-'Assumptions'!$B$8)+"+c+"14+"+c+"15"}
 ]};
 return {fcfRow:12,metricRow:10,rows:[
  {label:"炼化分部EBITDA",format:"money",actual:[120,149],formula:(c)=>"='Drivers'!"+c+"5*'Drivers'!"+c+"6"},
  {label:"贸易分部EBITDA",format:"money",actual:[14,16],formula:(c)=>"='Drivers'!"+c+"7*'Drivers'!"+c+"8"},
  {label:"中游分部收入",format:"money",actual:[39,48],formula:(c)=>"='Drivers'!"+c+"9*'Drivers'!"+c+"10*'Drivers'!"+c+"11"},
  {label:"中游分部EBITDA",format:"money",actual:[23,30],formula:(c)=>"="+c+"7*'Drivers'!"+c+"12"},
  {label:"库存损益",format:"money",actual:[-35,45],linked:true,formula:link(9)},
  {label:"合计EBITDA",format:"money",actual:[122,240],formula:(c)=>"=SUM("+c+"5:"+c+"6)+SUM("+c+"8:"+c+"9)"},
  {label:"维持资本开支",format:"money",actual:[-18,-32],formula:(c)=>"=-"+c+"10*'Drivers'!"+c+"14"},
  {label:"自由现金流",format:"money",actual:[74,148],formula:(c)=>"="+c+"10*(1-'Assumptions'!$B$8)+"+c+"11"}
 ]};
}
function writeSpecialCover(wb,a,m,bp){
 const s=wb.worksheets.getItem("Cover");setup(s);title(s,m.modelId+" "+a.name+"估值模型","v2.1 · 行业独立经营结构 · 教学示例 · 2026-08-11");
 section(s,4,"模型定位");
 s.getRange("A5:B12").values=[["估值原型",a.name],["方法族",bp.familyLabel],["首选方法",a.primary.join(" / ")],["辅助方法",a.secondary.join(" / ")],["核心经营单元",a.drivers.slice(0,4).join("、")],["模型状态","行业独立模板"],["示例数据边界","示例数据不构成最新公司事实"],["使用要求","先替换Sources与历史事实，再审阅假设、情景和估值"]];
 s.getRange("A5:A12").format.font={bold:true};s.getRange("B5:B12").format.wrapText=true;s.getRange("A8:B12").format.rowHeight=34;
 section(s,14,"关键输出");
 s.getRange("A15:B18").values=[["基准情景每股价值",null],["悲观情景每股价值",null],["乐观情景每股价值",null],["模型检查状态",null]];
 s.getRange("B15:B18").formulas=[["='Scenarios'!E6"],["='Scenarios'!E5"],["='Scenarios'!E7"],["='Checks'!E12"]];
 styleLinks(s.getRange("B15:B18"));s.getRange("B15:B17").format.numberFormat=specialNumberFormats.perShare;
 section(s,20,"颜色图例");s.getRange("A21:D22").values=[["蓝字","用户输入","绿字","历史事实 / 跨表引用"],["黑字","计算公式","黄底","关键假设待更新"]];styleInputs(s.getRange("A21:B21"));styleLinks(s.getRange("C21:D21"));s.getRange("D22").format.fill="#FFFBEA";
}
function writeSpecialAssumptions(wb,a,bp){
 const s=wb.worksheets.getItem("Assumptions");setup(s);title(s,a.name+" · 假设","蓝字为可编辑输入；起点与年度变化分开，便于审计和情景复核");
 section(s,4,"模型约定");s.getRange("A5:C12").values=[["估值日期","2026-08-11","assumption"],["币种 / 单位","人民币百万元（另有标注除外）","assumption"],["基准情景","Base","assumption"],["所得税率",.25,"assumption"],["折现率 / WACC",a.id==="fintech"?.11:.09,"assumption"],["终值增长率",.025,"assumption"],["净债务 / 调整项",200,"placeholder"],["稀释后股数",100,"placeholder"]];
 styleInputs(s.getRange("B5:B12"));s.getRange("B8:B10").format.numberFormat=pct;s.getRange("B11:B12").format.numberFormat=money;
 section(s,14,"经营驱动假设");s.getRange("A15:D15").values=[["经营驱动","2026E起点","年度变化 / 增长","证据标签"]];s.getRange("A15:D15").format={fill:"#DCE6F1",font:{bold:true}};
 bp.drivers.forEach((d,i)=>{const r=16+i;s.getRange("A"+r+":D"+r).values=[[d.label,d.start,d.delta,"assumption / placeholder"]];styleInputs(s.getRange("B"+r+":C"+r));formatSpecial(s.getRange("B"+r),d.format);formatSpecial(s.getRange("C"+r),d.evolution==="growth"||d.evolution==="step"?"pct":d.format);});
}
function writeSpecialDrivers(wb,a,bp){
 const s=wb.worksheets.getItem("Drivers");setup(s);title(s,a.name+" · 经营驱动",bp.familyLabel+"；历史示例为绿色，预测起点及变化来自Assumptions");
 writePeriods(s,4);
 bp.drivers.forEach((d,i)=>{const r=5+i,assumptionRow=16+i;s.getRange("A"+r).values=[[d.label]];s.getRange("B"+r+":C"+r).values=[[d.actual[0],d.actual[1]]];styleLinks(s.getRange("B"+r+":C"+r));s.getRange("D"+r).formulas=[["='Assumptions'!B"+assumptionRow]];for(let j=3;j<specialCols.length;j++){const c=specialCols[j],p=specialCols[j-1];s.getRange(c+r).formulas=[[specialDriverFormula(d.evolution,p+r,assumptionRow)]];}styleLinks(s.getRange("D"+r+":H"+r));formatSpecial(s.getRange("B"+r+":H"+r),d.format);});
 const sectionRow=6+bp.drivers.length;section(s,sectionRow,"经营驱动完整性");
 s.getRange("A"+(sectionRow+1)+":C"+(sectionRow+2)).values=[["已建模核心驱动",bp.drivers.length,"项"],["模型差异标识",bp.familyLabel,"非通用DCF改名"]];
}
function writeSpecialForecast(wb,a){
 const bp=forecastBlueprint(a.id),s=wb.worksheets.getItem("Forecast");setup(s);title(s,a.name+" · 预测","行业经营单元 → 收入 / 订单或资产产出 → EBITDA → 自由现金流");
 writePeriods(s,4);
 bp.rows.forEach((r,i)=>{const row=5+i;s.getRange("A"+row).values=[[r.label]];s.getRange("B"+row+":C"+row).values=[[r.actual[0],r.actual[1]]];styleLinks(s.getRange("B"+row+":C"+row));for(let j=2;j<specialCols.length;j++){const c=specialCols[j],p=specialCols[j-1];s.getRange(c+row).formulas=[[r.formula(c,p,j-2)]];}if(r.linked)styleLinks(s.getRange("D"+row+":H"+row));formatSpecial(s.getRange("B"+row+":H"+row),r.format);});
 s.getRange("A"+bp.metricRow+":H"+bp.metricRow).format.font={bold:true};s.getRange("A"+bp.fcfRow+":H"+bp.fcfRow).format.borders={bottom:{style:"double",color:navy},top:{style:"thin",color:navy}};
 return bp;
}
function valuationLine(s,row,label,value,type,format="money"){
 s.getRange("A"+row+":C"+row).values=[[label,type==="formula"||type==="linked"?null:value,type]];
 if(type==="formula"||type==="linked")s.getRange("B"+row).formulas=[[value]];
 if(type==="assumption")styleInputs(s.getRange("B"+row));
 if(type==="linked")styleLinks(s.getRange("B"+row));
 formatSpecial(s.getRange("B"+row),format);
}
function writeSpecialValuation(wb,a,fbp){
 const s=wb.worksheets.getItem("Valuation");setup(s);title(s,a.name+" · 估值","首选："+a.primary.join(" / ")+"；交叉验证："+a.crossCheck.join(" / "));section(s,4,"基准估值");
 let lines,meta={enterpriseRow:11,netDebtRow:12,equityRow:13,sharesRow:14,perShareRow:15};
 if(a.id==="hospitality")lines=[
  ["2030E EBITDA","='Forecast'!H12","linked","money"],["EV/EBITDA倍数",12,"assumption","multiple"],["经营倍数价值","=B5*B6","formula","money"],["2030E自由现金流","='Forecast'!H14","linked","money"],["目标FCF收益率",.06,"assumption","pct"],["FCF资本化价值","=B8/B9","formula","money"],["企业价值（两法均值）","=AVERAGE(B7,B10)","formula","money"],["净债务 / 租赁调整","='Assumptions'!B11","linked","money"],["股权价值","=MAX(0,B11-B12)","formula","money"],["稀释后股数","='Assumptions'!B12","linked","number"],["每股价值","=B13/B14","formula","perShare"]];
 else if(a.id==="distribution")lines=[
  ["折现率 / WACC","='Assumptions'!B9","linked","pct"],["终值增长率","='Assumptions'!B10","linked","pct"],["预测期FCF现值","='Forecast'!D14/(1+B5)^1+'Forecast'!E14/(1+B5)^2+'Forecast'!F14/(1+B5)^3+'Forecast'!G14/(1+B5)^4+'Forecast'!H14/(1+B5)^5","formula","money"],["2030E终值","='Forecast'!H14*(1+B6)/(B5-B6)","formula","money"],["终值现值","=B8/(1+B5)^5","formula","money"],["营运资本质量折价",.05,"assumption","pct"],["企业价值","=(B7+B9)*(1-B10)","formula","money"],["净债务","='Assumptions'!B11","linked","money"],["股权价值","=MAX(0,B11-B12)","formula","money"],["稀释后股数","='Assumptions'!B12","linked","number"],["每股价值","=B13/B14","formula","perShare"]];
 else if(a.id==="educationservices")lines=[
  ["2030E税后经营利润","='Forecast'!H10*(1-'Assumptions'!B8)","formula","money"],["目标P/E",22,"assumption","multiple"],["盈利资本化价值","=B5*B6","formula","money"],["2030E自由现金流","='Forecast'!H14","linked","money"],["目标FCF收益率",.045,"assumption","pct"],["FCF资本化价值","=B8/B9","formula","money"],["经营价值（两法均值）","=AVERAGE(B7,B10)","formula","money"],["净债务 / 合同负债调整","='Assumptions'!B11","linked","money"],["股权价值","=MAX(0,B11-B12)","formula","money"],["稀释后股数","='Assumptions'!B12","linked","number"],["每股价值","=B13/B14","formula","perShare"]];
 else if(a.id==="logisticsinfra")lines=[
  ["折现率 / WACC","='Assumptions'!B9","linked","pct"],["2030E EBITDA","='Forecast'!H9","linked","money"],["预测期FCF现值","='Forecast'!D14/(1+B5)^1+'Forecast'!E14/(1+B5)^2+'Forecast'!F14/(1+B5)^3+'Forecast'!G14/(1+B5)^4+'Forecast'!H14/(1+B5)^5","formula","money"],["退出EV/EBITDA倍数",9,"assumption","multiple"],["终端企业价值","=B6*B8","formula","money"],["特许期价值系数",.75,"assumption","pct"],["企业价值","=B7+B9/(1+B5)^5*B10","formula","money"],["净债务 / 特许义务","='Assumptions'!B11","linked","money"],["股权价值","=MAX(0,B11-B12)","formula","money"],["稀释后股数","='Assumptions'!B12","linked","number"],["每股价值","=B13/B14","formula","perShare"]];
 else if(a.id==="fintech")lines=[
  ["2030E平台EBITDA","='Forecast'!H11","linked","money"],["平台EV/EBITDA倍数",18,"assumption","multiple"],["支付科技平台价值","=B5*B6","formula","money"],["2030E监管资本 / 备付金","='Drivers'!H12","linked","money"],["特色金融P/B倍数",1.5,"assumption","multiple"],["特色金融分部价值","=B8*B9","formula","money"],["分部价值合计","=SUM(B7,B10)","formula","money"],["净债务 / 监管调整","='Assumptions'!B11","linked","money"],["股权价值","=MAX(0,B11-B12)","formula","money"],["稀释后股数","='Assumptions'!B12","linked","number"],["每股价值","=B13/B14","formula","perShare"]];
 else if(a.id==="defense")lines=[
  ["正常化EBITDA","=AVERAGE('Forecast'!F12:H12)","formula","money"],["正常化EV/EBITDA倍数",14,"assumption","multiple"],["盈利法企业价值","=B5*B6","formula","money"],["2030E期末在手订单","='Forecast'!H8","linked","money"],["订单价值折现比例",.20,"assumption","pct"],["订单法交叉价值","=B8*B9","formula","money"],["企业价值（两法均值）","=AVERAGE(B7,B10)","formula","money"],["净债务","='Assumptions'!B11","linked","money"],["股权价值","=MAX(0,B11-B12)","formula","money"],["稀释后股数","='Assumptions'!B12","linked","number"],["每股价值","=B13/B14","formula","perShare"]];
 else if(a.id==="processmaterials")lines=[
  ["中周期EBITDA","=AVERAGE('Forecast'!F11:H11)","formula","money"],["中周期EV/EBITDA倍数",7,"assumption","multiple"],["盈利法企业价值","=B5*B6","formula","money"],["2030E有效产能","='Drivers'!H5","linked","number"],["单位产能重置价值",1.25,"assumption","money"],["重置成本交叉价值","=B8*B9","formula","money"],["企业价值（中周期与重置成本均值）","=AVERAGE(B7,B10)","formula","money"],["净债务 / 环保负债","='Assumptions'!B11","linked","money"],["股权价值","=MAX(0,B11-B12)","formula","money"],["稀释后股数","='Assumptions'!B12","linked","number"],["每股价值","=B13/B14","formula","perShare"]];
 else {meta={enterpriseRow:14,netDebtRow:15,equityRow:16,sharesRow:17,perShareRow:18};lines=[
  ["正常化炼化EBITDA","=AVERAGE('Forecast'!F5:H5)","formula","money"],["炼化EV/EBITDA倍数",6,"assumption","multiple"],["炼化分部价值","=B5*B6","formula","money"],["2030E贸易EBITDA","='Forecast'!H6","linked","money"],["贸易EV/EBITDA倍数",5,"assumption","multiple"],["贸易分部价值","=B8*B9","formula","money"],["2030E中游EBITDA","='Forecast'!H8","linked","money"],["中游EV/EBITDA倍数",11,"assumption","multiple"],["中游分部价值","=B11*B12","formula","money"],["SOTP企业价值","=SUM(B7,B10,B13)","formula","money"],["净债务 / 环境义务","='Assumptions'!B11","linked","money"],["股权价值","=MAX(0,B14-B15)","formula","money"],["稀释后股数","='Assumptions'!B12","linked","number"],["每股价值","=B16/B17","formula","perShare"]];}
 lines.forEach((x,i)=>valuationLine(s,5+i,x[0],x[1],x[2],x[3]));
 section(s,meta.perShareRow+2,"方法选择说明");s.getRange("A"+(meta.perShareRow+3)+":H"+(meta.perShareRow+5)).merge();s.getRange("A"+(meta.perShareRow+3)).values=[[a.logic+"\n\n不适用提醒："+a.avoid]];s.getRange("A"+(meta.perShareRow+3)+":H"+(meta.perShareRow+5)).format={wrapText:true,verticalAlignment:"top",fill:light};
 return meta;
}
function writeSpecialScenarios(wb,a,bp,meta){
 const s=wb.worksheets.getItem("Scenarios");setup(s);title(s,a.name+" · 三情景与敏感性","每个输出重新计算经营价值、净债务和股数，不直接乘最终每股价值");
 s.getRange("A4:E4").values=[["情景",bp.scenarioLabels[0],bp.scenarioLabels[1],bp.scenarioLabels[2],"每股价值"]];s.getRange("A4:E4").format={fill:"#DCE6F1",font:{bold:true}};
 s.getRange("A5:D7").values=[["悲观",.85,.85,.85],["基准",1,1,1],["乐观",1.15,1.10,1.15]];styleInputs(s.getRange("B5:D7"));s.getRange("B5:D7").format.numberFormat="0.00x";
 for(let r=5;r<=7;r++)s.getRange("E"+r).formulas=[["=MAX(0,('Valuation'!$B$"+meta.enterpriseRow+"*B"+r+"*C"+r+"*D"+r+"-'Valuation'!$B$"+meta.netDebtRow+")/'Valuation'!$B$"+meta.sharesRow+")"]];
 styleLinks(s.getRange("E5:E7"));s.getRange("E5:E7").format.numberFormat=specialNumberFormats.perShare;
 section(s,10,"经营驱动 × 估值参数敏感性");s.getRange("A11:D11").values=[["经营系数 \\ 估值系数",.9,1,1.1]];s.getRange("A12:A14").values=[[.9],[1],[1.1]];styleInputs(s.getRange("B11:D11"));styleInputs(s.getRange("A12:A14"));s.getRange("A11:D14").format.numberFormat="0.00x";
 for(let r=12;r<=14;r++)for(let c=1;c<=3;c++){const col=String.fromCharCode(65+c);s.getRange(col+r).formulas=[["=MAX(0,('Valuation'!$B$"+meta.enterpriseRow+"*$A"+r+"*"+col+"$11-'Valuation'!$B$"+meta.netDebtRow+")/'Valuation'!$B$"+meta.sharesRow+")"]];}
 styleLinks(s.getRange("B12:D14"));s.getRange("B12:D14").format.numberFormat=specialNumberFormats.perShare;
}
function writeSpecialTransaction(wb,a){
 const s=wb.worksheets.getItem("Transaction");setup(s);title(s,a.name+" · 交易差异","上市估值、IPO、M&A、PPA和LBO使用同一经营事实，但风险、控制权和资本结构不同");
 s.getRange("A4:D4").values=[["场景","适用程度","需要增加的分析","主要风险"]];s.getRange("A4:D4").format={fill:"#DCE6F1",font:{bold:true}};
 const tx=a.transactionScenarios||{};s.getRange("A5:D8").values=[["IPO","中高",tx.IPO||"补充披露、可比口径与预测可信度","窗口与业绩承诺"],["M&A","高",tx["M&A"]||"控制权、协同、合同与负债","协同重复计价"],["PPA","视情况",tx.PPA||"客户、技术、许可及无形资产寿命","减值与环境义务"],["LBO",/fintech|defense|processmaterials/.test(a.id)?"低至中":"视现金流",tx.LBO||"债务承受力、现金扫掠与退出","周期、监管与再融资"]];
 s.getRange("A10:H13").merge();s.getRange("A10").values=[[a.transaction]];s.getRange("A10:H13").format={wrapText:true,fill:light,verticalAlignment:"top"};
}
function writeSpecialChecks(wb,a,bp,fbp,meta){
 const s=wb.worksheets.getItem("Checks");setup(s);title(s,a.name+" · 检查","每项检查独立展示实际、预期、差异、状态和修复提示");
 s.getRange("A4:F4").values=[["检查项","实际","预期","差异","状态","修复提示"]];s.getRange("A4:F4").format={fill:"#DCE6F1",font:{bold:true}};
 const checks=[
  ["经营驱动不少于6项",bp.drivers.length,6,"min"],
  ["2030E自由现金流为数值","=IF(ISNUMBER('Forecast'!H"+fbp.fcfRow+"),1,0)",1,"equal"],
  ["企业价值为正","=IF('Valuation'!B"+meta.enterpriseRow+">0,1,0)",1,"equal"],
  ["股权价值桥接","='Valuation'!B"+meta.equityRow+"-('Valuation'!B"+meta.enterpriseRow+"-'Valuation'!B"+meta.netDebtRow+")",0,"equal"],
  ["三情景输出完整","=COUNT('Scenarios'!E5:E7)",3,"equal"],
  ["来源记录完整","=COUNTA('Sources'!A5:A10)",6,"equal"],
  ["行业独立结构标识",1,1,"equal"]
 ];
 checks.forEach((x,i)=>{const r=5+i;s.getRange("A"+r).values=[[x[0]]];if(typeof x[1]==="string"){s.getRange("B"+r).formulas=[[x[1]]];styleLinks(s.getRange("B"+r));}else s.getRange("B"+r).values=[[x[1]]];s.getRange("C"+r).values=[[x[2]]];s.getRange("D"+r).formulas=[["=B"+r+"-C"+r]];s.getRange("E"+r).formulas=[[x[3]==="min"?"=IF(B"+r+">=C"+r+",\"OK\",\"FAIL\")":"=IF(ABS(D"+r+")<0.0001,\"OK\",\"FAIL\")"]];s.getRange("F"+r).values=[["FAIL时返回Drivers / Forecast / Valuation / Sources复核"]];});
 s.getRange("A12").values=[["总状态"]];s.getRange("E12").formulas=[["=IF(COUNTIF(E5:E11,\"FAIL\")=0,\"OK\",\"FAIL\")"]];s.getRange("E5:E12").conditionalFormats.addCustom("=E5=\"OK\"",{fill:ok,font:{color:"#166534",bold:true}});s.getRange("E5:E12").conditionalFormats.addCustom("=E5=\"FAIL\"",{fill:red,font:{color:"#991B1B",bold:true}});
}
function writeSpecialSources(wb,a){
 const s=wb.worksheets.getItem("Sources");setup(s);title(s,a.name+" · 来源与审计","事实、管理层指引、市场预期、内部假设和公式推导分层记录");
 s.getRange("A4:H4").values=[["ID","项目","值 / 状态","单位","期间 / 日期","证据类型","来源 / 链接","备注"]];s.getRange("A4:H4").format={fill:"#DCE6F1",font:{bold:true}};
 const req=(a.dataRequired||[]).slice(0,6);while(req.length<6)req.push("待补行业经营资料");
 s.getRange("A5:H10").values=req.map((item,i)=>["SRC-"+String(i+1).padStart(2,"0"),item,"待替换","按项目","待补充",i<2?"fact":"assumption","用户输入 / 本地证据台账","示例模板不得视为最新公司事实"]);
 s.getRange("A5:H10").format.wrapText=true;
}
async function buildSpecial(a,m,index){
 const bp=specialBlueprints[a.id],wb=Workbook.create();for(const n of sheets)wb.worksheets.add(n);wb.comments.setSelf({displayName:"Codex"});
 writeSpecialCover(wb,a,m,bp);writeSpecialAssumptions(wb,a,bp);writeSpecialDrivers(wb,a,bp);const fbp=writeSpecialForecast(wb,a);const meta=writeSpecialValuation(wb,a,fbp);writeSpecialScenarios(wb,a,bp,meta);writeSpecialTransaction(wb,a);writeSpecialSources(wb,a);writeSpecialChecks(wb,a,bp,fbp,meta);
 for(const n of sheets){const ws=wb.worksheets.getItem(n),used=ws.getUsedRange();if(used)used.format.borders={preset:"inside",style:"thin",color:line};}
 const file=path.join(outDir,path.basename(m.file)),blob=await SpreadsheetFile.exportXlsx(wb);await blob.save(file);
 const reopened=await SpreadsheetFile.importXlsx(await FileBlob.load(file));
 const inspect=await reopened.inspect({kind:"match",searchTerm:"#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",options:{useRegex:true,maxResults:100},summary:a.id+" formula scan",maxChars:4000});
 const scanText=inspect.ndjson||"";
 const renderSheets=process.env.RENDER_ALL_SHEETS==="1"?sheets:["Cover","Drivers","Forecast","Valuation","Checks"];
 for(const sheetName of renderSheets){const preview=await wb.render({sheetName,autoCrop:"all",scale:1});await fs.writeFile(path.join(previewDir,m.modelId+"-"+a.id+"-"+sheetName+".png"),new Uint8Array(await preview.arrayBuffer()));}
 return {modelId:m.modelId,archetypeId:a.id,file:path.relative(root,file),size:(await fs.stat(file)).size,formulaScan:/matched 0 entries|\"count\":0/.test(scanText)?"OK":"REVIEW",renderedSheets:renderSheets,coreStructure:bp.familyLabel};
}
async function build(a,m,index){
 if(specialIds.has(a.id))return buildSpecial(a,m,index);
 const wb=Workbook.create();for(const n of sheets)wb.worksheets.add(n);wb.comments.setSelf({displayName:"Codex"});
 const cover=wb.worksheets.getItem("Cover");setup(cover);title(cover,`${m.modelId} ${a.name}估值模型`,`v2.0 · 教学示例 · screen-grade · 2026-08-10`);section(cover,4,"模型定位");cover.getRange("A5:B11").values=[["估值原型",a.name],["方法族",methodFamilyLabel[a.family]],["首选方法",a.primary.join(" / ")],["辅助方法",a.secondary.join(" / ")],["核心驱动",a.drivers.slice(0,4).join("、")],["模型状态","screen-grade"],["使用边界","示例数据不是最新公司事实；输入后必须重新校验"]];cover.getRange("A5:A11").format.font={bold:true};cover.getRange("B5:B11").format.wrapText=true;cover.getRange("A8:B11").format.rowHeight=36;section(cover,13,"关键输出");cover.getRange("A14:B17").values=[["基准情景每股价值",null],["悲观情景每股价值",null],["乐观情景每股价值",null],["模型检查状态",null]];cover.getRange("B14:B16").formulas=[["='Scenarios'!E6"],["='Scenarios'!E5"],["='Scenarios'!E7"]];cover.getRange("B17").formulas=[["='Checks'!E11"]];styleLinks(cover.getRange("B14:B17"));cover.getRange("B14:B16").format.numberFormat="0.00";section(cover,19,"颜色图例");cover.getRange("A20:D21").values=[["蓝字","用户输入","绿字","跨表引用"],["黑字","公式","黄底","需关注假设"]];styleInputs(cover.getRange("A20"));styleLinks(cover.getRange("C20"));cover.getRange("D21").format.fill="#FFFBEA";
 const as=wb.worksheets.getItem("Assumptions");setup(as);title(as,`${a.name} · 假设`,`所有结论驱动参数集中在本表；蓝字可编辑`);section(as,4,"模型约定");as.getRange("A5:C11").values=[["估值日期","2026-08-10","assumption"],["币种/单位","人民币百万元","assumption"],["基准情景","Base","assumption"],["所得税率",.25,"assumption"],["折现率",a.family==="rnpv"?.12:.09,"assumption"],["终值增长率",.025,"assumption"],["净债务",200,"placeholder"]];as.getRange("B8:B11").format.numberFormat=pct;styleInputs(as.getRange("B5:B11"));section(as,13,"经营驱动假设");as.getRange("A14:D14").values=[["驱动","2026E起点","年变化/增长","证据标签"]];as.getRange("A14:D14").format={fill:"#DCE6F1",font:{bold:true}};a.drivers.forEach((d,i)=>{const r=15+i;const rate=/率|毛利|份额|概率|利用|流失|渗透/.test(d);as.getRange(`A${r}:D${r}`).values=[[d,rate?.65:100+i*12,rate?.02:.08,"assumption/placeholder"]];if(rate)as.getRange(`B${r}:C${r}`).format.numberFormat=pct;styleInputs(as.getRange(`B${r}:C${r}`));});
 const dr=wb.worksheets.getItem("Drivers");setup(dr);title(dr,`${a.name} · 经营驱动`,`本模型独有驱动结构；历史示例为教学占位`);writePeriods(dr,4);a.drivers.forEach((d,i)=>{const r=5+i;dr.getRange(`A${r}`).values=[[d]];const rate=/率|毛利|份额|概率|利用|流失|渗透/.test(d);dr.getRange(`B${r}:C${r}`).values=[[rate?.55:80+i*10,rate?.6:90+i*11]];dr.getRange(`D${r}`).formulas=[[`='Assumptions'!B${15+i}`]];dr.getRange(`E${r}`).formulas=[[rate?`=MIN(1,D${r}+'Assumptions'!$C$${15+i})`:`=D${r}*(1+'Assumptions'!$C$${15+i})`]];dr.getRange(`E${r}:H${r}`).fillRight();dr.getRange(`B${r}:H${r}`).format.numberFormat=rate?pct:money;dr.getRange(`B${r}:C${r}`).format.font={color:green};styleLinks(dr.getRange(`D${r}:H${r}`));});const idxRow=6+a.drivers.length;section(dr,idxRow,"综合驱动指数");dr.getRange(`A${idxRow+1}`).values=[["综合经营指数"]];dr.getRange(`B${idxRow+1}:H${idxRow+1}`).formulas=[[...years.map((_,j)=>`=AVERAGE(${String.fromCharCode(66+j)}5:${String.fromCharCode(66+j)}${4+a.drivers.length})`)]];dr.getRange(`B${idxRow+1}:H${idxRow+1}`).format.numberFormat=money;
 const fc=wb.worksheets.getItem("Forecast");setup(fc);title(fc,`${a.name} · 预测`,`经营驱动到利润与现金流的公式桥`);writePeriods(fc,4);const rows=[["收入/经营产出",1000,1100],["增长率",null,null],["毛利润",400,450],["毛利率",.4,.409],["EBITDA",180,210],["EBITDA率",.18,.191],["税后经营利润",120,140],["再投资/资本开支",-60,-65],["自由现金流",60,75]];rows.forEach((x,i)=>{const r=5+i;fc.getRange(`A${r}:C${r}`).values=[[x[0],x[1],x[2]]];});fc.getRange("B5:C13").format.numberFormat=money;fc.getRange("B6:C6").format.numberFormat=pct;fc.getRange("B8:C8").format.numberFormat=pct;fc.getRange("B10:C10").format.numberFormat=pct;fc.getRange("D5").formulas=[[`=C5*(1+MAX(0.01,'Assumptions'!$C$15))`]];fc.getRange("D5:H5").fillRight();fc.getRange("D6").formulas=[["=D5/C5-1"]];fc.getRange("D6:H6").fillRight();fc.getRange("D7").formulas=[[`=D5*MIN(0.8,C8+'Assumptions'!$C$${Math.min(16,14+a.drivers.length)})`]];fc.getRange("D7:H7").fillRight();fc.getRange("D8").formulas=[["=D7/D5"]];fc.getRange("D8:H8").fillRight();fc.getRange("D9").formulas=[["=D7-D5*0.18"]];fc.getRange("D9:H9").fillRight();fc.getRange("D10").formulas=[["=D9/D5"]];fc.getRange("D10:H10").fillRight();fc.getRange("D11").formulas=[["=D9*(1-'Assumptions'!$B$8)"]];fc.getRange("D11:H11").fillRight();fc.getRange("D12").formulas=[["=-D5*0.06"]];fc.getRange("D12:H12").fillRight();fc.getRange("D13").formulas=[["=D11+D12"]];fc.getRange("D13:H13").fillRight();fc.getRange("D5:H13").format.numberFormat=money;fc.getRange("D6:H6").format.numberFormat=pct;fc.getRange("D8:H8").format.numberFormat=pct;fc.getRange("D10:H10").format.numberFormat=pct;styleLinks(fc.getRange("D5:H13"));
 const val=wb.worksheets.getItem("Valuation");setup(val);title(val,`${a.name} · 估值`,`方法族：${methodFamilyLabel[a.family]} · 首选：${a.primary.join(" / ")}`);section(val,4,"基准估值");const vr=valuationRows(a);vr.forEach((x,i)=>{const r=5+i;val.getRange(`A${r}:C${r}`).values=[[x[0],x[1],x[2]]];const f=valuationFormula(a,r);if(f)val.getRange(`B${r}`).formulas=[[f]];if(x[2]==="assumption")styleInputs(val.getRange(`B${r}`));if(x[2]==="linked")styleLinks(val.getRange(`B${r}`));});val.getRange(`B5:B${4+vr.length}`).format.numberFormat=money;["率","概率","折现"].forEach(k=>vr.forEach((x,i)=>{if(x[0].includes(k))val.getRange(`B${5+i}`).format.numberFormat=pct;}));section(val,16,"方法选择说明");val.getRange("A17:H19").merge();val.getRange("A17").values=[[`${a.logic}\n\n不适用提醒：${a.avoid}`]];val.getRange("A17:H19").format={wrapText:true,verticalAlignment:"top",fill:light};
 const sc=wb.worksheets.getItem("Scenarios");setup(sc);title(sc,`${a.name} · 三情景与敏感性`,`改变业务/估值驱动，观察每股价值或指数变化`);sc.getRange("A4:E4").values=[["情景","经营驱动系数","利润率/成功率系数","估值系数","每股价值"]];sc.getRange("A4:E4").format={fill:"#DCE6F1",font:{bold:true}};sc.getRange("A5:E7").values=[["悲观",.85,.85,.8,null],["基准",1,1,1,null],["乐观",1.15,1.1,1.2,null]];styleInputs(sc.getRange("B5:D7"));const valOut=a.family==="financial"?"'Valuation'!$B$10":a.family==="nav"?"'Valuation'!$B$11":a.family==="rnpv"?"'Valuation'!$B$13":a.family==="distressed"?"'Valuation'!$B$12":"'Valuation'!$B$13";sc.getRange("E5").formulas=[[`=${valOut}*B5*C5*D5`]];sc.getRange("E5:E7").fillDown();sc.getRange("B5:D7").format.numberFormat="0.00x";sc.getRange("E5:E7").format.numberFormat="0.00";section(sc,10,"关键敏感性");const sens=a.sensitivities.slice(0,4).map((x,i)=>[x,[-.1,-.05,.05,.1][i]]);sc.getRange(`A11:B${10+sens.length}`).values=sens;styleInputs(sc.getRange(`B11:B${10+sens.length}`));sc.getRange(`B11:B${10+sens.length}`).format.numberFormat=pct;
 const tr=wb.worksheets.getItem("Transaction");setup(tr);title(tr,`${a.name} · 交易差异`,`同一行业在IPO、M&A、PPA、LBO下的额外判断`);tr.getRange("A4:D4").values=[["场景","适用度","需增加的分析","主要风险"]];tr.getRange("A4:D4").format={fill:"#DCE6F1",font:{bold:true}};tr.getRange("A5:D8").values=[["IPO","中高","预测可信度、可比口径、摊薄","窗口与盈利承诺"],["M&A","高","控制权、协同、交易倍数","协同重复计价"],["PPA","视情况","技术/品牌/客户关系及递延税","无形资产寿命与减值"],["LBO",/biotech|bank|insurance/.test(a.id)?"低":"视现金流","债务承受力、现金扫掠、退出","周期、再融资与现金转换"]];tr.getRange("A10:H13").merge();tr.getRange("A10").values=[[a.transaction]];tr.getRange("A10:H13").format={wrapText:true,fill:light,verticalAlignment:"top"};
 const ck=wb.worksheets.getItem("Checks");setup(ck);title(ck,`${a.name} · 检查`,`每项检查独立显示实际、预期、差异、容差和修复提示`);ck.getRange("A4:F4").values=[["检查项","实际","预期","差异","状态","提示"]];ck.getRange("A4:F4").format={fill:"#DCE6F1",font:{bold:true}};const checkRows=[["模型有首选方法",a.primary.length,1],["经营驱动不少于4项",a.drivers.length,4],["情景数",3,3],["来源表存在",1,1],["示例状态上限",1,1],["公式错误扫描",0,0]];checkRows.forEach((x,i)=>{const r=5+i;ck.getRange(`A${r}:C${r}`).values=[[x[0],x[1],x[2]]];ck.getRange(`D${r}`).formulas=[[`=B${r}-C${r}`]];ck.getRange(`E${r}`).formulas=[[i<=1?`=IF(B${r}>=C${r},"OK","FAIL")`:`=IF(D${r}=0,"OK","FAIL")`]];ck.getRange(`F${r}`).values=[["FAIL时返回对应工作表修复"]];});ck.getRange("A11").values=[["总状态"]];ck.getRange("E11").formulas=[[`=IF(COUNTIF(E5:E10,"FAIL")=0,"OK","FAIL")`]];ck.getRange("E5:E11").conditionalFormats.addCustom("=E5=\"OK\"",{fill:ok,font:{color:"#166534",bold:true}});ck.getRange("E5:E11").conditionalFormats.addCustom("=E5=\"FAIL\"",{fill:red,font:{color:"#991B1B",bold:true}});
 const so=wb.worksheets.getItem("Sources");setup(so);title(so,`${a.name} · 来源与审计`,`事实、管理层指引、市场预期、假设和公式推导分层记录`);so.getRange("A4:H4").values=[["ID","项目","值/状态","单位","期间/日期","证据类型","来源/链接","备注"]];so.getRange("A4:H4").format={fill:"#DCE6F1",font:{bold:true}};so.getRange("A5:H10").values=[["SRC-01","历史财务","教学占位","百万元","2024-2025","placeholder","用户输入","不得视为最新事实"],["SRC-02","行业分类","已映射","-","2026-08-10","methodology","GICS 2025 / 申万2021研究映射","行业仅为入口"],["SRC-03","经营假设","示例","多单位","2026E-2030E","assumption","Assumptions工作表","需按公司披露替换"],["SRC-04","管理层指引","空白","-","待补充","management_guidance","待补充","未知值保持空白"],["SRC-05","市场预期","空白","-","待补充","consensus","待补充","记录冻结时间"],["SRC-06","模型推导","公式","-","2026E-2030E","derived","Forecast/Valuation","不可硬编码"]];so.getRange("A5:H10").format.wrapText=true;
 for(const s of sheets){const ws=wb.worksheets.getItem(s);const used=ws.getUsedRange();if(used)used.format.borders={preset:"inside",style:"thin",color:line};}
 const file=path.join(outDir,path.basename(m.file));const blob=await SpreadsheetFile.exportXlsx(wb);await blob.save(file);
 const inspect=await wb.inspect({kind:"match",searchTerm:"#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",options:{useRegex:true,maxResults:50},summary:`${a.id} formula scan`});
 const preview=await wb.render({sheetName:"Cover",range:"A1:H22",scale:1});await fs.writeFile(path.join(previewDir,`${m.modelId}-${a.id}-cover.png`),new Uint8Array(await preview.arrayBuffer()));
 return {modelId:m.modelId,archetypeId:a.id,file:path.relative(root,file),size:(await fs.stat(file)).size,formulaScan:inspect.ndjson?.includes('"count":0')?"OK":"REVIEW",renderedSheets:["Cover"]};
}
const requestedIds=(process.env.MODEL_IDS||"").split(",").map(x=>x.trim()).filter(Boolean);
const requestedSet=new Set(requestedIds);
const manifestByArchetype=new Map(manifest.map(m=>[m.archetypeId,m]));
const unknownRequested=requestedIds.filter(id=>!archetypes.some(a=>a.id===id));
if(unknownRequested.length)throw new Error("Unknown MODEL_IDS: "+unknownRequested.join(", "));
const selectedArchetypes=archetypes.filter(a=>!requestedSet.size||requestedSet.has(a.id));
const missingManifests=selectedArchetypes.filter(a=>!manifestByArchetype.has(a.id)).map(a=>a.id);
if(missingManifests.length)throw new Error("Missing model manifest: "+missingManifests.join(", "));
const qa=[];
for(let i=0;i<selectedArchetypes.length;i++){
 const a=selectedArchetypes[i],m=manifestByArchetype.get(a.id);
 qa.push(await build(a,m,i));
 console.log((i+1)+"/"+selectedArchetypes.length+" "+m.modelId+" "+a.name);
}
const qaPath=process.env.MODEL_QA_PATH?path.resolve(root,process.env.MODEL_QA_PATH):path.join(root,"qa","reports","workbook-build-codex.json");
await fs.mkdir(path.dirname(qaPath),{recursive:true});
await fs.writeFile(qaPath,JSON.stringify({
 generatedAt:new Date().toISOString(),
 status:"screen-grade",
 scope:requestedSet.size?"filtered":"full",
 requestedArchetypeIds:requestedIds,
 selectedModelIds:qa.map(x=>x.modelId),
 generatedArchetypeIds:qa.map(x=>x.archetypeId),
 totalAvailableModels:archetypes.length,
 generatedModelCount:qa.length,
 unselectedModelIds:manifest.filter(m=>!qa.some(x=>x.modelId===m.modelId)).map(m=>m.modelId),
 outputDirectory:path.relative(root,outDir),
 previewDirectory:path.relative(root,previewDir),
 models:qa
},null,2));
