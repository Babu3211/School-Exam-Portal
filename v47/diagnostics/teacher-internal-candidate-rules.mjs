// Candidate only. Canonical production Rules remain unchanged until the exact manual activation gate is approved.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const hash=s=>{const b=Buffer.from(s,'utf8');return createHash('sha1').update('blob '+b.length).update(String.fromCharCode(0)).update(b).digest('hex')};
export const baselineBlob='7233b17c6848e1623597db554a811f472835df99';
export function teacherInternalCandidateRules(){
 const baseline=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
 if(hash(baseline)!==baselineBlob)throw Error('Exact currently activated Rules required: '+hash(baseline)+' expected '+baselineBlob);
 const nl=String.fromCharCode(10);
 const addition=[
 "    // Assignment-scoped, bounded teacher access to the shared internal ledger.",
 "    function teacherInternalEnabled(){",
 "     return enabled() && get(schoolPath(sid)).data.get('sparkAssignedTeacherInternalSaveEnabled',false)==true;",
 "    }",
 "    function teacherDirectLookup(){",
 "     let c=get(/databases/$(database)/documents/schools/$(sid)/mark_settings/$(id)).data;",
 "     let a=get(/databases/$(database)/documents/schools/$(sid)/teacher_assignments/$(sid+':'+request.auth.uid+':'+c.classId+':'+c.subjectId)).data;",
 "     let sub=get(/databases/$(database)/documents/schools/$(sid)/subjects/$(c.subjectId)).data;",
 "     return teacherInternalEnabled() && memberRole(sid,'teacher')",
 "      && c.schoolId==sid && c.id==id && c.active==true",
 "      && c.classId in ['1','2','3','4','5','6','7','8','9','10']",
 "      && c.subjectId is string && c.subjectId.matches('^[A-Za-z0-9_-]{1,128}$')",
 "      && c.examId in ['1st','2nd','final'] && id==c.classId+'_'+c.subjectId+'_'+c.examId",
 "      && sub.schoolId==sid && sub.class==c.classId && sub.active==true && sub.name is string",
 "      && (!(c.classId in ['9','10']) || !sub.name.matches('.*([Oo][Pp][Tt]|[Oo][Pp][Tt][Ii][Oo][Nn][Aa][Ll]|ऐच्छिक).*'))",
 "      && a.uid==request.auth.uid && a.schoolId==sid && a.classId==c.classId",
 "      && a.subjectId==c.subjectId && a.active==true;",
 "    }",
 "    function validTeacherDirect(d){",
 "     let r=get(/databases/$(database)/documents/schools/$(sid)/class_roster_manifests/$(d.classId)).data;",
 "     let c=get(/databases/$(database)/documents/schools/$(sid)/mark_settings/$(id)).data;",
 "     let sub=get(/databases/$(database)/documents/schools/$(sid)/subjects/$(d.subjectId)).data;",
 "     return teacherDirectLookup()",
 "      && d.keys().hasAll(['format','schoolId','classId','subjectId','examId','rosterVersion','saveRevision','savedBy','savedAt','draft','components'])",
 "      && d.keys().hasOnly(['format','schoolId','classId','subjectId','examId','rosterVersion','saveRevision','savedBy','savedAt','draft','components'])",
 "      && d.format=='smss-v47-spark-reviewed-class-save-v1' && d.savedBy==request.auth.uid",
 "      && d.savedAt==request.time && d.saveRevision is int && d.saveRevision>=1 && d.saveRevision<=1000000000",
 "      && d.schoolId==sid && d.classId==c.classId && d.subjectId==c.subjectId && d.examId==c.examId",
 "      && id==d.classId+'_'+d.subjectId+'_'+d.examId && d.components==c.components",
 "      && r.schoolId==sid && r.classId==d.classId && r.version==d.rosterVersion",
 "      && r.ids is list && r.ids.size()>0 && r.ids.size()<=1500",
 "      && sub.schoolId==sid && sub.class==d.classId && sub.active==true && sub.name is string",
 "      && (!(d.classId in ['9','10']) || !sub.name.matches('.*([Oo][Pp][Tt]|ऐच्छिक).*'))",
 "      && d.draft.keys().hasAll(['format','state','schoolId','classId','subjectId','examId','settingsId','rosterCount','revision','updatedBy','updatedAt','entries'])",
 "      && d.draft.keys().hasOnly(['format','state','schoolId','classId','subjectId','examId','settingsId','rosterCount','revision','updatedBy','updatedAt','entries'])",
 "      && d.draft.format=='smss-v47-teacher-class-draft-v1' && d.draft.state=='draft'",
 "      && d.draft.schoolId==sid && d.draft.classId==d.classId && d.draft.subjectId==d.subjectId",
 "      && d.draft.examId==d.examId && d.draft.settingsId==id && d.draft.updatedBy==request.auth.uid",
 "      && d.draft.updatedAt==request.time && d.draft.revision is int && d.draft.revision>=1",
 "      && d.draft.rosterCount==r.ids.size() && d.draft.entries is list",
 "      && d.draft.entries.size()==r.ids.size();",
 "    }"
 ].join(nl)+nl;
 const readBefore=["    allow get: if memberRole(sid,'school_admin') && enabled()","      || (activeMember(sid) && current(resource.data));"].join(nl);
 const readAfter=["    allow get: if memberRole(sid,'school_admin') && enabled()","      || (memberRole(sid,'teacher') && teacherDirectLookup())","      || (resource != null && memberRole(sid,'viewer') && current(resource.data));"].join(nl);
 const writeBefore=["    allow create: if memberRole(sid,'school_admin') && writesOpen() && valid(request.resource.data) && request.resource.data.saveRevision==1;","    allow update: if memberRole(sid,'school_admin') && writesOpen() && valid(request.resource.data)","      && request.resource.data.saveRevision==resource.data.saveRevision+1","      && request.resource.data.draft.revision>resource.data.draft.revision;"].join(nl);
 const writeAfter=["    allow create: if memberRole(sid,'school_admin')","      ? (writesOpen() && valid(request.resource.data) && request.resource.data.saveRevision==1)","      : (writesOpen() && validTeacherDirect(request.resource.data) && request.resource.data.saveRevision==1);","    allow update: if memberRole(sid,'school_admin')","      ? (writesOpen() && valid(request.resource.data)","        && request.resource.data.saveRevision==resource.data.saveRevision+1","        && (resource.data.draft.format=='smss-v47-teacher-class-draft-v1'","          ? request.resource.data.draft.revision>=1","          : request.resource.data.draft.revision>resource.data.draft.revision))","      : (writesOpen() && validTeacherDirect(request.resource.data)","        && resource.data.savedBy==request.auth.uid","        && resource.data.draft.format=='smss-v47-teacher-class-draft-v1'","        && resource.data.draft.updatedBy==request.auth.uid","        && request.resource.data.saveRevision==resource.data.saveRevision+1","        && request.resource.data.draft.revision>resource.data.draft.revision);"].join(nl);
 if(baseline.split(readBefore).length!==2||baseline.split(writeBefore).length!==2)throw Error('Unexpected ledger Rules anchors');
 const candidate=baseline.replace(readBefore,()=>addition+readAfter).replace(writeBefore,()=>writeAfter);
 if(candidate.replace(writeAfter,()=>writeBefore).replace(readAfter,()=>readBefore).replace(addition,()=> '')!==baseline)throw Error('Exact reversible candidate required');
 if(!candidate.includes('resource.data.savedBy==request.auth.uid'))throw Error('Teacher ownership guard missing');
 return candidate;
}
