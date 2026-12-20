import assert from "node:assert/strict";
import {registerSchoolTransaction} from "./firestore-onboarding-adapter.mjs";
import {schoolRegistryIssues} from "../../v47/school-list-service.mjs";

const writes=[];
const firestore={
 doc:path=>({path}),
 collection:name=>({doc:()=>({path:name+"/generated-audit-id"})}),
 runTransaction:async callback=>callback({
  get:async ref=>{
   if(ref.path==="platform_admins/admin-uid")return {exists:true,data:()=>({active:true})};
   return {exists:false,data:()=>({})};
  },
  create:(ref,data)=>writes.push({path:ref.path,data})
 })
};
const result=await registerSchoolTransaction({
 actor:{uid:"admin-uid",verifiedSuperAdmin:true},
 input:{schoolId:"300160003",name:"SMSS Test School",iemisCode:"300160003",adminEmail:"admin@example.com",isOwnerSchool:true},
 firestore,
 now:new Date("2026-12-20T00:00:00.000Z")
});
assert.deepEqual(result,{schoolId:"300160003",status:"pending"});
const schoolWrite=writes.find(x=>x.path==="schools/300160003");
assert.ok(schoolWrite,"school registry document is created");
assert.equal(schoolWrite.data.id,"300160003");
assert.equal(schoolWrite.data.schoolId,"300160003");
assert.equal(schoolWrite.data.iemisCode,"300160003");
assert.equal(schoolWrite.data.active,false);
assert.deepEqual(schoolRegistryIssues("300160003",schoolWrite.data),[]);
assert.ok(writes.some(x=>x.path==="v47_iemis_index/300160003"));
assert.ok(writes.some(x=>x.path==="v47_registration_audit/generated-audit-id"));
await assert.rejects(()=>registerSchoolTransaction({
 actor:{uid:"admin-uid",verifiedSuperAdmin:true},
 input:{schoolId:"300160003",name:"Mismatch School",iemisCode:"999999999",adminEmail:"admin@example.com"},
 firestore
}),/same numeric IEMIS identifier/);
await assert.rejects(()=>registerSchoolTransaction({
 actor:{uid:"unverified",verifiedSuperAdmin:false},
 input:{schoolId:"300160004",name:"Unauthorized School",iemisCode:"300160004",adminEmail:"admin@example.com"},
 firestore
}),/Verified platform super admin required/);
console.log("V47 school onboarding registry contract tests passed");
