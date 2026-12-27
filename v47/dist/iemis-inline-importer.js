import {fillDigest,fillTarget,fillSource,fillChanges,validateHandoff} from "./mobile-iemis-connector/fill-handoff.mjs?v=1";
// V46 in-portal IEMIS workspace. All drafts are volatile; no Firestore or native IEMIS writes.
export function validateTarget(T,g){
 if(!g||!['marks','class5','attendance'].includes(g.mode)||!g.context||!Array.isArray(g.columns)||!Array.isArray(g.rows)||!Array.isArray(g.cells)||g.rows.length<1||g.rows.length>5000||g.columns.length<1||g.columns.length>150||g.cells.length!==g.rows.length)throw Error('IEMIS form संरचना मिलेन।');
 const c=g.context;
 if(!['schoolCode','year','className','term','section'].every(k=>typeof c[k]==='string'&&c[k].trim()&&c[k].length<=180&&!/UNVERIFIED/i.test(c[k]))||!/^[0-9]{5,20}$/.test(c.schoolCode)||c.year!=='2083')throw Error('IEMIS विद्यालय, वर्ष, कक्षा र Term प्रमाणित गर्नुहोस्।');
 if(g.columns.some(x=>!x||typeof x.subject!=='string'||typeof x.label!=='string'||!x.subject.trim()||!x.label.trim()||x.subject.length>200||x.label.length>200)||new Set(g.columns.map(x=>T.columnKey(x.subject,x.label))).size!==g.columns.length)throw Error('IEMIS विषय/component मिलेन।');
 const width=g.columns.length+4, primitive=v=>v===null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&v.length<=500;
 if(g.rows.some(r=>!Array.isArray(r)||r.length!==width||!r.every(primitive)||!T.clean(r[1])||!T.clean(r[2])&&!T.clean(r[3])))throw Error('IEMIS विद्यार्थीको पहिचान मिलेन।');
 for(const index of [2,3]){
   const identifiers=g.rows.map(row=>T.clean(row[index])).filter(Boolean);
   if(new Set(identifiers).size!==identifiers.length)throw Error('IEMIS विद्यार्थीको ID दोहोरिएको छ।');
 }
 const cells=g.cells.map((row,i)=>{
   if(!Array.isArray(row)||row.length!==width)throw Error('IEMIS cell संरचना मिलेन।');
   return row.map((cell,j)=>{
     if(!cell||['readonly','disabled','unavailable'].some(k=>typeof cell[k]!=='boolean')||!primitive(cell.value)||cell.max!==null&&(!Number.isFinite(cell.max)||cell.max<0))throw Error('IEMIS cell संरचना मिलेन।');
     const value=g.rows[i][j];
     // V1.7.0 special forms send identity text in rows and an empty descriptor
     // for the four read-only identity cells. No score may use this convention.
     const identityPlaceholder=g.mode!=='marks'&&j<4&&cell.value===''&&cell.readonly&&!cell.unavailable;
     if(cell.value!==value&&!identityPlaceholder)throw Error('IEMIS row र cell को मान मिलेन।');
     return {...cell,value,readonly:cell.readonly||cell.disabled};
   });
 });
 return {...g,columns:g.columns.map((x,i)=>({...x,index:i+4})),cells};
}

