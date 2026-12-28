// Full school report: what the school has, what matches and what does not. Pure: takes the records that
// school-report-data.mjs has read and returns plain tables and checks. Nothing is written or corrected here.
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {MAIN_TERMS} from './subject-manager-core.mjs';
import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
import {isLedgerClass,isUpperClass} from './class-scope.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {isElectiveSubject} from './elective-roster-manifest.mjs';
import {reviewElectiveRosters} from './elective-roster-review.mjs';
import {verifyReviewedClassSnapshot} from './spark-reviewed-class-save.mjs';
import {v46StaffExcelRow} from './v46-staff-excel-schema.mjs';
import {prepareLegacyAttendance} from './legacy-attendance-history.mjs';
import {APPOINTMENT_TYPES} from './staff-appointment-types.mjs';
import {calculateBook,periodText} from './salary-calc.mjs';
import {salaryGaps,activePaid,salaryVoucherPlan,postedParts} from './salary-extras.mjs';
import {trialBalance,balanceSheet,cashBook,budgetLedger,openAdvances,advanceRegister,depositRegister,journalLines,rupees} from './accounts-core.mjs';
import {itemLedger,inspection,qtyText} from './accounts-stock.mjs';
import {berujuLeft} from './accounts-year-end.mjs';

const text=(...v)=>v.map(x=>typeof x==='string'||typeof x==='number'?String(x).normalize('NFC').trim():'').find(Boolean)??'';
const ascii=v=>text(v).replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d));
const CLASS_NAMES={ECD:'ECD',LKG:'LKG',UKG:'UKG'};
export const classLabel=c=>CLASS_NAMES[c]??'कक्षा '+c;
const termName=t=>MAIN_TERMS.find(x=>x[0]===t)?.[1]??t;
const studentName=s=>text(s.nameEnglish,s.name,s.nameEn,s.studentNameNepali,s.nameNepali)||'नाम नभएको विद्यार्थी';
const studentLabel=s=>studentName(s)+' ('+classLabel(s.class)+(text(s.rollNo)?', रोल '+text(s.rollNo):'')+')';
const byClass=(a,b)=>SCHOOL_CLASSES.indexOf(a.class)-SCHOOL_CLASSES.indexOf(b.class)||(parseInt(ascii(a.rollNo),10)||1e9)-(parseInt(ascii(b.rollNo),10)||1e9)||studentName(a).localeCompare(studentName(b));
const money=n=>'रु. '+rupees(Math.round((Number(n)||0)*100)),paisa=n=>'रु. '+rupees(n);
const groups=(rows,key)=>{const m=new Map();for(const r of rows){const k=key(r);if(k)m.set(k,[...(m.get(k)??[]),r])}return m};
const working=r=>!text(r.status)||/कार्यरत|active/i.test(text(r.status))&&!/inactive/i.test(text(r.status));

// state: bad = two records disagree; todo = something is still to be filled in; ok; unread = could not be read.
// Each check has two wordings, so a wrong one never reads as if it were right.
// A check with nothing to look at is left out instead of being called right.
function collector(){
 const checks=[];
 const add=(kind,area,[right,wrong],items,fix)=>checks.push({area,name:right,title:items.length?wrong:right,state:items.length?kind:'ok',items,...(items.length&&fix?{fix}:{})});
 return {checks,bad:(...a)=>add('bad',...a),todo:(...a)=>add('todo',...a),unread:(area,reason)=>checks.push({area,name:area,title:area+' पढ्न सकिएन, त्यसैले जाँचिएको छैन',state:'unread',items:[reason||'फेरि "ताजा गर्ने" थिच्नुहोस्।']})};
}
const FIX={students:['./students.html','विद्यार्थी विवरण'],staff:['./staff.html','शिक्षक/कर्मचारी विवरण'],subjects:['./subject-manager.html','Subject Settings'],marks:['./marks-entry.html','Mark Entry'],users:['./school-admin.html','Users & Roles'],salary:['./salary.html#staff','तलब विवरण'],accounts:['./accounts.html#home','लेखा'],profile:['./school-settings.html','School Settings'],attendance:['./attendance.html','हाजिरी'],assessment:['./primary-assessment.html','Assessment (१–५)']};

