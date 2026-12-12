const {chromium}=require('playwright-core'),fs=require('fs');
(async()=>{let b=await chromium.launch({channel:'chrome'});try{
let p=await b.newPage();
await p.route('**/*',async r=>{let path=new URL(r.request().url()).pathname.slice(1);if(!path)return r.fulfill({contentType:'text/html',body:'<div id="host"></div>'});if(!/^[\w.-]+$/.test(path)||!fs.existsSync('v47/'+path))return r.abort();await r.fulfill({contentType:'text/javascript',body:fs.readFileSync('v47/'+path,'utf8')+(path==='native-marks-entry-view.mjs'?'\nexport {arrangeNativeEntryMode};':'')})});
await p.goto('http://localhost/');
const form=fs.readFileSync('v47/index.html','utf8').split('id="onlineResultPanel" hidden>')[1].split('</div></div>')[0]+'</div>';
for(let width of [320,390,1100]){
 await p.setViewportSize({width,height:850});
 for(let role of ['teacher','school_admin','viewer']){
 const result=await p.evaluate(async role=>{
 const host=document.getElementById('host');
 const m=await import('./native-primary-assessment-view.mjs');
 const stop=m.mountNativePrimaryAssessment({host,connection:{},member:{role},isCurrent:()=>true,authorization:Promise.resolve(false),destination:new URL('/primary-assessment.html',location.href)});
 const root=host.firstChild.shadowRoot,$=id=>root.getElementById(id);
 $('referenceArea').hidden=false;$('portfolioArea').hidden=role==='teacher';$('teacherWorksheet').hidden=role!=='teacher';$('adminDraftArea').hidden=role!=='school_admin';
 (await import('./native-academic-presentation.mjs')).installNativeAcademicPresentation({host,pathname:'/primary-assessment.html'});
 const fields=role==='teacher'?['teacherGrade','teacherSubject','teacherTheme']:['portfolioGrade','portfolioStudent'];
 const ids=Array.from(root.querySelectorAll('[id]'),e=>e.id);
 const ok=new Set(ids).size===ids.length&&fields.every(id=>$(id).getBoundingClientRect().width>80)&&!$('referenceArea').querySelector('details').open;
 const out=[...root.querySelectorAll('input,button,select')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).map(e=>e.id);
 stop();return {ok,out};
 },role);console.log(width,role,result);if(!result.ok||result.out.length)throw Error('Assessment layout');
 }
}
await p.evaluate(async html=>{
 const host=document.getElementById('host');host.innerHTML='<input id="dashboardSchool" value="123456789"><div id="onlineResultPanel">'+html+'</div>';
 const $=id=>document.getElementById('onlineResult'+id);
 const {installResult}=await import('./online-result.mjs');
 let resolve;
 const ctrl=installResult(document,async sid=>({schoolId:sid,active:true,exams:[{schoolId:sid,active:true,year:'2083',classId:'4',id:'x',version:'v1',name:'First Term'}]}));
 await ctrl.load();
 for(const [key,value] of [['Year','2083'],['Class','4'],['Exam','0']]){$(key).value=value;$(key).onchange()}
 if($('SearchBtn').disabled)throw Error('lookup disabled');
 $('Code').value='bad';await $('SearchBtn').onclick();
 if($('Output').children.length||!$('Message').textContent.includes('मिलेन'))throw Error('wrong code');
 $('Code').value='redacted';document.getElementById('dashboardSchool').dispatchEvent(new Event('input'));
 if($('Code').value||!$('SearchBtn').disabled||$('Exam').options.length!==1)throw Error('stale school');
},form);
console.log('PASS result form and school switch');
}finally{await b.close()}})()
