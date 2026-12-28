// Class 12 with General and Technical students together: subjects added by stream, the stream of each student chosen,
// and only their own subjects in Marks Entry and the ledger. Invented data only.
import assert from 'node:assert/strict';
import {buildDisplayRosterCandidate} from '../display-roster-candidate.mjs';
export async function runStreams({login,open,db,sid,base}){
 const c='12',shots='v47-daily-work-artifacts',list=['Gita Example','Hari Example','Ila Example','Jiban Example'].map((name,i)=>({id:'t'+(i+1),schoolId:sid,class:c,active:true,rollNo:String(i+1),name}));
 for(const {id,...rest} of list)await db.doc(base+'/students/'+id).set(rest);
 await db.doc(base+'/class_roster_manifests/12').set(buildDisplayRosterCandidate({schoolId:sid,classId:c,students:list}));
 const a=await login('dw-admin'),p=a.page,m=p.locator('#nativePage'),says=t=>m.locator('#status').filter({hasText:t}).waitFor();
 await open(p,'./subject-manager.html');await m.locator('#cls').selectOption(c);await m.locator('#addNebSubjects:enabled').click();
 const box=(stream,name)=>m.locator('[data-stream="'+stream+'"] .neb-pick').filter({has:p.getByText(name,{exact:true})}).locator('input');
 for(const n of ['Nepali','English','Physics'])await box('General',n).check();
 assert.equal(await box('Technical','RCC Structure').isVisible(),false);await m.locator('#subjectStream').selectOption('Technical');assert.equal(await box('General','Physics').isVisible(),false);
 // Where official sources do not agree the school writes the marks; without them nothing is saved.
 await m.locator('#subjectStream').selectOption('General');await box('General','Horticulture').check();const ask=t=>m.getByLabel('Horticulture — '+t,{exact:true});await ask('Theory').waitFor();
 await m.locator('#saveNebSubjects').click();await says('Horticulture को Credit Hour र पूर्णाङ्क लेख्नुहोस्');assert.equal((await db.collection(base+'/subjects').where('class','==',c).get()).size,0);
 await ask('Theory').fill('50');await ask('Internal / Practical').fill('50');await box('General','Horticulture').uncheck();
 await m.locator('#subjectStream').selectOption('Traditional');await box('Traditional','Sanskrit Rachana').waitFor();await m.locator('#subjectStream').selectOption('Technical');
 const civil=m.locator('[data-stream="Technical"] fieldset').filter({has:p.getByText('Civil Engineering',{exact:true})});
 await civil.getByRole('button',{name:'Select All'}).click();assert.equal(await civil.locator('input:checked').count(),9);
 await p.waitForTimeout(200);await civil.scrollIntoViewIfNeeded();await p.screenshot({path:shots+'/stream-subjects-phone.png'});
 await m.locator('#saveNebSubjects').click();await says('११ विषय थपियो'); // English is one subject for both streams
 const subjects=(await db.collection(base+'/subjects').where('class','==',c).get()).docs.map(d=>({id:d.id,...d.data()})),id=n=>subjects.find(s=>s.name===n).id;
 assert.deepEqual([subjects.find(s=>s.name==='Physics').creditHour,subjects.find(s=>s.name==='Physics (Technical)').creditHour],[5,3]);
 assert.deepEqual((await db.doc(base+'/mark_settings/12_'+id('RCC Structure')+'_1st').get()).data().components.map(x=>x.fullMarks),[50,50]);
 await m.locator('#chooseStudentSubjects:enabled').click();const stream=n=>m.getByLabel(n+' Example — Stream',{exact:true}),tick=(n,s)=>m.getByLabel(n+' Example — '+s,{exact:true});await stream('Gita').waitFor();
 for(const n of ['Gita','Hari','Ila'])await stream(n).selectOption('General');await stream('Jiban').selectOption('General');await stream('Jiban').selectOption('Civil Engineering');
 await tick('Gita','Physics').check();assert.equal(await tick('Gita','RCC Structure').isChecked(),false);
 assert.deepEqual([await tick('Jiban','Physics').isChecked(),await tick('Jiban','Physics (Technical)').isChecked(),await tick('Jiban','Nepali').isChecked(),await tick('Jiban','English').isChecked()],[false,true,false,true]);
 await p.screenshot({path:shots+'/stream-students-phone.png'});
 await m.locator('#saveStudentSubjects').click();await says('सेभ भयो');
 const takes=async n=>(await db.doc(base+'/elective_roster_manifests/12_'+id(n)).get()).data()?.ids;
 assert.deepEqual([await takes('RCC Structure'),await takes('Physics'),await takes('Nepali'),await takes('English')],[['t4'],['t1','t2','t3'],['t1','t2','t3'],undefined]);
 await m.locator('#chooseStudentSubjects:enabled').click();await stream('Jiban').waitFor();assert.deepEqual([await stream('Jiban').inputValue(),await stream('Gita').inputValue()],['Civil Engineering','General']);
 // Marks for everybody in one Save, then the ledger of the whole class.
 await open(p,'./marks-entry.html');const marks=p.locator('#nativeMarksEntry');await marks.locator('#schoolClass').selectOption(c);await marks.locator('#term').selectOption('1st');await marks.locator('#v46GridLoad:enabled').click();await marks.locator('#v46GridStatus').filter({hasText:'4 विद्यार्थी'}).waitFor();
 await marks.locator('[data-grid-all-subjects]').check();const cells=marks.locator('#v46GridBody input[data-grid-key]:enabled');const n=await cells.count();for(let i=0;i<n;i++)await cells.nth(i).fill('20');
 assert.equal(n,3*3*2+9*2,'only the subjects a student takes');
 await marks.locator('#v46GridSaveAll:enabled').click();await marks.locator('#v46GridStatus').filter({hasText:'11 विषय सुरक्षित भयो'}).waitFor();
 await open(p,'./grade-ledger.html');const r=p.locator('#nativeGradeReport');await r.locator('#schoolClass').selectOption(c);await r.locator('#term').selectOption('1st');await r.locator('#load:enabled').click();await r.locator('#gradeOutput tbody tr').nth(3).waitFor();
 assert.match(await r.locator('#gradeOutput').innerText(),/RCC Structure/i);
 assert.deepEqual(a.errors,[]);await a.context.close();
 console.log('PASS Class 11/12 streams: subjects added by stream, each student follows General or a technical group, marks and ledger for both together');
}
