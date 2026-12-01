// A release owner must explicitly activate a validated, published APK and live portal.
// No student data, auth or Firebase SDK is used here.
export const PORTAL='https://smss-exam-portal-v47.web.app/';
export function validatePolicy(p){
 if(!p||p.schema!==1||p.active!==true||p.productionVerified!==true||p.deviceUpgradeVerified!==true)return null;
 if(p.portal!==PORTAL||!Number.isSafeInteger(p.versionCode)||p.versionCode<470001||p.versionCode>2100000000)return null;
 if(typeof p.apk!=='string'||!/^https:\/\/github\.com\/Babu3211\/School-Exam-Portal\/releases\/download\/v47-android-[0-9]+\/SMSS-Exam-Portal-V47\.apk$/.test(p.apk))return null;
 if(p.apk.split('/').at(-2)!=='v47-android-'+p.versionCode)return null;
 if(typeof p.sha256!=='string'||!/^[a-f0-9]{64}$/.test(p.sha256))return null;
 return Object.freeze({apk:p.apk,portal:PORTAL,versionCode:p.versionCode,sha256:p.sha256});
}
