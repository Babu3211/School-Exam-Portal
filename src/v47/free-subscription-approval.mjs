/**
 * Trusted V47 Free subscription approval.
 * Only a verified platform admin may approve the no-billing Free tier.
 * This never changes Firebase billing or provisions paid services.
 */
import {assertSchoolId} from "./tenant-domain.mjs";
import {verifyPlatformAdminRequest} from "./verified-platform-admin.mjs";
export async function approveSchoolFreeSubscriptionFromVerifiedToken({idToken,schoolId,auth,firestore,now=new Date()}) {
 assertSchoolId(schoolId);
 const actor=await verifyPlatformAdminRequest({idToken,auth,firestore});
 if(typeof firestore?.runTransaction!=="function")throw new TypeError("Admin Firestore transaction required");
 const schoolRef=firestore.doc("schools/"+schoolId);
 const adminRef=firestore.doc("platform_admins/"+actor.uid);
 const adminIndexRef=firestore.doc("v47_school_admin_index/"+schoolId);
 const auditRef=firestore.collection("v47_registration_audit").doc();
 const approvedAt=now.toISOString();
 await firestore.runTransaction(async tx=>{
  const [admin,school,index]=await Promise.all([tx.get(adminRef),tx.get(schoolRef),tx.get(adminIndexRef)]);
  if(!admin.exists||admin.data()?.active!==true)throw new Error("Platform admin permission revoked");
  if(!school.exists)throw new Error("School not found");
  const data=school.data();
  if(data?.status!=="pending")throw new Error("School must be pending");
  if(data?.subscriptionStatus!=="due")throw new Error("Only an unapproved subscription can be approved");
  if(!index.exists||typeof index.data()?.adminUid!=="string")throw new Error("School admin invitation required");
  const member=await tx.get(firestore.doc("schools/"+schoolId+"/members/"+index.data().adminUid));
  if(!member.exists||member.data()?.active!==true||member.data()?.role!=="school_admin")
   throw new Error("Active school admin required");
  tx.update(schoolRef,{subscriptionStatus:"free",subscriptionApprovedAt:approvedAt,subscriptionApprovedBy:actor.uid});
  tx.create(auditRef,{action:"school_free_subscription_approved",schoolId,actorUid:actor.uid,approvedAt});
 });
 return Object.freeze({schoolId,subscriptionStatus:"free"});
}
