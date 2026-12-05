// Existing accounting report and inventory groups; no network or storage.
import {budgetReleaseReview,budgetReleaseWorkbook,propertyReview,propertyWorkbook,transferReview,transferWorkbook} from './budget-asset-review.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
const zeroMoney=s=>s==='0'||/^0\.0{1,2}$/.test(s)?0:amountToPaisa(s);
const quantity=s=>{if(!/^[1-9]\d{0,8}$/.test(s))throw Error('परिमाण धनात्मक पूर्ण अङ्कमा लेख्नुहोस्।');return Number(s);};
const sourceChoices=[['federal','संघीय'],['province','प्रदेश'],['local','स्थानीय'],['other','अन्य']];
const periodChoices=[...['श्रावण','भाद्र','आश्विन','कार्तिक','मंसिर','पौष','माघ','फाल्गुन','चैत्र','वैशाख','ज्येष्ठ','आषाढ'].map((m,i)=>[String(i+1).padStart(2,'0'),m]),['Q1','प्रथम चौमासिक'],['Q2','दोस्रो चौमासिक'],['Q3','तेस्रो चौमासिक']];
function makePanels(root){
 const d=root.ownerDocument,w=d.defaultView,el=(tag,t)=>{const n=d.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
 const panels=[];let url=null;
 const clearExport=()=>{for(const p of panels){p.a.removeAttribute('href');p.a.removeAttribute('download');}if(url){w.URL.revokeObjectURL(url);url=null;}};
 function panel(title,fields,submit,exporter){
  const box=el('details'),form=el('form'),grid=el('div'),status=el('p'),a=el('a','Excel (.xlsx)'),button=el('button','नमुना थप्नुहोस्');
  grid.className='fields';status.setAttribute('role','status');a.className='report-export-link';a.hidden=true;button.type='submit';
  for(const [k,label,options,optional] of fields){const l=el('label',label),i=el(options?'select':'input');i.name=k;i.required=!optional;if(options){for(const [v,t] of options){const o=el('option',t);o.value=v;i.append(o);}}else{i.maxLength=200;if(k==='quantity'||k==='ward')i.inputMode='numeric';if(k.endsWith('Rs'))i.inputMode='decimal';}l.append(i);grid.append(l);}
  const fieldsValue=()=>Object.fromEntries([...form.querySelectorAll('input,select')].map(i=>[i.name,i.value.trim()]));
  form.append(grid,button,a,status);box.append(el('summary',title),form);root.append(box);
  const p={form,status,a};panels.push(p);
  form.addEventListener('input',()=>{clearExport();a.hidden=true;status.textContent='';});
  form.addEventListener('submit',e=>{e.preventDefault();clearExport();a.hidden=true;try{status.textContent=submit(fieldsValue());a.hidden=false;}catch(err){status.textContent=err.message;}});
  a.addEventListener('click',e=>{clearExport();try{if(a.hidden)throw Error('पहिले विवरण रुजु गर्नुहोस्।');const out=exporter();url=w.URL.createObjectURL(out.blob);a.href=url;a.download=out.filename;}catch(err){e.preventDefault();status.textContent=err.message;}});
  return p;
 }
 const resetPanel=p=>{clearExport();p.form.reset();p.status.textContent='';p.a.hidden=true;};
 w.addEventListener('pagehide',clearExport);
 return {panel,clearExport,resetPanel,reset(){for(const p of panels)resetPanel(p);}};
}
export function mountBudgetRelease(root,{scope}){
 const ui=makePanels(root);let data={...scope,authorities:[],requests:[],releases:[]};
 const append=(key,row)=>{const next={...data,[key]:[...data[key],row]},r=budgetReleaseReview(next);data=next;return r;};
 const common=[['id','अभिलेख नं.'],['date','मिति (YYYY-MM-DD)']];
 ui.panel('Authority — अख्तियारी अभिलेख (३८)',[...common,['letterRef','पत्र सन्दर्भ'],['issuer','काल्पनिक निकाय'],['subheading','बजेट उपशीर्षक'],['code','खर्च संकेत (५ अङ्क)'],['title','शीर्षक'],['annualRs','वार्षिक रकम रु.'],['federalRs','संघ रु.'],['provinceRs','प्रदेश रु.'],['localRs','स्थानीय रु.'],['otherRs','अन्य रु.']],v=>{
  const {annualRs,federalRs,provinceRs,localRs,otherRs,...rest}=v,r=append('authorities',{...rest,annualPaisa:amountToPaisa(annualRs),federal:zeroMoney(federalRs),province:zeroMoney(provinceRs),local:zeroMoney(localRs),other:zeroMoney(otherRs)});
  return 'अख्तियारी मस्यौदा: रु. '+r.budgetPaisa/100+'। वास्तविक अधिकार प्रमाणित छैन।';
 },()=>budgetReleaseWorkbook(data,38));
 ui.panel('Release Request — निकासा माग (३९)',[...common,['authorityId','अख्तियारी अभिलेख नं.'],['letterRef','माग पत्र सन्दर्भ'],['source','स्रोत',sourceChoices],['period','अवधि',periodChoices],['amountRs','माग रु.'],['bankLabel','काल्पनिक बैंक संकेत (वास्तविक खाता होइन)'],['attachments','संलग्न प्रमाणका नमुना सन्दर्भ']],v=>{
  const {amountRs,...rest}=v,r=append('requests',{...rest,amountPaisa:amountToPaisa(amountRs)});
  return 'माग रु. '+r.requestedPaisa/100+'; निकासा बाँकी रु. '+r.unreleasedPaisa/100+'। पत्र पठाइएको छैन।';
 },()=>budgetReleaseWorkbook(data,39));
 ui.panel('Release Notice — निकासा प्राप्ति (४०)',[...common,['requestId','माग अभिलेख नं.'],['letterRef','निकासा पत्र सन्दर्भ'],['bankReference','काल्पनिक बैंक प्रमाण'],['amountRs','निकासा रु.'],['remarks','कैफियत',null,true]],v=>{
  const {amountRs,...rest}=v,r=append('releases',{...rest,amountPaisa:amountToPaisa(amountRs)});
  return 'निकासा रु. '+r.releasedPaisa/100+'; माग बाँकी रु. '+r.unreleasedPaisa/100+'। बैंक/मूल खाता अद्यावधिक भएको छैन।';
 },()=>budgetReleaseWorkbook(data,40));
 return {clearExport:ui.clearExport,reset(){data={...scope,authorities:[],requests:[],releases:[]};ui.reset();}};
}
export function mountPropertyTransfer(root,{scope,getStock}){
 const ui=makePanels(root);let properties=[],transfers=[],stockSnapshot=null;
 const propertyInput=()=>({...scope,properties});
 ui.panel('Property Register — घर जग्गा लगत (३४)',[['id','लगत नं.'],['district','जिल्ला'],['municipality','स्थानीय तह'],['ward','वडा'],['mapSheet','नक्सा सिट'],['parcel','कित्ता नं.'],['landArea','जग्गा क्षेत्रफल (एकाइसहित)'],['landType','जग्गा किसिम'],['owner','काल्पनिक धनी'],['certificate','काल्पनिक प्रमाणपत्र'],['acquiredDate','प्राप्त मिति (YYYY-MM-DD)'],['landRs','जग्गा लागत रु.'],['footprint','संरचनाले चर्चेको क्षेत्रफल',null,true],['buildingArea','संरचना क्षेत्रफल',null,true],['buildingType','संरचना प्रकार',null,true],['constructionDate','निर्माण मिति',null,true],['buildingRs','संरचना लागत रु. (नभए 0)'],['revaluationDate','पुनर्मूल्याङ्कन मिति',null,true],['revaluationRs','पुनर्मूल्याङ्कित रु.',null,true],['remarks','कैफियत',null,true]],v=>{
  const {landRs,buildingRs,revaluationRs,...rest}=v,next=[...properties,{...rest,landPaisa:zeroMoney(landRs),buildingPaisa:zeroMoney(buildingRs),revaluationPaisa:revaluationRs===''?null:zeroMoney(revaluationRs)}],r=propertyReview({...scope,properties:next});properties=next;
  return r.rows.length+' लगत; लागत रु. '+r.totalPaisa/100+'। स्वामित्व वा मूल्याङ्कन प्रमाणित होइन।';
 },()=>propertyWorkbook(propertyInput()));
 const transfer=ui.panel('Transfer — हस्तान्तरण फाराम (३५)',[['id','फाराम नं.'],['date','हस्तान्तरण मिति'],['decisionRef','निर्णय सन्दर्भ'],['decisionDate','निर्णय मिति'],['recipient','काल्पनिक प्राप्तकर्ता संस्था'],['itemId','विद्यमान सामान संकेत'],['classification','वर्गीकरण संकेत'],['ledgerPage','जिन्सी खाता पाना'],['specification','स्पेसिफिकेशन'],['identification','सामान पहिचान'],['model','मोडेल',null,true],['quantity','परिमाण'],['totalCostRs','कुल परल मूल्य रु.'],['receivedDate','सुरु प्राप्त मिति'],['condition','भौतिक अवस्था'],['sender','काल्पनिक बुझाउने'],['receiver','काल्पनिक बुझ्ने']],v=>{
  const projection=getStock();if(stockSnapshot&&stockSnapshot!==JSON.stringify(projection))throw Error('जिन्सी मौज्दात परिवर्तन भयो।');
  const {totalCostRs,...rest}=v,next=[...transfers,{...rest,quantity:quantity(v.quantity),totalCostPaisa:zeroMoney(totalCostRs)}],r=transferReview({...scope,projection,transfers:next});
  transfers=next;stockSnapshot=JSON.stringify(projection);return r.rows.length+' हस्तान्तरण मस्यौदा; वास्तविक मौज्दात घटाइएको छैन।';
 },()=>{const projection=getStock();if(stockSnapshot!==JSON.stringify(projection))throw Error('मौज्दात परिवर्तन भयो; पुनः रुजु गर्नुहोस्।');return transferWorkbook({...scope,projection,transfers});});
 return {clearExport:ui.clearExport,invalidateStock(){transfers=[];stockSnapshot=null;ui.resetPanel(transfer);transfer.status.textContent='मौज्दात परिवर्तन भयो; हस्तान्तरण पुनः रुजु गर्नुहोस्।';},reset(){properties=[];transfers=[];stockSnapshot=null;ui.reset();}};
}
