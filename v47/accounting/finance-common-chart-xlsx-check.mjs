import {transitionChartDraft} from './finance-common-chart-draft.mjs';
import {mountCommonChartDemo} from './finance-common-chart-demo-ui.mjs';
import assert from 'node:assert/strict';
import {initializeBoundedYear} from './finance-bounded-ordinary.mjs';
import {reviewCommonChartRows,reviewCommonChartFiles,COMMON_MAPPING_HEADERS,COMMON_BUDGET_HEADERS} from './finance-common-chart-review.mjs';
const scope={schoolId:'000000001',fiscalYear:'2083/84'};
const accounts=[['salary','expense'],['bank','bank'],['epf','liability'],['capital','equity']].map(([id,type])=>({id,type,name:id,...scope,active:true}));
const year=initializeBoundedYear({...scope,asOf:'2083-09-30',accounts,budgets:[{...scope,accountId:'salary',approvedPaisa:1000000}]});
const mappingRows=[['expense:basePlusGrade','salary','00001','grant','synthetic evidence'],['expense:dearness','salary','00001','grant','synthetic evidence'],['bank:netSalary','bank','','','synthetic evidence'],['payable:epf','epf','','','synthetic evidence']];
const budgetRows=[['salary','00001','grant',1000000,'synthetic allocation']];
const input={year,mappingRows,budgetRows,classificationReference:'synthetic source',budgetReference:'synthetic approval',accountingBasisReference:'synthetic basis'};
const r=reviewCommonChartRows(input);
const draftSchool={id:scope.schoolId,active:true};
const actor=(uid,role)=>({actorUid:uid,grant:{uid,role,active:true,schoolId:scope.schoolId}});
const save={year,school:draftSchool,...actor('maker','accountant'),action:'save',expectedRevision:0,source:input};
const draft=transitionChartDraft(save);
assert.equal(draft.status,'draft');assert.equal(draft.revision,1);assert.equal(draft.executionAllowed,false);
const inspect={year,school:draftSchool,...actor('head','approver'),old:draft,expectedRevision:1,action:'review'};
assert.throws(()=>transitionChartDraft({...inspect,...actor('maker','approver')}));
assert.throws(()=>transitionChartDraft({...inspect,...actor('head','teacher')}));
assert.throws(()=>transitionChartDraft({...inspect,expectedRevision:0}));
assert.throws(()=>transitionChartDraft({...inspect,year:{...year,revision:1}}));
assert.throws(()=>transitionChartDraft({...inspect,school:{id:'000000002',active:true}}));
const reviewed=transitionChartDraft(inspect);
assert.equal(reviewed.status,'reviewed');assert.equal(reviewed.reviewerUid,'head');assert.equal(reviewed.approvalVerified,false);
assert.throws(()=>transitionChartDraft({...save,old:reviewed,expectedRevision:2}));
const returned=transitionChartDraft({...inspect,old:reviewed,expectedRevision:2,action:'return',reason:'Check school allocation'});
assert.equal(returned.status,'returned');
const revised=transitionChartDraft({...save,old:returned,expectedRevision:3,year:{...year,revision:1}});
assert.equal(revised.ordinaryRevision,1);assert.equal(revised.revision,4);
assert.equal(transitionChartDraft({...inspect,old:revised,expectedRevision:4,year:{...year,revision:1}}).status,'reviewed');
console.log('PASS synthetic chart draft, independent review, stale revision, return and resubmission; no writes');