function studentPart({students,manifests,subjects,schoolId},c){
 const active=students.filter(isActiveEnrolledStudent).sort(byClass),area='विद्यार्थी';
 const gender=s=>/^(?:f|female|girl|छात्रा|महिला)/i.test(text(s.gender))?'f':/^(?:m|male|boy|छात्र|पुरुष)/i.test(text(s.gender))?'m':'x';
 const rows=SCHOOL_CLASSES.map(k=>{const l=active.filter(s=>s.class===k),n=g=>l.filter(s=>gender(s)===g).length;return [classLabel(k),l.length,n('m'),n('f'),n('x')]}).filter(r=>r[1]);
 if(rows.length)rows.push(['जम्मा',...[1,2,3,4].map(i=>rows.reduce((a,r)=>a+r[i],0))]);
 const section={id:'students',title:'विद्यार्थी',headers:['कक्षा','विद्यार्थी','छात्र','छात्रा','लिङ्ग नलेखेको'],rows,note:students.length>active.length?'निष्क्रिय विद्यार्थी '+(students.length-active.length)+' जना यसमा गनिएका छैनन्।':''};
 if(!active.length)return {section,active};
 c.bad(area,['सबै विद्यार्थी ठीक कक्षामा छन्','कक्षा नमिलेका विद्यार्थी'],active.filter(s=>!SCHOOL_CLASSES.includes(s.class)).map(studentName),FIX.students);
 const rolls=[...groups(active,s=>ascii(s.rollNo)&&[s.class,text(s.section),ascii(s.rollNo)].join('|')).values()].filter(l=>l.length>1);
 c.bad(area,['एउटै कक्षामा रोल नम्बर दोहोरिएको छैन','एउटै कक्षामा रोल नम्बर दोहोरिएको छ'],rolls.map(l=>classLabel(l[0].class)+', रोल '+text(l[0].rollNo)+': '+l.map(studentName).join(', ')),FIX.students);
 for(const [key,label] of [['studentIemisId','IEMIS ID'],['symbolNo','Symbol No.'],['admissionNo','भर्ना नम्बर']]){
  if(!active.some(s=>text(s[key])))continue;
  c.bad(area,[label+' दुई जनाको एउटै छैन',label+' एकभन्दा बढी जनाको एउटै छ'],[...groups(active,s=>ascii(s[key])).values()].filter(l=>l.length>1).map(l=>text(l[0][key])+': '+l.map(studentLabel).join(', ')),FIX.students);
 }
 c.bad(area,['एउटै विद्यार्थी दुई पटक राखिएको छैन','एउटै विद्यार्थी दुई पटक राखिएको देखिन्छ'],[...groups(active,s=>{const n=studentName(s).toLowerCase().replace(/\s+/g,' '),who=text(s.fatherName)||text(s.dob);return who&&[s.class,n,who.toLowerCase()].join('|')}).values()].filter(l=>l.length>1).map(l=>l.map(studentLabel).join(' = ')),FIX.students);
 c.bad(area,['एक कक्षामा '+MAX_CLASS_STUDENTS+' भन्दा बढी विद्यार्थी छैनन्','एक कक्षामा '+MAX_CLASS_STUDENTS+' भन्दा बढी विद्यार्थी छन्'],rows.filter(r=>r[0]!=='जम्मा'&&r[1]>MAX_CLASS_STUDENTS).map(r=>r[0]+': '+r[1]+' जना'),FIX.students);
 if(manifests){
  const out=[];
  for(const k of SCHOOL_CLASSES){
   const m=manifests.get(k),have=active.filter(s=>s.class===k);
   if(!m){if(have.length)out.push(classLabel(k)+': कक्षाको सूची छैन');continue}
   const listed=new Set(m.ids),now=new Set(have.map(s=>s.id)),left=have.filter(s=>!listed.has(s.id)),gone=m.ids.filter(id=>!now.has(id));
   if(left.length)out.push(classLabel(k)+' को सूचीमा नभएका: '+left.map(studentName).join(', '));
   if(gone.length)out.push(classLabel(k)+' को सूचीमा कक्षामा नभएका '+gone.length+' जना छन्');
  }
  c.bad(area,['विद्यार्थी विवरण र अङ्क/हाजिरीको कक्षा सूची मिलेको छ','विद्यार्थी विवरण र अङ्क/हाजिरीको कक्षा सूची मिलेको छैन'],out,FIX.students);
 }
 for(const k of ['9','10']){
  const list=active.filter(s=>s.class===k),own=(subjects??[]).filter(s=>s.class===k&&s.active===true);
  if(!list.length||!own.some(s=>isElectiveSubject(k,s.name)))continue;
  const wrong=list.filter(s=>{try{return !reviewElectiveRosters({schoolId,classId:k,students:[s],subjects:own}).summary.complete}catch{return true}});
  c.bad(area,[classLabel(k)+' का विद्यार्थीको ऐच्छिक विषय मिलेको छ',classLabel(k)+' मा ऐच्छिक विषय नमिलेका विद्यार्थी'],wrong.map(s=>studentLabel(s)+': '+([text(s.optionalSubject1),text(s.optionalSubject2)].filter(Boolean).join(', ')||'छानिएको छैन')),FIX.students);
 }
 for(const [label,has] of [['English नाम',s=>/[A-Za-z]/.test(text(s.nameEnglish)||text(s.name))],['नेपाली नाम',s=>text(s.studentNameNepali,s.nameNepali)||/[\u0900-\u097F]/.test(text(s.name))],['रोल नम्बर',s=>text(s.rollNo)],['लिङ्ग',s=>gender(s)!=='x'],['जन्म मिति',s=>text(s.dob,s.dobAD)],['अभिभावकको नाम',s=>text(s.fatherName,s.motherName,s.guardianName)],['ठेगाना',s=>text(s.permanentAddress,s.temporaryAddress)],['सम्पर्क नम्बर',s=>text(s.phone)],['IEMIS ID',s=>text(s.studentIemisId)]])
  c.todo(area,['सबै विद्यार्थीको '+label+' राखिएको छ',label+' नराखेका विद्यार्थी'],active.filter(s=>!has(s)).map(studentLabel),FIX.students);
 return {section,active};
}

