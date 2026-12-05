// Existing sample accounting page only. No school credentials, storage or receipt issuance.
import {reviewReceiptControl,receiptControlReviewWorkbook,receiptForm4Workbook} from './receipt-control-review.mjs';
import {mountReceiptForm3} from './receipt-form3-ui.mjs';
const kinds={receive:'Receive Pad — ठेली प्राप्ति',handover:'Handover — ठेली बुझाउने',used:'Used — प्रयोग',spoiled:'Spoiled — बिग्रिएको',yearEndCancel:'Year-end Cancel — वर्षान्त रद्द प्रस्ताव'};
export function mountReceiptControlReview(root,{fiscalYear}){
 const d=root.ownerDocument,w=d.defaultView,el=(tag,t)=>{const n=d.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
 const scope={schoolId:'000000000',fiscalYear:'2083/84'};
 const note=el('p','काल्पनिक विवरण मात्र। यो रसिद जारी, वास्तविक अभिलेख, वर्षान्त स्वीकृति वा रकम प्रविष्टि होइन।');
 root.replaceChildren(note);
 if(fiscalYear!==scope.fiscalYear){root.append(el('p','यो परीक्षण आर्थिक वर्ष २०८३/८४ का लागि मात्र उपलब्ध छ।'));return {reset(){},clearExport(){}};}
 const form=el('form'),fields=el('div'),controls={};fields.className='fields';
 for(const [name,label] of [['kind','कार्य'],['bookId','ठेली संकेत'],['date','मिति (वि.सं.)'],['from','रसिद नं. देखि'],['to','सम्म'],['person','काल्पनिक जिम्मेवार व्यक्ति'],['reference','नमुना प्रमाण / कैफियत']]){
  const l=el('label',label),i=el(name==='kind'?'select':'input');i.name=name;i.required=true;
  if(name==='kind'){for(const [v,t] of Object.entries(kinds)){const o=el('option',t);o.value=v;i.append(o);}}
  else{i.type='text';i.maxLength=['from','to'].includes(name)?9:name==='date'?10:160;if(['from','to'].includes(name))i.inputMode='numeric';if(name==='date')i.placeholder='2083-04-01';}
  l.append(i);fields.append(l);controls[name]=i;
 }
 const actions=el('div'),add=el('button','नमुना विवरण थप्नुहोस्'),clear=el('button','नमुना हटाउनुहोस्'),link=el('a','Receipt Control Excel (.xlsx)'),form4=el('a','Form 4 Review Excel (.xlsx)'),status=el('p'),totals=el('p'),tableArea=el('div');
 actions.className='actions';add.type='submit';clear.type='button';link.hidden=true;form4.hidden=true;link.className=form4.className='report-export-link';status.setAttribute('role','status');tableArea.className='scroll';
 actions.append(add,clear,link,form4);form.append(fields,actions);root.append(form,status,totals,tableArea);
 let events=[],url=null,receipt3=null;
 const data=()=>({...scope,events});
 const clearExport=()=>{receipt3?.clearExport();for(const a of [link,form4]){a.removeAttribute('href');a.removeAttribute('download');}if(url){w.URL.revokeObjectURL(url);url=null;}};
 function render(){
  const r=reviewReceiptControl(data()),t=r.totals;
  totals.textContent='प्राप्त '+t.received+' | प्रयोग '+t.used+' | बिग्रिएको '+t.spoiled+' | रद्द '+t.cancelled+' | बाँकी '+t.remaining+' | नबुझाएको '+t.unallocated;
  const table=el('table'),head=el('thead'),tr=el('tr');for(const v of ['मिति','ठेली','कार्य','देखि','सम्म','बाँकी'])tr.append(el('th',v));head.append(tr);table.append(head);
  const body=el('tbody');for(const e of r.history){const row=el('tr');for(const v of [e.date,e.bookId,kinds[e.kind],e.from,e.to,e.remaining])row.append(el('td',String(v)));body.append(row);}table.append(body);tableArea.replaceChildren(table);
  link.hidden=form4.hidden=events.length===0;
 }
 function suggest(){
  const r=reviewReceiptControl(data()),kind=controls.kind.value,b=r.register.find(x=>x.bookId===controls.bookId.value.trim());
  if(!b||kind==='receive')return;
  controls.from.value=String(b.next);controls.to.value=String(['used','spoiled'].includes(kind)?b.next:b.to);
  if(['used','spoiled'].includes(kind)&&b.holder)controls.person.value=b.holder;
 }
 for(const n of ['kind','bookId'])controls[n].addEventListener('change',()=>{clearExport();suggest();});
 form.addEventListener('input',clearExport);
 form.addEventListener('submit',e=>{
  e.preventDefault();clearExport();try{
   const raw=Object.fromEntries(Object.entries(controls).map(([k,v])=>[k,v.value.trim()]));
   if(!/^[1-9]\d{0,8}$/.test(raw.from)||!/^[1-9]\d{0,8}$/.test(raw.to))throw Error('रसिद नम्बर मिलेन।');
   const next=[...events,{...raw,from:Number(raw.from),to:Number(raw.to)}];
   reviewReceiptControl({...scope,events:next});events=next;render();receipt3?.refresh();suggest();status.textContent='नमुना विवरण थपियो। वास्तविक रसिद जारी भएको छैन।';
  }catch(e){status.textContent=e.message;}
 });
 function reset(){clearExport();events=[];receipt3?.reset();form.reset();status.textContent='';render();}
 clear.addEventListener('click',()=>{if(w.confirm('रसिद नियन्त्रणका नमुना विवरण हटाउने?'))reset();});
 for(const [a,make] of [[link,receiptControlReviewWorkbook],[form4,receiptForm4Workbook]])a.addEventListener('click',e=>{clearExport();try{if(!events.length)throw Error('नमुना विवरण छैन।');const out=make(data());url=w.URL.createObjectURL(out.blob);a.href=url;a.download=out.filename;status.textContent='नमुना Excel तयार भयो।';}catch(err){e.preventDefault();status.textContent=err.message;}});
 const form3Box=el('details');form3Box.append(el('summary','Receipt Detail — नगदी / प्राप्ति रसिद (३)'));root.append(form3Box);receipt3=mountReceiptForm3(form3Box,{getControl:data});
 w.addEventListener('pagehide',clearExport);render();
 return {reset,clearExport};
}
