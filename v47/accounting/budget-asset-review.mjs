// Manual 2076 forms 34,35,38–40: text-grounded, synthetic review only.
// No official letters, actual approval, bank receipt, valuation or posting.
import {excelWorkbook} from '../excel-workbook.mjs';
const fail=()=>{throw Error('बजेट निकासा वा सम्पत्ति विवरण मिलेन।');};
const str=v=>typeof v==='string'&&v===v.trim()&&v.length>0&&v.length<=200&&!/[\u0000-\u001f]/.test(v);
const opt=v=>v===''||str(v);
const int=v=>Number.isSafeInteger(v)&&v>=0;
const pos=v=>int(v)&&v>0;
const add=(a,b)=>{const v=a+b;if(!int(v))fail();return v;};
const scopeOK=(schoolId,fiscalYear)=>typeof schoolId==='string'&&/^\d{9}$/.test(schoolId)&&typeof fiscalYear==='string'&&/^\d{4}\/\d{2}$/.test(fiscalYear)&&Number(fiscalYear.slice(5))===(Number(fiscalYear.slice(0,4))+1)%100;
const dateSyntax=v=>typeof v==='string'&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(v);
const inYear=(v,y)=>{if(!dateSyntax(v))return false;const [a,m]=v.split('-').map(Number),b=Number(y.slice(0,4));return a===b&&m>=4||a===b+1&&m<=3;};
const bounded=a=>Array.isArray(a)&&a.length<=200;
const fields=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys.split(',').sort().join(',');
const flags=Object.freeze({previewOnly:true,postingAuthorized:false,officialReport:false,exactLayoutVerified:false,approvalVerified:false});
const sources=['federal','province','local','other'];
const sourceNames={federal:'संघीय सरकार',province:'प्रदेश सरकार',local:'स्थानीय तह',other:'अन्य'};
export function budgetReleaseReview({schoolId,fiscalYear,authorities,requests,releases}){
 if(!scopeOK(schoolId,fiscalYear)||![authorities,requests,releases].every(bounded))fail();
 const aa=new Map(),rr=new Map(),dd=new Map(),codes=new Set(),bankRefs=new Set();
 let budgetPaisa=0,requestedPaisa=0,releasedPaisa=0;
 for(const a of authorities){
  if(!fields(a,'id,date,letterRef,issuer,subheading,code,title,annualPaisa,federal,province,local,other')||![a.id,a.letterRef,a.issuer,a.subheading,a.title].every(str)||typeof a.code!=='string'||!/^\d{5}$/.test(a.code)||!inYear(a.date,fiscalYear)||!pos(a.annualPaisa)||!sources.every(k=>int(a[k]))||aa.has(a.id))fail();
  const key=JSON.stringify([a.subheading,a.code]);if(codes.has(key)||sources.reduce((n,k)=>add(n,a[k]),0)!==a.annualPaisa)fail();codes.add(key);
  budgetPaisa=add(budgetPaisa,a.annualPaisa);
  aa.set(a.id,{...a,requested:Object.fromEntries(sources.map(k=>[k,0])),released:Object.fromEntries(sources.map(k=>[k,0]))});
 }
 for(const r of requests){
  if(!fields(r,'id,date,authorityId,source,period,letterRef,bankLabel,attachments,amountPaisa')||![r.id,r.authorityId,r.letterRef,r.bankLabel,r.attachments].every(str)||!sources.includes(r.source)||!inYear(r.date,fiscalYear)||!['01','02','03','04','05','06','07','08','09','10','11','12','Q1','Q2','Q3'].includes(r.period)||!pos(r.amountPaisa)||rr.has(r.id))fail();
  const a=aa.get(r.authorityId);if(!a||r.date<a.date||r.amountPaisa>a[r.source]-a.requested[r.source])fail();
  a.requested[r.source]=add(a.requested[r.source],r.amountPaisa);requestedPaisa=add(requestedPaisa,r.amountPaisa);
  rr.set(r.id,{...r,code:a.code,title:a.title,subheading:a.subheading,releasedPaisa:0});
 }
 for(const d of releases){
  if(!fields(d,'id,date,requestId,letterRef,bankReference,amountPaisa,remarks')||![d.id,d.requestId,d.letterRef,d.bankReference].every(str)||!opt(d.remarks)||!inYear(d.date,fiscalYear)||!pos(d.amountPaisa)||dd.has(d.id))fail();
  const r=rr.get(d.requestId);if(!r||d.date<r.date||d.amountPaisa>r.amountPaisa-r.releasedPaisa)fail();
  // One bank reference may cover distinct allocations, not repeat the same allocation/source.
  const key=JSON.stringify([r.authorityId,r.source,d.bankReference]);if(bankRefs.has(key))fail();bankRefs.add(key);
  const a=aa.get(r.authorityId);r.releasedPaisa=add(r.releasedPaisa,d.amountPaisa);a.released[r.source]=add(a.released[r.source],d.amountPaisa);releasedPaisa=add(releasedPaisa,d.amountPaisa);
  dd.set(d.id,{...d,code:r.code,title:r.title,subheading:r.subheading,source:r.source,period:r.period,requestLetter:r.letterRef});
 }
 return {...flags,schoolId,fiscalYear,authorities:[...aa.values()],requests:[...rr.values()],releases:[...dd.values()],budgetPaisa,requestedPaisa,releasedPaisa,unreleasedPaisa:requestedPaisa-releasedPaisa,bankVerified:false};
}
export function propertyReview({schoolId,fiscalYear,properties}){
 if(!scopeOK(schoolId,fiscalYear)||!bounded(properties))fail();
 const ids=new Set(),parcels=new Set();let totalPaisa=0;
 const rows=properties.map(p=>{
  if(!fields(p,'id,district,municipality,ward,mapSheet,parcel,landArea,landType,owner,certificate,acquiredDate,landPaisa,footprint,buildingArea,buildingType,constructionDate,buildingPaisa,revaluationDate,revaluationPaisa,remarks')||![p.id,p.district,p.municipality,p.ward,p.mapSheet,p.parcel,p.landArea,p.landType,p.owner,p.certificate].every(str)||!dateSyntax(p.acquiredDate)||p.acquiredDate>String(Number(fiscalYear.slice(0,4))+1)+'-03-32'||!int(p.landPaisa)||!int(p.buildingPaisa)||![p.footprint,p.buildingArea,p.buildingType,p.remarks].every(opt)||ids.has(p.id))fail();
  if(p.buildingType){if(!str(p.footprint)||!str(p.buildingArea)||!dateSyntax(p.constructionDate)||p.constructionDate<p.acquiredDate||p.constructionDate>String(Number(fiscalYear.slice(0,4))+1)+'-03-32')fail();}
  else if(p.footprint||p.buildingArea||p.constructionDate||p.buildingPaisa!==0)fail();
  if(p.revaluationDate){if(!dateSyntax(p.revaluationDate)||p.revaluationDate<(p.constructionDate||p.acquiredDate)||p.revaluationDate>String(Number(fiscalYear.slice(0,4))+1)+'-03-32'||!int(p.revaluationPaisa))fail();}
  else if(p.revaluationPaisa!==null)fail();
  const key=JSON.stringify([p.district,p.municipality,p.ward,p.mapSheet,p.parcel]);if(parcels.has(key))fail();parcels.add(key);ids.add(p.id);
  const costPaisa=add(p.landPaisa,p.buildingPaisa);totalPaisa=add(totalPaisa,costPaisa);
  return {...p,costPaisa};
 });
 return {...flags,schoolId,fiscalYear,rows,totalPaisa,valuationVerified:false,ownershipVerified:false};
}
export function transferReview({schoolId,fiscalYear,projection,transfers}){
 if(!scopeOK(schoolId,fiscalYear)||!bounded(transfers)||!projection||projection.schoolId!==schoolId||projection.fiscalYear!==fiscalYear||projection.previewOnly!==true||projection.postingAuthorized!==false||!inYear(projection.asOf,fiscalYear)||!Array.isArray(projection.register))fail();
 const stock=new Map(),ids=new Set(),refs=new Set();let totalPaisa=0;
 for(const row of projection.register){if(!str(row.itemId)||!str(row.name)||!str(row.unit)||!int(row.warehouseQty)||stock.has(row.itemId))fail();stock.set(row.itemId,{...row,available:row.warehouseQty});}
 const rows=transfers.map(t=>{
  if(!fields(t,'id,date,decisionRef,decisionDate,recipient,itemId,classification,ledgerPage,specification,identification,model,quantity,totalCostPaisa,receivedDate,condition,sender,receiver')||![t.id,t.decisionRef,t.recipient,t.itemId,t.classification,t.ledgerPage,t.specification,t.identification,t.condition,t.sender,t.receiver].every(str)||!opt(t.model)||!inYear(t.date,fiscalYear)||!inYear(t.decisionDate,fiscalYear)||t.date<t.decisionDate||t.date<projection.asOf||!dateSyntax(t.receivedDate)||t.receivedDate>t.date||!pos(t.quantity)||!int(t.totalCostPaisa)||ids.has(t.id))fail();
  const s=stock.get(t.itemId),key=JSON.stringify([t.decisionRef,t.itemId,t.identification]);if(!s||t.quantity>s.available||refs.has(key))fail();refs.add(key);ids.add(t.id);
  s.available-=t.quantity;totalPaisa=add(totalPaisa,t.totalCostPaisa);return {...t,name:s.name,unit:s.unit,remainingWarehouse:s.available};
 });
 return {...flags,schoolId,fiscalYear,rows,totalPaisa,stockUpdated:false,receiptVerified:false};
}
function workbook(title,r,headers,rows,form){
 const pad=row=>[...row,...Array(headers.length-row.length).fill('')];
 return {...flags,blob:excelWorkbook(pad([title+' — परीक्षण मस्यौदा; आधिकारिक होइन']),[pad(['विद्यालय / आ.व.',r.schoolId+' / '+r.fiscalYear]),headers,...rows],{sheetName:'Form'+form}),filename:'preview-form-'+form+'.xlsx'};
}
export function budgetReleaseWorkbook(input,form){
 const r=budgetReleaseReview(input);
 if(form===38)return workbook('अख्तियारी अभिलेख',r,['नं.','मिति','पत्र सन्दर्भ','निकाय','बजेट उपशीर्षक','खर्च संकेत','शीर्षक','वार्षिक रु.','संघ रु.','प्रदेश रु.','स्थानीय रु.','अन्य रु.'],r.authorities.map(a=>[a.id,a.date,a.letterRef,a.issuer,a.subheading,a.code,a.title,a.annualPaisa/100,...sources.map(k=>a[k]/100)]),form);
 if(form===39)return workbook('निकासा माग समीक्षा',r,['माग नं.','मिति','पत्र सन्दर्भ','अख्तियारी नं.','उपशीर्षक','खर्च संकेत','स्रोत','अवधि','माग रु.','नमुना बैंक संकेत','संलग्न प्रमाण','निकासा बाँकी रु.'],r.requests.map(a=>[a.id,a.date,a.letterRef,a.authorityId,a.subheading,a.code,sourceNames[a.source],a.period,a.amountPaisa/100,a.bankLabel,a.attachments,(a.amountPaisa-a.releasedPaisa)/100]),form);
 if(form===40)return workbook('निकासा प्राप्ति समीक्षा',r,['नं.','मिति','माग नं.','माग पत्र','निकासा पत्र','बैंक सन्दर्भ','बजेट उपशीर्षक','खर्च संकेत','शीर्षक','स्रोत','अवधि','निकासा रु.','कैफियत'],r.releases.map(a=>[a.id,a.date,a.requestId,a.requestLetter,a.letterRef,a.bankReference,a.subheading,a.code,a.title,sourceNames[a.source],a.period,a.amountPaisa/100,a.remarks]),form);
 fail();
}
export function propertyWorkbook(input){
 const r=propertyReview(input);
 return workbook('घर जग्गा लगत',r,['क्र.सं.','जिल्ला','स्थानीय तह','वडा','नक्सा सिट','कित्ता','क्षेत्रफल','किसिम','धनी','प्रमाणपत्र','प्राप्त मिति','जग्गा लागत रु.','संरचनाले चर्चेको क्षेत्रफल','संरचना क्षेत्रफल','संरचना प्रकार','निर्माण मिति','संरचना लागत रु.','जम्मा लागत रु.','पुनर्मूल्याङ्कन मिति','पुनर्मूल्याङ्कित रु.','कैफियत'],r.rows.map((p,i)=>[i+1,p.district,p.municipality,p.ward,p.mapSheet,p.parcel,p.landArea,p.landType,p.owner,p.certificate,p.acquiredDate,p.landPaisa/100,p.footprint,p.buildingArea,p.buildingType,p.constructionDate,p.buildingPaisa/100,p.costPaisa/100,p.revaluationDate,p.revaluationPaisa===null?'':p.revaluationPaisa/100,p.remarks]),34);
}
export function transferWorkbook(input){
 const r=transferReview(input);
 return workbook('हस्तान्तरण मस्यौदा',r,['फाराम नं.','मिति','निर्णय नं.','निर्णय मिति','प्राप्तकर्ता संस्था','वर्गीकरण','खाता पाना','नाम','स्पेसिफिकेशन','पहिचान','मोडेल','एकाइ','परिमाण','कुल परल मूल्य रु.','सुरु प्राप्त मिति','अवस्था','बुझाउने','बुझ्ने'],r.rows.map(t=>[t.id,t.date,t.decisionRef,t.decisionDate,t.recipient,t.classification,t.ledgerPage,t.name,t.specification,t.identification,t.model,t.unit,t.quantity,t.totalCostPaisa/100,t.receivedDate,t.condition,t.sender,t.receiver]),35);
}
