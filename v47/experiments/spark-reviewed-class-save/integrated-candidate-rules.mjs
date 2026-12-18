// Reconstruct the reviewed candidate from the preserved exact prior Rules.
// The current canonical source must be byte-identical to the activated candidate.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const baseline=readFileSync(new URL('../../diagnostics/reviewed-save-prior-firestore.rules',import.meta.url),'utf8');
const blob=s=>{const b=Buffer.from(s,'utf8');return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};
export function integratedCandidateRules(){
 if(blob(baseline)!=='f0b324aedbdd72a1217d55dad3ff1802ed0e1d32')throw Error('Canonical Rules changed; candidate needs exact re-review');
 const anchor='      // Fail closed: individual mark writes bypass complete-class validation.';
 const roster="        allow get: if activeMember(sid) && (memberRole(sid,'school_admin')||memberRole(sid,'teacher')) && rosterMode()=='ready';";
 if(baseline.split(anchor).length!==2||baseline.split(roster).length!==2)throw Error('Unexpected baseline integration scope');
 const viewer="\n        // Candidate read-only viewer roster, only in an explicitly enabled school.\n        allow get: if memberRole(sid,'viewer') && rosterMode()=='ready' && get(schoolPath(sid)).data.get('sparkReviewedClassSavesEnabled',false)==true;";
 const cdcBlock=readFileSync(new URL('../../cdc-assessment.rules.fragment',import.meta.url),'utf8');
const priorCdcBlock=readFileSync(new URL('../../diagnostics/cdc-assessment-readonly.rules.fragment',import.meta.url),'utf8');
 const block="   match /spark_reviewed_class_saves/{id}{\n    function enabled(){\n     let school=get(schoolPath(sid)).data;\n     return school.id==sid && school.get('rosterManifestMode','legacy')=='ready' && school.get('sparkReviewedClassSavesEnabled',false)==true;\n    }\n    function current(d){\n     let r=get(/databases/$(database)/documents/schools/$(sid)/class_roster_manifests/$(d.classId)).data;\n     let c=get(/databases/$(database)/documents/schools/$(sid)/mark_settings/$(id)).data;\n     let sub=get(/databases/$(database)/documents/schools/$(sid)/subjects/$(d.subjectId)).data;\n     return enabled() && sub.schoolId==sid && sub.class==d.classId && sub.active==true && sub.name is string\n       && (!(d.classId in ['9','10']) || !sub.name.matches('.*([Oo][Pp][Tt]|ऐच्छिक).*'))\n       && d.schoolId==sid && d.classId in ['1','2','3','4','5','6','7','8','9','10']\n       && d.subjectId is string && d.subjectId.matches('^[A-Za-z0-9_-]{1,128}$')\n       && d.examId in ['1st','2nd','final'] && id==d.classId+'_'+d.subjectId+'_'+d.examId\n       && r.schoolId==sid && r.classId==d.classId && r.version==d.rosterVersion\n       && r.ids is list && r.ids.size()>0 && r.ids.size()<=1500\n       && d.draft.rosterCount==r.ids.size() && d.draft.entries.size()==r.ids.size()\n       && c.schoolId==sid && c.id==id && c.classId==d.classId && c.subjectId==d.subjectId && c.examId==d.examId\n       && c.active==true && d.components==c.components;\n    }\n    function valid(d){\n     let source=get(/databases/$(database)/documents/schools/$(sid)/class_mark_drafts/$(id)).data;\n     let rev='r'+string(d.draft.revision);\n     let review=get(/databases/$(database)/documents/schools/$(sid)/class_mark_draft_reviews/$(id)/revisions/$(rev)).data;\n     return d.keys().hasAll(['format','schoolId','classId','subjectId','examId','rosterVersion','saveRevision','savedBy','savedAt','draft','components'])\n      && d.keys().hasOnly(['format','schoolId','classId','subjectId','examId','rosterVersion','saveRevision','savedBy','savedAt','draft','components'])\n      && d.format=='smss-v47-spark-reviewed-class-save-v1' && d.savedBy==request.auth.uid && d.savedAt==request.time\n      && d.saveRevision is int && d.saveRevision>=1 && d.saveRevision<=1000000000\n      && d.draft.format=='smss-v47-complete-class-draft-v1' && d.draft.state=='draft'\n      && d.draft.schoolId==sid && d.draft.classId==d.classId && d.draft.subjectId==d.subjectId && d.draft.examId==d.examId && d.draft.settingsId==id\n      && d.draft==source && review.format=='smss-v47-private-class-review-v1' && review.schoolId==sid && review.draftId==id\n      && review.reviewedBy==request.auth.uid && review.draft==source && review.components==d.components\n      && current(d);\n    }\n    // Admin may get the prior revision even if roster/settings changed. Supported reader still validates.\n    allow get: if memberRole(sid,'school_admin') && enabled()\n      || (activeMember(sid) && current(resource.data));\n    function writesOpen(){return get(schoolPath(sid)).data.get('academicWriteFrozen',false)==false;}\n    allow create: if memberRole(sid,'school_admin') && writesOpen() && valid(request.resource.data) && request.resource.data.saveRevision==1;\n    allow update: if memberRole(sid,'school_admin') && writesOpen() && valid(request.resource.data)\n      && request.resource.data.saveRevision==resource.data.saveRevision+1\n      && request.resource.data.draft.revision>resource.data.draft.revision;\n    allow list,delete: if false;\n   }";
 // Function replacements preserve literal Firestore regex dollar anchors.
 const candidate=baseline.replace(anchor,()=>block+'\n'+anchor).replace(priorCdcBlock,()=>cdcBlock).replace(roster,()=>roster+viewer);
 const capped=candidate.replace('newIds.size()==oldIds.size()+1 && newIds.size()<=1500','newIds.size()==oldIds.size()+1 && newIds.size()<=70').replaceAll('d.rosterCount <= 1500','d.rosterCount <= 70').replace('r.ids.size()<=1500','r.ids.size()<=70').replace('Security Rules cannot inspect all 1,500 component scores','Security Rules cannot inspect all 70 component scores');
 const oldFn=`      function cdcAssigned(d) {
        let assignmentId = sid + ':' + request.auth.uid + ':' + d.className + ':' + d.subjectId;
        let assignmentPath = /databases/$(database)/documents/schools/$(sid)/teacher_assignments/$(assignmentId);
        return memberRole(sid, 'teacher') && exists(assignmentPath)
          && get(assignmentPath).data.get('schoolId','') == sid
          && get(assignmentPath).data.get('uid','') == request.auth.uid
          && get(assignmentPath).data.get('classId','') == d.className
          && get(assignmentPath).data.get('subjectId','') == d.subjectId
          && get(assignmentPath).data.get('active',false) == true;
      }`;
 const safeFn=`      function cdcAssigned(d) {
        // Legacy/incomplete CDC rows must be safely denied, not make teacher
        // collection queries fail while evaluating a missing map property.
        let className = d.get('className', '');
        let subjectId = d.get('subjectId', '');
        let assignmentId = sid + ':' + request.auth.uid + ':' + className + ':' + subjectId;
        let assignmentPath = /databases/$(database)/documents/schools/$(sid)/teacher_assignments/$(assignmentId);
        return className is string && className.size() > 0
          && subjectId is string && subjectId.size() > 0
          && memberRole(sid, 'teacher') && exists(assignmentPath)
          && get(assignmentPath).data.get('schoolId','') == sid
          && get(assignmentPath).data.get('uid','') == request.auth.uid
          && get(assignmentPath).data.get('classId','') == className
          && get(assignmentPath).data.get('subjectId','') == subjectId
          && get(assignmentPath).data.get('active',false) == true;
      }`;
 const safeCapped=capped.replace(oldFn,safeFn);
 if(safeCapped===capped)throw Error('CDC legacy-row guard was not applied');
 const cappedBlock=block.replace('r.ids.size()<=1500','r.ids.size()<=70');
 if(safeCapped.length!==baseline.length+block.length+1+cdcBlock.length-priorCdcBlock.length+viewer.length-('1500'.length-'70'.length)*4-3+(safeFn.length-oldFn.length)||
    safeCapped.replace(cappedBlock+'\\n',()=> '').replace(cdcBlock,()=>priorCdcBlock).replace(viewer,()=> '').replace(safeFn,oldFn).replace('newIds.size()==oldIds.size()+1 && newIds.size()<=70','newIds.size()==oldIds.size()+1 && newIds.size()<=1500').replaceAll('d.rosterCount <= 70','d.rosterCount <= 1500').replace('Security Rules cannot inspect all 70 component scores','Security Rules cannot inspect all 1,500 component scores')!==baseline)
  throw Error('Candidate must contain only the exact reviewed additions and CDC guard');
 const canonical=readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8');
 if(canonical!==safeCapped)throw Error('Canonical source mismatch: expected '+blob(safeCapped)+' got '+blob(canonical));
 return safeCapped;
}