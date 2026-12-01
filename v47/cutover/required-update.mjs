import {validatePolicy} from './update-policy.mjs';
const status=document.getElementById('status'),apk=document.getElementById('apk'),web=document.getElementById('web'),retry=document.getElementById('retry');
async function check(){
 apk.hidden=true;web.hidden=true;apk.removeAttribute('href');web.removeAttribute('href');retry.disabled=true;
 status.textContent='Update को उपलब्धता जाँच गर्दैछ…';
 try{
  const r=await fetch('./update-policy.json',{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('Policy unavailable');
  const p=validatePolicy(await r.json());
  if(!p)throw Error('Release not verified');
  apk.href=p.apk;web.href=p.portal;apk.hidden=false;web.hidden=false;
  status.textContent='V47 उपलब्ध छ। मोबाइलमा Update गरेर मात्र काम गर्नुहोस्।';
 }catch{status.textContent='प्रमाणित Update अहिले उपलब्ध छैन। पुनः जाँच गर्नुहोस्।';}
 finally{retry.disabled=false;}
}
retry.addEventListener('click',check);check();
