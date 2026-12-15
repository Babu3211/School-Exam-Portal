import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const workflow=readFileSync(new URL('./school-exam-workflows.mjs',import.meta.url),'utf8');
const rules=readFileSync(new URL('./firestore.rules',import.meta.url),'utf8');
const terms=['weekly','monthly','1st','2nd','3rd','final'];
for(const term of terms){assert.ok(workflow.includes("'"+term+"'"),'Missing workflow term '+term);assert.ok(rules.includes("'"+term+"'"),'Missing rules term '+term)}
assert.match(workflow,/assignment\.data\(\)\.schoolId!==schoolId/);
assert.match(workflow,/assignment\.data\(\)\.studentId!==studentId/);
assert.match(workflow,/assignment\.data\(\)\.subjectId!==subjectId/);
assert.match(workflow,/Check configured marks \(no save\)/);
assert.match(workflow,/validateMarkEntry\(/);
assert.match(workflow,/validateSubjectMarkLimits\(settings,entry\)/);
assert.match(workflow,/Configured subject uses component marks/);
assert.match(workflow,/api\.where\('class','==',klass\),api\.where\('term','==',term\),api\.orderBy\('__name__'\)/);
assert.match(workflow,/api\.startAfter\(cursor\)/);
assert.match(workflow,/refusing to display an incomplete ledger/);
assert.match(workflow,/start\+=40/);
assert.match(workflow,/x\.data\(\)\.schoolId===schoolId/);
assert.match(workflow,/\[Student record unavailable\]/);
assert.match(workflow,/member\.data\(\)\.schoolId!==schoolId/);
assert.match(workflow,/subject\.data\(\)\.schoolId!==schoolId/);
assert.match(workflow,/current\.data\(\)\.schoolId!==ctx\(\)\.schoolId/);
assert.match(workflow,/subject\.data\(\)\.active!==true/);
assert.match(workflow,/d\.data\(\)\.schoolId===schoolId/);
assert.match(workflow,/\[A-Za-z0-9_-\]/);
assert.match(workflow,/theory:theoryText,practical:practicalText/,'Validate raw inputs with school subject settings');
assert.match(workflow,/import \{previewGrade\} from '\.\/iemis-grade-preview\.mjs'/);
assert.match(workflow,/\$\('showGradePreview'\)\.onclick/);
assert.match(workflow,/Not a saved result or GPA/);
assert.match(workflow,/\$\('gradePreviewResult'\)\.textContent=''/);
assert.match(workflow,/student\.data\(\)\.active===false/);
assert.match(workflow,/cachedSubjects=subjects\.filter\(x=>x\.active===true/);
assert.match(workflow,/d\.data\(\)\.schoolId===schoolId/);
assert.match(workflow,/Ledger contains invalid student or subject references/);
assert.match(workflow,/Ledger references missing or unauthorized student\/subject records/);
assert.match(workflow,/Assignment changed or no longer belongs to this school/);
const marksCheck=workflow.slice(workflow.indexOf("$('saveMarks').onclick="),workflow.indexOf(' const ledger=async()=>'));
assert.doesNotMatch(marksCheck,/api\.(setDoc|updateDoc|addDoc|writeBatch|deleteDoc)\(/,'Raw marks review must perform no Firestore writes');
assert.doesNotMatch(marksCheck,/theory\s*>\s*100|practical\s*>\s*100/,'Never hardcode examination maximums');
assert.match(marksCheck,/Examination Settings/);
assert.match(workflow,/School session changed before marks review/);
assert.match(workflow,/School session changed before teacher assignment write/);
assert.match(workflow,/School session changed before assignment update/);
assert.match(workflow,/School changed during paginated load/);
assert.match(workflow,/componentChecks=rows\.map\(x=>inspectV46IemisRecord/);
assert.match(workflow,/compatibleCount=componentChecks\.filter\(x=>x\.compatible\)\.length/);
assert.match(workflow,/V46 component-compatible records \(structure only\)/);
assert.match(workflow,/CDC\/IEMIS Grade\/GPA not enabled/);
const loginPage=readFileSync(new URL('./school-login.html',import.meta.url),'utf8');
for(const id of ['marksTheory','marksPractical']){
 assert.match(loginPage,new RegExp('id="'+id+'"[^>]*min="0"'));
 assert.doesNotMatch(loginPage,new RegExp('id="'+id+'"[^>]*max="100"'),'Marks input must not impose a fixed 100-point maximum');
}
assert.match(loginPage,/Check configured marks \(no save\)/);
assert.match(loginPage,/Theory marks \(Examination Settings\)/);
assert.match(loginPage,/Practical marks \(Examination Settings\)/);
console.log('V47 exam workflow static safety checks passed');

import {planStudentCascadeReview,planAssessmentSettingsRevision} from './academic-dependency-review.mjs';
import {prepareNewSubjectExamSettings} from './create-subject-exam-settings.mjs';
import {selectConfiguredSubjects} from './configured-subject-scope.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
const schoolId='300160001',studentId='s1',classId='6',subjectId='math',examId='1st',root='schools/'+schoolId+'/';
const record=(path,data)=>({path:root+path,data:{schoolId,...data}});
const student=record('students/s1',{class:'6',name:'Synthetic student'});
const other=record('students/s2',{class:'6',name:'Other synthetic student'});
const mark=record('marks/s1_math',{studentId,subjectId,class:'6',term:'1st'});
const unrelated=record('marks/s2_math',{studentId:'s2',subjectId,class:'6',term:'1st'});
const draft=record('class_mark_drafts/6_math_1st',{classId,subjectId,examId,settingsId:'6_math',entries:[{studentId},{studentId:'s2'}]});
const immutable=record('class_mark_draft_reviews/6_math_1st/revisions/r1',{draft:draft.data});
const roster=record('class_roster_manifests/6',{classId,ids:['s1','s2'],names:{s1:'Student',s2:'Other'}});
const attendance=record('attendance/batch',{students:[{studentId},{studentId:'s2'}]});
const individual=record('subject_attendance/6/subjects/math/days/2026-12-10/students/s1',{classId,subjectId,studentId,date:'2026-12-10'});
const unknown=record('marks/legacy',{studentName:'Synthetic student'});
const records=[student,other,mark,unrelated,draft,immutable,roster,attendance,individual,unknown];
const plan=planStudentCascadeReview({schoolId,studentId,classId,records});
assert.deepEqual(plan.counts,{student_record:1,individual_record_review:2,shared_record_rebuild:3,immutable_history_review:1,unclassified_schema_review:1});
assert.equal(plan.writeAuthorized,false);assert.equal(plan.inventoryComplete,false);
assert.ok(!plan.rows.some(r=>r.path===other.path||r.path===unrelated.path));
assert.equal(draft.data.entries.length,2);assert.equal(attendance.data.students.length,2);
assert.throws(()=>planStudentCascadeReview({schoolId,studentId,classId,records:[...records,student]}),/duplicate/);
assert.throws(()=>planStudentCascadeReview({schoolId,studentId,classId,records:[...records,{...mark,path:'schools/300160002/marks/s1_math'}]}),/Foreign/);
assert.throws(()=>planStudentCascadeReview({schoolId,studentId,classId:'7',records}),/Verified student/);
const config=prepareNewSubjectExamSettings({schoolId,classId,subjectId,examId,components:[{key:'theory',name:'Theory',fullMarks:50}]});
const settingsRecord=record('mark_settings/'+config.id,config);
const correction=planAssessmentSettingsRevision({schoolId,classId,subjectId,examId,expected:config,components:[{key:'theory',name:'Theory',fullMarks:60}],records:[settingsRecord,...records]});
assert.equal(correction.changed,true);assert.equal(correction.next.components[0].fullMarks,60);
assert.equal(config.components[0].fullMarks,50);assert.equal(correction.writeAuthorized,false);
assert.ok(correction.rows.some(r=>r.path===draft.path&&r.action==='dependent_record_review'));
assert.ok(correction.rows.some(r=>r.path===immutable.path&&r.action==='immutable_history_review'));
assert.throws(()=>planAssessmentSettingsRevision({schoolId,classId,subjectId,examId,expected:{...config,active:false},components:config.components,records:[settingsRecord]}),/Settings changed/);
assert.throws(()=>planAssessmentSettingsRevision({schoolId,classId,subjectId,examId,expected:config,components:[{key:'theory',name:'Theory',fullMarks:-1}],records:[settingsRecord]}));
const common=prepareNewSubjectExamSettings({schoolId,classId,subjectId,components:[{key:'theory',name:'Theory',fullMarks:50}]});
assert.equal(common.id,'6_math');assert.equal(Object.hasOwn(common,'examId'),false);
const registered=[{id:'math',schoolId,class:classId,name:'Mathematics',active:true}];
for(const selectedTerm of ['1st','2nd','3rd','final']){
 const scope=selectConfiguredSubjects({schoolId,classId,examId:selectedTerm,subjects:registered,settings:[common]});
 assert.deepEqual(scope.subjects.map(s=>s.id),['math']);
 assert.equal(scope.settings[0].id,'6_math');
 assert.equal(scope.settings[0].components[0].fullMarks,50);
}
assert.notEqual(completeClassDraftId({classId,subjectId,examId:'1st'}),completeClassDraftId({classId,subjectId,examId:'2nd'}));
assert.notEqual(completeClassDraftId({classId,subjectId,examId:'3rd'}),completeClassDraftId({classId,subjectId,examId:'final'}));
console.log('PASS read-only academic dependency planning: shared rows preserved, foreign and stale scope rejected, no write authorization');

import {planSubjectCascadeReview,planMemberCascadeReview} from './academic-dependency-review.mjs';
const subjectRecord=record('subjects/math',{class:'6',name:'Math'});
const foreignSubject=record('subjects/science',{class:'6',name:'Science'});
const scienceMark=record('marks/s1_science',{studentId,subjectId:'science',class:'6',term:'1st'});
const subjectPlan=planSubjectCascadeReview({schoolId,subjectId,classId,records:[subjectRecord,foreignSubject,settingsRecord,mark,unrelated,scienceMark,draft,immutable,individual]});
assert.equal(subjectPlan.permanentDeletion,true);assert.equal(subjectPlan.writeAuthorized,false);
assert.ok(subjectPlan.rows.some(r=>r.path===unrelated.path&&r.action==='subject_owned_record_review'));
assert.ok(!subjectPlan.rows.some(r=>r.path===scienceMark.path||r.path===foreignSubject.path));
assert.ok(subjectPlan.rows.some(r=>r.path===immutable.path&&r.action==='immutable_history_review'));
const member=record('members/teacher1',{uid:'teacher1',role:'teacher',active:true});
const otherMember=record('members/viewer1',{uid:'viewer1',role:'viewer',active:true});
const assignment=record('teacher_assignments/teacher1_math',{uid:'teacher1',classId,subjectId});
const teacherDraft=record('teacher_mark_drafts/teacher1/class_drafts/6_math_1st',{classId,subjectId,examId,updatedBy:'teacher1',entries:[{studentId}]});
const staff=record('staff/staff1',{authUid:'teacher1'});
const authored=record('class_mark_drafts/6_math_2nd',{updatedBy:'teacher1',entries:[{studentId}]});
const memberPlan=planMemberCascadeReview({schoolId,uid:'teacher1',actorUid:'admin1',records:[member,otherMember,assignment,teacherDraft,staff,authored,mark]});
assert.equal(memberPlan.permanentDeletion,true);assert.equal(memberPlan.globalAuthDeletionAuthorized,false);
assert.ok(memberPlan.rows.some(r=>r.path===teacherDraft.path&&r.action==='preserve_student_work'));
assert.ok(!memberPlan.rows.some(r=>r.path===teacherDraft.path&&r.action==='member_owned_record_review'));
assert.ok(memberPlan.rows.some(r=>r.path===authored.path&&r.action==='shared_authorship_review'));
assert.ok(!memberPlan.rows.some(r=>r.path===otherMember.path||r.path===mark.path));
assert.throws(()=>planMemberCascadeReview({schoolId,uid:'teacher1',actorUid:'teacher1',records:[member]}),/own membership/);
console.log('PASS permanent subject and member deletion planning; unrelated student results and cross-school identity remain protected');

import {readDeleteInventory} from '../src/v47/delete-inventory-reader.mjs';
const invRoot='schools/300160001',invUid='admin1',invDocs=new Map([
 [invRoot,{id:'300160001',active:true}],
 [invRoot+'/members/'+invUid,{schoolId,uid:invUid,role:'school_admin',active:true}],
 [invRoot+'/students/s1',{schoolId,class:'6',name:'Synthetic student'}],
 [invRoot+'/subject_attendance/6/subjects/math/days/2026-12-10/students/s1',{schoolId,studentId:'s1'}],
 [invRoot+'/teacher_assessment_drafts/teacher1/classes/5/subjects/oldmath/students/s1/themes/'+'a'.repeat(64),{schoolId,studentId:'s1'}],
 [invRoot+'/accounting_members/'+invUid,{schoolId,uid:invUid}],
 ['schools/300160002/students/s1',{schoolId:'300160002',name:'Other school'}]
]);
const reads=[],invVersions=new Map();
const segments=path=>path.split('/');
const descendants=path=>[...invDocs.keys()].filter(k=>k.startsWith(path+'/'));
const children=path=>[...new Set(descendants(path).map(k=>segments(k)[segments(path).length]))];
const document=path=>({path,id:segments(path).at(-1),get:async()=>{reads.push(path);return {ref:{path},exists:invDocs.has(path),data:()=>invDocs.get(path),updateTime:{seconds:invVersions.get(path)??1,nanoseconds:0}}},listCollections:async()=>children(path).map(name=>collection(path+'/'+name))});
const collection=path=>({path,id:segments(path).at(-1),listDocuments:async()=>children(path).map(name=>document(path+'/'+name))});
const invAuth={verifyIdToken:async(token,revocation)=>{assert.equal(token,'synthetic-token');assert.equal(revocation,true);return {uid:invUid}}};
const invArgs={schoolId,idToken:'synthetic-token',auth:invAuth,firestore:{doc:document}};
const firstInventory=await readDeleteInventory(invArgs);
assert.ok(firstInventory.records.some(r=>r.path.includes('/subject_attendance/')));
assert.ok(firstInventory.records.some(r=>r.path.includes('/teacher_assessment_drafts/')));
assert.ok(reads.includes(invRoot+'/subject_attendance/6'),'Missing ancestor must be traversed');
assert.ok(!reads.some(p=>p.includes('/accounting_')||p.startsWith('schools/300160002/')));
assert.deepEqual(firstInventory.blockers,[{type:'finance_scope_excluded',collection:'accounting_members'}]);
assert.equal(firstInventory.writeAuthorized,false);assert.equal(firstInventory.inventoryComplete,false);
assert.equal(firstInventory.inventoryFingerprint,(await readDeleteInventory(invArgs)).inventoryFingerprint);
invVersions.set(invRoot+'/students/s1',2);
assert.notEqual(firstInventory.inventoryFingerprint,(await readDeleteInventory(invArgs)).inventoryFingerprint);
await assert.rejects(readDeleteInventory({...invArgs,maxDocuments:1}),/read budget/);
let cancelChecks=0;await assert.rejects(readDeleteInventory({...invArgs,assertCurrent:()=>{if(++cancelChecks>8)throw Error('Review cancelled')}}),/Review cancelled/);
const adminPath=invRoot+'/members/'+invUid;
invDocs.set(adminPath,{...invDocs.get(adminPath),role:'viewer'});
await assert.rejects(readDeleteInventory(invArgs),/Active School Admin/);
invDocs.set(adminPath,{schoolId,uid:invUid,role:'school_admin',active:true});
invDocs.set(invRoot+'/mystery_records/unknown',{schoolId});
const withUnknown=await readDeleteInventory(invArgs);
assert.ok(withUnknown.blockers.some(b=>b.type==='unreviewed_collection'));
assert.ok(!reads.includes(invRoot+'/mystery_records/unknown'));
console.log('PASS nested Admin-only deletion inventory: missing ancestors, version fingerprints, unknown collections, finance exclusion, quotas and foreign tenant guard');

import {previewPermanentDelete} from '../src/v47/delete-review-service.mjs';
invDocs.delete(invRoot+'/mystery_records/unknown');
invDocs.delete(invRoot+'/accounting_members/'+invUid);
const previewArgs={...invArgs,kind:'student',targetId:'s1'};
const preview=await previewPermanentDelete(previewArgs);
assert.equal(preview.targetLabel,'Synthetic student');
assert.equal(preview.permanentDeletion,true);assert.equal(preview.writeAuthorized,false);
assert.ok(preview.blockers.some(b=>b.type==='production_delete_not_enabled'));
assert.ok(!Object.hasOwn(preview,'records')&&!Object.hasOwn(preview,'mutations'));
assert.ok(!JSON.stringify(preview).includes('teacher1/classes'));
assert.equal(preview.reviewFingerprint,(await previewPermanentDelete(previewArgs)).reviewFingerprint);
invVersions.set(invRoot+'/students/s1',3);
assert.notEqual(preview.reviewFingerprint,(await previewPermanentDelete(previewArgs)).reviewFingerprint);
await assert.rejects(previewPermanentDelete({...previewArgs,targetId:'missing'}),/target not found/);
await assert.rejects(previewPermanentDelete({...previewArgs,kind:'role',targetId:invUid}),/own membership/);
await assert.rejects(previewPermanentDelete({...previewArgs,kind:'invalid'}),/Invalid deletion target/);
console.log('PASS Admin-only permanent-delete preview: impact counts, no raw records or write payload, target-bound freshness, production gate');

import {createV47NodeDeleteReviewHandler} from '../src/v47/node-delete-review-handler.mjs';
import {Readable} from 'node:stream';
const requestReview=async({enabled=true,method='POST',token='synthetic-token',body={schoolId,kind:'student',targetId:'s1'},type='application/json',url='/api/v47/delete/review',handler=null}={})=>{
 const req=Readable.from([Buffer.from(JSON.stringify(body))]);Object.assign(req,{method,url,headers:{authorization:token?'Bearer '+token:'','content-type':type}});
 const headers={};let payload;
 const res={statusCode:0,setHeader:(k,v)=>headers[k]=v,end:body=>{payload=JSON.parse(body)}};
 await (handler??createV47NodeDeleteReviewHandler({auth:invAuth,firestore:invArgs.firestore,deleteReviewEnabled:enabled}))(req,res);
 return {status:res.statusCode,headers,payload};
};
const beforeReviewReads=reads.length;
assert.equal((await requestReview({enabled:false})).status,503);
assert.equal((await requestReview({method:'GET'})).status,405);
assert.equal((await requestReview({token:''})).status,401);
assert.equal((await requestReview({type:'text/plain'})).status,415);
assert.equal((await requestReview({body:{schoolId,kind:'student',targetId:'s1',confirmation:true}})).status,400);
assert.equal((await requestReview({body:{schoolId,kind:'student',targetId:'x'.repeat(5000)}})).status,413);
assert.equal(reads.length,beforeReviewReads);
const responseReview=await requestReview();
assert.equal(responseReview.status,200);assert.equal(responseReview.headers['Cache-Control'],'no-store');
assert.equal(responseReview.payload.result.writeAuthorized,false);
assert.equal(responseReview.payload.result.targetLabel,'Synthetic student');
assert.ok(!Object.hasOwn(responseReview.payload.result,'records'));
assert.equal((await requestReview({url:'/api/v47/delete/execute'})).status,404);
const limitedHandler=createV47NodeDeleteReviewHandler({auth:invAuth,firestore:invArgs.firestore,deleteReviewEnabled:true});
for(let i=0;i<3;i++)assert.equal((await requestReview({handler:limitedHandler})).status,200);
const beforeLimited=reads.length;const limited=await requestReview({handler:limitedHandler});assert.equal(limited.status,429);assert.equal(limited.headers['Retry-After'],'60');assert.equal(reads.length,beforeLimited);
console.log('PASS isolated read-only Delete review HTTP adapter: default disabled, bounded request, auth, no-store, rate limit, no destructive route');

import {planUnpublishedStagingStudentRedaction} from '../src/v47/unpublished-staging-redaction.mjs';
const stagingId='pub_synthetic_redaction',stagingScope={schoolId,publicationId:stagingId,classId,subjectId,examId,digest:'a'.repeat(64)};
const stagedRows=[{studentId:'s1',isAbsent:false,values:{theory:12},totalObtained:12},{studentId:'s2',isAbsent:false,values:{theory:20},totalObtained:20}];
const stagedManifest=record('marks_staging/'+stagingId,{...stagingScope,format:'smss-v47-verified-staging-manifest-v1',state:'staged_verified_not_published',rosterCount:2,batchCount:1,writeAuthorized:false,publicationAllowed:false});
const stagedPage=record('marks_staging/'+stagingId+'/batches/b0000',{...stagingScope,format:'smss-v47-staged-page-v1',index:0,count:2,firstStudentId:'s1',lastStudentId:'s2',entries:stagedRows});
const stagedArgs={schoolId,studentId:'s1',records:[stagedManifest,stagedPage]};
const stagedRedaction=planUnpublishedStagingStudentRedaction(stagedArgs);
assert.equal(stagedRedaction.mutations.length,2);
assert.equal(stagedRedaction.mutations[0].operation,'delete');
assert.equal(stagedRedaction.mutations[1].data.format,'smss-v47-redacted-staged-page-v1');
assert.deepEqual(stagedRedaction.mutations[1].data.entries,[stagedRows[1]]);
assert.equal(stagedRedaction.mutations[1].data.firstStudentId,'s2');
assert.equal(stagedRedaction.writeAuthorized,false);
assert.equal(stagedPage.data.entries.length,2);
assert.throws(()=>planUnpublishedStagingStudentRedaction({...stagedArgs,records:[stagedManifest]}),/Unreviewed staging/);
assert.throws(()=>planUnpublishedStagingStudentRedaction({...stagedArgs,records:[...stagedArgs.records,record('official_marks_publications/'+stagingId,{...stagingScope,state:'committed'})]}),/committed publication/);
assert.throws(()=>planUnpublishedStagingStudentRedaction({...stagedArgs,records:[...stagedArgs.records,record('official_marks_audit/other_pub',{publicationId:'other_pub',previousPublicationId:stagingId})]}),/committed publication/);
assert.deepEqual(planUnpublishedStagingStudentRedaction({...stagedArgs,studentId:'missing'}).mutations,[]);
assert.equal(planUnpublishedStagingStudentRedaction({...stagedArgs,records:[stagedPage]}).mutations.length,1);
console.log('PASS unpublished staging redaction: selected pupil removed, other marks preserved, old manifest invalidated, committed and incomplete history rejected');

invDocs.set(invRoot+'/staff/staff1',{schoolId,nameEnglish:'Synthetic staff'});
invDocs.set(invRoot+'/exams/1st',{schoolId,term:'1st'});
invDocs.set(invRoot+'/exams/2nd',{schoolId,term:'2nd'});
invDocs.set(invRoot+'/mark_settings/6_math',{schoolId,id:'6_math',classId:'6',subjectId:'math',active:true,components:[{key:'theory',name:'Theory',fullMarks:50}]});
const staffPreview=await previewPermanentDelete({...invArgs,kind:'staff',targetId:'staff1'});
assert.equal(staffPreview.targetLabel,'Synthetic staff');assert.deepEqual(staffPreview.candidateCounts,{delete:1,replace:0});
assert.ok(staffPreview.blockers.some(b=>b.type==='staff_finance_identity_review_required'));
const examPreview=await previewPermanentDelete({...invArgs,kind:'exam',targetId:'1st'});
assert.deepEqual(examPreview.candidateCounts,{delete:1,replace:0});
assert.equal(examPreview.counts.dependent_record_review,0);
assert.equal(examPreview.writeAuthorized,false);
invDocs.set(invRoot+'/staff/staff1',{schoolId,nameEnglish:'Synthetic staff',authUid:'teacher1'});
const blockedStaff=await previewPermanentDelete({...invArgs,kind:'staff',targetId:'staff1'});
assert.equal(blockedStaff.candidateCounts,null);
assert.ok(blockedStaff.blockers.some(b=>b.type==='unreviewed_mutation_dependencies'));
console.log('PASS staff and exam impact preview: counts, linked identity blocking, no execution permission');

import {requiresElectiveNameMigration} from './subject-elective-dependency.mjs';
import {buildElectiveNameRevision} from '../src/v47/elective-name-revision-mutations.mjs';
assert.equal(requiresElectiveNameMigration('9','Optional I Math','Optional I Mathematics'),true);
assert.equal(requiresElectiveNameMigration('9','Optional I Math','OPTIONAL I  MATH'),false);
assert.equal(requiresElectiveNameMigration('6','Math','Mathematics'),false);
const electiveRecords=[record('subjects/optmath',{class:'9',name:'Optional I Math',active:true,creditHour:4}),record('students/ram9',{class:'9',name:'Ram',optionalSubject1:'OPTIONAL I MATH',optionalSubject2:'Optional II Account'}),record('students/sita9',{class:'9',name:'Sita',optionalSubject1:'Optional I Computer'}),record('students/ram10',{class:'10',name:'Ram',optionalSubject1:'Optional I Math'})];
const electiveArgs={schoolId,classId:'9',subjectId:'optmath',expectedName:'Optional I Math',name:'Optional I Mathematics',records:electiveRecords,confirmation:'UPDATE SUBJECT NAME '+schoolId+'/optmath'};
const electiveUpdate=buildElectiveNameRevision(electiveArgs);
assert.equal(electiveUpdate.mutations.length,2);assert.equal(electiveUpdate.writeAuthorized,false);
assert.deepEqual(electiveUpdate.mutations[0].data,{...electiveRecords[0].data,name:electiveArgs.name});
assert.deepEqual(electiveUpdate.mutations[1].data,{...electiveRecords[1].data,optionalSubject1:electiveArgs.name});
assert.throws(()=>buildElectiveNameRevision({...electiveArgs,name:'Optional II Mathematics'}),/slot/);
assert.throws(()=>buildElectiveNameRevision({...electiveArgs,expectedName:'Old'}),/changed/);
assert.throws(()=>buildElectiveNameRevision({...electiveArgs,records:[...electiveRecords,record('subjects/duplicate',{class:'9',name:electiveArgs.name})]}),/Duplicate/);
assert.throws(()=>buildElectiveNameRevision({...electiveArgs,records:[...electiveRecords,record('official_read_views/test',{classId:'9'})]}),/Historical/);
console.log('PASS elective name correction candidate preserves other choices, marks identity and class scope; direct unsafe rename blocked');

import {validateSchoolSubject} from './subject-validation.mjs';
const validDefaults={id:'math',name:'Math',class:'6',theoryFullMarks:50,practicalFullMarks:0,creditHour:4};
for(const invalid of [true,[],{},'0x4','4e0',' '])assert.throws(()=>validateSchoolSubject({...validDefaults,creditHour:invalid}),/credit hours/);
assert.equal(validateSchoolSubject({...validDefaults,creditHour:'4.5'}).creditHour,4.5);
const independent=[
 record('attendance/2026-12-10_s1',{date:'2026-12-10',studentId:'s1',class:'6',present:true}),
 record('subject_attendance/6/subjects/math/days/2026-12-10/students/s1',{date:'2026-12-10',studentId:'s1',classId:'6',subjectId:'math',status:'present',remark:'',revision:1,updatedBy:'admin1'}),
 record('teacher_assignments/'+schoolId+':teacher1:6:math',{uid:'teacher1',classId:'6',subjectId:'math',active:true}),
 record('subject_assignments/s1:math',{studentId:'s1',subjectId:'math',class:'6',active:true}),
 record('class_roster_manifests/6',{classId:'6',version:1,ids:['s1','s2']})
];
const settingArgs={schoolId,classId,subjectId,examId,expected:config,components:[{key:'theory',name:'Theory',fullMarks:60}]};
assert.deepEqual(planAssessmentSettingsRevision({...settingArgs,records:[settingsRecord,...independent]}).rows,[]);
const unknownAttendance={...independent[0],data:{...independent[0].data,term:'1st'}};
assert.ok(planAssessmentSettingsRevision({...settingArgs,records:[settingsRecord,unknownAttendance]}).rows.some(r=>r.action==='unclassified_schema_review'));
console.log('PASS exact term-independent attendance, assignments and roster classification; malformed credit hour and unknown dependencies rejected');

import {planUnpublishedStagingSubjectDeletion,planUnpublishedStagingExamDeletion} from '../src/v47/unpublished-staging-redaction.mjs';
const secondScope={...stagingScope,publicationId:'pub_second_science',subjectId:'science',examId:'2nd'};
const otherStage=[record('marks_staging/'+secondScope.publicationId,{...stagedManifest.data,...secondScope}),record('marks_staging/'+secondScope.publicationId+'/batches/b0000',{...stagedPage.data,...secondScope})];
const stagingInventory=[stagedManifest,stagedPage,...otherStage];
for(const [planner,scope] of [[planUnpublishedStagingSubjectDeletion,{classId,subjectId}],[planUnpublishedStagingExamDeletion,{examId}]]){
 const args={schoolId,...scope,records:stagingInventory};
 const result=planner(args);
 assert.deepEqual(result.mutations.map(m=>m.path),[stagedManifest.path,stagedPage.path]);
 assert.ok(result.mutations.every(m=>m.operation==='delete'));assert.equal(result.writeAuthorized,false);
 assert.throws(()=>planner({...args,records:[stagedManifest]}),/Unreviewed staging/);
 assert.throws(()=>planner({...args,records:[...stagingInventory,record('official_marks_audit/other_pub',{publicationId:'other_pub',previousPublicationId:stagingId})]}),/committed publication/);
}
assert.throws(()=>planUnpublishedStagingSubjectDeletion({schoolId,classId:'7',subjectId,records:stagingInventory}),/Unreviewed staging/);
console.log('PASS unpublished subject and term staging deletion candidates preserve unrelated staging, reject incomplete and committed groups');
