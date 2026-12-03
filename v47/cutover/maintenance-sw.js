// Temporary V46 maintenance worker. No cache deletion or background sync.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==self.location.origin)return;
 if(r.mode==='navigate'){
  e.respondWith(fetch(new URL('/maintenance.html',self.location.origin),{cache:'no-store',redirect:'error'}).catch(()=>new Response('SMSS Exam Portal: Version update in progress. Please reconnect to the internet.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})));
 }else e.respondWith(fetch(r,{cache:'no-store'}));
});
