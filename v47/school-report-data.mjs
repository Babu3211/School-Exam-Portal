// Reads one school's own records for the full report. Reads only; the server's Rules decide every read.
// Each part is read on its own: when one cannot be read, the rest of the report is still shown.
import {boundedReadBatch} from './bounded-read-batch.mjs';
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {withClassRolls} from './class-roll.mjs';
import {MAIN_TERMS} from './subject-manager-core.mjs';
import {isLedgerClass,isUpperClass} from './class-scope.mjs';
import {isElectiveSubject,electiveManifestRef} from './elective-roster-manifest.mjs';
import {memberDisplayNames} from './teacher-staff-link.mjs';
import {listSalaryYears,loadSalaryBook} from './salary-book-store.mjs';
import {listAccountYears,loadAccountYear,loadStock} from './accounts-store.mjs';
import {schoolProfileView} from './school-settings-profile.mjs';
import {brandingMain} from './school-branding.mjs';
import {bsToday} from './bs-today.mjs';
import {neError} from './nepali-feedback.mjs';
const CAP=5000,ATTENDANCE_ROWS=3000;
export async function loadSchoolReportData({db,api,schoolId,assertCurrent,onProgress=()=>{}}){
 const errors={},data={schoolId,errors,today:bsToday()},at=(...p)=>api.doc(db,'schools',schoolId,...p),rows=name=>api.collection(db,'schools',schoolId,name);
 const get=async ref=>{const s=await api.getDocFromServer(ref);assertCurrent();return s.exists()?s.data():null};
 const docs=async(query,max)=>{
  const s=await api.getDocsFromServer(query);assertCurrent();if(s.docs.length>max)throw Error('अभिलेख धेरै भएकाले पूरा पढ्न सकिएन।');
  const list=s.docs.map(d=>({...d.data(),id:d.id}));if(list.some(r=>r.schoolId!==undefined&&r.schoolId!==schoolId))throw Error('अर्को विद्यालयको अभिलेख भेटियो।');return list;
 };
 const list=name=>docs(api.query(rows(name),api.limit(CAP+1)),CAP);
 const part=async(key,read)=>{try{data[key]=await read()}catch(e){assertCurrent();errors[key]=/[\u0900-\u097F]/.test(String(e?.message))?e.message:neError(e)}};
 // Reads asked for together travel in one request, so they are asked for in large groups.
 const many=async(items,read)=>{const out=[];for(let i=0;i<items.length;i+=48){assertCurrent();out.push(...await Promise.all(items.slice(i,i+48).map(read)))}return out};
 const count=async q=>(await api.getCountFromServer(q)).data().count;
 data.school=await get(at());
 const ready=data.school?.rosterManifestMode==='ready';
 onProgress('विद्यार्थी, शिक्षक र विषय पढिँदैछ…');
 await Promise.all([
  part('students',async()=>withClassRolls(await list('students'))),part('staff',()=>list('staff')),part('subjects',()=>list('subjects')),part('settings',()=>list('mark_settings')),
  part('members',()=>list('members')),part('assignments',()=>list('teacher_assignments')),
  part('manifests',async()=>ready?new Map((await many(SCHOOL_CLASSES,async k=>[k,await get(at('class_roster_manifests',k))])).filter(([,m])=>m?.schoolId===schoolId&&Array.isArray(m.ids))):null),
  part('profile',async()=>schoolProfileView(await get(at('school_settings','profile'))??{},data.school?.name)),
  part('logo',async()=>brandingMain(schoolId,await get(at('login_branding','main')))?.logo??''),
  part('released',()=>get(at('released_exam_catalog','current'))),
  part('counts',async()=>Object.fromEntries(await Promise.all(['marks','class_mark_drafts','attendance','certificates','exams'].map(async n=>[n,await count(rows(n))])))),
  part('assessment',()=>boundedReadBatch(['1','2','3','4','5'],5,async grade=>{
   const ne='०१२३४५'[Number(grade)],names=[grade,ne].flatMap(g=>[g,'Class '+g,'class '+g,'Class'+g,'class'+g,'कक्षा '+g,'कक्षा'+g]).slice(0,30);
   const [observations,indicatorBlocks]=await Promise.all(['cdc_observations','cdc_serofero_indicators'].map(n=>count(api.query(rows(n),api.where('schoolId','==',schoolId),api.where('className','in',names)))));
   return {grade,observations,indicatorBlocks};
  },assertCurrent))
 ]);
 await part('names',async()=>{let roles=[];try{roles=await list('user_roles')}catch{assertCurrent()}return memberDisplayNames(data.staff??[],roles,schoolId)});
 onProgress('हाजिरी, तलब र लेखा पढिँदैछ…');
 await Promise.all([
  part('attendance',async()=>{const l=await docs(api.query(rows('attendance'),api.orderBy('date','desc'),api.limit(ATTENDANCE_ROWS)),ATTENDANCE_ROWS);data.attendanceCut=l.length===ATTENDANCE_ROWS;return l}),
  part('salary',async()=>{const [year]=await listSalaryYears({db,api,schoolId});if(!year)return null;const s=await loadSalaryBook({db,api,schoolId,fyKey:year});assertCurrent();return {year,book:s.book}}),
  part('accounts',async()=>{const [year]=await listAccountYears({db,api,schoolId});if(!year)return null;const [a,s]=await Promise.all([loadAccountYear({db,api,schoolId,fy:year}),loadStock({db,api,schoolId,fy:year})]);assertCurrent();return {year,book:a.book,vouchers:a.vouchers,stock:s.stock}})
 ]);
 data.saves=null;data.electives=new Map();
 if(ready&&data.school.sparkReviewedClassSavesEnabled===true&&data.subjects&&data.settings){
  const live=data.subjects.filter(s=>s.active===true&&isLedgerClass(s.class)),on=new Set(data.settings.filter(s=>s.active===true).map(s=>s.id));
  await part('electives',async()=>new Map((await many(live.filter(s=>isUpperClass(s.class)||isElectiveSubject(s.class,s.name)),async s=>[s.class+'_'+s.id,await get(electiveManifestRef(api,db,schoolId,s.class,s.id))])).filter(([,e])=>e)));
  const ids=live.flatMap(s=>MAIN_TERMS.map(([t])=>s.class+'_'+s.id+'_'+t)).filter(id=>on.has(id));let done=0;
  await part('saves',async()=>new Map((await many(ids,async id=>{const v=await get(at('spark_reviewed_class_saves',id));if(++done%8===0)onProgress('परीक्षाको अङ्क पढिँदैछ… '+done+'/'+ids.length);return [id,v]})).filter(([,v])=>v)));
 }
 return data;
}