function staffPart({staff},c){
 const now=staff.filter(working),area='शिक्षक/कर्मचारी',row=new Map(now.map(r=>[r.id,v46StaffExcelRow(r)])),name=r=>text(row.get(r.id)[1],row.get(r.id)[2])||'नाम नभएको';
 const type=r=>APPOINTMENT_TYPES[row.get(r.id)[6]]??text(row.get(r.id)[6]);
 const section={id:'staff',title:'शिक्षक तथा कर्मचारी',headers:['क्र.सं.','नाम','पद/तह','नियुक्ति','विषय','सम्पर्क नं.'],rows:now.map((r,i)=>[i+1,name(r),text(row.get(r.id)[4]),type(r),text(row.get(r.id)[8]),text(row.get(r.id)[9])]),note:staff.length>now.length?'हाल कार्यरत नभएका '+(staff.length-now.length)+' जना यसमा छैनन्।':''};
 if(!now.length)return {section,now,name};
 for(const [i,label] of [[0,'कर्मचारी नम्बर'],[9,'सम्पर्क नम्बर']])if(now.some(r=>text(row.get(r.id)[i])))
  c.bad(area,[label+' दुई जनाको एउटै छैन',label+' एकभन्दा बढी जनाको एउटै छ'],[...groups(now,r=>ascii(row.get(r.id)[i]).toLowerCase()).values()].filter(l=>l.length>1).map(l=>text(row.get(l[0].id)[i])+': '+l.map(name).join(', ')),FIX.staff);
 for(const [i,label] of [[2,'English नाम'],[1,'नेपाली नाम'],[4,'पद/तह'],[6,'नियुक्ति प्रकार'],[5,'नियुक्ति मिति'],[7,'शैक्षिक योग्यता'],[9,'सम्पर्क नम्बर'],[3,'ठेगाना']])
  c.todo(area,['सबैको '+label+' राखिएको छ',label+' नराखेका शिक्षक/कर्मचारी'],now.filter(r=>!text(row.get(r.id)[i])).map(name),FIX.staff);
 return {section,now,name};
}

function subjectPart({subjects,settings,schoolId},active,c){
 const area='विषय',live=subjects.filter(s=>s.active===true),classes=SCHOOL_CLASSES.filter(k=>active.some(s=>s.class===k)||live.some(s=>s.class===k));
 const on=settings.filter(s=>s.active===true),byId=new Map(on.map(s=>[s.id,s])),has=(k,s,t)=>byId.has(k+'_'+s.id+'_'+t);
 const rows=classes.map(k=>{const own=live.filter(s=>s.class===k);return [classLabel(k),own.length,own.map(s=>text(s.name)).join(', '),...MAIN_TERMS.map(([t])=>isLedgerClass(k)?own.filter(s=>has(k,s,t)).length+'/'+own.length:'—')]});
 const section={id:'subjects',title:'विषय र पूर्णाङ्क सेटिङ',headers:['कक्षा','विषय','विषयहरू',...MAIN_TERMS.map(x=>x[1])],rows,note:'परीक्षाको तल "६/७" भनेको ७ विषयमध्ये ६ को पूर्णाङ्क राखिएको हो।'};
 const gaps=[],unused=[];
 for(const k of classes.filter(isLedgerClass)){
  const own=live.filter(s=>s.class===k);if(!own.length)continue;
  for(const [t,label] of MAIN_TERMS){const missing=own.filter(s=>!has(k,s,t));if(missing.length&&missing.length<own.length)gaps.push(classLabel(k)+', '+label+': '+missing.map(s=>text(s.name)).join(', '))}
 }
 if(live.length){
  c.bad(area,['एउटै कक्षामा विषय दोहोरिएको छैन','एउटै कक्षामा विषय दोहोरिएको छ'],[...groups(live,s=>s.class+'|'+text(s.name).toLowerCase().replace(/\s+/g,' ')).values()].filter(l=>l.length>1).map(l=>classLabel(l[0].class)+': '+text(l[0].name)+' ('+l.length+' पटक)'),FIX.subjects);
  c.todo(area,['विषयको Credit Hour राखिएको छ','Credit Hour नराखेका विषय'],live.filter(s=>isLedgerClass(s.class)&&!(Number(s.creditHour)>0)).map(s=>classLabel(s.class)+': '+text(s.name)),FIX.subjects);
  c.todo(area,['परीक्षाको पूर्णाङ्क सेटिङ कुनै विषयमा छुटेको छैन','परीक्षाको पूर्णाङ्क सेटिङ छुटेका विषय'],gaps,FIX.subjects);
  const known=new Set(subjects.map(s=>s.id));for(const s of on)if(!known.has(s.subjectId))unused.push(classLabel(s.classId)+', '+termName(s.examId)+': हटाइएको विषयको सेटिङ');
  c.bad(area,['पूर्णाङ्क सेटिङ भएका सबै विषय सूचीमा छन्','विषय हटाइयो, तर पूर्णाङ्क सेटिङ बाँकी छ'],unused,FIX.subjects);
 }
 c.todo(area,['विद्यार्थी भएका सबै कक्षामा विषय राखिएको छ','विद्यार्थी छन्, तर विषय नराखेका कक्षा'],classes.filter(k=>isLedgerClass(k)&&active.some(s=>s.class===k)&&!live.some(s=>s.class===k)).map(classLabel),FIX.subjects);
 return {section,live,byId};
}

