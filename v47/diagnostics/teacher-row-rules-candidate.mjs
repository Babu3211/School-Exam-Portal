// Standalone emulator candidate for per-student teacher mark rows.
// Deliberately excludes production rules to measure the smallest safe rule path.
// This file is diagnostic only; it is never deployed.
export function teacherRowRulesCandidate(){
 return `rules_version = '2';
 service cloud.firestore {
  match /databases/{database}/documents {
   function signedIn(){ return request.auth != null; }
   function member(sid,uid){
    let m=get(/databases/$(database)/documents/schools/$(sid)/members/$(uid)).data;
    return signedIn() && m.uid==uid && m.schoolId==sid && m.active==true;
   }
   function admin(sid){
    let m=get(/databases/$(database)/documents/schools/$(sid)/members/$(request.auth.uid)).data;
    return signedIn() && m.uid==request.auth.uid && m.schoolId==sid && m.active==true && m.role in ['school_admin','super_admin'];
   }
   match /schools/{sid} {
    match /teacher_internal_rows/{teacherUid}/subjects/{settingsId}/revisions/{revisionId}/students/{studentId} {
     function settings(){return get(/databases/$(database)/documents/schools/$(sid)/mark_settings/$(settingsId)).data;}
     function assignment(c){
      let a=get(/databases/$(database)/documents/schools/$(sid)/teacher_assignments/$(sid+':'+teacherUid+':'+c.classId+':'+c.subjectId)).data;
      return a.schoolId==sid && a.uid==teacherUid && a.classId==c.classId && a.subjectId==c.subjectId && a.active==true;
     }
     function enabled(){
      let s=get(/databases/$(database)/documents/schools/$(sid)).data;
      return s.id==sid && s.active==true && s.rosterManifestMode=='ready'
       && s.sparkReviewedClassSavesEnabled==true && s.sparkAssignedTeacherInternalSaveEnabled==true
       && (!s.keys().hasAny(['academicWriteFrozen']) || s.academicWriteFrozen==false);
     }
     function component(v,c){return c.key in v && v[c.key] is number && v[c.key]>=0 && v[c.key]<=c.fullMarks;}
     function val(v,cs,i){return cs.size()>i?v[cs[i].key]:0;}
     function validScore(d,cs){
      let v=d.values;
      return d.isAbsent==true ? v==null && d.totalObtained==0 :
       d.isAbsent==false && v is map && v.keys().size()==cs.size()
       && component(v,cs[0]) && (cs.size()<2||component(v,cs[1]))
       && (cs.size()<3||component(v,cs[2])) && (cs.size()<4||component(v,cs[3]))
       && (cs.size()<5||component(v,cs[4])) && (cs.size()<6||component(v,cs[5]))
       && d.totalObtained==val(v,cs,0)+val(v,cs,1)+val(v,cs,2)+val(v,cs,3)+val(v,cs,4)+val(v,cs,5);
     }
     function valid(d,c){
      let r=get(/databases/$(database)/documents/schools/$(sid)/class_roster_manifests/$(d.classId)).data;
      let st=get(/databases/$(database)/documents/schools/$(sid)/students/$(studentId)).data;
      let sub=get(/databases/$(database)/documents/schools/$(sid)/subjects/$(d.subjectId)).data;
      return d.keys().hasOnly(['schoolId','classId','subjectId','examId','studentId','teacherUid','revision','rosterVersion','components','isAbsent','values','totalObtained','savedAt'])
       && d.keys().size()==13 && d.schoolId==sid && d.teacherUid==teacherUid && d.studentId==studentId
       && studentId.matches('^[A-Za-z0-9_-]{1,128}$') && d.revision is int && d.revision>=1
       && revisionId=='r'+string(d.revision) && d.savedAt==request.time
       && d.classId in ['1','2','3','4','5','6','7','8','9','10'] && d.examId in ['1st','2nd','final']
       && d.subjectId.matches('^[A-Za-z0-9_-]{1,128}$') && settingsId==d.classId+'_'+d.subjectId+'_'+d.examId
       && c.schoolId==sid && c.id==settingsId && c.classId==d.classId && c.subjectId==d.subjectId && c.examId==d.examId && c.active==true
       && sub.schoolId==sid && sub.class==d.classId && sub.active==true
       && r.schoolId==sid && r.classId==d.classId && r.version==d.rosterVersion && r.ids is list && r.ids.hasAny([studentId])
       && st.schoolId==sid && st.class==d.classId && st.get('active',true)==true
       && d.components==c.components && assignment(c) && validScore(d,c.components);
     }
     allow get: if admin(sid) || (member(sid,request.auth.uid) && request.auth.uid==teacherUid && assignment(settings()));
     allow list: if false;
     allow create: if signedIn() && request.auth.uid==teacherUid && member(sid,teacherUid) && enabled() && assignment(settings()) && valid(request.resource.data,settings());
     allow update,delete: if false;
    }
    match /{document=**} { allow read,write: if false; }
   }
   match /{document=**} { allow read,write: if false; }
  }
 }`;
}
