// Single-portal mobile entry point. Browser launch only: never claims that
// an unverified WebView is an authenticated data connector.
export const IEMIS_URL='https://emis.cehrd.gov.np/';
export const PREVIEW_ORIGIN='https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app';
export function mobileCapability(env){
 const cap=env?.Capacitor;
 try{
  const platform=cap?.getPlatform?.();
  if(env?.location?.origin===PREVIEW_ORIGIN&&cap?.isNativePlatform?.()===true&&['android','ios'].includes(platform)&&cap.isPluginAvailable?.('SmssIemisBrowser')===true&&typeof cap.Plugins?.SmssIemisBrowser?.open==='function')return {kind:'native-browser',platform,open:()=>cap.Plugins.SmssIemisBrowser.open()};
 }catch{}
 const ua=env?.navigator?.userAgent||'';
 const mobile=/Android|iPhone|iPad|iPod/i.test(ua)||env?.navigator?.platform==='MacIntel'&&env.navigator.maxTouchPoints>1;
 return {kind:mobile?'mobile-web':'desktop'};
}
// Only the exact isolated preview may replace the desktop workspace.
// Desktop browsers and production keep their existing extension controls.
export function useMobileWorkspace(env,selected=false){return env?.location?.origin===PREVIEW_ORIGIN&&(selected||mobileCapability(env).kind!=='desktop');}
export function mountPortalMobileEntry(root,{authorized,session,env=root?.ownerDocument?.defaultView}){
 if(!root||!authorized())return ()=>{};
 const owner=session(),d=root.ownerDocument,cap=mobileCapability(env);
 root.setAttribute('data-smss-mobile-workspace','');
 const alive=()=>!disposed&&root.isConnected&&authorized()&&session()===owner;
 let disposed=false,busy=false;
 const make=(tag,text='')=>{const el=d.createElement(tag);el.textContent=text;return el;};
 const section=make('section');section.className='panel';
 section.setAttribute('aria-label','Mobile IEMIS Connect');section.style.cssText='display:grid;gap:8px;max-width:100%;min-width:0;overflow-wrap:anywhere;';
 const style=make('style',"[data-smss-mobile-workspace]{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:10px!important;padding:8px!important;min-width:0!important;max-width:100%!important;box-sizing:border-box!important;}\n[data-smss-mobile-workspace] *,[data-smss-mobile-workspace] *::before,[data-smss-mobile-workspace] *::after{box-sizing:border-box;}\n[data-smss-mobile-workspace]>.panel{min-width:0!important;max-width:100%!important;padding:12px!important;margin:0!important;border:1px solid #dbe6f2!important;border-radius:10px!important;box-shadow:none!important;background:#fff!important;gap:8px!important;}\n[data-smss-mobile-workspace] h3,[data-smss-mobile-workspace] h4{margin:0!important;color:#174d85!important;font-size:16px!important;line-height:1.4!important;}\n[data-smss-mobile-workspace] p{margin:0!important;font-size:13px!important;line-height:1.55!important;overflow-wrap:anywhere;}\n[data-smss-mobile-workspace] .notice{padding:8px!important;border-radius:8px!important;font-size:12px!important;}\n[data-smss-mobile-workspace] .btn{background:#5dade2!important;color:#173b5b!important;font-size:13px!important;font-weight:600!important;line-height:1.3!important;min-height:44px!important;padding:8px 10px!important;margin:0!important;border:1px solid #5dade2!important;border-radius:8px!important;white-space:normal!important;text-align:center!important;text-decoration:none!important;}\n[data-smss-mobile-workspace] .btn:not(:disabled):hover{background:#4fa3dc!important;}\n[data-smss-mobile-workspace] .btn:disabled{background:#cfe8f7!important;color:#536c82!important;border-color:#cfe8f7!important;opacity:1!important;cursor:not-allowed!important;}\n[data-smss-mobile-workspace] .btn:focus-visible,[data-smss-mobile-workspace] select:focus-visible,[data-smss-mobile-workspace] input:focus-visible,[data-smss-mobile-workspace] textarea:focus-visible{outline:2px solid #2581d1!important;outline-offset:2px;}\n[data-smss-mobile-workspace] .mobile-secondary{background:#d9edfc!important;color:#174d85!important;border-color:#b4d8f3!important;}\n[data-smss-mobile-workspace] .mobile-secondary:not(:disabled):hover{background:#c5e3f8!important;}\n[data-smss-mobile-workspace] .mobile-secondary:disabled{background:#cfe8f7!important;color:#536c82!important;border-color:#cfe8f7!important;}\n[data-smss-mobile-workspace] .mobile-field{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:4px!important;align-items:stretch!important;margin:0!important;padding:0!important;border:0!important;background:none!important;font-size:13px!important;font-weight:600!important;min-width:0!important;max-width:100%!important;}\n[data-smss-mobile-workspace] select,[data-smss-mobile-workspace] input:not([type=checkbox]),[data-smss-mobile-workspace] textarea{display:block;width:100%!important;min-width:0!important;max-width:100%!important;min-height:44px!important;border:1px solid #cbd9e8!important;border-radius:8px!important;background-color:#f9fbfe!important;color:#223b55!important;font-size:16px!important;padding:7px 8px!important;margin:0!important;}\n[data-smss-mobile-workspace] input[type=checkbox]{accent-color:#1769b8;width:18px;height:18px;min-height:18px!important;margin:0 6px 0 0!important;}\n[data-smss-mobile-workspace] fieldset{min-width:0!important;max-width:100%!important;margin:0!important;padding:8px!important;border:1px solid #dbe6f2!important;border-radius:8px!important;}\n[data-smss-mobile-workspace] fieldset label{display:flex!important;align-items:center!important;min-height:30px;font-size:13px!important;}\n[data-smss-mobile-workspace] .mobile-two{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px!important;min-width:0!important;}\n[data-smss-mobile-workspace] .mobile-review summary{cursor:pointer;color:#174d85;font-size:15px;font-weight:700;min-height:44px;display:flex;align-items:center;gap:8px;}\n[data-smss-mobile-workspace] .mobile-review summary::after{content:'+';margin-left:auto;font-size:19px;}\n[data-smss-mobile-workspace] .mobile-review[open] summary::after{content:'−';}\n[data-smss-mobile-workspace] .mobile-review-body{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;min-width:0;}\n[data-smss-mobile-workspace] .mobile-results{min-width:0!important;max-width:100%!important;overflow:auto!important;}\n[data-smss-mobile-workspace] .mobile-results table{min-width:420px!important;}\n[data-smss-mobile-workspace] [hidden]{display:none!important;}\n@media(max-width:340px){[data-smss-mobile-workspace] .mobile-two{grid-template-columns:minmax(0,1fr)!important;}}\n");section.append(style);
 const title=make('h3','IEMIS Connect — Mobile');
 const note=make('p','SMSS बाट अङ्क वा हाजिरी Fetch गर्न IEMIS Login वा फाराम Read गर्नुपर्दैन।');
 note.className='hint';
 const status=make('p','SMSS Fetch उपलब्ध छ। IEMIS मा स्वतः Fill/Save अझै सक्रिय छैन।');status.className='notice';status.setAttribute('role','status');
 section.append(title,note);if(useMobileWorkspace(env,true)){const build=make('p','Mobile Preview · v1.7.0 / M16');build.className='hint';section.append(build);}
 let open;
 if(cap.kind==='native-browser'){
  open=make('button','Open Official IEMIS (Optional)');open.type='button';open.className='btn';open.style.minHeight='44px';
  open.onclick=async()=>{if(!alive()||busy)return;busy=true;open.disabled=true;try{await cap.open();if(alive())status.textContent='IEMIS Browser खोलियो। Login आफैँ गर्नुहोस्। प्रत्यक्ष Fill/Save अझै बन्द छ।';}catch{if(alive())status.textContent='IEMIS Browser खोल्न सकिएन।';}finally{busy=false;if(alive())open.disabled=false;}};
 }else{
  open=make('a','Open Official IEMIS (Optional)');open.href=IEMIS_URL;open.target='_blank';open.rel='noopener noreferrer';open.className='btn';open.style.cssText='min-height:44px;display:inline-flex;align-items:center;text-decoration:none;max-width:100%;box-sizing:border-box;';open.addEventListener('click',e=>{if(!alive())e.preventDefault();});
 }
 open.classList.add('mobile-secondary');section.append(open,status);root.prepend(section);
 const cleanup=()=>{if(disposed)return;disposed=true;open.onclick=null;section.remove();root.removeAttribute('data-smss-mobile-workspace');};
 return cleanup;
}
