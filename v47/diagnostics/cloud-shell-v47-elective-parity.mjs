// SMSS (school 300160003): V46 <-> V47 parity for Classes 8, 9 and 10 —
// elective (ऐच्छिक) subjects, Assessment Settings and marks.
//
// Reads V46 (exam-portal-smss-95016, read only, never written) and V47 live.
// Default = REPORT + PREVIEW ONLY, no writes.
// --apply  = create-only writes in V47 (currentDocument.exists=false):
//   (a) V47 subject for an active V46 class-subject row that V47 lacks
//       (only when no V47 subject of the same class has the same name key);
//   (b) V47 Assessment Setting for (class, subject, term) when the term is in
//       use for that class and V46 shows that subject, built from the V46
//       saved setting with the same reviewed function the migration used;
//   (c) V46 marks documents missing in V47 (e.g. entered in V46 after the
//       migration), transformed exactly as the migration did.
// Never updates or deletes anything. Student optional choices and marks that
// differ between V46 and V47 are REPORTED only.
//
// Usage (Cloud Shell, repo checkout):
//   node v47/diagnostics/cloud-shell-v47-elective-parity.mjs            # report + preview
//   node v47/diagnostics/cloud-shell-v47-elective-parity.mjs --apply    # create-only
//   node v47/diagnostics/cloud-shell-v47-elective-parity.mjs --self-test
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {SOURCE,TARGET,SID,root,enc,dec,canon,canonicalClass,transferStatus,subjectKey,subjectDocId} from './cloud-shell-v46-to-v47-migrate.mjs';
import {prepareReviewableLegacySettingsEditor} from '../preview-v46-mark-settings-migration.mjs';
import {isActiveEnrolledStudent} from '../student-enrollment-status.mjs';

export const CLASSES=['8','9','10'];
const TERMS={first:'1st',second:'2nd',third:'3rd',annual:'final'};
const GROUP=c=>['6','7','8'].includes(c)?'6-8':['9','10'].includes(c)?'9-10':null;
const plain=f=>Object.fromEntries(Object.entries(f??{}).map(([k,v])=>[k,dec(v)]));
// V46 index.html canonicalSubjectKey / optionalSlotForSubject / studentOptionalSubject
const key46=v=>{const r=String(v??'').trim().toLocaleLowerCase().replace(/\s+/g,' ');return ['स्थानीय','स्थानीय विषय','local','local subject','हाम्रो धुनिबेँशी','hamro dhunibeshi','hamro dhunibesi'].includes(r)?'हाम्रो धुनिबेँशी':r};
export function slotOf(subject){const v=String(subject??'').trim().toLocaleLowerCase();if(/ऐच्छिक\s*(?:प्रथम|पहिलो|१)|optional\s*(?:i|1|first)\b|\bopt\.?\s*i\b/.test(v))return 'optionalSubject1';if(/ऐच्छिक\s*(?:द्वितीय|दोस्रो|२)|optional\s*(?:ii|2|second)\b|\bopt\.?\s*ii\b/.test(v))return 'optionalSubject2';return ''}
export const v46Choice=(st,slot)=>String(st?.[slot]??(slot==='optionalSubject1'?(st?.optionalI||st?.optionalFirstSubject):(st?.optionalII||st?.optionalSecondSubject))??'').trim();
const v47Choice=(st,slot)=>String(st?.[slot]??'').trim();
const cls=v=>{try{return canonicalClass(v)}catch{return null}};
const v46Active=p=>{let t=false;try{t=transferStatus(p.isTransferred)}catch{}return p.active!==false&&!t};
const roll=s=>Number(s.rollNo??s.sourceSerialNo??999999);

