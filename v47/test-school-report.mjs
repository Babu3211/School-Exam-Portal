import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildSchoolReport,resultRow,classLabel} from './school-report-core.mjs';
import {reportPrintHtml} from './native-school-report-view.mjs';
import {emptyBook,cleanBook} from './salary-book-store.mjs';
import {emptyAccountBook} from './accounts-store.mjs';
const schoolId='12345678',now={seconds:1,nanoseconds:0};
const student=(id,k,roll,more={})=>({id,schoolId,class:k,name:'Student '+id,nameEnglish:'Student '+id,studentNameNepali:'विद्यार्थी',rollNo:roll,gender:'Male',dob:'2070-01-01',fatherName:'Father '+id,permanentAddress:'Ward 1',phone:'98',studentIemisId:'I'+id,...more});
const components=[{key:'theory',name:'Theory',fullMarks:50}];
const setting=(k,s,t)=>({id:k+'_'+s+'_'+t,schoolId,classId:k,subjectId:s,examId:t,active:true,components});
const save=(k,s,t,ids,version=1,marks=40)=>({format:'smss-v47-spark-reviewed-class-save-v1',schoolId,classId:k,subjectId:s,examId:t,rosterVersion:version,saveRevision:1,savedBy:'admin1',savedAt:now,components,draft:{format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId,classId:k,subjectId:s,examId:t,settingsId:k+'_'+s+'_'+t,rosterCount:ids.length,revision:1,updatedBy:'admin1',updatedAt:now,entries:[...ids].sort().map(studentId=>({studentId,isAbsent:false,values:{theory:marks},totalObtained:marks}))}});
const roster=(k,ids,version=1)=>[k,{schoolId,classId:k,version,ids}];
const staff=(id,more={})=>({id,schoolId,staffId:'E'+id,nameEnglish:'Teacher '+id,nameNepali:'शिक्षक',position:'प्रा.वि.',appointmentDateBs:'2070-01-01',appointmentType:'permanent',qualification:'B.Ed.',phone:'98'+id,permanentAddress:'Ward 2',status:'कार्यरत',...more});
const good=()=>({schoolId,today:'2083/09/10',errors:{},school:{name:'School'},profile:{nameEnglish:'School',nameNepali:'विद्यालय',addressEnglish:'A',addressNepali:'क',establishedNepali:'2030'},logo:'data:',released:null,counts:{marks:0},
 students:[student('a','6','1'),student('b','6','2')],staff:[staff('1',{authUid:'teach1'})],subjects:[{id:'m',schoolId,class:'6',name:'Mathematics',creditHour:5,active:true}],
 settings:['1st','2nd'].map(t=>setting('6','m',t)),manifests:new Map([roster('6',['a','b'])]),electives:new Map(),saves:new Map([['6_m_1st',save('6','m','1st',['a','b'])]]),
 attendance:[{id:'1',schoolId,class:'6',date:'2026-12-20',studentId:'a',present:true},{id:'2',schoolId,class:'6',date:'2026-12-20',studentId:'b',present:false}],attendanceCut:false,assessment:[],
 members:[{id:'teach1',uid:'teach1',schoolId,role:'teacher',active:true}],names:new Map([['teach1','Teacher 1']]),assignments:[{schoolId,uid:'teach1',classId:'6',subjectId:'m',active:true}],salary:null,accounts:null});
