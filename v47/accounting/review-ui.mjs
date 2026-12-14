import {reviewWithProjection} from './review-with-projection.mjs';
import {approvedSourcePreview} from './review-preview.mjs';
import {buildUnifiedAccountingPreview} from './unified-preview.mjs';

// All roles and records here are synthetic. This is not a security boundary.
export function mountReview({scope,accounts,parties,budgets,el,val,node,fmt,onEdit}){
 const grants=[['maker','accountant'],['head','approver'],['audit','auditor']].map(([uid,role])=>({schoolId:scope.schoolId,uid,role,active:true}));
 const statusName={draft:'मस्यौदा',submitted:'पेश गरिएको',returned:'फिर्ता गरिएको',approved:'स्वीकृत'};
 const actionName={create:'तयार',edit:'सच्याइएको',submit:'पेश',return:'फिर्ता',approve:'स्वीकृत'};
 const kindName={income:'आम्दानी',expense:'खर्च',issue:'पेश्की',settle:'पेश्की फर्छ्योट',receive:'धरौटी प्राप्ति',refund:'धरौटी फिर्ता'};
 const who={maker:'नमुना लेखापाल',head:'नमुना प्रधानाध्यापक',audit:'नमुना लेखापरीक्षक'};
 const settings={...scope,accounts,parties,budgets};
 let records=[],asOf=scope.fiscalYear.slice(0,4)+'-04-01';
 const same=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>a[k]===b[k]);
 const projection=()=>buildUnifiedAccountingPreview({...settings,asOf,...approvedSourcePreview({...scope,records})});
 function tile(label,value){const t=node('div',undefined,'tile');t.append(node('span',label),node('strong',value));return t;}
 function sync(state,replace=false){
  const sources=[...state.transactions.map(data=>({type:'transaction',data})),...state.advanceEvents.map(data=>({type:'advance',data})),...state.depositEvents.map(data=>({type:'deposit',data}))];
  const cutoff=sources.map(s=>s.data.date).sort().at(-1)??scope.fiscalYear.slice(0,4)+'-04-01';
  let next=replace?[]:records;
  if(!replace&&next.some(r=>!sources.some(s=>s.data.id===r.id)))throw Error('समीक्षा अभिलेख हटाउन मिल्दैन।');
  for(const source of sources){
   const old=next.find(r=>r.id===source.data.id);
   if(old&&old.source.type===source.type&&same(old.source.data,source.data))continue;
   const result=reviewWithProjection({...settings,asOf:cutoff,records:next,grants,actorUid:'maker',action:old?'edit':'create',recordId:source.data.id,expectedRevision:old?.revision??0,at:new Date().toISOString(),source});
   next=result.records;
  }
  records=next;asOf=cutoff;render();
 }
 function act(r,action,reason=''){
  const result=reviewWithProjection({...settings,asOf,records,grants,actorUid:val('reviewRole'),action,recordId:r.id,expectedRevision:r.revision,at:new Date().toISOString(),reason});
  records=result.records;render();el('reviewMessage').textContent='नमुना कारोबार '+actionName[action]+' भयो।';
 }
 function button(label,handler,primary=false){const b=node('button',label,primary?'primary':undefined);b.type='button';b.addEventListener('click',()=>{try{el('reviewMessage').textContent='';handler()}catch(e){el('reviewMessage').textContent=e.message;}});return b}
 function render(){
  const counts=Object.keys(statusName).map(s=>tile(statusName[s],String(records.filter(r=>r.status===s).length)));
  el('reviewCounts').replaceChildren(...counts);
  const p=projection().summary;el('approvedSummary').replaceChildren(...[['आम्दानी',p.incomePaisa],['खर्च',p.expensePaisa],['बैंक तथा नगद',p.cashBankPaisa],['बाँकी पेश्की',p.advancePaisa],['बाँकी धरौटी',p.depositPaisa]].map(([label,v])=>tile(label,'रु. '+fmt(v))));
  const role=val('reviewRole'),filter=val('reviewFilter'),list=el('reviewList');
  const shown=records.filter(r=>filter==='all'||r.status===filter).sort((a,b)=>a.source.data.date.localeCompare(b.source.data.date)||a.id.localeCompare(b.id));
  list.replaceChildren();
  if(!shown.length)list.append(node('p','यस अवस्थामा कुनै कारोबार छैन।'));
  for(const r of shown){
   const d=r.source.data,card=node('article',undefined,'review-card'),amount=d.kind==='settle'?(d.expensePaisa??0)+(d.refundPaisa??0):r.source.type==='transaction'?null:d.amountPaisa;
   card.append(node('h3',kindName[d.kind]+' · '+statusName[r.status]),node('p',d.date+' · प्रमाण '+d.reference),node('p',d.description),node('p','रकम: रु. '+(amount===null?String(d.amount):fmt(amount))));
   const detail=node('details'),summary=node('summary','कारोबार र समीक्षा इतिहास');detail.append(summary);
   const accountName=id=>accounts.find(a=>a.id===id)?.name??id;
   for(const [label,key] of [['बैंक / नगद','cashAccountId'],['शीर्षक','otherAccountId'],['खर्च शीर्षक','expenseAccountId'],['पेश्की खाता','advanceAccountId'],['धरौटी खाता','depositAccountId']])if(d[key])detail.append(node('p',label+': '+accountName(d[key])));
   if(d.partyId)detail.append(node('p','व्यक्ति / संस्था: '+(parties.find(p=>p.id===d.partyId)?.name??d.partyId)));
   if(d.advanceId||d.depositId)detail.append(node('p','सम्बन्धित नमुना कारोबार: '+(d.advanceId??d.depositId)));
   if(d.kind==='settle')detail.append(node('p','खर्च: रु. '+fmt(d.expensePaisa)+' · फिर्ता: रु. '+fmt(d.refundPaisa)+' · बिल: '+(d.billReference||'—')));
   for(const h of r.history)detail.append(node('p',actionName[h.action]+' — '+who[h.actorUid]+(h.reason?' · '+h.reason:'')));
   card.append(detail);
   const actions=node('div',undefined,'actions');
   if(role==='maker'&&['draft','returned'].includes(r.status)){
    if(r.status==='draft')actions.append(button('स्वीकृतिका लागि पठाउनुहोस्',()=>act(r,'submit'),true));
    actions.append(button('सच्याउनुहोस्',()=>onEdit(r)));
   }
   if(role==='head'&&r.status==='submitted'){
    const label=node('label','फिर्ता गर्नुको कारण (फिर्ता पठाउँदा मात्र)'),input=node('input');input.maxLength=500;input.placeholder='कारण लेख्नुहोस्';label.append(input);card.append(label);
    actions.append(button('स्वीकृत गर्नुहोस्',()=>{if(window.confirm('यो नमुना कारोबार स्वीकृत गर्ने?'))act(r,'approve')},true),button('फिर्ता पठाउनुहोस्',()=>act(r,'return',input.value.trim())));
   }
   if(actions.children.length)card.append(actions);
   list.append(card);
  }
 }
 for(const id of ['reviewRole','reviewFilter'])el(id).addEventListener('change',()=>{el('reviewMessage').textContent='';render()});
 render();return {sync,render,getApprovedProjection:projection,getRecord:id=>records.find(r=>r.id===id)};
}
