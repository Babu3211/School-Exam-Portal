import {paymentFields} from './school-plans.mjs';
// Super Admin: requests from the public "विद्यालय दर्ता" page. The server decides who may see or approve them.
const LABELS=[['iemisCode','IEMIS Code'],['district','जिल्ला'],['localLevel','पालिका'],['ward','वडा'],['headTeacher','प्रधानाध्यापक'],['contactPerson','सम्पर्क व्यक्ति'],['mobile','मोबाइल'],['email','Email'],['students','विद्यार्थी'],['notes','थप कुरा']];
const WHY={'permission-denied':'Super Admin अनुमति चाहिन्छ।','failed-precondition':'यो आवेदनमा पहिले नै निर्णय भइसकेको छ। Refresh गर्नुहोस्।','aborted':'यो विद्यालय पहिले नै दर्ता छ वा विवरण बदलियो। Refresh गर्नुहोस्।'};
export function mountSchoolApplications({doc=document,win=window,token,isCurrent,onApproved=()=>{},onPending=()=>{}}){
 const $=id=>doc.getElementById(id),box=$('applications'),status=$('applicationsStatus'),done=$('applicationsDone');let busy=false,round=0;
 const make=(tag,text,parent)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;parent?.append(e);return e};
 const send=async(name,body)=>{const r=await win.fetch('/__smss/'+name,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await token()},body:JSON.stringify(body),cache:'no-store',credentials:'omit'}),v=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(Error('request'),{code:v?.error?.code});return v};
 const say=e=>{status.textContent=WHY[e?.code]??'काम पूरा भएन। Internet जाँचेर फेरि प्रयास गर्नुहोस्।'};
 function clear(){round++;box.replaceChildren();done.replaceChildren();status.textContent='';onPending(0)}
 function showResult(v){
  done.replaceChildren();make('p',v.schoolName+' (IEMIS '+v.iemisCode+') '+(v.paidUntil?v.paidUntil.slice(0,10)+' (A.D.) सम्मका लागि ':'')+'खुल्यो। '+(v.link?'Password राख्ने link '+v.email+' मा पठाइयो।':'यो Email को खाता पहिले नै छ, त्यसैले पुरानै password चल्छ।'),done);
  if(!v.link)return;make('p','Email नपुगे यो link सोही विद्यालयको Admin लाई मात्र पठाउनुहोस्। 7 दिनसम्म, एकपटक मात्र चल्छ।',done);
  const link=make('input',undefined,done);link.readOnly=true;link.value=v.link;link.id='applicationLink';link.setAttribute('aria-label','Password राख्ने link');
  const copy=make('button','Link Copy गर्नुहोस्',done);copy.type='button';copy.onclick=async()=>{try{await win.navigator.clipboard.writeText(v.link);copy.textContent='Copy भयो'}catch{link.focus();link.select()}};
 }
 async function decide(item,decision,question,extra={}){
  if(busy||!isCurrent()||(question&&!win.confirm(question)))return;busy=true;status.textContent='काम हुँदैछ…';
  try{const v=await send('school:decide',{iemisCode:item.iemisCode,decision,...extra});if(!isCurrent())return;await load();if(v.status==='approved'){showResult(v);onApproved()}else status.textContent=item.schoolName+' को आवेदन अस्वीकृत भयो।'}
  catch(e){if(isCurrent())say(e)}finally{busy=false}
 }
 async function load(){
  const mine=++round;status.textContent='आवेदन हेर्दैछ…';let v;try{v=await send('school:applications',{})}catch(e){if(mine===round&&isCurrent())say(e);return}
  if(mine!==round||!isCurrent())return;box.replaceChildren();done.replaceChildren();
  onPending(v.pending.length);status.textContent=v.pending.length?v.pending.length+' वटा नयाँ आवेदन':'नयाँ आवेदन छैन।';
  for(const item of v.pending){const card=make('article',undefined,box);card.className='application';make('h3',item.schoolName,card);const list=make('dl',undefined,card);for(const [k,label] of [['schoolName','विद्यालय'],...LABELS]){const both=[...new Set([item[k],item[k+'En']].filter(Boolean).map(String))];if(both.length&&(k!=='schoolName'||both.length>1)){make('dt',label,list);make('dd',both.join(' / '),list)}}
   const read=paymentFields(doc,card,'-new-'+item.iemisCode),yes=make('button','पैसा बुझेँ, Approve',card),no=make('button','Reject',card);yes.type=no.type='button';no.className='reject';
   yes.onclick=()=>{const p=read();if(!p){status.textContent='Approve गर्नुअघि बुझेको रकम लेख्नुहोस्।';return}void decide(item,'approve',item.schoolName+' (IEMIS '+item.iemisCode+') बाट रु. '+p.amount+' बुझेर 1 वर्षका लागि खोल्ने हो?\nAdmin Email: '+item.email,p)};no.onclick=()=>void decide(item,'reject',item.schoolName+' को आवेदन अस्वीकार गर्ने हो?')}
  if(v.invited.length){make('h3','Password राख्न बाँकी',box);for(const item of v.invited){const row=make('p',item.schoolName+' · '+item.email+' ',box),again=make('button','Link फेरि पठाउने',row);again.type='button';again.onclick=()=>void decide(item,'link')}}
 }
 $('refreshApplications').onclick=()=>{if(!busy&&isCurrent())void load()};
 return {load,clear};
}
