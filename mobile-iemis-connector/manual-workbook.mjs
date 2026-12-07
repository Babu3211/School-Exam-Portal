// Explicit offline workbook review, NOT an authenticated IEMIS connection.
// Accept only the existing two-sheet SMSS/IEMIS sample format. No form writes.
import {validateTarget} from '../iemis-inline-importer.js';
import {registrationIds,requestFor,sourceGrid} from './preview.mjs';
export async function reviewWorkbook({T,workbook,examTerm,readSaved,verifyScope,guard=()=>{},replaceExisting=false}){
 guard();
 const mode=/^attendance\b/i.test(workbook?.context?.term||'')?'attendance':/^Class 5 Final\b/i.test(workbook?.context?.term||'')?'class5':'marks';
 if(!Array.isArray(workbook?.columns)||!Array.isArray(workbook?.rows))throw Error('SMSS/IEMIS Context र Marks workbook चाहिन्छ।');
 const columns=workbook.columns.map(c=>({subject:c.subject,label:c.label}));
 const rows=workbook.rows.map(row=>row.map((value,i)=>{
  if(i<4||T.componentKey(columns[i-4]?.label)!=='absent'||T.clean(value)==='N/A')return value;
  const v=T.clean(value);
  if(!v||/^(false|no|0)$/i.test(v))return false;
  if(/^(true|yes|1)$/i.test(v))return true;
  throw Error('IsAbsent मा TRUE वा FALSE चाहिन्छ।');
 }));
 for(const c of columns){
  const kind=T.componentKey(c.label),max=T.maximum(c.label);
  if((mode==='attendance'||T.scalableComponent(kind,mode))&&!(max>0))throw Error('Excel heading मा प्रमाणित पूर्णाङ्क आवश्यक छ: '+c.label);
 }
 const cells=rows.map(row=>row.map((value,i)=>({value,readonly:i<4||T.componentKey(columns[i-4]?.label)==='full',disabled:false,unavailable:T.clean(value)==='N/A',max:i<4?null:T.maximum(columns[i-4]?.label)})));
 const target=validateTarget(T,{mode,context:workbook.context,columns,rows,cells});
 const targetIds=registrationIds(target.rows,'Excel');
 const request=requestFor(target,examTerm);
 if(await verifyScope(request.context)!==true)throw Error('SMSS विद्यालय/वर्ष मिलेन।');
 guard();
 const reply=await readSaved(request);guard();
 const source=sourceGrid(reply,request,targetIds);
 const plan=T.makePlan(source,target,replaceExisting===true,{autoConvert:'labeled',allowUnchanged:true});
 const output=target.rows.map(row=>[...row]);
 for(const change of plan.changes){
  output[change.row][change.column]=change.value;
  if(change.kind==='count'){
   const full=target.columns.find(c=>T.subjectKey(c.subject)===T.subjectKey(change.subject)&&T.componentKey(c.label)==='full');
   if(full&&!target.cells[change.row][full.index].unavailable)output[change.row][full.index]=change.value*4;
  }
 }
 guard();
 return {grid:{context:target.context,columns:target.columns,rows:output},changes:plan.changes,conversions:plan.conversions,matchedStudents:plan.students,manualOnly:true,canWrite:false};
}
export function mountManualWorkbook(root,{T,authorized,session,readSaved,verifyScope,excel}){
 if(!root||!authorized())return ()=>{};
 const owner=session(),d=root.ownerDocument;
 const create=(tag,text='')=>{const e=d.createElement(tag);e.textContent=text;return e;};
 const panel=create('section');panel.className='panel';panel.style.cssText='min-width:0;max-width:100%;overflow-wrap:anywhere;';
 panel.append(create('h3','Mobile Excel Review'),create('p','SMSS/IEMIS Sample Excel बाट सुरक्षित प्रतिलिपिमा Review गर्नुहोस्। यो प्रत्यक्ष IEMIS Connect वा Save होइन।'));
 const file=create('input');file.type='file';file.accept='.xlsx';file.setAttribute('aria-label','SMSS/IEMIS Sample Excel');
 const term=create('select');term.setAttribute('aria-label','Attendance Term');for(const [v,l] of [['','Read Term from Excel'],['first','First Term'],['second','Second Term'],['third','Third Term'],['final','Final Term']]){const o=create('option',l);o.value=v;term.append(o);}
 const replace=create('input');replace.type='checkbox';const label=create('label',' Replace existing worksheet values only');label.prepend(replace);
 const btn=t=>{const e=create('button',t);e.type='button';e.className='btn';e.style.minHeight='44px';return e;};
 const review=btn('Fetch Saved SMSS & Review Excel'),download=btn('Download Reviewed Excel'),clear=btn('Clear Review');
 const status=create('p','पहिले Context र Marks भएको .xlsx Sample छान्नुहोस्।');status.setAttribute('role','status');
 const out=create('div');out.style.cssText='overflow:auto;max-height:45vh;';
 panel.append(file,term,label,review,download,clear,status,out);root.append(panel);
 let disposed=false,busy=false,result=null,reviewedInputs=null,generation=0;
 const alive=()=>!disposed&&panel.isConnected&&authorized()&&session()===owner;
 const controls=()=>{for(const e of [file,term,replace,review,clear])e.disabled=busy;download.disabled=busy||!result;};
 const reset=()=>{generation++;result=null;reviewedInputs=null;out.replaceChildren();controls();};
 const say=t=>{if(alive())status.textContent=String(t).slice(0,300);};
 const run=fn=>async()=>{if(!alive()||busy)return;busy=true;controls();try{await fn();}catch(e){reset();say(e.message||e);}finally{busy=false;if(alive())controls();}};
 const draw=()=>{const table=create('table'),h=table.createTHead().insertRow();for(const t of [...T.identity,...result.grid.columns.map(c=>c.subject+' / '+c.label)])h.append(create('th',t));const body=table.createTBody();for(const row of result.grid.rows){const tr=body.insertRow();for(const v of row)tr.append(create('td',String(v??'')));}out.replaceChildren(table);if(result.conversions.length){const audit=create('table');const head=audit.createTHead().insertRow();for(const t of ['Student','Subject','Component','SMSS','IEMIS Worksheet'])head.append(create('th',t));const b=audit.createTBody();for(const c of result.conversions){const row=b.insertRow();for(const v of [result.grid.rows[c.row][1],c.subject,c.component,c.before+' / '+c.from,c.after+' / '+c.to])row.append(create('td',String(v)));}out.append(create('h4','Full Marks Conversion Review'),audit);}};
 file.onchange=term.onchange=replace.onchange=()=>{reset();say('पुनः Review गर्नुहोस्।');};
 review.onclick=run(async()=>{reset();const version=generation;const guard=()=>{if(!alive()||version!==generation)throw Error('Login वा Excel परिवर्तन भयो।');};const f=file.files[0];if(!f||!f.name.toLowerCase().endsWith('.xlsx')||f.size>8*1024*1024)throw Error('८ MB भित्रको .xlsx Sample छान्नुहोस्।');const X=await excel(),workbook=await T.workbookData(X,await f.arrayBuffer());guard();const inputs={workbook,examTerm:term.value||undefined,replaceExisting:replace.checked};const next=await reviewWorkbook({T,...inputs,readSaved,verifyScope,guard});guard();result=next;reviewedInputs=inputs;draw();say(result.matchedStudents+' विद्यार्थी · '+result.changes.length+' worksheet cells · '+result.conversions.length+' रूपान्तरण। IEMIS Save भएको छैन।');});
 download.onclick=run(async()=>{const snapshot=result,inputs=reviewedInputs,version=generation;if(!snapshot||!inputs)throw Error('पहिले Review गर्नुहोस्।');const guard=()=>{if(!alive()||version!==generation||result!==snapshot)throw Error('Login वा Excel परिवर्तन भयो।');};const fresh=await reviewWorkbook({T,...inputs,readSaved,verifyScope,guard});guard();if(JSON.stringify(fresh)!==JSON.stringify(snapshot))throw Error('SMSS अङ्क वा विद्यालय फेरियो। पुनः Review गर्नुहोस्।');const bytes=await T.makeWorkbook(await excel(),fresh.grid);guard();const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const a=create('a');a.href=url;a.download='SMSS_2083_Reviewed_Worksheet.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say('Reviewed Excel तयार। यो IEMIS मा Save गरिएको डाटा होइन।');});
 clear.onclick=()=>{reset();file.value='';replace.checked=false;say('स्थानीय Review हटाइयो।');};
 controls();
 return ()=>{disposed=true;reset();panel.remove();};
}
