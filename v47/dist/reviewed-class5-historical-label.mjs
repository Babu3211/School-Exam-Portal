// School-specific historical display identity, verified by audit 47499972000.
// Health pairing explicitly approved by school owner on 2026-12-13.
// Not a global synonym, a catalogue edit, or permission to create/publish marks.
// Caller must independently verify current subject assignment or catalogue.
export function matchesReviewedClass5HistoricalLabel(mark,{schoolId,classId,subjectId,subjectName,term}){
 return schoolId==='300160003'&&String(classId)==='5'&&term==='1st'&&typeof subjectId==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(subjectId)&&mark?.schoolId===schoolId&&mark.class==='5'&&mark.term==='1st'&&mark.termKey==='first'&&mark.academicYear==='2083'&&mark.subjectId===subjectId&&((subjectName==='Hamro Serofero'&&mark.subject==='Social Studies and Human Values Education')||(subjectName==='Health & Physical'&&mark.subject==='Health, Physical and Creative Arts'))&&mark.assessmentType==='learning-achievement';
}
