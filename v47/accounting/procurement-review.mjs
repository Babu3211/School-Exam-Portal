// Manual 2076 sections 8.1.1–3, 8.1.7–9: review drafts only.
import {excelWorkbook} from '../excel-workbook.mjs';
const fail=()=>{throw Error('माग, खरिद, दाखिला वा जिन्सी विवरण मिलेन।');};
const text=s=>typeof s==='string'&&s===s.trim()&&s.length>0&&s.length<=200&&!/[\u0000-\u001f]/.test(s);
const count=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>count(n)&&n>0;
const add=(a,b)=>{const v=a+b;if(!count(v))fail();return v;};
const exact=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===k;
const yearOK=y=>typeof y==='string'&&/^\d{4}\/\d{2}$/.test(y)&&Number(y.slice(5))===(Number(y.slice(0,4))+1)%100;
const date=(d,y)=>{if(typeof d!=='string'||!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(d))return false;const [a,m]=d.split('-').map(Number),b=Number(y.slice(0,4));return a===b&&m>=4||a===b+1&&m<=3;};
const scope=(s,y)=>{if(typeof s!=='string'||!/^\d{9}$/.test(s)||!yearOK(y))fail();};
const flags={previewOnly:true,officialReport:false,exactLayoutVerified:false,postingAuthorized:false};
export function procurementReview({schoolId,fiscalYear,requests,orders,receipts}){
 scope(schoolId,fiscalYear);
 if(![requests,orders,receipts].every(a=>Array.isArray(a)&&a.length<=200))fail();
 const req=new Map(),ord=new Map(),rec=new Map();
 let orderPaisa=0,receiptPaisa=0;
 for(const r of requests){
  if(!exact(r,'date,id,item,quantity,requester,unit,use')||!date(r.date,fiscalYear)||![r.id,r.item,r.requester,r.unit,r.use].every(text)||!positive(r.quantity)||req.has(r.id))fail();
  req.set(r.id,{...r,ordered:0,received:0});
 }
 for(const o of orders){
  if(!exact(o,'approvalReference,budgetReference,date,id,quantity,requestId,supplier,unitPricePaisa')||!date(o.date,fiscalYear)||![o.id,o.requestId,o.approvalReference,o.budgetReference,o.supplier].every(text)||!positive(o.quantity)||!positive(o.unitPricePaisa)||ord.has(o.id))fail();
  const r=req.get(o.requestId);if(!r||o.date<r.date||o.quantity>r.quantity-r.ordered)fail();
  const total=o.quantity*o.unitPricePaisa;if(!count(total))fail();orderPaisa=add(orderPaisa,total);r.ordered=add(r.ordered,o.quantity);
  ord.set(o.id,{...o,item:r.item,unit:r.unit,received:0,totalPaisa:total});
 }
 for(const d of receipts){
  if(!exact(d,'billReference,condition,date,id,orderId,quantity,receiver')||!date(d.date,fiscalYear)||![d.id,d.orderId,d.billReference,d.condition,d.receiver].every(text)||!positive(d.quantity)||rec.has(d.id))fail();
  const o=ord.get(d.orderId);if(!o||d.date<o.date||d.quantity>o.quantity-o.received)fail();
  const r=req.get(o.requestId),total=d.quantity*o.unitPricePaisa;if(!count(total))fail();receiptPaisa=add(receiptPaisa,total);o.received=add(o.received,d.quantity);r.received=add(r.received,d.quantity);
  rec.set(d.id,{...d,item:o.item,unit:o.unit,totalPaisa:total,unitPricePaisa:o.unitPricePaisa});
 }
 return {...flags,schoolId,fiscalYear,requests:[...req.values()],orders:[...ord.values()],receipts:[...rec.values()],orderPaisa,receiptPaisa,approvalVerified:false,budgetVerified:false,stockUpdated:false};
}
function output(title,schoolId,fiscalYear,headers,rows,name){
 const pad=r=>[...r,...Array(headers.length-r.length).fill('')];
 return {blob:excelWorkbook(pad([title+' — नमुना; आधिकारिक प्रमाणित होइन']),[pad(['विद्यालय / आ.व.',schoolId+' / '+fiscalYear]),headers,...rows],{sheetName:name}),filename:'preview-'+name+'.xlsx',...flags};
}
export function procurementWorkbook(input,form){
 const r=procurementReview(input);
 if(form===29)return output('फा. २९ माग फाराम',r.schoolId,r.fiscalYear,['माग नं.','मिति','सामान','एकाइ','माग परिमाण','आदेश परिमाण','दाखिला परिमाण','बाँकी माग','माग गर्ने','प्रयोजन'],r.requests.map(x=>[x.id,x.date,x.item,x.unit,x.quantity,x.ordered,x.received,x.quantity-x.ordered,x.requester,x.use]),'Form29');
 if(form===30)return output('फा. ३० खरिद आदेश',r.schoolId,r.fiscalYear,['आदेश नं.','मिति','माग नं.','आपूर्तिकर्ता','सामान','एकाइ','परिमाण','दर रु.','रकम रु.','दाखिला बाँकी','स्वीकृति प्रमाण','बजेट प्रमाण'],r.orders.map(x=>[x.id,x.date,x.requestId,x.supplier,x.item,x.unit,x.quantity,x.unitPricePaisa/100,x.totalPaisa/100,x.quantity-x.received,x.approvalReference,x.budgetReference]),'Form30');
 if(form===31)return output('फा. ३१ दाखिला प्रतिवेदन',r.schoolId,r.fiscalYear,['दाखिला नं.','मिति','आदेश नं.','सामान','एकाइ','परिमाण','दर रु.','रकम रु.','बिल प्रमाण','भौतिक अवस्था','बुझ्ने'],r.receipts.map(x=>[x.id,x.date,x.orderId,x.item,x.unit,x.quantity,x.unitPricePaisa/100,x.totalPaisa/100,x.billReference,x.condition,x.receiver]),'Form31');
 fail();
}
export function stockInspectionReview({schoolId,fiscalYear,projection,inspectionDate,inspector,assignmentReference,counts}){
 scope(schoolId,fiscalYear);if(!projection||projection.schoolId!==schoolId||projection.fiscalYear!==fiscalYear||projection.previewOnly!==true||projection.postingAuthorized!==false||!Array.isArray(projection.register)||projection.register.length>500||!date(inspectionDate,fiscalYear)||inspectionDate<projection.asOf||!text(inspector)||!text(assignmentReference)||!Array.isArray(counts))fail();
 const m=new Map();for(const c of counts){if(!exact(c,'condition,itemId,physicalQty,remarks')||!text(c.itemId)||!count(c.physicalQty)||!text(c.condition)||typeof c.remarks!=='string'||c.remarks.length>200||m.has(c.itemId))fail();m.set(c.itemId,c);}
 const ids=new Set(),rows=projection.register.map(r=>{
  if(!text(r.itemId)||!text(r.name)||!text(r.unit)||!count(r.totalOnHandQty)||ids.has(r.itemId)||!['durable','consumable'].includes(r.type))fail();ids.add(r.itemId);
  const c=m.get(r.itemId);if(c&&c.physicalQty!==r.totalOnHandQty&&!text(c.remarks))fail();
  return {itemId:r.itemId,name:r.name,type:r.type,unit:r.unit,bookQty:r.totalOnHandQty,physicalQty:c?.physicalQty??null,difference:c?c.physicalQty-r.totalOnHandQty:null,condition:c?.condition??'',remarks:c?.remarks??''};
 });
 if([...m.keys()].some(id=>!ids.has(id)))fail();
 return {...flags,schoolId,fiscalYear,inspectionDate,inspector,assignmentReference,rows,complete:rows.length>0&&rows.every(r=>r.physicalQty!==null),physicalVerified:false,stockUpdated:false};
}
export function stockInspectionWorkbook(input){
 const r=stockInspectionReview(input);if(!r.complete)fail();
 return output('फा. ३७ जिन्सी निरीक्षण रुजु',r.schoolId,r.fiscalYear,['निरीक्षण मिति','निरीक्षक','तोकिएको प्रमाण','सामान संकेत','नाम','एकाइ','खाता मौज्दात','भौतिक गन्ती','फरक','अवस्था','कैफियत'],r.rows.map(x=>[r.inspectionDate,r.inspector,r.assignmentReference,x.itemId,x.name,x.unit,x.bookQty,x.physicalQty,x.difference,x.condition,x.remarks]),'Form37');
}
