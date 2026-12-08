// Display-only projection of already loaded daily attendance, never a write payload.
export function savedAttendanceStatus({records,scope,schoolId,classId,date,studentId}){
 if(!scope||scope.schoolId!==schoolId||scope.classId!==classId||scope.date!==date)return 'Not loaded';
 const matches=records.filter(r=>r.studentId===studentId);
 if(matches.length===0)return scope.complete?'Not marked':'Not loaded';
 const r=matches[0];
 if(matches.length!==1||r.schoolId!==schoolId||r.class!==classId||r.date!==date||r.id!==date+'_'+studentId||typeof r.present!=='boolean')return 'Review required';
 return r.present?'Present':'Absent';
}