function marksPart({schoolId,saves,manifests,electives},{live,byId},active,c){
 const area='परीक्षाको अङ्क',names=new Map(active.map(s=>[s.id,studentName(s)])),rows=[],started=new Set(),missing=[],late=[],broken=[];
 for(const k of SCHOOL_CLASSES.filter(isLedgerClass)){
  const own=live.filter(s=>s.class===k),cells=[];if(!own.length)continue;
  for(const [t,label] of MAIN_TERMS){
   const set=own.filter(s=>byId.has(k+'_'+s.id+'_'+t)),saved=set.filter(s=>saves.has(k+'_'+s.id+'_'+t));cells.push(set.length?saved.length+'/'+set.length:'—');
   if(!saved.length)continue;started.add(t);
   if(saved.length<set.length)missing.push(classLabel(k)+', '+label+': '+set.filter(s=>!saved.includes(s)).map(s=>text(s.name)).join(', '));
   for(const s of saved){
    const id=k+'_'+s.id+'_'+t,elective=electives.get(k+'_'+s.id),place=classLabel(k)+', '+label+', '+text(s.name);
    try{
     const v=verifyReviewedClassSnapshot({schoolId,classId:k,subjectId:s.id,examId:t,manifest:manifests?.get(k),settings:byId.get(id),saved:saves.get(id),elective:isElectiveSubject(k,s.name)?elective??null:isUpperClass(k)?elective:undefined});
     if(v.missingStudentIds?.length)late.push(place+': '+v.missingStudentIds.map(x=>names.get(x)??'सूचीमा नभएको विद्यार्थी').join(', '));
    }catch{broken.push(place)}
   }
  }
  rows.push([classLabel(k),...cells]);
 }
 const section={id:'marks',title:'परीक्षाको अङ्क प्रविष्टि',headers:['कक्षा',...MAIN_TERMS.map(x=>x[1])],rows,note:'"५/७" भनेको ७ विषयमध्ये ५ को अङ्क Main Ledger मा Save भएको हो। "—" भनेको त्यो परीक्षाको पूर्णाङ्क सेटिङ छैन।'};
 if(started.size){
  c.todo(area,['सुरु भएको परीक्षाको सबै विषयको अङ्क राखिएको छ','सुरु भएको परीक्षामा अङ्क नराखेका विषय'],missing,FIX.marks);
  c.todo(area,['कुनै विद्यार्थीको अङ्क छुटेको छैन','अङ्क छुटेका विद्यार्थी'],late,FIX.marks);
  c.bad(area,['Save भएको अङ्क अहिलेको विद्यार्थी सूची र पूर्णाङ्कसँग मिल्छ','Save भएको अङ्क अहिलेको विद्यार्थी सूची वा पूर्णाङ्कसँग मिल्दैन'],broken.map(x=>x+': जाँचेर फेरि Save गर्नुपर्छ'),FIX.marks);
 }
 return {section,started:MAIN_TERMS.map(x=>x[0]).filter(t=>started.has(t))};
}

function attendancePart({schoolId,attendance,attendanceCut},active,c){
 const area='हाजिरी',klass=new Map(active.map(s=>[s.id,s.class])),days=new Map(),seen=new Set(),twice=[],strange=new Set(),broken=new Set();
 const norm=v=>ascii(v).replace(/^(?:class|कक्षा)\s*/i,'');
 // The newest rows are read; the oldest day of a list that was cut short is not complete.
 const dates=[...new Set(attendance.map(r=>text(r.date)))].filter(Boolean).sort(),skip=attendanceCut&&dates.length>1?dates[0]:null;
 const put=(date,k,id,state)=>{
  const key=date+'|'+id;if(seen.has(key)){twice.push(date+', '+classLabel(k));return}seen.add(key);
  if(!klass.has(id))return;// a student who left keeps the old attendance
  if(klass.get(id)!==k)strange.add(date+', '+classLabel(k));
  const m=days.get(k)??new Map(),d=m.get(date)??{present:0,absent:0,leave:0};d[state]++;m.set(date,d);days.set(k,m);
 };
 for(const r of attendance){
  if(!r.date||r.date===skip)continue;
  if(!['students','className','attendanceType'].some(x=>Object.hasOwn(r,x))){if(typeof r.present==='boolean'&&SCHOOL_CLASSES.includes(r.class))put(r.date,r.class,r.studentId,r.present?'present':'absent');else broken.add(r.date);continue}
  if(r.attendanceType==='subject')continue;
  try{const {id,...data}=r,b=prepareLegacyAttendance({schoolId,date:r.date,docs:[{id,data:()=>data}]}).batches[0],k=norm(b.className);if(!SCHOOL_CLASSES.includes(k))throw Error('class');for(const s of b.students)put(r.date,k,s.studentId,s.status)}catch{broken.add(r.date)}
 }
 const part=[],rows=SCHOOL_CLASSES.filter(k=>active.some(s=>s.class===k)).map(k=>{
  const size=active.filter(s=>s.class===k).length,m=[...(days.get(k)??[])].sort((a,b)=>a[0]<b[0]?-1:1),sum=x=>m.reduce((a,[,d])=>a+d[x],0),all=sum('present')+sum('absent')+sum('leave');
  for(const [date,d] of m){const n=d.present+d.absent+d.leave;if(n<size)part.push(date+', '+classLabel(k)+': '+n+'/'+size+' जनाको मात्र')}
  return [classLabel(k),m.length,all?Math.round(sum('present')*1000/all)/10+'%':'—',sum('absent'),sum('leave'),m.at(-1)?.[0]??'छैन'];
 });
 const shown=dates.filter(d=>d!==skip),section={id:'attendance',title:'हाजिरी',headers:['कक्षा','हाजिरी भएका दिन','उपस्थिति','अनुपस्थित','बिदा','पछिल्लो हाजिरी'],rows:attendance.length?rows:[],note:shown.length?shown[0]+' देखि '+shown.at(-1)+' सम्मको। धेरै पुरानो हाजिरी Attendance पेजमा हेर्नुहोस्।':'हाजिरी राखिएको छैन।'};
 if(attendance.length){
  c.bad(area,['एकै दिन एउटै विद्यार्थीको हाजिरी दोहोरिएको छैन','एकै दिन एउटै विद्यार्थीको हाजिरी दोहोरिएको छ'],[...new Set(twice)],FIX.attendance);
  c.bad(area,['हाजिरीको कक्षा विद्यार्थीको कक्षासँग मिल्छ','हाजिरीको कक्षा विद्यार्थीको अहिलेको कक्षासँग मिल्दैन'],[...strange],FIX.attendance);
  c.bad(area,['हाजिरीका सबै अभिलेख पढ्न मिल्छन्','यी दिनका केही हाजिरी पढ्न मिलेनन्'],[...broken],FIX.attendance);
  c.todo(area,['हाजिरी भएको दिन पूरै कक्षाको हाजिरी छ','केही विद्यार्थीको हाजिरी छुटेका दिन'],part.reverse(),FIX.attendance);
 }
 return section;
}

