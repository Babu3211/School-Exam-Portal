import {mountStockAndSalary} from './stock-salary-ui.mjs';
function uiTest(mount){
 const elements=new Map(),defaults={inventoryItem:"desk",inventoryKind:"opening",inventoryDate:"2083-04-01",inventoryQty:"",inventoryCost:"",inventoryCustodian:"room",inventoryApproval:"",inventoryRef:"",inventoryDescription:"",payrollStaff:"teacher",payrollBasic:"",payrollAllowance:"0",payrollTax:"0",payrollFund:"0",payrollOther:"0",payrollEmployer:"0",payrollRef:""};
 function el(id){if(!elements.has(id)){const child={disabled:false},e={value:defaults[id]??"",textContent:"",nodes:[],listeners:{},hidden:false,querySelector:()=>child,replaceChildren(...nodes){this.nodes=nodes},append(...nodes){this.nodes.push(...nodes)},addEventListener(k,fn){this.listeners[k]=fn},reset(){}};elements.set(id,e)}return elements.get(id)}
 const val=id=>el(id).value,fmt=p=>String(p/100),node=(tag,text)=>({tag,text}),table=(headers,rows)=>({headers,rows}),opts=(id,items)=>{el(id).value=items[0][0]},scope={schoolId:"000000000",fiscalYear:"2083/84"};
 const api=mount({scope,el,val,fmt,node,table,opts});let n=0;const ok=x=>{if(!x)throw Error("UI assertion "+(n+1));n++};
 const set=o=>Object.entries(o).forEach(([id,value])=>el(id).value=value);
 const submit=id=>el(id).listeners.submit({preventDefault(){}});
 set({inventoryQty:"5",inventoryRef:"o",inventoryDescription:"नमुना"});submit("inventoryForm");ok(el("inventoryReport").nodes[0].rows[0][3]===5);
 set({inventoryKind:"issue",inventoryDate:"2083-04-02",inventoryQty:"2",inventoryRef:"i"});submit("inventoryForm");ok(el("inventoryReport").nodes[0].rows[0][1]===3);ok(el("inventoryReport").nodes[0].rows[0][2]===2);ok(el("inventoryReport").nodes[0].rows[0][3]===5);
 set({inventoryQty:"9",inventoryRef:"bad"});submit("inventoryForm");ok(el("inventoryError").textContent.length>0);ok(el("inventoryReport").nodes[0].rows[0][1]===3);
 set({payrollBasic:"40000",payrollAllowance:"5000",payrollTax:"1000",payrollFund:"4000",payrollEmployer:"4000",payrollRef:"s"});submit("payrollForm");ok(el("payrollReport").nodes[1].rows[0][5]==="40000");ok(el("payrollReport").nodes[1].rows[0][7]==="49000");
 set({payrollRef:"s2"});submit("payrollForm");ok(el("payrollError").textContent.length>0);
 set({payrollMonth:"2083-05"});el("payrollMonth").listeners.change();ok(el("payrollReport").nodes[1].rows.length===1);
 api.reset();ok(el("inventoryReport").nodes[0].rows[0][3]===0);ok(el("payrollReport").nodes[1].rows.length===1);return n;
}
console.log('PASS '+uiTest(mountStockAndSalary)+' simulated UI assertions');
