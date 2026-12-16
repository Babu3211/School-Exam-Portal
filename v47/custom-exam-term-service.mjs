import {validateSchoolId,schoolDocumentPath} from './school-paths.mjs';
import {canAccessSchool} from './permissions.mjs';
import {validateCustomExamTermId,normalizeExamTermLabel,validateCustomExamTermDocument} from './custom-exam-term-schema.mjs';

// Creates a custom term using fresh transaction reads of school + membership.
// Firestore Rules remain authoritative; this service is an additional guard.
export async function createCustomSchoolExamTerm({db,api,session,termId,label,order}){
 validateSchoolId(session?.schoolId);
 const schoolId=session.schoolId;
 validateCustomExamTermId(termId);
 const normalizedLabel=normalizeExamTermLabel(label);
 if(typeof label!=='string'||label.trim()!==label||label.length>60)throw new Error('Invalid exam term label');
 if(!Number.isSafeInteger(order)||order<0||order>9999)throw new Error('Invalid exam term order');
 if(session.authorization!=='firestore-verified-read'||!session.uid||session.role!=='school_admin'||!canAccessSchool({...session,active:true},schoolId,'write'))throw new Error('School Admin permission required');
 for(const method of ['doc','collection','where','query','serverTimestamp','runTransaction'])if(typeof api?.[method]!=='function')throw new TypeError('Missing Firestore transaction methods');
 const schoolRef=api.doc(db,'schools',schoolId);
 const memberRef=api.doc(db,'schools',schoolId,'members',session.uid);
 const termRef=api.doc(db,'schools',schoolId,'exams',termId);
 const labelKey=normalizedLabel;
 const labelRef=api.doc(db,'schools',schoolId,'exam_term_labels',labelKey);
 const customTerms=api.query(api.collection(db,'schools',schoolId,'exams'),api.where('kind','==','custom'));
 const createdAt=api.serverTimestamp();
 const document={schoolId,term:termId,label,normalizedLabel,labelKey,order,kind:'custom',active:true,schemaVersion:1,createdAt,createdBy:session.uid,updatedAt:createdAt,updatedBy:session.uid};
 const labelIndex={schoolId,labelKey,normalizedLabel,termId,createdAt,createdBy:session.uid};
 // Validate all client-authored fields before entering the transaction.
 validateCustomExamTermDocument({id:termId,data:{...document,createdAt:createdAt??{pending:true},updatedAt:createdAt??{pending:true}},schoolId});
 await api.runTransaction(db,async tx=>{
  const [schoolSnap,memberSnap,termSnap,labelSnap,termsSnap]=await Promise.all([tx.get(schoolRef),tx.get(memberRef),tx.get(termRef),tx.get(labelRef),tx.get(customTerms)]);
  const school=schoolSnap.exists()?schoolSnap.data():null;
  const member=memberSnap.exists()?memberSnap.data():null;
  if(!school||school.id!==schoolId||school.active!==true)throw new Error('School unavailable');
  if(!member||member.uid!==session.uid||member.schoolId!==schoolId||member.active!==true||member.role!=='school_admin')throw new Error('School Admin membership unavailable');
  if(termSnap.exists())throw new Error('Exam term ID already exists');
  if(labelSnap.exists())throw new Error('Exam term label already exists');
  const existing=(termsSnap.docs??[]).map(s=>s.data()).filter(d=>d?.schoolId===schoolId&&d?.kind==='custom'&&typeof d.label==='string').map(d=>d.label);
  if(existing.some(value=>normalizeExamTermLabel(value)===normalizedLabel))throw new Error('Exam term label already exists');
  tx.set(termRef,document);
  tx.set(labelRef,labelIndex);
 });
 return Object.freeze({id:termId,schoolId,label,order,active:true,kind:'custom'});
}


