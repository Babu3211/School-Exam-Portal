import {financeStoragePaths,planFinanceReview} from './finance-storage-plan.mjs';
export function testPlan(paths,plan){
 let n=0;const ok=x=>{if(!x)throw Error('assertion '+(n+1));n++},reject=f=>{let b=false;try{f()}catch{b=true}ok(b)};
 const schoolId='300160003',fiscalYear='2083/84',scope={schoolId,fiscalYear},school={id:schoolId,active:true},actorUid='maker-1',grant={schoolId,uid:actorUid,role:'accountant',active:true};
 const accounts=[['bank','bank'],['grant','income']].map(([id,type])=>({schoolId,id,name:id,type,active:true}));
 const year={...scope,status:'open',mode:'sandbox',revision:0,recordCount:0,asOf:'2083-04-30',accounts,parties:[],budgets:[],opening:[]};
 const source={type:'transaction',data:{...scope,id:'v1',date:'2083-04-01',kind:'income',reference:'receipt/01',description:'अनुदान',amount:'5000',cashAccountId:'bank',otherAccountId:'grant'}};
 const command={action:'create',recordId:'v1',expectedRevision:0,expectedYearRevision:0,source};
 const base={...scope,actorUid,school,grant,year,records:[],command,serverTime:'2026-07-20T00:00:00.000Z'};
 const p=plan(base);ok(p.changes.length===4);ok(p.changes[0].path===paths(schoolId,fiscalYear).records+'/v1');ok(p.changes[1].path.endsWith('ref-receipt%2F01'));ok(p.changes[2].data.actorUid===actorUid);ok(p.changes[3].data.revision===1);ok(!p.executionAllowed);ok(!p.postingAuthorized);ok(p.approvedProjection.summary.incomePaisa===0);ok(year.revision===0);
 const y1={...year,revision:1,recordCount:1},s=plan({...base,year:y1,records:[p.record],command:{action:'submit',recordId:'v1',expectedRevision:1,expectedYearRevision:1}});ok(s.record.status==='submitted');ok(s.changes.length===3);ok(s.approvedProjection.summary.incomePaisa===0);
 const y2={...y1,revision:2},approve={...base,actorUid:'head-1',grant:{...grant,uid:'head-1',role:'approver'},year:y2,records:[s.record],command:{action:'approve',recordId:'v1',expectedRevision:2,expectedYearRevision:2}};
 const a=plan(approve);ok(a.record.status==='approved');ok(a.approvedProjection.summary.incomePaisa===500000);ok(a.changes[1].data.previousStatus==='submitted');ok(a.changes[1].data.nextStatus==='approved');ok(!a.executionAllowed);
 const edit=plan({...base,year:y1,records:[p.record],command:{...command,action:'edit',expectedRevision:1,expectedYearRevision:1,source:{...source,data:{...source.data,reference:'receipt/02'}}}});ok(edit.changes.some(c=>c.op==='delete-reference'));ok(edit.changes.some(c=>c.path.endsWith('ref-receipt%2F02')));
 reject(()=>plan({...base,school:{...school,active:false}}));reject(()=>plan({...base,grant:{...grant,schoolId:'300160004'}}));reject(()=>plan({...base,grant:{...grant,role:'auditor'}}));reject(()=>plan({...base,year:{...year,mode:'production'}}));reject(()=>plan({...base,year:{...year,status:'closed'}}));reject(()=>plan({...base,year:{...year,recordCount:1}}));reject(()=>plan({...base,command:{...command,expectedYearRevision:5}}));reject(()=>plan({...approve,actorUid,grant:{...grant,role:'approver'}}));reject(()=>plan({...base,year:y1,records:[p.record],command:{...command,recordId:'v2',expectedYearRevision:1,source:{...source,data:{...source.data,id:'v2'}}}}));reject(()=>paths('bad',fiscalYear));reject(()=>paths(schoolId,'2083/85'));
 for(const patch of [{amount:'0'},{amount:'-1'},{amount:'1.123'},{otherAccountId:'bank'},{date:'2082-04-01'},{date:'2083-05-01'},{kind:'invalid'}]){
  reject(()=>plan({...base,command:{...command,source:{...source,data:{...source.data,...patch}}}}));
 }
 reject(()=>plan({...base,year:y1,records:[p.record],command:{...command,action:'edit',expectedRevision:1,expectedYearRevision:1,source:{...source,data:{...source.data,amount:'invalid'}}}}));
 return n;
}
console.log('PASS '+testPlan(financeStoragePaths,planFinanceReview)+' storage planning assertions');
