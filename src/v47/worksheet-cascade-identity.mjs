// Exact nested worksheet identity. A document path alone is insufficient.
export function isOwnedWorksheet(path,data){
 const p=path.split('/');
 return p.length===12&&p[0]==='schools'&&data.schoolId===p[1]&&['teacher_assessment_drafts','admin_assessment_drafts'].includes(p[2])
  &&p[3]===data.teacherUid&&p[4]==='classes'&&p[5]===data.classId&&p[6]==='subjects'
  &&p[7]===data.subjectId&&p[8]==='students'&&p[9]===data.studentId&&p[10]==='themes'
  &&p[11]===data.themeId&&/^[a-f0-9]{64}$/.test(p[11])&&typeof data.format==='string'
  &&/^smss-v47-primary-[a-z-]+-draft-v1$/.test(data.format);
}