// The context and both header rows travel with a copied table. Saved SMSS
// columns can have a different order or scale from the open IEMIS form.
const clipFormat='SMSS-IEMIS-1';
const contextKeys=['schoolCode','year','className','term','section'];
function clipboardText(T,grid,mode,term){
 const lines=[[clipFormat,mode,term,...contextKeys.map(k=>grid.context[k])],
   [...T.identity,...grid.columns.map(c=>c.subject)],['','','','',...grid.columns.map(c=>c.label)],...grid.rows];
 return lines.map(row=>row.map(value=>{
   const text=String(value??'');
   if(/[\t\r\n]/.test(text))throw Error('यस तालिकाका लागि Excel Export प्रयोग गर्नुहोस्।');
   return text;
 }).join('\t')).join('\n');
}
function clipboardGrid(T,text,target,term){
 if(!text.startsWith(clipFormat+'\t'))return T.parsePaste(text,target);
 const [scope,subjects,labels,...rows]=text.replace(/\r\n?/g,'\n').replace(/\n+$/,'').split('\n').map(line=>line.split('\t'));
 if(scope.length!==8||scope[1]!==target.mode||scope[2]!==term||!subjects||!labels||subjects.length!==labels.length||!T.identity.every((v,i)=>subjects[i]===v&&labels[i]===''))throw Error('Copy गरिएको तालिकाको Term वा heading मिलेन।');
 return {context:Object.fromEntries(contextKeys.map((k,i)=>[k,scope[i+3]])),columns:subjects.slice(4).map((subject,i)=>({subject,label:labels[i+4],index:i+4})),rows};
}
export function mountInlineImporter(root,{T,authorized,session,readSaved,verifyScope,excel,bridge=window}){
 if(!root||!authorized())return ()=>{};
 const owner=session(),origin=location.origin;let target=null,source=null,plan=null,pending=null,busy=false,disposed=false,sourceFromSaved=false,extensionVersion='';
 const get=id=>root.querySelector('[data-import="'+id+'"]');
 const alive=()=>!disposed&&root.isConnected&&authorized()&&session()===owner;
 const guard=()=>{if(!alive())throw Error('Admin Login वा पेज परिवर्तन भयो।');};
 const say=t=>{if(alive())get('status').textContent=String(t).slice(0,300);};
 const make=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
 const selectedTerm=()=>target.mode==='class5'?'final':target.mode==='attendance'?(target.context.nativeExamTerm||get('term').value):T.termKey(target.context.term);
 const reset=()=>{target=source=plan=null;sourceFromSaved=false;get('grid').replaceChildren();get('paste').value='';get('file').value='';get('replace').checked=false;get('scope').textContent='IEMIS फाराम पढ्न बाँकी';buttons();};
 const buttons=()=>{for(const id of ['connect','read','fetch','import','pasteuse','sample','export','copy','preview','clear']){const e=get(id);if(e)e.disabled=busy||(['fetch','import','pasteuse','sample'].includes(id)&&!target)||(['export','copy','preview'].includes(id)&&!source);}get('fill').disabled=true;if(get('handoff'))get('handoff').disabled=busy||!plan||!plan.changes.length||!sourceFromSaved||target?.mode!=='marks'||extensionVersion!=='1.7.1';get('trial').disabled=busy||!plan;get('term').disabled=busy||!!target?.context.nativeExamTerm;get('paste').disabled=busy;get('replace').disabled=busy;};
 const draw=grid=>{const table=document.createElement('table'),head=table.createTHead(),r=head.insertRow();for(const title of [...T.identity,...grid.columns.map(x=>x.subject+' / '+x.label)])r.append(make('th',title));const body=table.createTBody();for(const row of grid.rows){const tr=body.insertRow();for(const v of row)tr.append(make('td',String(v??'')));}get('grid').replaceChildren(table);};
 const discardSource=()=>{source=plan=null;sourceFromSaved=false;if(target)draw(target);buttons();};
 const stage=(g,fromSaved=false)=>{
   guard();
   if(!g?.context||!Array.isArray(g.columns)||!Array.isArray(g.rows)||!g.rows.length||g.rows.length>5000||!g.columns.length||g.columns.length>150||g.columns.some((c,i)=>!c||c.index!==i+4||typeof c.subject!=='string'||!c.subject.trim()||typeof c.label!=='string'||!c.label.trim())||g.rows.some(r=>!Array.isArray(r)||r.length!==g.columns.length+4))throw Error('Source grid invalid');
   if(JSON.stringify(T.normalizeContext(g.context))!==JSON.stringify(T.normalizeContext(target.context)))throw Error('School/Year/Class/Term/Section मिलेन।');
   source=structuredClone(g);sourceFromSaved=fromSaved;plan=null;draw(source);buttons();say('तालिकामा डेटा आयो। Preview बाट विद्यार्थी/विषय/पूर्णाङ्क जाँच गर्नुहोस्।');
 };
 const connect=(action,handoff)=>new Promise((resolve,reject)=>{guard();const nonce=crypto.randomUUID();pending={nonce,resolve,reject,action,timer:setTimeout(()=>{pending=null;reject(Error('V1.7.0 Preview Extension प्रतिक्रिया आएन। Chrome/Edge मा स्थापना गर्नुहोस्।'));},12000)};bridge.postMessage({type:'smss-v46-inline-request',action,nonce,...(handoff?{handoff}:{})},origin);});
 const receive=e=>{const d=e.data,p=pending;if(!p||e.source!==bridge||e.origin!==origin||d?.type!=='smss-v46-inline-response'||d.nonce!==p.nonce||d.action!==p.action)return;clearTimeout(p.timer);pending=null;if(!alive()||!['1.7.0','1.7.1'].includes(d.importerVersion)||p.action==='stage'&&d.importerVersion!=='1.7.1'||d.ok!==true)p.reject(Error(d.error||'Extension संस्करण वा Login मिलेन।'));else {extensionVersion=d.importerVersion;p.resolve(d);}};
 bridge.addEventListener('message',receive);
 const run=fn=>async()=>{if(busy||!alive())return;busy=true;buttons();try{await fn();guard();}catch(e){say(e.message||e);}finally{busy=false;if(alive())buttons();}};
 const bind=(id,fn)=>get(id).onclick=run(fn);
 const checkedTarget=async()=>{
   try{
     const reply=await connect('read');guard();
     const fresh=validateTarget(T,reply.grid);
     if(JSON.stringify(fresh)!==JSON.stringify(target))throw Error('IEMIS फाराम फेरियो। Read IEMIS Form बाट फेरि सुरु गर्नुहोस्।');
     await verifyScope(fresh.context);guard();
     return fresh;
   }catch(error){
     if(alive())reset();
     throw error;
   }
 };
 const project=(grid,p)=>{
   const rows=grid.rows.map(row=>[...row]);
   const fullBySubject=new Map(grid.columns.filter(c=>T.componentKey(c.label)==='full').map(c=>[T.subjectKey(c.subject),c.index]));
   for(const change of p.changes){
     rows[change.row][change.column]=change.value;
     const fullColumn=change.kind==='count'?fullBySubject.get(T.subjectKey(change.subject)):undefined;
     if(fullColumn!==undefined&&!grid.cells[change.row][fullColumn].unavailable)rows[change.row][fullColumn]=change.value*4;
   }
   return {...grid,rows};
 };
 bind('connect',async()=>{const d=await connect('open');say('Connection: '+d.state+' — IEMIS Login गरी सही फाराम Load गर्नुहोस्।');});
 bind('read',async()=>{reset();const d=await connect('read');guard();const next=validateTarget(T,d.grid);await verifyScope(next.context);guard();target=next;const c=target.context;if(c.nativeExamTerm)get('term').value=c.nativeExamTerm;get('scope').textContent=[c.schoolCode,c.year,'Class '+c.className,c.term,c.section,target.mode].join(' · ');draw(target);say(target.rows.length+' विद्यार्थी · '+target.columns.length+' columns — IEMIS बाट पढियो।');});
 const readFreshSaved=async()=>{const mode=target.mode,examTerm=selectedTerm();const r=await readSaved({mode,examTerm,context:target.context,columns:target.columns});guard();if(r?.format!=='SMSS-IEMIS-DIRECT-1'||r.savedOnly!==true||r.mode!==mode||r.examTerm!==examTerm||!r.grid)throw Error('Saved data scope मिलेन।');return r.grid;};
 const ensureFreshSaved=async()=>{if(!sourceFromSaved)return;try{const fresh=await readFreshSaved();if(JSON.stringify(fresh)!==JSON.stringify(source))throw Error('SMSS मा सुरक्षित अङ्क फेरियो। पुनः Fetch गर्नुहोस्।');}catch(e){if(alive())discardSource();throw e;}};
 bind('fetch',async()=>{discardSource();stage(await readFreshSaved(),true);});
 bind('import',()=>get('file').click());
 get('file').onchange=run(async()=>{discardSource();const f=get('file').files[0];if(!target||!f||!/\.xlsx$/i.test(f.name)||f.size>8*1024*1024)throw Error('८ MB भित्रको .xlsx छान्नुहोस्।');const X=await excel();stage(await T.workbookData(X,await f.arrayBuffer()));});
 bind('pasteuse',async()=>{discardSource();stage(clipboardGrid(T,get('paste').value,target,selectedTerm()));});
 const download=async(g,blank)=>{const X=await excel();const bytes=await T.makeWorkbook(X,g,blank);guard();const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const a=document.createElement('a');a.href=url;a.download='IEMIS_2083_'+T.classKey(g.context.className)+'_'+(g.context.term||'').replace(/[^a-zA-Z0-9०-९]+/g,'_')+(blank?'_Sample':target.mode==='attendance'?'_Attendance':'_Marks')+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 bind('sample',()=>download(target,true));bind('export',async()=>{await ensureFreshSaved();await download(source,false);});
 get('paste').oninput=()=>{if(alive()&&!busy&&source)discardSource();};
 bind('copy',async()=>{
   await ensureFreshSaved();
   const text=clipboardText(T,source,target.mode,selectedTerm());
   try{await navigator.clipboard.writeText(text);say('तालिका Copy भयो।');}
   catch{guard();const field=get('paste');field.disabled=false;field.value=text;field.focus();field.select();say('तालिका छानिएको छ। Copy थिच्नुहोस्।');}
 });
 bind('preview',async()=>{
   plan=null;draw(source);
   const fresh=await checkedTarget();
   await ensureFreshSaved();
   plan=T.makePlan(source,fresh,get('replace').checked,{autoConvert:'labeled',allowUnchanged:true});
   draw(project(fresh,plan));
   if(plan.conversions.length){
     const audit=document.createElement('table'),head=audit.createTHead().insertRow();
     for(const title of ['Student','Subject','Component','SMSS','IEMIS Preview'])head.append(make('th',title));
     const body=audit.createTBody();
     for(const c of plan.conversions){
       const row=body.insertRow();
       for(const value of [fresh.rows[c.row][1],c.subject,c.component,c.before+' / '+c.from,c.after+' / '+c.to])row.append(make('td',String(value)));
     }
     get('grid').append(audit);
   }
   say(plan.students+' विद्यार्थी · '+plan.changes.length+' cell परिवर्तनको Preview सफल। रूपान्तरित अङ्क '+plan.conversions.length+'।');
 });
 if(get('handoff'))bind('handoff',async()=>{
   if(extensionVersion!=='1.7.1'||!sourceFromSaved||target?.mode!=='marks'||!plan?.changes.length)throw Error('V1.7.1 Candidate र नयाँ Saved Marks Preview आवश्यक छ।');
   const reviewed=plan;plan=null;
   const fresh=await checkedTarget();await ensureFreshSaved();
   const overwrite=get('replace').checked;
   const checked=T.makePlan(source,fresh,overwrite,{autoConvert:'labeled',allowUnchanged:true});
   if(JSON.stringify(checked)!==JSON.stringify(reviewed))throw Error('Preview फेरियो।');
   const request={mode:'marks',examTerm:selectedTerm(),context:fillTarget(fresh).context,columns:fresh.columns.map(({subject,label})=>({subject,label}))};
   const handoff=validateHandoff({request,overwrite,sourceHash:await fillDigest(fillSource(source)),targetHash:await fillDigest(fillTarget(fresh)),planHash:await fillDigest(fillChanges(checked))});
   guard();const reply=await connect('stage',handoff);guard();
   if(reply.staged!==true)throw Error('IEMIS draft तयार भएन।');
   say('समीक्षा गरिएको अङ्क IEMIS Extension को Draft मा पुग्यो। IEMIS मा Fill पुष्टि गर्नुहोस् र त्यहाँकै Save थिच्नुहोस्।');
 });
 bind('trial',async()=>{
   const reviewed=plan;plan=null;
   const fresh=await checkedTarget();
   await ensureFreshSaved();
   const checked=T.makePlan(source,fresh,get('replace').checked,{autoConvert:'labeled',allowUnchanged:true});
   if(JSON.stringify(checked)!==JSON.stringify(reviewed))throw Error('Preview फेरिएको छ। पुनः Preview गर्नुहोस्।');
   draw(project(fresh,checked));
   say('Test Fill पूरा भयो। '+checked.students+' विद्यार्थीका '+checked.changes.length+' cell Portal को प्रतिलिपिमा भरिए। IEMIS फाराम र अभिलेखमा कुनै लेखाइ भएन।');
 });
 get('replace').onchange=()=>{if(!alive()||busy)return;plan=null;buttons();if(source){draw(source);say('Replace विकल्प परिवर्तन भयो। पुनः Preview गर्नुहोस्।');}};get('term').onchange=()=>{if(!alive()||busy)return;if(target?.mode==='attendance'){discardSource();say('Term परिवर्तन भयो। नयाँ Term को डेटा Fetch गर्नुहोस्।');}};bind('clear',async()=>{reset();say('Importer draft मात्र खाली भयो।');});
 buttons();return ()=>{disposed=true;if(pending){clearTimeout(pending.timer);pending.reject(Error('Page closed'));pending=null;}bridge.removeEventListener('message',receive);target=source=plan=null;root.replaceChildren();};
}
