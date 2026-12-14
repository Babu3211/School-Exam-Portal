import assert from 'node:assert/strict';
import {initializeBoundedYear} from './finance-bounded-ordinary.mjs';
import {commonChartSetupTemplates,reviewCommonChartRows} from './finance-common-chart-review.mjs';
const scope={schoolId:'000000001',fiscalYear:'2083/84'};
const accounts=[['salary','expense'],['bank','bank'],['epf','liability'],['capital','equity']].map(([id,type])=>({id,type,name:id,...scope,active:true}));
const year=initializeBoundedYear({...scope,asOf:'2083-09-30',accounts,budgets:[{...scope,accountId:'salary',approvedPaisa:1000000}]});
const mappingRows=[['expense:basePlusGrade','salary','00001','grant','synthetic evidence'],['expense:dearness','salary','00001','grant','synthetic evidence'],['bank:netSalary','bank','','','synthetic evidence'],['payable:epf','epf','','','synthetic evidence']];
const budgetRows=[['salary','00001','grant',1000000,'synthetic allocation']];
const input={year,mappingRows,budgetRows,classificationReference:'synthetic source',budgetReference:'synthetic approval',accountingBasisReference:'synthetic basis'};
const saved=structuredClone(input),r=reviewCommonChartRows(input);
assert.equal(r.chart.mappings.length,4);assert.equal(r.chart.budgets.length,1);assert.equal(r.chart.mappings[0].economicCode,'00001');assert.equal(r.chart.mappings[2].economicCode,null);assert.ok(r.unmappedRoles.includes('bank:remit:epf'));assert.equal(r.officialMappingVerified,false);assert.equal(r.postingAuthorized,false);assert.deepEqual(input,saved);
const no=patch=>assert.throws(()=>reviewCommonChartRows({...input,...patch}));
no({mappingRows:[...mappingRows,mappingRows[0]]});no({mappingRows:mappingRows.slice(1)});no({mappingRows:mappingRows.map((r,i)=>i===0?[...r.slice(0,2),1,...r.slice(3)]:r)});
no({mappingRows:mappingRows.map((r,i)=>i===2?[r[0],'salary',...r.slice(2)]:r)});no({budgetRows:[...budgetRows,budgetRows[0]]});no({budgetRows:[['salary','00001','grant',1000001,'synthetic allocation']]});no({budgetRows:[...budgetRows,['salary','00002','grant',0,'unused']]});no({classificationReference:''});
const templates=commonChartSetupTemplates(year);assert.equal(templates.files.length,3);
assert.ok(templates.files[1].filename.endsWith('budget-rupees.xlsx'));
assert.ok(new TextDecoder().decode(await templates.files[1].blob.arrayBuffer()).includes('availableRupees'));
assert.match(templates.instructions,/up to two decimal places/);
for(const x of templates.files){const bytes=new Uint8Array(await x.blob.arrayBuffer());assert.deepEqual([...bytes.slice(0,4)],[80,75,3,4]);assert.ok(x.filename.includes(scope.schoolId));}
assert.ok(!new TextDecoder().decode(await templates.files[0].blob.arrayBuffer()).includes('00001</t>'));assert.equal(templates.officialMappingVerified,false);
console.log('PASS school chart review templates and strict mapping/budget rows, cumulative available budget, unknown roles and invalid types refused; no code certification or writes');


import {chartDraftReadback} from './finance-common-chart-demo-ui.mjs';
const source=Object.fromEntries(Object.entries(input).filter(([k])=>k!=='year'));
const receipt={...scope,ordinaryRevision:year.revision,status:'returned',source};
assert.equal(chartDraftReadback(year,receipt).needsRecheck,false);
assert.deepEqual(chartDraftReadback({...year,revision:year.revision+1},receipt),{review:null,needsRecheck:true});
assert.deepEqual(chartDraftReadback(year,{...receipt,source:{...source,budgetRows:[['salary','00001','grant',1000001,'synthetic allocation']]}}),{review:null,needsRecheck:true});
assert.throws(()=>chartDraftReadback(year,{...receipt,schoolId:'000000002'}));
assert.equal(receipt.status,'returned');
console.log('PASS returned chart receipt retained even when current budget preview is stale; never re-enable posting');
