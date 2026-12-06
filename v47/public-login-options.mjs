// Native entry points on the existing V47 login screen. No external form.
import {mountRegistration} from './native-school-registration.mjs';
// A deployment must include the demo mount AND explicitly reviewed release flags.
export const PUBLIC_LOGIN_RELEASE=Object.freeze({demoReady:false,registrationReady:false,reviewReady:false});
export function resolvePublicLoginOptions({release=PUBLIC_LOGIN_RELEASE,href}={}){
 const base=new URL(href),isDemo=base.pathname.startsWith('/demo/');
 const demo=release.demoReady===true&&!isDemo&&base.protocol==='https:'?new URL('./demo/index.html',base).href:null;
 return Object.freeze({demo,registration:!isDemo,registrationReady:!isDemo&&release.registrationReady===true});
}
export function mountPublicLoginOptions({doc,win,release=PUBLIC_LOGIN_RELEASE}){
 const demo=doc.getElementById('tryFreeDemo'),register=doc.getElementById('schoolRegistration'),status=doc.getElementById('publicLoginStatus'),panel=doc.getElementById('nativeRegistrationPanel'),close=doc.getElementById('registrationClose');
 if(!demo||!register||!status||!panel||!close)return;
 const options=resolvePublicLoginOptions({release,href:win.location.href});
 demo.disabled=!options.demo;register.disabled=!options.registration;register.setAttribute('aria-expanded','false');register.setAttribute('aria-controls',panel.id);
 if(options.demo)demo.onclick=()=>win.location.assign(options.demo);
 register.onclick=()=>{if(!options.registration)return;panel.hidden=!panel.hidden;register.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden)panel.querySelector('input')?.focus()};
 close.onclick=()=>{panel.hidden=true;register.setAttribute('aria-expanded','false');register.focus()};
 mountRegistration({doc,enabled:options.registrationReady});
 status.textContent=options.demo?'':'Demo सुविधा प्रमाणीकरणपछि खुल्नेछ।';
 status.hidden=!!options.demo;
 if(!options.registration){register.hidden=true;panel.hidden=true}
}
if(typeof window!=='undefined'&&typeof document!=='undefined')mountPublicLoginOptions({doc:document,win:window});
