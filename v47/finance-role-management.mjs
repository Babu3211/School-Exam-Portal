// School Admin-only finance responsibility service, not academic role provisioning.
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{6,128}$/.test(x);
const fail=()=>{throw Error('वित्तीय जिम्मेवारी वा विद्यालय अनुमति मिलेन।');};
const keys=(x,k)=>x&&Object.keys(x).sort().join(',')===k;
const clone=x=>x===null?null:JSON.parse(JSON.stringify(x));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fiscalYear='2083/84';
export function financeRoleChoices(member){
 if(member?.active!==true)return ['none'];
 return member.role==='teacher'?['accountant','auditor','none']:member.role==='school_admin'?['approver','none']:member.role==='viewer'?['auditor','none']:['none'];
}
export function createFinanceRoleManager({db,api,schoolId,adminUid,currentUid,verify}){
 if(!/^\d{9}$/.test(schoolId)||!id(adminUid)||typeof currentUid!=='function'||typeof verify!=='function')fail();
 const base='schools/'+schoolId+'/',ref=path=>api.doc(db,...path.split('/'));
 const memberPath=u=>base+'members/'+u,grantPath=u=>base+'accounting_members/'+u,assignmentPath=u=>base+'accounting_salary_draft_access/'+u;
 const unpack=s=>s.exists()?s.data():null;
 async function check(){if(currentUid()!==adminUid||!await verify()||currentUid()!==adminUid)fail();}
 const checked=(uid,member,grant,assignment)=>{
  if(!keys(member,'active,role,schoolId,uid')||member.uid!==uid||member.schoolId!==schoolId||typeof member.active!=='boolean'||!['teacher','viewer','school_admin'].includes(member.role))fail();
  if(grant&&(!keys(grant,'active,role,schoolId,uid')||grant.schoolId!==schoolId||grant.uid!==uid||typeof grant.active!=='boolean'||!['accountant','approver','auditor'].includes(grant.role)))fail();
  if(assignment&&(!keys(assignment,'active,approverUid,fiscalYear,makerUid,schema,schoolId')||assignment.schoolId!==schoolId||assignment.fiscalYear!==fiscalYear||assignment.makerUid!==uid||assignment.schema!=='salary-draft-access-v1'||typeof assignment.active!=='boolean'||!id(assignment.approverUid)||assignment.approverUid===uid))fail();
  // Canonical property order avoids false conflicts from Firestore map order.
  return {member:{schoolId,uid,role:member.role,active:member.active},grant:grant?{schoolId,uid,role:grant.role,active:grant.active}:null,assignment:assignment?{schoolId,fiscalYear,makerUid:uid,approverUid:assignment.approverUid,active:assignment.active,schema:'salary-draft-access-v1'}:null};
 };
 async function read(uid){
  if(!id(uid))fail();await check();
  const data=await Promise.all([memberPath(uid),grantPath(uid),assignmentPath(uid)].map(async p=>unpack(await api.getDocFromServer(ref(p)))));
  await check();return checked(uid,...data);
 }
 async function save(uid,role,expected){
  if(!id(uid)||!['accountant','approver','auditor','none'].includes(role)||!expected)fail();
  await check();const old=clone(expected);
  await api.runTransaction(db,async tx=>{
   if(currentUid()!==adminUid)fail();
   const paths=[memberPath(uid),grantPath(uid),assignmentPath(uid),memberPath(adminUid),grantPath(adminUid)];
   const [m,g,a,admin,ag]=await Promise.all(paths.map(async p=>unpack(await tx.get(ref(p)))));
   const current=checked(uid,m,g,a);
   if(!same(current,old)||!financeRoleChoices(m).includes(role)||admin?.schoolId!==schoolId||admin.uid!==adminUid||admin.role!=='school_admin'||admin.active!==true)fail();
   if(role==='accountant'){
    if(uid===adminUid||ag&&ag.active===true&&ag.role!=='approver')fail();
    if(!ag||ag.active!==true)tx.set(ref(grantPath(adminUid)),{schoolId,uid:adminUid,role:'approver',active:true});
    tx.set(ref(grantPath(uid)),{schoolId,uid,role,active:true});
    tx.set(ref(assignmentPath(uid)),{schoolId,fiscalYear,makerUid:uid,approverUid:adminUid,active:true,schema:'salary-draft-access-v1'});
   }else{
    if(a?.active)tx.set(ref(assignmentPath(uid)),{...current.assignment,active:false});
    if(role==='none'){if(g?.active)tx.set(ref(grantPath(uid)),{schoolId,uid,role:g.role,active:false});}
    else tx.set(ref(grantPath(uid)),{schoolId,uid,role,active:true});
   }
   if(currentUid()!==adminUid)fail();
  });
  // Read exact server state, never infer a successful write from a cached snapshot.
  const result=await read(uid);
  if(role==='none'?(result.grant?.active===true||result.assignment?.active===true):result.grant?.active!==true||result.grant.role!==role||role==='accountant'&&(result.assignment?.active!==true||result.assignment.approverUid!==adminUid))fail();
  return result;
 }
 return {read,save};
}
