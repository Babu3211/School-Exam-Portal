const {chromium}=require('playwright-core'),fs=require('fs');
(async()=>{let b=await chromium.launch({channel:'chrome'});try{
let p=await b.newPage();
await p.route('**/*',async r=>{let path=new URL(r.request().url()).pathname.slice(1);if(!path)return r.fulfill({contentType:'text/html',body:'<div id="host"></div>'});if(!/^[\w.-]+$/.test(path)||!fs.existsSync('v47/'+path))return r.abort();await r.fulfill({contentType:'text/javascript',body:fs.readFileSync('v47/'+path,'utf8')+(path==='native-marks-entry-view.mjs'?'\nexport {arrangeNativeEntryMode};':'')})});
await p.goto('http://localhost/');
for(let width of [320,375,390,430,1100]){
await p.setViewportSize({width,height:850});
for(let name of ['marks-entry','mark-ledger','grade-ledger','grade-sheet']){
let info=await p.evaluate(async name=>{
const host=document.getElementById('host'),entry=name==='marks-entry',member={role:'school_admin',schoolId:'123456789'},options={host,connection:{},member,isCurrent:()=>true,authorization:Promise.resolve(false),destination:new URL('/'+name+'.html',location.href)};
const mod=await import(entry?'./native-marks-entry-view.mjs':'./native-grade-report-view.mjs');
(entry?mod.mountNativeMarksEntry:mod.mountNativeGradeReport)(options);
const root=host.firstChild.shadowRoot,$=id=>root.getElementById(id);
if(entry){(await import('./v46-grid-workspace.mjs')).mountV46GridWorkspace({...options,root});mod.arrangeNativeEntryMode(root)}
$(entry?'work':'reportArea').hidden=false;
(await import('./native-academic-presentation.mjs')).installNativeAcademicPresentation({host,pathname:options.destination.pathname});
if(!entry)(await import('./report-screen-presentation.mjs')).installReportScreenStyle(root);
const cls=$('schoolClass'),term=$('term'),rect=e=>e.getBoundingClientRect();
let overflow=[...root.querySelectorAll('button,select,input,a')].filter(x=>rect(x).right>innerWidth+1).map(x=>x.id||x.textContent);
const pair=(a,b)=>Math.abs(a.y-b.y)<2&&Math.abs(a.width-b.width)<2&&Math.abs(a.height-b.height)<2&&b.x-a.right>=6;
if(innerWidth<=700){
 const items=entry?[$('v46AllSubjectsMode'),$('v46SingleSubjectMode'),$('v46GridLoad'),$('v46GridSample'),$('v46GridExport'),$('v46GridFile').closest('label')]:[...root.querySelectorAll('.report-tabs a')];
 for(let i=0;i<items.length;i+=2)if(!pair(rect(items[i]),rect(items[i+1])))throw Error('pair '+name+' '+innerWidth+' '+JSON.stringify(items.map(rect)));
 if(!pair(rect(cls),rect(term)))throw Error('class term pair '+name);
}
if(entry&&getComputedStyle($('v46GridLoad').parentElement).gap!=='8px')throw Error('gap');
let result=[document.documentElement.scrollWidth,overflow,rect(cls).width,rect(term).y===rect(cls).y,rect($(entry?'v46GridLoad':'load')).width];
if(entry){$('v46SingleSubjectMode').click();if($('subjectId').closest('label').hidden)throw Error('subject hidden');$('v46AllSubjectsMode').click()}
return result;
},name); console.log(width,name,info);if(info[0]>width||info[1].length||info[2]<100||!info[3]||!info[4])throw Error('Layout '+name)
}}
}finally{await b.close()}})()
