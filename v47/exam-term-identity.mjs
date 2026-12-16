import {EXAM_TERMS} from './term-catalog.mjs';
import {schoolDocumentPath} from './school-paths.mjs';
import {validateCustomExamTermId,validateCustomExamTermDocument} from './custom-exam-term-schema.mjs';
const CUSTOM=/^custom_[a-z0-9]{12,32}$/;
export function validateExamTermId(termId){
 if(EXAM_TERMS.includes(termId))return termId;
 validateCustomExamTermId(termId);
 return termId;
}
export function isCustomExamTermId(termId){return typeof termId==='string'&&CUSTOM.test(termId)}
// Transaction-only verification: never treat a syntactically valid ID as an active term.
export async function requireActiveSchoolExamTerm({tx,api,db,schoolId,termId}){
 validateExamTermId(termId);
 if(EXAM_TERMS.includes(termId))return Object.freeze({id:termId,schoolId,kind:'builtin',active:true});
 if(typeof tx?.get!=='function'||typeof api?.doc!=='function')throw new TypeError('Firestore term transaction reader required');
 const ref=api.doc(db,...schoolDocumentPath(schoolId,'exams',termId).split('/'));
 const snap=await tx.get(ref);
 if(!snap?.exists?.())throw new Error('Custom exam term is missing or inactive');
 const data=snap.data();
 const term=validateCustomExamTermDocument({id:termId,data,schoolId});
 if(!term.active)throw new Error('Custom exam term is inactive');
 const labelRef=api.doc(db,...schoolDocumentPath(schoolId,'exam_term_labels',term.labelKey).split('/'));
 const labelSnap=await tx.get(labelRef);
 const index=labelSnap?.exists?.()?labelSnap.data():null;
 if(!index||index.schoolId!==schoolId||index.labelKey!==term.labelKey||
    index.normalizedLabel!==term.normalizedLabel||index.termId!==termId||
    index.createdBy!==term.createdBy)throw new Error('Custom exam term label index missing or mismatched');
 return term;
}
