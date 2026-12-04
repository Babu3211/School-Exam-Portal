import {previewTransactionImport,IMPORT_HEADERS} from './transaction-import-preview.mjs';
export function testImport(fn,headers){
 let n=0;const ok=x=>{if(!x)throw Error('assertion '+(n+1));n++};
 const scope={schoolId:'000000000',fiscalYear:'2083/84'},accounts=[['bank','बैंक','bank'],['grant','अनुदान','income'],['office','कार्यालय','expense']].map(([id,name,type])=>({schoolId:scope.schoolId,id,name,type,active:true}));
 const state={transactions:[],advanceEvents:[],depositEvents:[]},row=['2083/84','2083-04-01','आम्दानी','बैंक','अनुदान','500.25','r1','नमुना'];
 const run=(rows,over={})=>fn({...scope,accounts,state,cells:[headers,...rows],...over});
 const p=run([row]);ok(p.canImport);ok(p.rows[0].amountPaisa===50025);ok(p.rows[0].transaction.id==='demo-1');ok(state.transactions.length===0);ok(!p.postingAuthorized);
 ok(!run([row,row]).canImport);ok(run([row,row]).errors[0].rowNumber===3);
 ok(!run([[...row.slice(0,5),'1.999',...row.slice(6)]]).canImport);
 ok(!run([['2084/85',...row.slice(1)]]).canImport);
 ok(!run([[row[0],'2083-03-01',...row.slice(2)]]).canImport);
 ok(!run([[...row.slice(0,3),'अर्को बैंक',...row.slice(4)]]).canImport);
 ok(!run([[...row.slice(0,2),'खर्च',...row.slice(3)]]).canImport);
 ok(!run([row],{state:{...state,advanceEvents:[{id:'demo-1',reference:'r1'}]}}).canImport);
 ok(run([row],{state:{...state,depositEvents:[{id:'demo-2',reference:'old'}]}}).rows[0].transaction.id==='demo-3');
 ok(!run([row],{accounts:accounts.map(a=>({...a,schoolId:'000000001'}))}).canImport);
 ok(run([Array(8).fill(''),row]).rows[0].rowNumber===3);
 let rejected=false;try{run([row],{cells:[['wrong'],row]})}catch{rejected=true}ok(rejected);
 return n;
}
console.log('PASS '+testImport(previewTransactionImport,IMPORT_HEADERS)+' import assertions');
