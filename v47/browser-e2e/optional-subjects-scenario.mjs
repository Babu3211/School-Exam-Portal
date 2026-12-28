// Classes 9 and 10: the School Admin sets every student's optional subjects in one table, Marks Entry opens those
// subjects, and marks saved in an earlier choice are neither lost nor changed. Invented data only.
import assert from 'node:assert/strict';
import {buildDisplayRosterCandidate} from '../display-roster-candidate.mjs';
import {iemisEntrySchema} from '../iemis-entry.js';
export async function runOptionalSubjects({login,open,db,sid,base}){
 const shots='v47-daily-work-artifacts',c='10';
 const list=['Asha Example','Bina Example','Charu Example','Dipa Example','Esha Example','Firoj Example'].map((name,i)=>({id:'o'+(i+1),schoolId:sid,class:c,active:true,rollNo:String(i+1),name,phone:'000'+i,...(i===1?{optionalSubject1:'Optional I: Geography'}:{})}));
 const subjects={o_nep:'Compulsory Nepali',o_eco:'Optional I: Economics',o_mat:'Optional I: Additional Mathematics',o_com:'Optional II: Computer Science'},batch=db.batch();
 for(const {id,...rest} of list)batch.set(db.doc(base+'/students/'+id),rest);
 batch.set(db.doc(base+'/class_roster_manifests/10'),buildDisplayRosterCandidate({schoolId:sid,classId:c,students:list}));
 for(const [s,name] of Object.entries(subjects)){
  const id=[c,s,'1st'].join('_');batch.set(db.doc(base+'/subjects/'+s),{schoolId:sid,class:c,name,creditHour:4,active:true});
  batch.set(db.doc(base+'/mark_settings/'+id),{id,schoolId:sid,classId:c,subjectId:s,examId:'1st',active:true,components:iemisEntrySchema(c,'first',name).filter(x=>!x.readonly).map(x=>({key:x.key,name:x.name,fullMarks:x.max}))});
 }
 batch.update(db.doc(base),{rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true});await batch.commit();
 const student=async i=>(await db.doc(base+'/students/o'+i).get()).data(),takes=async s=>(await db.doc(base+'/elective_roster_manifests/10_'+s).get()).data()?.ids,ledger=async s=>(await db.doc(base+'/spark_reviewed_class_saves/10_'+s+'_1st').get()).data();
 const a=await login('dw-admin'),p=a.page;
 // Marks Entry says why the optional subjects are not there, and where to set them.
 await open(p,'./marks-entry.html');const marks=p.locator('#nativeMarksEntry');
 const show=async()=>{await marks.locator('#schoolClass').selectOption(c);await marks.locator('#term').selectOption('1st');await marks.locator('#v46GridLoad:enabled').click();await marks.locator('#v46GridStatus').filter({hasText:'6 विद्यार्थी'}).waitFor()};
 await show();assert.match(await marks.locator('#v46GridMissingSettings').textContent(),/Economics.*Students > Class 10 > Optional Subjects/);
 // From the Students page straight to the table.
 const table=p.locator('#nativePage #editor'),pick=(name,slot)=>table.getByLabel(name+' Example — '+slot,{exact:true});
 const openTable=async()=>{
  await open(p,'./students.html');const students=p.locator('#nativeStudents');await students.locator('#studentClassFilter:enabled').waitFor();
  assert.equal(await students.locator('#studentOptionalSubjects').isVisible(),false,'not offered for Class 1');
  await students.locator('#studentClassFilter').selectOption(c);await students.locator('#studentOptionalSubjects').click();await table.locator('#saveStudentSubjects').waitFor();
 };
 await openTable();
 assert.match(await table.locator('#optionalLeft').textContent(),/जनाको विषय छान्न बाँकी/);
 assert.match(await pick('Bina','Optional I').locator('option:checked').textContent(),/Geography \(not in the subject list\)/);
 await table.getByLabel('Optional I — Fill Empty',{exact:true}).selectOption('Optional I: Economics');await table.getByLabel('Optional II — Fill Empty',{exact:true}).selectOption('Optional II: Computer Science');
 await pick('Firoj','Optional I').selectOption('Optional I: Additional Mathematics');
 assert.match(await table.locator('#optionalLeft').textContent(),/सबै विद्यार्थीको विषय छानिएको छ/);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'fits a phone');await p.waitForTimeout(400);await p.screenshot({path:shots+'/optional-subjects-phone.png'});
 const says=text=>p.locator('#nativePage #status').filter({hasText:text}).waitFor({timeout:9000}).catch(async e=>{throw Error('status: '+await p.locator('#nativePage #status').textContent()+' | '+a.dialogs.slice(-2).join(' / '))});
 await table.locator('#saveStudentSubjects').click();await says('६ विद्यार्थीको Optional Subject Save भयो। अब Marks Entry');
 for(const [i,st] of list.entries()){const {id,...rest}=st;assert.deepEqual(await student(i+1),{...rest,optionalSubject1:i===5?subjects.o_mat:subjects.o_eco,optionalSubject2:subjects.o_com},'only the two choices change')}
 assert.deepEqual([await takes('o_eco'),await takes('o_mat'),(await takes('o_com')).length],[['o1','o2','o3','o4','o5'],['o6'],6]);
 // Marks for all four subjects in one Save.
 await open(p,'./marks-entry.html');await show();assert.equal(await marks.locator('#v46GridMissingSettings').isVisible(),false);
 await marks.locator('[data-grid-all-subjects]').check();
 const cells=marks.locator('#v46GridBody input[data-grid-key]:enabled');for(let i=0,n=await cells.count();i<n;i++)await cells.nth(i).fill('3');
 await marks.locator('#v46GridSaveAll:enabled').filter({hasText:'4 विषय'}).click();await marks.locator('#v46GridStatus').filter({hasText:'4 विषय सुरक्षित भयो'}).waitFor();
 const before={mat:JSON.stringify(await ledger('o_mat')),eco:JSON.stringify(await ledger('o_eco'))};assert.ok(before.mat&&before.eco);
 // The only student of a subject moves: asked first, marks stay stored, and the class ledger still opens.
 const report=async()=>{await open(p,'./mark-ledger.html');const r=p.locator('#nativeGradeReport');await r.locator('#schoolClass').selectOption(c);await r.locator('#term').selectOption('1st');await r.locator('#load:enabled').click();await r.locator('#gradeOutput table tbody tr').first().waitFor();return (await r.locator('#gradeOutput tbody tr').filter({hasText:'Firoj'}).innerText()).replace(/\s+/g,' ')};
 const own=await report();
 await openTable();await pick('Firoj','Optional I').selectOption('Optional I: Economics');const asked=a.dialogs.length;
 await table.locator('#saveStudentSubjects').click();await says('१ विद्यार्थीको Optional Subject Save भयो');
 assert.match(a.dialogs.slice(asked).join(),/Firoj Example — Optional I: Additional Mathematics \(First Term\)/);
 assert.equal((await student(6)).optionalSubject1,subjects.o_eco);assert.equal((await takes('o_eco')).length,6);
 assert.deepEqual({mat:JSON.stringify(await ledger('o_mat')),eco:JSON.stringify(await ledger('o_eco'))},before,'no saved mark is touched');
 assert.notEqual(await report(),own,'the earlier subject no longer counts');
 // Back to the earlier choice: the same marks are there again.
 await openTable();await pick('Firoj','Optional I').selectOption('Optional I: Additional Mathematics');await table.locator('#saveStudentSubjects').click();await says('१ विद्यार्थीको Optional Subject Save भयो');
 assert.equal(await report(),own);assert.deepEqual({mat:JSON.stringify(await ledger('o_mat')),eco:JSON.stringify(await ledger('o_eco'))},before);
 // First Term of the earlier portal: empty choices are filled from it, another choice changes only by the button.
 const marksBefore=[];for(const [i,s] of [[1,'o_mat'],[2,'o_eco'],[6,'o_mat']]){const mark={schoolId:sid,class:c,term:'1st',studentId:'o'+i,subject:subjects[s],...(i===2?{}:{subjectId:s})};marksBefore.push(mark);await db.doc(base+'/marks/oldopt_'+i).set(mark)}
 await db.doc(base+'/students/o1').update({optionalSubject1:''});await db.doc(base+'/students/o2').update({optionalSubject1:'Optional I: Geography'});await db.doc(base+'/students/o6').update({optionalSubject1:subjects.o_eco});
 await openTable();const chosen=async(name,slot)=>pick(name,slot).inputValue();
 assert.deepEqual([await chosen('Asha','Optional I'),await chosen('Bina','Optional I'),await chosen('Charu','Optional I'),await chosen('Firoj','Optional I')],[subjects.o_mat,subjects.o_eco,subjects.o_eco,subjects.o_eco]);
 assert.match(await table.locator('#optionalFilled').textContent(),/^२ जनाको/);assert.equal((await student(1)).optionalSubject1,'','nothing is written before Save');
 await p.waitForTimeout(300);await p.screenshot({path:shots+'/optional-first-term-phone.png'});
 await table.getByRole('button',{name:'Same as First Term (1)'}).click();assert.equal(await chosen('Firoj','Optional I'),subjects.o_mat);assert.equal(await table.locator('#sameAsFirstTerm').isVisible(),false);
 await table.locator('#saveStudentSubjects').click();await says('३ विद्यार्थीको Optional Subject Save भयो। अब Marks Entry');
 assert.deepEqual([await takes('o_eco'),await takes('o_mat')],[['o2','o3','o4','o5'],['o1','o6']]);
 for(const [n,i] of [1,2,6].entries())assert.deepEqual((await db.doc(base+'/marks/oldopt_'+i).get()).data(),marksBefore[n]);
 assert.deepEqual({mat:JSON.stringify(await ledger('o_mat')),eco:JSON.stringify(await ledger('o_eco'))},before);
 assert.deepEqual(a.errors,[]);await a.context.close();
 console.log('PASS Class 9/10 optional subjects: whole class in one table, Marks Entry opens them, saved marks kept through a change and back');
}
