import {previewYearRollover} from './finance-year-rollover-preview.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {simulateFinanceCommit} from './finance-storage-simulation.mjs';
export function testRollover(roll,paths,simulate){
 let n=0;const ok=x=>{if(!x)throw Error('assertion '+(n+1));n++},reject=f=>{let b=false;try{f()}catch{b=true}ok(b)};
 const schoolId='000000000',fiscalYear='2083/84',scope={schoolId,fiscalYear},p=paths(schoolId,fiscalYear);
 const accounts=[['bank','bank'],['grant','income'],['expense','expense'],['fund','equity'],['advance','advance']].map(([id,type])=>({schoolId,id,name:id,type,active:true}));
 const year={...scope,status:'open',mode:'sandbox',revision:0,recordCount:0,asOf:'2084-03-30',accounts,parties:[{schoolId,id:'p1',name:'नमुना',type:'staff',active:true}],budgets:[{...scope,accountId:'expense',approvedPaisa:1000000}],opening:[]};
 let docs=new Map([[p.school,{id:schoolId,active:true}],[p.year,year],[p.grants+'/maker-1',{schoolId,uid:'maker-1',role:'accountant',active:true}],[p.grants+'/head-1',{schoolId,uid:'head-1',role:'approver',active:true}]]);
 const snapshot=d=>new Map([...d].filter(([path])=>path===p.year||path.startsWith(p.year+'/')));
 const cmd=(d,actorUid,command)=>simulate({...scope,documents:d,actorUid,command,serverTime:'2026-07-20T00:00:00.000Z'}).documents;
 const add=(d,source,rev)=>{const id=source.data.id;let a=cmd(d,'maker-1',{action:'create',recordId:id,expectedRevision:0,expectedYearRevision:rev,source});a=cmd(a,'maker-1',{action:'submit',recordId:id,expectedRevision:1,expectedYearRevision:rev+1});return cmd(a,'head-1',{action:'approve',recordId:id,expectedRevision:2,expectedYearRevision:rev+2});};
 const income={type:'transaction',data:{...scope,id:'i',date:'2083-04-01',kind:'income',reference:'i1',description:'अनुदान',amount:'5000',cashAccountId:'bank',otherAccountId:'grant'}};
 const expense={type:'transaction',data:{...income.data,id:'e',kind:'expense',reference:'e1',amount:'2000',otherAccountId:'expense'}};
 docs=add(docs,income,0);docs=add(docs,expense,3);
 const base={...scope,documents:snapshot(docs),expectedRevision:6,equityAccountId:'fund',targetDocuments:new Map()};
 const r=roll(base);ok(r.nextFiscalYear==='2084/85');ok(r.surplusPaisa===300000);ok(r.openingCashBankPaisa===300000);ok(r.opening.length===2);ok(r.opening.find(a=>a.accountId==='bank').debitPaisa===300000);ok(r.opening.find(a=>a.accountId==='fund').creditPaisa===300000);ok(r.openingTrialBalance.balanced);ok(r.openingTrialBalance.debitPaisa===300000);ok(!r.executionAllowed);ok(r.newBudgetRequired);ok(docs.get(p.year).status==='open');ok(!docs.has(paths(schoolId,'2084/85').year));
 reject(()=>roll({...base,expectedRevision:5}));reject(()=>roll({...base,equityAccountId:'bank'}));reject(()=>roll({...base,targetDocuments:new Map([[paths(schoolId,'2084/85').year,{}]])}));
 const early=new Map(base.documents);early.set(p.year,{...early.get(p.year),asOf:'2083-12-30'});reject(()=>roll({...base,documents:early}));
 const pending=cmd(docs,'maker-1',{action:'create',recordId:'p',expectedRevision:0,expectedYearRevision:6,source:{...income,data:{...income.data,id:'p',reference:'p1'}}});reject(()=>roll({...base,documents:snapshot(pending),expectedRevision:7}));
 const adv={type:'advance',data:{...scope,id:'a',date:'2083-04-03',kind:'issue',reference:'a1',description:'पेश्की',partyId:'p1',advanceAccountId:'advance',expenseAccountId:'expense',cashAccountId:'bank',amountPaisa:10000}};
 const outstanding=add(docs,adv,6);reject(()=>roll({...base,documents:snapshot(outstanding),expectedRevision:9}));
 return n;
}
console.log('PASS '+testRollover(previewYearRollover,financeStoragePaths,simulateFinanceCommit)+' year rollover assertions');
