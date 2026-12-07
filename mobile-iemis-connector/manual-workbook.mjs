// Explicit offline workbook review, NOT an authenticated IEMIS connection.
// Accept only the existing two-sheet SMSS/IEMIS sample format. No form writes.
import {validateTarget} from '../iemis-inline-importer.js';
import {registrationIds,requestFor,sourceGrid} from './preview.mjs';
// Compatible with the existing inline importer's scoped Copy Table format.
// Do not accept unscoped numbers or invent subject/identity order.
export function parseScopedPaste(T,text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>2*1024*1024)throw Error('Copy Table को आकार समर्थित सीमाभन्दा ठूलो छ।');
 const [scope,subjects,labels,...rows]=text.replace(/\r\n?/g,'\n').replace(/\n+$/,'').split('\n').map(line=>line.split('\t'));
 if(scope?.length!==8||scope[0]!=='SMSS-IEMIS-1'||!['marks','attendance','class5'].includes(scope[1])||!['first','second','third','final'].includes(scope[2])||!subjects||!labels||subjects.length!==labels.length||subjects.length<5||subjects.length>154||!T.identity.every((v,i)=>subjects[i]===v&&labels[i]==='')||!rows.length||rows.length>5000||rows.some(r=>r.length!==subjects.length))throw Error('विद्यालय/वर्षसहित SMSS/IEMIS Copy Table चाहिन्छ।');
 const context=Object.fromEntries(['schoolCode','year','className','term','section'].map((key,i)=>[key,scope[i+3]]));
 const mode=/^attendance\b/i.test(context.term)?'attendance':/^Class 5 Final\b/i.test(context.term)?'class5':'marks';
 if(scope[1]!==mode||mode==='marks'&&T.termKey(context.term)!==scope[2]||mode==='class5'&&scope[2]!=='final')throw Error('Copy Table को फाराम वा Term मिलेन।');
 return {workbook:{context,columns:subjects.slice(4).map((subject,i)=>({subject,label:labels[i+4],index:i+4})),rows},examTerm:scope[2]};
}
export function scopedReviewText(T,grid,examTerm){
 const c=grid.context,mode=/^attendance\b/i.test(c.term)?'attendance':/^Class 5 Final\b/i.test(c.term)?'class5':'marks';
 const term=examTerm|| (mode==='class5'?'final':mode==='marks'?T.termKey(c.term):c.nativeExamTerm);
 if(!['first','second','third','final'].includes(term))throw Error('Copy Table का लागि Term चाहिन्छ।');
 const lines=[['SMSS-IEMIS-1',mode,term,c.schoolCode,c.year,c.className,c.term,c.section],[...T.identity,...grid.columns.map(x=>x.subject)],['','','','',...grid.columns.map(x=>x.label)],...grid.rows];
 return lines.map(r=>r.map(v=>{const s=String(v??'');if(/[\t\r\n]/.test(s))throw Error('यो table का लागि Excel Export प्रयोग गर्नुहोस्।');return s;}).join('\t')).join('\n');
}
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
 const panel=create('section');panel.className='panel';panel.style.cssText='min-width:0;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere;display:grid;gap:10px;';
 panel.append(create('h3','Mobile Excel Review'),create('p','SMSS/IEMIS Sample Excel बाट सुरक्षित प्रतिलिपिमा Review गर्नुहोस्। यो प्रत्यक्ष IEMIS Connect वा Save होइन।'));
 const file=create('input');file.type='file';file.accept='.xlsx';file.setAttribute('aria-label','SMSS/IEMIS Sample Excel');file.style.cssText='font-size:16px;max-width:100%;min-width:0;box-sizing:border-box;';
 const paste=create('textarea');paste.rows=4;paste.placeholder='Paste SMSS/IEMIS Copy Table here';paste.setAttribute('aria-label','Scoped IEMIS Copy Table');paste.setAttribute('autocapitalize','off');paste.setAttribute('autocorrect','off');paste.spellcheck=false;paste.style.cssText='display:block;width:100%;box-sizing:border-box;font-size:16px;min-height:100px;';
 const term=create('select');term.setAttribute('aria-label','Attendance Term');term.style.cssText='font-size:16px;max-width:100%;min-width:0;min-height:44px;';for(const [v,l] of [['','Read Term from Excel'],['first','First Term'],['second','Second Term'],['third','Third Term'],['final','Final Term']]){const o=create('option',l);o.value=v;term.append(o);}
 const replace=create('input');replace.type='checkbox';const label=create('label',' Replace existing worksheet values only');label.prepend(replace);
 const btn=t=>{const e=create('button',t);e.type='button';e.className='btn';e.style.cssText='min-height:44px;width:100%;max-width:100%;white-space:normal;box-sizing:border-box;font-size:14px;padding:10px;';return e;};
 const review=btn('Fetch Saved SMSS & Review'),download=btn('Download Reviewed Excel'),clear=btn('Clear Review'),prepareCopy=btn('Prepare Copy Table'),selectCopy=btn('Select Text to Copy');
 const status=create('p','पहिले Context र Marks भएको .xlsx Sample छान्नुहोस्।');status.setAttribute('role','status');
 const out=create('div');out.style.cssText='overflow:auto;max-height:45vh;';
 const copyText=create('textarea');copyText.readOnly=true;copyText.rows=6;copyText.setAttribute('aria-label','Reviewed scoped Copy Table');copyText.style.cssText='display:block;width:100%;box-sizing:border-box;font-size:16px;';copyText.hidden=true;copyText.style.display='none';
 const actions=create('div');actions.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;';actions.append(download,clear,prepareCopy,selectCopy);panel.append(create('p','iPhone / Android: Files बाट Excel छान्नुहोस् वा तल पूरा Copy Table Paste गर्नुहोस्। दुवै एकैपटक नछान्नुहोस्।'),file,paste,term,label,review,actions,copyText,status,out);root.append(panel);
 let disposed=false,busy=false,result=null,reviewedInputs=null,generation=0;
 const alive=()=>!disposed&&panel.isConnected&&authorized()&&session()===owner;
 const controls=()=>{for(const e of [file,paste,term,replace,review,clear])e.disabled=busy;download.disabled=prepareCopy.disabled=busy||!result;selectCopy.disabled=busy||!copyText.value;};
 const reset=()=>{generation++;result=null;reviewedInputs=null;copyText.value='';copyText.hidden=true;copyText.style.display='none';out.replaceChildren();controls();};
 const say=t=>{if(alive())status.textContent=String(t).slice(0,300);};
 const run=fn=>async()=>{if(!alive()||busy)return;busy=true;controls();try{await fn();}catch(e){reset();say(e.message||e);}finally{busy=false;if(alive())controls();}};
 const draw=()=>{const table=create('table'),h=table.createTHead().insertRow();for(const t of [...T.identity,...result.grid.columns.map(c=>c.subject+' / '+c.label)])h.append(create('th',t));const body=table.createTBody();for(const row of result.grid.rows){const tr=body.insertRow();for(const v of row)tr.append(create('td',String(v??'')));}out.replaceChildren(table);if(result.conversions.length){const audit=create('table');const head=audit.createTHead().insertRow();for(const t of ['Student','Subject','Component','SMSS','IEMIS Worksheet'])head.append(create('th',t));const b=audit.createTBody();for(const c of result.conversions){const row=b.insertRow();for(const v of [result.grid.rows[c.row][1],c.subject,c.component,c.before+' / '+c.from,c.after+' / '+c.to])row.append(create('td',String(v)));}out.append(create('h4','Full Marks Conversion Review'),audit);}};
 file.onchange=paste.oninput=term.onchange=replace.onchange=()=>{reset();say('पुनः Review गर्नुहोस्।');};
 review.onclick=run(async()=>{reset();const version=generation;const guard=()=>{if(!alive()||version!==generation)throw Error('Login वा Excel परिवर्तन भयो।');};const f=file.files[0],text=paste.value;let workbook,examTerm=term.value||undefined;if(f&&text.trim())throw Error('Excel वा Paste मध्ये एउटा मात्र छान्नुहोस्।');if(text.trim()){const parsed=parseScopedPaste(T,text);workbook=parsed.workbook;if(examTerm&&examTerm!==parsed.examTerm)throw Error('छानिएको Term र Copy Table मिलेन।');examTerm=parsed.examTerm;}else{if(!f||!f.name.toLowerCase().endsWith('.xlsx')||f.size>8*1024*1024)throw Error('८ MB भित्रको .xlsx Sample वा पूरा Copy Table चाहिन्छ।');const X=await excel();workbook=await T.workbookData(X,await f.arrayBuffer());}guard();const inputs={workbook,examTerm,replaceExisting:replace.checked};const next=await reviewWorkbook({T,...inputs,readSaved,verifyScope,guard});guard();result=next;reviewedInputs=inputs;draw();say(result.matchedStudents+' विद्यार्थी · '+result.changes.length+' worksheet cells · '+result.conversions.length+' रूपान्तरण। IEMIS Save भएको छैन।');});
 download.onclick=run(async()=>{const snapshot=result,inputs=reviewedInputs,version=generation;if(!snapshot||!inputs)throw Error('पहिले Review गर्नुहोस्।');const guard=()=>{if(!alive()||version!==generation||result!==snapshot)throw Error('Login वा Excel परिवर्तन भयो।');};const fresh=await reviewWorkbook({T,...inputs,readSaved,verifyScope,guard});guard();if(JSON.stringify(fresh)!==JSON.stringify(snapshot))throw Error('SMSS अङ्क वा विद्यालय फेरियो। पुनः Review गर्नुहोस्।');const bytes=await T.makeWorkbook(await excel(),fresh.grid);guard();const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const a=create('a');a.href=url;a.download='SMSS_2083_Reviewed_Worksheet.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say('Reviewed Excel तयार। यो IEMIS मा Save गरिएको डाटा होइन।');});
 prepareCopy.onclick=run(async()=>{const snapshot=result,inputs=reviewedInputs,version=generation;if(!snapshot||!inputs)throw Error('पहिले Review गर्नुहोस्।');const guard=()=>{if(!alive()||version!==generation||result!==snapshot)throw Error('Login वा Review परिवर्तन भयो।');};const fresh=await reviewWorkbook({T,...inputs,readSaved,verifyScope,guard});guard();if(JSON.stringify(fresh)!==JSON.stringify(snapshot))throw Error('SMSS अङ्क वा विद्यालय फेरियो। पुनः Review गर्नुहोस्।');copyText.value=scopedReviewText(T,fresh.grid,inputs.examTerm);copyText.hidden=false;copyText.style.display='block';say('Copy Table तयार। Select Text to Copy थिच्नुहोस्, अनि iPhone को Copy प्रयोग गर्नुहोस्। यो स्थानीय snapshot हो, IEMIS Save होइन।');});
 selectCopy.onclick=()=>{if(!alive()||busy||!copyText.value)return;copyText.focus();copyText.select();copyText.setSelectionRange(0,copyText.value.length);say('छानिएको text मा Copy गर्नुहोस्। आधिकारिक IEMIS फाराममा आफैँ जाँच्नुहोस्।');};
 const hide=()=>{if(d.hidden&&copyText.value){copyText.value='';copyText.hidden=true;copyText.style.display='none';controls();}};
 d.addEventListener('visibilitychange',hide);
 clear.onclick=()=>{reset();file.value='';paste.value='';replace.checked=false;say('स्थानीय Review हटाइयो।');};
 controls();
 return ()=>{disposed=true;reset();d.removeEventListener('visibilitychange',hide);paste.value='';panel.remove();};
}
