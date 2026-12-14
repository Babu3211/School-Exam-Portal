import {validatePolicy} from './update-policy.mjs';
const status=document.getElementById('status'),apk=document.getElementById('apk'),web=document.getElementById('web'),retry=document.getElementById('retry');
async function check(){
 apk.hidden=true;web.hidden=true;apk.removeAttribute('href');web.removeAttribute('href');retry.disabled=true;
 status.textContent='Update को उपलब्धता जाँच गर्दैछ…';
 try{
  const r=await fetch(new URL('./update-policy.json',import.meta.url),{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('Policy unavailable');
  const p=validatePolicy(await r.json());
  if(!p)throw Error('Release not verified');
  apk.href=p.apk;apk.hidden=false;
  // The legacy Capacitor APK exposes its Android bridge on this origin.
  // A regular Android browser or installed PWA can open the new web portal.
  const nativeAndroid=typeof window.androidBridge?.postMessage==='function'||window.Capacitor?.getPlatform?.()==='android'||/Android[^)]*;\s*wv\b/i.test(navigator.userAgent);
  if(nativeAndroid){
   status.textContent='V47 प्रयोग गर्न Android APK डाउनलोड गरी Install गर्नुहोस्।';
  }else{
   web.href=p.portal;web.hidden=false;
   status.textContent='V47 खोल्दैछ…';
   // Only a verified, exact-origin release policy can redirect browsers.
   // Replace history to avoid returning to the obsolete portal on Back.
   // The visible link is a fallback if navigation is blocked.
   window.location.replace(p.portal);
  }
 }catch{status.textContent='प्रमाणित Update अहिले उपलब्ध छैन। पुनः जाँच गर्नुहोस्।';}
 finally{retry.disabled=false;}
}
retry.addEventListener('click',check);check();
