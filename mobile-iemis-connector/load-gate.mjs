// Fail-closed guard for native observations. This does not observe the live
// page itself: the platform adapter must supply independently observed Load
// events, completed grid revision and navigation, not user-entered claims.
import {ORIGINS} from './preview.mjs';
const keys=['schoolCode','year','className','term','section','nativeExamTerm'];
function scope(c){
 if(!c||keys.slice(0,5).some(k=>typeof c[k]!=='string'||!c[k].trim())||
 !/^\d{5,20}$/.test(c.schoolCode)||c.year!=='2083')throw Error('विद्यालय/वर्ष/फाराम प्रमाणित भएन।');
 return JSON.stringify(keys.map(k=>c[k]??''));
}
function checked(s){
 if(!s||s.loginPage!==false||s.ready!==true||s.loading!==false||
 typeof s.sessionId!=='string'||!s.sessionId||
 !Number.isSafeInteger(s.generation)||s.generation<0||
 !Number.isSafeInteger(s.gridRevision)||s.gridRevision<0)throw Error('Verified form required');
 const u=new URL(s.url);
 if(u.origin!==ORIGINS.iemis||u.username||u.password)throw Error('Official IEMIS origin required');
 return {sessionId:s.sessionId,generation:s.generation,gridRevision:s.gridRevision,route:u.pathname+u.search+u.hash,context:scope(s.context),value:structuredClone(s.context)};
}
const samePage=(a,b)=>a.sessionId===b.sessionId&&a.generation===b.generation&&a.route===b.route;
const same=(a,b)=>samePage(a,b)&&a.context===b.context&&a.gridRevision===b.gridRevision;
export function createLoadGate(){
 let started=null,loaded=null;
 function clear(){started=null;loaded=null;}
 function begin(observedBeforeLoad){clear();started=checked(observedBeforeLoad);}
 function complete(observedAfterLoad){
  const before=started;clear();
  const after=checked(observedAfterLoad);
  if(!before||!samePage(before,after)||before.context!==after.context||after.gridRevision<=before.gridRevision)
   throw Error('Load पूरा भएको प्रमाणित भएन।');
  loaded=after;
 }
 function observation(current){
  try{
   const now=checked(current);
   if(!loaded||!same(now,loaded))throw Error('फाराम परिवर्तन भयो। फेरि Load गर्नुहोस्।');
   return {loadConfirmed:true,route:now.route,context:now.value};
  }catch(e){clear();throw e;}
 }
 return Object.freeze({begin,complete,observation,clear});
}
