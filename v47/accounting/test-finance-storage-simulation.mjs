import {simulateFinanceCommit} from './finance-storage-simulation.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
function test(simulate,paths){
 let n=0;const ok=x=>{if(!x)throw Error('assertion '+(n+1));n++},reject=f=>{let b=false;try{f()}catch{b=true}ok(b)};
 const schoolId='000000000',fiscalYear='2083/84',scope={schoolId,fiscalYear},p=paths(schoolId,fiscalYear);
 const accounts=[['bank','bank'],['grant','income']].map(([id,type])=>({schoolId,id,name:id,type,active:true}));
 const year={...scope,status:'open',mode:'sandbox',revision:0,recordCount:0,asOf:'2083-04-30',accounts,parties:[],budgets:[],opening:[]};
 const docs=new Map([[p.school,{id:schoolId,active:true}],[p.year,year],[p.grants+'/maker-1',{schoolId,uid:'maker-1',role:'accountant',active:true}],[p.grants+'/head-1',{schoolId,uid:'head-1',role:'approver',active:true}],['schools/111111111/accounting_years/2083-84',{marker:'untouched'}]]);
 const source={type:'transaction',data:{...scope,id:'v1',date:'2083-04-01',kind:'income',reference:'r1',description:'नमुना',amount:'5000',cashAccountId:'bank',otherAccountId:'grant'}};
 const base={...scope,actorUid:'maker-1',documents:docs,serverTime:'2026-07-20T00:00:00.000Z',command:{action:'create',recordId:'v1',expectedRevision:0,expectedYearRevision:0,source}};
 const a=simulate(base);ok(docs.size===5);ok(a.documents.size===8);ok(a.documents.get(p.year).revision===1);ok(a.documents.get(p.year).recordCount===1);ok(a.documents.get(p.references+'/ref-r1').recordId==='v1');ok(a.documents.get(p.audit+'/v1-r1').data===undefined);ok(a.documents.get(p.audit+'/v1-r1').actorUid==='maker-1');ok(!a.executionAllowed);
 reject(()=>simulate({...base,documents:a.documents}));ok(a.documents.get(p.year).revision===1);
 const changed=simulate({...base,documents:a.documents,command:{...base.command,action:'edit',expectedRevision:1,expectedYearRevision:1,source:{...source,data:{...source.data,reference:'r2'}}}});ok(!changed.documents.has(p.references+'/ref-r1'));ok(changed.documents.has(p.references+'/ref-r2'));ok(a.documents.has(p.references+'/ref-r1'));ok(changed.documents.has(p.audit+'/v1-r1'));ok(changed.documents.has(p.audit+'/v1-r2'));
 const b=simulate({...base,documents:changed.documents,command:{action:'submit',recordId:'v1',expectedRevision:2,expectedYearRevision:2}});ok(b.record.status==='submitted');ok(b.approvedProjection.summary.incomePaisa===0);
 const approval={...base,documents:b.documents,actorUid:'head-1',command:{action:'approve',recordId:'v1',expectedRevision:3,expectedYearRevision:3}};
 const broken=new Map(b.documents);broken.set(p.audit+'/v1-r4',{collision:true});
 reject(()=>simulate({...approval,documents:broken}));ok(broken.get(p.year).revision===3);ok(broken.get(p.records+'/v1').status==='submitted');
 const c=simulate(approval);ok(c.record.status==='approved');ok(c.approvedProjection.summary.incomePaisa===500000);ok(c.documents.get(p.year).revision===4);ok(c.documents.get('schools/111111111/accounting_years/2083-84').marker==='untouched');
 const missing=new Map(b.documents);missing.delete(p.references+'/ref-r2');reject(()=>simulate({...approval,documents:missing}));
 reject(()=>simulate({...approval,actorUid:'unknown-user'}));ok(b.documents.get(p.year).revision===3);
 return n;
}
console.log('PASS '+test(simulateFinanceCommit,financeStoragePaths)+' in-memory atomicity assertions');
