import {feeRegisterReview,feeRegisterWorkbook,expenditureReview,expenditureWorkbook} from './fee-expenditure-review.mjs';
import {fiscalMonths} from './report-preview.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
const money=s=>/^0(?:\.0{1,2})?$/.test(s)?0:amountToPaisa(s);
export function mountFeeExpenditure(root,{scope}){
 const d=root.ownerDocument,w=d.defaultView,el=(tag,t)=>{const n=d.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
 const monthOptions=fiscalMonths(scope.fiscalYear).map(m=>[m.id,m.name+' ('+m.id+')']);
 let url=null;const forms=[],links=[],statuses=[],previews=[];
 const clearExport=()=>{if(url){w.URL.revokeObjectURL(url);url=null;}for(const a of links){a.removeAttribute('href');a.removeAttribute('download');}};
 function group(title){
  const box=el('details'),status=el('p'),wrap=el('div'),table=el('table'),a=el('a','Excel (.xlsx)');
  wrap.style.overflowX='auto';wrap.append(table);a.hidden=true;a.className='report-export-link';status.setAttribute('role','status');
  box.append(el('summary',title));root.append(box);links.push(a);statuses.push(status);previews.push(table);
  const hide=()=>{clearExport();a.hidden=true;table.replaceChildren();};
  const draw=r=>{const head=el('thead'),tr=el('tr'),body=el('tbody');r.headers.forEach(x=>tr.append(el('th',x)));head.append(tr);for(const row of r.rows){const tr=el('tr');row.forEach(v=>tr.append(el('td',String(v??''))));body.append(tr);}table.replaceChildren(head,body);a.hidden=!r.exportReady;};
  function form(fields,label,apply){
   const f=el('form'),grid=el('div'),b=el('button',label);grid.className='fields';b.type='submit';
   for(const [key,name,options] of fields){const l=el('label',name),i=el(options?'select':'input');i.name=key;i.required=true;if(options){for(const [v,t] of options){const o=el('option',t);o.value=v;i.append(o);}}else{i.maxLength=160;if(key.endsWith('Rs')){i.inputMode='decimal';}}l.append(i);grid.append(l);}
   f.append(grid,b);box.append(f);forms.push(f);
   f.addEventListener('input',()=>{hide();status.textContent='परिवर्तन रुजु गर्नुहोस्।';});
   f.addEventListener('submit',e=>{e.preventDefault();hide();try{const v=Object.fromEntries([...f.querySelectorAll('input,select')].map(i=>[i.name,i.value.trim()])),r=apply(v);draw(r);status.textContent=r.formulaConflict?'दुवै सूत्रको बाँकी बजेट फरक रु. '+r.formulaDifferencePaisa/100+'; सरकारी पुष्टि बाँकी।':'नमुना रसिदको दर्ता मात्र। शुल्क उठाउने अनुमति प्रमाणित होइन।';}catch(err){status.textContent=err.message;}});
  }
  function finish(exporter){box.append(status,a,wrap);a.addEventListener('click',e=>{try{if(a.hidden)throw Error('पहिले रुजु गर्नुहोस्।');const r=exporter();clearExport();url=w.URL.createObjectURL(r.blob);a.href=url;a.download=r.filename;}catch(err){e.preventDefault();status.textContent=err.message;}});}
  return {form,finish,hide};
 }
 let fee={...scope,className:'',permissionReference:'',students:[],receipts:[]},expense={...scope,month:'',subheading:'',subheadingName:'',lines:[]};
 const fg=group('Fee Register — शुल्क दर्ता किताब (८)');
 fg.form([['className','कक्षा'],['permissionReference','काल्पनिक कानुनी अनुमति सन्दर्भ'],['id','काल्पनिक विद्यार्थी संकेत'],['roll','रोल नं.'],['name','काल्पनिक विद्यार्थी नाम']], 'विद्यार्थी थप्नुहोस्',v=>{
  if(fee.students.length&&(v.className!==fee.className||v.permissionReference!==fee.permissionReference))throw Error('एउटै कक्षा र अनुमति सन्दर्भ राख्नुहोस्।');
  const {className,permissionReference,...s}=v,next={...fee,className,permissionReference,students:[...fee.students,s]},r=feeRegisterReview(next);fee=next;return r;
 });
 fg.form([['studentId','विद्यार्थी संकेत'],['month','शुल्क अवधि',monthOptions],['reference','काल्पनिक रसिद सन्दर्भ'],['amountRs','प्राप्त रकम रु.']], 'नमुना रसिद थप्नुहोस्',v=>{
  const {amountRs,...rest}=v,next={...fee,receipts:[...fee.receipts,{...rest,amountPaisa:money(amountRs)}]},r=feeRegisterReview(next);fee=next;return r;
 });
 fg.finish(()=>feeRegisterWorkbook(fee));
 const eg=group('Expenditure Statement — खर्च फाँटवारी (१४)');
 eg.form([['month','प्रतिवेदन महिना',monthOptions],['subheading','बजेट उपशीर्षक नं.'],['subheadingName','उपशीर्षक नाम'],['code','खर्च शीर्षक नं.'],['name','शीर्षक नाम'],['approvedRs','अन्तिम बजेट रु.'],['releaseRs','यस महिनासम्म निकासा रु.'],['previousRs','गत महिनासम्म कुल खर्च रु.'],['currentRs','यस महिनाको कुल खर्च रु.'],['advanceRs','पेश्की रु.'],['evidenceReference','काल्पनिक बजेट खाता प्रमाण']], 'शीर्षक थप्नुहोस् / सच्याउनुहोस्',v=>{
  const {month,subheading,subheadingName,code,name,evidenceReference,...m}=v;
  if(expense.lines.length&&(month!==expense.month||subheading!==expense.subheading||subheadingName!==expense.subheadingName))throw Error('एउटै महिना र उपशीर्षक राख्नुहोस्।');
  const row={code,name,evidenceReference,...Object.fromEntries(Object.entries(m).map(([k,x])=>[k.replace(/Rs$/,'Paisa'),money(x)]))};
  const next={...expense,month,subheading,subheadingName,lines:[...expense.lines.filter(x=>x.code!==code),row]},r=expenditureReview(next);expense=next;return r;
 });
 eg.finish(()=>expenditureWorkbook(expense));
 w.addEventListener('pagehide',clearExport);
 return {clearExport,reset(){clearExport();fee={...scope,className:'',permissionReference:'',students:[],receipts:[]};expense={...scope,month:'',subheading:'',subheadingName:'',lines:[]};forms.forEach(f=>f.reset());links.forEach(a=>a.hidden=true);statuses.forEach(s=>s.textContent='');previews.forEach(p=>p.replaceChildren());}};
}
