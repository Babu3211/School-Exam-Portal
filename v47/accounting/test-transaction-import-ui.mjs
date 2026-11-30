import {mountTransactionImport} from './transaction-import-ui.mjs';
import {IMPORT_HEADERS} from './transaction-import-preview.mjs';
globalThis.window={confirm:()=>true};
async function uiTest(mount,headers){
 const scope={schoolId:'000000000',fiscalYear:'2083/84'},accounts=[{schoolId:scope.schoolId,id:'bank',name:'बैंक',type:'bank',active:true},{schoolId:scope.schoolId,id:'grant',name:'अनुदान',type:'income',active:true}];
 let state={transactions:[],advanceEvents:[],depositEvents:[]},cells=[headers,['2083/84','2083-04-01','आम्दानी','बैंक','अनुदान','100.25','r1','नमुना']],commits=0,allow=true,downloads=[];
 const file={name:'sample.xlsx'},elements=new Map();
 function el(id){if(!elements.has(id))elements.set(id,{value:'',files:id==='importFile'?[file]:undefined,textContent:'',disabled:false,children:[],listeners:{},addEventListener(k,f){this.listeners[k]=f},replaceChildren(...x){this.children=x},append(...x){this.children.push(...x)}});return elements.get(id)}
 const node=(tag,text)=>({tag,text}),table=(headers,rows)=>({headers,rows}),fmt=p=>String(p/100);
 const ui=mount({scope,accounts,el,node,table,fmt,download:(...args)=>downloads.push(args),getState:()=>state,calculate:()=>{},commit:next=>{state=next;commits++},canApply:()=>allow,readFile:async()=>cells});
 const click=id=>el(id).listeners.click();
 let n=0;const ok=x=>{if(!x)throw Error('assertion '+(n+1));n++};
 click('importTemplate');ok(downloads[0][0].length===8);ok(downloads[0][1].length===0);
 click('importAccounts');ok(downloads[1][1].length===2);
 await click('importCheck');ok(!el('importApply').disabled);ok(commits===0);
 allow=false;click('importApply');ok(commits===0);allow=true;
 click('importApply');ok(commits===1);ok(state.transactions[0].reference==='r1');ok(el('importApply').disabled);
 await click('importCheck');ok(el('importApply').disabled);ok(commits===1);
 cells=[headers,['2083/84','2083-04-02','आम्दानी','बैंक','अनुदान','10','r2','नमुना']];
 await click('importCheck');ok(!el('importApply').disabled);accounts.push({schoolId:scope.schoolId,id:'cash',name:'नगद',type:'cash',active:true});click('importApply');ok(commits===1);ok(el('importApply').disabled);
 await click('importCheck');ok(!el('importApply').disabled);el('importFile').listeners.change();click('importApply');ok(commits===1);
 ui.reset();ok(el('importApply').disabled);
 return n;
}
console.log('PASS '+await uiTest(mountTransactionImport,IMPORT_HEADERS)+' simulated import UI assertions');
