import {mountBankReconciliation} from './bank-reconciliation-ui.mjs';
import {mountStockAndSalary} from './stock-salary-ui.mjs';
globalThis.window={confirm:()=>true,print:()=>{}};
function uiTest(mountBank,mountStock){
 const defaults={bankBasis:"approved",bankAccount:"bank",bankKind:"depositInTransit",inventoryItem:"desk",inventoryKind:"opening",inventoryDate:"2083-04-01",inventoryCustodian:"room",payrollStaff:"teacher",payrollAllowance:"0",payrollTax:"0",payrollFund:"0",payrollOther:"0",payrollEmployer:"0"};
 const elements=new Map(),downloads=[];
 function make(){return {value:"",textContent:"",hidden:false,disabled:false,children:[],listeners:{},append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},addEventListener(k,f){this.listeners[k]=f},querySelector(){return this._child??=make()},reset(){}}}
 function el(id){if(!elements.has(id)){const e=make();e.value=defaults[id]??"";elements.set(id,e)}return elements.get(id)}
 const val=id=>el(id).value,fmt=p=>String(p/100),node=(tag,text)=>({tag,text}),table=(headers,rows)=>({headers,rows}),opts=(id,items)=>{if(!items.some(x=>x[0]===el(id).value))el(id).value=items[0]?.[0]??""},scope={schoolId:"000000000",fiscalYear:"2083/84"};
 const download=(headers,rows,sheet,slug)=>{if(rows.some(r=>r.length!==headers.length))throw Error("columns "+slug);downloads.push({headers,rows,sheet,slug})};
 const accounts=[{schoolId:scope.schoolId,id:"bank",name:"बैंक",type:"bank",active:true}];let balance=5000000;
 const getProjection=()=>({asOf:"2083-04-30",cashBooks:[{accountId:"bank",balancePaisa:balance,entries:[]}]});
 const bank=mountBank({scope,accounts,el,val,fmt,node,table,opts,getProjection,download}),stock=mountStock({scope,el,val,fmt,node,table,opts,download});
 const set=o=>Object.entries(o).forEach(([k,v])=>el(k).value=v),submit=id=>el(id).listeners.submit({preventDefault(){}}),click=id=>el(id).listeners.click();
 let n=0;const ok=x=>{if(!x)throw Error("assertion "+(n+1));n++};
 bank.refresh();ok(el("bankBook").textContent==="रु. 50000");ok(el("bankExcel").disabled);
 set({bankStatement:"48000",bankDate:"2083-04-29",bankRef:"r1",bankDescription:"जम्मा हुन बाँकी",bankAmount:"2000"});submit("bankItemForm");ok(el("bankResult").children[0].rows.at(-1)[1]==="0");ok(!el("bankExcel").disabled);click("bankExcel");ok(downloads.at(-1).rows.some(r=>r.at(-1)===2000));ok(downloads.at(-1).slug==="bank-reconciliation");
 set({bankRef:"r1",bankDescription:"दोहोरिएको",bankAmount:"1"});submit("bankItemForm");ok(el("bankMessage").textContent.length>0);click("bankCalculate");ok(el("bankResult").children[0].rows.at(-1)[1]==="0");
 balance=5100000;bank.refresh();ok(el("bankStatement").value==="");ok(el("bankItems").children[0].rows.length===0);ok(el("bankExcel").disabled);
 set({inventoryQty:"5",inventoryRef:"o",inventoryDescription:"नमुना"});submit("inventoryForm");set({inventoryKind:"issue",inventoryDate:"2083-04-02",inventoryQty:"2",inventoryRef:"i"});submit("inventoryForm");click("inventoryExcel");ok(downloads.at(-1).slug==="inventory");ok(downloads.at(-1).rows.some(r=>r[3]==="सारांश"&&r[13]===5&&r[12]===2));ok(downloads.at(-1).rows.some(r=>r[3]==="जिम्मा"&&r[10]===2));
 set({payrollBasic:"40000",payrollAllowance:"5000",payrollTax:"1000",payrollFund:"4000",payrollEmployer:"4000",payrollRef:"s"});submit("payrollForm");click("payrollExcel");ok(downloads.at(-1).slug==="payroll-2083-04");ok(downloads.at(-1).rows.some(r=>r[4]==="सारांश"&&r[10]===40000&&r[12]===49000));ok(downloads.at(-1).rows.some(r=>r[4]==="शीर्षक"&&r[13]===1000));stock.reset();bank.reset();ok(el("bankExcel").disabled);return n;
}
console.log('PASS '+uiTest(mountBankReconciliation,mountStockAndSalary)+' simulated UI/export assertions');
