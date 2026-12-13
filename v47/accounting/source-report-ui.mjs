import {sourceReportReview,sourceReportWorkbook} from './source-report-review.mjs';
import {fiscalMonths} from './report-preview.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
export function mountSourceReports(root,{scope,getProjection}){
 const d=root.ownerDocument,w=d.defaultView,el=(tag,t)=>{const n=d.createElement(tag);if(t!==undefined)n.textContent=t;return n;},months=fiscalMonths(scope.fiscalYear);
 const f=el('form'),grid=el('div'),period=el('div'),entry=el('select'),from=el('select'),to=el('select'),status=el('p'),table=el('table'),wrap=el('div'),a=el('a','Excel (.xlsx)'),save=el('button','स्रोत थप्नुहोस्'),clear=el('button','स्रोत रुजु पुनः सुरु गर्नुहोस्'),refresh=el('button','विवरण हेर्नुहोस्');
 let allocations=[],snapshot=null,url=null;const inputs={};
 grid.className=period.className='fields';wrap.className='scroll';wrap.append(table);status.setAttribute('role','status');save.type='submit';refresh.type=clear.type='button';a.className='report-export-link';a.hidden=true;
 function labeled(parent,name,control){const l=el('label',name);l.append(control);parent.append(l);}
 for(const s of [from,to])for(const m of months){const o=el('option',m.name+' ('+m.id+')');o.value=m.id;s.append(o);}
 to.selectedIndex=months.length-1;labeled(period,'देखि महिना',from);labeled(period,'सम्म महिना',to);labeled(grid,'मूल खाताको भौचर',entry);
 for(const [k,title] of [['economicCode','खर्च / आय संकेत (५ अङ्क)'],['fundingSource','स्रोत नाम वा संकेत'],['amount','स्रोत रकम रु.'],['evidenceReference','काल्पनिक स्रोत प्रमाण']]){
  const i=el('input');i.name=k;i.required=true;i.maxLength=160;if(k==='amount')i.inputMode='decimal';inputs[k]=i;labeled(grid,title,i);
 }
 f.append(grid,save);root.append(el('p','नमुना मूल खाताका रकम मात्र। स्रोतगत मिलान आधिकारिक पुष्टि होइन।'),period,f,refresh,clear,a,status,wrap);
 function clearExport(){if(url){w.URL.revokeObjectURL(url);url=null;}a.removeAttribute('href');a.removeAttribute('download');}
 function input(){const projection=getProjection();if(projection.schoolId!==scope.schoolId||projection.fiscalYear!==scope.fiscalYear)throw Error('विद्यालय/आर्थिक वर्ष मिलेन।');return {projection,allocations,from:from.value,to:to.value};}
 function render(){
  clearExport();a.hidden=true;
  const i=input(),r=sourceReportReview(i),selected=entry.value;entry.replaceChildren();
  for(const e of r.entries){const remaining=e.amountPaisa-e.allocatedPaisa;if(remaining<=0)continue;const o=el('option',e.date+' | '+e.draftId+' | '+e.name+' | बाँकी रु. '+remaining/100);o.value=JSON.stringify([e.accountId,e.draftId]);entry.append(o);}
  if([...entry.options].some(o=>o.value===selected))entry.value=selected;save.disabled=!entry.options.length;
  const head=el('thead'),tr=el('tr'),body=el('tbody');
  for(const h of ['प्रकार','खाता','संकेत','स्रोत',...r.months.map(m=>m.name),'जम्मा रु.'])tr.append(el('th',h));head.append(tr);
  for(const g of r.rows){const tr=el('tr');for(const x of [g.kind==='income'?'आय':'व्यय',g.name,g.economicCode,g.fundingSource,...g.amounts.map(n=>n/100),g.amounts.reduce((a,b)=>a+b,0)/100])tr.append(el('td',String(x)));body.append(tr);}
  table.replaceChildren(head,body);status.textContent='कुल आय रु. '+r.totals.income/100+' | व्यय रु. '+r.totals.expense/100+' | स्रोत बाँकी आय रु. '+r.totals.unallocatedIncome/100+' | व्यय रु. '+r.totals.unallocatedExpense/100+'। मिति '+r.asOf+' सम्म मात्र।';snapshot=JSON.stringify(i);a.hidden=!r.complete;
 }
 function show(){try{render();}catch(err){clearExport();a.hidden=true;status.textContent=err.message;}}
 f.addEventListener('submit',e=>{e.preventDefault();try{const [accountId,draftId]=JSON.parse(entry.value),v=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.value.trim()])),{amount,...rest}=v,next=[...allocations,{accountId,draftId,amountPaisa:amountToPaisa(amount),...rest}];sourceReportReview({...input(),allocations:next});allocations=next;f.reset();render();}catch(err){clearExport();a.hidden=true;status.textContent=err.message;}});
 for(const s of [from,to])s.addEventListener('change',show);f.addEventListener('input',()=>{clearExport();a.hidden=true;});refresh.addEventListener('click',show);
 function invalidate(){clearExport();allocations=[];snapshot=null;entry.replaceChildren();table.replaceChildren();a.hidden=true;save.disabled=true;status.textContent='मूल खाता परिवर्तन भयो; स्रोत पुनः रुजु गर्नुहोस्।';}
 clear.addEventListener('click',()=>{invalidate();show();});
 a.addEventListener('click',e=>{try{const i=input();if(a.hidden||snapshot!==JSON.stringify(i))throw Error('मूल खाता पुनः रुजु गर्नुहोस्।');const out=sourceReportWorkbook(i);clearExport();url=w.URL.createObjectURL(out.blob);a.href=url;a.download=out.filename;}catch(err){e.preventDefault();clearExport();a.hidden=true;status.textContent=err.message;}});
 w.addEventListener('pagehide',clearExport);invalidate();
 return {clearExport,invalidate,reset(){f.reset();from.selectedIndex=0;to.selectedIndex=months.length-1;invalidate();}};
}
