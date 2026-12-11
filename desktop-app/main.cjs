'use strict';
const {app,BrowserWindow,WebContentsView,ipcMain,dialog,session:electronSession}=require('electron');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {randomUUID}=require('node:crypto');
const {readSelectedSubject}=require('./subject-scope.cjs');
const {attendancePeriods,verifyAttendanceCalendar}=require('./attendance-period.cjs');
const {exportSample,prepareExcel,prepareManual,workbookDigest}=require('./excel-workspace.cjs');
const PORTAL='https://exam-portal-smss-95016.web.app',IEMIS='https://emis.cehrd.gov.np';
const SHELL=pathToFileURL(join(__dirname,'shell.html')).href;
const MAX=240000,WORLD=1707;
const bundle=name=>readFileSync(join(__dirname,'bundles',name+'.js'),'utf8').trim();
const scripts={reader:bundle('reader'),observer:bundle('observer'),writer:bundle('writer'),refresh:bundle('refresh'),attendanceWriter:bundle('attendance-writer')};
let win,sites={},view='portal',busy=false,grid=null,review=null,handoff=null,owner=null,iemisOpened=false,reviewedSubject='',reviewedTerm='',excelReview=null,message='SMSS Admin Login गर्नुहोस्।',epoch=0;
const observerKey='__smssDesktopObserver_'+randomUUID().replaceAll('-','');
const q=JSON.stringify;
const same=(a,b)=>!!a?.id&&a.id===b?.id&&a.schoolCode===b.schoolCode&&/^(?:20|21)\d{2}$/.test(a.year)&&a.year===b.year&&a.selectedYear===b.selectedYear&&a.admin===true&&b.admin===true&&a.active===true&&b.active===true;
function allowed(site,url){try{const u=new URL(url);return u.origin===site.origin&&u.protocol==='https:'&&!u.username&&!u.password;}catch{return false;}}
function bounded(v){const s=q(v);if(typeof s!=='string'||Buffer.byteLength(s)>MAX)throw Error('Response too large');return JSON.parse(s);}
function clear(){grid=review=handoff=owner=null;reviewedSubject=reviewedTerm='';excelReview=null;epoch++;}
function discardReview(){review=handoff=null;reviewedSubject=reviewedTerm='';excelReview=null;epoch++;}
function snapshot(site){const w=site.w;const url=w.getURL();if(!site.ready||w.isDestroyed()||!allowed(site,url))throw Error('सही वेबसाइट तयार छैन।');return {generation:site.generation,url};}
function check(site,before){const now=snapshot(site);if(now.generation!==before.generation||now.url!==before.url)throw Error('Page changed; read again.');}
async function evaluate(site,code,isolated=false){
 const before=snapshot(site);const result=isolated?await site.w.executeJavaScriptInIsolatedWorld(WORLD,[{code}]):await site.w.executeJavaScript(code);
 check(site,before);return bounded(result);
}
function portalEval(body){return evaluate(sites.portal,'(async()=>{if(location.origin!=='+q(PORTAL)+'||window.top!==window)throw Error("Portal changed");'+body+'})()');}
async function portalSession(){
 const s=await portalEval('const selectedYear=typeof globalThis.__SMSS_IEMIS_DESKTOP_SESSION_V2__==="function"&&typeof globalThis.__SMSS_IEMIS_DESKTOP_READ_V2__==="function";const s=await (selectedYear?globalThis.__SMSS_IEMIS_DESKTOP_SESSION_V2__:globalThis.__SMSS_IEMIS_MOBILE_SESSION_V1__)();return {...s,selectedYear};');
 if(!same(s,s)||!/^\d{5,20}$/.test(s.schoolCode))throw Error('प्रमाणित SMSS Admin Login आवश्यक छ।');return s;
}
function iemisEval(body){return evaluate(sites.iemis,'(async()=>{if(location.origin!=='+q(IEMIS)+'||window.top!==window)throw Error("IEMIS changed");'+body+'})()',true);}
async function arm(){
 const site=sites.iemis;if(!site?.ready)return;
 await iemisEval('const k='+q(observerKey)+';if(!globalThis[k])globalThis[k]=('+scripts.observer+')(true);return true;');
}
async function capture(school,requireLoad=false){
 await arm();
 return iemisEval('const o=globalThis['+q(observerKey)+'];let proof;try{proof=o.confirm();}catch(e){if('+q(requireLoad)+')throw e;proof=o.visibleSnapshot('+q(school)+');}if(proof.context.schoolCode!=='+q(school)+')throw Error("School mismatch");const g=('+scripts.reader+')(proof,!proof.loadConfirmed);return {...g,loadVerified:proof.loadConfirmed===true};');
}
function state(){return {view,busy,message,scope:grid?[grid.context.schoolCode,grid.context.year,'Class '+grid.context.className,grid.context.term,grid.context.section].join(' · '):'',mode:grid?.mode||'',nativeExamTerm:grid?.context?.nativeExamTerm||'',months:grid?.mode==='attendance'?attendancePeriods(grid).options:[],subjects:grid?.mode==='marks'?[...new Set(grid.columns.map(c=>c.subject))]:[],reviewedSubject,reviewedTerm,year:grid?.context.year||'',portalYear:owner?.year||'',canFetch:!!grid&&!!owner&&(owner.selectedYear===true||grid.context.year===owner.year),canEditDates:!!grid?.loadVerified&&grid.mode==='attendance'&&owner?.selectedYear===true,hasGrid:!!grid,canManual:!!grid?.loadVerified&&grid.mode==='marks'&&!!owner,canUpload:!!grid?.loadVerified,hasReview:!!review,canFill:!!handoff&&grid?.loadVerified===true,snapshot:view==='review'&&grid?{mode:grid.mode,context:grid.context,columns:grid.columns,rows:grid.rows,loadVerified:grid.loadVerified===true,editable:grid.cells?.map(row=>row.map(cell=>!!cell&&!cell.readonly&&!cell.disabled&&!cell.unavailable))}:null,review:view==='review'?review:null};}
function publish(){if(win&&!win.isDestroyed())win.webContents.send('smss:desktop:status',state());}
function layout(){
 if(!win||win.isDestroyed())return;
 const {width,height}=win.getContentBounds();for(const [name,site] of Object.entries(sites)){site.view.setBounds({x:0,y:244,width,height:Math.max(0,height-244)});site.view.setVisible(name===view);}
}
function show(name){view=name;layout();if(sites[name])sites[name].w.focus();publish();}
function makeSite(name,origin){
 const ses=electronSession.fromPartition('smss-desktop-'+name); // RAM-only cookies; kept across in-app navigation.
 ses.setPermissionRequestHandler((_w,_p,cb)=>cb(false));ses.setPermissionCheckHandler(()=>false);
 const v=new WebContentsView({webPreferences:{session:ses,nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,webviewTag:false,backgroundThrottling:false}});
 const w=v.webContents,site={origin,view:v,w,ready:false,generation:0};sites[name]=site;
 win.contentView.addChildView(v);
 w.setWindowOpenHandler(()=>({action:'deny'}));
 const deny=(e,url)=>{const u=typeof url==='string'?url:url?.url??e.url;if(!allowed(site,u))e.preventDefault();};
 w.on('will-navigate',deny);w.on('will-redirect',deny);
 w.on('will-attach-webview',e=>e.preventDefault());
 function changed(){site.generation++;site.ready=false;clear();message='Page परिवर्तन भयो। पुनः Read गर्नुहोस्।';publish();}
 w.on('did-start-navigation',(_e,_url,isInPlace,isMainFrame)=>{if(isMainFrame&&!isInPlace)changed();});
 w.on('did-navigate-in-page',(_e,_url,isMainFrame)=>{if(isMainFrame){changed();site.ready=allowed(site,w.getURL());if(name==='iemis')arm().catch(()=>{});}});
 w.on('dom-ready',()=>{site.generation++;site.ready=allowed(site,w.getURL());clear();message=site.ready?'Page तयार छ। Login वा परीक्षा छनोट गर्नुहोस्।':'Official origin required';if(name==='iemis'&&site.ready)arm().catch(()=>{});publish();});
 w.on('render-process-gone',()=>{changed();message='Browser बन्द भयो। App पुनः खोल्नुहोस्।';publish();});
 return site;
}
async function read(reload){
 clear();const start=epoch;
 const s=await portalSession();if(start!==epoch)throw Error('Session changed');
 show('iemis');await arm();
 if(reload){
  const d=await dialog.showMessageBox(win,{type:'warning',buttons:['Cancel','Load & Read'],defaultId:0,cancelId:0,message:'Official IEMIS Load पुनः चलाउने?',detail:'Unsaved IEMIS edits may be replaced. Save कहिल्यै स्वतः हुँदैन।'});
  if(d.response!==1)return;
  if(start!==epoch||!same(s,await portalSession()))throw Error('Session changed');
  await iemisEval('return globalThis['+q(observerKey)+'].beginNativeLoad('+q(s.schoolCode)+');');
 }
 let g;
 if(reload){
  const deadline=Date.now()+18000;
  while(Date.now()<deadline&&start===epoch){try{g=await capture(s.schoolCode,true);break;}catch{await new Promise(r=>setTimeout(r,250));}}
  if(!g)throw Error('Official Load पुष्टि भएन। IEMIS Load र subject छनोट जाँच्नुहोस्।');
 }else g=await capture(s.schoolCode);
 if(start!==epoch||!same(s,await portalSession())||g.context.schoolCode!==s.schoolCode)throw Error('Session changed');
 if(!['marks','attendance'].includes(g.mode))throw Error('Marks वा Attendance फाराम खोल्नुहोस्।');if(g.mode==='attendance'){if(!g.loadVerified)throw Error('Official Attendance Load पुष्टि आवश्यक छ।');attendancePeriods(g);}owner=s;grid=g;message=g.rows.length+' विद्यार्थी · '+(g.loadVerified?'Official IEMIS data read':'Read-only snapshot; Fill अघि official Load आवश्यक।');show('review');
}
async function savedReview(g,s,term,overwrite,subject){
 const {reviewSelectedForm,prepareSelectedMarks}=await import('./selected-review.mjs');
 const {prepareAttendanceReview}=await import('./attendance-review.mjs');
 const common='const p=await import("/mobile-iemis-connector/preview.mjs"),h=await import("/mobile-iemis-connector/fill-handoff.mjs");const T=globalThis.SmssIemisTransfer,grid='+q(g)+',owner='+q(s)+',selectedYear='+q(s.selectedYear===true)+';const session=async()=>({...await (selectedYear?globalThis.__SMSS_IEMIS_DESKTOP_SESSION_V2__:globalThis.__SMSS_IEMIS_MOBILE_SESSION_V1__)(),selectedYear});const readSaved=r=>(selectedYear?globalThis.__SMSS_IEMIS_DESKTOP_READ_V2__({...r,desktopRoster:grid.rows.map(row=>row.slice(0,4)),desktopMonths:'+q(g.mode==='attendance'?attendancePeriods(g,subject).months:[])+'}):globalThis.__SMSS_IEMIS_READ_SAVED_V1__(r));const reviewCapturedForm=opts=>('+reviewSelectedForm.toString()+')({...opts,requestFor:p.requestFor,sourceGrid:p.sourceGrid,registrationIds:p.registrationIds});';
 if(g.mode==='attendance')return portalEval(common+'return await ('+prepareAttendanceReview.toString()+')({T,grid,owner,examTerm:'+q(term)+',overwrite:'+q(overwrite)+',session,readSaved,reviewCapturedForm,requestFor:p.requestFor,fillDigest:h.fillDigest,fillSource:h.fillSource,fillTarget:h.fillTarget,fillChanges:h.fillChanges,monthSelection:'+q(subject)+',attendancePeriods:('+attendancePeriods.toString()+'),verifyCalendar:(request,months,allowMissing)=>('+verifyAttendanceCalendar.toString()+')({T,request,months,allowMissing,storage:localStorage,convert:date=>new DateConverter(date).toBs(),digest:h.fillDigest})});');
 return portalEval(common+'return await ('+prepareSelectedMarks.toString()+')({T,grid,owner,overwrite:'+q(overwrite)+',session,readSaved:r=>('+readSelectedSubject.toString()+')(r,'+q(subject)+',readSaved),requestFor:p.requestFor,sourceGrid:p.sourceGrid,registrationIds:p.registrationIds,reviewSelectedForm:reviewCapturedForm,fillDigest:h.fillDigest,fillSource:h.fillSource,fillTarget:h.fillTarget,fillChanges:h.fillChanges});');
}
async function editDates(subject,attendanceTerm){
 if(!grid?.loadVerified||grid.mode!=='attendance'||owner?.selectedYear!==true)throw Error('Verified attendance and selected-year portal required');
 discardReview();const g=grid,s=owner,start=epoch,period=attendancePeriods(g,subject),term=g.context.nativeExamTerm||attendanceTerm;
 if(!['first','second','third','final'].includes(term))throw Error('Attendance Term छान्नुहोस्।');
 await assertExcelScope(g,s,start,true);
 const context=Object.fromEntries(['schoolCode','year','className','term','section'].map(k=>[k,g.context[k]]));
 const request={mode:'attendance',examTerm:term,context,columns:period.columns,desktopRoster:g.rows.map(r=>r.slice(0,4)),desktopMonths:period.months,editCalendar:true};
 try{await portalEval('return await globalThis.__SMSS_IEMIS_DESKTOP_READ_V2__('+q(request)+');');throw Error('Calendar dialog did not open');}
 catch(e){if(!String(e.message||e).includes('Attendance Sync Calendar'))throw e;}
 show('portal');message='छानिएको वर्ष/महिनाको विद्यालय खुलेका मिति छान्नुहोस्। Save Calendar पछि Read SMSS थिच्नुहोस्।';
}
async function fetch(overwrite,subject,attendanceTerm){
 if(!grid||!owner)throw Error('Read IEMIS first');
 if(grid.context.year!==owner.year&&!owner.selectedYear){message='छानिएको वर्षका लागि SMSS saved-data sync हाल उपलब्ध छैन। Excel Download / Upload प्रयोग गर्नुहोस्।';show('review');return;}
 discardReview();const start=epoch,s=owner,g=grid;
 if(!same(s,await portalSession()))throw Error('Admin session changed');
 if(g.mode==='attendance'&&!['first','second','third','final'].includes(g.context.nativeExamTerm||attendanceTerm))throw Error('Attendance Term छान्नुहोस्।');
 const live=await capture(s.schoolCode,g.loadVerified===true);
 if(q(live)!==q(g))throw Error('IEMIS form changed; Read again.');
 const data=await savedReview(g,s,g.context.nativeExamTerm||attendanceTerm,overwrite,subject);
 if(start!==epoch||!same(s,await portalSession())||q(await capture(s.schoolCode,g.loadVerified===true))!==q(g))throw Error('Review scope changed');
 review=data.result;handoff=g.loadVerified===true?data.handoff:null;reviewedSubject=subject;reviewedTerm=g.mode==='attendance'?(g.context.nativeExamTerm||attendanceTerm):'';
 message=g.mode==='attendance'?'Attendance comparison तयार भयो। उपस्थित दिन जाँचेर Fill गर्नुहोस्।':(subject||'All selected subjects')+' · SMSS saved marks comparison तयार भयो। परिवर्तन जाँच्नुहोस्।';show('review');
}
async function excelTools(){
 require('./bundles/transfer.cjs');
 const h=await import('./bundles/fill-handoff.mjs');
 return {T:globalThis.SmssIemisTransfer,ExcelJS:require('exceljs'),fillTarget:h.fillTarget,fillSource:h.fillSource,fillChanges:h.fillChanges};
}
async function readExcelFile(path){
 const {open}=require('node:fs/promises'),handle=await open(path,'r');
 try{const stat=await handle.stat();if(!stat.isFile()||stat.size<=0||stat.size>5*1024*1024)throw Error('XLSX file must be under 5 MB');const data=Buffer.alloc(stat.size+1);const {bytesRead}=await handle.read(data,0,data.length,0);if(bytesRead!==stat.size)throw Error('Excel file changed; reopen');return data.subarray(0,bytesRead);}finally{await handle.close();}
}
async function assertExcelScope(g,s,start,write=false){
 if(start!==epoch||!same(s,await portalSession())||q(await capture(s.schoolCode,write||g.loadVerified===true))!==q(g))throw Error('IEMIS form or login changed; Read again');
}
async function downloadExcel(subject,blank){
 if(!grid||!owner)throw Error('Read IEMIS first');
 const g=grid,s=owner,start=epoch;
 await assertExcelScope(g,s,start);
 const bytes=await exportSample({...await excelTools(),grid:g,selection:subject,blank});
 const clean=v=>String(v).replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,50);
 const path=await dialog.showSaveDialog(win,{title:'Save IEMIS Excel sample',defaultPath:['IEMIS',g.mode,g.context.year,'Class-'+clean(g.context.className),clean(subject||'All'),blank?'Blank':'Data'].join('-')+'.xlsx',filters:[{name:'Excel Workbook',extensions:['xlsx']}]});
 if(path.canceled||!path.filePath)return;
 if(!/\.xlsx$/i.test(path.filePath))throw Error('Use .xlsx file');
 await assertExcelScope(g,s,start);
 await require('node:fs/promises').writeFile(path.filePath,bytes);
 message='Excel sample डाउनलोड भयो। Context, headings र Student ID नबदल्नुहोस्।';
}
async function uploadExcel(overwrite,subject,attendanceTerm){
 if(!grid?.loadVerified||!owner)throw Error('Verified IEMIS Load required');
 discardReview();const g=grid,s=owner,start=epoch;
 await assertExcelScope(g,s,start,true);
 const path=await dialog.showOpenDialog(win,{title:'Upload edited IEMIS Excel',properties:['openFile'],filters:[{name:'Excel Workbook',extensions:['xlsx']}]});
 if(path.canceled||!path.filePaths?.length){message='Excel upload रद्द भयो।';return;}
 const file=path.filePaths[0];if(!/\.xlsx$/i.test(file))throw Error('Only .xlsx supported');
 const bytes=await readExcelFile(file);
 const data=await prepareExcel({...await excelTools(),grid:g,selection:subject,examTerm:attendanceTerm,overwrite,bytes});
 await assertExcelScope(g,s,start,true);
 review=data.result;handoff=data.handoff;reviewedSubject=subject;reviewedTerm=g.mode==='attendance'?(g.context.nativeExamTerm||attendanceTerm):'';
 excelReview={file,hash:workbookDigest(bytes),source:data.source};
 message='Excel preview तयार भयो। '+review.changes.length+' परिवर्तन जाँच्नुहोस्। Save स्वतः हुँदैन।';show('review');
}
async function manualReview(overwrite,subject,drafts){
 if(!grid?.loadVerified||grid.mode!=='marks'||!owner||view!=='review')throw Error('Verified Marks Load required');
 discardReview();const g=grid,s=owner,start=epoch;
 await assertExcelScope(g,s,start,true);
 const data=await prepareManual({...await excelTools(),grid:g,selection:subject,overwrite,drafts});
 await assertExcelScope(g,s,start,true);
 review={...data.result,sourceKind:'manual'};handoff=data.handoff;reviewedSubject=subject;
 excelReview={bytes:data.bytes,hash:workbookDigest(data.bytes),source:data.source};
 message='Manual marks review तयार भयो। '+review.changes.length+' परिवर्तन जाँच्नुहोस्। Save स्वतः हुँदैन।';show('review');
}
async function fill(overwrite,subject,attendanceTerm){
 if(!handoff||!review||!owner||!grid||!grid.loadVerified||view!=='review'||handoff.overwrite!==overwrite||reviewedSubject!==subject||grid.mode==='attendance'&&reviewedTerm!==(grid.context.nativeExamTerm||attendanceTerm))throw Error('Verified review required');
 const s=owner,h=handoff,g=grid,start=epoch,manual=excelReview;
 const d=await dialog.showMessageBox(win,{type:'warning',buttons:['Cancel','Fill form only'],defaultId:0,cancelId:0,message:review.changes.length+' field IEMIS form मा भर्ने?',detail:(manual?(manual.bytes?'Source: manual marks entry (not SMSS saved data). ':'Source: manually edited Excel (not SMSS saved data). '):'Source: saved SMSS data. ')+'विद्यालय, कक्षा, Term र समीक्षा गरिएको मान मिलेको हुनुपर्छ। IEMIS Save स्वतः हुँदैन।'});
 if(d.response!==1)return;
 try{
  if(start!==epoch||!same(s,await portalSession())||q(await capture(s.schoolCode,true))!==q(g))throw Error('Review changed');
  const packet=manual?await (async()=>{const bytes=manual.bytes||await readExcelFile(manual.file);if(workbookDigest(bytes)!==manual.hash||manual.hash!==h.workbookHash)throw Error('Excel file changed; upload again');const fresh=await prepareExcel({...await excelTools(),grid:g,selection:subject,examTerm:attendanceTerm,overwrite,bytes});if(q(fresh.handoff)!==q(h)||q(fresh.source)!==q(manual.source))throw Error('Excel review changed');return {handoff:h,source:fresh.source,confirmed:true};})():await (async()=>{const fresh=await savedReview(g,s,reviewedTerm,overwrite,subject);if(q(fresh.handoff)!==q(h))throw Error('Saved source, selected year or calendar changed');return {handoff:h,source:fresh.source,confirmed:true};})();
  if(start!==epoch||!same(s,await portalSession())||q(await capture(s.schoolCode,true))!==q(g))throw Error('Review changed');
  // The writer verifies all three hashes again and never invokes Save.
  show('iemis');
  const result=await iemisEval('const o=globalThis['+q(observerKey)+'];const proof=o.observation();return await ('+(g.mode==='attendance'?scripts.attendanceWriter:scripts.writer)+')(proof,'+q(packet)+',()=>location.origin==='+q(IEMIS)+'&&window.top===window);');
  if(!result?.filled||result.saved!==false)throw Error('Fill result invalid');
  message='Fill complete. आधिकारिक IEMIS मा अङ्क समीक्षा गर्नुहोस्। Save स्वतः भएको छैन।';
 }finally{clear();}
}
ipcMain.handle('smss:desktop:command',async(event,action,overwrite=false,subject='',attendanceTerm='',drafts=null)=>{
 if(!win||event.sender!==win.webContents||event.senderFrame?.url!==SHELL)throw Error('Untrusted command');
 if(action==='status')return state();
 if(busy)return state();
 if(!['portal','iemis','read','load','fetch','review','fill','clear','invalidate','sample','blankSample','upload','dates','manual'].includes(action)||typeof overwrite!=='boolean'||typeof subject!=='string'||subject.length>200||!['','first','second','third','final'].includes(attendanceTerm))throw Error('Invalid command');
 if(action==='manual'){if(!Array.isArray(drafts)||drafts.length>15000||Buffer.byteLength(q(drafts))>MAX)throw Error('Invalid manual drafts');}
 busy=true;publish();
 try{
  switch(action){
   case 'portal':clear();show('portal');message='SMSS Portal · IEMIS session खुलै छ।';break;
   case 'iemis':clear();show('iemis');if(!iemisOpened){iemisOpened=true;try{await sites.iemis.w.loadURL(IEMIS+'/');}catch(e){iemisOpened=false;throw e;}}await arm();message='IEMIS मा Login गरी Class/Term/Subject Load गर्नुहोस्।';break;
   case 'read':await read(false);break;
   case 'load':await read(true);break;
   case 'fetch':await fetch(overwrite,subject,attendanceTerm);break;
   case 'dates':await editDates(subject,attendanceTerm);break;
   case 'sample':await downloadExcel(subject,false);break;
   case 'blankSample':await downloadExcel(subject,true);break;
   case 'upload':await uploadExcel(overwrite,subject,attendanceTerm);break;
   case 'manual':await manualReview(overwrite,subject,drafts);break;
   case 'review':if(grid)show('review');break;
   case 'fill':await fill(overwrite,subject,attendanceTerm);break;
   case 'clear':clear();message='Importer Data खाली भयो। IEMIS/SMSS का वास्तविक अङ्क र Login यथावत् छन्। पुनः Read IEMIS गर्नुहोस्।';show('review');break;
   case 'invalidate':discardReview();if(grid)show('review');message='IEMIS डाटा यथावत्। छानिएको विषय वा अवधिको Read SMSS गर्नुहोस्।';break;
  }
 }catch(e){const error=String(e.message||e);if(action==='manual'){discardReview();message='Manual review रोकियो: '+error.slice(0,180);throw Error(message);}else if(action==='fetch'&&grid?.mode==='attendance'&&error.includes('Attendance Sync Calendar')||action==='fetch'&&grid?.mode==='attendance'&&error.includes('calendar date is outside')){discardReview();show('portal');message='Attendance Sync Calendar मा वास्तविक विद्यालय-दिन सुरक्षित गर्नुहोस्। त्यसपछि IEMIS Workspace मा फर्केर पुनः Read गर्नुहोस्।';}else{clear();if(view==='review')show(iemisOpened?'iemis':'portal');message='काम रोकियो: '+error.slice(0,180);}}
 finally{busy=false;publish();}
 return state();
});
app.whenReady().then(async()=>{
 win=new BrowserWindow({title:'SMSS Exam Portal Desktop',icon:join(__dirname,'build','icon.ico'),width:1380,height:900,minWidth:980,minHeight:650,autoHideMenuBar:true,webPreferences:{preload:join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,webviewTag:false}});
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',e=>e.preventDefault());
 win.webContents.on('will-attach-webview',e=>e.preventDefault());
 makeSite('portal',PORTAL);makeSite('iemis',IEMIS);
 win.on('resize',layout);win.on('closed',()=>{clear();for(const s of Object.values(sites))if(!s.w.isDestroyed())s.w.close();win=null;});
 await win.loadFile(join(__dirname,'shell.html'));show('portal');
 await sites.portal.w.loadURL(PORTAL+'/').catch(()=>{message='Portal खोल्न सकिएन। Internet जाँच्नुहोस्।';publish();});
});
app.on('window-all-closed',()=>app.quit());
