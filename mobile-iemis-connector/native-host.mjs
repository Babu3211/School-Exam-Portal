// Trusted native transport adapter. This is not a browser-global bridge.
// The app owns both WebViews and supplies top-level navigation observations
// independently of JavaScript returned by either remote page.
import {ORIGINS} from './preview.mjs';
const fail=m=>{throw Error(m);};
export const MAX_RESPONSE=8*1024*1024;
export function allowedNavigation(site,url){
 if(!Object.hasOwn(ORIGINS,site)||typeof url!=='string')return false;
 try{const u=new URL(url);return u.protocol==='https:'&&u.origin===ORIGINS[site]&&!u.username&&!u.password;}catch{return false;}
}
const samePage=(a,b)=>!!a&&!!b&&a.generation===b.generation&&a.url===b.url&&a.ready===true&&b.ready===true;
function checkedPage(site,page){
 if(!page||page.ready!==true||!Number.isSafeInteger(page.generation)||page.generation<0||!allowedNavigation(site,page.url))fail('सही वेबसाइटको फाराम तयार छैन।');
 return page;
}
function bounded(value){
 const s=JSON.stringify(value);
 if(typeof s!=='string'||new TextEncoder().encode(s).length>MAX_RESPONSE)fail('Mobile Connector response limit exceeded.');
 return JSON.parse(s);
}
// Transport is implemented by the native shell, not by a remote webpage.
// inspect(site) returns {url,generation,ready}; generation changes on every
// top-level navigation, including reload. assertSession returns verified
// admin/session state; remote page supplied origin is never accepted.
export function createNativeHost(transport){
 for(const method of ['inspect','open','assertSession','verifySchool','readIemisGrid','readPortalSaved'])if(typeof transport?.[method]!=='function')fail('Native transport missing '+method);
 let epoch=0,active=true;
 const clear=()=>{epoch++;};
 const suspend=()=>{active=false;clear();};
 const resume=()=>{active=true;clear();};
 async function snapshots(){
  if(!active)fail('App session रोकिएको छ।');
  const e=epoch;
  const [portal,iemis]=await Promise.all(['portal','iemis'].map(async site=>checkedPage(site,await transport.inspect(site))));
  if(!active||e!==epoch)fail('App session परिवर्तन भयो।');
  return {epoch:e,portal,iemis};
 }
 async function confirm(before){
  const after=await snapshots();
  if(before.epoch!==after.epoch||!samePage(before.portal,after.portal)||!samePage(before.iemis,after.iemis))fail('Browser वा Login परिवर्तन भयो।');
 }
 async function verified(before){
  const session=await transport.assertSession();
  await confirm(before);
  if(!session||session.admin!==true||session.active!==true||typeof session.id!=='string'||!session.id||!/^\d{5,20}$/.test(session.schoolCode||''))fail('प्रमाणित Admin र विद्यालय Login आवश्यक छ।');
  return {id:JSON.stringify([session.id,before.epoch,before.portal.generation,before.iemis.generation]),admin:true,active:true,schoolCode:session.schoolCode};
 }
 async function read(site,operation){
  const before=await snapshots(),session=await verified(before);
  const result=bounded(await operation());
  await confirm(before);
  const after=await verified(before);
  if(after.id!==session.id||after.schoolCode!==session.schoolCode)fail('Login वा विद्यालय परिवर्तन भयो।');
  return {origin:ORIGINS[site],result};
 }
 return Object.freeze({
  clear,suspend,resume,
  async openIemis(){if(!active)fail('App session रोकिएको छ।');clear();await transport.open('iemis',ORIGINS.iemis+'/');},
  async session(){return verified(await snapshots());},
  async verifyScope(context){
   const before=await snapshots(),session=await verified(before);
   if(!context||context.schoolCode!==session.schoolCode||context.year!=='2083')return false;
   const ok=await transport.verifySchool(bounded(context));
   await confirm(before);
   const after=await verified(before);
   return ok===true&&after.id===session.id&&after.schoolCode===session.schoolCode;
  },
  async readIemis(){const r=await read('iemis',()=>transport.readIemisGrid());return {origin:r.origin,grid:r.result};},
  async readSaved(request){const r=await read('portal',()=>transport.readPortalSaved(bounded(request)));return {origin:r.origin,data:r.result};}
 });
}
