// Finance-only membership is independent of academic roles. This validates a read,
// not authorization to write. Production Firestore rules must enforce the same scope.
export const FINANCE_ROLES=Object.freeze(['accountant','approver','auditor']);
export async function verifyFinanceSession({schoolId,uid,readGrant,currentUid}){
 const fail=()=>{throw Error('यस विद्यालयको सक्रिय Accounting अनुमति छैन।');};
 if(typeof schoolId!=='string'||!/^\d{9}$/.test(schoolId)||typeof uid!=='string'||! /^[A-Za-z0-9_-]{6,128}$/.test(uid)||typeof readGrant!=='function'||typeof currentUid!=='function'||currentUid()!==uid)fail();
 const grant=await readGrant('schools/'+schoolId+'/accounting_members/'+uid);
 if(currentUid()!==uid||!grant||grant.schoolId!==schoolId||grant.uid!==uid||grant.active!==true||!FINANCE_ROLES.includes(grant.role))fail();
 return Object.freeze({schoolId,uid,role:grant.role,authorization:'finance-grant-server-read',financialWritesEnabled:false});
}
export function financeCapabilities(session){
 const role=session?.authorization==='finance-grant-server-read'&&session.financialWritesEnabled===false?session.role:null;
 return Object.freeze({read:FINANCE_ROLES.includes(role),prepare:role==='accountant',review:role==='approver',audit:role==='auditor',write:false,post:false});
}
