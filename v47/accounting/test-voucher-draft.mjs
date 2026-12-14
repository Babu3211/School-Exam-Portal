import {amountToPaisa,createVoucherDraft} from './voucher-draft.mjs';
function runChecks(){
 let count=0;
 const check=(condition)=>{if(!condition)throw Error("Assertion failed");count++};
 const reject=(fn)=>{let rejected=false;try{fn()}catch{rejected=true}check(rejected)};
 const schoolId="300160003";
 const accounts=[{id:"bank",schoolId,type:"bank",active:true},{id:"grant",schoolId,type:"income",active:true},{id:"salary",schoolId,type:"expense",active:true}];
 const base={schoolId,fiscalYear:"2083/84",date:"2083-05-10",kind:"income",description:"परीक्षण अनुदान",amount:"500000.25",cashAccountId:"bank",otherAccountId:"grant",accounts};
 const income=createVoucherDraft(base);
 check(income.lines[0].accountId==="bank");check(income.lines[1].accountId==="grant");check(income.totalDebitPaisa===50000025);check(income.totalDebitPaisa===income.totalCreditPaisa);check(income.postingAuthorized===false);
 const expense=createVoucherDraft({...base,kind:"expense",otherAccountId:"salary",amount:"200000"});
 check(expense.lines[0].accountId==="salary");check(expense.lines[1].accountId==="bank");check(expense.totalDebitPaisa===20000000);
 reject(()=>createVoucherDraft({...base,schoolId:"300160004"}));reject(()=>createVoucherDraft({...base,otherAccountId:"salary"}));reject(()=>createVoucherDraft({...base,amount:"0"}));reject(()=>createVoucherDraft({...base,amount:"1.001"}));reject(()=>createVoucherDraft({...base,amount:"-1"}));reject(()=>createVoucherDraft({...base,accounts:[...accounts,{...accounts[0]}]}));reject(()=>createVoucherDraft({...base,fiscalYear:"2083/85"}));reject(()=>createVoucherDraft({...base,description:" "}));reject(()=>createVoucherDraft({...base,accounts:accounts.map(a=>({...a,active:false}))}));
 return count;
}
console.log('PASS '+runChecks()+' isolated accounting draft assertions');
