// Isolated alternative candidate: immutable per-student records, not a shared ledger.
// No deployment or feature flag changes. Never replace existing Admin ledger.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
export function teacherRowRulesCandidate(){
 const baseline=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
 const bytes=Buffer.from(baseline);
 if(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')!=='7233b17c6848e1623597db554a811f472835df99')throw Error('Canonical production Rules changed');
 const marker='match /spark_reviewed_class_saves/{id}{';
 if(baseline.split(marker).length!==2)throw Error('Unexpected insertion scope');
 const block=`
 match /teacher_internal_rows/{teacherUid}/subjects/{settingsId}/revisions/{revisionId}/students/{studentId} {
   function configuration(){return get(/databases/\$(database)/documents/schools/\$(sid)/mark_settings/\$(settingsId)).data;}
   function duty(c){
     let a=get(/databases/\$(database)/documents/schools/\$(sid)/teacher_assignments/\$(sid+':'+teacherUid+':'+c.classId+':'+c.subjectId)).data;
     return a.schoolId==sid && a.uid==teacherUid && a.classId==c.classId && a.subjectId==c.subjectId && a.active==true;
   }
   function schoolEnabled(){
     let s=get(schoolPath(sid)).data;
     return s.id==sid && s.active==true && s.get('rosterManifestMode','legacy')=='ready'
       && s.get('sparkReviewedClassSavesEnabled',false)==true
       && s.get('sparkAssignedTeacherInternalSaveEnabled',false)==true
       && s.get('academicWriteFrozen',false)==false;
   }
   function component(v,c){
     return c.key is string && c.fullMarks is number && c.fullMarks>0 && c.fullMarks<=100000
       && c.key in v && v[c.key] is number && v[c.key]>=0 && v[c.key]<=c.fullMarks;
   }
   function valueAt(v,cs,i){return cs.size()>i?v[cs[i].key]:0;}
   function countLabel(c){return c.name.matches('(?i)^\\\\s*no[.]?\\\\s*of\\\\s*learning achievement\\\\s*$');}
   function scoreLabel(c){return c.name.matches('(?i)^\\\\s*obtained learning achievement\\\\s*$');}
   function achievementLabel(c){return countLabel(c)||scoreLabel(c);}
   function primaryPair(a,b,v){
     return countLabel(a)&&scoreLabel(b)&&a.fullMarks is int&&a.fullMarks<=5000&&b.fullMarks==a.fullMarks*4
       && v[a.key] is int && v[a.key]>=1 && v[b.key] is int && v[b.key]<=v[a.key]*4;
   }
   function primaryValues(v,cs,cls){
     return !(cls in ['1','2','3','4','5']) ||
       ((!achievementLabel(cs[0]) && (cs.size()<2||!achievementLabel(cs[1]))
         && (cs.size()<3||!achievementLabel(cs[2])) && (cs.size()<4||!achievementLabel(cs[3]))
         && (cs.size()<5||!achievementLabel(cs[4])) && (cs.size()<6||!achievementLabel(cs[5])))
       || (cs.size()==2 && (primaryPair(cs[0],cs[1],v)||primaryPair(cs[1],cs[0],v))));
   }
   function scores(d,cs){
     let v=d.values;
     return d.isAbsent is bool && d.totalObtained is number && cs is list && cs.size()>0 && cs.size()<=6
       && ((d.isAbsent==true && v==null && d.totalObtained==0)
       || (d.isAbsent==false && v is map && v.keys().size()==cs.size()
          && component(v,cs[0]) && (cs.size()<2||component(v,cs[1]))
          && (cs.size()<3||component(v,cs[2])) && (cs.size()<4||component(v,cs[3]))
          && (cs.size()<5||component(v,cs[4])) && (cs.size()<6||component(v,cs[5]))
          && primaryValues(v,cs,d.classId)
          && d.totalObtained==valueAt(v,cs,0)+valueAt(v,cs,1)+valueAt(v,cs,2)+valueAt(v,cs,3)+valueAt(v,cs,4)+valueAt(v,cs,5)));
   }
   function valid(d,c){
     let r=get(/databases/\$(database)/documents/schools/\$(sid)/class_roster_manifests/\$(d.classId)).data;
     let student=get(/databases/\$(database)/documents/schools/\$(sid)/students/\$(studentId)).data;
     let sub=get(/databases/\$(database)/documents/schools/\$(sid)/subjects/\$(d.subjectId)).data;
     return d.keys().hasOnly(['schoolId','classId','subjectId','examId','studentId','teacherUid','revision','rosterVersion','components','isAbsent','values','totalObtained','savedAt'])
       && d.keys().size()==13 && d.schoolId==sid && d.teacherUid==teacherUid && d.studentId==studentId
       && studentId.matches('^[A-Za-z0-9_-]{1,128}$') && d.revision is int && d.revision>=1 && d.revision<=1000000000
       && revisionId=='r'+string(d.revision) && d.savedAt==request.time
       && d.classId in ['1','2','3','4','5','6','7','8','9','10'] && d.examId in ['1st','2nd','final']
       && d.subjectId.matches('^[A-Za-z0-9_-]{1,128}$') && settingsId==d.classId+'_'+d.subjectId+'_'+d.examId
       && c.schoolId==sid && c.id==settingsId && c.classId==d.classId && c.subjectId==d.subjectId && c.examId==d.examId && c.active==true
       && sub.schoolId==sid && sub.class==d.classId && sub.active==true && sub.name is string
       && (!(d.classId in ['9','10'])||!sub.name.matches('.*([Oo][Pp][Tt]|ऐच्छिक).*'))
       && r.schoolId==sid && r.classId==d.classId && r.version==d.rosterVersion && r.ids is list
       && student.schoolId==sid && student.class==d.classId && student.get('active',true)==true
       && d.components==c.components && duty(c) && scores(d,c.components);
   }
   allow get,list: if canAdmin(sid) || (memberRole(sid,'teacher') && request.auth.uid==teacherUid && duty(configuration()));
   allow create: if memberRole(sid,'teacher') && request.auth.uid==teacherUid && schoolEnabled() && valid(request.resource.data,configuration());
   allow update,delete: if false;
 }
 `;
 return baseline.replace(marker,()=>block+marker);
}
