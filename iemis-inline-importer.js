// V46 in-portal IEMIS workspace. All drafts are volatile; no Firestore or native IEMIS writes.
export function validateTarget(T,g){
 if(!g||!['marks','class5','attendance'].includes(g.mode)||!g.context||!Array.isArray(g.columns)||!Array.isArray(g.rows)||!Array.isArray(g.cells)||g.rows.length<1||g.rows.length>5000||g.columns.length<1||g.columns.length>150||g.cells.length!==g.rows.length)throw Error('IEMIS form संरचना मिलेन।');
 const c=g.context;
 if(!['schoolCode','year','className','term','section'].every(k=>typeof c[k]==='string'&&c[k].trim()&&c[k].length<=180&&!/UNVERIFIED/i.test(c[k]))||!/^[0-9]{5,20}$/.test(c.schoolCode)||c.year!=='2083')throw Error('IEMIS विद्यालय, वर्ष, कक्षा र Term प्रमाणित गर्नुहोस्।');
 if(g.columns.some(x=>!x||typeof x.subject!=='string'||typeof x.label!=='string'||!x.subject.trim()||!x.label.trim()||x.subject.length>200||x.label.length>200)||new Set(g.columns.map(x=>T.columnKey(x.subject,x.label))).size!==g.columns.length)throw Error('IEMIS विषय/component मिलेन।');
 const width=g.columns.length+4, primitive=v=>v===null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&v.length<=500;
 if(g.rows.some(r=>!Array.isArray(r)||r.length!==width||!r.every(primitive)||!T.clean(r[1])||!T.clean(r[2])&&!T.clean(r[3]))||g.cells.some((r,i)=>!Array.isArray(r)||r.length!==width||r.some((x,j)=>!x||typeof x.readonly!=='boolean'||typeof x.disabled!=='boolean'||typeof x.unavailable!=='boolean'||!primitive(x.value)||x.value!==g.rows[i][j]||x.max!==null&&(!Number.isFinite(x.max)||x.max<0))))throw Error('IEMIS विद्यार्थी वा cell संरचना मिलेन।');
 return {...g,columns:g.columns.map((x,i)=>({...x,index:i+4})),cells:g.cells.map(r=>r.map(x=>({...x,readonly:x.readonly||x.disabled})))};
}
export function mountInlineImporter(root,{T,authorized,session,readSaved,verifyScope,excel,bridge=window}){
 if(!root||!authorized())return ()=>{};
 const owner=session(),origin=location.origin;let target=null,source=null,plan=null,pending=null,busy=false,disposed=false;
 const get=id=>root.querySelector('[data-import="'+id+'"]');
 const alive=()=>!disposed&&root.isConnected&&authorized()&&session()===owner;
 const guard=()=>{if(!alive())throw Error('Admin Login वा पेज परिवर्तन भयो।');};
 const say=t=>{if(alive())get('status').textContent=String(t).slice(0,300);};
 const make=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
 const reset=()=>{target=source=plan=null;get('grid').replaceChildren();get('paste').value='';get('file').value='';get('replace').checked=false;get('scope').textContent='IEMIS फाराम पढ्न बाँकी';buttons();};
 const buttons=()=>{for(const id of ['connect','read','fetch','import','pasteuse','sample','export','copy','preview','clear']){const e=get(id);if(e)e.disabled=busy||(['fetch','import','pasteuse','sample'].includes(id)&&!target)||(['export','copy','preview'].includes(id)&&!source);}get('fill').disabled=true;get('term').disabled=busy;get('replace').disabled=busy;};
 const draw=grid=>{const table=document.createElement('table'),head=table.createTHead(),r=head.insertRow();for(const title of [...T.identity,...grid.columns.map(x=>x.subject+' / '+x.label)])r.append(make('th',title));const body=table.createTBody();for(const row of grid.rows){const tr=body.insertRow();for(const v of row)tr.append(make('td',String(v??'')));}get('grid').replaceChildren(table);};
 const discardSource=()=>{source=plan=null;if(target)draw(target);buttons();};
 const stage=g=>{guard();if(!g||!Array.isArray(g.columns)||!Array.isArray(g.rows)||g.rows.length<1||g.rows.length>5000||g.columns.length<1||g.columns.length>150||g.rows.some(r=>!Array.isArray(r)||r.length!==g.columns.length+4))throw Error('Source grid invalid');if(JSON.stringify(T.normalizeContext(g.context))!==JSON.stringify(T.normalizeContext(target.context)))throw Error('School/Year/Class/Term/Section मिलेन।');source=g;plan=null;draw(source);buttons();say('तालिकामा डेटा आयो। Preview बाट विद्यार्थी/विषय/पूर्णाङ्क जाँच गर्नुहोस्।');};
 const connect=action=>new Promise((resolve,reject)=>{guard();const nonce=crypto.randomUUID();pending={nonce,resolve,reject,action,timer:setTimeout(()=>{pending=null;reject(Error('V1.7.0 Preview Extension प्रतिक्रिया आएन। Chrome/Edge मा स्थापना गर्नुहोस्।'));},12000)};bridge.postMessage({type:'smss-v46-inline-request',action,nonce},origin);});
 const receive=e=>{const d=e.data,p=pending;if(!p||e.source!==bridge||e.origin!==origin||d?.type!=='smss-v46-inline-response'||d.nonce!==p.nonce||d.action!==p.action)return;clearTimeout(p.timer);pending=null;if(!alive()||d.importerVersion!=='1.7.0'||d.ok!==true)p.reject(Error(d.error||'Extension संस्करण वा Login मिलेन।'));else p.resolve(d);};
 bridge.addEventListener('message',receive);
 const run=fn=>async()=>{if(busy||!alive())return;busy=true;buttons();try{await fn();guard();}catch(e){say(e.message||e);}finally{busy=false;if(alive())buttons();}};
 const bind=(id,fn)=>get(id).onclick=run(fn);
 bind('connect',async()=>{const d=await connect('open');say('Connection: '+d.state+' — IEMIS Login गरी सही फाराम Load गर्नुहोस्।');});
 bind('read',async()=>{reset();const d=await connect('read');guard();const next=validateTarget(T,d.grid);await verifyScope(next.context);guard();target=next;const c=target.context;get('scope').textContent=[c.schoolCode,c.year,'Class '+c.className,c.term,c.section,target.mode].join(' · ');draw(target);say(target.rows.length+' विद्यार्थी · '+target.columns.length+' columns — IEMIS बाट पढियो।');});
 bind('fetch',async()=>{discardSource();const mode=target.mode,examTerm=mode==='class5'?'final':mode==='attendance'?(target.context.nativeExamTerm||get('term').value):T.termKey(target.context.term);const r=await readSaved({mode,examTerm,context:target.context,columns:target.columns});guard();if(r?.format!=='SMSS-IEMIS-DIRECT-1'||r.savedOnly!==true||r.mode!==mode||r.examTerm!==examTerm)throw Error('Saved data scope मिलेन।');stage(r.grid);});
 bind('import',()=>get('file').click());
 get('file').onchange=run(async()=>{discardSource();const f=get('file').files[0];if(!target||!f||!/\.xlsx$/i.test(f.name)||f.size>8*1024*1024)throw Error('८ MB भित्रको .xlsx छान्नुहोस्।');const X=await excel();stage(await T.workbookData(X,await f.arrayBuffer()));});
 bind('pasteuse',async()=>{discardSource();stage(T.parsePaste(get('paste').value,target));});
 const download=async(g,blank)=>{const X=await excel();const bytes=await T.makeWorkbook(X,g,blank);guard();const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));const a=document.createElement('a');a.href=url;a.download='IEMIS_2083_'+T.classKey(g.context.className)+(blank?'_Sample':'_Marks')+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 bind('sample',()=>download(target,true));bind('export',()=>download(source,false));
 bind('copy',async()=>{await navigator.clipboard.writeText(source.rows.map(row=>row.map(v=>String(v??'')).join('\t')).join('\n'));say('तालिका Copy भयो।');});
 bind('preview',async()=>{plan=null;draw(source);await verifyScope(target.context);guard();plan=T.makePlan(source,target,get('replace').checked);const rows=target.rows.map(r=>[...r]);for(const c of plan.changes)rows[c.row][c.column]=c.value;draw({...target,rows});say(plan.students+' विद्यार्थी · '+plan.changes.length+' cell परिवर्तनको Preview सफल। Native Fill परीक्षण नभएसम्म निष्क्रिय छ।');});
 get('replace').onchange=()=>{if(!alive()||busy)return;plan=null;if(source){draw(source);say('Replace विकल्प परिवर्तन भयो। पुनः Preview गर्नुहोस्।');}};get('term').onchange=()=>{if(!alive()||busy)return;if(target?.mode==='attendance'){discardSource();say('Term परिवर्तन भयो। नयाँ Term को डेटा Fetch गर्नुहोस्।');}};bind('clear',async()=>{reset();say('Importer draft मात्र खाली भयो।');});
 buttons();return ()=>{disposed=true;if(pending){clearTimeout(pending.timer);pending.reject(Error('Page closed'));pending=null;}bridge.removeEventListener('message',receive);target=source=plan=null;root.replaceChildren();};
}
