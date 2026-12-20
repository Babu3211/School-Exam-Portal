// SMSS V45 user activity. Admin-only reporting; user-owned presence and event writes.
// Presence is approximate: heartbeat every 4 minutes, stale sessions expire after 10 minutes.
// Spark read budget: each heartbeat costs Rules lookups, so it is kept infrequent.
import {collection,doc,getDoc,getDocs,setDoc,addDoc,serverTimestamp,query,orderBy,limit,startAfter,where} from "https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js";
const ADMIN_UID="K6uSLmqg0vWCtCuzwtxKzFpQMu62";
const sessionId=crypto.randomUUID();
let heartbeat=null,trackedUid=null,trackedUser=null,renderCache=null;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const activeWithin=(value,ms)=>value?.toMillis&&Date.now()-value.toMillis()<ms;
export function initUserActivity({auth,db}){
 async function writeEvent(type,user){
  if(!user)return;
  try{await addDoc(collection(db,"user_activity"),{uid:user.uid,type,sessionId,at:serverTimestamp()});}
  catch(err){console.warn("Activity event unavailable:",err.code||err.message);}
 }
 async function presence(user,online){
  if(!user)return;
  try{await setDoc(doc(db,"user_presence",sessionId),{uid:user.uid,online,updatedAt:serverTimestamp()});}
  catch(err){console.warn("Presence update unavailable:",err.code||err.message);}
 }
 async function authorized(user){
  if(user.uid===ADMIN_UID)return true;
  const role=await getDoc(doc(db,"user_roles",user.uid));
  return role.exists()&&role.data().active===true;
 }
 async function start(user){
  if(!user||trackedUid===user.uid)return;
  if(!await authorized(user)||auth.currentUser?.uid!==user.uid)return;
  trackedUid=user.uid;trackedUser=user;
  await presence(user,true);
  // An auth change may happen while the Firestore write is pending.
  if(trackedUid!==user.uid||auth.currentUser?.uid!==user.uid)return;
  heartbeat=setInterval(()=>{if(auth.currentUser?.uid===user.uid)void presence(user,true);},240000);
 }
 async function stop(user){
  if(heartbeat)clearInterval(heartbeat);
  heartbeat=null;trackedUid=null;trackedUser=null;
  if(user)await presence(user,false);
 }
 async function onAuth(user){
  if(!user){const previous=trackedUser;if(heartbeat)clearInterval(heartbeat);heartbeat=null;trackedUid=null;trackedUser=null;if(previous)void presence(previous,false);return;}
  try{await start(user);}catch(err){console.warn("Activity initialization unavailable:",err.code||err.message);}
 }
 // Called only after the app has validated a role, not on an unsuccessful login.
 async function login(user){await start(user);await writeEvent("login",user);}
 async function logout(user){await writeEvent("logout",user);await stop(user);}
 async function render(){
  const host=document.getElementById("smssUserActivity");
  if(!host||auth.currentUser?.uid!==ADMIN_UID)return;
  // Spark read budget: reuse the last report for 3 minutes in this page session.
  if(renderCache&&renderCache.uid===auth.currentUser.uid&&Date.now()-renderCache.at<180000){host.innerHTML=renderCache.html;return;}
  host.innerHTML='<p>Loading user activity…</p>';
  try{
   const [roles,presenceDocs,events]=await Promise.all([
    getDocs(collection(db,"user_roles")),
    getDocs(query(collection(db,"user_presence"),where("updatedAt",">=",new Date(Date.now()-3*24*60*60*1000)))),
    getDocs(query(collection(db,"user_activity"),orderBy("at","desc"),limit(150)))
   ]);
   const users=roles.docs.map(x=>({uid:x.id,...x.data()}));
   const known=new Map(users.map(x=>[x.uid,x]));
   const sessions=presenceDocs.docs.map(x=>x.data());
   const eligible=new Set(users.filter(x=>x.active===true).map(x=>x.uid));
   eligible.add(ADMIN_UID);
   const online=new Set(sessions.filter(x=>x.online===true&&activeWithin(x.updatedAt,600000)&&eligible.has(x.uid)).map(x=>x.uid));
   const lastSeen=new Map();
   for(const s of sessions){const ms=s.updatedAt?.toMillis?.()||0;if(ms>(lastSeen.get(s.uid)||0))lastSeen.set(s.uid,ms);}
   const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kathmandu",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
   const day=ts=>ts?.toDate?new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Kathmandu",year:"numeric",month:"2-digit",day:"2-digit"}).format(ts.toDate()):"";
   const activity=events.docs.map(x=>x.data());
   // Count today across all pages, while retaining only 150 history rows.
   const todayEvents=[...activity];
   let page=events;
   while(page.size===150 && page.docs.some(x=>day(x.data().at)===today)){
    const next=await getDocs(query(collection(db,"user_activity"),orderBy("at","desc"),startAfter(page.docs[page.docs.length-1]),limit(150)));
    if(next.empty)break;
    todayEvents.push(...next.docs.map(x=>x.data()));
    page=next;
   }
   const logins=new Set(todayEvents.filter(x=>x.type==="login"&&day(x.at)===today).map(x=>x.uid));
   const total=users.length+Number(!known.has(ADMIN_UID));
   const active=users.filter(x=>x.active===true).length+Number(!known.has(ADMIN_UID));
   const cards=[["Total Users",total],["Active Accounts",active],["Online (approx.)",online.size],["Offline Accounts",Math.max(0,active-online.size)],["Today's Logins",logins.size]];
   const roster=[...users];
   if(!known.has(ADMIN_UID))roster.push({uid:ADMIN_UID,displayName:"Admin",active:true});
   const rosterRows=roster.filter(u=>u.active===true)
    .sort((a,b)=>Number(online.has(b.uid))-Number(online.has(a.uid))||String(a.displayName||a.email||a.uid).localeCompare(String(b.displayName||b.email||b.uid)))
    .map(u=>{
     const name=u.displayName||u.email||(u.uid===ADMIN_UID?"Admin":u.uid);
     const seen=lastSeen.get(u.uid);
     const time=seen?new Date(seen).toLocaleString("en-GB",{timeZone:"Asia/Kathmandu"}):"Not recorded";
     return '<tr><td>'+esc(name)+'</td><td>'+(online.has(u.uid)?"Online":"Offline")+'</td><td>'+esc(time)+'</td></tr>';
    }).join("");
   host.innerHTML='<h3 style="margin:0 0 10px">User Activity (Admin Only)</h3><div class="grid stats">'+cards.map(([k,v])=>'<div class="card"><div class="statlabel">'+k+'</div><div class="num">'+v+'</div></div>').join("")+'</div><details open><summary style="cursor:pointer;font-weight:700">User Online / Offline Status</summary><div class="tablewrap"><table><thead><tr><th>User</th><th>Status</th><th>Last Seen (Nepal)</th></tr></thead><tbody>'+rosterRows+'</tbody></table></div></details><details><summary style="cursor:pointer;font-weight:700">Recent Login / Logout History</summary><div class="tablewrap"><table><thead><tr><th>User</th><th>Event</th><th>Time (Nepal)</th></tr></thead><tbody>'+activity.slice(0,50).map(e=>{const u=known.get(e.uid);const name=u?.displayName||u?.email||(e.uid===ADMIN_UID?"Admin":"User");const time=e.at?.toDate?.().toLocaleString("en-GB",{timeZone:"Asia/Kathmandu"})||"Pending";return '<tr><td>'+esc(name)+'</td><td>'+esc(e.type)+'</td><td>'+esc(time)+'</td></tr>';}).join("")+'</tbody></table></div></details><p class="hint">Online is estimated from recent heartbeats. Login counts include recorded events only.</p>';
   renderCache={uid:auth.currentUser?.uid,at:Date.now(),html:host.innerHTML};
  }catch(err){host.textContent="User activity unavailable: "+(err.code||"Check permissions/network");}
 }
 return {login,logout,onAuth,render};
}
