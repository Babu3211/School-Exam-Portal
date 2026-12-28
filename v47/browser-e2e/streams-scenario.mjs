// Class 12 with General and Technical students together: subjects added by stream, the stream of each student chosen,
// and only their own subjects in Marks Entry and the ledger. Invented data only.
import assert from 'node:assert/strict';
import {buildDisplayRosterCandidate} from '../display-roster-candidate.mjs';
// The Grade Sheet of every student of the class: the own subjects only, each with its grade, and a GPA. Returns the texts.
async function gradeSheets({p,open,c,term,shot}){
 await open(p,'./grade-sheet.html');const g=p.locator('#nativeGradeReport[data-route="grade-sheet"]');await g.locator('#reportArea').waitFor();
 await g.locator('#schoolClass').selectOption(c);await g.locator('#term').selectOption(term);await g.locator('#load:enabled').click();await g.locator('#printClassSheets:enabled').waitFor();
 const [w]=await Promise.all([p.context().waitForEvent('page'),g.locator('#printClassSheets').click()]);await w.waitForLoadState();
 const texts=(await w.locator('.sheet').allInnerTexts()).map(t=>t.replace(/\s+/g,' '));await w.setViewportSize({width:900,height:1250});await w.locator('.sheet').last().screenshot({path:'v47-daily-work-artifacts/'+shot+'.png'});await w.close();return texts;
}
// Marks of a whole class and term in one Save, about four fifths of the full marks.
async function enterMarks({p,open,c,term,students}){
 await open(p,'./marks-entry.html');const marks=p.locator('#nativeMarksEntry');await marks.locator('#schoolClass').selectOption(c);await marks.locator('#term').selectOption(term);await marks.locator('#v46GridLoad:enabled').click();await marks.locator('#v46GridStatus').filter({hasText:students+' विद्यार्थी'}).waitFor();
 await marks.locator('[data-grid-all-subjects]').check();const cells=marks.locator('#v46GridBody input[data-grid-key]:enabled'),n=await cells.count();
 for(let i=0;i<n;i++){const cell=cells.nth(i);await cell.fill(String(Math.floor(Number(await cell.getAttribute('max'))*.8)))}
 await marks.locator('#v46GridSaveAll:enabled').click();await marks.locator('#v46GridStatus').filter({hasText:'सुरक्षित भयो'}).waitFor();
}
export async function runStreams({login,open,db,sid,base}){
 const c='12',shots='v47-daily-work-artifacts',list=['Gita Example','Hari Example','Ila Example','Jiban Example'].map((name,i)=>({id:'t'+(i+1),schoolId:sid,class:c,active:true,rollNo:String(i+1),name}));
 for(const {id,...rest} of list)await db.doc(base+'/students/'+id).set(rest);
 await db.doc(base+'/class_roster_manifests/12').set(buildDisplayRosterCandidate({schoolId:sid,classId:c,students:list}));
 const a=await login('dw-admin'),p=a.page,m=p.locator('#nativePage'),says=t=>m.locator('#status').filter({hasText:t}).waitFor();
 await open(p,'./subject-manager.html');await m.locator('#cls').selectOption(c);await m.locator('#addNebSubjects:enabled').click();
 const box=(stream,name)=>m.locator('[data-stream="'+stream+'"] .neb-pick').filter({has:p.getByText(name,{exact:true})}).locator('input');
 for(const n of ['Nepali','English','Physics'])await box('General',n).check();
 assert.equal(await box('Civil Engineering','RCC Structure').isVisible(),false);
 // Another stream brings its own subjects, all ticked; what is out of sight is never added.
 await m.locator('#subjectStream').selectOption('Civil Engineering');assert.equal(await box('General','Physics').isVisible(),false);assert.equal(await m.locator('[data-stream="Civil Engineering"] input:checked').count(),9);
 await m.locator('#subjectStream').selectOption('Computer Engineering');assert.equal(await m.locator('[data-stream="Civil Engineering"] input:checked').count(),5,'only the subjects both groups share');
 // Where official sources do not agree the school writes the marks; without them nothing is saved.
 await m.locator('#subjectStream').selectOption('General');assert.equal(await m.locator('[data-stream] input:checked').count(),0);for(const n of ['Nepali','English','Physics'])await box('General',n).check();await box('General','Horticulture').check();const ask=t=>m.getByLabel('Horticulture — '+t,{exact:true});await ask('Theory').waitFor();
 await m.locator('#saveNebSubjects').click();await says('Horticulture को Credit Hour र पूर्णाङ्क लेख्नुहोस्');assert.equal((await db.collection(base+'/subjects').where('class','==',c).get()).size,0);
 await ask('Theory').fill('50');await ask('Internal / Practical').fill('50');await box('General','Horticulture').uncheck();
 await m.locator('#saveNebSubjects').click();await says('३ विषय थपियो');await m.locator('#addNebSubjects:enabled').click();
 await m.locator('#subjectStream').selectOption('Traditional');await box('Traditional','Sanskrit Rachana').waitFor();await m.locator('#subjectStream').selectOption('Civil Engineering');
 const civil=m.locator('[data-stream="Civil Engineering"] fieldset').first();assert.equal(await civil.locator('input:checked').count(),8);
 await p.waitForTimeout(200);await civil.scrollIntoViewIfNeeded();await p.screenshot({path:shots+'/stream-subjects-phone.png'});
 await m.locator('#saveNebSubjects').click();await says('८ विषय थपियो'); // English is one subject for both streams
 const subjects=(await db.collection(base+'/subjects').where('class','==',c).get()).docs.map(d=>({id:d.id,...d.data()})),id=n=>subjects.find(s=>s.name===n).id;
 assert.deepEqual([subjects.find(s=>s.name==='Physics').creditHour,subjects.find(s=>s.name==='Physics (Technical)').creditHour],[5,3]);
 assert.deepEqual((await db.doc(base+'/mark_settings/12_'+id('RCC Structure')+'_1st').get()).data().components.map(x=>x.fullMarks),[50,50]);
 await m.locator('#chooseStudentSubjects:enabled').click();const stream=n=>m.getByLabel(n+' Example — Stream',{exact:true}),tick=(n,s)=>m.getByLabel(n+' Example — '+s,{exact:true});await stream('Gita').waitFor();
 // Everybody starts as General; only the Technical student is chosen.
 for(const n of ['Gita','Hari','Ila','Jiban'])assert.deepEqual([await stream(n).inputValue(),await tick(n,'RCC Structure').isChecked(),await tick(n,'Physics').isChecked()],['General',false,true],n);
 await says('Technical पढ्ने विद्यार्थीको मात्र');
 await m.locator('#streamForAll').selectOption('Civil Engineering');assert.deepEqual([await stream('Gita').inputValue(),await tick('Ila','RCC Structure').isChecked()],['Civil Engineering',true]);await m.locator('#streamForAll').selectOption('General');assert.deepEqual([await stream('Jiban').inputValue(),await tick('Jiban','RCC Structure').isChecked()],['General',false]);for(const n of ['Gita','Hari','Ila'])await tick(n,'Physics').check();await stream('Jiban').selectOption('Civil Engineering');
 assert.equal(await tick('Gita','RCC Structure').isChecked(),false);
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
 for(const term of ['1st','final']){
  if(term==='final')await enterMarks({p,open,c,term,students:4});
  const texts=await gradeSheets({p,open,c,term,shot:'grade-sheet-12-technical-'+term});assert.equal(texts.length,4);
  // Below 35% in Theory a Class 12 subject is NG and there is no GPA; the final marks give both students one.
  for(const t of texts)assert.match(t,term==='final'?/\(GPA\): 3\.60/:/\(GPA\): — \(NG\)/);
  assert.match(texts[3],/RCC Structure/i);assert.doesNotMatch(texts[0],/RCC Structure/i);
 }
 assert.deepEqual(a.errors,[]);await a.context.close();
 console.log('PASS Class 11/12 streams: subjects added by stream, each student follows General or a technical group, marks and ledger for both together');
}
// One Class 9 with General and Technical students: subjects chosen by stream, the stream of each student, Optional I
// only for the General ones, marks by the School Admin and by an assigned Teacher, one ledger. Invented data only.
export async function runStreams910({login,open,db,sid,base}){
 const c='9',shots='v47-daily-work-artifacts',list=['Kabir Example','Lila Example','Manoj Example','Nita Example'].map((name,i)=>({id:'n'+(i+1),schoolId:sid,class:c,active:true,rollNo:String(i+1),name}));
 // An empty Class 9: earlier scenarios may have left subjects or students there.
 for(const [part,key] of [['subjects','class'],['students','class'],['mark_settings','classId']])for(const d of (await db.collection(base+'/'+part).where(key,'==',c).get()).docs)await d.ref.delete();
 for(const {id,...rest} of list)await db.doc(base+'/students/'+id).set(rest);
 await db.doc(base+'/class_roster_manifests/9').set(buildDisplayRosterCandidate({schoolId:sid,classId:c,students:list}));
 await db.doc(base).update({rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true});
 const a=await login('dw-admin'),p=a.page,m=p.locator('#nativePage'),says=t=>m.locator('#status').filter({hasText:t}).waitFor();
 const page=async()=>{await open(p,'./subject-manager.html');await m.locator('#cls').selectOption(c)};
 // The way there from Subject Management.
 await open(p,'./subjects.html');{const w=p.locator('#catalogWork');await w.locator('#catalogClass').selectOption(c);await w.locator('#subjectStreamLink:not([hidden])').click();await m.locator('#addNebSubjects:enabled').waitFor();assert.equal(await m.locator('#cls').inputValue(),c);assert.equal(await m.locator('#chooseStudentStreams').count(),0)}
 await page();await m.locator('#addNebSubjects:enabled').filter({hasText:'Class 9/10'}).waitFor();assert.equal(await m.locator('#chooseStudentStreams').count(),0,'nothing to choose without another stream');await m.locator('#addNebSubjects').click();
 const box=(stream,name)=>m.locator('[data-stream="'+stream+'"] .neb-pick').filter({has:p.getByText(name,{exact:true})}).locator('input').first();
 await box('General','Nepali').check();await box('General','Social Studies').check();await box('General','Optional I: Economics').check();
 await m.locator('#saveNebSubjects').click();await says('Optional I: Economics को Credit Hour र पूर्णाङ्क लेख्नुहोस्');
 await m.getByLabel('Optional I: Economics — Full Marks',{exact:true}).selectOption('75');
 await m.locator('#saveNebSubjects').click();await says('३ विषय थपियो');await m.locator('#addNebSubjects:enabled').click();
 await m.locator('#subjectStream').selectOption('Civil Engineering');const civil=m.locator('[data-stream="Civil Engineering"] fieldset').first();assert.equal(await civil.locator('input:checked').count(),7);await civil.scrollIntoViewIfNeeded();await p.screenshot({path:shots+'/streams-9-subjects-phone.png'});
 await m.locator('#saveNebSubjects').click();await says('७ विषय थपियो'); // the five common subjects are one for both streams
 const subjects=(await db.collection(base+'/subjects').where('class','==',c).get()).docs.map(d=>({id:d.id,...d.data()})).filter(s=>s.active===true),id=n=>subjects.find(s=>s.name===n).id,parts=async(n,t)=>(await db.doc(base+'/mark_settings/9_'+id(n)+'_'+t).get()).data().components.map(x=>x.fullMarks);
 assert.deepEqual([await parts('Computer and Drawing','1st'),await parts('Computer and Drawing','final'),await parts('Optional I: Economics','1st')],[[4,36,10],[4,36,10,50],[3,16,6]]);
 await m.locator('#chooseStudentStreams:enabled').click();const stream=n=>m.getByLabel(n+' Example — Stream',{exact:true}),tick=(n,s)=>m.getByLabel(n+' Example — '+s,{exact:true});await stream('Kabir').waitFor();
 for(const n of ['Kabir','Lila','Manoj','Nita'])assert.deepEqual([await stream(n).inputValue(),await tick(n,'Computer and Drawing').isChecked(),await tick(n,'Nepali').isChecked()],['General',false,true],n+' starts as General');
 await stream('Nita').selectOption('Civil Engineering');
 assert.deepEqual([await tick('Nita','Nepali').isChecked(),await tick('Kabir','Computer and Drawing').isChecked(),await m.getByLabel('Kabir Example — Optional I: Economics',{exact:true}).count()],[true,false,0]);
 await p.screenshot({path:shots+'/streams-9-students-phone.png'});await m.locator('#saveStudentSubjects').click();await says('सेभ भयो');
 const takes=async n=>(await db.doc(base+'/elective_roster_manifests/9_'+id(n)).get()).data()?.ids;
 assert.deepEqual([await takes('Computer and Drawing'),await takes('Nepali'),(await db.doc(base+'/students/n4').get()).data().optionalSubject1],[['n4'],undefined,'Not Taken']);
 // Optional I: the Technical student is not waited for.
 await m.locator('#chooseStudentSubjects:enabled').click();const opt=n=>m.getByLabel(n+' Example — Optional I',{exact:true});await opt('Kabir').waitFor();assert.equal(await opt('Nita').inputValue(),'Not Taken');
 for(const n of ['Kabir','Lila','Manoj'])await opt(n).selectOption('Optional I: Economics');await m.locator('#saveStudentSubjects').click();await says('Optional Subject Save भयो');
 assert.deepEqual(await takes('Optional I: Economics'),['n1','n2','n3']);
 // Marks for everybody in one Save, then the ledger of the whole class.
 await open(p,'./marks-entry.html');const marks=p.locator('#nativeMarksEntry');await marks.locator('#schoolClass').selectOption(c);await marks.locator('#term').selectOption('1st');await marks.locator('#v46GridLoad:enabled').click();await marks.locator('#v46GridStatus').filter({hasText:'4 विद्यार्थी'}).waitFor();
 await marks.locator('[data-grid-all-subjects]').check();const cells=marks.locator('#v46GridBody input[data-grid-key]:enabled'),n=await cells.count();for(let i=0;i<n;i++)await cells.nth(i).fill(['3','14','5'][i%3]);
 assert.equal(n,(4*5+3+4)*3,'five common subjects for all, Optional I for the General students, four technical ones for the Technical student');
 await marks.locator('#v46GridSaveAll:enabled').click();await marks.locator('#v46GridStatus').filter({hasText:'10 विषय सुरक्षित भयो'}).waitFor();
 const saved=async n=>(await db.doc(base+'/spark_reviewed_class_saves/9_'+id(n)+'_1st').get()).data().draft.entries.map(r=>r.studentId);
 assert.deepEqual([await saved('Computer and Drawing'),(await saved('Nepali')).length,await saved('Optional I: Economics')],[['n4'],4,['n1','n2','n3']]);
 await open(p,'./grade-ledger.html');const r=p.locator('#nativeGradeReport');await r.locator('#schoolClass').selectOption(c);await r.locator('#term').selectOption('1st');await r.locator('#load:enabled').click();await r.locator('#gradeOutput tbody tr').nth(3).waitFor();
 assert.match(await r.locator('#gradeOutput').innerText(),/Computer and Drawing/i);const lines=await r.locator('#gradeOutput tbody tr').allInnerTexts();
 // Every student has a GPA of the own subjects only: the five common ones, then Optional I or the four technical ones.
 const table=lines.map(x=>x.replace(/\s+/g,' ').trim());assert.equal(table.length,4);
 for(const line of table){assert.match(line,/ \d\.\d\d$/,line);assert.doesNotMatch(line,/\bNG\b/,line)}
 assert.deepEqual(table.map(x=>x.split('N/A').length-1),[4,4,4,1],table.join(' | '));
 for(const term of ['1st','final']){
  if(term==='final')await enterMarks({p,open,c,term,students:4});
  const texts=await gradeSheets({p,open,c,term,shot:'grade-sheet-9-technical-'+term});assert.equal(texts.length,4);
  for(const t of texts)assert.match(t,/GPA: \d\.\d\d/);
  assert.match(texts[3],/Computer and Drawing/i);assert.doesNotMatch(texts[3],/Economics/i);assert.match(texts[0],/Economics/i);assert.doesNotMatch(texts[0],/Computer and Drawing/i);
 }
 // The assigned Teacher sees and saves only the student who takes the subject.
 await db.doc(base+'/teacher_assignments/'+[sid,'dw-teacher',c,id('Computer and Drawing')].join(':')).set({schoolId:sid,uid:'dw-teacher',classId:c,subjectId:id('Computer and Drawing'),active:true});
 {const t=await login('dw-teacher'),q=t.page;await open(q,'./teacher-assigned-class.html');const w=q.locator('#v46GridBody');await q.locator('#classId').selectOption(c);await q.locator('#draftTerm').selectOption('1st');await q.locator('#teacherAllSubjects').click();await q.locator('#v46GridLoad:enabled').click();const own=w.locator('input[data-grid-key]:enabled');await own.first().waitFor({timeout:12000}).catch(async()=>{throw Error('Teacher grid: '+await q.locator('#v46GridStatus').evaluate(el=>JSON.stringify([el.textContent,{...el.dataset}])))});assert.equal(await own.count(),3);
  await own.nth(1).fill('30');q.on('dialog',d=>d.accept().catch(()=>{}));await q.locator('#v46GridSave:enabled').click();const doc=db.doc(base+'/spark_reviewed_class_saves/9_'+id('Computer and Drawing')+'_1st');for(let i=0;i<60&&(await doc.get()).data().savedBy!=='dw-teacher';i++)await q.waitForTimeout(150);
  const d=(await doc.get()).data();assert.deepEqual([d.savedBy,Object.keys(d.draft.entries)],['dw-teacher',['n4']]);await t.context.close();}
 // Back to General: the technical subjects would have nobody left, and the portal says so instead of guessing.
 await page();await m.locator('#chooseStudentStreams:enabled').click();await stream('Nita').waitFor();assert.equal(await stream('Nita').inputValue(),'Civil Engineering');await stream('Nita').selectOption('General');await m.locator('#saveStudentSubjects').click();await says('मा कम्तीमा एक जना विद्यार्थी चाहिन्छ');
 assert.deepEqual([await takes('Computer and Drawing'),(await db.doc(base+'/students/n4').get()).data().optionalSubject1],[['n4'],'Not Taken']);
 assert.deepEqual(a.errors,[]);await a.context.close();
 console.log('PASS Class 9/10 streams: General and Technical students in one class, common subjects shared, Optional I only for General, marks and ledger for all');
}
// Class 11 with Science and Commerce students: a stream brings its usual subjects, the rest is chosen. Invented data only.
export async function runStreams11({login,open,db,sid,base}){
 const c='11',list=['Asha Example','Binod Example','Chand Example'].map((name,i)=>({id:'e'+(i+1),schoolId:sid,class:c,active:true,rollNo:String(i+1),name}));
 for(const [part,key] of [['subjects','class'],['students','class'],['mark_settings','classId']])for(const d of (await db.collection(base+'/'+part).where(key,'==',c).get()).docs)await d.ref.delete();
 for(const {id,...rest} of list)await db.doc(base+'/students/'+id).set(rest);
 await db.doc(base+'/class_roster_manifests/11').set(buildDisplayRosterCandidate({schoolId:sid,classId:c,students:list}));
 const a=await login('dw-admin'),p=a.page,m=p.locator('#nativePage'),says=t=>m.locator('#status').filter({hasText:t}).waitFor();
 const add=async(stream,options,n)=>{await m.locator('#addNebSubjects:enabled').click();await m.locator('#subjectStream').selectOption(stream);for(const o of options)await m.locator('[data-stream="'+stream+'"] .neb-pick').filter({has:p.getByText(o,{exact:true})}).locator('input').check();await m.locator('#saveNebSubjects').click();await says(n+' विषय थपियो')};
 await open(p,'./subject-manager.html');await m.locator('#cls').selectOption(c);
 await add('Science',['Biology','Computer Science'],'७');await add('Commerce (Management)',['Business Studies'],'४');
 const subjects=(await db.collection(base+'/subjects').where('class','==',c).get()).docs.map(d=>({id:d.id,...d.data()})),id=n=>subjects.find(s=>s.name===n).id;assert.equal(subjects.length,11);
 await m.locator('#chooseStudentSubjects:enabled').click();const stream=n=>m.getByLabel(n+' Example — Stream',{exact:true}),tick=(n,s)=>m.getByLabel(n+' Example — '+s,{exact:true});await stream('Asha').waitFor();
 assert.deepEqual(await stream('Asha').locator('option').allInnerTexts(),['General','Science','Commerce (Management)']);assert.equal(await stream('Asha').inputValue(),'General');
 await m.locator('#streamForAll').selectOption('Science');await says('Biology, Computer Science मध्ये १');assert.deepEqual([await tick('Asha','Physics').isChecked(),await tick('Asha','Mathematics').isChecked(),await tick('Asha','Biology').isChecked(),await tick('Asha','Accountancy').isChecked()],[true,true,false,false]);
 await stream('Chand').selectOption('Commerce (Management)');assert.deepEqual([await tick('Chand','Accountancy').isChecked(),await tick('Chand','Economics').isChecked(),await tick('Chand','Physics').isChecked()],[true,true,false]);
 await m.locator('#saveStudentSubjects').click();await says('Optional विषय छान्न बाँकी: Asha Example, Binod Example, Chand Example');
 await tick('Asha','Biology').check();await tick('Binod','Computer Science').check();await tick('Chand','Business Studies').check();await m.locator('#saveStudentSubjects').click();await says('सेभ भयो');
 const takes=async n=>(await db.doc(base+'/elective_roster_manifests/11_'+id(n)).get()).data()?.ids;
 assert.deepEqual([await takes('Physics'),await takes('Biology'),await takes('Computer Science'),await takes('Accountancy'),await takes('Social Studies and Life Skills Education'),await takes('Nepali')],[['e1','e2'],['e1'],['e2'],['e3'],['e3'],undefined]);
 await m.locator('#chooseStudentSubjects:enabled').click();await stream('Asha').waitFor();assert.deepEqual([await stream('Asha').inputValue(),await stream('Binod').inputValue(),await stream('Chand').inputValue()],['Science','Science','Commerce (Management)']);
 await p.screenshot({path:'v47-daily-work-artifacts/streams-11-students-phone.png'});
 assert.deepEqual(a.errors,[]);await a.context.close();
 console.log('PASS Class 11 Science and Commerce: a stream brings its subjects, open choices are asked for, saved streams come back');
}
