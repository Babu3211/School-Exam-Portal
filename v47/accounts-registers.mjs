// V47 school accounts: the remaining forms of विद्यालय लेखाङ्कन दिग्दर्शन, २०७६.
// Manual registers (one Firestore document per form and year) plus a map of all 40 forms.
import {ascii,toPaisa,rupees,parseBsDate,headMatrix,MONTH_NAMES,VOUCHER_TYPES} from './accounts-core.mjs';

// type: text | date | money | number | calc (computed, not stored) | blank (printed empty, for signing by hand)
// doc: printed as the manual's own sheet. Rows with the same `by` number go on one sheet: `head` once above the table, `cols` in the
// table, `sum` totals, `text` the letter, `after` lines below the table, `words` the amount in words.
const C=(key,label,type='text')=>({key,label,type}),gap=v=>v||'..............';
export const REGISTER_FORMS=Object.freeze({
 f4:{form:'फा. ४',title:'रसिद नियन्त्रण खाता',cols:[C('date','मिति','date'),C('detail','विवरण'),C('code','संकेत'),C('inFrom','छापिएको वा प्राप्त रसिद नं. — देखि'),C('inTo','छापिएको वा प्राप्त रसिद नं. — सम्म'),C('inCount','छापिएको वा प्राप्त रसिद नं. — थान','number'),C('outFrom','निकासित रसिद नं. — देखि'),C('outTo','निकासित रसिद नं. — सम्म'),C('outCount','निकासित रसिद नं. — थान','number'),C('receiver','बुझिलिनेको — नाम'),C('receiverSign','बुझिलिनेको — सही','blank'),C('giver','बुझाउनेको — नाम'),C('giverSign','बुझाउनेको — सही','blank'),C('balFrom','बाँकी रसिद नं. — देखि'),C('balTo','बाँकी रसिद नं. — सम्म'),C('balCount','बाँकी रसिद नं. — थान','number'),C('certifier','प्रमाणित गर्नेको नाम र सही'),C('note','कैफियत')],sign:['पेश गर्ने','स्वीकृत गर्ने'],note:'उपरोक्त बमोजिम क्रमसंख्या राखी छापिएका रसिदको अभिलेख र निकासा ठीक साँचो भएको व्यहोरा अनुरोध छ।'},
 f8:{form:'फा. ८',title:'शुल्क दर्ता किताब',cols:[C('cls','कक्षा'),C('roll','रोल नं.'),C('student','विद्यार्थीको नाम थर'),...MONTH_NAMES.map((n,i)=>C('m'+(i+1),n,'money'))],note:'सामुदायिक विद्यालयमा कानुनले अनुमति दिएको शुल्क मात्र। प्रत्येक रकमको रसिद (फा. ३) काट्नुहोस्।'},
 f22:{form:'फा. २२',title:'अन्तरदेशीय भ्रमण आदेश',cols:[C('number','आदेश नं.'),C('date','मिति','date'),C('staffCode','शिक्षक संकेत नं.'),C('staffName','भ्रमण गर्ने पदाधिकारी वा कर्मचारीको नाम'),C('position','पद'),C('destination','भ्रमण गर्ने स्थान'),C('purpose','भ्रमणको उद्देश्य'),C('start','भ्रमण गर्ने अवधि — देखि','date'),C('end','भ्रमण गर्ने अवधि — सम्म','date'),C('mode','भ्रमण गर्ने साधन (विद्यालयको / सार्वजनिक / भाडाको)'),C('advance','भ्रमण निमित्त माग गरेको पेश्की रकम','money'),C('note','भ्रमण सम्बन्धी अन्य आवश्यक विवरण'),C('attended','हाजिरी खातामा जनाएको मिति','date')],sign:['भ्रमण गर्ने पदाधिकारी','भ्रमण स्वीकृत गर्ने पदाधिकारी','हाजिरी जनाउने कर्मचारी'],perRowPrint:true},
 f23:{form:'फा. २३',title:'दैनिक तथा भ्रमण खर्चको बिल',cols:[C('orderNo','भ्रमण आदेश नं.'),C('staffName','नाम'),C('position','पद'),C('staffCode','शिक्षक संकेत नं.'),C('purpose','भ्रमणको उद्देश्य'),C('bills','नत्थी रसिद बिल आदिको संख्या'),C('reportNo','भ्रमण प्रतिवेदन दर्ता नं.'),C('address','शिक्षकको स्थायी ठेगाना'),C('fromPlace','देखि — स्थान'),C('fromDate','देखि — मिति','date'),C('toPlace','सम्म — स्थान'),C('toDate','सम्म — मिति','date'),C('means','भ्रमण साधन'),C('fare','भ्रमण खर्च','money'),C('days','दैनिक भत्ता — दिन','number'),C('rate','दैनिक भत्ता — दर','money'),C('da','दैनिक भत्ता — जम्मा','calc'),C('miscDetail','फुटकर खर्च — विवरण'),C('misc','फुटकर खर्च — जम्मा','money'),C('total','कुल जम्मा','calc'),C('advance','भ्रमण पेश्की','money'),C('note','कैफियत')],
  doc:{by:'orderNo',head:['staffName','orderNo','position','bills','staffCode','reportNo','purpose','address'],cols:['fromPlace','fromDate','toPlace','toDate','means','fare','days','rate','da','miscDetail','misc','total','note'],numbered:false,sum:['fare','da','misc','total'],
   after:(list,rs)=>{const t=k=>list.reduce((a,r)=>a+(r[k]||0),0);return [['१. भ्रमण खर्च (महल ६ को जम्मा रु.)',rs(t('fare'))],['२. दैनिक भत्ता (महल ९ को जम्मा रु.)',rs(t('da'))],['३. फुटकर खर्च (महल ११ को जम्मा रु.)',rs(t('misc'))],['४. कुल जम्मा (महल १२ को जम्मा रु.)',rs(t('total'))],['५. भ्रमण पेश्की रु.',rs(t('advance'))],['६. खुद भुक्तानी पाउने रकम रु.',rs(t('total')-t('advance'))]]}},
  calc:r=>{const da=Math.round((r.days||0)*(r.rate||0));return {da,total:(r.fare||0)+da+(r.misc||0)}},sign:['भ्रमण गर्ने कर्मचारी','जाँच गर्ने अधिकारी','स्वीकृत गर्ने अधिकारी'],perRowPrint:true},
 f24:{form:'फा. २४',title:'सानो नगदी कोषको विवरण',cols:[C('date','मिति','date'),C('head','खर्च शीर्षक'),C('detail','विवरण'),C('billNo','बिल नं.'),C('received','प्राप्ति (डेबिट)','money'),C('paid','भुक्तानी (क्रेडिट)','money'),C('balance','बाँकी','calc'),C('purpose','प्रयोजन')],running:true,sign:['सानो नगदी कोष जिम्मा लिने','प्रमाणित गर्ने'],note:'सानो नगदी कोषबाट खर्च भएको सोधभर्ना विवरण र बाँकी रहेको मौज्दात ठीक रहेको प्रमाणित गर्दछु।'},
 f29:{form:'फा. २९',title:'माग फाराम',cols:[C('number','माग फाराम नं.'),C('date','मिति','date'),C('item','माग गरिएको — सामानको नाम'),C('spec','माग गरिएको — स्पेसिफिकेशन'),C('unit','माग गरिएको — इकाई'),C('qty','माग गरिएको — परिमाण','number'),C('requester','माग गर्नेको नाम'),C('purpose','प्रयोजन'),C('note','कैफियत')],
  doc:{by:'number',head:['number','date','requester','purpose'],cols:['item','spec','unit','qty','note'],after:()=>[['(क) बजारबाट खरिद गरिदिनु','☐'],['(ख) मौज्दातबाट दिनु','☐']]},sign:['माग गर्ने','सिफारिस गर्ने','आदेश दिने','मालसामान बुझिलिने','जिन्सी खातामा चढाउने'],perRowPrint:true},
 f30:{form:'फा. ३०',title:'खरिद आदेश',cols:[C('number','खरिद आदेश नं.'),C('date','खरिद आदेश मिति','date'),C('supplier','आदेश गरिएको व्यक्ति / निकायको नाम'),C('address','ठेगाना'),C('phone','फोन नं.'),C('regNo','संस्था दर्ता नं.'),C('pan','मूल्य अभिवृद्धि कर / स्थायी लेखा नम्बर'),C('decisionNo','खरिद सम्बन्धी निर्णय नं.'),C('decisionDate','निर्णय मिति','date'),C('demandNo','माग नं.'),C('code','जिन्सी वर्गीकरण संकेत नं.'),C('item','सामानको नाम'),C('spec','स्पेसिफिकेशन'),C('unit','इकाई'),C('qty','परिमाण','number'),C('rate','मूल्य — दर','money'),C('amount','मूल्य — जम्मा','calc'),C('vat','मु.अ.कर (१३%) रकम','money'),C('head','बजेट शीर्षक'),C('due','दाखिला गर्ने मिति','date'),C('note','कैफियत')],
  doc:{by:'number',head:['supplier','number','address','date','phone','decisionNo','regNo','decisionDate','pan','due'],cols:['code','item','spec','unit','qty','rate','amount','note'],vat:true},calc:r=>({amount:Math.round((r.qty||0)*(r.rate||0))}),sign:['फाँटवाला','शाखा प्रमुख','प्रधानाध्यापक','फर्मको दस्तखत र छाप'],perRowPrint:true},
 f34:{form:'फा. ३४',title:'घर जग्गाको लगत किताब',cols:[C('district','जग्गा रहेको स्थान — जिल्ला'),C('local','जग्गा रहेको स्थान — स्थानीय तह'),C('ward','जग्गा रहेको स्थान — वडा नं.'),C('sheet','जग्गाको विवरण — नक्सा सिट नं.'),C('kitta','जग्गाको विवरण — कित्ता नं.'),C('area','जग्गाको विवरण — क्षेत्रफल'),C('kind','जग्गाको विवरण — किसिम'),C('owner','जग्गा धनी — नाम'),C('certificate','जग्गा धनी — प्रमाणपत्र नं.'),C('acquired','जग्गा प्राप्त हुँदाको — मिति','date'),C('landCost','जग्गा प्राप्त हुँदाको — मूल्य','money'),
  C('covered','घर तथा संरचना — चर्चेको जग्गाको क्षेत्रफल'),C('floor','घर तथा संरचना — संरचनाको क्षेत्रफल'),C('building','घर तथा संरचना — प्रकार'),C('built','घर तथा संरचना — निर्माण मिति','date'),C('buildingCost','घर तथा संरचना — लागत मूल्य','money'),C('total','जग्गा तथा संरचनाको जम्मा परल मूल्य','calc'),C('revalued','पुनर्मूल्याङ्कन — मिति','date'),C('newValue','पुनर्मूल्याङ्कन — मूल्य','money'),C('note','कैफियत')],
  calc:r=>({total:(r.landCost||0)+(r.buildingCost||0)}),sign:['फाँटवाला','प्रधानाध्यापक'],perRowPrint:true},
 f35:{form:'फा. ३५',title:'हस्तान्तरण फाराम',cols:[C('number','हस्तान्तरण फाराम नं.'),C('date','मिति','date'),C('decision','हस्तान्तरण गर्ने निर्णय नं.'),C('decisionDate','हस्तान्तरण गर्ने निर्णय मिति','date'),C('recipient','हस्तान्तरण गरिएको विद्यालय वा संघ संस्थाको नाम'),C('code','जिन्सी वर्गीकरण संकेत नं.'),C('ledgerPage','जिन्सी खाता पाना नं.'),C('item','सामानको नाम'),C('spec','स्पेसिफिकेशन'),C('idNo','सामानको पहिचान नं.'),C('modelNo','सामानको मोडेल नं.'),C('unit','इकाई'),C('qty','परिमाण','number'),C('value','जम्मा परल मूल्य','money'),C('received','सुरु प्राप्त मिति','date'),C('condition','मालसामानको भौतिक अवस्था'),C('giver','सामान बुझाउनेको नाम'),C('receiver','सामान बुझिलिनेको नाम')],
  doc:{by:'number',head:['decision','number','decisionDate','date','recipient','giver','receiver'],cols:['code','ledgerPage','item','spec','idNo','modelNo','unit','qty','value','received','condition'],text:()=>'यस विद्यालयको तपसिल अनुसारको मालसामान हस्तान्तरण गरिएको छ।'},sign:['सामान बुझाउने','हस्तान्तरण गर्ने प्रधानाध्यापक','सामान बुझिलिने','सामान बुझिलिने कार्यालय प्रमुख'],perRowPrint:true},
 f38:{form:'फा. ३८',title:'अख्तियारी पत्र',cols:[C('ref','प.सं.'),C('number','च.नं.'),C('date','मिति','date'),C('body','अख्तियारी दिने नगर / गाउँ कार्यपालिका'),C('subhead','बजेट उपशीर्षक नं.'),C('code','खर्च संकेत नं.'),C('head','खर्च शीर्षकको नाम'),C('total','अख्तियारी रकम — वार्षिक बजेट रकम रु.','calc'),C('federal','अख्तियारी रकम — संघीय सरकार','money'),C('province','अख्तियारी रकम — प्रदेश सरकार','money'),C('local','अख्तियारी रकम — स्थानीय तह','money'),C('other','अख्तियारी रकम — अन्य','money')],calc:r=>({total:(r.federal||0)+(r.province||0)+(r.local||0)+(r.other||0)}),
  doc:{by:'number',head:['body','date','ref','number','subhead'],cols:['code','head','total','federal','province','local','other'],sum:['total','federal','province','local','other'],subject:'खर्च गर्ने अख्तियारी प्रदान गरिएको सम्बन्धमा।',text:()=>'तपाईंलाई तपसिल बमोजिमको रकम (त्यसमा हुने थप / घट समेत) खर्च गर्ने अख्तियारी प्रदान गरिएको छ। प्रचलित कानून अनुसार खर्च गर्नु गराउनु हुन र नियमानुसार लेखा राखी प्रतिवेदन गर्ने र लेखापरीक्षण गराउनु होला।'},sign:['अख्तियारी दिने'],perRowPrint:true},
 f39:{form:'फा. ३९',title:'बजेट निकासा माग पत्र',cols:[C('ref','प.सं.'),C('number','च.नं.'),C('date','मिति','date'),C('body','पत्र पाउने नगर / गाउँ कार्यपालिका'),C('authority','अख्तियारी नं.'),C('subhead','बजेट उपशीर्षक नं.'),C('subheadName','बजेट उपशीर्षकको नाम'),C('code','खर्च संकेत'),C('source','स्रोत'),C('period','कुन चौमासिक / महिनाको'),C('amount','बजेट रु.','money'),{...C('bank','विद्यालयको बैंक र शाखा'),pick:'bank'},C('account','बैंक खाता नं.'),C('attach','संलग्न कागजातहरू')],
  doc:{by:'number',head:['ref','number','date','body'],cols:[],subject:'बजेट रकम निकासा गरिदिने सम्बन्धमा।',text:(r,{fy,rs,list,bank})=>'प्रस्तुत विषयमा यस विद्यालयको आर्थिक वर्ष '+fy+' को बजेट उपशीर्षक नं. '+gap(r.subhead)+(r.subheadName?' ('+r.subheadName+')':'')+' तर्फको '+gap(r.period)+' बजेट रु. '+rs(list.reduce((a,x)=>a+(x.amount||0),0))+' निकासा गरी विद्यालयको '+gap(r.bank||bank.name)+' मा रहेको बैंक खाता नं. '+gap(r.account||bank.accountNo)+' मा जम्मा गरिदिनु हुन देहाय बमोजिमका कागजातहरू संलग्न गरी अनुरोध गर्दछु।',after:list=>[['संलग्न कागजातहरू',list.map(r=>r.attach).filter(Boolean).join(', ')]]},sign:['प्रधानाध्यापक'],perRowPrint:true},
 f40:{form:'फा. ४०',title:'बजेट निकासा पत्र',cols:[C('ref','प.सं.'),C('number','च.नं.'),C('date','मिति','date'),C('body','निकासा दिने नगर / गाउँ कार्यपालिका'),C('demandNo','निकासा माग पत्रको च.नं.'),C('letter','निकासाको विवरण'),{...C('bankRef','जम्मा गरिएको बैंक खाता'),pick:'account'},C('subhead','बजेट उपशीर्षक नं.'),C('source','स्रोत'),C('period','अवधि / पटक'),C('code','खर्च शीर्षक नं.'),C('head','खर्च शीर्षकको नाम'),C('amount','निकासा रकम रु.','money'),C('note','कैफियत')],
  doc:{by:'number',head:['body','date','ref','number','subhead'],cols:['code','head','amount','note'],sum:['amount'],words:'amount',subject:'बजेट निकासा रकम सम्बन्धमा।',text:(r,{rs,list})=>'प्रस्तुत विषयमा त्यस विद्यालयको च.नं. '+gap(r.demandNo)+' को बजेट निकासा माग फाराम अनुसार (त्यसमा हुने थप / घट समेत) देहाय बमोजिम '+gap(r.period)+' अवधिको निकासा रकम रु. '+rs(list.reduce((a,x)=>a+(x.amount||0),0))+' बैंकको खाता नं. '+gap(r.bankRef)+' मा जम्मा गरिएको छ। प्रचलित कानून अनुसार खर्च गर्नु गराउनु हुन र नियमानुसार लेखा राखी प्रतिवेदन गर्ने र लेखापरीक्षण गराउनु होला।'},sign:['निकासा दिने'],perRowPrint:true}
});