// Pure analysis. v46/v47: {collection: [{id, fields}]} (typed Firestore fields).
export function analyze({v46,v47}){
 const BASE=root(TARGET)+'/schools/'+SID;
 const out={report:[],writes:new Map(),manual:[]};
 const R=(...x)=>out.report.push(x.join(' '));
 const P=c=>(v47[c]??[]).map(d=>({id:d.id,...plain(d.fields)}));
 const s46=(v46.students??[]).map(d=>({id:d.id,...plain(d.fields)})).map(s=>({...s,cls:cls(s.class??s.className)}));
 const rows46=(v46.classes??[]).map(d=>({id:d.id,...plain(d.fields)})).map(r=>({...r,cls:cls(r.className)}));
 const set46=(v46.mark_settings??[]).map(d=>({id:d.id,fields:{...plain(d.fields),schoolId:SID}}));
 const ex46=new Map((v46.exams??[]).map(d=>[d.id,plain(d.fields)]));
 const marks46=v46.marks??[];
 const s47=P('students'),sub47=P('subjects'),set47=P('mark_settings'),ex47=new Set(P('exams').map(e=>e.id));
 const marks47=new Map((v47.marks??[]).map(d=>[d.id,d.fields]));
 const term46=m=>TERMS[m.termKey];

 for(const c of CLASSES){
  R('');R('========== CLASS',c,'==========');
  // ---- subjects V46 shows (classSubjectNames: active class rows) vs V47 ----
  const rows=rows46.filter(r=>r.cls===c);
  const shown=new Map();for(const r of rows)if(r.active!==false&&typeof r.subject==='string'&&r.subject.trim()){const k=subjectKey(r.subject);(shown.get(k)??shown.set(k,{name:r.subject.trim(),credit:Number(r.creditHour),ids:[]}).get(k)).ids.push(r.id)}
  const subs=sub47.filter(s=>s.class===c);
  const active47=subs.filter(s=>s.active===true);
  R('V46 subjects shown:',shown.size,'| V47 active subjects:',active47.length);
  const byKey47=new Map(subs.map(s=>[subjectKey(s.name),s]));
  for(const [k,x] of shown){
   const s=byKey47.get(k);
   if(s){if(s.active!==true)R('  V47 subject INACTIVE but V46 shows it:',x.name);continue}
   const id=subjectDocId(c,k);
   if(subs.some(s=>s.id===id)){R('  V47 subject id exists with another name:',x.name);continue}
   if(!(x.credit>0&&x.credit<=20)){out.manual.push('Class '+c+' subject "'+x.name+'": V46 credit hour invalid, add in Subject Manager');continue}
   const f={schoolId:SID,class:c,name:x.name,creditHour:{__typed:{doubleValue:x.credit}},active:true,sourceClassRecordIds:x.ids.sort()};
   const internal=Number(c)<=8||/computer|कम्प्युटर/i.test(x.name)?50:25;
   Object.assign(f,{assessmentType:'marks',theoryFullMarks:100-internal,practicalFullMarks:internal,internalIncludesTerm:true});
   out.writes.set(BASE+'/subjects/'+id,{tag:'subject',label:'Class '+c+' subject "'+x.name+'"',fields:Object.fromEntries(Object.entries(f).map(([a,b])=>[a,enc(b)]))});
   active47.push({id,name:x.name,class:c,active:true,schoolId:SID,_new:true});
   R('  V47 MISSING subject (will create):',x.name);
  }
  for(const s of active47)if(!shown.has(subjectKey(s.name)))R('  V47-only subject (not in V46, kept):',s.name);

  // ---- students: optional choices V46 vs V47 ----
  const st46=s46.filter(s=>s.cls===c&&v46Active(s)),st47=s47.filter(s=>s.class===c&&isActiveEnrolledStudent(s));
  const by47=new Map(st47.map(s=>[s.id,s]));
  R('Active students V46:',st46.length,'V47:',st47.length);
  const only46=st46.filter(s=>!by47.has(s.id)),only47=st47.filter(s=>!st46.some(x=>x.id===s.id));
  if(only46.length)R('  Active in V46 only:',only46.map(s=>roll(s)+' '+(s.studentName||s.name)).join('; '));
  if(only47.length)R('  Active in V47 only:',only47.map(s=>roll(s)+' '+s.name).join('; '));
  if(['9','10'].includes(c))for(const slot of ['optionalSubject1','optionalSubject2']){
   const choices=new Map();for(const s of st46){const v=v46Choice(s,slot);choices.set(v,(choices.get(v)??0)+1)}
   const slotSubs=active47.filter(s=>slotOf(s.name)===slot);
   R(' ',slot,'V46 choices:',JSON.stringify([...choices]),'| V47 subjects in slot:',JSON.stringify(slotSubs.map(s=>s.name)));
   for(const [v,n] of choices){if(!v){R('    ',n,'students have NO',slot,'in V46');continue}if(!slotSubs.some(s=>key46(s.name)===key46(v)))R('    NO V47 subject matches choice "'+v+'" ('+n+' students)')}
   const diff=st46.filter(s=>by47.has(s.id)&&key46(v46Choice(s,slot))!==key46(v47Choice(by47.get(s.id),slot)));
   if(diff.length){R('    STUDENT CHOICE DIFFERS V46 vs V47 ('+diff.length+', report only):');for(const s of diff)R('      roll',roll(s),s.studentName||s.name,'| V46:',v46Choice(s,slot)||'-','| V47:',v47Choice(by47.get(s.id),slot)||'-')}
  }

  // ---- terms in use and settings ----
  const terms=new Set([...[...ex46.values()].filter(e=>cls(e.className)===c&&TERMS[e.termKey]).map(e=>TERMS[e.termKey]),...set47.filter(s=>s.classId===c&&s.active===true).map(s=>s.examId)]);
  const legacy=set46.filter(r=>r.fields.classGroup===GROUP(c));
  const cm46=marks46.map(d=>({id:d.id,p:plain(d.fields),f:d.fields})).filter(m=>cls(m.p.className)===c);
  for(const t of [...terms].sort()){
   R(' -- term',t);
   for(const s of active47.sort((a,b)=>a.name.localeCompare(b.name))){
    const slot=slotOf(s.name),k=key46(s.name);
    const has47=set47.some(x=>x.classId===c&&x.subjectId===s.id&&x.examId===t&&x.active===true)||out.writes.has(BASE+'/mark_settings/'+c+'_'+s.id+'_'+t);
    const mk46=cm46.filter(m=>term46(m.p)===t&&key46(m.p.subject)===k);
    const app46=st46.filter(st=>!slot||key46(v46Choice(st,slot))===k);
    const got46=new Set(mk46.map(m=>m.p.studentId));
    const mk47ids=[...marks47.entries()].filter(([,f])=>{const p=plain(f);return p.class===c&&p.term===t&&(p.subjectId===s.id||key46(p.subject)===k)}).map(([,f])=>plain(f).studentId);
    const got47=new Set(mk47ids);
    const app47=st47.filter(st=>!slot||key46(v47Choice(st,slot))===k);
    const miss46=app46.filter(st=>!got46.has(st.id)),miss47=app47.filter(st=>!got47.has(st.id));
    let setting=has47?'yes':'NO';
    if(!has47&&(shown.has(subjectKey(s.name))||mk46.length)){
     try{
      const r=prepareReviewableLegacySettingsEditor({schoolId:SID,classId:c,subjectId:s.id,examId:t,subjects:active47.map(x=>({id:x.id,name:x.name,active:true,schoolId:SID,class:c})),records:legacy});
      const x=r.settings;
      out.writes.set(BASE+'/mark_settings/'+x.id,{tag:'setting',label:'Class '+c+' '+s.name+' '+t+' = '+x.components.map(q=>q.name+'/'+q.fullMarks).join(' + '),fields:Object.fromEntries(Object.entries({id:x.id,schoolId:x.schoolId,classId:x.classId,subjectId:x.subjectId,examId:x.examId,active:true,components:x.components.map(q=>({key:q.key,name:q.name,fullMarks:q.fullMarks}))}).map(([a,b])=>[a,enc(b)]))});
      setting='WILL CREATE from V46';
     }catch(e){setting='NO (V46 setting: '+e.message+')';out.manual.push('Class '+c+' '+s.name+' '+t+': set in Subject Manager ('+e.message+')')}
    }
    R('   ',s.name,'| setting:',setting,'| students:',app46.length,'(V46)',app47.length,'(V47) | marks V46:',got46.size,'V47:',got47.size,'| missing V46:',miss46.length,'V47:',miss47.length);
    if(miss46.length&&miss46.length<app46.length)R('      missing in V46 too:',miss46.sort((a,b)=>roll(a)-roll(b)).map(x=>roll(x)+' '+(x.studentName||x.name)).join('; '));
    const lost=miss47.filter(x=>got46.has(x.id));
    if(lost.length)R('      IN V46 BUT NOT V47:',lost.sort((a,b)=>roll(a)-roll(b)).map(x=>roll(x)+' '+x.name).join('; '));
    if(mk46.length&&got46.size&&!app46.some(st=>got46.has(st.id)))R('      NOTE: V46 marks exist only for students not applicable now');
   }
  }

  // ---- V46 marks documents missing / different in V47 ----
  const subjById=new Map(active47.map(s=>[subjectKey(s.name),s.id]));
  let missing=0,differ=0;const diffs=new Map();
  for(const m of cm46){
   const t=term46(m.p);
   const f=structuredClone(m.f);f.schoolId=enc(SID);f.class=enc(c);if(t)f.term=enc(t);
   const sid=subjById.get(subjectKey(m.p.subject));if(sid)f.subjectId=enc(sid);
   const name=BASE+'/marks/'+m.id;
   if(marks47.has(m.id)){
    const a=plain(marks47.get(m.id)),b=plain(f);
    const cmp=x=>canon(enc({scores:x.scores,studentId:x.studentId,examId:x.examId,subject:x.subject}));
    if(cmp(a)!==cmp(b)){differ++;const k=(m.p.subject||'?')+' '+(t||'?');diffs.set(k,(diffs.get(k)??0)+1)}
    continue;
   }
   if(!ex47.has(m.p.examId)){out.manual.push('Class '+c+' V46 mark '+m.id+': exam not in V47');continue}
   if(!/^[A-Za-z0-9_:-]{1,256}$/.test(m.id)){out.manual.push('Class '+c+' V46 mark with unsupported id');continue}
   missing++;out.writes.set(name,{tag:'mark',label:'Class '+c+' mark '+(m.p.subject||'')+' '+(t||''),fields:f});
  }
  R(' V46 marks:',cm46.length,'| missing in V47 (will create):',missing,'| different in V47 (report only):',differ,differ?JSON.stringify([...diffs]):'');
 }
 return out;
}

