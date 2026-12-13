import {makeFinanceBackup,previewFinanceRestore} from './finance-backup-preview.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {simulateFinanceCommit} from './finance-storage-simulation.mjs';
export function testBackup(make,restore,paths,simulate){
 let n=0;const ok=x=>{if(!x)throw Error('assertion '+(n+1));n++},reject=f=>{let b=false;try{f()}catch{b=true}ok(b)};
 const schoolId='000000000',fiscalYear='2083/84',scope={schoolId,fiscalYear},p=paths(schoolId,fiscalYear),accounts=[['bank','bank'],['grant','income']].map(([id,type])=>({schoolId,id,name:id,type,active:true}));
 const year={...scope,status:'open',mode:'sandbox',revision:0,recordCount:0,asOf:'2083-04-30',accounts,parties:[],budgets:[],opening:[]};
 const docs=new Map([[p.school,{id:schoolId,active:true}],[p.year,year],[p.grants+'/maker-1',{schoolId,uid:'maker-1',role:'accountant',active:true}],[p.grants+'/head-1',{schoolId,uid:'head-1',role:'approver',active:true}],['schools/111111111/accounting_years/2083-84',{marker:'untouched'}]]);
 const source={type:'transaction',data:{...scope,id:'v1',date:'2083-04-01',kind:'income',reference:'r1',description:'नमुना',amount:'5000',cashAccountId:'bank',otherAccountId:'grant'}};
 const base={...scope,actorUid:'maker-1',documents:docs,serverTime:'2026-07-20T00:00:00.000Z',command:{action:'create',recordId:'v1',expectedRevision:0,expectedYearRevision:0,source}};
 const a=simulate(base),b=simulate({...base,documents:a.documents,command:{action:'submit',recordId:'v1',expectedRevision:1,expectedYearRevision:1}}),c=simulate({...base,documents:b.documents,actorUid:'head-1',command:{action:'approve',recordId:'v1',expectedRevision:2,expectedYearRevision:2}});
 const backup=make({...scope,documents:c.documents}),targetDocuments=new Map([['schools/111111111/accounting_years/2083-84',{marker:'untouched'}]]),input={...scope,backupText:backup,targetDocuments};
 const r=restore(input);ok(r.recordCount===1);ok(r.summary.incomePaisa===500000);ok(r.trialBalance.balanced);ok(!r.executionAllowed);ok(targetDocuments.size===1);ok(!backup.includes('111111111'));ok(!backup.includes('/accounting_members/'));ok(r.documentCount===6);
 reject(()=>restore({...input,schoolId:'111111111'}));reject(()=>restore({...input,fiscalYear:'2084/85'}));reject(()=>restore({...input,targetDocuments:c.documents}));
 const corrupt=fn=>{const x=JSON.parse(backup);fn(x.documents);return JSON.stringify(x)};
 reject(()=>restore({...input,backupText:corrupt(d=>d.push(d[0]))}));
 reject(()=>restore({...input,backupText:corrupt(d=>d.splice(d.findIndex(x=>x[0].includes('/references/')),1))}));
 reject(()=>restore({...input,backupText:corrupt(d=>d.find(x=>x[0].includes('/audit/'))[1].actorUid='other')}));
 reject(()=>restore({...input,backupText:corrupt(d=>d.push(['schools/111111111/accounting_years/2083-84',{...scope}]))}));
 reject(()=>restore({...input,backupText:corrupt(d=>d.find(x=>x[0]===p.year)[1].mode='production')}));
 reject(()=>restore({...input,backupText:'broken'}));ok(c.documents.get(p.records+'/v1').status==='approved');return n;
}
console.log('PASS '+testBackup(makeFinanceBackup,previewFinanceRestore,financeStoragePaths,simulateFinanceCommit)+' backup assertions');
