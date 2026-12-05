// Manual 2076 Form 1 (Annex 3 p.47): 11 text-verified columns, review only.
// Forms 32/33/36: quantity projections only, no valuation/physical certification.
import {excelWorkbook} from '../excel-workbook.mjs';
const fail=m=>{throw Error(m)};
const validText=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=200&&!/[\u0000-\u001f]/.test(v);
const amount=v=>Number.isSafeInteger(v)&&v>=0;
const add=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))fail('रकम वा परिमाणको सीमा नाघ्यो।');return n};
const scopeOK=(s,y)=>typeof s==='string'&&/^\d{9}$/.test(s)&&typeof y==='string'&&/^\d{4}\/\d{2}$/.test(y)&&Number(y.slice(5))===(Number(y.slice(0,4))+1)%100;
const flags=Object.freeze({previewOnly:true,postingAuthorized:false,officialReport:false,exactLayoutVerified:false,approvalVerified:false});
export const BUDGET_HEADERS=Object.freeze(['आय शीर्षक नं.','आय शीर्षकको नाम','गत आ.व. यथार्थ आय','चालु आ.व. संशोधित आय','स्वीकृत रकम','व्यय शीर्षक नं.','व्यय शीर्षकको नाम','गत आ.व. यथार्थ व्यय','चालु आ.व. संशोधित व्यय','स्वीकृत रकम','कैफियत']);
export function annualBudgetReview({schoolId,fiscalYear,lines}){
 if(!scopeOK(schoolId,fiscalYear)||!Array.isArray(lines)||lines.length>400)fail('विद्यालय, आर्थिक वर्ष वा बजेट विवरण मिलेन।');
 const keys=new Set(),income=[],expense=[];
 for(const l of lines){
  if(!l||Object.keys(l).sort().join(',')!=='approvedPaisa,code,kind,name,priorPaisa,remarks,revisedPaisa'||!['income','expense'].includes(l.kind)||typeof l.code!=='string'||!/^\d{5}$/.test(l.code)||!validText(l.name)||![l.priorPaisa,l.revisedPaisa,l.approvedPaisa].every(amount)||!(l.remarks===''||validText(l.remarks)))fail('शीर्षक, संकेत वा रकम मिलेन।');
  const key=l.kind+':'+l.code;if(keys.has(key))fail('शीर्षक संकेत दोहोरियो।');keys.add(key);
  (l.kind==='income'?income:expense).push({...l});
 }
 const totals=a=>['priorPaisa','revisedPaisa','approvedPaisa'].map(k=>a.reduce((n,l)=>add(n,l[k]),0));
 const inc=totals(income),exp=totals(expense),surplusPaisa=add(inc[2],-exp[2]);
 const sort=(a,b)=>a.code.localeCompare(b.code);income.sort(sort);expense.sort(sort);
 const cells=l=>l?[l.code,l.name,l.priorPaisa/100,l.revisedPaisa/100,l.approvedPaisa/100]:['','','','',''];
 const rows=Array.from({length:Math.max(income.length,expense.length)},(_,i)=>[...cells(income[i]),...cells(expense[i]),[income[i]?.remarks?'आय: '+income[i].remarks:'',expense[i]?.remarks?'व्यय: '+expense[i].remarks:''].filter(Boolean).join(' / ')]);
 rows.push(['','कुल आय',...inc.map(x=>x/100),'','कुल व्यय',...exp.map(x=>x/100),'']);
 return {...flags,schoolId,fiscalYear,headers:BUDGET_HEADERS,rows,income,expense,incomeTotals:inc,expenseTotals:exp,surplusPaisa,exportReady:income.length>0&&expense.length>0&&inc[2]>0&&surplusPaisa>=0};
}
export function annualBudgetWorkbook(input){
 const r=annualBudgetReview(input);if(!r.exportReady)fail('आय र व्यय पूरा गरी घाटारहित बजेट रुजु गर्नुहोस्।');
 const pad=a=>[...a,...Array(11-a.length).fill('')];
 return {...flags,blob:excelWorkbook(pad(['फाराम १ — वार्षिक बजेट तर्जुमा (परीक्षण मस्यौदा)']),[pad(['विद्यालय कोड',r.schoolId,'आर्थिक वर्ष',r.fiscalYear]),pad(['आय','','','','','व्यय']),r.headers,...r.rows,pad(['तयार गर्ने','','','प्रधानाध्यापक','','','','व्यवस्थापन समिति अध्यक्ष']),pad(['नाम / सही / मिति']),pad(['रकमको स्रोत र समितिको वास्तविक स्वीकृति प्रमाणित छैन।'])],{sheetName:'Form1'}),filename:'preview-form-1.xlsx'};
}
export function stockRegisterReview({schoolId,fiscalYear,projection,form}){
 if(!scopeOK(schoolId,fiscalYear)||![32,33,36].includes(form)||!projection||projection.schoolId!==schoolId||projection.fiscalYear!==fiscalYear||projection.previewOnly!==true||projection.postingAuthorized!==false||!Array.isArray(projection.register)||projection.register.length>500)fail('यस विद्यालयको नमुना जिन्सी आवश्यक छ।');
 const ids=new Set(),rows=[];
 for(const r of projection.register){
  if(!validText(r.itemId)||!validText(r.name)||!validText(r.unit)||!['durable','consumable'].includes(r.type)||ids.has(r.itemId)||![r.warehouseQty,r.assignedQty,r.totalOnHandQty,r.receivedQty,r.consumedQty,r.disposedQty].every(amount)||add(r.warehouseQty,r.assignedQty)!==r.totalOnHandQty||!Array.isArray(r.entries)||r.entries.length>2000)fail('जिन्सी मौज्दात मिलेन।');
  ids.add(r.itemId);
  let warehouse=0,assigned=0,opening=0,received=0,consumed=0,disposed=0;const entries=[],entryIds=new Set();
  for(const e of r.entries){
   if(!validText(e.id)||entryIds.has(e.id)||!validText(e.reference)||!validText(e.description)||typeof e.date!=='string'||e.date>projection.asOf||!amount(e.quantity)||e.quantity===0||!amount(e.warehouseQty)||!amount(e.assignedQty)||!['opening','purchase','donation','issue','return','dispose'].includes(e.kind))fail('जिन्सी कारोबार मिलेन।');
   entryIds.add(e.id);let incoming=0,outgoing=0;
   if(e.kind==='opening'){if(entries.length)fail('सुरु मौज्दात मिलेन।');opening=e.quantity;incoming=e.quantity;}
   if(['purchase','donation'].includes(e.kind)){received=add(received,e.quantity);incoming=e.quantity;}
   if(e.kind==='issue'){if(r.type==='durable')assigned=add(assigned,e.quantity);else consumed=add(consumed,e.quantity);outgoing=e.quantity;}
   if(e.kind==='return'){if(r.type!=='durable')fail('जिन्सी फिर्ता मिलेन।');assigned=add(assigned,-e.quantity);incoming=e.quantity;}
   if(e.kind==='dispose'){disposed=add(disposed,e.quantity);outgoing=e.quantity;}
   warehouse=add(add(warehouse,incoming),-outgoing);
   if(warehouse<0||assigned<0||warehouse!==e.warehouseQty||assigned!==e.assignedQty)fail('चल्ती मौज्दात मिलेन।');
   entries.push([r.itemId,r.name,r.unit,e.date,e.reference,e.description,e.kind,incoming,outgoing,warehouse,assigned,add(warehouse,assigned)]);
  }
  if(warehouse!==r.warehouseQty||assigned!==r.assignedQty||received!==r.receivedQty||consumed!==r.consumedQty||disposed!==r.disposedQty||add(add(opening,received),-add(consumed,disposed))!==r.totalOnHandQty)fail('अन्तिम मौज्दात मिलेन।');
  if(form===36)rows.push([r.itemId,r.name,r.type==='durable'?'खप्ने':'नखप्ने',r.unit,opening,received,consumed,disposed,warehouse,assigned,r.totalOnHandQty,'','','','भौतिक अवस्था र मूल्य पुष्टि बाँकी']);
  else if((form===32)===(r.type==='durable'))rows.push(...entries);
 }
 const headers=form===36?['जिन्सी संकेत','नाम','प्रकार','एकाइ','अ.ल्या.','प्राप्ति','खपत','लिलाम/मिनाहा','स्टोर','जिम्मामा','कुल मौज्दात','दर रु.','मूल्य रु.','भौतिक अवस्था','कैफियत']:['जिन्सी संकेत','नाम','एकाइ','मिति','प्रमाण नं.','विवरण','कारोबार प्रकार','स्टोर प्रवेश','स्टोर निकास','स्टोर बाँकी','जिम्मामा','कुल बाँकी'];
 return {...flags,schoolId,fiscalYear,asOf:projection.asOf,form,headers,rows,valuationVerified:false,physicalVerified:false,yearClosed:false};
}
export function stockRegisterWorkbook(input){
 const r=stockRegisterReview(input),pad=a=>[...a,...Array(r.headers.length-a.length).fill('')];
 return {...flags,blob:excelWorkbook(pad(['फाराम '+r.form+' — परिमाण रुजु मस्यौदा']),[pad(['विद्यालय',r.schoolId,'आ.व.',r.fiscalYear,'मिति सम्म',r.asOf]),r.headers,...r.rows,pad(['मूल्य, भौतिक अवस्था, सरकारी पूर्ण ढाँचा र वर्ष बन्द प्रमाणित छैन।'])],{sheetName:'Form'+r.form}),filename:'preview-form-'+r.form+'.xlsx'};
}
