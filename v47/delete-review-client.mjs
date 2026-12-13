// Same-origin read-only review. No execution endpoint, no token persistence.
const safe=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=10000;
const counts=new Set(['student_record','subject_record','membership_record','individual_record_review','subject_owned_record_review','member_owned_record_review','shared_record_rebuild','immutable_history_review','ambiguous_reference_review','unclassified_schema_review','staff_identity_link_review','shared_authorship_review','preserve_student_work','staff_record','exam_record','dependent_record_review']);
const blockerLabels=Object.freeze({
 finance_scope_excluded:'तलब/लेखा अभिलेख यस जाँचमा समावेश छैनन्।',
 unreviewed_collection:'अपरिचित अभिलेख समूहको थप जाँच आवश्यक छ।',
 unverified_school_identity:'केही अभिलेखको विद्यालय पहिचान पुष्टि भएको छैन।',
 unreviewed_mutation_dependencies:'सम्बन्धित अभिलेखको सुरक्षित परिवर्तन अझै प्रमाणित छैन।',
 trusted_write_freeze_not_verified:'जाँचपछि अन्य परिवर्तन नहुने सुनिश्चित गरिएको छैन।',
 production_delete_not_enabled:'वास्तविक स्थायी Delete सक्रिय छैन।',
 teacher_student_work_handover_required:'शिक्षकले प्रविष्ट गरेका विद्यार्थीका अङ्क तथा मूल्याङ्कन सुरक्षित राखी Admin बाट पहुँच सुनिश्चित गर्न बाँकी छ।',
 cross_school_auth_review_required:'अन्य विद्यालयमा खाताको सदस्यता जाँच आवश्यक छ।',
 staff_finance_identity_review_required:'Staff, खाता र तलबको सम्बन्ध छुट्टै जाँच आवश्यक छ।'
});
export function deleteReviewBlockerMessages(blockers){
 if(!Array.isArray(blockers)||blockers.length>10000||blockers.some(b=>!b||typeof b.type!=='string'||b.type.length>128))throw Error('Unverified Delete review blockers');
 return [...new Set(blockers.map(b=>Object.hasOwn(blockerLabels,b.type)?blockerLabels[b.type]:'थप सुरक्षा जाँच आवश्यक छ।'))];
}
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
 return {counts:r.counts,candidateCounts:r.candidateCounts,blockerMessages:deleteReviewBlockerMessages(r.blockers),writeAuthorized:false};
}
