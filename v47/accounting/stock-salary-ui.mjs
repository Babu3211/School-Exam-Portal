import {previewInventory} from './inventory-preview.mjs';
import {previewPayroll} from './payroll-preview.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
export function mountStockAndSalary({scope,el,val,fmt,node,table,opts,download,onStockChange=()=>{}}){
 const items=[['desk','डेस्क','durable'],['computer','कम्प्युटर','durable'],['paper','कापी','consumable']].map(([id,name,type])=>({schoolId:scope.schoolId,id,name,type,unit:'थान',active:true}));
 const custodians=[['room','नमुना कक्षाकोठा'],['office','नमुना कार्यालय']].map(([id,name])=>({schoolId:scope.schoolId,id,name,active:true}));
 const staff=[['teacher','नमुना शिक्षक'],['staff','नमुना कर्मचारी']].map(([id,name])=>({schoolId:scope.schoolId,id,name,active:true}));
 const components=[['allow','भत्ता','earning'],['tax','कर','deduction'],['fund','कोष कट्टी','deduction'],['other','अन्य कट्टी','deduction'],['employer','विद्यालयको योगदान','employerContribution']].map(([id,name,type])=>({...scope,id,name,type,active:true}));
 const months=['श्रावण','भाद्र','आश्विन','कार्तिक','मंसिर','पौष','माघ','फाल्गुन','चैत्र','वैशाख','जेठ','असार'];
 const year=Number(scope.fiscalYear.slice(0,4));opts('payrollMonth',months.map((name,i)=>{const m=(i+3)%12+1;return [(i<9?year:year+1)+'-'+String(m).padStart(2,'0'),name]}));
 let stock=[],salary=[];
 const amount=id=>{const v=val(id).trim();return /^(?:0|0\.0{1,2})$/.test(v)?0:amountToPaisa(v)};
 const stockPreview=events=>previewInventory({...scope,asOf:events.map(e=>e.date).sort().at(-1)??year+'-04-01',items,custodians,events});
 const salaryPreview=(entries,month=val('payrollMonth'))=>previewPayroll({...scope,month,staff,components,entries:entries.filter(e=>e.month===month)});
 function inventoryFields(){
  const k=val('inventoryKind'),item=items.find(i=>i.id===val('inventoryItem'));
  for(const [field,show] of [['inventoryCostField',k==='purchase'],['inventoryCustodianField',item?.type==='durable'&&['issue','return'].includes(k)],['inventoryApprovalField',k==='dispose']]){
   el(field).hidden=!show;el(field).querySelector('input,select').disabled=!show;
  }
 }
 function renderInventory(p=stockPreview(stock)){
  const box=el('inventoryReport');
  box.replaceChildren(table(['सामान','स्टोरमा','जिम्मामा','कुल बाँकी','खपत','मिनाहा'],p.register.map(r=>[r.name,r.warehouseQty,r.assignedQty,r.totalOnHandQty,r.consumedQty,r.disposedQty]),[1,2,3,4,5]),node('p','नमुना खरिद रकम: रु. '+fmt(p.purchasePaisa)+' (मूल लेखामा समावेश छैन)'));
  for(const r of p.register){if(r.custody.length)box.append(node('h4',r.name+' — जिम्मा विवरण'),table(['बुझ्ने व्यक्ति / कोठा','परिमाण'],r.custody.map(c=>[c.name,c.quantity]),[1]));if(r.entries.length)box.append(node('h4',r.name+' — कारोबार'),table(['मिति','प्रमाण','कारोबार','विवरण','परिमाण','स्टोर बाँकी'],r.entries.map(e=>[e.date,e.reference,({opening:'सुरु मौज्दात',purchase:'खरिद',donation:'सहयोग',issue:'वितरण',return:'फिर्ता',dispose:'मिनाहा'})[e.kind],e.description,e.quantity,e.warehouseQty]),[4,5]));}
 }
 function renderSalary(p=salaryPreview(salary)){
  const b=el('payrollReport'),t=p.totals;
  b.replaceChildren(node('p','महिना: '+p.month),table(['कर्मचारी','तलब','भत्ता','कुल','कट्टी','खुद तलब','विद्यालय योगदान','कुल लागत'],[...p.rows.map(r=>[r.staffName,...['basicPaisa','allowancePaisa','grossPaisa','deductionPaisa','netPaisa','employerContributionPaisa','totalEmployerCostPaisa'].map(k=>fmt(r[k]))]),['जम्मा',...['basicPaisa','allowancePaisa','grossPaisa','deductionPaisa','netPaisa','employerContributionPaisa','totalEmployerCostPaisa'].map(k=>fmt(t[k]))]],[1,2,3,4,5,6,7]),node('p','तलब प्रविष्टि बाँकी: '+p.missingStaffIds.length+' जना। कुनै रकम भुक्तानी भएको छैन।'));
  for(const r of p.rows)b.append(node('h4',r.staffName+' — कट्टी / भत्ता विवरण'),table(['शीर्षक','रकम रु.'],r.lines.map(l=>[l.name,fmt(l.amountPaisa)]),[1]));
 }
 el('inventoryItem').addEventListener('change',inventoryFields);el('inventoryKind').addEventListener('change',inventoryFields);
 el('inventoryForm').addEventListener('submit',e=>{e.preventDefault();el('inventoryError').textContent='';try{
  const reference=val('inventoryRef').trim(),kind=val('inventoryKind'),itemId=val('inventoryItem'),q=val('inventoryQty');
  if(!/^[1-9]\d*$/.test(q))throw Error('परिमाण पूरा अङ्कमा लेख्नुहोस्।');
  const event={...scope,id:'stock-'+(stock.length+1),itemId,kind,date:val('inventoryDate'),quantity:Number(q),reference,description:val('inventoryDescription').trim()};
  if(kind==='purchase')event.purchasePaisa=amountToPaisa(val('inventoryCost').trim());
  if(items.find(i=>i.id===itemId)?.type==='durable'&&['issue','return'].includes(kind))event.custodianId=val('inventoryCustodian');
  if(kind==='dispose')event.approvalReference=val('inventoryApproval').trim();
  const next=[...stock,event],p=stockPreview(next);stock=next;onStockChange();renderInventory(p);el('inventoryForm').reset();inventoryFields();
 }catch(err){el('inventoryError').textContent=err.message;}});
 el('payrollMonth').addEventListener('change',()=>{el('payrollError').textContent='';renderSalary();});
 el('payrollForm').addEventListener('submit',e=>{e.preventDefault();el('payrollError').textContent='';try{
  const month=val('payrollMonth'),staffId=val('payrollStaff'),reference=val('payrollRef').trim();
  if(salary.some(r=>r.month===month&&r.reference===reference))throw Error('यो महिनामा प्रमाण नम्बर दोहोरियो।');
  const entry={...scope,month,staffId,reference,basicPaisa:amount('payrollBasic'),lines:[['allow','payrollAllowance'],['tax','payrollTax'],['fund','payrollFund'],['other','payrollOther'],['employer','payrollEmployer']].map(([componentId,id])=>({componentId,amountPaisa:amount(id)}))};
  const next=[...salary,entry],p=salaryPreview(next,month);salary=next;renderSalary(p);el('payrollForm').reset();el('payrollMonth').value=month;
 }catch(err){el('payrollError').textContent=err.message;}});
 for(const id of ['inventoryPrint','payrollPrint'])el(id).addEventListener('click',()=>window.print());
 if(typeof download==='function'){
  el('inventoryExcel').addEventListener('click',()=>{try{
   const p=stockPreview(stock),headers=['स्थिति','आर्थिक वर्ष','मिति सम्म','विवरण प्रकार','सामान','एकाइ','मिति','प्रमाण','कारोबार / जिम्मा','विवरण','परिमाण','स्टोर बाँकी','जिम्मा बाँकी','कुल बाँकी','खपत','मिनाहा','कुल खरिद रु.'];
   const prefix=r=>['परीक्षण — आधिकारिक होइन',scope.fiscalYear,p.asOf,'',r.name,r.unit];
   const rows=p.register.flatMap(r=>[
    [...prefix(r).map((v,i)=>i===3?'सारांश':v),'','','','',null,r.warehouseQty,r.assignedQty,r.totalOnHandQty,r.consumedQty,r.disposedQty,r.purchasePaisa/100],
    ...r.custody.map(c=>[...prefix(r).map((v,i)=>i===3?'जिम्मा':v),'','',c.name,'',c.quantity,null,null,null,null,null,null]),
    ...r.entries.map(e=>[...prefix(r).map((v,i)=>i===3?'कारोबार':v),e.date,e.reference,({opening:'सुरु मौज्दात',purchase:'खरिद',donation:'सहयोग',issue:'वितरण',return:'फिर्ता',dispose:'मिनाहा'})[e.kind],e.description,e.quantity,e.warehouseQty,e.assignedQty,null,null,null,null])
   ]);
   download(headers,rows,'Inventory Preview','inventory');el('inventoryError').textContent='';
  }catch(e){el('inventoryError').textContent='Excel तयार भएन: '+e.message;}});
  el('payrollExcel').addEventListener('click',()=>{try{
   const p=salaryPreview(salary),keys=['basicPaisa','allowancePaisa','grossPaisa','deductionPaisa','netPaisa','employerContributionPaisa','totalEmployerCostPaisa'];
   const headers=['स्थिति','आर्थिक वर्ष','महिना','कर्मचारी','विवरण प्रकार','शीर्षक','तलब रु.','भत्ता रु.','कुल रु.','कट्टी रु.','खुद तलब रु.','विद्यालय योगदान रु.','कुल लागत रु.','शीर्षक रकम रु.'];
   const prefix=(name,type,title)=>['परीक्षण — भुक्तानी होइन',scope.fiscalYear,p.month,name,type,title];
   const rows=[...p.rows.flatMap(r=>[[...prefix(r.staffName,'सारांश',''),...keys.map(k=>r[k]/100),null],...r.lines.map(l=>[...prefix(r.staffName,'शीर्षक',l.name),...keys.map(()=>null),l.amountPaisa/100])]),[...prefix('जम्मा','सारांश',''),...keys.map(k=>p.totals[k]/100),null]];
   download(headers,rows,'Payroll Preview','payroll-'+p.month);el('payrollError').textContent='';
  }catch(e){el('payrollError').textContent='Excel तयार भएन: '+e.message;}});
 }
 inventoryFields();renderInventory();renderSalary();
 return {getStock:()=>stockPreview(stock),reset(){stock=[];salary=[];onStockChange();el('inventoryForm').reset();el('payrollForm').reset();el('inventoryError').textContent='';el('payrollError').textContent='';inventoryFields();renderInventory();renderSalary();}};
}
