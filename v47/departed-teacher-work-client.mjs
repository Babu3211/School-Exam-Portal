// Same-origin historical evidence lookup, never an official result or a write.
import {completeClassDraftId} from './complete-class-draft-document.mjs';
const safe=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const sameScope=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.entries(b).every(([k,v])=>a[k]===v);
export async function requestDepartedTeacherWork({auth,scope,assertCurrent,signal,fetcher=globalThis.fetch}){
 if(typeof assertCurrent!=='function'||!safe(scope?.teacherUid)||!safe(scope?.subjectId)||!['marks','assessment'].includes(scope?.kind))throw Error('Invalid historical scope');
 const user=auth?.currentUser;
 const check=()=>{assertCurrent();if(signal?.aborted||!user?.uid||auth.currentUser?.uid!==user.uid)throw Error('School session changed')};
 check();const token=await user.getIdToken();check();
 const response=await fetcher('/api/v47/teachers/departed-work',{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',signal,headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify(scope)});
 check();
 if(!response.ok||!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')??''))throw Error('Historical evidence service unavailable');
 const {result}=await response.json();check();
 const d=result?.record;
 if(result?.format!=='smss-v47-departed-teacher-evidence-v1'||!sameScope(result.scope,scope)||result.historicalOnly!==true||result.reviewOnly!==true||result.writeAuthorized!==false||result.publicationAllowed!==false||d?.schoolId!==scope.schoolId||d.classId!==scope.classId||d.subjectId!==scope.subjectId)throw Error('Unverified historical evidence');
 if(scope.kind==='marks'){
  if(d.updatedBy!==scope.teacherUid||d.examId!==scope.examId||d.settingsId!==completeClassDraftId(scope)||!Array.isArray(d.entries)||d.entries.length!==d.rosterCount||d.rosterCount<1||d.rosterCount>1500)throw Error('Unverified historical marks');
 }else if(d.teacherUid!==scope.teacherUid||d.studentId!==scope.studentId||d.themeId!==scope.themeId||typeof d.ratings!=='string'||d.ratings.length>500)throw Error('Unverified historical assessment');
 return result;
}
