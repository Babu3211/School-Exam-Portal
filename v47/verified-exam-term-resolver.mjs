import {EXAM_TERMS} from './term-catalog.mjs';
import {validateSchoolId,schoolDocumentPath} from './school-paths.mjs';
import {canAccessSchool} from './permissions.mjs';
import {validateCustomExamTermDocument} from './custom-exam-term-schema.mjs';

const BUILTIN_LABELS=Object.freeze({weekly:'Weekly',monthly:'Monthly','1st':'First Term','2nd':'Second Term','3rd':'Third Term',final:'Final Term'});

// readDocument must perform a server-backed Firestore read (getDocFromServer),
// not a cache read. The supplied session must come from verifySchoolSession.
export async function resolveSchoolExamTerm({schoolId,termId,session,readDocument}){
 validateSchoolId(schoolId);
 if(typeof termId!=='string'||!termId||termId.includes('/'))throw new Error('Invalid exam term ID');
 if(!session||session.schoolId!==schoolId||session.authorization!=='firestore-verified-read'||typeof session.uid!=='string'||!session.uid.trim()||!canAccessSchool({...session,active:true},schoolId,'read'))throw new Error('Verified school session required');
 if(typeof readDocument!=='function')throw new TypeError('Server-backed school document reader required');
 const path=schoolDocumentPath(schoolId,'exams',termId);
 const data=await readDocument(path);
 if(!data)throw new Error('Exam term not found in this school');
 if(data.schoolId!==schoolId||data.term!==termId)throw new Error('Exam term school identity mismatch');
 if(EXAM_TERMS.includes(termId)){
  if(Object.keys(data).some(key=>!['schoolId','term'].includes(key)))throw new Error('Invalid built-in exam term document');
  return Object.freeze({id:termId,schoolId,label:BUILTIN_LABELS[termId],order:EXAM_TERMS.indexOf(termId),active:true,kind:'builtin'});
 }
 const term=validateCustomExamTermDocument({id:termId,data,schoolId});
 if(!term.active)throw new Error('Exam term is inactive');
 const index=await readDocument(schoolDocumentPath(schoolId,'exam_term_labels',term.labelKey));
 if(!index||index.schoolId!==schoolId||index.labelKey!==term.labelKey||
    index.normalizedLabel!==term.normalizedLabel||index.termId!==termId||index.createdBy!==data.createdBy)
  throw new Error('Exam term label index missing or mismatched');
 return term;
}
