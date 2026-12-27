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
 await panel.locator('#cls:enabled').waitFor();
 assert.deepEqual(await panel.locator('.exam-picks button').allTextContents(),['First Term'],'only the added examination');
 await panel.locator('#cls').selectOption('4');await panel.getByRole('cell',{name:'गणित',exact:true}).waitFor();
 const row=t=>panel.locator('table.v46 tbody tr').filter({hasText:t});
 assert.equal(await panel.locator('table.v46 tbody tr').count(),4);
 assert.match(await panel.locator('.card h2').textContent(),/^First Term/);
 assert.equal(await row('गणित').getByRole('button',{name:'सम्पादन'}).count(),0,'saved marks keep their full marks');
 assert.equal(await panel.getByRole('button',{name:'मेटाउनुहोस्'}).count(),0,'nothing is deleted from here');
 await row('गणित').getByRole('button',{name:'नाम'}).click();
 await panel.locator('#editor input').first().fill('Mathematics');await panel.locator('#editor').getByRole('button',{name:/सेभ/}).click();
 await row('Mathematics').waitFor();await settle(panel);assert.equal(await name('n4_mat'),'Mathematics');
 await row('English').getByRole('button',{name:/थप्नुहोस्/}).click();
 await panel.locator('#editor input').first().waitFor();await p.screenshot({path:shots+'/exam-subjects-computer.png'});
 await panel.locator('#editor input').first().fill('12');await panel.locator('#editor').getByRole('button',{name:/सेभ/}).click();
 await row('English').getByRole('button',{name:'सम्पादन'}).waitFor();await settle(panel);
 assert.ok((await db.doc(base+'/mark_settings/4_n4_eng_1st').get()).exists);
 await row('English').getByRole('button',{name:'सम्पादन'}).click();await panel.locator('#editor input').first().fill('14');await panel.locator('#editor').getByRole('button',{name:/सेभ/}).click();
 await row('English').filter({hasText:'१४'}).waitFor();await settle(panel);
 // A newly added examination appears at once.
 await exams.locator('#term').selectOption('final');await exams.locator('#create:enabled').click();
 await panel.locator('.exam-picks button',{hasText:'Final Term'}).click();await panel.locator('h2',{hasText:'Final Term'}).waitFor();await settle(panel);
 assert.equal(await panel.locator('#cls').inputValue(),'4','the class stays');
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

 // Marks Entry: nothing is chosen beforehand, and nothing opens until a term is chosen.
 await settle(manager);await open(p,'./marks-entry.html');
 const marks=p.locator('#nativeMarksEntry');await marks.locator('#work').waitFor();
 assert.equal(await marks.locator('#term').inputValue(),'');assert.equal(await marks.locator('#term option:checked').textContent(),'Select Term');
 await marks.locator('#schoolClass').selectOption('4');assert.equal(await marks.locator('#term').inputValue(),'','changing the class chooses no term');
 await marks.locator('#v46GridLoad:enabled').click();await marks.locator('#v46GridStatus').filter({hasText:'पहिले Term छान्नुहोस्'}).waitFor();
 await p.screenshot({path:shots+'/marks-entry-computer.png'});
 for(const t of await marks.locator('#term option').allTextContents())assert.ok(!nepali.test(t),t);
 await marks.locator('#term').selectOption('1st');await marks.locator('#v46GridLoad:enabled').click();
 await marks.locator('#v46GridStatus').filter({hasNotText:'पहिले Term'}).waitFor();
 assert.deepEqual(a.errors,[]);await a.context.close();
 const m=await login('dw-admin'),q=m.page;await open(q,'./exams.html');
 const small=q.locator('#nativeExams #examSubjects');await small.locator('#cls:enabled').waitFor();await small.locator('#cls').selectOption('4');await small.getByRole('cell',{name:'Mathematics',exact:true}).waitFor();await settle(small);
 await small.scrollIntoViewIfNeeded();assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'fits a phone');
 assert.ok(await small.getByRole('button',{name:'सम्पादन'}).first().evaluate(b=>b.getBoundingClientRect().right<=innerWidth),'the edit button shows without moving the table');
 await q.waitForTimeout(2500);await small.scrollIntoViewIfNeeded();await small.screenshot({path:shots+'/exam-subjects-phone.png'});assert.deepEqual(m.errors,[]);await m.context.close();
 console.log('PASS Marks Entry waits for a term; Examinations subjects fit a phone');
}
