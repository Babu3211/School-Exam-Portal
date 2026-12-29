// The bell on Home: how many notices wait, and what they are. Read only.
// A Teacher's notices are the subjects whose marks are still to be entered (teacher-missing-marks.mjs). The School
// Admin's are one for each class and examination with marks still missing, and the end of the paid year.
import {loadMissingMarks} from './teacher-missing-marks.mjs';
const rows=(terms,line)=>terms.flatMap(t=>line(t).map(r=>({...r,term:t.term,termName:t.name})));

export const teacherNotices=terms=>rows(terms,t=>t.todo.map(r=>({title:'Class '+r.classId+' — '+r.subject,detail:t.name+': '+r.left+' विद्यार्थीको अङ्क बाँकी।',classId:r.classId,subjectId:r.subjectId})));

export function schoolNotices(terms){
 return rows(terms,t=>{
  const classes=new Map();for(const r of [...t.todo,...t.admin]){if(!classes.has(r.classId))classes.set(r.classId,[]);classes.get(r.classId).push(r)}
  return [...classes].sort((a,b)=>a[0]-b[0]).map(([classId,list])=>({classId,title:'Class '+classId+' — '+t.name,detail:list.length+' विषयको अङ्क बाँकी: '+list.map(r=>r.subject+(r.state==='todo'&&r.entered?' ('+r.entered+'/'+r.total+')':'')).join(', ')+'।'}));
 });
}

// Every active subject of the school, counted the way a teacher's own notice counts. The lists come in two requests;
// the rest a few at a time, so that the pages the Admin opens meanwhile are not held up.
export async function loadSchoolNotices({schoolId,readDocument,list,assertSession=()=>{},atOnce=12}){
 const base='schools/'+schoolId+'/',known=new Map();
 const [subjects,settings]=await Promise.all([list('subjects'),list('mark_settings')]);assertSession();
 for(const [name,docs] of [['subjects',subjects],['mark_settings',settings]])for(const {id,...data} of docs)known.set(base+name+'/'+id,data);
 const waiting=[];let busy=0;
 const next=()=>{while(busy<atOnce&&waiting.length){const {path,done,bad}=waiting.shift();busy++;Promise.resolve().then(()=>{assertSession();return readDocument(path)}).then(done,bad).finally(()=>{busy--;next()})}};
 const read=path=>/\/(?:subjects|mark_settings)\/[^/]+$/.test(path)?Promise.resolve(known.get(path)??null):new Promise((done,bad)=>{waiting.push({path,done,bad});next()});
 const duties=subjects.filter(s=>s.active===true&&typeof s.class==='string').map(s=>({classId:s.class,subjectId:s.id}));
 return schoolNotices((await loadMissingMarks({schoolId,duties,readDocument:read,assertSession})).terms);
}

const STYLE=`#homeNotices{box-sizing:border-box;width:min(520px,calc(100vw - 20px));max-width:none;max-height:min(80vh,80dvh);padding:0;border:0;border-radius:14px;color:#193550;background:#fff;box-shadow:0 18px 60px #0b2a4a66;overflow:hidden}
#homeNotices[open]{display:flex;flex-direction:column}#homeNotices::backdrop{background:#0b2a4a80}
#homeNotices header{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#6259ca;color:#fff;padding:10px 10px 10px 16px;margin:0;border-radius:0}#homeNotices h2{margin:0;font-size:18px;color:#fff}
#homeNotices header button{font:inherit;font-weight:650;min-height:40px;padding:6px 14px;border:0;border-radius:8px;background:#ffffff2b;color:#fff;cursor:pointer}
#homeNotices ul{list-style:none;margin:0;padding:8px 12px 14px;overflow:auto;overscroll-behavior:contain}
#homeNotices li{margin:7px 0}#homeNotices li>*{display:block;box-sizing:border-box;width:100%;text-align:left;font:inherit;color:inherit;border:1px solid #dbe5f0;border-radius:10px;background:#f8faff;padding:10px 12px;overflow-wrap:anywhere}
#homeNotices li button{cursor:pointer}#homeNotices li button:hover,#homeNotices li button:focus-visible{background:#ebecf9;border-color:#a9a3e6}
#homeNotices b,#homeNotices small{display:block;line-height:1.5}#homeNotices small{margin-top:2px;font-size:13px;color:#53677f}#homeNotices>p{margin:0;padding:18px 16px;line-height:1.6}
@media print{#homeNotices{display:none!important}}`;

// set(null): not known yet, no number is shown. set([]): nothing waits. extra(): notices known elsewhere on the page.
export function mountNoticeBell({doc,bell,badge,open,extra=()=>[]}){
 const make=(tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e};
 let items=null,dialog=null;
 const all=()=>[...extra(),...(items??[])];
 const close=()=>{if(dialog?.open)dialog.close()};
 function show(){
  if(!dialog){dialog=make('dialog');dialog.id='homeNotices';dialog.setAttribute('aria-labelledby','homeNoticesTitle');doc.head.append(make('style',STYLE));doc.body.append(dialog)}
  const header=make('header'),title=make('h2','Notifications'),shut=make('button','Close'),found=all();
  title.id='homeNoticesTitle';shut.type='button';shut.onclick=close;header.append(title,shut);
  let body;
  if(found.length){body=make('ul');for(const n of found){const li=make('li'),box=make(open&&n.classId?'button':'div');if(open&&n.classId){box.type='button';box.onclick=()=>{close();open(n)}}box.append(make('b',n.title),make('small',n.detail));li.append(box);body.append(li)}}
  else body=make('p',items?'अहिले कुनै सूचना बाँकी छैन।':'सूचना जाँच हुँदैछ…');
  dialog.replaceChildren(header,body);if(!dialog.open)dialog.showModal();
 }
 function draw(){
  const n=all().length;badge.hidden=!n;badge.textContent=n>99?'99+':String(n);bell.setAttribute('aria-label',n?'Notifications: '+n:'Notifications');
  if(dialog?.open)show();
 }
 bell.onclick=show;draw();
 return {set(next){items=next;draw()},refresh:draw,close,reset(){items=null;close();draw()}};
}