// Renames or reorders a custom term without changing its immutable ID.
// A rename moves the normalized label index atomically with the term document.
export async function updateCustomSchoolExamTerm({db,api,session,termId,label,order}){
 validateSchoolId(session?.schoolId);
 const schoolId=session.schoolId;
 validateCustomExamTermId(termId);
 if(session.authorization!=='firestore-verified-read'||!session.uid||session.role!=='school_admin'||!canAccessSchool({...session,active:true},schoolId,'write'))throw new Error('School Admin permission required');
 if(label!==undefined&&(typeof label!=='string'||label.trim()!==label||label.length>60))throw new Error('Invalid exam term label');
 if(order!==undefined&&(!Number.isSafeInteger(order)||order<0||order>9999))throw new Error('Invalid exam term order');
 if(label===undefined&&order===undefined)throw new Error('No exam term changes supplied');
 for(const method of ['doc','collection','where','query','serverTimestamp','runTransaction'])if(typeof api?.[method]!=='function')throw new TypeError('Missing Firestore transaction methods');
 const termRef=api.doc(db,'schools',schoolId,'exams',termId);
 const schoolRef=api.doc(db,'schools',schoolId);
 const memberRef=api.doc(db,'schools',schoolId,'members',session.uid);
 const customTerms=api.query(api.collection(db,'schools',schoolId,'exams'),api.where('kind','==','custom'));
 const updatedAt=api.serverTimestamp();
 let result;
 await api.runTransaction(db,async tx=>{
  const termSnap=await tx.get(termRef);
  const current=termSnap.exists()?termSnap.data():null;
  if(!current)throw new Error('Custom exam term not found');
  const oldTerm=validateCustomExamTermDocument({id:termId,data:current,schoolId});
  if(!oldTerm.active)throw new Error('Inactive exam terms cannot be edited');
  const schoolSnap=await tx.get(schoolRef),memberSnap=await tx.get(memberRef);
  const school=schoolSnap.exists()?schoolSnap.data():null,member=memberSnap.exists()?memberSnap.data():null;
  if(!school||school.id!==schoolId||school.active!==true)throw new Error('School unavailable');
  if(!member||member.uid!==session.uid||member.schoolId!==schoolId||member.active!==true||member.role!=='school_admin')throw new Error('School Admin membership unavailable');
  const nextLabel=label===undefined?oldTerm.label:label;
  const nextNormalized=normalizeExamTermLabel(nextLabel);
  if(nextLabel.length>60||nextLabel.trim()!==nextLabel)throw new Error('Invalid exam term label');
  const nextOrder=order===undefined?oldTerm.order:order;
  if(!Number.isSafeInteger(nextOrder)||nextOrder<0||nextOrder>9999)throw new Error('Invalid exam term order');
  const renamed=nextNormalized!==oldTerm.normalizedLabel;
  const oldIndexRef=api.doc(db,'schools',schoolId,'exam_term_labels',oldTerm.labelKey);
  const newIndexRef=renamed?api.doc(db,'schools',schoolId,'exam_term_labels',nextNormalized):oldIndexRef;
  const [oldIndexSnap,newIndexSnap,termsSnap]=await Promise.all([
   tx.get(oldIndexRef),
   renamed?tx.get(newIndexRef):Promise.resolve(null),
   renamed?tx.get(customTerms):Promise.resolve(null)
  ]);
  const oldIndex=oldIndexSnap.exists()?oldIndexSnap.data():null;
  if(!oldIndex||oldIndex.schoolId!==schoolId||oldIndex.labelKey!==oldTerm.labelKey||oldIndex.normalizedLabel!==oldTerm.normalizedLabel||oldIndex.termId!==termId||typeof oldIndex.createdBy!=='string'||!oldIndex.createdBy.trim())throw new Error('Custom term label verification failed');
  if(renamed){
   if(newIndexSnap.exists())throw new Error('Exam term label already exists');
   const existing=(termsSnap.docs??[]).map(s=>s.data()).filter(d=>d?.schoolId===schoolId&&d?.kind==='custom'&&typeof d.label==='string'&&d.term!==termId).map(d=>d.label);
   if(existing.some(value=>normalizeExamTermLabel(value)===nextNormalized))throw new Error('Exam term label already exists');
  }
  const next={...current,label:nextLabel,normalizedLabel:nextNormalized,labelKey:nextNormalized,order:nextOrder,updatedAt,updatedBy:session.uid};
  validateCustomExamTermDocument({id:termId,data:{...next,updatedAt:updatedAt??{pending:true}},schoolId});
  if(renamed){
   tx.set(newIndexRef,{schoolId,labelKey:nextNormalized,normalizedLabel:nextNormalized,termId,createdAt:updatedAt,createdBy:current.createdBy});
   tx.delete(oldIndexRef);
  }
  tx.update(termRef,next);
  result={id:termId,schoolId,label:nextLabel,order:nextOrder,active:true,kind:'custom'};
 });
 return Object.freeze(result);
}
