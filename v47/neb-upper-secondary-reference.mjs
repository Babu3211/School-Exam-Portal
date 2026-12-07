// Selected source rows, not a complete or mandatory NEB curriculum.
// NEB activities, Ashadh 2083 / July 2026, general stream subject tables.
// PDF text retrieved; screenshot verification was unavailable.
// Never infer subject codes from local school IDs or automatically write settings.
export const NEB_REFERENCE_URL='https://butwal.neb.gov.np/get-file/downloads/Downloads-202607241641052900.pdf#page=23';
const pairs=[
 ['0011','0021','Nepali',75,25,2.25,0.75],
 ['0031','0041','English',75,25,3,1],
 ['0051','0061','Social Studies & Life Skill',75,25,3.75,1.25],
 ['0071','0081','Mathematics (Compulsory)',75,25,3.75,1.25],
 ['1011','1021','Physics',75,25,3.75,1.25],
 ['1031','1041','Accounting',75,25,3.75,1.25],
 ['4271','4281','Computer Science',50,50,2.5,2.5]
];
export function listNebSubjectReferences(classId){
 if(!['11','12'].includes(classId))return Object.freeze([]);
 return Object.freeze(pairs.map(([c11,c12,name,theoryFullMarks,internalFullMarks,theoryCreditHour,internalCreditHour])=>Object.freeze({classId,code:classId==='11'?c11:c12,name,theoryFullMarks,internalFullMarks,theoryCreditHour,internalCreditHour,creditHour:theoryCreditHour+internalCreditHour})));
}
export function nebReferenceSettings({classId,code,term}){
 if(term!=='final')throw Error('NEB annual reference is only for Final settings');
 const row=listNebSubjectReferences(classId).find(r=>r.code===code);
 if(!row)throw Error('Select an exact class-specific NEB reference code');
 return Object.freeze({reference:row,components:Object.freeze([Object.freeze({key:'theory',name:'Theory',fullMarks:row.theoryFullMarks}),Object.freeze({key:'internal',name:'Internal',fullMarks:row.internalFullMarks})]),writeAuthorized:false});
}
