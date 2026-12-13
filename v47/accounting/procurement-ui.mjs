// Synthetic, in-memory procurement and inspection forms within existing inventory page.
import {procurementReview,procurementWorkbook,stockInspectionReview,stockInspectionWorkbook} from './procurement-review.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
export function mountProcurement(root,{scope,getStock}){
 const d=root.ownerDocument,w=d.defaultView,el=(tag,t)=>{const n=d.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
 let data={...scope,requests:[],orders:[],receipts:[]},counts=[],inspection=null,url=null;
 const forms=[],links=[],statuses=[];
 const clearExport=()=>{for(const a of links){a.removeAttribute('href');a.removeAttribute('download');}if(url){w.URL.revokeObjectURL(url);url=null;}};
 function panel(title,fields,submit,exporter){
  const box=el('details'),form=el('form'),grid=el('div'),status=el('p'),a=el('a','Excel (.xlsx)'),button=el('button','नमुना विवरण थप्नुहोस्');
  grid.className='fields';button.type='submit';a.className='report-export-link';a.hidden=true;status.setAttribute('role','status');
  for(const [k,label] of fields){const l=el('label',label),i=el('input');i.name=k;i.maxLength=200;i.required=k!=='remarks';l.append(i);grid.append(l);}
  const values=()=>Object.fromEntries([...form.querySelectorAll('input')].map(i=>[i.name,i.value.trim()]));
  form.append(grid,button,a,status);box.append(el('summary',title),form);root.append(box);forms.push(form);links.push(a);statuses.push(status);
  form.addEventListener('input',()=>{clearExport();a.hidden=true;status.textContent='';});
  form.addEventListener('submit',e=>{e.preventDefault();clearExport();a.hidden=true;try{const r=submit(values());status.textContent=r.message;a.hidden=!r.ready;}catch(err){status.textContent=err.message;}});
  a.addEventListener('click',e=>{clearExport();try{if(a.hidden)throw Error('पहिले विवरण जाँच्नुहोस्।');const out=exporter();url=w.URL.createObjectURL(out.blob);a.href=url;a.download=out.filename;}catch(err){e.preventDefault();status.textContent=err.message;}});
  return {a,status};
 }
 const qty=s=>{if(!/^(0|[1-9]\d{0,8})$/.test(s))throw Error('परिमाण पूर्ण अङ्कमा लेख्नुहोस्।');return Number(s);};
 const append=(kind,v)=>{const next={...data,[kind]:[...data[kind],v]};const r=procurementReview(next);data=next;return r;};
 const common=[['id','नम्बर'],['date','मिति (YYYY-MM-DD)']];
 panel('Requisition — माग फाराम (२९)',[...common,['item','सामान'],['unit','एकाइ'],['quantity','परिमाण'],['requester','काल्पनिक मागकर्ता'],['use','प्रयोजन']],v=>{const r=append('requests',{...v,quantity:qty(v.quantity)});return {message:r.requests.length+' माग मस्यौदा।',ready:true};},()=>procurementWorkbook(data,29));
 panel('Purchase Order — खरिद आदेश (३०)',[...common,['requestId','माग नं.'],['supplier','काल्पनिक आपूर्तिकर्ता'],['quantity','परिमाण'],['unitPrice','दर रु.'],['approvalReference','स्वीकृति सन्दर्भ'],['budgetReference','बजेट सन्दर्भ']],v=>{const {unitPrice,...rest}=v,r=append('orders',{...rest,quantity:qty(v.quantity),unitPricePaisa:amountToPaisa(unitPrice)});return {message:'कुल आदेश रु. '+r.orderPaisa/100+'; स्वीकृति प्रमाणित होइन।',ready:true};},()=>procurementWorkbook(data,30));
 panel('Goods Received — दाखिला प्रतिवेदन (३१)',[...common,['orderId','आदेश नं.'],['quantity','परिमाण'],['condition','भौतिक अवस्था'],['billReference','बिल प्रमाण'],['receiver','काल्पनिक बुझ्ने']],v=>{const r=append('receipts',{...v,quantity:qty(v.quantity)});return {message:'दाखिला मस्यौदा रु. '+r.receiptPaisa/100+'; मूल जिन्सी/लेखामा चढेको छैन।',ready:true};},()=>procurementWorkbook(data,31));
 const inspect=panel('Stock Inspection — जिन्सी निरीक्षण (३७)',[['inspectionDate','निरीक्षण मिति'],['inspector','काल्पनिक निरीक्षक'],['assignmentReference','तोकिएको प्रमाण'],['itemId','विद्यमान सामान संकेत (desk/computer/paper)'],['physicalQty','भौतिक गन्ती'],['condition','अवस्था'],['remarks','कैफियत']],v=>{
  const {inspectionDate,inspector,assignmentReference,itemId,physicalQty,condition,remarks}=v,projection=getStock();
  const metadata={inspectionDate,inspector,assignmentReference};if(inspection&&JSON.stringify(metadata)!==JSON.stringify(inspection.metadata))throw Error('एउटै निरीक्षणको मिति/प्रमाण राख्नुहोस्।');
  const next=[...counts.filter(x=>x.itemId!==itemId),{itemId,physicalQty:qty(physicalQty),condition,remarks}];
  const input={...scope,...metadata,projection,counts:next},r=stockInspectionReview(input);counts=next;inspection={metadata,input};
  return {message:next.length+'/'+r.rows.length+' सामान रुजु। '+r.rows.filter(x=>x.difference!==null&&x.difference!==0).length+' फरक।',ready:r.complete};
 },()=>{if(!inspection||JSON.stringify(inspection.input.projection)!==JSON.stringify(getStock()))throw Error('जिन्सी मौज्दात बदलियो; पुनः निरीक्षण गर्नुहोस्।');return stockInspectionWorkbook(inspection.input);});
 const invalidateStock=()=>{clearExport();counts=[];inspection=null;forms[3].reset();inspect.a.hidden=true;inspect.status.textContent='मौज्दात परिवर्तन भयो; निरीक्षण पुनः गर्नुहोस्।';};
 w.addEventListener('pagehide',clearExport);
 return {clearExport,invalidateStock,reset(){clearExport();data={...scope,requests:[],orders:[],receipts:[]};counts=[];inspection=null;for(const f of forms)f.reset();for(const a of links)a.hidden=true;for(const s of statuses)s.textContent='';}};
}
