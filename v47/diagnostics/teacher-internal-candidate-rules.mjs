// Candidate only. Never replace or mutate the activated canonical Rules here.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const hash=s=>{const b=Buffer.from(s,'utf8');return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};
export const baselineBlob='fb6d086e6c3d616d76fd69a3c98c052f6dc3d133';
export function teacherInternalCandidateRules(){
 const baseline=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
 if(hash(baseline)!==baselineBlob)throw Error('Exact canonical Rules required: '+hash(baseline)+' expected '+baselineBlob);
 const readBefore="    allow get: if memberRole(sid,'school_admin') && enabled()\n      || (activeMember(sid) && current(resource.data));";
 const readAfter="    allow get: if memberRole(sid,'school_admin') && enabled()\n      || (teacherAssigned() && (!exists(/databases/$(database)/documents/schools/$(sid)/spark_reviewed_class_saves/$(id)) || (resource.data.schoolId==sid && resource.data.savedBy==request.auth.uid)))\n      || (activeMember(sid) && resource.data != null && current(resource.data));";
 const writeBefore="    allow create: if memberRole(sid,'school_admin') && writesOpen() && valid(request.resource.data) && request.resource.data.saveRevision==1;\n    allow update: if memberRole(sid,'school_admin') && writesOpen() && valid(request.resource.data)\n      && request.resource.data.saveRevision==resource.data.saveRevision+1\n      && request.resource.data.draft.revision>resource.data.draft.revision;";
 const teacherWrites="    allow create: if teacherAssigned() && writesOpen() && validTeacherDirect(request.resource.data) && request.resource.data.saveRevision==1;\n    allow update: if teacherAssigned() && writesOpen() && validTeacherDirect(request.resource.data) && resource.data.savedBy==request.auth.uid && resource.data.draft.updatedBy==request.auth.uid && request.resource.data.saveRevision==resource.data.saveRevision+1 && request.resource.data.draft.revision>resource.data.draft.revision;";
 const writeAfter=writeBefore+"\n"+teacherWrites;
 const addition=String.raw`    // Assignment-scoped Teacher candidate; this file is emulator-only.
    function teacherAssigned(){
     let school=get(schoolPath(sid)).data;
     let member=get(memberPath(sid)).data;
     let c=get(/databases/$(database)/documents/schools/$(sid)/mark_settings/$(id)).data;
     let a=get(/databases/$(database)/documents/schools/$(sid)/teacher_assignments/$(sid+':'+request.auth.uid+':'+c.classId+':'+c.subjectId)).data;
     let sub=get(/databases/$(database)/documents/schools/$(sid)/subjects/$(c.subjectId)).data;
     return request.auth!=null && school!=null && member!=null && c!=null && a!=null && sub!=null && school.id==sid
      && school.get('rosterManifestMode','legacy')=='ready'
      && school.get('sparkReviewedClassSavesEnabled',false)==true
      && school.get('sparkAssignedTeacherInternalSaveEnabled',false)==true
      && school.get('academicWriteFrozen',false)==false
      && member.get('schoolId','')==sid && member.get('uid','')==request.auth.uid
      && member.get('role','')=='teacher' && member.get('active',false)==true
      && c.schoolId==sid && c.id==id && c.active==true
      && c.classId in ['1','2','3','4','5','6','7','8','9','10']
      && c.examId in ['1st','2nd','final'] && id==c.classId+'_'+c.subjectId+'_'+c.examId
      && a.uid==request.auth.uid && a.schoolId==sid && a.classId==c.classId
      && a.subjectId==c.subjectId && a.active==true
      && sub.schoolId==sid && sub.class==c.classId && sub.active==true && sub.name is string
      && (!(c.classId in ['9','10']) || !sub.name.matches('.*([Oo][Pp][Tt]|[Oo][Pp][Tt][Ii][Oo][Nn][Aa][Ll]|ऐच्छिक).*'));
    }
    function validTeacherDirect(d){
     let r=get(/databases/$(database)/documents/schools/$(sid)/class_roster_manifests/$(d.classId)).data;
     let c=get(/databases/$(database)/documents/schools/$(sid)/mark_settings/$(id)).data;
     return r!=null && c!=null && teacherAssigned()
      && d.keys().hasAll(['format','schoolId','classId','subjectId','examId','rosterVersion','saveRevision','savedBy','savedAt','draft','components'])
      && d.keys().hasOnly(['format','schoolId','classId','subjectId','examId','rosterVersion','saveRevision','savedBy','savedAt','draft','components'])
      && d.format=='smss-v47-spark-reviewed-class-save-v1' && d.savedBy==request.auth.uid
      && d.savedAt==request.time && d.saveRevision is int && d.saveRevision>=1 && d.saveRevision<=1000000000
      && d.schoolId==sid && d.classId==c.classId && d.subjectId==c.subjectId && d.examId==c.examId
      && id==d.classId+'_'+d.subjectId+'_'+d.examId && d.components==c.components
      && r.schoolId==sid && r.classId==d.classId && r.version==d.rosterVersion
      && r.ids is list && r.ids.size()>0 && r.ids.size()<=70
      && d.draft.keys().hasAll(['format','state','schoolId','classId','subjectId','examId','settingsId','rosterCount','revision','updatedBy','updatedAt','entries'])
      && d.draft.keys().hasOnly(['format','state','schoolId','classId','subjectId','examId','settingsId','rosterCount','revision','updatedBy','updatedAt','entries'])
      && d.draft.format=='smss-v47-teacher-main-ledger-draft-v2' && d.draft.state=='draft'
      && d.draft.schoolId==sid && d.draft.classId==d.classId && d.draft.subjectId==d.subjectId
      && d.draft.examId==d.examId && d.draft.settingsId==id && d.draft.updatedBy==request.auth.uid
      && d.draft.updatedAt==request.time && d.draft.revision is int && d.draft.revision>=1
      && d.draft.rosterCount==r.ids.size()
      && d.draft.entries is map && d.draft.entries.size()==r.ids.size()
      && d.draft.entries.keys().hasOnly(r.ids);
    }
`;
 if(baseline.split(readBefore).length!==2||baseline.split(writeBefore).length!==2)throw Error('Unexpected canonical ledger Rules anchors');
 const rosterPath="get(/databases/$(database)/documents/schools/$(sid)/class_roster_manifests/$(d.classId)).data";
 const settingsPath="get(/databases/$(database)/documents/schools/$(sid)/mark_settings/$(id)).data";
 const guardedOriginal=`      && d.draft.entries.keys().hasAll(${rosterPath}.ids)
      && d.draft.entries.keys().hasOnly(${rosterPath}.ids)
      && d.components==${settingsPath}.components`;
 const guardedSafe=`      && ${rosterPath} != null
      && ${settingsPath} != null
      && d.draft.entries.keys().hasAll(${rosterPath}.ids)
      && d.draft.entries.keys().hasOnly(${rosterPath}.ids)
      && d.components==${settingsPath}.components`;
 const freezeOriginal="    function writesOpen(){return get(schoolPath(sid)).data.get('academicWriteFrozen',false)==false;}";
 const freezeSafe="    function writesOpen(){let school=get(schoolPath(sid)).data;return school!=null && school.get('academicWriteFrozen',false)==false;}";
 let safeBaseline=baseline.replace(guardedOriginal,guardedSafe);
 if(safeBaseline===baseline)throw Error('Admin Rules null-safe guard anchor missing');
 safeBaseline=safeBaseline.replace(freezeOriginal,freezeSafe);
 if(safeBaseline===baseline.replace(guardedOriginal,guardedSafe))throw Error('Candidate freeze guard anchor missing');
 const candidate=safeBaseline.replace(readBefore,()=>addition+readAfter).replace(writeBefore,()=>writeAfter);
 if(candidate.replace(writeAfter,()=>writeBefore).replace(readAfter,()=>readBefore).replace(addition,()=> '').replace(guardedSafe,guardedOriginal).replace(freezeSafe,freezeOriginal)!==baseline)throw Error('Exact reversible Teacher candidate required');
 return candidate;
}