const text=(v,max=200)=>String(v??'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,max);
export function cleanRegisterRow(formId,input,fyKey){
 const f=REGISTER_FORMS[formId];if(!f)throw new RangeError('फाराम भेटिएन');
 const r={id:/^[A-Za-z0-9_-]{1,40}$/.test(String(input.id??''))?String(input.id):'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)};
 for(const c of f.cols){
  const v=input[c.key];
  if(c.type==='calc'||c.type==='blank')continue;
  if(c.type==='money')r[c.key]=typeof v==='number'?Math.max(0,Math.round(v)):toPaisa(v??'');
  else if(c.type==='number'){const t=ascii(v??'').trim();if(t!==''&&!/^\d+(\.\d{1,3})?$/.test(t))throw new RangeError(c.label+': संख्या मिलेन');r[c.key]=t===''?0:Number(t)}
  else if(c.type==='date'){const t=text(v,20);r[c.key]=t?parseBsDate(t,null).date:''}
  else r[c.key]=text(v);
 }
 if(!f.cols.some(c=>c.type!=='calc'&&r[c.key]))throw new RangeError('खाली पङ्क्ति राख्न मिल्दैन');
 return r;
}
// Rows with computed columns (and running balance for petty cash).
export function computedRows(formId,rows){
 const f=REGISTER_FORMS[formId];let bal=0;
 return rows.map(r=>{const x={...r,...(f.calc?f.calc(r):{})};if(f.running){bal+=(r.received||0)-(r.paid||0);x.balance=bal}return x});
}
export function registerTable(formId,rows){
 const f=REGISTER_FORMS[formId],R=n=>({money:n});
 const list=computedRows(formId,rows);
 const cell=(c,r)=>c.type==='money'||(c.type==='calc'&&c.key!=='days')?R(r[c.key]||0):c.type==='number'?String(r[c.key]??''):(r[c.key]??'');
 const headers=['क्र.सं.',...f.cols.map(c=>c.label)];
 const out=list.map((r,i)=>[i+1,...f.cols.map(c=>cell(c,r))]);
 const moneyCols=f.cols.filter(c=>c.type==='money'||c.type==='calc');
 const foot=list.length&&moneyCols.length?['जम्मा',...f.cols.map(c=>f.running&&c.key==='balance'?R(list.at(-1).balance):moneyCols.includes(c)?R(list.reduce((a,r)=>a+(r[c.key]||0),0)):'')]:null;
 return {id:formId,form:f.form,title:f.title,headers,rows:out,foot,note:f.note??''};
}

// One printed sheet of a form that has `doc`.
// `blank` prints it with nothing filled in: dots in the letter and `lines` empty lines in the table.
export function registerSheet(formId,rows,index,{fy='',bank={},blank='',lines=0}={}){
 const f=REGISTER_FORMS[formId],d=f.doc,all=computedRows(formId,rows),at=all[index],R=n=>({money:n}),col=k=>f.cols.find(c=>c.key===k),rs=n=>blank||rupees(n);
 const list=text(at[d.by])?all.filter(r=>text(r[d.by])===text(at[d.by])):[at],first=d.numbered===false?0:1,sum=k=>list.reduce((a,r)=>a+(r[k]||0),0);
 const head=d.head.map(k=>[col(k).label,list.map(r=>r[k]).find(Boolean)??'']);
 const cell=(k,r)=>{const c=col(k);return c.type==='money'||c.type==='calc'?R(r[k]||0):c.type==='number'?(r[k]?String(r[k]):''):(r[k]??'')};
 const table=d.cols.length?{headers:[...(first?['क्र.सं.']:[]),...d.cols.map(k=>col(k).label)],rows:list.map((r,i)=>[...(first?[i+1]:[]),...d.cols.map(k=>cell(k,r))]),foot:null}:null;
 const line=(label,values)=>table.headers.map((_,i)=>{const k=d.cols[i-first];return k in values?R(values[k]):i===(first?2:4)?label:''});
 if(d.vat){table.rows.push(Object.assign(line('जम्मा रकम',{amount:sum('amount')}),{total:true}),line('मु.अ.कर (१३%)',{amount:sum('vat')}));table.foot=line('कुल जम्मा रकम',{amount:sum('amount')+sum('vat')})}
 else if(d.sum)table.foot=line('जम्मा',Object.fromEntries(d.sum.map(k=>[k,sum(k)])));
 if(blank&&table){const clear=r=>Object.assign(r.map(c=>c&&typeof c==='object'?'':c),{total:r.total});table.rows=[...Array.from({length:lines},()=>Array(table.headers.length).fill('')),...table.rows.slice(1).map(clear)];table.foot=table.foot&&clear(table.foot)}
 return {head,table,subject:d.subject??'',text:d.text?.(at,{fy,rs,list,bank})??'',after:d.after?.(list,rs)??[],words:d.words?sum(d.words):null};
}

// ---------- automatic forms ----------
// Form 1: income on the left, spending on the right. `last` is the year before the budget year (its budget is the
// revised estimate) and `before` the year before that (its entries are the actual figures). Either may be missing.
export function budgetForm(book,{last=null,before=null}={}){
 const R=n=>({money:n}),sum=m=>Object.values(m??{}).reduce((a,b)=>a+(b||0),0),same=(a,b)=>a.code?a.code===b.code:a.id===b.id;
 const side=(kind,map)=>book.heads[kind].map(h=>{
  const old=last?.book.heads[kind].find(x=>same(h,x)),older=before?headMatrix(before.book,before.vouchers,kind).find(r=>same(h,r.head)):null;
  return {code:h.code,name:h.name,actual:before?older?.total??0:h.past?.before??0,revised:last?sum(old&&last.book[map]?.[old.id]):h.past?.budget??0,approved:sum(book[map]?.[h.id])};
 }).filter(r=>r.actual||r.revised||r.approved);
 const typed=k=>[...book.heads.income,...book.heads.expense].some(h=>h.past?.[k]),hasBefore=!!before||typed('before'),hasLast=!!last||typed('budget');
 const inc=side('income','incomeEstimate'),exp=side('expense','budget'),cells=r=>r?[r.code,r.name,hasBefore?R(r.actual):'',hasLast?R(r.revised):'',R(r.approved)]:['','','','',''];
 const all=(list,k)=>list.reduce((a,r)=>a+r[k],0),foot=list=>['','कुल जम्मा',hasBefore?R(all(list,'actual')):'',hasLast?R(all(list,'revised')):'',R(all(list,'approved'))];
 const cols=(side,x)=>['शीर्षक नं.','शीर्षकको नाम','गत आ.व. को यथार्थ '+x,'चालु आ.व. को संशोधित '+x,'स्वीकृत रकम'].map(n=>side+' — '+n);
 const need=all(exp,'approved')-all(inc,'approved');
 return {id:'f1',blankZero:true,form:'फा. १',title:'वार्षिक बजेट तर्जुमा फाराम',headers:[...cols('आय','आय'),...cols('व्यय','व्यय'),'कैफियत'],rows:Array.from({length:Math.max(inc.length,exp.length)},(_,i)=>[...cells(inc[i]),...cells(exp[i]),'']),foot:[...foot(inc),...foot(exp),''],sign:['तयार गर्ने','प्रधानाध्यापक','वि.व्य.स. अध्यक्ष'],
  note:(need>0?'⚠ अनुमानित आयभन्दा व्यय बजेट रु. '+rupees(need)+' बढी छ (घाटा बजेट)।':'आयभन्दा व्यय बजेट बढी छैन।')+(hasLast&&hasBefore?'':' अघिल्ला वर्षको रकम सेटिङको "गत वर्षको रकम" मा एकपटक राखेपछि यहाँ आफैं आउँछ।')};
}
// Form 2: teacher salary demand from the V47 Salary Book (calculated rows for the period).
export function salaryDemandForm(salaryCalc,months,{dress=false}={}){
 const R=n=>({money:Math.round(n*100)}),rows=salaryCalc.included.map((t,i)=>{
  const fest=t.festivalAllowance||0,[,level,rank]=/^(.*?शि\.)\s*(.+)$/.exec(String(t.rank||'').trim())??[null,t.rank,''];
  const pay=[t.scale*months,t.gradeAmount*months,t.mahangi*months,t.local*months,t.ht*months,dress?0:fest,dress?fest:0,0],added=[t.epfAdd*months,t.insAdd*months,0,(t.incentive+(t.ssfAdd||0))*months];
  const sum=list=>list.reduce((a,b)=>a+b,0);
  return [i+1,t.name,t.post||'',level||'',rank||'',t.appType||'',...pay.map(R),R(sum(pay)),...added.map(R),R(sum(pay)+sum(added)),t.daysWorked<30?t.daysWorked+' दिन':''];
 });
 const sum=i=>({money:rows.reduce((a,r)=>a+r[i].money,0)});
 return {id:'f2',blankZero:true,form:'फा. २',title:'शिक्षक तलब माग फाराम',headers:['सि.नं.','नाम','पद','तह','श्रेणी','किसिम (स्थायी / अस्थायी / राहत / लियन / अन्य)','सुरु तलब स्केल','ग्रेड','महँगी भत्ता','स्थानीय भत्ता','प्रधानाध्यापक भत्ता','चाडपर्व खर्च','पोशाक खर्च','योगदानमा आधारित पेन्सन / उपदान','जम्मा (७ देखि १४)','क.सं. कोष थप','बिमा थप','योगदानमा आधारित पेन्सन / उपदान थप','अन्य','कुल जम्मा (१५ देखि १९)','कैफियत'],
  rows,foot:rows.length?['','जम्मा','','','','',...Array.from({length:14},(_,i)=>sum(i+6)),'']:null,sign:['तयार गर्ने','प्रधानाध्यापक'],note:'तलब विवरण Salary को तलब किताबबाट आएको हो (दिन मिलान समेत)। "अन्य" महलमा प्रोत्साहन भत्ता'+(salaryCalc.included.some(t=>t.ssfAdd)?' र सामाजिक सुरक्षा कोषको विद्यालय योगदान (२०%)':'')+' छ।'};
}

// The 2076 manual as the page shows it: its own chapters (खण्ड) and all forty forms, each once.
// Item: [form number or '', name, where it opens]. Where: report:id, reg:id, tab:id, entry:type, set:id, blank:id, receipts.
export const MANUAL_TOPICS=Object.freeze([
 {id:'budget',no:'४',title:'बजेट तर्जुमा',parts:[['',[['','बजेट राख्ने वा सच्याउने','set:budget'],[1,'वार्षिक बजेट तर्जुमा फाराम','reg:f1']]]]},
 {id:'release',no:'५',title:'बजेट निकासा माग',parts:[['',[[2,'शिक्षक तलब माग फाराम','reg:f2'],[38,'अख्तियारी पत्र','reg:f38'],[39,'बजेट निकासा माग पत्र','reg:f39'],[40,'बजेट निकासा पत्र','reg:f40']]]]},
 {id:'ledger',no:'६',title:'आय-व्ययको लेखाङ्कन',parts:[
  ['६.१.१ आम्दानी लेखाङ्कन',[[3,'नगदी / प्राप्ति रसिद','receipts'],[4,'रसिद नियन्त्रण खाता','reg:f4'],[5,'आम्दानी गोश्वारा भौचर','entry:income'],[6,'मासिक आम्दानी खाता','report:income_month'],[7,'वार्षिक आम्दानी खाता','report:income_year'],[8,'शुल्क दर्ता किताब','reg:f8']]],
  ['६.१.२ खर्च लेखाङ्कन',[[9,'खर्च गोश्वारा भौचर','entry:expense'],['','तलब भौचर','tab:payroll'],[10,'मासिक खर्च खाता','report:expense_month'],[11,'वार्षिक खर्च खाता','report:expense_year'],[12,'बैंक नगदी किताब','report:cashbook'],[13,'बजेट खाता','report:budget'],[14,'खर्चको फाँटवारी','report:faatwari'],[15,'फर्छ्योट गर्न बाँकी पेश्कीको मास्केवारी','report:advance_pending'],[16,'बैंक हिसाब मिलान विवरण','report:bankrec'],[17,'सन्तुलन परीक्षण','report:trial'],[18,'पेश्की सहायक खाता','report:advance_ledger'],[19,'गोश्वारा धरौटी खाता','report:deposit_goshwara'],[20,'व्यक्तिगत धरौटी खाता','report:deposit_personal'],[21,'धरौटीको वित्तीय विवरण','report:deposit_statement'],[22,'अन्तरदेशीय भ्रमण आदेश','reg:f22'],[23,'दैनिक तथा भ्रमण खर्चको बिल','reg:f23'],[24,'सानो नगदी कोषको विवरण','reg:f24']]]]},
 {id:'statements',no:'७',title:'वित्तीय प्रतिवेदन',parts:[['',[[25,'मासिक आय व्यय विवरण','report:ie_month'],[26,'चौमासिक आय व्यय विवरण','report:ie_quarter'],[27,'वार्षिक आय व्यय विवरण','report:ie_year'],[28,'वासलात','report:balance_sheet']]]]},
 {id:'stock',no:'८',title:'जिन्सी तथा सम्पत्ति व्यवस्थापन',parts:[['',[['','सामान आयो वा गयो लेख्ने','tab:stock'],[29,'माग फाराम','reg:f29'],[30,'खरिद आदेश','reg:f30'],[31,'दाखिला प्रतिवेदन','report:stock_receipts'],[32,'खर्च भएर नजाने (खप्ने मालसामान) सामानको जिन्सी खाता','report:stock_nonconsumable'],[33,'खर्च भएर जाने (नखप्ने मालसामान) सामानको जिन्सी खाता','report:stock_consumable'],[34,'घर जग्गाको लगत किताब','reg:f34'],[35,'हस्तान्तरण फाराम','reg:f35'],[36,'जिन्सी मौज्दातको वार्षिक विवरण','report:stock_annual'],[37,'जिन्सी निरीक्षण फाराम','report:stock_inspection']]]]},
 {id:'audit',no:'९',title:'आन्तरिक नियन्त्रण र लेखापरीक्षण',parts:[
  ['',[['','हिसाब मिल्यो कि जाँच्ने र सबै एकैपटक प्रिन्ट गर्ने','tab:audit']]],
  ['लेखापरीक्षकलाई दिने वित्तीय विवरण (NPSAS)',[['','१. प्राप्ति र भुक्तानीको वार्षिक प्रतिवेदन','report:npsas'],['','२. प्राप्ति र भुक्तानीका टिप्पणीहरू','report:npsas_notes'],['','३. बजेट तुलनात्मक विवरण','report:npsas_budget'],['','४. सम्पत्ति रजिस्टर','report:asset_register'],['','५. विस्तृत आर्थिक विवरण','report:npsas_activity'],['','६. लेखा नीति तथा टिप्पणीहरू','doc:policy'],['','७. लिखित प्रतिनिधित्व पत्र','doc:letter']]],
  ['वर्ष सकिएको ३० दिनभित्र बुझाउने (दिग्दर्शन ११.३ र ११.४)',[['','वार्षिक आय व्यय विवरण (फा. २७)','report:ie_year'],['','असारको खर्चको फाँटवारी (फा. १४)','report:faatwari:month:3'],['','असारको पेश्कीको मास्केवारी (फा. १५)','report:advance_pending:month:3'],['','असारको बैंक हिसाब मिलान (फा. १६)','report:bankrec:month:3'],['','सन्तुलन परीक्षण (फा. १७)','report:trial:year:'],['','गोश्वारा धरौटी (फा. १९)','report:deposit_goshwara'],['','व्यक्तिगत धरौटी (फा. २०)','report:deposit_personal'],['','धरौटीको वित्तीय विवरण (फा. २१)','report:deposit_statement:year:'],['','वासलात (फा. २८)','report:balance_sheet'],['','बेरुजु फर्छ्यौट प्रगति विवरण','doc:beruju'],['','जिन्सी मौज्दातको वार्षिक विवरण (फा. ३६)','report:stock_annual'],['','जिन्सी निरीक्षण फाराम (फा. ३७)','report:stock_inspection'],['','घर जग्गाको लगत किताब (फा. ३४)','reg:f34']]],
  ['सामाजिक परीक्षण (मापदण्ड २०७८)',[['','अनुसूची १: विद्यालयले दिने विवरण','doc:social1'],['','अनुसूची २: सामाजिक परीक्षण प्रतिवेदन','doc:social2']]],
  ['अन्य',[['','सच्याइएका र रद्द भौचरको अभिलेख','report:audit_trail']]]]},
 {id:'other',no:'११',title:'विविध',parts:[['',[['','सवारी लगबुक (खाली फाराम)','blank:vehicle'],['','बैंक जमानत (खाली फाराम)','blank:guarantee']]],
  ['सहायक विवरण (निर्देशिकामा फाराम नं. नभएका)',[['','भौचर किताब','report:vouchers'],['','दैनिक लेखा','report:daily'],['','बैंक खाताअनुसार मौज्दात','report:bank_summary'],['','मासिक बैंक नगदी सारांश','report:cash_summary'],['','एउटा शीर्षकको मासिक विवरण','report:head_month'],['','छानेका महिनाको आय व्यय','report:ie_range']]]]}
]);
export const MANUAL_FORMS=Object.freeze(MANUAL_TOPICS.flatMap(t=>t.parts.flatMap(([,items])=>items)).filter(x=>x[0]).sort((a,b)=>a[0]-b[0]));
export const RECEIPT_HEADERS=Object.freeze(['क्र.सं.','प्राप्ति संकेत नं.','प्राप्ति शीर्षक विवरण','वापत / प्रयोजन','रकम रु.','प्राप्तिको माध्यम','चेक वा अन्य वित्तीय उपकरण नं.']);
export const receiptTypes=new Set(['income','deposit_in']);
export {VOUCHER_TYPES};
