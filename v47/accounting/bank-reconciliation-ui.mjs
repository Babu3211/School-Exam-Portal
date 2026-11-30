import {reconcileBankPreview} from './bank-reconciliation-preview.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
export function mountBankReconciliation({scope,accounts,el,val,fmt,node,table,opts,getProjection,download}){
 const kinds={depositInTransit:'बैंकमा जम्मा हुन बाँकी',unpresentedCheque:'साट्न बाँकी चेक',bankCreditNotInBook:'बैंकमा थपिएको, किताबमा छुटेको',bankDebitNotInBook:'बैंकबाट काटिएको, किताबमा छुटेको'};
 let context=null,items=[];
 const signed=v=>{v=v.trim();if(/^(?:0|0\.0{1,2})$/.test(v))return 0;return v.startsWith('-')?-amountToPaisa(v.slice(1)):amountToPaisa(v)};
 function current(){const p=getProjection(val('bankBasis')==='approved');const bank=accounts.find(a=>a.id===val('bankAccount')&&a.type==='bank'&&a.active===true);const book=p.cashBooks.find(b=>b.accountId===bank?.id);if(!bank||!book)throw Error('बैंक खाता छान्नुहोस्।');return {p,bank,book,key:JSON.stringify([val('bankBasis'),bank.id,p.asOf,book.balancePaisa,book.entries.map(e=>[e.draftId,e.date,e.receivedPaisa,e.paidPaisa])])};}
 function refresh(){
  opts('bankAccount',accounts.filter(a=>a.type==='bank'&&a.active).map(a=>[a.id,a.name]));
  const c=current();
  if(context!==c.key){const changed=context!==null;context=c.key;items=[];el('bankStatement').value='';el('bankDate').value=c.p.asOf;el('bankMessage').textContent=changed?'खाता वा हिसाब बदलिएकाले पुरानो नमुना मिलान हटाइयो।':'';}
  el('bankPrintContext').textContent=c.bank.name+' · '+(val('bankBasis')==='approved'?'स्वीकृत नमुना मात्र':'सबै नमुना');el('bankBook').textContent='रु. '+fmt(c.book.balancePaisa);el('bankCutoff').textContent=c.p.asOf;
  renderItems();el('bankResult').replaceChildren();el('bankExcel').disabled=true;el('bankPrint').disabled=true;
 }
 function renderItems(){el('bankItems').replaceChildren(table(['मिति','प्रमाण','प्रकार','विवरण','रकम रु.'],items.map(e=>[e.date,e.reference,kinds[e.kind],e.description,fmt(e.amountPaisa)]),[4]));}
 function calculate(rows=items){const c=current();if(c.key!==context)throw Error('खाता वा हिसाब बदलिएको छ। पुनः मिलान खोल्नुहोस्।');return reconcileBankPreview({...scope,asOf:c.p.asOf,bankAccount:c.bank,bookBalancePaisa:c.book.balancePaisa,statementBalancePaisa:signed(val('bankStatement')),items:rows});}
 function summary(p){return [['किताबको मौज्दात',p.bookBalancePaisa],['बैंक स्टेटमेन्ट मौज्दात',p.statementBalancePaisa],...Object.entries(kinds).map(([k,label])=>[label,p.groups[k]]),['मिलाइएको बैंक मौज्दात',p.adjustedStatementPaisa],['मिलाइएको किताब मौज्दात',p.adjustedBookPaisa],['फरक (किताब − बैंक)',p.differencePaisa]];}
 function renderResult(){const p=calculate();el('bankResult').replaceChildren(table(['विवरण','रकम रु.'],summary(p).map(([label,v])=>[label,fmt(v)]),[1]),node('p',p.arithmeticallyMatched?'गणितीय हिसाब मिल्यो।':'हिसाब मिलेको छैन। फरक रकम जाँच गर्नुहोस्।'),node('p',p.bookAdjustmentRequired?'किताबमा छुटेका कारोबार जाँच गरी छुट्टै भौचर आवश्यक हुन सक्छ। स्वतः लेखा चढेको छैन।':'किताबमा छुटेको बैंक कारोबार उल्लेख गरिएको छैन।'));el('bankExcel').disabled=false;el('bankPrint').disabled=false;return p;}
 const guarded=fn=>()=>{try{el('bankMessage').textContent='';fn()}catch(e){el('bankMessage').textContent=e.message;el('bankResult').replaceChildren();el('bankExcel').disabled=true;el('bankPrint').disabled=true;}};
 for(const id of ['bankAccount','bankBasis'])el(id).addEventListener('change',guarded(refresh));
 el('bankStatement').addEventListener('input',()=>{el('bankResult').replaceChildren();el('bankExcel').disabled=true;el('bankPrint').disabled=true;});
 el('bankItemForm').addEventListener('submit',e=>{e.preventDefault();guarded(()=>{const c=current(),item={...scope,bankAccountId:c.bank.id,id:'item-'+(items.length+1),date:val('bankDate'),reference:val('bankRef').trim(),kind:val('bankKind'),description:val('bankDescription').trim(),amountPaisa:amountToPaisa(val('bankAmount').trim())};const next=[...items,item];calculate(next);items=next;renderItems();renderResult();for(const id of ['bankRef','bankDescription','bankAmount'])el(id).value='';})()});
 el('bankCalculate').addEventListener('click',guarded(renderResult));
 el('bankClear').addEventListener('click',guarded(()=>{if(window.confirm('यस मिलानका नमुना विवरण हटाउने?')){context=null;refresh();}}));
 el('bankPrint').addEventListener('click',guarded(()=>{renderResult();window.print()}));
 el('bankExcel').addEventListener('click',guarded(()=>{const p=renderResult(),c=current(),basis=val('bankBasis')==='approved'?'नमुना स्वीकृत मात्र':'सबै नमुना';const rows=[...summary(p).map(([label,v])=>['सारांश','','',label,v/100]),...p.rows.map(e=>['मिलान विवरण',e.date,e.reference,kinds[e.kind]+' — '+e.description,e.amountPaisa/100])];download(['स्थिति','आर्थिक वर्ष','बैंक','मिति सम्म','हिसाबको आधार','प्रकार','कारोबार मिति','प्रमाण','विवरण','रकम रु.'],rows.map(row=>['परीक्षण — आधिकारिक होइन',scope.fiscalYear,c.bank.name,p.asOf,basis,...row]),'Bank Reconciliation','bank-reconciliation');}));
 return {refresh,reset(){context=null;items=[];el('bankStatement').value='';el('bankResult').replaceChildren();el('bankItems').replaceChildren();el('bankMessage').textContent='';el('bankExcel').disabled=true;el('bankPrint').disabled=true;}};
}
