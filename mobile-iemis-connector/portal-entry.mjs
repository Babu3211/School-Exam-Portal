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
 const alive=()=>!disposed&&root.isConnected&&authorized()&&session()===owner;
 let disposed=false,busy=false;
 const make=(tag,text='')=>{const el=d.createElement(tag);el.textContent=text;return el;};
 const section=make('section');section.className='panel';
 section.setAttribute('aria-label','Mobile IEMIS Connect');section.style.cssText='max-width:100%;min-width:0;overflow-wrap:anywhere;';
 const title=make('h3','IEMIS Connect — Mobile');
 const note=make('p','कक्षा, Term र विषय छानेर SMSS बाट सुरक्षित अङ्क वा हाजिरी सीधै Fetch गर्नुहोस्। यसका लागि IEMIS Login वा फाराम Read गर्नुपर्दैन। IEMIS वेबसाइट खोल्ने विकल्प छुट्टै हो।');
 note.className='hint';
 const status=make('p','SMSS Fetch उपलब्ध छ। IEMIS मा स्वतः Fill/Save अझै सक्रिय छैन।');status.className='notice';status.setAttribute('role','status');
 section.append(title,note);if(useMobileWorkspace(env,true)){const build=make('p','Mobile Preview · v1.7.0 / M11');build.className='hint';section.append(build);}
 let open;
 if(cap.kind==='native-browser'){
  open=make('button','Open Official IEMIS (Optional)');open.type='button';open.className='btn';open.style.minHeight='44px';
  open.onclick=async()=>{if(!alive()||busy)return;busy=true;open.disabled=true;try{await cap.open();if(alive())status.textContent='IEMIS Browser खोलियो। Login आफैँ गर्नुहोस्। प्रत्यक्ष Fill/Save अझै बन्द छ।';}catch{if(alive())status.textContent='IEMIS Browser खोल्न सकिएन।';}finally{busy=false;if(alive())open.disabled=false;}};
 }else{
  open=make('a','Open Official IEMIS (Optional)');open.href=IEMIS_URL;open.target='_blank';open.rel='noopener noreferrer';open.className='btn';open.style.cssText='min-height:44px;display:inline-flex;align-items:center;text-decoration:none;max-width:100%;box-sizing:border-box;';open.addEventListener('click',e=>{if(!alive())e.preventDefault();});
 }
 section.append(open,status);root.prepend(section);
 const cleanup=()=>{if(disposed)return;disposed=true;open.onclick=null;section.remove();};
 return cleanup;
}
