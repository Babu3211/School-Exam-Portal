// Marks a teacher still has to enter, by examination, class and subject. Read only: it counts what is saved in the
// Main Ledger against today's list of students, and never changes a record.
import {isLedgerClass,LEDGER_TERMS,savedRowIds} from './class-scope.mjs';
import {expectedLedgerRoster} from './elective-roster-manifest.mjs';
import {englishSubjectName} from './subject-english-name.mjs';
import {EXAM_YEAR} from './exam-choice.mjs';
export const REMIND_EVERY_MS=30*60*1000;
export const REMINDER_DOC='marks_reminder'; // school_settings/marks_reminder: {schoolId, off:[terms]}, written by the School Admin
export const TERM_NAMES=Object.freeze({'1st':'First Term','2nd':'Second Term','3rd':'Third Term',final:'Final Term'});
export const reminderOff=doc=>Array.isArray(doc?.off)?doc.off.filter(t=>LEDGER_TERMS.includes(t)):[];
const order=(a,b)=>Number(a.classId)-Number(b.classId)||a.subject.localeCompare(b.subject,'en');
const filled=v=>typeof v==='number'&&Number.isFinite(v);

// One class, subject and examination. state: done | todo (the teacher can enter it) | admin (the School Admin must act first).
export function markWork({schoolId,classId,subjectId,subject,term,manifest,elective,settings,saved}){
 const row={classId,subjectId,term,subject:englishSubjectName(subject.name)??subject.name};
 if(settings?.active!==true||!Array.isArray(settings.components)||!settings.components.length)return {...row,state:'admin',reason:'पूर्णाङ्क राखिएको छैन।'};
 let ids;try{ids=expectedLedgerRoster({schoolId,classId,subjectId,subjectName:subject.name,manifest,elective})}
 catch{return {...row,state:'admin',reason:manifest?.ids?.length?'यो विषय पढ्ने विद्यार्थीको सूची मिलेको छैन।':'कक्षाको विद्यार्थी सूची छैन।'}}
 if(!ids.length)return null;
 const entries=saved?.draft?.entries,keys=savedRowIds(saved?.draft),rows=Array.isArray(entries)?entries:Object.values(entries??{});
 const complete=new Set(keys.filter((id,i)=>rows[i]?.isAbsent===true||settings.components.every(c=>filled(rows[i]?.values?.[c.key]))));
 const left=ids.filter(id=>!complete.has(id));
 return {...row,state:left.length?'todo':'done',total:ids.length,entered:ids.length-left.length,left:left.length,saved:!!saved,
  names:saved&&left.length?left.map(id=>manifest.names?.[id]).filter(Boolean).sort((a,b)=>a.localeCompare(b,'en')):[]};
}

// An examination counts once the School Admin has added it, or once this teacher has marks saved in it,
// unless the School Admin turned its notice off in Examinations.
export async function loadMissingMarks({schoolId,duties,readDocument,assertSession=()=>{}}){
 const base='schools/'+schoolId+'/',read=async path=>{const d=await readDocument(base+path);assertSession();return d};
 const work=[];const seen=new Set();
 for(const d of duties??[]){const key=d.classId+'_'+d.subjectId;if(d.subjectId!=='attendance'&&isLedgerClass(d.classId)&&!seen.has(key)){seen.add(key);work.push({...d,key})}}
 if(!work.length)return {terms:[],available:true};
 const [school,choice,exams]=await Promise.all([readDocument('schools/'+schoolId),read('school_settings/'+REMINDER_DOC),Promise.all(LEDGER_TERMS.map(t=>read('exams/'+t)))]);assertSession();
 // Without the shared ledger the teacher's marks are private drafts for the Admin: nothing can be counted here.
 if(school?.rosterManifestMode!=='ready'||school.sparkReviewedClassSavesEnabled!==true||school.sparkAssignedTeacherInternalSaveEnabled!==true)return {terms:[],available:false};
 if(school.academicWriteFrozen!==undefined&&school.academicWriteFrozen!==false)return {terms:[],available:true}; // marks are closed: nobody can enter them now
 const off=reminderOff(choice),terms=LEDGER_TERMS.filter(t=>!off.includes(t));
 const classes=[...new Set(work.map(d=>d.classId))],manifests=new Map();
 await Promise.all([
  ...classes.map(async c=>manifests.set(c,await read('class_roster_manifests/'+c))),
  ...work.map(async d=>{
   [d.subject,d.elective,d.settings]=await Promise.all([read('subjects/'+d.subjectId),Number(d.classId)>=9?read('elective_roster_manifests/'+d.key):null,Promise.all(terms.map(t=>read('mark_settings/'+d.key+'_'+t)))]);
  })]);
 const active=work.filter(d=>d.subject?.schoolId===schoolId&&d.subject.class===d.classId&&d.subject.active===true&&typeof d.subject.name==='string');
 // The Rules allow a teacher to ask for a ledger only where full marks are set.
 await Promise.all(active.map(async d=>{d.saves=await Promise.all(terms.map((t,i)=>d.settings[i]?.active===true?read('spark_reviewed_class_saves/'+d.key+'_'+t):null))}));
 const result=[];
 for(const [i,term] of terms.entries()){
  if(exams[LEDGER_TERMS.indexOf(term)]?.schoolId!==schoolId&&!active.some(d=>d.saves[i]))continue;
  const rows=active.map(d=>markWork({schoolId,classId:d.classId,subjectId:d.subjectId,subject:d.subject,term,manifest:manifests.get(d.classId),elective:d.elective??undefined,settings:d.settings[i],saved:d.saves[i]})).filter(Boolean).sort(order);
  const of=state=>rows.filter(r=>r.state===state),sum=(list,key)=>list.reduce((n,r)=>n+r[key],0),counted=rows.filter(r=>r.state!=='admin');
  result.push({term,name:TERM_NAMES[term]+' '+EXAM_YEAR,todo:of('todo'),done:of('done'),admin:of('admin'),total:sum(counted,'total'),entered:sum(counted,'entered'),left:sum(counted,'left')});
 }
 return {terms:result,available:true};
}

