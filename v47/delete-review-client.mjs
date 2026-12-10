// Same-origin read-only review. No execution endpoint, no token persistence.
const safe=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=10000;
const counts=new Set(['student_record','subject_record','membership_record','individual_record_review','subject_owned_record_review','member_owned_record_review','shared_record_rebuild','immutable_history_review','ambiguous_reference_review','unclassified_schema_review','staff_identity_link_review','shared_authorship_review','staff_record','exam_record','dependent_record_review']);
export async function requestPermanentDeleteReview({auth,schoolId,kind,targetId,assertCurrent,signal,fetcher=globalThis.fetch}){
 if(typeof schoolId!=='string'||!/^[0-9]{5,20}$/.test(schoolId)||!['student','subject','role','staff','exam'].includes(kind)||!safe(targetId)||typeof assertCurrent!=='function')throw Error('Invalid Delete review');
 const user=auth?.currentUser;
 const check=()=>{assertCurrent();if(signal?.aborted||!user?.uid||auth.currentUser?.uid!==user.uid)throw Error('School session changed')};
 check();
 const token=await user.getIdToken();check();
 const response=await fetcher('/api/v47/delete/review',{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',signal,headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({schoolId,kind,targetId})});
 check();
 if(!response.ok||!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')??''))throw Error('Delete review unavailable');
 const {result:r}=await response.json();check();
 if(!r||r.format!=='smss-v47-delete-review-v1'||r.schoolId!==schoolId||r.kind!==kind||r.targetId!==targetId||r.writeAuthorized!==false||r.inventoryComplete!==false||r.permanentDeletion!==true||!r.counts||typeof r.counts!=='object'||Array.isArray(r.counts)||Object.entries(r.counts).some(([k,v])=>!counts.has(k)||!count(v))||!Array.isArray(r.blockers)||!r.blockers.some(b=>b.type==='production_delete_not_enabled'))throw Error('Unverified Delete review');
 if(r.candidateCounts!==null&&(!r.candidateCounts||!count(r.candidateCounts.delete)||!count(r.candidateCounts.replace)))throw Error('Unverified impact counts');
 return {counts:r.counts,candidateCounts:r.candidateCounts,writeAuthorized:false};
}
