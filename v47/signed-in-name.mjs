// The name of the person who is logged in, for the greeting on Home. It is shown to that person only and gives no right.
import {verifiedMemberDisplayNames,memberDisplayNames} from './teacher-staff-link.mjs';
// school_settings/member_names, written by the School Admin's login: names = typed with "Add Name"; known = the names of the other
// accounts that only the School Admin can read (V46 role records), kept up to date for the greeting of those people.
export const OWN_NAMES='member_names';
export const cleanName=value=>typeof value==='string'?value.normalize('NFC').replace(/\s+/g,' ').trim().slice(0,100):'';
// An email address, or the part before its @, is never a name.
export const realName=(value,email='')=>{const name=cleanName(value),login=String(email??'').trim().toLowerCase(),same=name.toLowerCase();return !name||name.includes('@')||login&&(same===login||same===login.split('@')[0])?'':name};
export const firstLetter=name=>{const letters=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter('ne',{granularity:'grapheme'}).segment(name)].map(s=>s.segment):[...name];return (letters[0]??'').toUpperCase()};
// find(field,value): the Staff records with exactly that value. certain is false when only the login email was known.
export async function signedInName({member,user,readDocument,find}){
 const {uid,schoolId}=member,base='schools/'+schoolId+'/',quiet=promise=>promise.catch(()=>null);
 const email=typeof user?.email==='string'?user.email.trim():'';
 const given=realName(user?.displayName,email);if(given)return {name:given,certain:true};
 const [own,role,...linked]=await Promise.all([quiet(readDocument(base+'school_settings/'+OWN_NAMES)),member.role==='school_admin'?quiet(readDocument(base+'user_roles/'+uid)):null,...['authUid','uid','firebaseUid','userUid'].map(f=>quiet(find(f,uid)))]);
 const typed=own?.schoolId===schoolId?realName(own.names?.[uid]):'';if(typed)return {name:typed,certain:true};
 const one=docs=>[...new Map(docs.flat().filter(Boolean).map(d=>[d.id,d])).values()];
 const safe=work=>{try{return realName(work(),email)}catch{return ''}};
 const byUid=safe(()=>verifiedMemberDisplayNames(one(linked),schoolId).get(uid));if(byUid)return {name:byUid,certain:true};
 // A login brought from V46: its own role record names the Staff record.
 if(role){const staff=role.staffDocId?await quiet(readDocument(base+'staff/'+role.staffDocId)):null,name=safe(()=>memberDisplayNames(staff?[{...staff,id:role.staffDocId}]:[],[{...role,id:uid,email:''}],schoolId).get(uid));if(name)return {name,certain:true}}
 // Else the one Staff record that holds this login's own email address.
 if(email){
  const same=one(await Promise.all(['email','emailId'].map(f=>quiet(find(f,email)))));
  const name=same.length===1?safe(()=>memberDisplayNames(same,[{id:uid,schoolId,staffDocId:same[0].id}],schoolId).get(uid)):'';if(name)return {name,certain:true};
 }
 const known=own?.schoolId===schoolId?realName(own.known?.[uid],email):'';if(known)return {name:known,certain:true};
 return {name:'',certain:false};
}
// The names of all accounts of the school as the School Admin can read them; an account without a real name is left out.
export function knownNames({staff,roles,schoolId}){
 const emails=new Map(roles.map(r=>[r.id,r.email])),names=memberDisplayNames(staff,roles.map(r=>({...r,email:'',displayName:realName(r.displayName,r.email)})),schoolId);
 return Object.fromEntries([...names].map(([uid,name])=>[uid,realName(name,emails.get(uid))]).filter(([,name])=>name).sort(([a],[b])=>a<b?-1:1));
}
