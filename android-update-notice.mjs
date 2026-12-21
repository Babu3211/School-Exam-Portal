// Android-only update notice. Disabled until an independently approved signed
// release is published. Never link an Actions artifact or QA build.
const origin='https://exam-portal-smss-95016.web.app';
const importerRelease='https://github.com/Babu3211/School-Exam-Portal/releases/download/v46-mobile-v1.0.133/SMSS-IEMIS-Importer-V1.0.133.apk';
const releasePattern=/^https:\/\/github\.com\/Babu3211\/School-Exam-Portal\/releases\/download\/android-v\d+\.\d+\.\d+\/SMSS-Exam-Portal\.apk$/;
export function decideAndroidUpdate({origin:actualOrigin,platform,native,installedVersion,legacyVerified=false,manifest}){
 if(actualOrigin!==origin||native!==true||platform!=='android'||manifest?.enabled!==true||manifest.packageId!=='com.smss.examportal'||manifest.channel!=='official'||!Number.isSafeInteger(manifest.versionCode)||manifest.versionCode<1||typeof manifest.downloadUrl!=='string'||!(releasePattern.test(manifest.downloadUrl)||(manifest.downloadUrl===importerRelease&&manifest.versionCode===10133)))return null;
 // Old Capacitor wrappers may expose no app version; never pretend to know it.
 // An explicit legacy gate is allowed only after verifying that the old
 // wrapper lacks the App version API. Unknown devices otherwise receive no
 // prompt; only an explicitly enabled legacy manifest can force-update them.
 const known=Number.isSafeInteger(installedVersion)&&installedVersion>0;
 if(known?installedVersion>=manifest.versionCode:!(legacyVerified===true&&manifest.allowVerifiedLegacy===true))return null;
 const verifiedLegacy=legacyVerified===true&&manifest.allowVerifiedLegacy===true;
 return {url:manifest.downloadUrl,versionCode:manifest.versionCode,required:manifest.required===true&&(known||verifiedLegacy)};
}
export async function checkAndroidUpdate(env=window){
 if(env.location?.origin!==origin)return null;
 const cap=env.Capacitor;
 if(cap?.isNativePlatform?.()!==true||cap.getPlatform?.()!=='android')return null;
 let installedVersion=null;
 try{
  const info=await cap.Plugins?.App?.getInfo?.();
  if(info?.id==='com.smss.examportal'&&/^\d+$/.test(String(info.build)))installedVersion=Number(info.build);
 }catch{}
 // No generic user-agent guessing. Legacy detection must be verified and
 // deliberately enabled; a native QA connector must never be offered an update.
 const legacyVerified=installedVersion===null&&typeof cap.isPluginAvailable==='function'&&cap.isPluginAvailable('App')===false&&cap.isPluginAvailable('SmssIemisBrowser')===false;
 try{
  const res=await env.fetch('./android-update.json',{cache:'no-store',credentials:'same-origin',redirect:'error'});
  if(!res.ok)return null;
  const manifest=await res.json();
  const update=decideAndroidUpdate({origin:env.location.origin,platform:'android',native:true,installedVersion,legacyVerified,manifest});
  if(!update||env.document.getElementById('smssAndroidUpdateNotice'))return update;
  const d=env.document,dialog=d.createElement('dialog');dialog.id='smssAndroidUpdateNotice';
  dialog.style.cssText='width:min(92vw,420px);padding:22px;border:1px solid #bdd4ee;border-radius:16px;color:#17395f;box-sizing:border-box;font-family:Arial,sans-serif';
  const make=(tag,txt)=>{const e=d.createElement(tag);e.textContent=txt;return e;};
  const title=make('h2','SMSS Exam Portal — Update Available');
  const message=make('p','नयाँ आधिकारिक APK उपलब्ध छ। Update Now थिचेर डाउनलोड गर्नुहोस् र Android ले देखाउने Install/Update स्वीकार गर्नुहोस्। पुरानो App नहटाउनुहोस्।');
  const link=make('a','Update Now');link.href=update.url;link.target='_blank';link.rel='noopener noreferrer';link.style.cssText='display:block;text-align:center;background:#1769d2;color:white;padding:14px;border-radius:9px;text-decoration:none;font-weight:bold';
  dialog.append(title,message,link);
  if(!update.required){const close=make('button','Later');close.type='button';close.style.cssText='width:100%;margin-top:10px;padding:12px';close.onclick=()=>dialog.close();dialog.append(close);}
  else dialog.addEventListener('cancel',e=>e.preventDefault());
  d.body.append(dialog);dialog.showModal();
  return update;
 }catch{return null;} // Offline or failed manifest must not block school work.
}
