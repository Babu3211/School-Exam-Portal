// V47 login loading screen (same look as V46): shown only after the Login
// button is pressed, until the verified dashboard opens. It only observes the
// existing login flow (dashboard-console.mjs) and never changes it.
const STYLE=`
#smssLoginLoader{position:fixed;inset:0;z-index:2147483000;display:none;align-items:center;justify-content:center;padding:24px;background:radial-gradient(ellipse at 50% 38%,#fff 0,#f3f8ff 42%,#e6effb 100%);font-family:Roboto,Arial,"Noto Sans Devanagari",sans-serif;opacity:0;transition:opacity .35s ease}
#smssLoginLoader.show{display:flex}#smssLoginLoader.visible{opacity:1}
#smssLoginLoader .sll-box{width:100%;max-width:420px;text-align:center;transform:translateY(8px);transition:transform .45s ease}
#smssLoginLoader.visible .sll-box{transform:none}
#smssLoginLoader .sll-logo{width:132px;height:132px;margin:0 auto 26px;padding:7px;border-radius:30px;background:linear-gradient(145deg,#f6e3b4,#e8cf8f);box-shadow:0 14px 34px #12345b26,0 2px 6px #12345b1a}
#smssLoginLoader .sll-logo img{display:block;width:100%;height:100%;border-radius:24px;object-fit:cover;background:#fff}
#smssLoginLoader h2{margin:0;font-size:40px;line-height:1.15;font-weight:600;letter-spacing:-.5px;color:#12345b}
#smssLoginLoader h2 span{color:#d4a02f}
#smssLoginLoader .sll-sub{margin:10px 0 0;font-size:15px;color:#5d6b7c;letter-spacing:.2px}
#smssLoginLoader .sll-track{height:8px;margin:44px auto 0;max-width:360px;border-radius:99px;background:#dde5ef;overflow:hidden}
#smssLoginLoader .sll-bar{height:100%;width:0;border-radius:99px;background:linear-gradient(90deg,#1769d2,#d4a02f);transition:width .6s ease}
#smssLoginLoader .sll-status{margin:16px 0 0;font-size:14px;color:#55616f;min-height:20px}
@media(max-width:480px){#smssLoginLoader .sll-logo{width:112px;height:112px;border-radius:26px}#smssLoginLoader .sll-logo img{border-radius:20px}#smssLoginLoader h2{font-size:32px}#smssLoginLoader .sll-sub{font-size:13px}#smssLoginLoader .sll-track{margin-top:36px}}
@media(prefers-reduced-motion:reduce){#smssLoginLoader,#smssLoginLoader .sll-box,#smssLoginLoader .sll-bar{transition:none}}
@media print{#smssLoginLoader{display:none!important}}`;
const STEPS=[[18,'Checking your account...'],[42,'Verifying school and role...'],[66,'Checking students and classes...'],[84,'Loading school settings...']];

export function installLoginLoader(doc=document,{timeoutMs=25000}={}){
 const form=doc.getElementById('dashboardLoginForm');
 if(!form||doc.getElementById('smssLoginLoader'))return null;
 const style=doc.createElement('style');style.textContent=STYLE;doc.head.append(style);
 const loader=doc.createElement('div');
 loader.id='smssLoginLoader';loader.setAttribute('role','status');loader.setAttribute('aria-live','polite');loader.setAttribute('aria-hidden','true');
 loader.innerHTML='<div class="sll-box"><div class="sll-logo"><img src="./icon-192.png" alt="SMSS Exam Portal logo" width="118" height="118"></div><h2>SMSS <span>Exam Portal</span></h2><p class="sll-sub">Marks · Attendance · Results · Reports</p><div class="sll-track" aria-hidden="true"><div class="sll-bar"></div></div><p class="sll-status">Checking your account...</p></div>';
 doc.body.append(loader);
 const bar=loader.querySelector('.sll-bar'),status=loader.querySelector('.sll-status');
 const win=doc.defaultView;
 let timers=[],watch=null,active=false,sawBusy=false;
 const set=(pct,text)=>{bar.style.width=pct+'%';if(text)status.textContent=text;};
 const clear=()=>{timers.forEach(t=>win.clearTimeout(t));timers=[];if(watch){win.clearInterval(watch);watch=null;}};
 const hide=()=>{clear();active=false;loader.classList.remove('visible');loader.setAttribute('aria-hidden','true');win.setTimeout(()=>{if(!active)loader.classList.remove('show')},360);};
 const finish=()=>{clear();set(100,'Opening dashboard...');timers.push(win.setTimeout(hide,900));};
 const verified=()=>doc.body.classList.contains('verified-school');
 // A quick refusal can come and go between two looks of the timer below; the observer never misses it.
 if(win?.MutationObserver)new win.MutationObserver(()=>{if(active)sawBusy=true}).observe(form,{attributes:true,attributeFilter:['aria-busy']});
 form.addEventListener('submit',()=>{
  // The existing handler ignores a submit while busy or offline; so do we.
  if(active||verified()||form.querySelector('#dashboardLogin')?.disabled)return;
  active=true;clear();
  set(0,STEPS[0][1]);loader.classList.add('show');loader.setAttribute('aria-hidden','false');
  win.requestAnimationFrame(()=>win.requestAnimationFrame(()=>{loader.classList.add('visible');set(STEPS[0][0])}));
  STEPS.slice(1).forEach(([pct,text],i)=>timers.push(win.setTimeout(()=>{if(active)set(pct,text)},(i+1)*900)));
  const started=Date.now();sawBusy=false;
  watch=win.setInterval(()=>{
   if(verified()){finish();return;}
   const busy=form.getAttribute('aria-busy')==='true';
   if(busy)sawBusy=true;
   // Login failed (wrong credentials, inactive school/role or network error): back to the form at once.
   else if(sawBusy){hide();return;}
   if(Date.now()-started>timeoutMs)hide();
  },150);
 },true);
 return {element:loader,hide};
}

if(typeof document!=='undefined'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>installLoginLoader());
 else installLoginLoader();
}
