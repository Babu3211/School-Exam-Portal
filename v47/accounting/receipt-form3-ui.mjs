import {receiptForm3Review,receiptForm3Workbook} from './receipt-form3-review.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
export function mountReceiptForm3(root,{getControl}){
 const d=root.ownerDocument,w=d.defaultView,el=(tag,t)=>{const n=d.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
 const form=el('form'),fields=el('div'),status=el('p'),a=el('a','Form 3 Excel (.xlsx)'),list=el('div'),picker=el('select'),label=el('label','प्रयोग भएको रसिद छान्नुहोस्'),button=el('button','नमुना शीर्षक थप्नुहोस्');
 fields.className='fields';status.setAttribute('role','status');button.type='submit';a.className='report-export-link';a.hidden=true;
 const inputs={};let receipts=[],url=null;
 const clearExport=()=>{if(url){w.URL.revokeObjectURL(url);url=null;}a.removeAttribute('href');a.removeAttribute('download');};
 function controlInput(){return {control:getControl(),receipts};}
 function render(){
  clearExport();const r=receiptForm3Review(controlInput()),selected=picker.value;
  picker.replaceChildren();for(const n of [...r.forms.map(f=>f.serial),...r.unlinkedUsedSerials].sort((a,b)=>a-b)){const o=el('option',String(n));o.value=String(n);picker.append(o);}
  if([...picker.options].some(o=>o.value===selected))picker.value=selected;
  const f=r.forms.find(x=>String(x.serial)===picker.value);a.hidden=!f;
  list.replaceChildren();
  if(f){const table=el('table'),head=el('thead'),tr=el('tr');for(const x of ['शीर्षक','प्रयोजन','रकम रु.','माध्यम','प्रमाण'])tr.append(el('th',x));head.append(tr);table.append(head);const body=el('tbody');for(const row of f.rows){const tr=el('tr');for(const x of row.slice(2))tr.append(el('td',String(x)));body.append(tr);}table.append(body);list.append(table);}
  status.textContent='प्रयोग भएका तर रकम विवरण नजोडिएका रसिद: '+r.unlinkedUsedSerials.length+' | नमुना कुल रु. '+r.totalPaisa/100+'। मूल लेखामा चढेको छैन।';
  return f;
 }
 function select(){const r=render();for(const k of ['payer','receiverRole','amountWords','pan'])inputs[k].value=r?.[k]??'';}
 label.append(picker);fields.append(label);
 for(const [key,title,options] of [['payer','काल्पनिक रकम बुझाउने'],['receiverRole','बुझिलिनेको दर्जा'],['amountWords','अक्षरेपी (अप्रमाणित, ऐच्छिक)'],['pan','काल्पनिक PAN (ऐच्छिक)'],['code','प्राप्ति संकेत नं.'],['heading','प्राप्ति शीर्षक'],['purpose','प्रयोजन'],['amount','रकम रु.'],['medium','प्राप्तिको माध्यम',[['cash','नगद'],['cheque','चेक'],['bank','बैंक भौचर']]],['instrument','काल्पनिक चेक / बैंक सन्दर्भ (नगदमा खाली)']]){
  const l=el('label',title),i=el(options?'select':'input');i.name=key;i.required=!['amountWords','pan','instrument'].includes(key);if(options){for(const [v,t] of options){const o=el('option',t);o.value=v;i.append(o);}}else{i.maxLength=160;if(key==='amount')i.inputMode='decimal';}inputs[key]=i;l.append(i);fields.append(l);
 }
 form.append(fields,button,a);root.append(el('p','काल्पनिक, पहिले प्रयोग भएको रसिद नं. मात्र। वास्तविक रसिद वा रकम प्रविष्टि होइन।'),form,status,list);
 picker.addEventListener('change',select);form.addEventListener('input',()=>{clearExport();a.hidden=true;});
 form.addEventListener('submit',e=>{e.preventDefault();clearExport();try{
  const serial=Number(picker.value),v=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.value.trim()])),{payer,receiverRole,amountWords,pan,amount,...line}=v,old=receipts.find(r=>r.serial===serial);
  const receipt={serial,payer,receiverRole,amountWords,pan,lines:[...(old?.lines??[]),{...line,amountPaisa:amountToPaisa(amount)}]};
  const next=[...receipts.filter(r=>r.serial!==serial),receipt];receiptForm3Review({control:getControl(),receipts:next});receipts=next;render();
  for(const k of ['code','heading','purpose','amount','instrument'])inputs[k].value='';
 }catch(err){a.hidden=true;status.textContent=err.message;}});
 a.addEventListener('click',e=>{try{if(a.hidden)throw Error('पहिले रुजु गर्नुहोस्।');const out=receiptForm3Workbook(controlInput(),Number(picker.value));clearExport();url=w.URL.createObjectURL(out.blob);a.href=url;a.download=out.filename;}catch(err){e.preventDefault();status.textContent=err.message;}});
 w.addEventListener('pagehide',clearExport);render();
 return {clearExport,refresh(){select();},reset(){receipts=[];form.reset();render();}};
}
