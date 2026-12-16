import {prepareAssessmentSettingsVersion,legacyAssessmentSettingsVersion,assessmentSettingsVersionId} from '../../v47/assessment-settings-versioning.mjs';
const school=/^[0-9]{5,20}$/,segment=/^[A-Za-z0-9_-]{1,128}$/;
const classes=new Set(['ECD','LKG','UKG',...Array.from({length:12},(_,i)=>String(i+1))]);
const terms=new Set(['weekly','monthly','1st','2nd','3rd','final']);
function validBody(b){
 return b&&typeof b==='object'&&!Array.isArray(b)&&
  Object.keys(b).sort().join(',')==='classId,components,examId,expectedVersion,schoolId,subjectId'&&
  school.test(b.schoolId)&&classes.has(b.classId)&&segment.test(b.subjectId)&&terms.has(b.examId)&&
  Number.isSafeInteger(b.expectedVersion)&&b.expectedVersion>=1&&b.expectedVersion<=999999&&
  Array.isArray(b.components)&&b.components.length>=1&&b.components.length<=6;
}
export function createV47AssessmentSettingsVersionHandler({auth,firestore,editEnabled=false}){
 if(typeof auth?.verifyIdToken!=='function'||typeof firestore?.doc!=='function'||typeof firestore?.runTransaction!=='function')throw new TypeError('Trusted Firebase Admin SDK required');
 return async function handle(req,res){
  const respond=(status,body)=>{if(res.writableEnded)return;res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.end(JSON.stringify(body));};
  if(req.url!=='/api/v47/assessment-settings/version')return respond(404,{error:'Not found'});
  if(req.method!=='POST')return respond(405,{error:'Method not allowed'});
  if(editEnabled!==true)return respond(503,{error:'Assessment Settings version editing is disabled pending release approval'});
  const token=/^Bearer ([^\\s]+)$/.exec(String(req.headers?.authorization||''))?.[1];
  if(!token)return respond(401,{error:'Authentication required'});
  if(!/^application\\/json(?:\\s*;|$)/i.test(String(req.headers?.['content-type']||'')))return respond(415,{error:'JSON required'});
  try{
   const chunks=[];let size=0;
   for await(const chunk of req){size+=Buffer.byteLength(chunk);if(size>8192)return respond(413,{error:'Settings payload too large'});chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));}
   const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(!validBody(body))return respond(400,{error:'Invalid Assessment Settings revision'});
   const decoded=await auth.verifyIdToken(token,true);
   const uid=decoded?.uid;
   if(typeof uid!=='string'||!segment.test(uid)||decoded.firebase?.sign_in_provider==='anonymous')return respond(401,{error:'Authenticated School Admin required'});
   const {schoolId,classId,subjectId,examId}=body,id=classId+'_'+subjectId+'_'+examId;
   if(id.length>128)return respond(400,{error:'Invalid Settings identity'});
   const root=firestore.doc('schools/'+schoolId);
   const member=firestore.doc('schools/'+schoolId+'/members/'+uid);
   const subject=firestore.doc('schools/'+schoolId+'/subjects/'+subjectId);
   const settings=firestore.doc('schools/'+schoolId+'/mark_settings/'+id);
   const head=firestore.doc('schools/'+schoolId+'/mark_settings_heads/'+id);
   const result=await firestore.runTransaction(async tx=>{
    const [schoolSnap,memberSnap,subjectSnap,settingsSnap,headSnap]=await Promise.all([tx.get(root),tx.get(member),tx.get(subject),tx.get(settings),tx.get(head)]);
    const schoolData=schoolSnap.data(),memberData=memberSnap.data(),subjectData=subjectSnap.data(),legacy=settingsSnap.data(),prior=headSnap.data();
    if(!schoolSnap.exists||schoolData?.active!==true||schoolData?.id!==schoolId||
      !memberSnap.exists||memberData?.uid!==uid||memberData?.schoolId!==schoolId||memberData?.role!=='school_admin'||memberData?.active!==true||
      !subjectSnap.exists||subjectData?.schoolId!==schoolId||subjectData?.class!==classId||subjectData?.active!==true||
      !settingsSnap.exists||legacy?.id!==id||legacy?.schoolId!==schoolId||legacy?.classId!==classId||legacy?.subjectId!==subjectId||legacy?.examId!==examId||legacy?.active!==true)
      throw Error('Assessment Settings scope or administrator access denied');
    let currentVersion=1,currentComponents=legacy.components,currentVersionRef=null,seedLegacyVersion=false;
    if(headSnap.exists){
     if(prior?.format!=='smss-v47-assessment-settings-head-v1'||prior.settingsId!==id||prior.schoolId!==schoolId||prior.classId!==classId||prior.subjectId!==subjectId||prior.examId!==examId||!Number.isSafeInteger(prior.activeVersion)||prior.activeVersion<1||prior.versionId!==assessmentSettingsVersionId(id,prior.activeVersion))
      throw Error('Active Settings pointer is invalid');
     currentVersion=prior.activeVersion;
     currentVersionRef=firestore.doc('schools/'+schoolId+'/mark_settings/'+id+'/versions/'+prior.versionId);
     const currentSnap=await tx.get(currentVersionRef);
     if(!currentSnap.exists||currentSnap.data()?.versionId!==prior.versionId||currentSnap.data()?.version!==currentVersion||currentSnap.data()?.settingsId!==id)
      throw Error('Current immutable Settings version is missing');
     currentComponents=currentSnap.data().components;
    }else{seedLegacyVersion=true;}
    if(body.expectedVersion!==currentVersion)throw Error('Settings changed in another session; reload version history');
    const nextVersion=currentVersion+1,previousVersionId=assessmentSettingsVersionId(id,currentVersion);
    if(seedLegacyVersion){
     const first=legacyAssessmentSettingsVersion(legacy);
     const firstRef=firestore.doc('schools/'+schoolId+'/mark_settings/'+id+'/versions/'+first.versionId);
     tx.create(firstRef,{...first,createdAt:new Date()});
    }
    const next=prepareAssessmentSettingsVersion({settings:legacy,components:body.components,version:nextVersion,createdBy:uid,createdAt:new Date(),previousVersionId});
    const versionRef=firestore.doc('schools/'+schoolId+'/mark_settings/'+id+'/versions/'+next.versionId);
    const versionData={...next,createdAt:new Date()};
    const nextHead={format:'smss-v47-assessment-settings-head-v1',settingsId:id,schoolId,classId,subjectId,examId,activeVersion:nextVersion,versionId:next.versionId,updatedBy:uid};
    tx.create(versionRef,versionData);
    tx.set(head,nextHead);
    return {settingsId:id,previousVersion:currentVersion,activeVersion:nextVersion,versionId:next.versionId,previousComponents:currentComponents,components:next.components};
   });
   return respond(200,{saved:true,historyImmutable:true,result,warning:'Historical Settings versions remain unchanged. Marks and reports must resolve their stored version before any release.'});
  }catch{return respond(403,{error:'Access denied, stale Settings version or concurrent edit'});}
 };
}
