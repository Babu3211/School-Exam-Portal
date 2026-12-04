import {previewSettingsChange,validFiscalYear} from './settings-preview.mjs';
function test(fn,fy){
 let n=0;const ok=x=>{if(!x)throw Error("assertion "+(n+1));n++};const reject=f=>{let e=false;try{f()}catch{e=true}ok(e)};
 const schoolId="000000000",fiscalYear="2083/84",scope={schoolId,fiscalYear},accounts=[{schoolId,id:"bank",name:"बैंक",type:"bank",active:true},{schoolId,id:"office",name:"कार्यालय खर्च",type:"expense",active:true}];
 const base={...scope,accounts,budgets:[],action:"add-account",accountType:"income",accountName:"पालिका अनुदान"};
 const a=fn(base);ok(a.accounts.length===3);ok(a.accounts[2].type==="income");ok(accounts.length===2);ok(!a.postingAuthorized);ok(fy("2083/84"));ok(fy("2099/00"));ok(!fy("2083/85"));ok(!fy("1999/00"));
 const b=fn({...base,action:"set-budget",accountId:"office",approvedPaisa:250000});ok(b.totalBudgetPaisa===250000);ok(b.budgets[0].fiscalYear===fiscalYear);
 const updated=fn({...base,budgets:b.budgets,action:"set-budget",accountId:"office",approvedPaisa:0});ok(updated.budgets.length===1);ok(updated.totalBudgetPaisa===0);
 reject(()=>fn({...base,accountName:"बैंक"}));reject(()=>fn({...base,accountType:"advance"}));reject(()=>fn({...base,accountName:"  नयाँ"}));reject(()=>fn({...base,accounts:[...accounts,{...accounts[0],schoolId:"000000001"}]}));reject(()=>fn({...base,action:"set-budget",accountId:"bank",approvedPaisa:100}));reject(()=>fn({...base,action:"set-budget",accountId:"office",approvedPaisa:-1}));reject(()=>fn({...base,action:"set-budget",accountId:"office",approvedPaisa:100,hasFinancialRecords:true}));reject(()=>fn({...base,fiscalYear:"2083/85"}));reject(()=>fn({...base,budgets:[{...scope,accountId:"office",approvedPaisa:1},{...scope,accountId:"office",approvedPaisa:2}]}));return n;
}
console.log('PASS '+test(previewSettingsChange,validFiscalYear)+' settings assertions');