const find=(r,title)=>{const c=r.checks.find(c=>c.name.includes(title));assert.ok(c,'Check missing: '+title);return c};
const section=(r,id)=>r.sections.find(s=>s.id===id);
{
 const before=good(),r=buildSchoolReport(before);
 assert.deepEqual(r.checks.filter(c=>c.state!=='ok'),[],'A complete school has nothing to correct');
 for(const c of r.checks)assert.ok(c.title===c.name);assert.deepEqual(before,good(),'Records are never changed');
 assert.deepEqual(section(r,'students').rows,[['कक्षा 6',2,2,0,0],['जम्मा',2,2,0,0]]);
 assert.deepEqual(section(r,'marks').rows,[['कक्षा 6','1/1','0/1','—','—']]);assert.deepEqual(r.started,['1st']);
 assert.deepEqual(section(r,'attendance').rows,[['कक्षा 6',1,'50%',1,0,'2026-12-20']]);
 assert.deepEqual(r.areas.map(a=>a.id),['students','staff','subjects','marks','attendance','users','salary','accounts','other']);assert.equal(r.areas.reduce((n,a)=>n+a.ok.length,0),r.checks.length,'Every check is in one part');
 console.log('PASS a matching school: every check right, counts exact, nothing changed');
}
{
 const d=good();
 d.students.push(student('c','6','२',{studentIemisId:'Ia',phone:''}),student('d','6','4',{active:false}));
 d.staff.push(staff('2',{phone:'981',qualification:''}));
 d.subjects.push({id:'s',schoolId,class:'6',name:'Science',active:true});
 d.attendance.push({id:'3',schoolId,class:'7',date:'2026-12-21',studentId:'a',present:true});
 d.members.push({id:'gone12',uid:'gone12',schoolId,role:'teacher',active:false});d.assignments.push({schoolId,uid:'gone12',classId:'6',subjectId:'old',active:true});
 const r=buildSchoolReport(d);
 assert.match(find(r,'रोल नम्बर दोहोरिएको').items[0],/रोल 2: Student b, Student c/,'Nepali and English digits are one roll number');
 assert.equal(find(r,'IEMIS ID दुई').state,'bad');for(const c of r.checks.filter(c=>c.state!=='ok'))assert.notEqual(c.title,c.name,'A wrong check must not read as right');assert.match(find(r,'कक्षा सूची मिलेको').items[0],/Student c/);
 assert.equal(find(r,'सम्पर्क नम्बर दुई').state,'bad');assert.deepEqual(find(r,'शैक्षिक योग्यता').items,['शिक्षक']);assert.deepEqual(find(r,'Credit Hour').items,['कक्षा 6: Science']);
 assert.equal(find(r,'सेटिङ कुनै विषयमा').items.length,2);assert.match(find(r,'सबै विषयमा शिक्षक').items[0],/Science/);
 assert.equal(find(r,'चालु विषयकै').items.length,1);assert.equal(find(r,'शिक्षकको खाता खुला').state,'bad');
 assert.equal(find(r,'विद्यार्थीको कक्षासँग').state,'bad');assert.equal(find(r,'सम्पर्क नम्बर राखिएको').area,'विद्यार्थी');
 assert.equal(section(r,'students').rows[0][1],3,'Inactive student not counted');
 console.log('PASS planted mistakes in students, staff, subjects, attendance and duties are all named');
}
{
 // A late student is "to fill in"; a save that no longer fits its settings is "does not match".
 const d=good();d.students.push(student('c','6','3'));d.manifests=new Map([roster('6',['a','b','c'],2)]);
 let r=buildSchoolReport(d);assert.deepEqual(find(r,'विद्यार्थीको अङ्क छुटेको').items,['कक्षा 6, पहिलो परीक्षा, Mathematics: Student c']);assert.equal(find(r,'Save भएको अङ्क').state,'ok');
 d.saves.set('6_m_1st',save('6','m','1st',['a','b'],1,60));r=buildSchoolReport(d);assert.equal(find(r,'Save भएको अङ्क').state,'bad');
 // Classes 11/12: only the students who take the subject are expected.
 const u=good();u.students=[student('a','11','1'),student('b','11','2')];u.subjects[0].class='11';u.settings=[setting('11','m','1st')];u.manifests=new Map([roster('11',['a','b'])]);u.electives=new Map([['11_m',{schoolId,classId:'11',subjectId:'m',classVersion:1,version:1,ids:['a']}]]);u.saves=new Map([['11_m_1st',save('11','m','1st',['a'])]]);u.attendance=[];
 r=buildSchoolReport(u);assert.equal(find(r,'विद्यार्थीको अङ्क छुटेको').state,'ok');assert.equal(find(r,'Save भएको अङ्क').state,'ok');
 console.log('PASS marks: late student, changed settings, subject choice in classes 11 and 12');
}
{
 const d=good(),book=emptyAccountBook(),v=(no,more)=>({id:'v'+no,no,date:'2083-04-1'+no,month:4,type:'income',mode:'bank',bankId:'main',source:'federal',amount:100000,tds:0,headId:book.heads.income[0].id,status:'active',...more});
 book.nextNo=5;book.opening.cash=5000;
 d.accounts={year:'2083-84',book,stock:null,vouchers:[v(1),v(2,{type:'expense',headId:book.heads.expense[0].id,amount:150000}),v(4,{status:'cancelled'})]};
 const s=emptyBook();s.staff=[{id:'s1',name:'क',scale:30000,rank:'x',account:'12',regId:'1'},{id:'s2',name:'ख',scale:30000,rank:'x',account:'१२',regId:'left'}];
 s.settings.paid=[{id:'pabc123',status:'paid',date:'2083-06-30',fromMonth:4,toMonth:6,festivalOption:'no',totals:{count:2,taxableGross:100,netPayable:99,taxAmount:1},rows:[]}];
 d.salary={year:'2083-84',book:cleanBook(s)};
 const r=buildSchoolReport(d);
 assert.equal(find(r,'सन्तुलन परीक्षण').state,'ok');assert.equal(find(r,'सम्पत्ति र दायित्व').state,'ok');
 assert.deepEqual(find(r,'भौचर नम्बर').items,['भौचर 3 भेटिएन']);assert.match(find(r,'ऋणात्मक').items[0],/बैंक .*-500\.00/);
 assert.equal(find(r,'बैंक खाता नम्बर').state,'bad');assert.deepEqual(find(r,'विवरणमा कार्यरत').items,['ख']);assert.match(find(r,'लेखामा चढेको').items[0],/चढाइएको छैन/);
 assert.deepEqual(section(r,'accounts').rows.slice(0,2),[['आम्दानी','रु. 1,000.00'],['खर्च','रु. 1,500.00']]);
 console.log('PASS salary and accounts: missing voucher, bank below zero, shared account, unposted salary');
}
{
 // What could not be read is said so, never called right, and does not hide the rest.
 const d=good();delete d.students;d.errors.students='पढ्न सकिएन';const r=buildSchoolReport(d);
 assert.ok(r.totals.unread>=1);assert.ok(section(r,'staff'));assert.equal(section(r,'students'),undefined);assert.equal(r.cards[0][1],'—');assert.equal(r.areas.reduce((n,a)=>n+a.unread.length+a.bad.length+a.todo.length+a.ok.length,0),r.checks.length);
 const e=good();e.students=[];e.staff=[];e.subjects=[];e.settings=[];e.saves=null;e.manifests=null;e.attendance=[];e.members=[];e.assignments=[];const z=buildSchoolReport(e);
 assert.equal(z.totals.bad,0);assert.ok(!z.checks.some(c=>c.area==='विद्यार्थी'||c.area==='परीक्षाको अङ्क'),'Nothing recorded is not reported as right');
 console.log('PASS unread parts and an empty school are not called right');
}
assert.deepEqual(resultRow('6',[{name:'A',gpa:'3.60',complete:true},{name:'B',gpa:'3.20',complete:true},{name:'C',gpa:'NG',complete:false},{name:'D',gpa:'Pending',complete:false}]),['कक्षा 6',4,2,1,0,1,'3.40','3.60 — A']);
{
 const d=good();d.students[0].rollNo='';d.students[0].nameEnglish='<img src=x>';const html=reportPrintHtml({school:'<b>',date:'2083/09/10',report:buildSchoolReport(d),results:[],resultTitle:''});
 assert.ok(!html.includes('<img src=x>')&&!html.includes('<h1><b>'));assert.match(html,/size:A4/);
 const view=readFileSync(new URL('./native-school-report-view.mjs',import.meta.url),'utf8')+readFileSync(new URL('./school-report-data.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(view,/\b(?:setDoc|addDoc|updateDoc|deleteDoc|writeBatch|runTransaction)\b/,'The report never writes');
 const link=readFileSync(new URL('./index.html',import.meta.url),'utf8').match(/<a [^>]*href="\.\/school-report\.html"/)[0];assert.match(link,/data-required-role="school_admin"/);
 console.log('PASS print is escaped, the report only reads, menu is for the School Admin');
}
