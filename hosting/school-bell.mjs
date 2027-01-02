// Bell-only endpoints. Existing records/rules are not changed. A new, private
// school-scoped document is accessed only through this narrowly authorized API.
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {fail} from './values.mjs';
import {newBellSchedule,validateBellSchedule,validateBellCommand,isVoice,VOICE_PACK_VERSION} from '../v47/school-bell-contract.mjs';
const digest = token => createHash('sha256').update(token).digest('hex');
const schoolId = x => {if(typeof x!=='string'||!/^\d{5,20}$/.test(x))throw fail('invalid-argument','Invalid school ID');return x};
const authorized = (school,member,sid,uid) => school?.id===sid&&school.active===true&&member?.active===true&&member.uid===uid&&member.schoolId===sid&&member.role==='school_admin';
const forbidden=()=>fail('permission-denied','School Admin or paired Bell Service only.');
const packVersion=x=>x===1||x===VOICE_PACK_VERSION?x:0;
const blank=()=>({revision:0,schedule:newBellSchedule(),deviceHash:null,lastSeen:0,appliedRevision:null,paused:false,voicePack:0,command:null,ack:null});
const validated=(check,value)=>{try{return check(value)}catch(e){throw fail('invalid-argument',e.message)}};
export function createSchoolBell({storage,now=Date.now,random=()=>randomBytes(32).toString('hex')}){
 const path=sid=>'schools/'+sid+'/school_bell_private/controller';
 const view=(d,t)=>({revision:d.revision,schedule:d.schedule,paired:!!d.deviceHash,lastSeen:d.lastSeen||null,online:!!d.lastSeen&&t-d.lastSeen<45000,appliedRevision:d.appliedRevision,paused:d.paused===true,voicePack:packVersion(d.voicePack),command:d.command,ack:d.ack});
 const admin=fn=>async ({body,user})=>{
  const sid=schoolId(body.schoolId),account=await user(),uid=account?.uid;
  if(typeof uid!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(uid))throw forbidden();
  return storage.transaction(false,async tx=>{
   const sch='schools/'+sid,mem=sch+'/members/'+uid,p=path(sid),docs=await tx.read([sch,mem,p]);
   if(!authorized(docs.get(sch)?.data,docs.get(mem)?.data,sid,uid))throw forbidden();
   const d=docs.get(p)?.data??blank(),t=now(),result=fn(d,body,t);
   if(result.write)await tx.write(new Map([[p,d]]));
   return {...view(d,t),...result.extra};
  });
 };
 const requireRevision=(d,b)=>{if(!Number.isInteger(b.revision)||b.revision!==d.revision)throw fail('aborted','Schedule changed. Refresh before saving.')};
 return {
  'bell:get':admin(()=>({})),
  'bell:save':admin((d,b)=>{requireRevision(d,b);d.schedule=validated(validateBellSchedule,b.schedule);d.revision++;return {write:true}}),
  'bell:pair':admin((d,b)=>{requireRevision(d,b);const token=random();d.deviceHash=digest(token);d.lastSeen=0;d.appliedRevision=null;d.paused=false;d.voicePack=0;d.command=null;d.ack=null;d.revision++;return {write:true,extra:{pairingCode:token}}}),
  'bell:revoke':admin((d,b)=>{requireRevision(d,b);d.deviceHash=null;d.lastSeen=0;d.appliedRevision=null;d.paused=false;d.voicePack=0;d.command=null;d.ack=null;d.schedule={...d.schedule,enabled:false};d.revision++;return {write:true}}),
  'bell:command':admin((d,b,t)=>{
   if(!d.deviceHash||!d.lastSeen||t-d.lastSeen>=45000)throw fail('unavailable','Bell Service is not connected. Manual commands require an online player.');
   const command=validated(validateBellCommand,b.command);
   if(command.kind==='ring'&&isVoice(command.sound)&&!packVersion(d.voicePack))throw fail('unavailable','Update Windows Bell Service to use spoken announcements.');
   if(command.kind==='ring'&&d.paused===true)throw fail('unavailable','Windows player is paused locally. Resume it on the school PC.');
   // One pending command; Stop may supersede a Ring. Never queue expired rings.
   if(command.kind==='ring'&&d.command?.expiresAt>t&&d.ack?.id!==d.command.id)throw fail('aborted','A command is pending. Wait or press Stop.');
   d.command={...command,id:random(),expiresAt:t+25000};d.ack=null;return {write:true};
  }),
  'bell:poll':async ({body})=>{
   const sid=schoolId(body.schoolId),token=body.deviceToken;
   if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw forbidden();
   return storage.transaction(false,async tx=>{
    const sch='schools/'+sid,p=path(sid),docs=await tx.read([sch,p]),school=docs.get(sch)?.data,d=docs.get(p)?.data;
    if(school?.id!==sid||school.active!==true||!d?.deviceHash||!timingSafeEqual(Buffer.from(d.deviceHash,'hex'),Buffer.from(digest(token),'hex')))throw forbidden();
    const t=now(),voicePack=packVersion(body.voicePack);
    // Older installed players receive compatible tones instead of unknown voice IDs.
    const playable=x=>voicePack||!x||!isVoice(x.sound)?x:{...x,sound:'classic'};
    const schedule=voicePack?d.schedule:{...d.schedule,entries:d.schedule.entries.map(playable)};
    if(body.probe===true)return {revision:d.revision,schedule,serverNow:t,command:null};let dirty=false;
    if(d.voicePack!==voicePack){d.voicePack=voicePack;dirty=true}
    if(typeof body.paused==='boolean'&&d.paused!==body.paused){d.paused=body.paused;dirty=true}
    if(t-d.lastSeen>=20000||!d.lastSeen){d.lastSeen=t;dirty=true}
    if(Number.isInteger(body.appliedRevision)&&body.appliedRevision>=0&&body.appliedRevision<=d.revision&&d.appliedRevision!==body.appliedRevision){d.appliedRevision=body.appliedRevision;dirty=true}
    if(body.ack&&d.command&&body.ack.id===d.command.id&&['started','stopped','failed','skipped'].includes(body.ack.status)&&d.ack?.id!==d.command.id){d.ack={id:d.command.id,status:body.ack.status,at:t};dirty=true}
    if(dirty)await tx.write(new Map([[p,d]]));
    return {revision:d.revision,schedule,serverNow:t,command:d.command?.expiresAt>t&&d.ack?.id!==d.command.id?playable(d.command):null};
   });
  }
 };
}
