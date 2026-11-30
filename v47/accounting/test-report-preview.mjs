import {reportPreview,reportExcelRows} from './report-preview.mjs';
function test(fn,excel){
 let n=0;const ok=x=>{if(!x)throw Error("assertion "+(n+1));n++};
 const entry={date:"2083-04-01",draftId:"d1",description:"=1+1",debitPaisa:12345,creditPaisa:0,balancePaisa:12345,receivedPaisa:12345,paidPaisa:0};
 const p={schoolId:"000000000",fiscalYear:"2083/84",asOf:"2083-04-30",previewOnly:true,postingAuthorized:false,officialReport:false,ledger:[{name:"बैंक",type:"bank",entries:[entry],openingDebitPaisa:0,openingCreditPaisa:0,closingDebitPaisa:12345,closingCreditPaisa:0},{name:"अनुदान",type:"income",entries:[{...entry,debitPaisa:0,creditPaisa:12345,balancePaisa:-12345}],openingDebitPaisa:0,openingCreditPaisa:0,closingDebitPaisa:0,closingCreditPaisa:12345}],cashBooks:[{name:"बैंक",openingPaisa:0,receivedPaisa:12345,paidPaisa:0,balancePaisa:12345,entries:[entry]}],budget:[{name:"खर्च",approvedPaisa:null,expensePaisa:0,remainingPaisa:null}],advances:{outstanding:[],advances:[]},deposits:{deposits:[]},trialBalance:{debitPaisa:12345,creditPaisa:12345},summary:{incomePaisa:12345,expensePaisa:0}};
 const reports=["voucher","cash","ledger","budget","advance","advanceLedger","deposit","depositLedger","trial","incomeExpense"];
 for(const key of reports){const r=fn(p,key),x=excel(r);ok(r.officialReport===false&&x.rows.every(row=>row.length===x.headers.length));}
 ok(fn(p,"cash").tables[0].rows[1][3]===123.45);ok(fn(p,"budget").tables[0].rows[0][1]===null);ok(fn(p,"ledger").tables[1].rows[1][5]===-123.45);ok(excel(fn(p,"voucher")).rows.some(row=>row.includes("=1+1")&&row.includes(123.45)));ok(fn(p,"trial").tables[0].rows.at(-1)[2]===123.45);ok(excel(fn(p,"advanceLedger")).rows[0].some(v=>typeof v==="string"&&v.includes("अहिले कुनै विवरण छैन।")));
 return n;
}
console.log('PASS '+test(reportPreview,reportExcelRows)+' report assertions');
