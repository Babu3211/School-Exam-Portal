// Subject and term names in English: the one-button correction with a full class 9 of optional choices, the subjects of
// an added examination on the Examinations page, and Marks Entry that waits until a term is chosen. Invented data only.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {buildDisplayRosterCandidate} from '../display-roster-candidate.mjs';
export async function runSubjectNames({login,open,db,sid,base}){
 const shots='v47-daily-work-artifacts';await mkdir(shots,{recursive:true});
 const students=Array.from({length:40},(_,i)=>({id:'n'+String(i+1).padStart(2,'0'),schoolId:sid,class:'9',active:true,rollNo:String(i+1),name:'Synthetic Learner '+(i+1),optionalSubject1:i%2?'ऐच्छिक प्रथम अर्थशास्त्र':'ऐच्छिक प्रथम अतिरिक्त गणित'}));
 const subjects={n4_nep:['4','नेपाली'],n4_mat:['4','गणित'],n4_odd:['4','नदी र पहाड'],n4_eng:['4','English'],n6_sci:['6','विज्ञान तथा प्रविधि'],n9_nep:['9','अनिवार्य नेपाली'],n9_eco:['9','ऐच्छिक प्रथम अर्थशास्त्र'],n9_mat:['9','ऐच्छिक प्रथम अतिरिक्त गणित']};
 const batch=db.batch();
 for(const {id,...rest} of students)batch.set(db.doc(base+'/students/'+id),rest);
 batch.set(db.doc(base+'/class_roster_manifests/9'),buildDisplayRosterCandidate({schoolId:sid,classId:'9',students}));
 for(const [id,[c,name]] of Object.entries(subjects))batch.set(db.doc(base+'/subjects/'+id),{schoolId:sid,class:c,name,creditHour:4,active:true});
 const setting=(c,s,t,full)=>{const id=[c,s,t].join('_');batch.set(db.doc(base+'/mark_settings/'+id),{id,schoolId:sid,classId:c,subjectId:s,examId:t,active:true,components:[{key:'la',name:'LA',fullMarks:10},{key:'got',name:'Obtained LA',fullMarks:full}]})};
 setting('4','n4_nep','1st',40);setting('4','n4_mat','1st',40);setting('4','n4_nep','final',40);
 batch.set(db.doc(base+'/exams/1st'),{schoolId:sid,term:'1st'});
 // An old mark kept under the Nepali name must not stop the correction.
 batch.set(db.doc(base+'/marks/n4_old'),{schoolId:sid,class:'4',subject:'नेपाली',subjectId:'n4_nep',studentId:'x'});
 batch.set(db.doc(base+'/class_mark_drafts/4_n4_mat_1st'),{schoolId:sid});
 await batch.commit();
 const nepali=/[\u0900-\u097f]/,name=async id=>(await db.doc(base+'/subjects/'+id).get()).data().name;
 const wide={viewport:{width:1280,height:900},deviceScaleFactor:2};
 const a=await login('dw-admin',wide),p=a.page,settle=b=>b.locator('#cls:enabled').waitFor();

 // Examinations: the added First Term shows its subjects, class by class, and they can be corrected there.
 await open(p,'./exams.html');
 const exams=p.locator('#nativeExams'),panel=exams.locator('#examSubjects');
 await panel.locator('.exam-picks button').first().waitFor();
 assert.deepEqual(await panel.locator('.exam-picks button').allTextContents(),['First Term 2083'],'only the added examination');
 assert.equal(await panel.locator('#cls').count(),0,'no examination is open beforehand');assert.equal(await exams.locator('#term').inputValue(),'');assert.equal(await exams.locator('#examYear').inputValue(),'2083');
 await panel.locator('.exam-picks button').click();await panel.locator('#cls:enabled').waitFor();
 await panel.locator('#cls').selectOption('4');await panel.getByRole('cell',{name:'Mathematics',exact:true}).waitFor();
 const row=t=>panel.locator('.exam-table tbody tr').filter({hasText:t}),key=(r,name)=>r.getByRole('button',{name,exact:true});
 assert.equal(await panel.locator('.exam-table tbody tr').count(),4);
 assert.match(await panel.locator('.card h2').textContent(),/^First Term/);
 assert.equal(await key(row('Mathematics'),'Save').count(),0,'saved marks keep their full marks');assert.equal(await row('Mathematics').locator('input:enabled').count(),0);
 await key(row('Mathematics'),'Edit Name').click();
 await panel.locator('#editor input').first().fill('Mathematics');await key(panel.locator('#editor'),'Save').click();
 await panel.locator('#status').filter({hasText:'विषय अद्यावधिक भयो'}).waitFor();await settle(panel);assert.equal(await name('n4_mat'),'Mathematics');
 // Added, changed and deleted in the table itself; what is typed for another subject stays.
 await row('नदी').locator('input').fill('9');await row('English').locator('input').fill('12');assert.equal(await row('English').locator('.sum').textContent(),'48');
 await p.screenshot({path:shots+'/exam-subjects-computer.png'});
 await key(row('English'),'Add').click();await row('English').and(panel.locator('tr:not(.missing)')).waitFor();await settle(panel);
 const full=async()=>(await db.doc(base+'/mark_settings/4_n4_eng_1st').get()).data()?.components.map(c=>c.fullMarks);assert.deepEqual(await full(),[12,48]);
 assert.equal(await row('नदी').locator('input').inputValue(),'9');await key(row('नदी'),'Add').click();await row('नदी').and(panel.locator('tr:not(.missing)')).waitFor();await settle(panel);
 assert.equal(await key(row('English'),'Save').count(),0,'Save shows only after a change');
 await row('English').locator('input').fill('14');await key(row('English'),'Save').click();await panel.locator('#status').filter({hasText:'सेटिङ Save भयो'}).waitFor();await settle(panel);assert.deepEqual(await full(),[14,56]);
 await key(row('नदी'),'Delete').click();await panel.locator('tr.missing').filter({hasText:'नदी'}).waitFor();await settle(panel);assert.equal((await db.doc(base+'/mark_settings/4_n4_odd_1st').get()).exists,false);
 assert.match(a.dialogs.at(-1),/कुनै अङ्क छैन/);
 // A newly added examination appears at once.
 await exams.locator('#term').selectOption('final');await exams.locator('#create:enabled').click();
 await panel.locator('.exam-picks button',{hasText:'Final Term'}).click();await panel.locator('h2',{hasText:'Final Term'}).waitFor();await settle(panel);
 assert.equal(await panel.locator('#cls').inputValue(),'4','the class stays');
 assert.equal(await panel.locator('#copyFirstTerm').count(),0,'Final has its own Theory paper');
 // Second Term gets First Term's subjects with one button; other full marks become First Term's, except where marks are already saved.
 const own=db.doc(base+'/mark_settings/4_n4_nep_2nd'),had={...(await db.doc(base+'/mark_settings/4_n4_nep_1st').get()).data(),id:'4_n4_nep_2nd',examId:'2nd',components:[{key:'count',name:'No. of Learning Achievement',fullMarks:7},{key:'obtained',name:'Obtained Learning Achievement',fullMarks:28}]};await own.set(had);
 const lockedSetting=db.doc(base+'/mark_settings/4_n4_mat_2nd'),locked={...had,id:'4_n4_mat_2nd',subjectId:'n4_mat'},oldMark=db.doc(base+'/marks/second_kept');await lockedSetting.set(locked);await oldMark.set({schoolId:sid,class:'4',term:'2nd',subjectId:'n4_mat',studentId:'none'});
 await exams.locator('#term').selectOption('2nd');await exams.locator('#create:enabled').click();
 await panel.locator('.exam-picks button',{hasText:'Second Term'}).click();await panel.locator('h2',{hasText:'Second Term'}).waitFor();await settle(panel);
 const firsts=(await db.collection(base+'/mark_settings').where('examId','==','1st').get()).docs.map(d=>d.data()),seconds=async()=>(await db.collection(base+'/mark_settings').where('examId','==','2nd').get()).docs.map(d=>d.data());
 await panel.locator('#copyFirstTerm').click();await panel.locator('#status').filter({hasText:'मा थपिए'}).waitFor();await settle(panel);
 const marksOf=l=>Object.fromEntries(l.map(d=>[d.classId+d.subjectId,d.components.map(c=>c.fullMarks).join()])),want={...marksOf(firsts),['4n4_mat']:'7,28'};
 assert.deepEqual(marksOf(await seconds()),want,'every First Term subject, same full marks');assert.notEqual(marksOf([(await own.get()).data()])['4n4_nep'],'7,28');assert.deepEqual((await lockedSetting.get()).data(),locked,'a subject with marks keeps its full marks');assert.match(await panel.locator('#status').textContent(),/नबदलिएका: Class 4 Mathematics/);await oldMark.delete();await lockedSetting.update({components:firsts.find(d=>d.subjectId==='n4_mat').components});
 assert.deepEqual(marksOf((await db.collection(base+'/mark_settings').where('examId','==','1st').get()).docs.map(d=>d.data())),marksOf(firsts),'First Term unchanged');
 await p.screenshot({path:shots+'/second-term-copied.png'});
 await panel.locator('#copyFirstTerm').click();await panel.locator('#status').filter({hasText:'पहिल्यै छन्'}).waitFor();await settle(panel);
 await row('English').locator('input').fill('15');await key(row('English'),'Save').click();await panel.locator('#status').filter({hasText:'सेटिङ Save भयो'}).waitFor();await settle(panel);assert.equal(marksOf(await seconds())['4n4_eng'],'15,60');assert.deepEqual(await full(),[14,56],'First Term keeps its own');
 await key(row('English'),'Delete').click();await panel.locator('tr.missing').filter({hasText:'English'}).waitFor();await settle(panel);assert.equal(marksOf(await seconds())['4n4_eng'],undefined);
 await key(row('English'),'Add').click();await row('English').and(panel.locator('tr:not(.missing)')).waitFor();await settle(panel);assert.equal(marksOf(await seconds())['4n4_eng'],'14,56');
 assert.deepEqual(a.errors,[]);
 console.log('PASS Examinations: subjects of an added examination are shown, added and corrected; saved marks stay protected');

 // Assessment Settings: every Nepali name in every class corrected with one button.
 await open(p,'./subject-manager.html');
 const manager=p.locator('#nativePage');await manager.locator('#openEnglishNames:enabled').click();
 const lines=manager.locator('#editor tbody tr');assert.equal(await lines.count(),6);
 assert.deepEqual(await lines.locator('input').evaluateAll(n=>n.map(x=>x.value)).then(v=>v.filter(Boolean).length),5,'an unknown name is left for the Admin, never guessed');
 await p.waitForTimeout(800);assert.ok(await manager.locator('#saveEnglishNames').evaluate(b=>{const r=b.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight}),'the list is in view');
 await p.screenshot({path:shots+'/english-names-computer.png'});
 await manager.locator('#saveEnglishNames').click();await manager.locator('#status').filter({hasText:'५ विषयको नाम English मा मिल्यो'}).waitFor();
 assert.match(await manager.locator('#status').textContent(),/खाली छोडिएकाले/);assert.doesNotMatch(await manager.locator('#status').textContent(),/बदलिएनन्/);
 const now=Object.fromEntries(await Promise.all(Object.keys(subjects).map(async id=>[id,await name(id)])));
 assert.equal(now.n4_nep,'Nepali');assert.ok(nepali.test(now.n4_odd));for(const [id,n] of Object.entries(now))if(id!=='n4_odd')assert.ok(!nepali.test(n),id+' '+n);
 // The students' own optional choices follow the new name.
 const chosen=(await db.collection(base+'/students').where('class','==','9').get()).docs.map(d=>d.data().optionalSubject1);
 assert.equal(chosen.length,40);assert.equal(chosen.filter(x=>x===now.n9_eco).length,20);assert.equal(chosen.filter(x=>x===now.n9_mat).length,20);
 assert.equal((await db.doc(base+'/marks/n4_old').get()).data().subject,'नेपाली','old marks untouched');
 await settle(manager);await manager.locator('#openEnglishNames').click();await manager.locator('#editor tbody input').fill('River and Hill');await manager.locator('#saveEnglishNames').click();
 await manager.locator('#nepaliNames').waitFor({state:'hidden'});assert.equal(await name('n4_odd'),'River and Hill');
 assert.deepEqual(a.errors,[]);
 console.log('PASS subject names: all classes corrected to English with one button, 40 optional choices followed, unknown name asked');

 // One table for the examination: all subjects of Class 9 added together, two changed and saved together.
 await settle(manager);await manager.locator('#cls').selectOption('9');await manager.locator('#examTable [data-term=final]').waitFor();await settle(manager);assert.equal(await manager.locator('#examTable [aria-pressed=true]').count(),0,'no examination is open beforehand');
 await manager.locator('#examTable [data-term=final]').click();await manager.locator('#examTable h2',{hasText:'Final Term'}).waitFor();
 await manager.locator('#addAllSettings').click();await manager.locator('#status').filter({hasText:'३ विषयको Final Term सेटिङ Save भयो'}).waitFor();await settle(manager);
 const boxes=manager.locator('#examTable .exam-table tbody tr');for(const n of [0,1])await boxes.nth(n).locator('input').first().fill('6');
 await manager.evaluate(e=>e.shadowRoot.getElementById('examTable').scrollIntoView({block:'center'}));await p.screenshot({path:shots+'/assessment-settings-computer.png'});
 await manager.locator('#saveAllSettings').click();await manager.locator('#status').filter({hasText:'२ विषयको'}).waitFor();
 assert.equal((await db.collection(base+'/mark_settings').where('classId','==','9').get()).docs.filter(d=>d.data().components[0].fullMarks===6).length,2);
 assert.deepEqual(a.errors,[]);
 console.log('PASS Assessment Settings: one table for a class and examination, Add All and Update All');

 // Marks Entry: nothing is chosen beforehand, and nothing opens until a term is chosen.
 await settle(manager);await open(p,'./marks-entry.html');
 const marks=p.locator('#nativeMarksEntry');await marks.locator('#work').waitFor();
 assert.equal(await marks.locator('#term').inputValue(),'');assert.equal(await marks.locator('#term option:checked').textContent(),'Select Exam Type');
 await marks.locator('#schoolClass').selectOption('4');assert.equal(await marks.locator('#term').inputValue(),'','changing the class chooses no term');
 await marks.locator('#v46GridLoad:enabled').click();await marks.locator('#v46GridStatus').filter({hasText:'पहिले Exam Type छान्नुहोस्'}).waitFor();
 await p.screenshot({path:shots+'/marks-entry-computer.png'});
 for(const t of await marks.locator('#term option').allTextContents())assert.ok(!nepali.test(t),t);
 await marks.locator('#term').selectOption('1st');await marks.locator('#v46GridLoad:enabled').click();
 await marks.locator('#v46GridStatus').filter({hasNotText:'पहिले Exam Type'}).waitFor();
 assert.deepEqual(a.errors,[]);await a.context.close();
 const m=await login('dw-admin'),q=m.page;await open(q,'./exams.html');
 const small=q.locator('#nativeExams #examSubjects');await small.locator('.exam-picks button').first().click();await small.locator('#cls:enabled').waitFor();await small.locator('#cls').selectOption('4');await small.getByRole('cell',{name:'Mathematics',exact:true}).waitFor();await settle(small);
 await small.scrollIntoViewIfNeeded();assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'fits a phone');
 const table=await small.locator('#examTable .tw').evaluate(box=>{const rows=[...box.querySelectorAll('tbody tr')],at=()=>rows[0].querySelector('.name').getBoundingClientRect();box.scrollLeft=9999;const name=at(),b=box.getBoundingClientRect(),last=rows[0].querySelector('td:last-child').getBoundingClientRect();
  return {rows:rows.every(r=>getComputedStyle(r).display==="table-row"&&r.offsetHeight<=70)||rows.map(r=>r.offsetHeight+" "+r.innerText),heads:!!box.querySelector('thead').offsetHeight,moves:box.scrollLeft>0,name:name.left>=b.left-1&&name.right<b.right,buttons:last.right<=b.right+1}});
 assert.deepEqual(table,{rows:true,heads:true,moves:true,name:true,buttons:true},'a table on the phone: one low row for a subject, moved sideways, the name stays');
 await q.waitForTimeout(2500);await small.scrollIntoViewIfNeeded();await small.screenshot({path:shots+'/exam-subjects-phone.png'});assert.deepEqual(m.errors,[]);await m.context.close();
 console.log('PASS Marks Entry waits for a term; Examinations subjects fit a phone');
}
