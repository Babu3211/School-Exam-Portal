// Login entry points only; the reviewed release must enable each independently.
// Never direct an unverified demo login into the real school's Firebase.
export const PUBLIC_LOGIN_RELEASE=Object.freeze({
 demoReady:false,
 registrationReady:false,
 registrationUrl:''
});
const registrationHost='docs.google.com';
export function resolvePublicLoginOptions({release=PUBLIC_LOGIN_RELEASE,href}={}){
 const base=new URL(href);
 const demo=release.demoReady===true&&base.protocol==='https:'?new URL('./demo/index.html',base).href:null;
 let registration=null;
 if(release.registrationReady===true&&typeof release.registrationUrl==='string'){
  try{const u=new URL(release.registrationUrl);if(u.protocol==='https:'&&u.hostname===registrationHost&&!u.username&&!u.password&&!u.port&&/^\/forms\/d\/(?:e\/)?[A-Za-z0-9_-]+\/viewform$/.test(u.pathname))registration=u.href}catch{}
 }
 return Object.freeze({demo,registration});
}
export function mountPublicLoginOptions({doc,win,release=PUBLIC_LOGIN_RELEASE}){
 const demo=doc.getElementById('tryFreeDemo'),register=doc.getElementById('schoolRegistration'),status=doc.getElementById('publicLoginStatus');
 if(!demo||!register||!status)return;
 const options=resolvePublicLoginOptions({release,href:win.location.href});
 demo.disabled=!options.demo;register.disabled=!options.registration;
 if(options.demo)demo.onclick=()=>win.location.assign(options.demo);
 if(options.registration)register.onclick=()=>win.location.assign(options.registration);
 status.textContent=options.demo&&options.registration?'': 'Demo र विद्यालय दर्ता सुविधा प्रमाणीकरणपछि खुल्नेछन्।';
 status.hidden=options.demo&&options.registration;
}
if(typeof window!=='undefined'&&typeof document!=='undefined')mountPublicLoginOptions({doc:document,win:window});
