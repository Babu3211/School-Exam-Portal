import {annualBudgetReview,annualBudgetWorkbook,stockRegisterReview,stockRegisterWorkbook} from './annual-budget-stock-review.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
const money=s=>/^0(?:\.0{1,2})?$/.test(s)?0:amountToPaisa(s);
function dom(root){
 const d=root.ownerDocument,w=d.defaultView,el=(tag,t)=>{const n=d.createElement(tag);if(t!==undefined)n.textContent=t;return n};
 const table=()=>{const wrap=el('div'),t=el('table');wrap.style.overflowX='auto';wrap.append(t);return {wrap,render(headers,rows){const h=el('thead'),tr=el('tr');headers.forEach(x=>tr.append(el('th',x)));h.append(tr);const b=el('tbody');for(const row of rows){const tr=el('tr');row.forEach(x=>tr.append(el('td',String(x??''))));b.append(tr)}t.replaceChildren(h,b)}}};
 let url=null;
 const clear=()=>{if(url){w.URL.revokeObjectURL(url);url=null;}for(const a of root.querySelectorAll('a[download]')){a.removeAttribute('href');a.removeAttribute('download');}};
 w.addEventListener('pagehide',clear);
 return {el,table,clear,download(a,r){clear();url=w.URL.createObjectURL(r.blob);a.href=url;a.download=r.filename}};
}
export function mountAnnualBudget(root,{scope}){
 const {el,table,clear,download}=dom(root);let lines=[];
 const form=el('form'),grid=el('div'),status=el('p'),preview=table(),save=el('button','थप्नुहोस् / सच्याउनुहोस्'),remove=el('button','छानिएको शीर्षक हटाउनुहोस्'),a=el('a','Excel (.xlsx)'),print=el('button','नमुना प्रिन्ट / PDF');
 grid.className='fields';status.setAttribute('role','status');a.className='report-export-link';save.type='submit';remove.type=print.type='button';
 const inputs={};
 for(const [key,label,choices] of [['kind','प्रकार',[['income','आय'],['expense','व्यय']]],['code','शीर्षक संकेत (५ अङ्क)'],['name','शीर्षक नाम'],['prior','गत आ.व. यथार्थ रु.'],['revised','चालु आ.व. संशोधित रु.'],['approved','स्वीकृत रकम रु. (नमुना)'],['remarks','कैफियत']]){
  const l=el('label',label),i=el(choices?'select':'input');i.name=key;i.required=key!=='remarks';if(choices){for(const [v,t] of choices){const o=el('option',t);o.value=v;i.append(o);}}else{i.maxLength=200;if(['prior','revised','approved'].includes(key)){i.inputMode='decimal';i.value='0';}}inputs[key]=i;l.append(i);grid.append(l);
 }
 const picker=el('select'),pickLabel=el('label','सम्पादन गर्ने शीर्षक');picker.name='edit';pickLabel.append(picker);form.append(pickLabel,grid,save,remove,status,a,print);root.append(form,preview.wrap);
 const input=()=>({...scope,lines});
 function refresh(){
  const r=annualBudgetReview(input());preview.render(r.headers,r.rows);
  status.textContent='आय रु. '+r.incomeTotals[2]/100+' | व्यय रु. '+r.expenseTotals[2]/100+' | फरक रु. '+r.surplusPaisa/100+(r.exportReady?' — नमुना निर्यात तयार।':' — पूरा तथा घाटारहित बजेट आवश्यक।');
  a.hidden=!r.exportReady;print.disabled=!r.exportReady;clear();picker.replaceChildren(el('option','नयाँ शीर्षक'));picker.options[0].value='';for(const l of lines){const o=el('option',(l.kind==='income'?'आय':'व्यय')+' '+l.code+' '+l.name);o.value=l.kind+':'+l.code;picker.append(o);}remove.disabled=true;
 }
 function load(){const l=lines.find(x=>x.kind+':'+x.code===picker.value);remove.disabled=!l;if(!l)return;for(const k of ['kind','code','name','remarks'])inputs[k].value=l[k];for(const k of ['prior','revised','approved'])inputs[k].value=String(l[k+'Paisa']/100);}
 picker.addEventListener('change',load);
 form.addEventListener('input',()=>{clear();a.hidden=true;print.disabled=true;status.textContent='परिवर्तन रुजु गर्नुहोस्।';});
 form.addEventListener('submit',e=>{e.preventDefault();try{const row={kind:inputs.kind.value,code:inputs.code.value.trim(),name:inputs.name.value.trim(),priorPaisa:money(inputs.prior.value.trim()),revisedPaisa:money(inputs.revised.value.trim()),approvedPaisa:money(inputs.approved.value.trim()),remarks:inputs.remarks.value.trim()};const next=[...lines.filter(l=>l.kind+':'+l.code!==picker.value),row];annualBudgetReview({...scope,lines:next});lines=next;refresh();form.reset();}catch(err){clear();a.hidden=true;print.disabled=true;status.textContent=err.message;}});
 remove.addEventListener('click',()=>{if(!picker.value)return;lines=lines.filter(l=>l.kind+':'+l.code!==picker.value);refresh();form.reset();});
 a.addEventListener('click',e=>{try{if(a.hidden)throw Error('बजेट रुजु गर्नुहोस्।');download(a,annualBudgetWorkbook(input()));}catch(err){e.preventDefault();status.textContent=err.message;}});
 // Use existing browser print, without claiming official layout.
 print.addEventListener('click',()=>{if(!print.disabled&&annualBudgetReview(input()).exportReady)root.ownerDocument.defaultView.print();});
 refresh();
 return {clearExport:clear,reset(){lines=[];form.reset();refresh();}};
}
export function mountStockRegisters(root,{scope,getStock}){
 const {el,table,clear,download}=dom(root),p=table(),choice=el('select'),label=el('label','जिन्सी विवरण'),a=el('a','Excel (.xlsx)'),status=el('p'),button=el('button','विवरण हेर्नुहोस्');
 for(const [id,title] of [[32,'खप्ने जिन्सी खाता (३२)'],[33,'नखप्ने जिन्सी खाता (३३)'],[36,'वार्षिक मौज्दातको परिमाण रुजु (३६)']]){const o=el('option',title);o.value=String(id);choice.append(o);}
 label.append(choice);status.setAttribute('role','status');button.type='button';a.className='report-export-link';a.hidden=true;root.append(label,button,a,status,p.wrap);let snapshot=null;
 const input=()=>({...scope,form:Number(choice.value),projection:getStock()});
 function invalidateStock(){clear();snapshot=null;a.hidden=true;p.render([],[]);status.textContent='नवीनतम मौज्दात हेर्नुहोस्।';}
 function show(){invalidateStock();try{const i=input(),r=stockRegisterReview(i);p.render(r.headers,r.rows);snapshot=JSON.stringify(i);a.hidden=false;status.textContent='मिति '+r.asOf+' सम्मको परिमाण मात्र; मूल्य, भौतिक अवस्था र वर्ष बन्द प्रमाणित छैन।';}catch(err){status.textContent=err.message;}}
 button.addEventListener('click',show);choice.addEventListener('change',invalidateStock);
 a.addEventListener('click',e=>{try{const i=input();if(a.hidden||snapshot!==JSON.stringify(i))throw Error('मौज्दात पुनः रुजु गर्नुहोस्।');download(a,stockRegisterWorkbook(i));}catch(err){e.preventDefault();invalidateStock();status.textContent=err.message;}});
 return {clearExport:clear,invalidateStock,reset(){choice.selectedIndex=0;invalidateStock();}};
}
