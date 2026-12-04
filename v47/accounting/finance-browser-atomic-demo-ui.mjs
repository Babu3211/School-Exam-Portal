// Local-only posting control for the synthetic Firebase emulator.
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
const fmt=n=>(n/100).toFixed(2);
export function mountAtomicDemo({root,client,verifiedSession}){
 const d=root.ownerDocument,w=d.defaultView;
 if(w.location.protocol!=='http:'||w.location.hostname!=='127.0.0.1')throw Error('Local demo only');
 const el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const form=el('form'),status=el('p'),summary=el('section'),result=el('section');
 status.setAttribute('role','status');
 const input=el('input');input.name='monthId';input.required=true;
 const label=el('label','स्वीकृत मासिक अभिलेख ID ');label.append(input);form.append(label);
 const fund=el('select');fund.name='fundId';
 for(const f of [{id:'',name:'तलब भौचर'},...FUND_SCHEDULES.filter(f=>!['loan','other','citLegacy'].includes(f.id))]){const o=el('option',f.name??f.id);o.value=f.id;fund.append(o);}form.append(fund);
 const refresh=el('button','लेखा अवस्था हेर्नुहोस्'),post=el('button','नमुना Posting गर्नुहोस्'),read=el('button','सुरक्षित भौचर हेर्नुहोस्');
 refresh.type=read.type='button';post.type='submit';form.append(refresh,post,read);
 root.replaceChildren(el('h2','तलब तथा कोष Posting — स्थानीय परीक्षण'),el('p','नमुना खाता मात्र। वास्तविक रकम, भुक्तानी वा उत्पादन खातामा परिवर्तन हुँदैन।'),summary,form,result,status);
 let current=null,busy=false,epoch=0;
 form.hidden=true;post.disabled=true;
 const session=async()=>{const u=await verifiedSession();if(u?.role!=='approver'||!/^\d{9}$/.test(u.schoolId??'')||typeof u.uid!=='string'||!u.uid)throw Error('role');return u;};
 const clear=()=>{current=null;summary.replaceChildren();result.replaceChildren();post.disabled=true;};
 const showState=async(u,e)=>{
  const s=await client.readState(u.schoolId);
  const v=await session();if(e!==epoch||v.uid!==u.uid||v.schoolId!==u.schoolId)return;
  if(s.schoolId!==u.schoolId||s.syntheticOnly!==true||s.postingAuthorized!==false)throw Error('scope');
  current={schoolId:u.schoolId,uid:u.uid,revision:s.stateRevision};
  summary.replaceChildren(el('p','बैंक मौज्दात रु. '+fmt(s.bankPaisa)),el('p','कुल खर्च रु. '+fmt(s.expensePaisa)),el('p','बाँकी दायित्व रु. '+fmt(s.liabilityPaisa)),el('p','अभिलेख संस्करण '+s.stateRevision));
 };
 async function run(fn){
  if(busy)return;busy=true;const e=epoch;
  for(const b of form.querySelectorAll('button'))b.disabled=true;
  try{const u=await session();await fn(u,e);}catch{if(e===epoch){clear();status.textContent='कारोबार पुष्टि भएन। अभिलेख ID बाट सुरक्षित भौचर हेर्नुहोस् र लेखा अवस्था पुनः खोल्नुहोस्।';}}
  finally{busy=false;if(e===epoch){refresh.disabled=read.disabled=false;post.disabled=!current;}}
 }
 refresh.addEventListener('click',()=>void run(async(u,e)=>{clear();await showState(u,e);if(e===epoch)status.textContent='परीक्षण लेखा अवस्था खुल्यो।';}));
 form.addEventListener('submit',e=>{e.preventDefault();void run(async(u,x)=>{
  if(!current||current.uid!==u.uid||current.schoolId!==u.schoolId)throw Error('scope');
  const monthId=input.value.trim(),fundId=fund.value,expectedRevision=current.revision;
  if(!w.confirm('नमुना लेखामा मात्र यो कारोबार सुरक्षित गर्नुहुन्छ?'))return;
  current=null;status.textContent='अभिलेख ID: '+monthId;result.replaceChildren();
  const r=fundId?await client.settleFund({schoolId:u.schoolId,monthId,fundId,expectedRevision}):await client.postSalary({schoolId:u.schoolId,monthId,expectedRevision});
  if(x!==epoch)return;
  if(r.syntheticOnly!==true||r.postingAuthorized!==false||r.paymentAuthorized!==false||r.remittanceAuthorized!==false)throw Error('receipt');
  result.replaceChildren(el('p','सुरक्षित नमुना भौचर: '+r.voucherId));await showState(u,x);
  if(x===epoch)status.textContent='नमुना कारोबार प्रमाणित भयो। वास्तविक Posting भएको छैन।';
 });});
 read.addEventListener('click',()=>void run(async(u,e)=>{
  const v=await client.readVoucher(u.schoolId,input.value.trim(),fund.value||null);
  if(e!==epoch)return;
  result.replaceChildren(el('p','भौचर: '+v.voucherId),el('p','मिति: '+v.date),el('p','रकम रु. '+fmt(v.amountPaisa??v.totalCostPaisa)));
  status.textContent='सुरक्षित नमुना भौचर पढियो।';
 }));
 return {async show(){clear();const u=await session();form.hidden=false;await showState(u,epoch);post.disabled=!current;},reset(){epoch++;clear();form.reset();form.hidden=true;status.textContent='';}};
}
