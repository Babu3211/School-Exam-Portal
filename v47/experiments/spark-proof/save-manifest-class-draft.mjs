// Isolated compact-roster Draft Save, NOT official publication.
// Requires a pre-audited and atomically maintained roster; no fallback to cache.
import {prepareCompleteClassDraft,completeClassDraftId} from '../../complete-class-draft-document.mjs';
import {prepareTeacherClassDraft} from '../../teacher-class-draft.mjs';
import {validateSchoolId} from '../../school-paths.mjs';
export async function saveManifestClassDraft({db,api,auth,actor,schoolId,classId,subjectId,examId,drafts,expectedRosterVersion,expectedRevision=0}){
 validateSchoolId(schoolId);
 if(!/^(?:[1-9]|10)$/.test(classId)||!['1st','2nd','3rd','final'].includes(examId)||!Number.isSafeInteger(expectedRosterVersion)||expectedRosterVersion<1)throw Error('Verified Class 1–10 roster version required');
 const uid=auth?.currentUser?.uid,role=actor?.role;
 const isTeacher=role==='teacher';
 const check=()=>{if(!uid||!['school_admin','teacher'].includes(role)||auth?.currentUser?.uid!==uid||actor?.uid!==uid||actor.role!==role||actor.active!==true||actor.schoolId!==schoolId)throw Error('School membership changed');};
 check();
 const id=completeClassDraftId({classId,subjectId,examId});
 const ref=(...p)=>api.doc(db,'schools',schoolId,...p);
 const school=ref(),member=ref('members',uid),roster=ref('proof_rosters',classId),settings=ref('mark_settings',id),target=isTeacher?ref('teacher_manifest_drafts',uid,'class_drafts',id):ref('manifest_draft_experiment',id);
 const duty=isTeacher?ref('teacher_assignments',[schoolId,uid,classId,subjectId].join(':')):null;
 const input=structuredClone(drafts);
 const result=await api.runTransaction(db,async tx=>{
  check();
  const [s,m,r,c,p,a]=await Promise.all([school,member,roster,settings,target,...(duty?[duty]:[])].map(x=>tx.get(x)));
  check();
  if(!s.exists()||s.data()?.id!==schoolId||s.data()?.active!==true||!m.exists()||m.data()?.schoolId!==schoolId||m.data()?.uid!==uid||m.data()?.role!==role||m.data()?.active!==true)throw Error('School Admin permission changed');
  if(isTeacher&&(!a?.exists()||a.data()?.schoolId!==schoolId||a.data()?.uid!==uid||a.data()?.classId!==classId||a.data()?.subjectId!==subjectId||a.data()?.active!==true))throw Error('Teacher subject assignment required');
  const manifest=r.data();
  if(!r.exists()||manifest?.schoolId!==schoolId||manifest.classId!==classId||manifest.version!==expectedRosterVersion||!Array.isArray(manifest.ids))throw Error('Roster changed; reload class');
  if(!c.exists()||c.data()?.id!==id)throw Error('Settings missing');
  if((p.exists()?p.data()?.draft?.revision:0)!==expectedRevision)throw Error('Draft revision changed');
  const planned=(isTeacher?prepareTeacherClassDraft:prepareCompleteClassDraft)({actor,schoolId,classId,subjectId,examId,settings:{...c.data(),settingsId:id},expectedStudentIds:manifest.ids,drafts:input,expectedRevision});
  check();
  tx.set(target,{rosterVersion:expectedRosterVersion,draft:{...planned.data,updatedAt:api.serverTimestamp()}});
  return {revision:planned.data.revision,rosterCount:planned.rosterCount};
 });
 return {...result,savedDraft:true,officialMarksWritten:false,publicationAllowed:false,productionApproved:false};
}