const STYLE=`#missingMarksNotice{border:1px solid #f0b429;border-left:6px solid #e08600;background:#fff8e6;color:#4a3200;border-radius:12px;padding:12px 14px;margin:12px 0;display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px}
#missingMarksNotice[hidden]{display:none}#missingMarksNotice.done{border-color:#9ad0a8;border-left-color:#2e8b47;background:#effaf2;color:#1d5230}
#missingMarksNotice p{margin:0;flex:1 1 220px;line-height:1.5}#missingMarksNotice button,#missingMarksDialog button{font:inherit;font-weight:650;min-height:44px;padding:8px 14px;border:0;border-radius:8px;background:#1764b2;color:#fff;cursor:pointer}
#missingMarksDialog{box-sizing:border-box;width:min(640px,calc(100vw - 20px));max-width:none;max-height:min(86vh,86dvh);padding:0;border:0;border-radius:14px;color:#193550;box-shadow:0 18px 60px #0b2a4a66;overflow:hidden}
#missingMarksDialog[open]{display:flex;flex-direction:column}#missingMarksDialog::backdrop{background:#0b2a4a80}
#missingMarksDialog header{background:#b45f00;color:#fff;padding:12px 16px;border-radius:0;margin:0}#missingMarksDialog h2{margin:0;font-size:19px;color:#fff}#missingMarksDialog header p{margin:4px 0 0;font-size:14px;line-height:1.5;color:#fff}
#missingMarksDialog .mm-body{overflow:auto;padding:4px 14px 12px;overscroll-behavior:contain}#missingMarksDialog h3{margin:14px 0 4px;font-size:16px}#missingMarksDialog .mm-sum{margin:0 0 8px;font-size:14px}
#missingMarksDialog ul{list-style:none;margin:0;padding:0}#missingMarksDialog li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;align-items:center;border:1px solid #dbe5f0;border-radius:10px;padding:9px 11px;margin:7px 0}
#missingMarksDialog li b,#missingMarksDialog li small{overflow-wrap:anywhere}#missingMarksDialog li small{display:block;margin-top:2px;font-size:13px;line-height:1.5;color:#7a3d00}#missingMarksDialog .mm-count{font-weight:700;white-space:nowrap;text-align:center;margin-bottom:5px}
#missingMarksDialog details{margin:8px 0;font-size:14px}#missingMarksDialog summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:650;color:#175eb5}
#missingMarksDialog footer{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:10px 14px;margin:0;border-top:1px solid #dbe5f0;background:#fff}#missingMarksDialog footer small{flex:1 1 200px;line-height:1.5}
@media print{#missingMarksNotice,#missingMarksDialog{display:none!important}}`;

