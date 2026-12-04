import assert from 'node:assert/strict';
import {initializeBoundedYear} from './finance-bounded-ordinary.mjs';
import {commonChartSetupTemplates,reviewCommonChartRows,reviewCommonChartFiles,COMMON_MAPPING_HEADERS,COMMON_BUDGET_HEADERS} from './finance-common-chart-review.mjs';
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
for(const x of templates.files){const bytes=new Uint8Array(await x.blob.arrayBuffer());assert.deepEqual([...bytes.slice(0,4)],[80,75,3,4]);assert.ok(x.filename.includes(scope.schoolId));}
assert.ok(!new TextDecoder().decode(await templates.files[0].blob.arrayBuffer()).includes('00001</t>'));assert.equal(templates.officialMappingVerified,false);
console.log('PASS school chart review templates and strict mapping/budget rows, cumulative available budget, unknown roles and invalid types refused; no code certification or writes');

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
 console.log('PASS real XLSX chart import round trip, exact headers, decimal/exponent/short codes and incomplete rows refused; review only');
}finally{delete globalThis.DOMParser;dom.window.close();}