import {JSDOM} from 'jsdom';
import {excelWorkbook} from '../excel-workbook.mjs';
const dom=new JSDOM('');
globalThis.DOMParser=dom.window.DOMParser;
const file=(headers,rows,name='filled.xlsx')=>{
 const blob=excelWorkbook(headers,rows);
 return {name,size:blob.size,arrayBuffer:()=>blob.arrayBuffer()};
};
const files={year,classificationReference:input.classificationReference,budgetReference:input.budgetReference,accountingBasisReference:input.accountingBasisReference,mappingFile:file(COMMON_MAPPING_HEADERS,[...mappingRows,['expense:festival','','','','']]),budgetFile:file(COMMON_BUDGET_HEADERS,budgetRows)};
try{
 const loaded=await reviewCommonChartFiles(files);
 assert.deepEqual(loaded,r);assert.equal(loaded.chart.mappings[0].economicCode,'00001');
 await assert.rejects(()=>reviewCommonChartFiles({...files,mappingFile:file(COMMON_MAPPING_HEADERS,mappingRows,'filled.csv')}));
 await assert.rejects(()=>reviewCommonChartFiles({...files,mappingFile:file([...COMMON_MAPPING_HEADERS].reverse(),mappingRows)}));
 await assert.rejects(()=>reviewCommonChartFiles({...files,budgetFile:file(COMMON_BUDGET_HEADERS,[['salary','00001','grant',1.5,'synthetic allocation']])}));
 await assert.rejects(()=>reviewCommonChartFiles({...files,budgetFile:file(COMMON_BUDGET_HEADERS,[['salary','00001','grant','1e6','synthetic allocation']])}));
 await assert.rejects(()=>reviewCommonChartFiles({...files,mappingFile:file(COMMON_MAPPING_HEADERS,[...mappingRows,['expense:festival','salary','','','']])}));
 await assert.rejects(()=>reviewCommonChartFiles({...files,mappingFile:file(COMMON_MAPPING_HEADERS,mappingRows.map((row,i)=>i===0?[...row.slice(0,2),1,...row.slice(3)]:row))}));
 // A five-digit numeric cell must not pass as an economic-code text cell.
 await assert.rejects(()=>reviewCommonChartFiles({...files,mappingFile:file(COMMON_MAPPING_HEADERS,mappingRows.map((row,i)=>i===0?[...row.slice(0,2),21111,...row.slice(3)]:row))}),/text cells/);
 await assert.rejects(()=>reviewCommonChartFiles({...files,budgetFile:file(COMMON_BUDGET_HEADERS,[['salary',21111,'grant',1000000,'synthetic allocation']])}),/text cells/);
 console.log('PASS real XLSX chart import round trip, exact headers, decimal/exponent/short codes and incomplete rows refused; review only');
 const uiDom=new JSDOM('<main></main>',{url:'http://127.0.0.1:8080/'}),w=uiDom.window,root=w.document.querySelector('main');
 let made=0,revoked=0,session={schoolId:scope.schoolId,uid:'maker',role:'accountant'};
 w.URL.createObjectURL=()=> 'blob:chart-'+(++made);w.URL.revokeObjectURL=()=>{revoked++;};
 const ui=mountCommonChartDemo({root,verifiedSession:async()=>session,loadSnapshot:async()=>({year,syntheticOnly:true})});
 await ui.show();assert.equal(root.querySelectorAll('a[download]').length,3);
 const form=root.querySelector('form');
 assert.equal(form.querySelectorAll('input[required]').length,5);
 assert.equal(form.checkValidity(),false);
 // Mocked file getters do not populate jsdom's internal FileList used for native validation.
 // Exercise the submit handler explicitly; leave production required-field validation intact.
 const submitMockFiles=()=>assert.equal(form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true})),false);
 for(const k of ['mappingFile','budgetFile'])Object.defineProperty(root.querySelector('[name='+k+']'),'files',{value:[files[k]],configurable:true});
 for(const k of ['classificationReference','budgetReference','accountingBasisReference'])root.querySelector('[name='+k+']').value=files[k];
 submitMockFiles();
 for(let i=0;i<100&&!root.textContent.includes('सेटअप समीक्षा तयार भयो');i++)await new Promise(r=>setTimeout(r,20));
 assert.match(root.textContent,/मिलेका शीर्षक: 4/);assert.match(root.textContent,/00001/);assert.match(root.textContent,/आधिकारिक प्रमाणीकरण तथा स्वीकृति बाँकी/);
 assert.equal(root.querySelectorAll('table').length,2);
 assert.match(root.querySelectorAll('table')[1].textContent,/10000\.00/);
 assert.match(root.querySelectorAll('table')[1].textContent,/synthetic allocation/);
 assert.ok([...root.querySelectorAll('li')].some(li=>li.textContent==='expense:festival'));
 assert.equal(root.querySelectorAll('li').length,r.unmappedRoles.length);
 root.querySelector('[name=budgetReference]').dispatchEvent(new w.Event('input',{bubbles:true}));assert.equal(root.querySelector('table'),null);
 session={...session,schoolId:'000000002'};submitMockFiles();
 for(let i=0;i<100&&!root.textContent.includes('सेटअप वा अनुमति मिलेन');i++)await new Promise(r=>setTimeout(r,20));
 assert.match(root.textContent,/सेटअप वा अनुमति मिलेन/);
 ui.reset();assert.equal(root.querySelector('form').hidden,true);assert.equal(revoked,3);uiDom.window.close();
 console.log('PASS local chart onboarding form: template links, XLSX review, stale result clearing and school switch denial');
 const flowDom=new JSDOM('<main></main>',{url:'http://127.0.0.1:8080/'}),fw=flowDom.window,fr=fw.document.querySelector('main');
 fw.URL.createObjectURL=()=> 'blob:workflow';fw.URL.revokeObjectURL=()=>{};
 let stored=null,flowSession={schoolId:scope.schoolId,uid:'maker',role:'accountant'},flowYear=year,commands=0;
 const service={read:async sid=>{assert.equal(sid,scope.schoolId);return stored;},execute:async(sid,command)=>{
  assert.equal(sid,scope.schoolId);commands++;
  stored=transitionChartDraft({year:flowYear,school:draftSchool,...actor(flowSession.uid,flowSession.role),old:stored,...command});
  return stored;
 }};
 const flow=mountCommonChartDemo({root:fr,verifiedSession:async()=>flowSession,loadSnapshot:async()=>({year:flowYear,syntheticOnly:true}),draftService:service});
 const until=async pred=>{for(let i=0;i<100&&!pred();i++)await new Promise(r=>setTimeout(r,20));assert.ok(pred());};
 const click=action=>{const b=fr.querySelector('[data-action="'+action+'"]');assert.ok(b);b.click();};
 const importFiles=async()=>{
  for(const k of ['mappingFile','budgetFile'])Object.defineProperty(fr.querySelector('[name='+k+']'),'files',{value:[files[k]],configurable:true});
  for(const k of ['classificationReference','budgetReference','accountingBasisReference'])fr.querySelector('[name='+k+']').value=files[k];
  fr.querySelector('form').dispatchEvent(new fw.Event('submit',{bubbles:true,cancelable:true}));
  await until(()=>!!fr.querySelector('[data-action=save]'));
 };
 await flow.show();assert.equal(fr.querySelector('[data-action=save]'),null);
 await importFiles();click('save');await until(()=>stored?.revision===1&&fr.textContent.includes('Revision: 1'));
 assert.deepEqual(stored.source.budgetRows,budgetRows);
 assert.equal(fr.querySelector('[data-action=review]'),null);
 flowSession={...flowSession,uid:'head',role:'approver'};await flow.show();
 assert.equal(fr.querySelector('form').hidden,true);
 assert.ok(fr.querySelector('[data-action=review]'));
 click('review');await until(()=>stored?.status==='reviewed'&&fr.textContent.includes('Revision: 2'));
 assert.equal(stored.approvalVerified,false);assert.equal(fr.querySelector('[data-action=save]'),null);
 fr.querySelector('[name=returnReason]').value='Check allocation';click('return');
 await until(()=>stored?.status==='returned'&&fr.textContent.includes('Revision: 3'));
 flowSession={...flowSession,uid:'maker',role:'accountant'};await flow.show();await importFiles();
 flowYear={...year,revision:1};click('save');await until(()=>fr.textContent.includes('कार्य पुष्टि भएन'));
 assert.equal(commands,3);assert.equal(stored.revision,3);
 flow.reset();flowDom.window.close();
 console.log('PASS local chart workflow import, save, separate reviewer, return and changed-budget refusal');


}finally{delete globalThis.DOMParser;dom.window.close();}
