// Trusted server-only historical evidence reader. Not a browser route,
// a publication service, a handover write, or an authorization to delete.
import {validateSchoolId} from '../../v47/school-paths.mjs';
import {completeClassDraftId} from '../../v47/complete-class-draft-document.mjs';
import {validateMathDraftValues} from '../../v47/primary-assessment-math-draft.mjs';
import {isOwnedWorksheet} from './worksheet-cascade-identity.mjs';
const safe=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const exact=(d,keys)=>Object.keys(d).sort().join(',')===[...keys].sort().join(',');
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const reject=()=>{throw Error('Unverified historical student work')};
function markIdentity(d,scope,id){
 const {schoolId,teacherUid,classId,subjectId,examId}=scope;
 if(!d||!exact(d,['format','state','schoolId','classId','subjectId','examId','settingsId','rosterCount','revision','updatedBy','updatedAt','entries'])||
 d.format!=='smss-v47-teacher-class-draft-v1'||d.state!=='draft'||d.schoolId!==schoolId||d.updatedBy!==teacherUid||d.classId!==classId||d.subjectId!==subjectId||d.examId!==examId||d.settingsId!==id||
 !Number.isSafeInteger(d.revision)||d.revision<1||!Array.isArray(d.entries)||d.entries.length!==d.rosterCount||d.rosterCount<1||d.rosterCount>1500)reject();
 const ids=new Set();
 for(const e of d.entries){
  if(!e||!exact(e,['studentId','isAbsent','values','totalObtained'])||!safe(e.studentId)||ids.has(e.studentId)||typeof e.isAbsent!=='boolean'||!finite(e.totalObtained))reject();
  ids.add(e.studentId);
  if(e.isAbsent){if(e.values!==null||e.totalObtained!==0)reject();}
  else if(!e.values||typeof e.values!=='object'||Array.isArray(e.values)||!Object.keys(e.values).length||!Object.values(e.values).every(finite))reject();
 }
}
function assessmentIdentity(d,path,scope){
 if(!d||!isOwnedWorksheet(path,d)||d.teacherUid!==scope.teacherUid||
 !exact(d,['format','schoolId','teacherUid','classId','subjectId','studentId','themeId','sourceRevision','themeName','ratings','date','revision','updatedAt',...(Object.hasOwn(d,'rowDates')?['rowDates']:[]),...(Object.hasOwn(d,'remarks')?['remarks']:[])])||
 !Number.isSafeInteger(d.revision)||d.revision<1||typeof d.themeName!=='string'||!d.themeName.trim()||d.themeName.length>200||
 !['ad2e3b96a22601fed9d956397a98c564b3ffb768','school-local-curriculum-v1'].includes(d.sourceRevision))reject();
 validateMathDraftValues({ratings:d.ratings,date:d.date,count:d.ratings?.length,binary:d.format.includes('lower-serophero-'),rowDates:d.rowDates,remarks:d.remarks});
}
export async function readDepartedTeacherStudentWork({auth,firestore,idToken,scope,assertCurrent=()=>{}}){
 const {schoolId,teacherUid,classId,subjectId,kind}=scope??{};
 validateSchoolId(schoolId);
 if(!safe(teacherUid)||!safe(subjectId)||!['marks','assessment'].includes(kind)||typeof idToken!=='string'||!idToken||typeof assertCurrent!=='function'||typeof auth?.verifyIdToken!=='function'||typeof firestore?.runTransaction!=='function'||typeof firestore?.doc!=='function')throw Error('Verified historical scope required');
 const root='schools/'+schoolId;
 let path,id;
 if(kind==='marks'){
  if(!exact(scope,['schoolId','teacherUid','classId','subjectId','kind','examId']))throw Error('Invalid historical marks scope');
  id=completeClassDraftId({classId,subjectId,examId:scope.examId});path=root+'/teacher_mark_drafts/'+teacherUid+'/class_drafts/'+id;
 }else{
  if(!exact(scope,['schoolId','teacherUid','classId','subjectId','kind','studentId','themeId'])||!['1','2','3','4','5'].includes(classId)||!safe(scope.studentId)||!/^[a-f0-9]{64}$/.test(scope.themeId??''))throw Error('Invalid historical assessment scope');
  path=root+'/teacher_assessment_drafts/'+teacherUid+'/classes/'+classId+'/subjects/'+subjectId+'/students/'+scope.studentId+'/themes/'+scope.themeId;
 }
 assertCurrent();
 const {uid}=await auth.verifyIdToken(idToken,true);assertCurrent();
 if(!safe(uid)||uid===teacherUid)throw Error('Active School Admin required');
 const result=await firestore.runTransaction(async tx=>{
  assertCurrent();
  const school=await tx.get(firestore.doc(root));
  const admin=await tx.get(firestore.doc(root+'/members/'+uid));
  const s=school.data(),m=admin.data();
  if(!school.exists||s?.id!==schoolId||s.active!==true||!admin.exists||m?.schoolId!==schoolId||m.uid!==uid||m.role!=='school_admin'||m.active!==true)throw Error('Active School Admin required');
  const member=await tx.get(firestore.doc(root+'/members/'+teacherUid));
  if(member.exists)throw Error('Historical reader requires removed school membership');
  const snap=await tx.get(firestore.doc(path));assertCurrent();
  if(!snap.exists||snap.ref?.path!==path)reject();
  const d=snap.data();
  if(kind==='marks')markIdentity(d,scope,id);else assessmentIdentity(d,path,scope);
  return {format:'smss-v47-departed-teacher-evidence-v1',scope:{...scope},record:d,historicalOnly:true,reviewOnly:true,publicationAllowed:false,writeAuthorized:false};
 },{readOnly:true});
 const again=await auth.verifyIdToken(idToken,true);assertCurrent();
 if(again?.uid!==uid)throw Error('School Admin authentication changed');
 return result;
}
