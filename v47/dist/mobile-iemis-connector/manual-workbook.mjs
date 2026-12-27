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
 const details=create('details');details.className='mobile-review';const summary=create('summary','Mobile Excel Review (Optional)');details.append(summary);const body=create('div');body.className='mobile-review-body';body.append(create('p','Excel वा पूरा Copy Table बाट IEMIS worksheet समीक्षा गर्नुहोस्। IEMIS मा Save हुँदैन।'));
 const file=create('input');file.type='file';file.accept='.xlsx';file.setAttribute('aria-label','SMSS/IEMIS Sample Excel');file.style.cssText='font-size:16px;max-width:100%;min-width:0;box-sizing:border-box;';
 const paste=create('textarea');paste.rows=4;paste.placeholder='Paste SMSS/IEMIS Copy Table here';paste.setAttribute('aria-label','Scoped IEMIS Copy Table');paste.setAttribute('autocapitalize','off');paste.setAttribute('autocorrect','off');paste.spellcheck=false;paste.style.cssText='display:block;width:100%;box-sizing:border-box;font-size:16px;min-height:100px;';
 const term=create('select');term.setAttribute('aria-label','Attendance Term');term.style.cssText='font-size:16px;max-width:100%;min-width:0;min-height:44px;';for(const [v,l] of [['','Read Term from Excel'],['first','First Term'],['second','Second Term'],['third','Third Term'],['final','Final Term']]){const o=create('option',l);o.value=v;term.append(o);}
 const replace=create('input');replace.type='checkbox';const label=create('label',' Replace existing worksheet values only');label.prepend(replace);
 const btn=t=>{const e=create('button',t);e.type='button';e.className='btn';e.style.cssText='min-height:44px;width:100%;max-width:100%;white-space:normal;box-sizing:border-box;font-size:14px;padding:10px;';return e;};
 const review=btn('Fetch Saved SMSS & Review'),download=btn('Download Reviewed Excel'),clear=btn('Clear Review'),prepareCopy=btn('Prepare Copy Table'),selectCopy=btn('Select Text to Copy');
 const status=create('p','पहिले Context र Marks भएको .xlsx Sample छान्नुहोस्।');status.setAttribute('role','status');
 const out=create('div');out.className='mobile-results';out.style.cssText='overflow:auto;max-height:45vh;';
 const copyText=create('textarea');copyText.readOnly=true;copyText.rows=6;copyText.setAttribute('aria-label','Reviewed scoped Copy Table');copyText.style.cssText='display:block;width:100%;box-sizing:border-box;font-size:16px;';copyText.hidden=true;copyText.style.display='none';
 const actions=create('div');actions.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;';actions.append(download,clear,prepareCopy,selectCopy);body.append(create('p','Excel वा Copy Table मध्ये एउटा मात्र छान्नुहोस्।'),file,paste,term,label,review,actions,copyText,status,out);details.append(body);panel.append(details);root.append(panel);for(const e of [clear,prepareCopy,selectCopy])e.classList.add('mobile-secondary');
 let disposed=false,busy=false,result=null,reviewedInputs=null,generation=0;
 const alive=()=>!disposed&&panel.isConnected&&authorized()&&session()===owner;
 const controls=()=>{for(const e of [file,paste,term,replace,clear])e.disabled=busy;review.disabled=busy||(!file.files?.length&&!paste.value.trim());download.disabled=prepareCopy.disabled=busy||!result;selectCopy.disabled=busy||!copyText.value;};
 const reset=()=>{generation++;result=null;reviewedInputs=null;copyText.value='';copyText.hidden=true;copyText.style.display='none';out.replaceChildren();controls();};
 const say=t=>{if(alive())status.textContent=String(t).slice(0,300);};
 const run=fn=>async()=>{if(!alive()||busy)return;busy=true;controls();try{await fn();}catch(e){reset();say(e.message||e);}finally{busy=false;if(alive())controls();}};
 const draw=()=>{const table=create('table'),h=table.createTHead().insertRow();for(const t of [...T.identity,...result.grid.columns.map(c=>c.subject+' / '+c.label)])h.append(create('th',t));const body=table.createTBody();for(const row of result.grid.rows){const tr=body.insertRow();for(const v of row)tr.append(create('td',String(v??'')));}out.replaceChildren(table);if(result.conversions.length){const audit=create('table');const head=audit.createTHead().insertRow();for(const t of ['Student','Subject','Component','SMSS','IEMIS Worksheet'])head.append(create('th',t));const b=audit.createTBody();for(const c of result.conversions){const row=b.insertRow();for(const v of [result.grid.rows[c.row][1],c.subject,c.component,c.before+' / '+c.from,c.after+' / '+c.to])row.append(create('td',String(v)));}out.append(create('h4','Full Marks Conversion Review'),audit);}};
 file.onchange=paste.oninput=term.onchange=replace.onchange=()=>{reset();say('पुनः Review गर्नुहोस्।');};
 review.onclick=run(async()=>{reset();const version=generation;const guard=()=>{if(!alive()||version!==generation)throw Error('Login वा Excel परिवर्तन भयो।');};const f=file.files[0],text=paste.value;let workbook,examTerm=term.value||undefined;if(f&&text.trim())throw Error('Excel वा Paste मध्ये एउटा मात्र छान्नुहोस्।');if(text.trim()){const parsed=parseScopedPaste(T,text);workbook=parsed.workbook;if(examTerm&&examTerm!==parsed.examTerm)throw Error('छानिएको Term र Copy Table मिलेन।');examTerm=parsed.examTerm;}else{if(!f||!f.name.toLowerCase().endsWith('.xlsx')||f.size>8*1024*1024)throw Error('८ MB भित्रको .xlsx Sample वा पूरा Copy Table चाहिन्छ।');const X=await excel();workbook=await T.workbookData(X,await f.arrayBuffer());}guard();const inputs={workbook,examTerm,replaceExisting:replace.checked};const next=await reviewWorkbook({T,...inputs,readSaved,verifyScope,guard});guard();result=next;reviewedInputs=inputs;draw();say(result.matchedStudents+' विद्यार्थी · '+result.changes.length+' worksheet cells · '+result.conversions.length+' रूपान्तरण। IEMIS Save भएको छैन।');});
 download.onclick=run(async()=>{const snapshot=result,inputs=reviewedInputs,version=generation;if(!snapshot||!inputs)throw Error('पहिले Review गर्नुहोस्।');const guard=()=>{if(!alive()||version!==generation||result!==snapshot)throw Error('Login वा Excel परिवर्तन भयो।');};const fresh=await reviewWorkbook({T,...inputs,readSaved,verifyScope,guard});guard();if(JSON.stringify(fresh)!==JSON.stringify(snapshot))throw Error('SMSS अङ्क वा विद्यालय फेरियो। पुनः Review गर्नुहोस्।');const bytes=await T.makeWorkbook(await excel(),fresh.grid);guard();const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const a=create('a');a.href=url;a.download='SMSS_2083_Reviewed_Worksheet.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say('Reviewed Excel तयार। यो IEMIS मा Save गरिएको डाटा होइन।');});
 prepareCopy.onclick=run(async()=>{const snapshot=result,inputs=reviewedInputs,version=generation;if(!snapshot||!inputs)throw Error('पहिले Review गर्नुहोस्।');const guard=()=>{if(!alive()||version!==generation||result!==snapshot)throw Error('Login वा Review परिवर्तन भयो।');};const fresh=await reviewWorkbook({T,...inputs,readSaved,verifyScope,guard});guard();if(JSON.stringify(fresh)!==JSON.stringify(snapshot))throw Error('SMSS अङ्क वा विद्यालय फेरियो। पुनः Review गर्नुहोस्।');copyText.value=scopedReviewText(T,fresh.grid,inputs.examTerm);copyText.hidden=false;copyText.style.display='block';say('Copy Table तयार। Select Text to Copy थिच्नुहोस्, अनि iPhone को Copy प्रयोग गर्नुहोस्। यो स्थानीय snapshot हो, IEMIS Save होइन।');});
 selectCopy.onclick=()=>{if(!alive()||busy||!copyText.value)return;copyText.focus();copyText.select();copyText.setSelectionRange(0,copyText.value.length);say('छानिएको text मा Copy गर्नुहोस्। आधिकारिक IEMIS फाराममा आफैँ जाँच्नुहोस्।');};
 const hide=()=>{if(d.hidden){generation++;copyText.value='';copyText.hidden=true;copyText.style.display='none';controls();}};
 d.addEventListener('visibilitychange',hide);
 clear.onclick=()=>{reset();file.value='';paste.value='';replace.checked=false;say('स्थानीय Review हटाइयो।');};
 controls();
 return ()=>{disposed=true;reset();d.removeEventListener('visibilitychange',hide);paste.value='';panel.remove();};
}

// Read-only source export. No assertion about IEMIS target columns or current
// values; those can only be reviewed using an independently obtained form.
export async function fetchMobileSavedSource({T,readSaved,session,guard=()=>{},className,examTerm,subject,components,section='All',mode='marks',attendanceLabel}){
 guard();
 const owner=await session();guard();
 if(!owner?.id||owner.admin!==true||owner.active!==true||owner.year!=='2083'||!/^\d{5,20}$/.test(owner.schoolCode)||!['first','second','third','final'].includes(examTerm)||!/^(?:[1-9]|10)$/.test(className)||!section||section.length>100)throw Error('सक्रिय Admin Login, विद्यालय र सही कक्षा/Term आवश्यक छ।');
 const termNames={first:'First Term',second:'Second Term',third:'Third Term',final:'Final Term'};
 const primary=Number(className)<=5;
 if(!['marks','class5','attendance'].includes(mode)||mode==='class5'&&(className!=='5'||examTerm!=='final'))throw Error('सही Form/Term छान्नुहोस्।');
 const labels=primary?{absent:'IsAbsent',count:'No. Of Learning Achievement',full:'Full Marks',obtained:'Obtained Learning Achievement'}:{absent:'IsAbsent',participation:'Participation',practical:'Practical/Project',term:examTerm==='final'?'Total of Term':termNames[examTerm]+' Examination',theory:'TH (Theory)'};
 let columns;
 if(mode==='attendance'){
  if(typeof attendanceLabel!=='string'||!attendanceLabel.trim()||attendanceLabel.length>100||!(T.maximum(attendanceLabel)>0))throw Error('IEMIS उपस्थित दिनको heading र अधिकतम दिन राख्नुहोस्।');
  columns=[{subject:'Attendance',label:attendanceLabel.trim()}];
 }else{
  if(typeof subject!=='string'||!subject.trim()||subject.length>200)throw Error('विषय छान्नुहोस्।');
  const parts=primary?Object.keys(labels):components;
  if(!Array.isArray(parts)||!parts.length||!parts.some(k=>k!=='absent')||new Set(parts).size!==parts.length||parts.some(k=>!Object.hasOwn(labels,k)))throw Error('सही अंक component छान्नुहोस्।');
  columns=parts.map(k=>({subject,label:labels[k]}));
 }
 const request={mode,examTerm,context:{schoolCode:owner.schoolCode,year:owner.year,className,term:mode==='attendance'?'Attendance':mode==='class5'?'Class 5 Final':termNames[examTerm],section},columns};
 const reply=await readSaved(request);guard();
 const current=await session();guard();
 if(current?.id!==owner.id||current.schoolCode!==owner.schoolCode||current.year!==owner.year||current.admin!==true||current.active!==true)throw Error('Login वा विद्यालय परिवर्तन भयो।');
 if(!Array.isArray(reply?.grid?.rows))throw Error('सुरक्षित SMSS data उपलब्ध छैन।');
 const ids=registrationIds(reply.grid.rows,'SMSS');
 const grid=sourceGrid(reply,request,ids);
 const expected=columns.map(c=>T.columnKey(c.subject,c.label)).sort();
 if(JSON.stringify(grid.columns.map(c=>T.columnKey(c.subject,c.label)).sort())!==JSON.stringify(expected))throw Error('SMSS subject/components मिलेनन्।');
 return {grid,examTerm,sourceOnly:true};
}
export function mountMobileSavedExport(root,{T,authorized,user,session,readSaved,readSubjects,excel}){
 if(!root||!authorized())return ()=>{};
 const d=root.ownerDocument,owner=user(),make=(tag,t='')=>{const e=d.createElement(tag);e.textContent=t;return e;};
 const panel=make('section');panel.className='panel';panel.setAttribute('aria-label','Mobile saved SMSS export');panel.style.cssText='display:grid;gap:10px;min-width:0;max-width:100%;box-sizing:border-box;';
 panel.append(make('h3','Fetch Saved SMSS — Mobile'),make('p','कक्षा, Term र विषय छानी सुरक्षित SMSS अङ्क/हाजिरी निकाल्नुहोस्। IEMIS मा Save हुँदैन।'));
 const select=(name,items)=>{const e=make('select');e.setAttribute('aria-label',name);e.style.cssText='font-size:16px;min-height:44px;max-width:100%;';for(const [value,text] of items){const o=make('option',text);o.value=value;e.append(o);}return e;};
 const mode=select('Form',[['marks','Marks / Assessment'],['class5','Class 5 Final'],['attendance','Attendance']]);
 const klass=select('Class',Array.from({length:10},(_,i)=>[String(i+1),'Class '+(i+1)]));
 const term=select('Term',[['first','First Term'],['second','Second Term'],['third','Third Term'],['final','Final Term']]);
 const section=make('input');section.value='All';section.setAttribute('aria-label','Section');section.style.cssText='font-size:16px;min-height:44px;max-width:100%;';
 const subject=select('Subject',[['','Loading subjects…']]);
 const period=make('input');period.placeholder='Present Days(60)';period.setAttribute('aria-label','IEMIS attendance column heading');period.style.cssText='font-size:16px;min-height:44px;max-width:100%;';
 const parts=make('fieldset');parts.append(make('legend','Saved score components'));
 for(const [v,t] of [['absent','IsAbsent'],['participation','Participation'],['practical','Practical / Project'],['term','Term Examination'],['theory','Theory']]){const label=make('label',t);label.style.display='block';const input=make('input');input.type='checkbox';input.value=v;input.checked=v==='absent'||v==='term';label.prepend(input);parts.append(label);}
 const button=t=>{const b=make('button',t);b.type='button';b.className='btn';b.style.cssText='min-height:44px;max-width:100%;width:100%;white-space:normal;';return b;};
 const load=button('Load Subjects'),fetch=button('Fetch Saved SMSS'),download=button('Download Source Excel'),prepare=button('Prepare Source Copy Table'),copy=button('Select Text to Copy'),clear=button('Clear Source');
 const status=make('p','कक्षाका विषय लोड हुँदैछन्।');status.setAttribute('role','status');
 const out=make('div');out.className='mobile-results';out.style.cssText='max-width:100%;overflow:auto;max-height:40vh;';
 const text=make('textarea');text.readOnly=true;text.rows=5;text.setAttribute('aria-label','Saved source Copy Table');text.style.cssText='font-size:16px;width:100%;box-sizing:border-box;display:none;';
 const field=(title,input)=>{const l=make('label',title);l.className='mobile-field';l.style.cssText='display:grid;gap:4px;min-width:0;';l.append(input);return l;};
 const subjectField=field('Subject',subject),periodField=field('IEMIS attendance heading (maximum days in brackets)',period);
 const formRow=field('Form',mode);const termRow=make('div');termRow.className='mobile-two';termRow.append(field('Class',klass),field('Term',term));const sectionField=field('Section',section);const exportRow=make('div');exportRow.className='mobile-two';exportRow.append(download,prepare,copy,clear);for(const e of [load,prepare,copy,clear])e.classList.add('mobile-secondary');
 panel.append(formRow,termRow,sectionField,load,subjectField,parts,periodField,fetch,status,out,exportRow,text);root.append(panel);
 let disposed=false,busy=false,gen=0,result=null,selection=null;
 const alive=()=>!disposed&&panel.isConnected&&authorized()&&user()===owner;
 const show=(e,yes)=>{e.hidden=!yes;e.style.display=yes?'':'none';};
 const closeCalendar=()=>d.getElementById('smss-iemis-calendar-panel')?.remove();
 const controls=()=>{const attendance=mode.value==='attendance',class5=mode.value==='class5';show(load,!attendance);show(subjectField,!attendance);show(parts,!attendance&&Number(klass.value)>5);show(periodField,attendance);for(const e of [mode,klass,term,section,subject,period,load,fetch,clear,...parts.querySelectorAll('input')])e.disabled=busy;klass.disabled=term.disabled=busy||class5;subject.disabled=busy||subject.options.length<2;clear.disabled=busy||!result&&!text.value;fetch.disabled=busy||!section.value.trim()||(attendance?!(T.maximum(period.value)>0):!subject.value||Number(klass.value)>5&&![...parts.querySelectorAll('input:checked')].some(e=>e.value!=='absent'));download.disabled=prepare.disabled=busy||!result;copy.disabled=busy||!text.value;};
 const reset=()=>{gen++;result=selection=null;text.value='';text.style.display='none';out.replaceChildren();controls();};
 const say=t=>{if(alive())status.textContent=String(t).slice(0,400);};
 const invalidateSubjects=(label='Load Subjects first')=>{subject.replaceChildren();const o=make('option',label);o.value='';subject.append(o);};
 const modeChanged=()=>{if(mode.value==='class5'){klass.value='5';term.value='final';}invalidateSubjects();reset();};
 const changed=()=>{closeCalendar();reset();say(mode.value==='attendance'?'उपस्थित दिनको heading र अधिकतम दिन राख्नुहोस्। पहिलोपटक Calendar Save गरी Close गर्नुहोस् र Fetch Saved SMSS थिच्नुहोस्।':'नयाँ चयनका लागि विषय Load गर्नुहोस् वा Fetch Saved SMSS थिच्नुहोस्।');};
 mode.onchange=()=>{closeCalendar();modeChanged();if(mode.value==='attendance'){changed();return;}return load.onclick();};klass.onchange=()=>{invalidateSubjects();changed();if(mode.value!=='attendance')return load.onclick();};term.onchange=section.oninput=subject.onchange=period.oninput=parts.onchange=changed;
 const run=fn=>async()=>{if(!alive()||busy)return;busy=true;controls();const version=gen;const guard=()=>{if(!alive()||version!==gen)throw Error('Login वा चयन बदलियो।');};try{await fn(guard);}catch(e){reset();say(e.message||e);}finally{busy=false;if(alive())controls();}};
 load.onclick=run(async guard=>{result=selection=null;out.replaceChildren();text.value='';text.style.display='none';invalidateSubjects('Loading subjects…');say('कक्षाका विषय लोड हुँदैछन्।');try{const list=await readSubjects(klass.value);guard();if(!Array.isArray(list)||!list.length||list.length>100||list.some(v=>typeof v!=='string'||!v.trim()))throw Error('कक्षाका विषय भेटिएनन्।');invalidateSubjects('Select Subject');for(const v of [...new Set(list)]){const o=make('option',v);o.value=v;subject.append(o);}subject.selectedIndex=0;say('विषय छानेर Fetch Saved SMSS थिच्नुहोस्।');}catch(e){if(alive())invalidateSubjects('Retry Load Subjects');throw e;}});
 const args=()=>({className:klass.value,examTerm:term.value,subject:subject.value,section:section.value.trim(),mode:mode.value,attendanceLabel:period.value,components:[...parts.querySelectorAll('input:checked')].map(x=>x.value)});
 const collect=(a,guard)=>fetchMobileSavedSource({T,readSaved,session,guard,...a});
 const draw=()=>{const table=make('table'),head=table.createTHead().insertRow();for(const v of [...T.identity,...result.grid.columns.map(c=>c.subject+' / '+c.label)])head.append(make('th',v));const body=table.createTBody();for(const r of result.grid.rows){const tr=body.insertRow();for(const v of r)tr.append(make('td',String(v??'')));}out.replaceChildren(table);};
 fetch.onclick=run(async guard=>{result=selection=null;text.value='';text.style.display='none';out.replaceChildren();const a=args();const next=await collect(a,guard);guard();selection=a;result=next;draw();say(next.grid.rows.length+' विद्यार्थीको सुरक्षित SMSS स्रोत तयार। IEMIS मा लेखिएको छैन।');});
 const fresh=async guard=>{if(!result||!selection)throw Error('पहिले Fetch गर्नुहोस्।');const next=await collect(selection,guard);guard();if(JSON.stringify(next)!==JSON.stringify(result))throw Error('सुरक्षित अङ्क परिवर्तन भयो। पुनः Fetch गर्नुहोस्।');return next;};
 download.onclick=run(async guard=>{const next=await fresh(guard);const bytes=await T.makeWorkbook(await excel(),next.grid);guard();const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const a=make('a');a.href=url;a.download='SMSS_2083_Saved_Source.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say('SMSS स्रोत Excel तयार। IEMIS target प्रमाणित छैन।');});
 prepare.onclick=run(async guard=>{const next=await fresh(guard);text.value=scopedReviewText(T,next.grid,next.examTerm);text.style.display='block';say('स्रोत Copy Table तयार। Select Text to Copy थिच्नुहोस्।');});
 copy.onclick=()=>{if(!alive()||busy||!text.value)return;text.focus();text.select();text.setSelectionRange(0,text.value.length);};
 clear.onclick=()=>{closeCalendar();reset();say('स्थानीय स्रोत हटाइयो।');};
 const hide=()=>{if(d.hidden){gen++;text.value='';text.style.display='none';controls();}};
 d.addEventListener('visibilitychange',hide);controls();void load.onclick();
 return ()=>{disposed=true;closeCalendar();reset();d.removeEventListener('visibilitychange',hide);panel.remove();};
}
