// Staged replacement for V46 SW only after owner-approved cutover.
// Do not delete caches or change V46 until then. Never serve cached academic pages.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==self.location.origin)return;
 if(r.mode==='navigate'){
  event.respondWith(fetch(new URL('./required-update.html',self.registration.scope),{cache:'no-store',redirect:'error'}).catch(()=>new Response('SMSS Exam Portal: Update requires an internet connection.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})));
 }else if(/\/(required-update\.mjs|update-policy\.(mjs|json))$/.test(u.pathname)){
  event.respondWith(fetch(r,{cache:'no-store'}));
 }
});
