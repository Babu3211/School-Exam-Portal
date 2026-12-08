import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
const code=readFileSync('mobile-iemis-connector/native-fill-candidate.js','utf8');
const apply=vm.runInNewContext(code+';applyReviewedNativeMarks');
function fixture(){
 const dom=new JSDOM('<form><input id="score" type="number" max="10"><input id="pick" type="checkbox"><button type="submit">Save</button></form>');
 const d=dom.window.document,i=d.querySelector('#score'),pick=d.querySelector('#pick');
 let saves=0;d.querySelector('form').onsubmit=e=>{e.preventDefault();saves++;};
 const context={schoolCode:'12345',year:'2083',className:'6',term:'First Term',section:'All'};
 const readForm=()=>{const row=[{},{},{},{},{input:i,value:i.value,max:10,readonly:false,disabled:i.disabled,unavailable:false}];row.selection=pick;return {mode:'marks',route:'/result-processing/result-entry',context,columns:[{subject:'English',label:'Term Examination(10)'}],rows:[[1,'Fictional Student','123','',i.value]],cells:[row]};};
 const fingerprint=g=>JSON.stringify([g.context,g.rows,g.cells[0][4].disabled]);
 const reviewed={students:1,changes:[{row:0,column:4,before:'',value:7,kind:'term',subject:'English'}],conversions:[]};
 const setValue=(e,v)=>{if(e.type==='checkbox')e.checked=v;else e.value=v;e.dispatchEvent(new dom.window.Event('input',{bubbles:true}));};
 const args={readForm,fingerprint,makePlan:()=>reviewed,source:{},reviewed,stamp:fingerprint(readForm()),overwrite:false,setValue,frame:async()=>{},stillCurrent:()=>true};
 return {i,pick,context,args,saves:()=>saves};
}
let f=fixture();let result=await apply(f.args);assert.equal(result.changes,1);assert.equal(f.i.value,'7');assert(f.pick.checked);assert.equal(f.saves(),0);
f=fixture();f.i.value='5';await assert.rejects(apply(f.args),/Preview/);assert.equal(f.i.value,'5');assert(!f.pick.checked);
f=fixture();f.args.makePlan=()=>({...f.args.reviewed,changes:[{...f.args.reviewed.changes[0],value:8}]});await assert.rejects(apply(f.args),/Preview/);assert.equal(f.i.value,'');
f=fixture();f.i.disabled=true;await assert.rejects(apply(f.args));assert.equal(f.i.value,'');
f=fixture();f.args.frame=async()=>{f.context.className='7';};await assert.rejects(apply(f.args),/Save/);assert.equal(f.i.value,'');assert(!f.pick.checked);assert.equal(f.saves(),0);
f=fixture();f.args.setValue=(e,v)=>{if(e.type==='checkbox')throw Error('selection rejected');else e.value=v;};await assert.rejects(apply(f.args),/Save/);assert.equal(f.i.value,'');assert.equal(f.saves(),0);
f=fixture();f.args.stillCurrent=()=>false;await assert.rejects(apply(f.args));assert.equal(f.i.value,'');
// A preselected student must still be selected when Fill completes.
f=fixture();f.pick.checked=true;f.args.stamp=f.args.fingerprint(f.args.readForm());
f.args.frame=async()=>{f.pick.checked=false;};
await assert.rejects(apply(f.args),/Save/);assert.equal(f.i.value,'');assert.equal(f.saves(),0);
// A preselected student must remain editable and attached to the same form.
f=fixture();f.pick.checked=true;f.args.frame=async()=>{f.pick.disabled=true;};
await assert.rejects(apply(f.args),/Save/);assert.equal(f.i.value,'');assert.equal(f.saves(),0);
f=fixture();f.pick.checked=true;f.args.frame=async()=>{f.pick.remove();};
await assert.rejects(apply(f.args),/Save/);assert.equal(f.i.value,'');assert.equal(f.saves(),0);
// Valid preselection remains untouched.
f=fixture();f.pick.checked=true;result=await apply(f.args);assert.equal(result.changes,1);assert(f.pick.checked);assert.equal(f.saves(),0);
console.log('PASS synthetic native Fill, stale scope, rollback, preselected row integrity and zero Save submissions.');
