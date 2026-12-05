// Local review and optional synthetic draft service. Never activates the chart.
import {commonChartSetupTemplates,reviewCommonChartFiles,reviewCommonChartRows} from './finance-common-chart-review.mjs';
// A returned chart can be intentionally stale against the current ledger. Its
// stored receipt remains valid, while recalculation must not be presented as valid.
export function chartDraftReadback(year,draft){
 if(!draft||!year||draft.schoolId!==year.schoolId||draft.fiscalYear!==year.fiscalYear||!['draft','reviewed','returned'].includes(draft.status))throw Error('scope');
 if(draft.ordinaryRevision!==year.revision)return {review:null,needsRecheck:true};
 try{return {review:reviewCommonChartRows({year,...draft.source}),needsRecheck:false};}
 catch{return {review:null,needsRecheck:true};}
}
export function mountCommonChartDemo({root,verifiedSession,loadSnapshot,draftService=null}){
 const d=root.ownerDocument,w=d.defaultView;
 if(w.location.protocol!=='http:'||w.location.hostname!=='127.0.0.1')throw Error('Local demo only');
 const el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const form=el('form'),downloads=el('section'),result=el('section'),status=el('p'),workflow=el('section'),prepare=el('button','सेटअप समीक्षा गर्नुहोस्');
 status.setAttribute('role','status');prepare.type='submit';
 const fields={};
 for(const [name,label,type] of [['mappingFile','Mapping Excel','file'],['budgetFile','Budget Excel','file'],['classificationReference','आर्थिक संकेतको प्रमाण','text'],['budgetReference','स्वीकृत बजेटको प्रमाण','text'],['accountingBasisReference','लेखा आधारको प्रमाण','text']]){
  const l=el('label',label+' '),i=el('input');i.name=name;i.type=type;i.required=true;
  if(type==='file')i.accept='.xlsx';else i.maxLength=200;
  l.append(i);form.append(l);fields[name]=i;
 }
 form.append(prepare);form.hidden=true;
 root.replaceChildren(el('h2','खाता तथा बजेट सेटअप — स्थानीय समीक्षा'),el('p','प्रमाणित विवरण मात्र भर्नुहोस्। नयाँ Budget Excel को availableRupees मा रुपैयाँ (बढीमा दुई दशमलव) राख्नुहोस्। उदाहरण: रु. १०,०००.२५ का लागि 10000.25। पुरानो availablePaisa शीर्षक भएको Excel मा रकम पूर्ण पैसामै राख्नुहोस्। शीर्षक नबदल्नुहोस्। यो सेटअप सक्रिय गर्दैन।'),downloads,form,result,workflow,status);
 let owner=null,epoch=0,urls=[],busy=false,current=null,prepared=null,yearAtShow=null;
 const same=(a,b)=>a&&b&&a.uid===b.uid&&a.schoolId===b.schoolId&&a.role===b.role;
 const session=async()=>{const u=await verifiedSession();if(!['accountant','approver'].includes(u?.role)||!/^\d{9}$/.test(u.schoolId??'')||typeof u.uid!=='string'||!u.uid)throw Error('scope');return u;};
 const snapshot=async u=>{const s=await loadSnapshot(u.schoolId);if(s?.syntheticOnly!==true||s.year?.schoolId!==u.schoolId)throw Error('scope');return s.year;};
 function clearLinks(){for(const url of urls)w.URL.revokeObjectURL(url);urls=[];downloads.replaceChildren();}
 function invalidate(){epoch++;prepared=null;result.replaceChildren();workflow.replaceChildren();status.textContent='';}
 function renderReview(r){
  result.replaceChildren();
  result.append(el('p','मिलेका शीर्षक: '+r.chart.mappings.length),el('p','स्रोतगत बजेट: '+r.chart.budgets.length),el('p','अझै नजोडिएका शीर्षक: '+r.unmappedRoles.length));
   const table=el('table'),head=el('tr');for(const h of ['शीर्षक','खाता','आर्थिक संकेत','स्रोत'])head.append(el('th',h));table.append(head);
   for(const m of r.chart.mappings){const tr=el('tr');for(const v of [m.role,m.accountId,m.economicCode??'',m.fundingSourceId??''])tr.append(el('td',v));table.append(tr);}
   result.append(table,el('h3','स्रोतगत उपलब्ध बजेट'));
   const budgetTable=el('table'),budgetHead=el('tr');for(const h of ['खाता','आर्थिक संकेत','स्रोत','उपलब्ध बजेट (रु.)','प्रमाण'])budgetHead.append(el('th',h));budgetTable.append(budgetHead);
   for(const b of r.chart.budgets){const tr=el('tr'),p=String(b.availablePaisa).padStart(3,'0'),rupees=p.slice(0,-2)+'.'+p.slice(-2);for(const v of [b.accountId,b.economicCode,b.fundingSourceId,rupees,b.evidenceReference])tr.append(el('td',v));budgetTable.append(tr);}
   result.append(budgetTable,el('h3','जोड्न बाँकी शीर्षक'));
   if(r.unmappedRoles.length){const missing=el('ul');for(const role of r.unmappedRoles)missing.append(el('li',role));result.append(missing);}
   else result.append(el('p','सबै शीर्षक जोडिएका छन्।'));
   result.append(el('p','आधिकारिक प्रमाणीकरण तथा स्वीकृति बाँकी।'));
 }
 function sourceOf(r){const c=r.chart;return {classificationReference:c.classificationReference,budgetReference:c.budgetReference,accountingBasisReference:c.accountingBasisReference,mappingRows:c.mappings.map(m=>[m.role,m.accountId,m.economicCode??'',m.fundingSourceId??'',m.evidenceReference]),budgetRows:c.budgets.map(b=>[b.accountId,b.economicCode,b.fundingSourceId,b.availablePaisa,b.evidenceReference])};}
 function checkedDraft(v,u){
  if(v!==null&&(v?.schoolId!==u.schoolId||v.fiscalYear!=='2083/84'||v.syntheticOnly!==true||v.executionAllowed!==false||v.approvalVerified!==false||!Number.isSafeInteger(v.revision)||v.revision<1||!['draft','reviewed','returned'].includes(v.status)))throw Error('scope');
  return v;
 }
 function renderWorkflow(){
  workflow.replaceChildren();if(!draftService||!owner)return;
  workflow.append(el('p',current?'Draft: '+current.status+' / Revision: '+current.revision:'Draft छैन'));
  if(current?.reason)workflow.append(el('p',current.reason));
  const button=(action,label,reason=null)=>{const b=el('button',label);b.type='button';b.dataset.action=action;b.addEventListener('click',()=>void execute(action,reason?.value??''));workflow.append(b);};
  if(owner.role==='accountant'&&prepared&&(!current||current.makerUid===owner.uid&&current.status!=='reviewed'))button('save','परीक्षण Draft सुरक्षित गर्नुहोस्');
  if(owner.role==='approver'&&current&&current.makerUid!==owner.uid&&['draft','reviewed'].includes(current.status)){
   if(current.status==='draft'&&current.ordinaryRevision===yearAtShow?.revision)button('review','परीक्षण समीक्षा गर्नुहोस्');
   const reason=el('input');reason.placeholder='फिर्ता गर्ने कारण';reason.maxLength=200;reason.name='returnReason';workflow.append(reason);button('return','फिर्ता गर्नुहोस्',reason);
  }
  workflow.append(el('p','परीक्षण मात्र — आधिकारिक स्वीकृति वा लेखा Posting होइन।'));
 }
 async function execute(action,reason){
  if(busy||!draftService||!owner)return;
  const u=owner,x=epoch,old=current,review=prepared;
  busy=true;prepare.disabled=true;for(const b of workflow.querySelectorAll('button'))b.disabled=true;
  try{
   if(!same(u,await session()))throw Error('scope');
   const y=await snapshot(u);
   if(x!==epoch||!same(u,await session()))throw Error('scope');
   if(action==='save'&&(!review||review.ordinaryRevision!==y.revision))throw Error('stale');
   if(action==='review'&&old?.ordinaryRevision!==y.revision)throw Error('stale');
   const cmd={action,expectedRevision:old?.revision??0,expectedOrdinaryRevision:y.revision,...(action==='save'?{source:sourceOf(review)}:action==='return'?{reason}:{})};
   const next=checkedDraft(await draftService.execute(u.schoolId,cmd),u);
   if(!next||next.revision!==cmd.expectedRevision+1||x!==epoch||!same(u,await session()))throw Error('scope');
   current=next;prepared=null;yearAtShow=y;
   const readback=chartDraftReadback(y,next);result.replaceChildren();if(readback.review)renderReview(readback.review);renderWorkflow();status.textContent=readback.needsRecheck?'परीक्षण Draft अवस्था सुरक्षित भयो। पुरानो खाता तथा बजेट पुनः रुजु गर्नुहोस्।':'परीक्षण Draft अवस्था अद्यावधिक भयो।';
  }catch{if(x===epoch){invalidate();current=null;status.textContent='कार्य पुष्टि भएन। पुनः खोल्नुहोस्।';}}
  finally{busy=false;prepare.disabled=false;}
 }
 form.addEventListener('input',invalidate);form.addEventListener('change',invalidate);
 form.addEventListener('submit',e=>{e.preventDefault();if(busy)return;busy=true;prepare.disabled=true;invalidate();const x=epoch;
  void(async()=>{try{
   const u=await session();if(!same(u,owner))throw Error('scope');const year=await snapshot(u);
   const r=await reviewCommonChartFiles({year,mappingFile:fields.mappingFile.files[0],budgetFile:fields.budgetFile.files[0],classificationReference:fields.classificationReference.value,budgetReference:fields.budgetReference.value,accountingBasisReference:fields.accountingBasisReference.value});
   const now=await session();if(x!==epoch||!same(u,now))throw Error('scope');
   renderReview(r);prepared=r;renderWorkflow();status.textContent='सेटअप समीक्षा तयार भयो।';
  }catch{if(x===epoch){result.replaceChildren();status.textContent='सेटअप वा अनुमति मिलेन।';}}
  finally{busy=false;prepare.disabled=false;}})();
 });
 return {async show(){invalidate();clearLinks();form.reset();form.hidden=true;owner=null;current=null;yearAtShow=null;const x=epoch;const u=await session(),year=await snapshot(u),t=commonChartSetupTemplates(year);if(x!==epoch||!same(u,await session()))return;
  const v=draftService?checkedDraft(await draftService.read(u.schoolId),u):null;if(x!==epoch||!same(u,await session()))return;
  owner=u;current=v;yearAtShow=year;for(const f of t.files){const url=w.URL.createObjectURL(f.blob);urls.push(url);const a=el('a',f.filename);a.href=url;a.download=f.filename;downloads.append(a);}form.hidden=!!draftService&&u.role!=='accountant';if(v){const readback=chartDraftReadback(year,v);if(readback.review)renderReview(readback.review);if(readback.needsRecheck)status.textContent='पुरानो सेटअप पुनः मिलाउनुहोस्।';}renderWorkflow();
 },reset(){invalidate();clearLinks();form.reset();form.hidden=true;owner=null;current=null;yearAtShow=null;}};
}
