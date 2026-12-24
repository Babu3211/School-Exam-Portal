// One menu click already reads the school and the signed-in member from the server. The page that
// opens asks for the same two records again before it shows anything; it gets the answer of that
// click instead of waiting for (and paying for) two more server reads.
// Only for a few seconds, only a set number of times, and never after the page starts to write.
// Firestore Rules still decide every read and write.
const WRITES=['setDoc','updateDoc','deleteDoc','addDoc','runTransaction','writeBatch'];
export function createVerifiedReads({api,now=Date.now,lifeMs=5000,onWrite=()=>{}}){
 let granted=new Map();
 const clear=()=>{granted=new Map()};
 const read=ref=>{
  const entry=granted.get(ref?.path);
  if(!entry)return api.getDocFromServer(ref);
  if(now()>=entry.until||entry.uses<1){granted.delete(ref.path);return api.getDocFromServer(ref)}
  entry.uses-=1;return Promise.resolve(entry.snapshot);
 };
 const shared={...api,getDocFromServer:read};
 for(const name of WRITES)if(typeof api[name]==='function')shared[name]=(...args)=>{clear();onWrite();return api[name](...args)};
 return {api:shared,clear,
  // snapshots: [snapshot,uses] pairs read by the click that was just verified.
  grant(snapshots){clear();const until=now()+lifeMs;for(const [snapshot,uses] of snapshots)if(snapshot?.ref?.path)granted.set(snapshot.ref.path,{snapshot,uses,until})}};
}
