import {assertIemisSchoolId} from './iemis-school-identity.mjs';
export const COLLECTIONS = Object.freeze(['students','staff','classes','subjects','subject_assignments','teacher_assignments','component_marks','exams','exam_term_labels','marks','attendance','mark_settings','school_settings','members','class_mark_drafts']);
const COLON_IDS=new Set(['marks','component_marks','teacher_assignments','subject_assignments']);
export function validateSchoolId(id){return assertIemisSchoolId(id);}
export function schoolCollectionPath(id,name){validateSchoolId(id);if(!COLLECTIONS.includes(name))throw new Error('Unsupported collection');return 'schools/'+id+'/'+name;}
export function schoolDocumentPath(id,name,docId){
 const base=schoolCollectionPath(id,name);
 const pattern=COLON_IDS.has(name)?/^[a-zA-Z0-9_:-]{1,384}$/:name==='exam_term_labels'?/^[A-Za-z0-9_%.-]{1,1024}$/:/^[a-zA-Z0-9_-]{1,128}$/;
 if(typeof docId!=='string'||!pattern.test(docId)||docId.includes('::'))throw new Error('Invalid document ID');
 return base+'/'+docId;
}

// The same-tab dashboard selection is a routing hint only, never authority.
// An explicit URL scope takes precedence, including malformed/empty values.
// Consumers still validate the ID and independently verify Firebase membership.
export function schoolRouteHint(search,storage){
 const params=new URLSearchParams(search);
 if(params.has('schoolId'))return params.get('schoolId');
 try{const source=storage===undefined?globalThis.sessionStorage:storage;const id=source?.getItem('smss-v47-dashboard-school');return id?validateSchoolId(id):null}catch{return null}
}
