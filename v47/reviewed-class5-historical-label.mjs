// School-specific historical display identity, verified by audit 47499972000.
// Not a global synonym, a catalogue edit, or permission to create/publish marks.
// Caller must independently verify current subject assignment or catalogue.
export function matchesReviewedClass5HistoricalLabel(mark,{schoolId,classId,subjectId,subjectName,term}){
 return schoolId==='300160003'&&String(classId)==='5'&&term==='1st'&&typeof subjectId==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(subjectId)&&subjectName==='Hamro Serofero'&&mark?.schoolId===schoolId&&mark.class==='5'&&mark.term==='1st'&&mark.termKey==='first'&&mark.academicYear==='2083'&&mark.subjectId===subjectId&&mark.subject==='Social Studies and Human Values Education'&&mark.assessmentType==='learning-achievement';
}
