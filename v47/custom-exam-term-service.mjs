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
 const labelKey=encodeURIComponent(normalizedLabel);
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