// ---------- network (operator gcloud credentials) ----------
const API='https://firestore.googleapis.com/v1/';
function client(){
 const tok=execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8'}).trim();
 const H=p=>({Authorization:'Bearer '+tok,'x-goog-user-project':p,'Content-Type':'application/json'});
 const call=async(p,path,body)=>{const r=await fetch(API+path,{method:body?'POST':'GET',headers:H(p),body:body&&JSON.stringify(body),signal:AbortSignal.timeout(120e3)});if(r.status!==200)throw Error(path.split('/').slice(-1)[0]+' HTTP '+r.status);return r.json()};
 const list=async(p,parent,c)=>{const o=[];let t='';do{const j=await call(p,parent+'/'+c+'?pageSize=300'+(t?'&pageToken='+encodeURIComponent(t):''));for(const d of j.documents??[])o.push({id:d.name.split('/').pop(),fields:d.fields??{}});t=j.nextPageToken}while(t);return o};
 return {call,list};
}
async function main(){
 const apply=process.argv[2]==='--apply';
 if(process.argv.length>3||process.argv.length===3&&!apply)throw Error('Usage: node v47/diagnostics/cloud-shell-v47-elective-parity.mjs [--apply]');
 const {call,list}=client();
 const r46=root(SOURCE),r47=root(TARGET)+'/schools/'+SID;
 const cols=['students','classes','mark_settings','exams','marks'];
 const v46=Object.fromEntries(await Promise.all(cols.map(async c=>[c,await list(SOURCE,r46,c)])));
 const v47=Object.fromEntries(await Promise.all(['students','subjects','mark_settings','exams','marks'].map(async c=>[c,await list(TARGET,r47,c)])));
 console.log('READ V46:',JSON.stringify(Object.fromEntries(cols.map(c=>[c,v46[c].length]))),'V47:',JSON.stringify(Object.fromEntries(Object.entries(v47).map(([c,x])=>[c,x.length]))));
 const a=analyze({v46,v47});
 console.log(a.report.join('\n'));
 console.log('\n========== PLAN (create-only) ==========');
 const tags={};for(const w of a.writes.values())tags[w.tag]=(tags[w.tag]??0)+1;
 for(const w of a.writes.values())if(w.tag!=='mark')console.log('  CREATE',w.label);
 console.log('  TOTAL',JSON.stringify(tags));
 if(a.manual.length){console.log('MANUAL (not written):');for(const m of a.manual)console.log('  -',m)}
 const names=[...a.writes.keys()];
 if(!names.length){console.log('NOTHING TO CREATE.');return}
 const exist=new Set();
 for(let i=0;i<names.length;i+=100){const g=await call(TARGET,root(TARGET)+':batchGet',{documents:names.slice(i,i+100)});for(const x of g)if(x.found)exist.add(x.found.name)}
 if(exist.size)console.log('ALREADY EXIST (kept, not overwritten):',exist.size);
 const todo=names.filter(n=>!exist.has(n));
 // subjects first, then settings, then marks
 const order={subject:0,setting:1,mark:2};todo.sort((x,y)=>order[a.writes.get(x).tag]-order[a.writes.get(y).tag]);
 if(!apply){console.log('PREVIEW ONLY —',todo.length,'documents would be created. Run with --apply to create.');return}
 for(let i=0;i<todo.length;i+=100){const part=todo.slice(i,i+100);const r=await call(TARGET,root(TARGET)+':commit',{writes:part.map(n=>({update:{name:n,fields:a.writes.get(n).fields},currentDocument:{exists:false}}))});if((r.writeResults??[]).length!==part.length)throw Error('Incomplete commit')}
 let ok=0;for(let i=0;i<names.length;i+=100){const g=await call(TARGET,root(TARGET)+':batchGet',{documents:names.slice(i,i+100)});ok+=g.filter(x=>x.found).length}
 console.log('CREATED',todo.length,'| VERIFIED PRESENT',ok,'/',names.length);
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 if(process.argv[2]==='--self-test')import('./test-cloud-shell-v47-elective-parity.mjs').then(m=>m.selfTest()).catch(e=>{console.error('SELF-TEST FAIL:',e.message);process.exit(1)});
 else main().catch(e=>{console.error('STOPPED:',e instanceof Error?e.message:e);process.exit(1)});
}