function assessmentPart({assessment},active,c){
 const rows=assessment.map(r=>[classLabel(r.grade),active.filter(s=>s.class===r.grade).length,r.observations+r.indicatorBlocks]);
 c.todo('CDC मूल्याङ्कन',['कक्षा १–५ का सबै कक्षामा मूल्याङ्कन सुरु भएको छ','मूल्याङ्कन सुरु नभएका कक्षा'],rows.filter(r=>r[1]&&!r[2]).map(r=>r[0]+': '+r[1]+' विद्यार्थी, अभिलेख छैन'),FIX.assessment);
 return {id:'assessment',title:'CDC मूल्याङ्कन (कक्षा १–५)',headers:['कक्षा','विद्यार्थी','Save भएका मूल्याङ्कन'],rows,note:''};
}

function userPart({members,assignments,names},{subjects,live},staff,active,c){
 const area='प्रयोगकर्ता र जिम्मेवारी',ROLE={school_admin:'School Admin',teacher:'शिक्षक',viewer:'हेर्ने मात्र'},name=uid=>names.get(uid)||'नाम नजोडिएको खाता (…'+uid.slice(-6)+')';
 const on=assignments.filter(a=>a.active===true),byId=new Map(subjects.map(s=>[s.id,s])),teacher=new Map(members.filter(m=>m.active===true&&m.role==='teacher').map(m=>[m.uid??m.id,m]));
 const duty=a=>classLabel(a.classId)+' '+(a.subjectId==='attendance'?'हाजिरी':text(byId.get(a.subjectId)?.name)||'हटाइएको विषय');
 const rows=members.map(m=>{const uid=m.uid??m.id;return [name(uid),ROLE[m.role]??m.role,m.active===true?'सक्रिय':'बन्द',m.role==='teacher'?on.filter(a=>a.uid===uid).map(duty).join(', ')||'—':'—']}).sort((a,b)=>a[1].localeCompare(b[1])||a[0].localeCompare(b[0]));
 c.todo(area,['सबै खातामा कर्मचारीको नाम जोडिएको छ','कर्मचारीको नाम नजोडिएका खाता'],members.filter(m=>m.active===true&&!names.get(m.uid??m.id)).map(m=>name(m.uid??m.id)+' — '+(ROLE[m.role]??m.role)),FIX.users);
 if(teacher.size)c.todo(area,['सबै सक्रिय शिक्षकलाई काम तोकिएको छ','खाता छ, तर काम नतोकिएका शिक्षक'],[...teacher.keys()].filter(uid=>!on.some(a=>a.uid===uid)).map(name),FIX.users);
 if(on.length){
  c.bad(area,['तोकिएको काम चालु विषयकै हो','हटाइएको वा बन्द विषयमा काम तोकिएको छ'],on.filter(a=>a.subjectId!=='attendance'&&(byId.get(a.subjectId)?.active!==true||byId.get(a.subjectId).class!==a.classId)).map(a=>name(a.uid)+': '+duty(a)),FIX.users);
  c.bad(area,['काम तोकिएका सबै शिक्षकको खाता खुला छ','काम तोकिएको छ, तर खाता बन्द छ'],[...new Set(on.filter(a=>!teacher.has(a.uid)).map(a=>name(a.uid)))],FIX.users);
  c.todo(area,['सबै विषयमा शिक्षक तोकिएको छ','शिक्षक नतोकिएका विषय'],live.filter(s=>isLedgerClass(s.class)&&active.some(x=>x.class===s.class)&&!on.some(a=>a.subjectId===s.id&&a.classId===s.class&&teacher.has(a.uid))).map(s=>classLabel(s.class)+': '+text(s.name)),FIX.users);
 }
 return {id:'users',title:'प्रयोगकर्ता र जिम्मेवारी',headers:['नाम','भूमिका','खाता','तोकिएको काम'],rows,note:''};
}