// The notice on Home and the box that comes back until the work is done.
// changed: told what is left after every count; load: reads afresh; open: opens Marks Entry on a class and term; mayShow: the page is free to be covered now.
export function mountMissingMarks({doc,after,load,open,mayShow,isCurrent,changed=()=>{},now=Date.now,every=REMIND_EVERY_MS,tick=60_000}){
 const make=(tag,text,cls)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
 const button=(text,act)=>{const b=make('button',text);b.type='button';b.onclick=act;return b};
 const style=make('style',STYLE),notice=make('section'),dialog=make('dialog');
 notice.id='missingMarksNotice';notice.hidden=true;notice.setAttribute('role','status');notice.setAttribute('aria-label','Marks Entry Notice');
 dialog.id='missingMarksDialog';dialog.setAttribute('aria-labelledby','missingMarksTitle');
 doc.head.append(style);after.after(notice);doc.body.append(dialog);
 let data=null,stopped=false,request=0,due=0;
 const live=()=>!stopped&&isCurrent();
 const pending=()=>data?.terms.filter(t=>t.todo.length)??[];
 const say=(text,label,act,done=false)=>{notice.classList.toggle('done',done);notice.replaceChildren(make('p',text),...(label?[button(label,act)]:[]));notice.hidden=false};
 const close=()=>{if(dialog.open)dialog.close()};
 dialog.addEventListener('close',()=>{due=now()+every});
 function draw(){
  const left=pending();changed(left);
  if(!left.length){close();if(data.terms.some(t=>t.done.length)&&!data.terms.some(t=>t.admin.length))say('✓ '+data.terms.map(t=>t.name).join(', ')+' को तपाईंले राख्नुपर्ने सबै अङ्क राखिसकियो।',null,null,true);else notice.hidden=true;return}
  say('⚠ अङ्क राख्न बाँकी: '+left.map(t=>t.name+': '+t.todo.length+' विषयमा '+t.left+' जनाको').join(' · ')+'।','View',show);
  const header=make('header'),title=make('h2','Marks Entry Pending'),body=make('div',undefined,'mm-body'),footer=make('footer');title.id='missingMarksTitle';
  header.append(title,make('p','तपाईंले राख्नुपर्ने अङ्क अझै बाँकी छ। कृपया समयमै राख्नुहोस्।'));
  for(const t of left){
   const list=make('ul');
   for(const r of t.todo){
    const li=make('li'),what=make('div');what.append(make('b','Class '+r.classId+' — '+r.subject));
    what.append(make('small',r.saved?r.left+' विद्यार्थीको अङ्क बाँकी'+(r.names.length?': '+r.names.join(', '):'')+'।':'अहिलेसम्म कुनै अङ्क Save भएको छैन, '+r.left+' विद्यार्थीको बाँकी।'));
    const side=make('div');side.append(make('div',r.entered+' / '+r.total,'mm-count'));
    const go=button('Enter Marks',()=>{close();open({classId:r.classId,subjectId:r.subjectId,term:t.term})});go.setAttribute('aria-label','Enter Marks: Class '+r.classId+' '+r.subject+' '+t.name);side.append(go);
    li.append(what,side);list.append(li);
   }
   body.append(make('h3',t.name),make('p','राखिएको '+t.entered+' / '+t.total+' · बाँकी '+t.left+' · बाँकी विषय '+t.todo.length+'।','mm-sum'),list);
   for(const [rows,label,text] of [[t.done,'Completed Subjects',r=>r.entered+' / '+r.total],[t.admin,'Waiting for School Admin',r=>r.reason]])if(rows.length){
    const more=make('details'),ul=make('ul');more.append(make('summary',label+' ('+rows.length+')'),ul);
    for(const r of rows){const li=make('li');li.append(make('b','Class '+r.classId+' — '+r.subject),make('span',text(r)));ul.append(li)}
    body.append(more);
   }
  }
  footer.append(make('small','सबै अङ्क नराखुन्जेल यो सूचना बेलाबेलामा देखिन्छ।'),button('Later',close));
  const at=dialog.querySelector('.mm-body')?.scrollTop??0;dialog.replaceChildren(header,body,footer);body.scrollTop=at;
 }
 function show(){if(live()&&pending().length&&!dialog.open){dialog.showModal();dialog.querySelector('.mm-body').scrollTop=0}}
 async function check(){
  const mine=++request;
  try{const fresh=await load();if(mine!==request||!live())return false;data=fresh;draw();return true}
  catch{if(mine===request&&live()&&!data)say('बाँकी अङ्क जाँच्न सकिएन।','Check Again',()=>{void check().then(ok=>{if(ok)show()})});return false}
 }
 const free=()=>live()&&!doc.hidden&&!doc.querySelector('dialog[open]')&&mayShow();
 let working=false;
 async function remind(){
  if(working||now()<due||!free())return;
  working=true;try{const ok=await check();if(ok&&!pending().length)due=now()+every;else if(ok&&free())show();else due=now()+tick}finally{working=false}
 }
 const timer=setInterval(()=>{void remind()},tick),seen=()=>{if(!doc.hidden)void remind()};
 doc.addEventListener('visibilitychange',seen);void remind();
 // The first look must fill the notice even while another page is open.
 if(!working)void check();
 return {
  // Home is shown again, for example after Marks Entry: count afresh, and remind only when it is time.
  home(){if(!live())return;if(now()>=due&&free()&&!working)void remind();else void check()},
  close,
  stop(){stopped=true;request++;clearInterval(timer);doc.removeEventListener('visibilitychange',seen);close();notice.remove();dialog.remove();style.remove()}
 };
}
