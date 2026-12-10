// Candidate trusted maintenance only. Never convert a modified historical
// review into current approval. Browser writes to review records stay denied.
import {completeClassDraftId} from '../../v47/complete-class-draft-document.mjs';
import {verifyStoredCompleteClassDraft} from '../../v47/restore-complete-class-draft.mjs';
const original='smss-v47-private-class-review-v1';
const redacted='smss-v47-redacted-private-class-review-v1';
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const timestamp=t=>t&&Number.isSafeInteger(t.seconds)&&Number.isInteger(t.nanoseconds)&&t.nanoseconds>=0&&t.nanoseconds<1000000000;
export function validateHistoricalPrivateReview(path,review,schoolId){
 const p=path.split('/'),d=review?.draft;
 if(!review||!d||p.length!==6||p[0]!=='schools'||p[1]!==schoolId||p[2]!=='class_mark_draft_reviews'||p[4]!=='revisions'||review.schoolId!==schoolId||d.schoolId!==schoolId||!validId(review.reviewedBy)||!timestamp(review.reviewedAt)||!timestamp(d.updatedAt)||!Array.isArray(d.entries)||!d.entries.length||Object.keys(review).sort().join(',')!=='components,draft,draftId,format,reviewedAt,reviewedBy,schoolId'||![original,redacted].includes(review.format))throw Error('Unreviewed historical private review');
 const id=completeClassDraftId(d);
 if(review.draftId!==id||d.settingsId!==id||p[3]!==id||p[5]!=='r'+d.revision)throw Error('Unreviewed historical private review identity');
 verifyStoredCompleteClassDraft({schoolId,classId:d.classId,subjectId:d.subjectId,examId:d.examId,settings:{schoolId,classId:d.classId,subjectId:d.subjectId,examId:d.examId,settingsId:id,active:true,components:review.components},expectedStudentIds:d.entries.map(e=>e.studentId),stored:d});
 return d;
}
export function redactStudentFromHistoricalPrivateReview({path,review,schoolId,studentId}){
 const d=validateHistoricalPrivateReview(path,review,schoolId);
 const entries=d.entries.filter(e=>e.studentId!==studentId);
 if(entries.length!==d.entries.length-1)throw Error('Unreviewed historical private review student identity');
 if(!entries.length)return {path,operation:'delete'};
 const replacement={...review,format:redacted,draft:{...d,entries,rosterCount:entries.length}};
 validateHistoricalPrivateReview(path,replacement,schoolId);
 return {path,operation:'replace',data:replacement};
}
