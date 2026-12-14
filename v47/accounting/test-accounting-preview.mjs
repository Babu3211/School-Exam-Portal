import {buildAccountingPreview} from './accounting-preview.mjs';
function runChecks(build){
 let count=0;const check=x=>{if(!x)throw Error("Assertion "+(count+1)+" failed");count++};const reject=f=>{let e=false;try{f()}catch{e=true}check(e)};
 const schoolId="000000000",fiscalYear="2083/84",scope={schoolId,fiscalYear};
 const accounts=[["bank","बैंक","bank"],["cash","नगद","cash"],["grant","अनुदान","income"],["salary","तलब","expense"],["capital","सञ्चित कोष","equity"]].map(([id,name,type])=>({id,name,type,schoolId,active:true}));
 const draft=(draftId,kind,p,date="2083-04-10")=>({...scope,draftId,kind,date,description:"परीक्षण",status:"draft",currency:"NPR",previewOnly:true,postingAuthorized:false,totalDebitPaisa:p,totalCreditPaisa:p,lines:[{accountId:kind==="income"?"bank":"salary",debitPaisa:p,creditPaisa:0},{accountId:kind==="income"?"grant":"bank",debitPaisa:0,creditPaisa:p}]});
 const income=draft("a","income",50000000),expense=draft("b","expense",20000000,"2083-04-11");
 const base={...scope,accounts,vouchers:[expense,income],budgets:[{...scope,accountId:"salary",approvedPaisa:30000000}]};
 const p=build(base);
 check(p.summary.incomePaisa===50000000);check(p.summary.expensePaisa===20000000);check(p.summary.cashBankPaisa===30000000);check(p.cashBooks[0].entries[0].draftId==="a");check(p.cashBooks[0].entries[1].balancePaisa===30000000);
 check(p.trialBalance.debitPaisa===50000000);check(p.trialBalance.creditPaisa===50000000);check(p.budget[0].remainingPaisa===10000000);check(p.budget[0].status==="within-budget");check(p.warnings.length===0);check(p.officialReport===false&&p.postingAuthorized===false);
 const withOpening=build({...base,opening:[{...scope,accountId:"bank",debitPaisa:100000,creditPaisa:0},{...scope,accountId:"capital",debitPaisa:0,creditPaisa:100000}]});
 check(withOpening.summary.cashBankPaisa===30100000);check(withOpening.trialBalance.debitPaisa===50100000);
 const negative=build({...base,vouchers:[expense],budgets:[]});check(negative.warnings.some(w=>w.code==="negative-cash-bank"));check(negative.warnings.some(w=>w.code==="not-configured"));check(negative.budget[0].remainingPaisa===null);
 const over=build({...base,budgets:[{...scope,accountId:"salary",approvedPaisa:100}]});check(over.budget[0].remainingPaisa===-19999900);check(over.warnings.some(w=>w.code==="over-budget"));
 reject(()=>build({...base,vouchers:[income,income]}));reject(()=>build({...base,vouchers:[{...income,schoolId:"000000001"}]}));reject(()=>build({...base,vouchers:[{...income,fiscalYear:"2082/83"}]}));reject(()=>build({...base,vouchers:[{...income,date:"2083-03-30"}]}));reject(()=>build({...base,vouchers:[{...income,postingAuthorized:true}]}));reject(()=>build({...base,vouchers:[{...income,totalCreditPaisa:1}]}));reject(()=>build({...base,vouchers:[{...income,lines:[income.lines[0],{...income.lines[1],accountId:"salary"}]}]}));reject(()=>build({...base,accounts:[...accounts,accounts[0]]}));reject(()=>build({...base,opening:[{...scope,accountId:"bank",debitPaisa:1,creditPaisa:0}]}));reject(()=>build({...base,budgets:[{...scope,accountId:"grant",approvedPaisa:1}]}));reject(()=>build({...base,budgets:[{...scope,accountId:"salary",approvedPaisa:-1}]}));reject(()=>build({...base,vouchers:[draft("x","income",Number.MAX_SAFE_INTEGER),income]}));
 return count;
}
console.log('PASS '+runChecks(buildAccountingPreview)+' draft report assertions');
