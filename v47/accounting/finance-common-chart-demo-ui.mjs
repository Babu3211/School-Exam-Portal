// Local review only. Never saves, approves or activates the chart.
import {commonChartSetupTemplates,reviewCommonChartFiles} from './finance-common-chart-review.mjs';
export function mountCommonChartDemo({root,verifiedSession,loadSnapshot}){
 const d=root.ownerDocument,w=d.defaultView;
 if(w.location.protocol!=='http:'||w.location.hostname!=='127.0.0.1')throw Error('Local demo only');
 const el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const form=el('form'),downloads=el('section'),result=el('section'),status=el('p'),prepare=el('button','सेटअप समीक्षा गर्नुहोस्');
 status.setAttribute('role','status');prepare.type='submit';
 const fields={};
 for(const [name,label,type] of [['mappingFile','Mapping Excel','file'],['budgetFile','Budget Excel','file'],['classificationReference','आर्थिक संकेतको प्रमाण','text'],['budgetReference','स्वीकृत बजेटको प्रमाण','text'],['accountingBasisReference','लेखा आधारको प्रमाण','text']]){
  const l=el('label',label+' '),i=el('input');i.name=name;i.type=type;i.required=true;
  if(type==='file')i.accept='.xlsx';else i.maxLength=200;
  l.append(i);form.append(l);fields[name]=i;
 }
 form.append(prepare);form.hidden=true;
 root.replaceChildren(el('h2','खाता तथा बजेट सेटअप — स्थानीय समीक्षा'),el('p','प्रमाणित विवरण मात्र भर्नुहोस्। बजेट रकम पूर्ण पैसामा राख्नुहोस्। यो सेटअप सक्रिय गर्दैन।'),downloads,form,result,status);
 let owner=null,epoch=0,urls=[],busy=false;
 const same=(a,b)=>a&&b&&a.uid===b.uid&&a.schoolId===b.schoolId&&a.role===b.role;
 const session=async()=>{const u=await verifiedSession();if(!['accountant','approver'].includes(u?.role)||!/^\d{9}$/.test(u.schoolId??'')||typeof u.uid!=='string'||!u.uid)throw Error('scope');return u;};
 const snapshot=async u=>{const s=await loadSnapshot(u.schoolId);if(s?.syntheticOnly!==true||s.year?.schoolId!==u.schoolId)throw Error('scope');return s.year;};
 function clearLinks(){for(const url of urls)w.URL.revokeObjectURL(url);urls=[];downloads.replaceChildren();}
 function invalidate(){epoch++;result.replaceChildren();status.textContent='';}
 form.addEventListener('input',invalidate);form.addEventListener('change',invalidate);
 form.addEventListener('submit',e=>{e.preventDefault();if(busy)return;busy=true;prepare.disabled=true;invalidate();const x=epoch;
  void(async()=>{try{
   const u=await session();if(!same(u,owner))throw Error('scope');const year=await snapshot(u);
   const r=await reviewCommonChartFiles({year,mappingFile:fields.mappingFile.files[0],budgetFile:fields.budgetFile.files[0],classificationReference:fields.classificationReference.value,budgetReference:fields.budgetReference.value,accountingBasisReference:fields.accountingBasisReference.value});
   const now=await session();if(x!==epoch||!same(u,now))throw Error('scope');
   result.append(el('p','मिलेका शीर्षक: '+r.chart.mappings.length),el('p','स्रोतगत बजेट: '+r.chart.budgets.length),el('p','अझै नजोडिएका शीर्षक: '+r.unmappedRoles.length));
   const table=el('table'),head=el('tr');for(const h of ['शीर्षक','खाता','आर्थिक संकेत','स्रोत'])head.append(el('th',h));table.append(head);
   for(const m of r.chart.mappings){const tr=el('tr');for(const v of [m.role,m.accountId,m.economicCode??'',m.fundingSourceId??''])tr.append(el('td',v));table.append(tr);}
   result.append(table,el('h3','स्रोतगत उपलब्ध बजेट'));
   const budgetTable=el('table'),budgetHead=el('tr');for(const h of ['खाता','आर्थिक संकेत','स्रोत','उपलब्ध बजेट (रु.)','प्रमाण'])budgetHead.append(el('th',h));budgetTable.append(budgetHead);
   for(const b of r.chart.budgets){const tr=el('tr'),p=String(b.availablePaisa).padStart(3,'0'),rupees=p.slice(0,-2)+'.'+p.slice(-2);for(const v of [b.accountId,b.economicCode,b.fundingSourceId,rupees,b.evidenceReference])tr.append(el('td',v));budgetTable.append(tr);}
   result.append(budgetTable,el('h3','जोड्न बाँकी शीर्षक'));
   if(r.unmappedRoles.length){const missing=el('ul');for(const role of r.unmappedRoles)missing.append(el('li',role));result.append(missing);}
   else result.append(el('p','सबै शीर्षक जोडिएका छन्।'));
   result.append(el('p','आधिकारिक प्रमाणीकरण तथा स्वीकृति बाँकी।'));status.textContent='सेटअप समीक्षा तयार भयो।';
  }catch{if(x===epoch){result.replaceChildren();status.textContent='सेटअप वा अनुमति मिलेन।';}}
  finally{busy=false;prepare.disabled=false;}})();
 });
 return {async show(){invalidate();clearLinks();form.reset();form.hidden=true;owner=null;const x=epoch;const u=await session(),year=await snapshot(u),t=commonChartSetupTemplates(year);if(x!==epoch||!same(u,await session()))return;
  owner=u;for(const f of t.files){const url=w.URL.createObjectURL(f.blob);urls.push(url);const a=el('a',f.filename);a.href=url;a.download=f.filename;downloads.append(a);}form.hidden=false;
 },reset(){invalidate();clearLinks();form.reset();form.hidden=true;owner=null;}};
}