function salaryPart({salary},staff,c){
 const section={id:'salary',title:'तलब',headers:['विवरण','अङ्क'],rows:[],note:''},area='तलब';
 if(!salary?.book){section.note='तलब किताब बनाइएको छैन।';return section}
 const book=salary.book,calc=calculateBook(book),T=calc.totals,s=book.settings,paid=activePaid(book);
 section.note='आर्थिक वर्ष '+salary.year;
 section.rows=[['तलब किताबमा नाम',book.staff.length+' जना'],['यो अवधि',periodText(s.fromMonth,s.toMonth)],['यो अवधिमा समावेश',T.count+' जना'],['कुल (कट्टीपछि, करअघि)',money(T.taxableGross)],['कर',money(T.taxAmount)],['पेश्की कट्टी',money(T.advanceDed)],['खुद पाउने',money(T.netPayable)],
  ...paid.map(p=>['भुक्तानी भइसकेको: '+periodText(p.fromMonth,p.toMonth)+' ('+p.date+')',money(p.totals.netPayable)+', '+p.totals.count+' जना'])];
 if(!book.staff.length)return section;
 const gaps=salaryGaps(book);
 c.todo(area,['तलबका लागि चाहिने विवरण सबैको छ','तलबका लागि विवरण बाँकी भएका'],[...gaps.rows.map(r=>r.name+': '+r.missing.join(', ')),...gaps.school.map(x=>'विद्यालय: '+x)],FIX.salary);
 for(const [k,label] of [['account','बैंक खाता नम्बर'],['pan','PAN'],['epfNo','सञ्चय कोष नम्बर']])if(book.staff.some(t=>text(t[k])))
  c.bad(area,[label+' दुई जनाको एउटै छैन',label+' एकभन्दा बढी जनाको एउटै छ'],[...groups(book.staff,t=>ascii(t[k])).values()].filter(l=>l.length>1).map(l=>text(l[0][k])+': '+l.map(t=>t.name).join(', ')),FIX.salary);
 c.bad(area,['समावेश सबैको खुद पाउने रकम शून्यभन्दा बढी छ','खुद पाउने रकम शून्य वा सोभन्दा कम भएका'],calc.included.filter(t=>!(t.netPayable>0)).map(t=>t.name+': '+money(t.netPayable)),FIX.salary);
 if(staff){
  const reg=new Set(staff.now.map(r=>r.id)),inBook=new Set(book.staff.map(t=>t.regId).filter(Boolean)),removed=new Set(s.removedStaff??[]);
  if(inBook.size){
   c.todo(area,['कार्यरत सबै कर्मचारी तलब किताबमा छन्','कार्यरत छन्, तर तलब किताबमा छैनन्'],staff.now.filter(r=>!inBook.has(r.id)&&!removed.has(r.id)).map(staff.name),FIX.salary);
   c.bad(area,['तलब पाउने सबै कर्मचारी विवरणमा कार्यरत छन्','तलब किताबमा छन्, तर कर्मचारी विवरणमा कार्यरत छैनन्'],book.staff.filter(t=>t.included!==false&&t.regId&&!reg.has(t.regId)).map(t=>t.name),FIX.salary);
  }
 }
 return section;
}

