import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const html=await readFile(new URL('./public-demo.html',import.meta.url),'utf8');
const code=await readFile(new URL('./public-demo.mjs',import.meta.url),'utf8');
assert.ok(html.includes("connect-src 'none'")&&html.includes("form-action 'none'"));
assert.deepEqual([...code.matchAll(/from '([^']+)'/g)].map(m=>m[1]),['./configured-percentage.mjs','./iemis-grade-preview.mjs','./primary-assessment-percentage.mjs','./cdc-grade9-compulsory-math-practice.mjs','./accounting/payroll-preview.mjs','./accounting/voucher-draft.mjs']);
assert.ok(code.includes("import './iemis-importer-transfer.js';"));
assert.doesNotMatch(code,/\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\(/i);
assert.doesNotMatch(code,/\b(localStorage|sessionStorage|indexedDB|firebase)\b/i);
class N{
 constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.listeners={};this.value='';this.textContent=''}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(k,f){this.listeners[k]=f}
 get valueAsNumber(){return this.value===''?NaN:Number(this.value)}
 checkValidity(){return this.value!==''&&Number.isFinite(this.valueAsNumber)&&this.valueAsNumber>=Number(this.min)&&this.valueAsNumber<=Number(this.max)}
}
const ids=Object.fromEntries(['demoPanel','demoNav','status','demoRole','demoReset'].map(id=>[id,new N('div')]));
ids.demoRole.value='admin';
globalThis.Node=N;
globalThis.document={getElementById:id=>ids[id],createElement:tag=>new N(tag),addEventListener(){}};
globalThis.window={print(){}};
const originalTimer=globalThis.setInterval;
globalThis.setInterval=()=>0;
try{
 await import('./public-demo.mjs');
 const all=(n,tag)=>[...(n.tag===tag?[n]:[]),...n.children.flatMap(x=>all(x,tag))];
 const go=name=>all(ids.demoNav,'button').find(x=>x.textContent===name).listeners.click();
 const click=name=>all(ids.demoPanel,'button').find(x=>x.textContent===name).listeners.click();
 const role=v=>{ids.demoRole.value=v;ids.demoRole.listeners.change()};
 go('Marks Entry');const inputs=all(ids.demoPanel,'input');
 inputs[0].value='76';click('Save Demo Marks');assert.match(ids.status.textContent,/पूर्णाङ्क/);
 inputs[0].value='70';click('Save Demo Marks');assert.match(ids.status.textContent,/सुरक्षित/);
 go('Mark Ledger');assert.ok(all(ids.demoPanel,'td').some(x=>x.textContent==='92'));
 role('teacher');go('Marks Entry');assert.equal(all(ids.demoPanel,'select')[0].children.length,1);
 go('Attendance');all(ids.demoPanel,'select')[0].value='Absent';click('Save Demo Attendance');assert.match(ids.status.textContent,/सुरक्षित/);
 go('Attendance');assert.equal(all(ids.demoPanel,'select')[0].value,'Absent');
 role('viewer');assert.ok(!all(ids.demoNav,'button').some(x=>['Marks Entry','Attendance'].includes(x.textContent)));
 go('Grade Sheet');assert.ok(all(ids.demoPanel,'td').length>0);
 ids.demoReset.listeners.click();role('admin');go('Mark Ledger');assert.ok(all(ids.demoPanel,'td').some(x=>x.textContent==='86'));
 go('Attendance');assert.equal(all(ids.demoPanel,'select')[0].value,'Present');
 const nodes=n=>[n,...n.children.flatMap(nodes)];
 const contains=value=>nodes(ids.demoPanel).some(x=>String(x.textContent).includes(value));
 go('CDC Assessment');assert.ok(contains('75%'));
 all(ids.demoPanel,'select')[1].value='4';click('Save Demo Assessment');assert.ok(contains('87.5%'));
 go('Question Paper');click('Generate Practice Paper');assert.ok(contains('Full marks 6'));assert.ok(contains('TEACHER REVIEW REQUIRED'));
 go('IEMIS Importer');click('Fetch Sample SMSS Marks');assert.ok(contains('43.00'));assert.equal(all(ids.demoPanel,'table').length,1);
 click('Fetch Sample SMSS Marks');assert.equal(all(ids.demoPanel,'table').length,1);
 go('Online Result');assert.ok(contains('No sample results'));click('Publish Sample Result');assert.ok(contains('DEMO ONLY'));
 role('viewer');go('Online Result');assert.ok(contains('Demo Student 01'));assert.ok(!all(ids.demoPanel,'button').some(b=>b.textContent==='Publish Sample Result'));
 assert.ok(!all(ids.demoNav,'button').some(b=>['Salary','Accounting','CDC Assessment','Question Paper','IEMIS Importer'].includes(b.textContent)));
 role('admin');go('Salary');click('Calculate Demo Salary');assert.ok(contains('Net NPR 37100.00'));
 all(ids.demoPanel,'input')[4].value='999999';click('Calculate Demo Salary');assert.match(ids.status.textContent,/कट्टी/);
 go('Accounting');click('Preview Demo Voucher');assert.ok(contains('cash: Debit NPR 1500.00'));assert.ok(contains('income: Debit NPR 0.00 / Credit NPR 1500.00'));
 all(ids.demoPanel,'select')[0].value='expense';click('Preview Demo Voucher');assert.ok(contains('expense: Debit NPR 1500.00'));
 ids.demoReset.listeners.click();go('Online Result');assert.ok(contains('No sample results'));
 go('CDC Assessment');assert.ok(contains('75%'));
 console.log('Public demo safety and sample workflows passed');
}finally{globalThis.setInterval=originalTimer;delete globalThis.Node;delete globalThis.document;delete globalThis.window}
