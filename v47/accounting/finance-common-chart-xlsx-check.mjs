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