function accountPart({accounts,salary,today},c){
 const area='लेखा',sections=[];
 if(!accounts?.book)return [{id:'accounts',title:'लेखा',headers:['विवरण','रकम'],rows:[],note:'लेखा सुरु गरिएको छैन।'}];
 const {book,vouchers,stock,year}=accounts,live=vouchers.filter(v=>v.status!=='cancelled'),good=[],wrong=[];
 for(const v of live)try{journalLines(v);good.push(v)}catch(e){wrong.push('भौचर '+v.no+' ('+v.date+'): '+e.message)}
 const B=balanceSheet(book,good),tb=trialBalance(book,good),cash=cashBook(book,good),adv=advanceRegister(book,good),dep=depositRegister(book,good);
 sections.push({id:'accounts',title:'लेखा',headers:['विवरण','रकम'],rows:[['आम्दानी',paisa(B.income)],['खर्च',paisa(B.expense)],['नगद मौज्दात',paisa(cash.cash)],...book.banks.map(b=>['बैंक मौज्दात'+(b.name?' — '+b.name:''),paisa(tb.rows.filter(r=>r.acct==='bank:'+b.id).reduce((a,r)=>a+r.dr-r.cr,0))]),['पेश्की बाँकी',paisa(adv.outstanding)],['धरौटी',paisa(dep.total)],['तिर्न बाँकी कर (TDS)',paisa(B.liabilities.tds)],['चालु भौचर',live.length+' वटा'],['रद्द भौचर',vouchers.length-live.length+' वटा']],note:'आर्थिक वर्ष '+year});
 const spent=budgetLedger(book,good),used=spent.filter(r=>r.budget||r.spent);
 if(used.length)sections.push({id:'budget',title:'बजेट र खर्च',headers:['शीर्षक','बजेट','खर्च','बाँकी'],rows:used.map(r=>[(r.head.code?r.head.code+' ':'')+r.head.name,paisa(r.budget),paisa(r.spent),paisa(r.remaining)]),note:''});
 if(live.length){
  c.bad(area,['सबै भौचरको डेबिट र क्रेडिट बराबर छ','यी भौचर मिलेका छैनन्'],wrong,FIX.accounts);
  c.bad(area,['सन्तुलन परीक्षण मिलेको छ','सन्तुलन परीक्षण मिलेको छैन'],tb.dr===tb.cr?[]:['डेबिट '+paisa(tb.dr)+', क्रेडिट '+paisa(tb.cr)],FIX.accounts);
  c.bad(area,['सम्पत्ति र दायित्व बराबर छ','सम्पत्ति र दायित्व बराबर छैन'],B.assets.total===B.liabilities.total?[]:['सम्पत्ति '+paisa(B.assets.total)+', दायित्व '+paisa(B.liabilities.total)],FIX.accounts);
  const same=[...groups(vouchers,v=>String(v.no)).values()].filter(l=>l.length>1).map(l=>'भौचर '+l[0].no+' ('+l.length+' वटा)'),nos=new Set(vouchers.map(v=>v.no)),gone=[];
  for(let n=1;n<book.nextNo&&gone.length<200;n++)if(!nos.has(n))gone.push('भौचर '+n+' भेटिएन');
  c.bad(area,['भौचर नम्बर दोहोरिएको वा छुटेको छैन','दोहोरिएका वा छुटेका भौचर नम्बर'],[...same,...gone],FIX.accounts);
  const heads=new Set([...book.heads.income,...book.heads.expense].map(h=>h.id));
  c.bad(area,['सबै भौचरको शीर्षक सूचीमा छ','सूचीमा नभएको शीर्षक राखिएका भौचर'],good.filter(v=>journalLines(v).some(l=>l.headId&&!heads.has(l.headId))).map(v=>'भौचर '+v.no+' ('+v.date+')'),FIX.accounts);
  const low=[];let c0=false,b0=new Set();
  for(const r of cash.rows)if(!r.cancelled&&!c0&&r.cash<0){c0=true;low.push('नगद '+paisa(r.cash)+(r.v?' — '+r.v.date+' मा':''))}
  for(const b of book.banks)for(const r of cashBook(book,good,{bankId:b.id}).rows)if(!r.cancelled&&!b0.has(b.id)&&r.bank<0){b0.add(b.id);low.push('बैंक '+(b.name||'')+' '+paisa(r.bank)+(r.v?' — '+r.v.date+' मा':''))}
  c.bad(area,['नगद वा बैंक मौज्दात ऋणात्मक भएको छैन','नगद वा बैंक मौज्दात ऋणात्मक भएको छ'],low,FIX.accounts);
  c.bad(area,['पेश्की र धरौटी दिएको/राखेकोभन्दा बढी फर्छ्योट छैन','पेश्की वा धरौटी दिएको/राखेकोभन्दा बढी फर्छ्योट भएको छ'],[...adv.list.filter(r=>r.balance<0).map(r=>'पेश्की — '+r.party+': '+paisa(r.balance)),...dep.list.filter(r=>r.balance<0).map(r=>'धरौटी — '+r.party+': '+paisa(r.balance))],FIX.accounts);
  const open=(book.school?.audit?.beruju??[]).filter(r=>berujuLeft(r)||!r.amount);if(book.school?.audit?.beruju)c.todo(area,['सबै बेरुजु फर्छ्यौट भएको छ','फर्छ्यौट गर्न बाँकी बेरुजु'],open.map(r=>[r.year,r.ref,r.detail].filter(Boolean).join(', ')+': '+paisa(berujuLeft(r))),FIX.accounts);
 if(spent.some(r=>r.budget))c.bad(area,['खर्च बजेटभन्दा बढी छैन','खर्च बजेटभन्दा बढी भएका शीर्षक'],spent.filter(r=>r.spent>r.budget).map(r=>r.head.name+': '+(r.budget?paisa(r.spent-r.budget)+' बढी':'बजेट राखिएको छैन, खर्च '+paisa(r.spent))),FIX.accounts);
  c.todo(area,['म्याद नाघेको पेश्की छैन','म्याद नाघेको पेश्की'],openAdvances(book,good,text(today).replaceAll('/','-')).filter(a=>a.overdue).map(a=>a.party+': '+paisa(a.amount)+', म्याद '+a.due),FIX.accounts);
 }
 if(salary?.book&&salary.year===year){
  const out=[];
  for(const p of activePaid(salary.book)){
   const when=periodText(p.fromMonth,p.toMonth),done=postedParts(p,vouchers);
   if(!done.size){out.push(when+': लेखामा चढाइएको छैन');continue}
   try{const left=salaryVoucherPlan(p,{date:p.date,bankId:'main',source:'federal',heads:book.heads,advances:[]}).plan.filter(x=>!done.has(x.part));if(left.length)out.push(when+': '+left.length+' वटा भौचर बाँकी')}catch{/* the salary head was renamed: nothing to compare with */}
  }
  if(activePaid(salary.book).length)c.bad('तलब',['भुक्तानी भएको तलब लेखामा चढेको छ','भुक्तानी भएको तलब लेखामा पूरा चढेको छैन'],out,FIX.accounts);
 }
 if(stock?.items?.length){
  const rows=[],minus=[];
  for(const i of stock.items)try{const l=itemLedger(stock,i.id);rows.push([i.name,qtyText(l.qty)+' '+text(i.unit),paisa(l.value)])}catch(e){minus.push(e.message);rows.push([i.name,'नमिलेको','—'])}
  sections.push({id:'stock',title:'जिन्सी',headers:['सामान','मौज्दात','मूल्य'],rows,note:'आर्थिक वर्ष '+year});
  c.bad('जिन्सी',['मौज्दातभन्दा बढी निकासा छैन','मौज्दातभन्दा बढी निकासा भएका सामान'],minus,FIX.accounts);
  if(!minus.length&&Object.keys(stock.inspection??{}).length)c.bad('जिन्सी',['गनेको सामान र किताब मिल्छ','गनेको सामान र किताब मिल्दैन'],inspection(stock).filter(x=>x.diff).map(x=>x.item.name+': किताबमा '+qtyText(x.book)+', गन्दा '+qtyText(x.counted)),FIX.accounts);
 }
 return sections;
}

const COUNT_NAMES={marks:'पुराना अङ्कका अभिलेख',class_mark_drafts:'अङ्कका Draft',attendance:'हाजिरीका अभिलेख',certificates:'पुराना प्रमाणपत्र',exams:'परीक्षा'};
function otherPart({school,profile,logo,released,counts},c){
 const p=profile??{};
 c.todo('विद्यालय',['विद्यालयको विवरण पूरा छ','विद्यालयको विवरणमा राख्न बाँकी'],[!text(p.nameEnglish)&&'English नाम',!text(p.nameNepali)&&'नेपाली नाम',!text(p.addressEnglish)&&'English ठेगाना',!text(p.addressNepali)&&'नेपाली ठेगाना',!text(p.establishedNepali,p.establishedEnglish)&&'स्थापना वर्ष',!logo&&'लोगो'].filter(Boolean),FIX.profile);
 const online=(released?.exams??[]).filter(e=>released.versions?.[e.id]);
 const rows=[['विद्यालयको नाम',text(p.nameNepali,p.nameEnglish,school?.name)],['ठेगाना',text(p.addressNepali,p.addressEnglish)],['अनलाइन नतिजा',online.length?online.map(e=>classLabel(e.classId)+' '+termName(String(e.id).split('_')[2])).join(', '):'प्रकाशन गरिएको छैन']];
 for(const [k,label] of Object.entries(COUNT_NAMES))if(Number.isSafeInteger(counts?.[k]))rows.push([label,counts[k]]);
 return {id:'other',title:'विद्यालय र अन्य अभिलेख',headers:['विवरण','अवस्था'],rows,note:''};
}

