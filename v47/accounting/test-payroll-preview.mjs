import {previewPayroll} from './payroll-preview.mjs';
function test(fn){
 let n=0;const ok=x=>{if(!x)throw Error("Assertion "+(n+1));n++},reject=f=>{let r=false;try{f()}catch{r=true}ok(r)};
 const schoolId="000000000",fiscalYear="2083/84",month="2083-04",s={schoolId,fiscalYear};
 const staff=["a","b"].map(id=>({schoolId,id,name:id,active:true}));
 const components=[["allow","earning"],["tax","deduction"],["fund","deduction"],["employer","employerContribution"]].map(([id,type])=>({...s,id,name:id,type,active:true}));
 const line=(componentId,amountPaisa)=>({componentId,amountPaisa});
 const e={...s,month,staffId:"a",reference:"draft-a",basicPaisa:4000000,lines:[line("allow",500000),line("tax",100000),line("fund",400000),line("employer",400000)]};
 const base={...s,month,staff,components,entries:[e]};
 const p=fn(base),r=p.rows[0];ok(r.grossPaisa===4500000);ok(r.deductionPaisa===500000);ok(r.netPaisa===4000000);ok(r.employerContributionPaisa===400000);ok(r.totalEmployerCostPaisa===4900000);ok(p.totals.netPaisa===4000000);ok(p.missingStaffIds[0]==="b");ok(!p.statutoryRatesVerified&&!p.paymentAuthorized&&!p.postingAuthorized&&!p.officialReport);
 const two=fn({...base,entries:[e,{...e,staffId:"b",reference:"draft-b"}]});ok(two.totals.grossPaisa===9000000);ok(two.missingStaffIds.length===0);ok(two.totals.totalEmployerCostPaisa===9800000);
 reject(()=>fn({...base,entries:[e,e]}));reject(()=>fn({...base,entries:[{...e,schoolId:"000000001"}]}));reject(()=>fn({...base,entries:[{...e,month:"2083-05"}]}));reject(()=>fn({...base,month:"2083-03"}));reject(()=>fn({...base,entries:[{...e,lines:[line("tax",5000000)]}]}));reject(()=>fn({...base,entries:[{...e,lines:[line("tax",-1)]}]}));reject(()=>fn({...base,entries:[{...e,lines:[line("tax",1),line("tax",1)]}]}));reject(()=>fn({...base,entries:[{...e,lines:[line("unknown",1)]}]}));reject(()=>fn({...base,entries:[{...e,basicPaisa:1.1}]}));reject(()=>fn({...base,components:[...components,components[0]]}));reject(()=>fn({...base,entries:[{...e,staffId:"missing"}]}));return n;
}
console.log('PASS '+test(previewPayroll)+' payroll assertions');
