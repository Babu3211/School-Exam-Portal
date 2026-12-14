// Non-hosted, synthetic emulator-only UI; never mount in the live salary workspace.
import {PAYROLL_COMPONENTS} from './nepal-payroll-2083.mjs';
const fmt=p=>(p/100).toFixed(2);
const money=s=>{if(!/^\d{1,8}(\.\d{1,2})?$/.test(s))throw Error('रकम मिलेन');const [r,p='']=s.split('.');const n=Number(r)*100+Number(p.padEnd(2,'0'));if(n>1000000000)throw Error('रकम धेरै भयो');return n;};
export function mountBrowserMonthDemo({root,client,verifiedSession,counterpartUid=null}){
 const d=root.ownerDocument,win=d.defaultView;
 if(win.location.protocol!=='http:'||win.location.hostname!=='127.0.0.1')throw Error('Local demo only');
 const make=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const status=make('p');status.setAttribute('role','status');status.dataset.monthStatus='true';const form=make('form'),readForm=make('form'),result=make('section'),review=make('form');
 const inputs={},components={};let current=null,busy=false,epoch=0,correction=null;
 const field=(form,key,label,kind='text')=>{const l=make('label',label+' '),n=make('input');n.name=key;n.type=kind;n.required=true;l.append(n);form.append(l);inputs[key]=n;return n;};
 const btn=(form,label)=>{const b=make('button',label);b.type='submit';form.append(b);return b;};
 field(form,'proposalId','स्वीकृत तलब प्रस्ताव ID');const period=field(form,'period','महिना (१–१२)','number');period.min='1';period.max='12';period.value='1';field(form,'reference','निर्णय प्रमाण');
 const types={earning:'earnings',deduction:'deductions',employerContribution:'employer'};
 for(const [type,key] of Object.entries(types)){
  const group=make('fieldset');group.append(make('legend',({earnings:'भत्ता तथा आय',deductions:'कट्टी',employer:'संस्थागत योगदान'})[key]));components[key]={};
  for(const c of PAYROLL_COMPONENTS.filter(c=>c.type===type&&c.id!=='grade')){
   const l=make('label',c.name+' रु. '),n=make('input');n.name=c.id;n.inputMode='decimal';n.value='0';n.required=true;l.append(n);group.append(l);components[key][c.id]=n;
  }form.append(group);
 }
 const saveButton=btn(form,'मासिक तलब प्रस्ताव सुरक्षित गर्नुहोस्');
 const cancel=make('button','संशोधन रद्द');cancel.type='button';cancel.hidden=true;form.append(cancel);
 field(readForm,'monthId','मासिक अभिलेख ID');btn(readForm,'तलब विवरण खोल्नुहोस्');
 const queue=make('section'),queueRows=make('div'),queueStatus=make('p');
 const loadQueue=make('button','मेरो तलब अभिलेख');loadQueue.type='button';
 const moreQueue=make('button','अर्को पृष्ठ');moreQueue.type='button';moreQueue.hidden=true;
 queueStatus.setAttribute('role','status');queueStatus.dataset.queueStatus='true';
 queue.append(make('h3','तलब अभिलेख सूची'),loadQueue,queueRows,moreQueue,queueStatus);
 const queueEnabled=typeof counterpartUid==='string'&&!!counterpartUid&&typeof client.listAssignedMonths==='function';queue.hidden=true;
 let queueCursor=null,queueOwner=null;
 function clearQueue(){queueCursor=null;queueOwner=null;queueRows.replaceChildren();queueStatus.textContent='';moreQueue.hidden=true;}
 async function openQueue(u,x,more=false){
  if(queue.hidden)throw Error('queue');
  const key=u.schoolId+'|'+u.uid+'|'+u.role;
  if(more&&(!queueCursor||queueOwner!==key))throw Error('cursor');
  const after=more?queueCursor:null;
  clearQueue();
  const r=await client.listAssignedMonths({schoolId:u.schoolId,counterpartUid,pageSize:20,...(after?{afterMonthId:after}:{})});
  const now=await sync();if(x!==epoch)return;
  if(now.schoolId!==u.schoolId||now.uid!==u.uid||now.role!==u.role||r.syntheticOnly!==true||r.postingAuthorized!==false||!Array.isArray(r.rows)||r.rows.length>20)throw Error('scope');
  queueOwner=key;queueCursor=r.nextMonthId;moreQueue.hidden=!queueCursor;
  for(const row of r.rows){
   const line=make('div'),pick=make('button','खोल्नुहोस्');pick.type='button';pick.dataset.monthId=row.monthId;
   line.append(make('span','कर्मचारी '+row.staffId+' | महिना '+row.period+' | खुद तलब रु. '+fmt(row.netPaisa)+' '),pick);
   pick.addEventListener('click',()=>{if(busy||x!==epoch)return;inputs.monthId.value=row.monthId;readForm.requestSubmit();});
   queueRows.append(line);
  }
  queueStatus.textContent=r.rows.length?'अभिलेख: '+r.rows.length:'थप अभिलेख छैन।';
 }
 loadQueue.addEventListener('click',()=>void run((u,x)=>openQueue(u,x)));
 moreQueue.addEventListener('click',()=>void run((u,x)=>openQueue(u,x,true)));

 const decision=make('select');decision.name='decision';for(const [value,name] of [['approve','स्वीकृत'],['return','फिर्ता']]){const o=make('option',name);o.value=value;decision.append(o);}review.append(decision);const reason=field(review,'reason','फिर्ताको कारण');reason.required=false;btn(review,'निर्णय सुरक्षित गर्नुहोस्');
 root.replaceChildren(make('h2','मासिक तलब — Firebase परीक्षण'),make('p','नमुना पूर्ण महिनाको प्रस्ताव मात्र। वास्तविक भुक्तानी वा Posting हुँदैन।'),form,queue,readForm,result,review,status);
 const clear=()=>{current=null;result.replaceChildren();review.hidden=true;};
 const resetCorrection=()=>{correction=null;inputs.proposalId.readOnly=false;inputs.period.readOnly=false;saveButton.textContent='मासिक तलब प्रस्ताव सुरक्षित गर्नुहोस्';cancel.hidden=true;};
 cancel.addEventListener('click',()=>{if(busy)return;resetCorrection();form.reset();status.textContent='संशोधन रद्द भयो।';});
 const sync=async()=>{const u=await verifiedSession();if(!/^\d{9}$/.test(u?.schoolId??'')||!['accountant','approver'].includes(u.role))throw Error('role');return u;};
 const run=async fn=>{if(busy)return;busy=true;const e=epoch;for(const b of root.querySelectorAll('button'))b.disabled=true;try{const u=await sync();await fn(u,e);}catch{if(e===epoch){clear();clearQueue();status.textContent='प्रस्ताव वा अनुमति मिलेन। सुरक्षित अभिलेख ID बाट पुनः खोल्नुहोस्।';}}finally{busy=false;for(const b of root.querySelectorAll('button'))b.disabled=false;}};
 const show=async()=>{clear();clearQueue();resetCorrection();const u=await sync();form.hidden=u.role!=='accountant';readForm.hidden=false;queue.hidden=!queueEnabled;status.textContent='नमुना प्रयोगकर्ता प्रमाणित।';};
 function render(v){result.replaceChildren(make('h3',v.monthId),...['basePlusGradePaisa','earningPaisa','grossPaisa','deductionPaisa','netPaisa','employerPaisa','totalCostPaisa'].map((k,i)=>make('p',['मूल तलब र ग्रेड','भत्ता','कुल तलब','कट्टी','खुद तलब','संस्थागत योगदान','कुल लागत'][i]+' रु. '+fmt(v[k]))));for(const key of Object.keys(components))for(const [k,p] of Object.entries(v[key]))result.append(make('p',k+' रु. '+fmt(p)));}
 form.addEventListener('submit',e=>{e.preventDefault();void run(async(u,x)=>{clear();if(u.role!=='accountant')throw Error('role');const input={schoolId:u.schoolId,proposalId:inputs.proposalId.value.trim(),period:Number(inputs.period.value),reference:inputs.reference.value.trim(),...(correction?{revision:correction.revision}:{})};if(correction&&(u.schoolId!==correction.schoolId||input.proposalId!==correction.proposalId||input.period!==correction.period))throw Error('scope');for(const [key,fields] of Object.entries(components))input[key]=Object.fromEntries(Object.entries(fields).map(([k,n])=>[k,money(n.value)]).filter(([,p])=>p!==0));const r=await client.save(input);if(x!==epoch)return;if(r.proposalStored!==true||r.postingAuthorized!==false||r.paymentAuthorized!==false)throw Error('receipt');inputs.monthId.value=r.monthId;resetCorrection();status.textContent='प्रस्ताव सुरक्षित भयो: '+r.monthId+'। स्वीकृति बाँकी।';});});
 readForm.addEventListener('submit',e=>{e.preventDefault();void run(async(u,x)=>{clear();const v=await client.read(u.schoolId,inputs.monthId.value.trim());if(x!==epoch)return;render(v);current={schoolId:u.schoolId,monthId:v.monthId};review.hidden=u.role!=='approver';status.textContent='तलब प्रस्ताव खुल्यो।';
 if(u.role==='accountant'){
  let r;try{r=await client.readReview(u.schoolId,v.monthId);}catch{return;}
  if(x!==epoch)return;
  result.append(make('p',r.decision==='return'?'फिर्ताको कारण: '+r.reason:'स्वीकृत अभिलेख'));
  const revision=Number(v.monthId.match(/-r([1-3])$/)?.[1]??0)+1;
  if(r.decision==='return'&&revision<=3){
   const edit=make('button','तलब सच्याउनुहोस्');edit.type='button';edit.addEventListener('click',()=>{
    if(busy||x!==epoch)return;
    correction={schoolId:u.schoolId,proposalId:v.proposalId,period:v.period,revision};
    inputs.proposalId.value=v.proposalId;inputs.proposalId.readOnly=true;inputs.period.value=String(v.period);inputs.period.readOnly=true;inputs.reference.value=v.reference;
    for(const [key,fields] of Object.entries(components))for(const [k,n] of Object.entries(fields))n.value=fmt(v[key][k]??0);
    cancel.hidden=false;saveButton.textContent='संशोधित तलब पुनः पेश गर्नुहोस्';status.textContent='फिर्ता गरिएको रकम सच्याएर पुनः पेश गर्नुहोस्।';form.hidden=false;
   });result.append(edit);
  }
 }});});
 review.addEventListener('submit',e=>{e.preventDefault();void run(async(u,x)=>{if(!current||u.role!=='approver'||current.schoolId!==u.schoolId)throw Error('scope');const r=await client.review({...current,decision:decision.value,reason:reason.value.trim()});if(x!==epoch)return;if(r.reviewRecorded!==true||r.postingAuthorized!==false||r.paymentAuthorized!==false)throw Error('receipt');review.hidden=true;status.textContent=r.decision==='approve'?'स्वीकृति सुरक्षित भयो। भुक्तानी भएको छैन।':'फिर्ता निर्णय सुरक्षित भयो।';});});
 return {show,reset(){epoch++;clear();clearQueue();resetCorrection();form.reset();readForm.reset();review.reset();form.hidden=true;readForm.hidden=true;queue.hidden=true;status.textContent='';}};
}
