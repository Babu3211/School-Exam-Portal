// Minimal online-only subject chooser for the invented-data private workspace.
// Existing marks-basis adapters are the final authority on settings and assignments.
import {createBackend} from './backend.mjs';
import {encode,decode,fail} from './values.mjs';
import {privateDevicePath} from './offline-device-server.mjs';
import {checkedScope} from './offline-replay-contract.mjs';
import {isLedgerClass} from '../v47/class-scope.mjs';
const invalid=()=>fail('invalid-argument','Invalid class selection');
const deny=()=>fail('permission-denied','Verified private device and active membership required');
const idOK=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const query=(collection,filters)=>({collection,filters:filters.map(([field,value])=>({field:[field],op:'==',value:encode(value)})),orders:[{field:null,down:false}],limit:101});
export function createOfflineMarksCatalog({storage,rules,allowSchool,now=Date.now}){
 return async({body,user})=>{
  const account=await user();if(!account)throw fail('unauthenticated','Login required');
  let scope;try{scope=checkedScope(body?.scope);}catch{throw invalid();}
  if(Object.keys(body).sort().join(',')!=='classId,scope'||!isLedgerClass(body.classId))throw invalid();
  if(account.uid!==scope.uid||!allowSchool(scope.schoolId))throw deny();
  const auth={auth:{uid:account.uid,token:{sub:account.uid,email:account.email,email_verified:account.emailVerified===true}}};
  const base='schools/'+scope.schoolId,classId=body.classId;
  return storage.transaction(true,async tx=>{
   const backend=createBackend({rules,storage:{transaction:(_readOnly,work)=>work(tx)},now});
   const [schoolRaw,memberRaw]=await backend.get(auth,[base,base+'/members/'+scope.uid]);
   const school=schoolRaw.data?decode(schoolRaw.data):null,member=memberRaw.data?decode(memberRaw.data):null;
   const device=(await tx.read([privateDevicePath(scope)])).get(privateDevicePath(scope))?.data;
   if(school?.id!==scope.schoolId||school.active!==true||school.rosterManifestMode!=='ready'||member?.uid!==scope.uid||member.schoolId!==scope.schoolId||member.active!==true||
     !['school_admin','teacher'].includes(member.role)||!device?.active||device.scope?.uid!==scope.uid||device.scope?.schoolId!==scope.schoolId||
     device.selection?.classId!==classId||device.role!==member.role||device.memberVersion!==memberRaw.version||now()>=device.expiresAt)throw deny();
   let duties=null;
   if(member.role==='teacher'){
    const prefix=base+'/teacher_assignments/',rows=(await backend.query(auth,query(base+'/teacher_assignments',[['uid',scope.uid],['classId',classId]]))).docs;
    if(rows.length>100)throw deny();
    duties=new Set();
    for(const r of rows){const a=decode(r.data);if(a.schoolId===scope.schoolId&&a.uid===scope.uid&&a.classId===classId&&a.active===true&&idOK(a.subjectId)&&r.path===prefix+[scope.schoolId,scope.uid,classId,a.subjectId].join(':'))duties.add(a.subjectId);}
   }
   const prefix=base+'/subjects/',rows=(await backend.query(auth,query(base+'/subjects',[['class',classId]]))).docs;
   if(rows.length>100)throw fail('resource-exhausted','Too many subjects for offline preparation');
   const subjects=[];
   for(const r of rows){const id=r.path.slice(prefix.length),d=decode(r.data);if(!r.path.startsWith(prefix)||!idOK(id)||d.schoolId!==scope.schoolId||d.class!==classId)throw deny();
    if(d.active===true&&typeof d.name==='string'&&d.name.trim()&&d.name.length<=160&&(!duties||duties.has(id)))subjects.push({id,name:d.name});
   }
   return {classId,role:member.role,subjects:subjects.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id))};
  });
 };
}
