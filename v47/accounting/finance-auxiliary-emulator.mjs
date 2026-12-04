// Auxiliary registers are NOT journal postings or salary payments.
// Real Admin SDK transactions are restricted to local synthetic emulators.
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {previewInventory} from './inventory-preview.mjs';
import {resolvePayroll2083} from './nepal-payroll-policy-resolver.mjs';
import {previewPayroll} from './payroll-preview.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=100;
const int=x=>Number.isSafeInteger(x)&&x>=0;
const fail=()=>{throw Error('जिन्सी वा तलब अभिलेख/अनुमति मिलेन।');};
function exact(o,keys){return o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));}
export async function commitAuxiliaryEmulator({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!exact(request,['schoolId','fiscalYear','module','recordId','action','expectedRevision','source','reason']))fail();
 const {schoolId,fiscalYear,module,recordId,action,expectedRevision}=request,scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear);
 const actor=user.uid,roles={create:'accountant',edit:'accountant',submit:'accountant',approve:'approver',return:'approver'};
 if(!id(actor)||!id(recordId)||!['inventory','payroll'].includes(module)||!Object.hasOwn(roles,action)||!int(expectedRevision))fail();
 const root=p.year+'/auxiliary/'+module,rec=db.doc(root+'/records/'+recordId);
 return db.runTransaction(async tx=>{
  const [s,g,y,c,r]=await tx.getAll(db.doc(p.school),db.doc(p.grants+'/'+actor),db.doc(p.year),db.doc(root),rec);
  const school=s.data(),grant=g.data(),year=y.data(),config=c.data(),old=r.data();
  if(school?.id!==schoolId||school.active!==true||grant?.schoolId!==schoolId||grant.uid!==actor||grant.active!==true||grant.role!==roles[action]||year?.schoolId!==schoolId||year.fiscalYear!==fiscalYear||year.status!=='open'||!['sandbox','bounded-ordinary-sandbox-v1','bounded-subledger-sandbox-v1'].includes(year.mode)||config?.schoolId!==schoolId||config.fiscalYear!==fiscalYear||config.module!==module||config.mode!=='auxiliary-sandbox-v1')fail();
  const configRevision=config.revision??0;if(!int(configRevision)||!int(configRevision+1))fail();
  if(action==='create'?old||expectedRevision!==0:!old||old.schoolId!==schoolId||old.fiscalYear!==fiscalYear||old.module!==module||old.id!==recordId||old.revision!==expectedRevision||old.postingAuthorized!==false)fail();
  if(old&&['edit','submit'].includes(action)&&(old.createdBy!==actor||!['draft','returned'].includes(old.status)))fail();
  if(old&&['approve','return'].includes(action)&&(old.status!=='submitted'||old.createdBy===actor))fail();
  if(action==='return'&&!text(request.reason)||request.reason!==undefined&&request.reason!==''&&!text(request.reason))fail();
  const fresh=['create','edit'].includes(action);let source=fresh?request.source:old.source;
  if(!source||source.schoolId!==schoolId||source.fiscalYear!==fiscalYear||!text(source.reference))fail();
  const revision=expectedRevision+1;if(!int(revision)||revision>50)fail();
  const status={create:'draft',edit:'draft',submit:'submitted',approve:'approved',return:'returned'}[action];
  const result={...scope,module,id:recordId,createdBy:old?.createdBy??actor,source,status,revision,postingAuthorized:false,paymentAuthorized:false,previewOnly:true};
  let aggregateRef,aggregate,projection,slotRef;
  if(module==='inventory'){
   if(!exact(source,['schoolId','fiscalYear','id','date','kind','itemId','quantity','reference','description','custodianId','purchasePaisa','approvalReference'])||source.id!==recordId||!id(source.itemId)||old&&old.source.itemId!==source.itemId||!Array.isArray(config.items)||!Array.isArray(config.custodians)||config.items.length>200||config.custodians.length>200)fail();
   const item=config.items.find(x=>x.id===source.itemId);if(!item)fail();
   aggregateRef=db.doc(root+'/registers/'+item.id);
   const stored=(await tx.get(aggregateRef)).data();
   if(stored&&(stored.schoolId!==schoolId||stored.fiscalYear!==fiscalYear||stored.itemId!==item.id||!Array.isArray(stored.events)||stored.events.length>100))fail();
   const events=stored?.events??[];
   if(action!=='return'){
    if(events.length>=100||events.length&&source.date<events.at(-1).date)fail();
    projection=previewInventory({...scope,asOf:config.asOf,items:[item],custodians:config.custodians,events:[...events,source]});
    const {entries,...register}=projection.register[0];
    aggregate={...scope,itemId:item.id,events:[...events,source],register,previewOnly:true,postingAuthorized:false};
   }
  }else{
   const policy=config.payrollPolicy==='nepal-2083-v1';let resolved=null;
   if(policy){
    resolved=resolvePayroll2083({...scope,config,input:fresh?source:source.policyInput});
    const compareLines=x=>JSON.stringify(x.map(l=>[l.componentId,l.amountPaisa]).sort((a,b)=>a[0].localeCompare(b[0])));
    if(!fresh&&(source.basicPaisa!==resolved.source.basicPaisa||compareLines(source.lines)!==compareLines(resolved.source.lines)))fail();
    source=resolved.source;result.source=source;
   }
   else if(config.payrollPolicy!==undefined||source.policyInput!==undefined)fail();
   if(!exact(source,['schoolId','fiscalYear','month','staffId','basicPaisa','reference','lines','policyInput'])||!id(source.staffId)||!/^\d{4}-\d{2}$/.test(source.month)||old&&(old.source.staffId!==source.staffId||old.source.month!==source.month)||!Array.isArray(source.lines)||source.lines.length>(policy?50:30)||source.lines.some(l=>!exact(l,['componentId','amountPaisa']))||!Array.isArray(config.staff)||(!policy&&!Array.isArray(config.components))||config.staff.length>200||(!policy&&config.components.length>30))fail();
   const staff=config.staff.find(x=>x.id===source.staffId);if(!staff)fail();
   projection=previewPayroll({...scope,month:source.month,staff:[staff],components:policy?resolved.components:config.components,entries:[source]});
   slotRef=db.doc(root+'/slots/'+source.month+'_'+source.staffId);
   const slot=(await tx.get(slotRef)).data();
   if(slot&&(slot.schoolId!==schoolId||slot.fiscalYear!==fiscalYear||slot.recordId!==recordId)||!slot&&old)fail();
   aggregateRef=db.doc(root+'/registers/'+source.month+'_'+source.staffId);
   if((await tx.get(aggregateRef)).exists)fail();
   aggregate={...scope,month:source.month,staffId:source.staffId,row:projection.rows[0],...(resolved?{profileId:resolved.profileId,profileVersion:resolved.profileVersion,appointment:resolved.appointment,funding:resolved.funding}:{}),postingAuthorized:false,paymentAuthorized:false,statutoryRatesVerified:false};
  }
  const audit=db.doc(root+'/audit/'+recordId+'-r'+revision);
  if((await tx.get(audit)).exists)fail();
  tx.update(db.doc(root),{revision:configRevision+1});
  if(old)tx.set(rec,result);else tx.create(rec,result);
  if(slotRef&&!old)tx.create(slotRef,{...scope,recordId});
  if(action==='approve')tx.set(aggregateRef,aggregate);
  tx.create(audit,{...scope,module,recordId,revision,action,actorUid:actor,at:new Date().toISOString(),reason:request.reason??'',before:old??null,after:result});
  return {record:result,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false};
 });
}
