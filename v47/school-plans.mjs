// Super Admin: each school's paid year. A school whose year is over is switched off by the server; a recorded payment switches it on for one more year.
const digits=v=>String(v??'').replace(/[०-९]/g,c=>c.charCodeAt(0)-0x966).replace(/,/g,'').trim();
export function paymentFields(doc,parent,idPart){
 const field=(label,id,mode)=>{const l=doc.createElement('label');l.textContent=label+' ';const i=doc.createElement('input');i.id=id+idPart;i.autocomplete='off';i.maxLength=mode?9:80;if(mode)i.inputMode='numeric';l.append(i);parent.append(l);return i};
 const amount=field('बुझेको रकम (रु.)','paidAmount',true),receipt=field('रसिद नं. वा कसरी तिर्‍यो (नभए पनि हुन्छ)','paidReceipt',false);
 return ()=>{const a=digits(amount.value);if(!/^\d{1,9}$/.test(a)||Number(a)<1){amount.focus();return null}return {amount:a,receipt:receipt.value.trim()}};
}
export function mountSchoolPlans({doc=document,win=window,token,isCurrent,onChanged=()=>{},onNeedsPayment=()=>{}}){
 const $=id=>doc.getElementById(id),box=$('plans'),status=$('plansStatus');let busy=false,round=0,known=null;
 const make=(tag,text,parent)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;parent?.append(e);return e};
 const send=async(name,body)=>{const r=await win.fetch('/__smss/'+name,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await token()},body:JSON.stringify(body),cache:'no-store',credentials:'omit'}),v=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(Error('request'),{code:v?.error?.code});return v};
 const day=s=>s.slice(0,10)+' (A.D.)',state=s=>!s.paidUntil?(s.active?'म्याद राखिएको छैन, सधैं चल्छ':'बन्द छ। भुक्तानी राखिएको छैन'):s.expired?'म्याद '+day(s.paidUntil)+' मा सकियो, बन्द छ':(s.active?'चलिरहेको छ':'Deactivate गरिएको छ')+' · '+day(s.paidUntil)+' सम्म ('+s.daysLeft+' दिन बाँकी)';
 function clear(){round++;known=null;box.replaceChildren();status.textContent=''}
 async function act(name,body,question,text){
  if(busy||!isCurrent()||!win.confirm(question))return;busy=true;status.textContent='काम हुँदैछ…';
  try{const v=await send(name,body);if(!isCurrent())return;await load();status.textContent=text(v);onChanged()}catch(e){if(isCurrent())status.textContent=e?.code==='permission-denied'?'Super Admin अनुमति चाहिन्छ।':e?.code==='aborted'?'विवरण बीचमै बदलियो। Refresh गरेर फेरि गर्नुहोस्।':'काम पूरा भएन। Internet जाँचेर फेरि प्रयास गर्नुहोस्।'}finally{busy=false}
 }
 async function load(){
  const mine=++round;status.textContent='म्याद हेर्दैछ…';let v;try{v=await send('school:plans',{})}catch{if(mine===round&&isCurrent())status.textContent='म्यादको सूची खुलेन। Refresh गर्नुहोस्।';return}
  if(mine!==round||!isCurrent())return;known=new Map(v.schools.map(s=>[s.iemisCode,s]));box.replaceChildren();
  const ended=v.schools.filter(s=>s.expired).length,soon=v.schools.filter(s=>s.paidUntil&&!s.expired&&s.daysLeft<=30).length;status.textContent='म्याद सकिएका: '+ended+' · 30 दिनभित्र सकिने: '+soon;
  for(const s of v.schools){
   const card=make('details',undefined,box);card.className='application';card.id='plan-'+s.iemisCode;if(s.expired||(!s.paidUntil&&!s.active)||(s.daysLeft!==null&&s.daysLeft<=30))card.open=true;
   const top=make('summary',undefined,card);make('strong',s.name+' ('+s.iemisCode+')',top);make('span',state(s),top);
   if(s.lastPayment)make('p','पछिल्लो भुक्तानी: रु. '+Number(s.lastPayment.amount).toLocaleString('en-IN')+' · '+day(s.lastPayment.at)+(s.lastPayment.receipt?' · '+s.lastPayment.receipt:''),card);
   const read=paymentFields(doc,card,'-'+s.iemisCode),pay=make('button','पैसा बुझेँ, 1 वर्ष चलाउने',card);pay.type='button';
   pay.onclick=()=>{const p=read();if(!p){status.textContent='पहिले बुझेको रकम लेख्नुहोस्।';return}void act('school:renew',{iemisCode:s.iemisCode,...p},s.name+' बाट रु. '+p.amount+' बुझेको हो?\n'+(s.paidUntil?'म्याद 1 वर्ष थपिन्छ।':'अबदेखि 1 वर्षको म्याद राखिन्छ। त्यसपछि आफैं बन्द हुन्छ।'),r=>r.name+' अब '+day(r.paidUntil)+' सम्म चल्छ।')};
   if(s.paidUntil||!s.active){const free=make('button','म्याद नराख्ने (सधैं चल्ने)',card);free.type='button';free.className='reject';free.onclick=()=>void act('school:unlimited',{iemisCode:s.iemisCode},s.name+' को म्याद हटाएर सधैं चल्ने बनाउने हो?',r=>r.name+' अब म्यादबिना चल्छ।')}
  }
 }
 $('refreshPlans').onclick=()=>{if(!busy&&isCurrent())void load()};
 // Switching a school on by hand is for schools that are paid up; others are shown their payment form.
 function needsPayment(id){const s=known?.get(id);if(!s||(s.paidUntil&&!s.expired))return false;const card=$('plan-'+id);if(!card)return false;onNeedsPayment();card.open=true;card.scrollIntoView({block:'center'});card.querySelector('input')?.focus();status.textContent=s.name+' चलाउन पहिले भुक्तानी राख्नुहोस्।';return true}
 return {load,clear,needsPayment};
}
