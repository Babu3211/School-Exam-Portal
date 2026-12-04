// Quantity-only current-year stock and custody projection. Integer units only. No asset valuation, depreciation, approval verification or financial posting. Purchase value is informational, not another expense.
export function previewInventory({schoolId,fiscalYear,asOf,items,custodians=[],events=[]}){
 const fail=m=>{throw Error(m)},id=x=>typeof x==="string"&&x.length>0&&x.length<=128&&x.trim()===x,txt=x=>typeof x==="string"&&x.trim().length>0&&x.length<=500,qty=x=>Number.isSafeInteger(x)&&x>=0;
 const add=(a,b)=>{const n=a+b;if(!qty(n))fail("मौज्दात वा रकमको सीमा मिलेन।");return n};
 if(typeof schoolId!=="string"||!/^\d{9}$/.test(schoolId)||typeof fiscalYear!=="string"||!/^\d{4}\/\d{2}$/.test(fiscalYear)||Number(fiscalYear.slice(5))!==(Number(fiscalYear.slice(0,4))+1)%100)fail("विद्यालय वा आर्थिक वर्ष मिलेन।");
 const yr=Number(fiscalYear.slice(0,4));
 const dateOK=x=>{if(typeof x!=="string"||!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(x))return false;const [y,m]=x.split("-").map(Number);return (y===yr&&m>=4)||(y===yr+1&&m<=3)};
 if(!dateOK(asOf)||![items,custodians,events].every(Array.isArray))fail("मिति वा जिन्सी विवरण मिलेन।");
 const rows=new Map(),people=new Map();
 for(const a of items){
  if(!a||!id(a.id)||rows.has(a.id)||a.schoolId!==schoolId||a.active!==true||!txt(a.name)||!txt(a.unit)||!["consumable","durable"].includes(a.type))fail("यस विद्यालयको सक्रिय सामान छान्नुहोस्।");
  rows.set(a.id,{itemId:a.id,name:a.name,unit:a.unit,type:a.type,warehouseQty:0,assignedQty:0,receivedQty:0,consumedQty:0,disposedQty:0,purchasePaisa:0,custody:new Map(),entries:[]});
 }
 for(const p of custodians){if(!p||!id(p.id)||people.has(p.id)||p.schoolId!==schoolId||p.active!==true||!txt(p.name))fail("जिम्मेवार व्यक्ति वा कोठा मिलेन।");people.set(p.id,p)}
 const seen=new Set(),openingSeen=new Set(),refs=new Set();
 for(const e of events){
  if(!e||!id(e.id)||seen.has(e.id)||e.schoolId!==schoolId||e.fiscalYear!==fiscalYear||!dateOK(e.date)||e.date>asOf||!rows.has(e.itemId)||!qty(e.quantity)||e.quantity===0||!txt(e.reference)||!txt(e.description)||!["opening","purchase","donation","issue","return","dispose"].includes(e.kind))fail("जिन्सी कारोबारको विवरण मिलेन।");
  const ref=JSON.stringify([e.kind,e.reference,e.itemId]);if(refs.has(ref))fail("एउटै सामानको प्रमाण नम्बर दोहोरियो।");refs.add(ref);seen.add(e.id);
 }
 for(const e of [...events].sort((a,b)=>a.date.localeCompare(b.date))){
  const r=rows.get(e.itemId),q=e.quantity;
  if(e.kind==="opening"){
   if(e.date!==`${yr}-04-01`||openingSeen.has(e.itemId)||r.entries.length)fail("सुरु मौज्दात श्रावण १ मा एकपटक मात्र राख्नुहोस्।");
   openingSeen.add(e.itemId);r.warehouseQty=add(r.warehouseQty,q);
  }else if(e.kind==="purchase"||e.kind==="donation"){
   if(e.kind==="purchase"){if(!qty(e.purchasePaisa)||e.purchasePaisa===0)fail("खरिद रकम लेख्नुहोस्।");r.purchasePaisa=add(r.purchasePaisa,e.purchasePaisa);}
   r.warehouseQty=add(r.warehouseQty,q);r.receivedQty=add(r.receivedQty,q);
  }else if(e.kind==="issue"){
   if(q>r.warehouseQty)fail("मौज्दातभन्दा बढी सामान वितरण गर्न मिल्दैन।");
   r.warehouseQty-=q;
   if(r.type==="consumable")r.consumedQty=add(r.consumedQty,q);
   else {if(!people.has(e.custodianId))fail("सामान बुझ्ने व्यक्ति वा कोठा छान्नुहोस्।");r.custody.set(e.custodianId,add(r.custody.get(e.custodianId)??0,q));r.assignedQty=add(r.assignedQty,q);}
  }else if(e.kind==="return"){
   if(r.type!=="durable"||!people.has(e.custodianId)||q>(r.custody.get(e.custodianId)??0))fail("फिर्ता सामानको जिम्मा वा परिमाण मिलेन।");
   r.custody.set(e.custodianId,r.custody.get(e.custodianId)-q);r.assignedQty-=q;r.warehouseQty=add(r.warehouseQty,q);
  }else{
   if(q>r.warehouseQty||!txt(e.approvalReference))fail("लिलाम वा मिनाहाको स्वीकृति प्रमाण र मौज्दात मिलेन।");
   r.warehouseQty-=q;r.disposedQty=add(r.disposedQty,q);
  }
  r.entries.push({id:e.id,date:e.date,kind:e.kind,quantity:q,reference:e.reference,description:e.description,custodianId:e.custodianId??null,warehouseQty:r.warehouseQty,assignedQty:r.assignedQty});
 }
 const register=[...rows.values()].map(({custody,...r})=>({...r,totalOnHandQty:add(r.warehouseQty,r.assignedQty),custody:[...custody].filter(([,q])=>q>0).map(([custodianId,quantity])=>({custodianId,name:people.get(custodianId).name,quantity}))}));
 return {schoolId,fiscalYear,asOf,previewOnly:true,postingAuthorized:false,officialReport:false,register,purchasePaisa:register.reduce((n,r)=>add(n,r.purchasePaisa),0)};
}
