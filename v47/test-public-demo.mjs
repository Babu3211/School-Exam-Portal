import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const html=await readFile(new URL('./public-demo.html',import.meta.url),'utf8');
const code=await readFile(new URL('./public-demo.mjs',import.meta.url),'utf8');
assert.ok(html.includes("connect-src 'none'")&&html.includes("form-action 'none'"));
assert.deepEqual([...code.matchAll(/from '([^']+)'/g)].map(m=>m[1]),['./configured-percentage.mjs','./iemis-grade-preview.mjs']);
assert.doesNotMatch(code,/\b(fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|firebase|sendBeacon)\b/i);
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
 console.log('Public demo safety and sample workflows passed');
}finally{globalThis.setInterval=originalTimer;delete globalThis.Node;delete globalThis.document;delete globalThis.window}