// One line for each part of the school, so the page and the print open with a short list.
// [id, title, names used by its checks, its tables]
const AREAS=[['students','विद्यार्थी',['विद्यार्थी'],['students']],['staff','शिक्षक तथा कर्मचारी',['शिक्षक/कर्मचारी'],['staff']],['subjects','विषय र पूर्णाङ्क',['विषय'],['subjects']],['marks','परीक्षाको अङ्क र नतिजा',['परीक्षाको अङ्क'],['marks']],['attendance','हाजिरी',['हाजिरी'],['attendance']],['assessment','CDC मूल्याङ्कन (कक्षा १–५)',['CDC मूल्याङ्कन'],['assessment']],['users','प्रयोगकर्ता र जिम्मेवारी',['प्रयोगकर्ता र जिम्मेवारी','प्रयोगकर्ता'],['users']],['salary','तलब',['तलब'],['salary']],['accounts','लेखा र बजेट',['लेखा'],['accounts','budget']],['stock','जिन्सी',['जिन्सी'],['stock']],['other','विद्यालय र अन्य',['विद्यालय'],['other']]];
function areaList(checks,sections){
 return AREAS.map(([id,title,names,ids])=>{
  const own=checks.filter(c=>names.includes(c.area)),of=state=>own.filter(c=>c.state===state);
  return {id,title,bad:of('bad'),todo:of('todo'),unread:of('unread'),ok:of('ok'),sections:ids.map(x=>sections.find(s=>s.id===x)).filter(Boolean)};
 }).filter(a=>a.bad.length+a.todo.length+a.unread.length+a.ok.length+a.sections.length);
}

// data[key] is the loaded value; data.errors[key] is why it could not be read.
export function buildSchoolReport(data){
 const c=collector(),sections=[],err=data.errors??{},down=(area,...keys)=>{const k=keys.find(x=>err[x]);if(!k)return false;c.unread(area,err[k]);return true};
 let active=[],staff=null,subject=null,started=[],teachers='—';
 if(!down('विद्यार्थी','students')){const r=studentPart(data,c);active=r.active;sections.push(r.section)}
 if(!down('शिक्षक/कर्मचारी','staff')){staff=staffPart(data,c);sections.push(staff.section);teachers=staff.now.length}
 if(!down('विषय','subjects','settings','students')){subject=subjectPart(data,active,c);sections.push(subject.section);
  if(!down('परीक्षाको अङ्क','saves','manifests','electives')){if(data.saves){const r=marksPart(data,subject,active,c);sections.push(r.section);started=r.started}else sections.push({id:'marks',title:'परीक्षाको अङ्क प्रविष्टि',headers:[],rows:[],note:'यो विद्यालयमा Main Ledger खुला गरिएको छैन।'})}}
 if(!down('हाजिरी','attendance','students'))sections.push(attendancePart(data,active,c));
 if(!down('CDC मूल्याङ्कन','assessment','students')&&active.some(s=>/^[1-5]$/.test(s.class)))sections.push(assessmentPart(data,active,c));
 if(!down('प्रयोगकर्ता','members','assignments','names','subjects','students')&&subject)sections.push(userPart(data,{subjects:data.subjects,live:subject.live},staff,active,c));
 if(!down('तलब','salary'))sections.push(salaryPart(data,staff,c));
 if(!down('लेखा','accounts'))sections.push(...accountPart({...data,salary:err.salary?null:data.salary},c));
 if(!down('विद्यालय','profile'))sections.push(otherPart(data,c));
 const count=s=>c.checks.filter(x=>x.state===s).length;
 return {sections,checks:c.checks,areas:areaList(c.checks,sections),started,totals:{ok:count('ok'),bad:count('bad'),todo:count('todo'),unread:count('unread')},
  cards:[['विद्यार्थी',err.students?'—':active.length],['शिक्षक/कर्मचारी',teachers],['विषय',subject?subject.live.length:'—'],['प्रयोगकर्ता',err.members?'—':data.members.filter(m=>m.active===true).length]]};
}

// One row for each class of a term, from the same rows as the wall result.
export function resultRow(classNo,rows){
 const n=v=>rows.filter(r=>r.gpa===v).length,done=rows.filter(r=>r.complete),avg=done.length?(done.reduce((a,r)=>a+Number(r.gpa),0)/done.length).toFixed(2):'—',top=done.length?Math.max(...done.map(r=>Number(r.gpa))):null;
 return [classLabel(classNo),rows.length,done.length,n('NG'),n('Absent'),n('Pending'),avg,top===null?'—':top.toFixed(2)+' — '+done.filter(r=>Number(r.gpa)===top).map(r=>r.name).slice(0,3).join(', ')];
}
export const RESULT_HEADERS=Object.freeze(['कक्षा','विद्यार्थी','GPA आएका','NG','अनुपस्थित','अङ्क बाँकी','औसत GPA','सबैभन्दा बढी GPA']);
