// V47 school accounts: the remaining forms of विद्यालय लेखाङ्कन दिग्दर्शन, २०७६.
// Manual registers (one Firestore document per form and year) plus a map of all 40 forms.
import {ascii,toPaisa,rupees,parseBsDate,SOURCES,MONTH_NAMES,FISCAL_MONTHS,VOUCHER_TYPES} from './accounts-core.mjs';

// type: text | date | money | number | calc (computed, not stored)
const C=(key,label,type='text')=>({key,label,type});
export const REGISTER_FORMS=Object.freeze({
 f4:{form:'फा. ४',title:'रसिद नियन्त्रण खाता',cols:[C('date','मिति','date'),C('detail','विवरण'),C('code','ठेली संकेत'),C('inFrom','प्राप्त — देखि'),C('inTo','प्राप्त — सम्म'),C('inCount','प्राप्त — थान','number'),C('outFrom','निकासा — देखि'),C('outTo','निकासा — सम्म'),C('outCount','निकासा — थान','number'),C('receiver','बुझिलिने नाम'),C('giver','बुझाउने नाम'),C('balFrom','बाँकी — देखि'),C('balTo','बाँकी — सम्म'),C('balCount','बाँकी — थान','number'),C('note','कैफियत')],sign:['बुझिलिने सही','बुझाउने सही','प्रमाणित गर्ने']},
 f8:{form:'फा. ८',title:'शुल्क दर्ता किताब',cols:[C('student','विद्यार्थीको नाम'),C('cls','कक्षा'),...FISCAL_MONTHS.map(m=>C('m'+m,MONTH_NAMES[m-1],'money')),C('total','जम्मा','calc')],calc:r=>({total:FISCAL_MONTHS.reduce((a,m)=>a+(r['m'+m]||0),0)}),note:'सामुदायिक विद्यालयमा कानुनले अनुमति दिएको शुल्क मात्र। प्रत्येक रकमको रसिद (फा. ३) काट्नुहोस्।'},
 f22:{form:'फा. २२',title:'भ्रमण आदेश',cols:[C('number','आदेश नं.'),C('date','आदेश मिति','date'),C('staffName','भ्रमण गर्नेको नाम'),C('staffCode','कर्मचारी संकेत'),C('position','पद'),C('destination','गन्तव्य'),C('purpose','उद्देश्य'),C('start','जाने मिति','date'),C('end','फर्कने मिति','date'),C('mode','साधन'),C('advance','माग पेश्की','money'),C('note','अन्य विवरण')],sign:['भ्रमण गर्ने','स्वीकृत गर्ने','हाजिरीमा जनाउने'],perRowPrint:true},
 f23:{form:'फा. २३',title:'दैनिक तथा भ्रमण खर्च बिल',cols:[C('orderNo','भ्रमण आदेश नं.'),C('staffName','नाम'),C('fromPlace','देखि स्थान'),C('fromDate','देखि मिति','date'),C('toPlace','सम्म स्थान'),C('toDate','सम्म मिति','date'),C('means','साधन'),C('fare','भ्रमण खर्च','money'),C('days','दिन','number'),C('rate','दैनिक भत्ता दर','money'),C('da','दैनिक भत्ता','calc'),C('miscDetail','फुटकर विवरण'),C('misc','फुटकर','money'),C('total','कुल','calc'),C('note','कैफियत')],
  calc:r=>{const da=Math.round((r.days||0)*(r.rate||0));return {da,total:(r.fare||0)+da+(r.misc||0)}},sign:['बिल पेश गर्ने','जाँच गर्ने','स्वीकृत गर्ने'],perRowPrint:true},
 f24:{form:'फा. २४',title:'सानो नगदी कोष विवरण',cols:[C('date','मिति','date'),C('head','खर्च शीर्षक'),C('detail','विवरण'),C('billNo','बिल नं.'),C('received','प्राप्ति','money'),C('paid','भुक्तानी','money'),C('balance','बाँकी','calc'),C('purpose','प्रयोजन')],running:true},
 f29:{form:'फा. २९',title:'माग फाराम',cols:[C('number','माग नं.'),C('date','मिति','date'),C('item','सामान'),C('spec','स्पेसिफिकेशन'),C('unit','एकाइ'),C('qty','माग परिमाण','number'),C('requester','माग गर्ने'),C('purpose','प्रयोजन'),C('note','कैफियत')],sign:['माग गर्ने','सिफारिस गर्ने','स्वीकृत गर्ने','जिन्सी शाखा']},
 f30:{form:'फा. ३०',title:'खरिद आदेश',cols:[C('number','आदेश नं.'),C('date','मिति','date'),C('demandNo','माग नं.'),C('supplier','आपूर्तिकर्ता'),C('pan','PAN/VAT'),C('item','सामान'),C('unit','एकाइ'),C('qty','परिमाण','number'),C('rate','दर','money'),C('amount','रकम','calc'),C('head','बजेट शीर्षक'),C('due','दाखिला गर्ने मिति','date'),C('note','कैफियत')],calc:r=>({amount:Math.round((r.qty||0)*(r.rate||0))}),sign:['तयार गर्ने','स्वीकृत गर्ने','आपूर्तिकर्ता']},
 f34:{form:'फा. ३४',title:'घर जग्गाको लगत किताब',cols:[C('district','जिल्ला'),C('local','स्थानीय तह'),C('ward','वडा'),C('sheet','नक्सा सिट'),C('kitta','कित्ता'),C('area','क्षेत्रफल'),C('kind','किसिम'),C('owner','धनी'),C('certificate','प्रमाणपत्र'),C('acquired','प्राप्त मिति','date'),C('landCost','जग्गा लागत','money'),C('building','संरचना / भवन'),C('built','निर्माण मिति','date'),C('buildingCost','संरचना लागत','money'),C('total','जम्मा लागत','calc'),C('note','कैफियत')],calc:r=>({total:(r.landCost||0)+(r.buildingCost||0)})},
 f35:{form:'फा. ३५',title:'हस्तान्तरण फाराम',cols:[C('number','फाराम नं.'),C('date','मिति','date'),C('decision','निर्णय नं. / मिति'),C('recipient','प्राप्तकर्ता'),C('ledgerPage','खाता पाना'),C('item','सामान'),C('spec','स्पेसिफिकेशन / मोडेल'),C('unit','एकाइ'),C('qty','परिमाण','number'),C('value','परल मूल्य','money'),C('condition','अवस्था'),C('giver','बुझाउने'),C('receiver','बुझ्ने')],sign:['बुझाउने','बुझ्ने','प्रमाणित गर्ने'],perRowPrint:true},
 f38:{form:'फा. ३८',title:'अख्तियारी पत्र अभिलेख',cols:[C('number','नं.'),C('date','मिति','date'),C('ref','पत्र सन्दर्भ'),C('body','निकाय'),C('subhead','बजेट उपशीर्षक'),C('code','खर्च संकेत'),C('head','शीर्षक'),C('federal','संघ','money'),C('province','प्रदेश','money'),C('local','स्थानीय','money'),C('other','अन्य','money'),C('total','वार्षिक जम्मा','calc')],calc:r=>({total:(r.federal||0)+(r.province||0)+(r.local||0)+(r.other||0)})},
 f39:{form:'फा. ३९',title:'बजेट निकासा माग पत्र',cols:[C('number','माग नं.'),C('date','मिति','date'),C('ref','पत्र सन्दर्भ'),C('authority','अख्तियारी नं.'),C('subhead','उपशीर्षक'),C('code','खर्च संकेत'),C('source','स्रोत'),C('period','अवधि'),C('amount','माग रकम','money'),C('attach','संलग्न प्रमाण')],sign:['तयार गर्ने','प्रधानाध्यापक']},
 f40:{form:'फा. ४०',title:'बजेट निकासा भएको अभिलेख',cols:[C('number','नं.'),C('date','मिति','date'),C('demandNo','माग नं.'),C('letter','निकासा पत्र'),C('bankRef','बैंक सन्दर्भ'),C('subhead','उपशीर्षक'),C('code','खर्च संकेत'),C('head','शीर्षक'),C('source','स्रोत'),C('period','अवधि'),C('amount','निकासा रकम','money'),C('note','कैफियत')]}
});

const text=(v,max=200)=>String(v??'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,max);
export function cleanRegisterRow(formId,input,fyKey){
 const f=REGISTER_FORMS[formId];if(!f)throw new RangeError('फाराम भेटिएन');
 const r={id:/^[A-Za-z0-9_-]{1,40}$/.test(String(input.id??''))?String(input.id):'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)};
 for(const c of f.cols){
  const v=input[c.key];
  if(c.type==='calc')continue;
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
 const foot=list.length&&moneyCols.length&&!f.running?['जम्मा',...f.cols.map(c=>moneyCols.includes(c)?R(list.reduce((a,r)=>a+(r[c.key]||0),0)):'')]:null;
 return {id:formId,form:f.form,title:f.title,headers,rows:out,foot,note:f.note??''};
}

// ---------- automatic forms ----------
// Form 1: annual budget (income estimate and expense budget by source).
export function budgetForm(book){
 const R=n=>({money:n}),src=Object.keys(SOURCES),out=[];
 const part=(label,heads,map)=>{let t=Object.fromEntries(src.map(s=>[s,0]));
  for(const h of heads){const m=map?.[h.id]??{},sum=src.reduce((a,s)=>a+(m[s]||0),0);if(!sum)continue;src.forEach(s=>t[s]+=m[s]||0);out.push([label,h.code,h.name,...src.map(s=>R(m[s]||0)),R(sum)])}
  out.push(['','','जम्मा '+label,...src.map(s=>R(t[s])),R(src.reduce((a,s)=>a+t[s],0))]);return src.reduce((a,s)=>a+t[s],0)};
 const inc=part('आय',book.heads.income,book.incomeEstimate),exp=part('व्यय',book.heads.expense,book.budget);
 return {id:'f1',form:'फा. १',title:'वार्षिक बजेट (आय व्यय तर्जुमा)',headers:['','संकेत','शीर्षक',...src.map(s=>SOURCES[s]),'जम्मा'],rows:out,foot:null,
  note:inc<exp?'⚠ अनुमानित आयभन्दा व्यय बजेट रु. '+rupees(exp-inc)+' बढी छ (घाटा बजेट)।':'आयभन्दा व्यय बजेट बढी छैन।'};
}
// Form 2: teacher salary demand from the V47 Salary Book (calculated rows for the period).
export function salaryDemandForm(salaryCalc,months){
 const R=n=>({money:Math.round(n*100)}),rows=salaryCalc.included.map((t,i)=>{
  const basic=t.scale*months,grade=t.gradeAmount*months,mahangi=t.mahangi*months,local=t.local*months,ht=t.ht*months,inc=t.incentive*months,fest=t.festivalAllowance;
  const sub=basic+grade+mahangi+local+ht+inc+fest,epf=(t.epfAdd+(t.ssfAdd||0))*months,ins=t.insAdd*months;
  return [i+1,t.name,t.post||'',t.rank||'',t.appType||'',R(basic),R(grade),R(mahangi),R(local),R(ht),R(inc),R(fest),R(sub),R(epf),R(ins),R(sub+epf+ins),t.daysWorked<30?t.daysWorked+' दिन':''];
 });
 const sum=i=>({money:rows.reduce((a,r)=>a+r[i].money,0)});
 return {id:'f2',form:'फा. २',title:'शिक्षक तलब माग फाराम',headers:['क्र.सं.','नाम','पद','दर्जा','किसिम','सुरु तलब','ग्रेड','महँगी भत्ता','स्थानीय भत्ता','प्र.अ. भत्ता','प्रोत्साहन','चाडपर्व/पोशाक','जम्मा','सञ्चयकोष थप','बिमा थप','कुल जम्मा','कैफियत'],
  rows,foot:rows.length?['','जम्मा','','','',...[5,6,7,8,9,10,11,12,13,14,15].map(sum),'']:null,note:'तलब विवरण "Salary Setup" को तलब किताबबाट आएको हो (दिन मिलान समेत)।'+(salaryCalc.included.some(t=>t.ssfAdd)?' सञ्चयकोष थपमा सामाजिक सुरक्षा कोषको विद्यालय योगदान (२०%) समेत छ।':'')};
}

// The 2076 manual as the page shows it: its own chapters (खण्ड) and all forty forms, each once.
// Item: [form number or '', name, where it opens]. Where: report:id, reg:id, tab:id, entry:type, set:id, blank:id, receipts.
export const MANUAL_TOPICS=Object.freeze([
 {id:'budget',no:'४',title:'बजेट तर्जुमा',parts:[['',[['','बजेट राख्ने वा सच्याउने','set:budget'],[1,'वार्षिक बजेट तर्जुमा','reg:f1']]]]},
 {id:'release',no:'५',title:'बजेट निकासा माग',parts:[['',[[2,'शिक्षक तलब माग फाराम','reg:f2'],[38,'अख्तियारी पत्र','reg:f38'],[39,'बजेट निकासा माग पत्र','reg:f39'],[40,'बजेट निकासा भएको पत्र','reg:f40']]]]},
 {id:'ledger',no:'६',title:'आय-व्ययको लेखाङ्कन',parts:[
  ['६.१.१ आम्दानी लेखाङ्कन',[[3,'नगदी / प्राप्ति रसिद','receipts'],[4,'रसिद नियन्त्रण खाता','reg:f4'],[5,'आम्दानी गोश्वारा भौचर','entry:income'],[6,'मासिक आम्दानी खाता','report:income_month'],[7,'वार्षिक आम्दानी खाता','report:income_year'],[8,'शुल्क दर्ता किताब','reg:f8']]],
  ['६.१.२ खर्च लेखाङ्कन',[[9,'खर्च गोश्वारा भौचर','entry:expense'],['','तलब भौचर','tab:payroll'],[10,'मासिक खर्च खाता','report:expense_month'],[11,'वार्षिक खर्च खाता','report:expense_year'],[12,'बैंक नगदी किताब','report:cashbook'],[13,'बजेट खाता','report:budget'],[14,'खर्चको फाँटवारी','report:faatwari'],[15,'फर्छ्योट गर्न बाँकी पेश्कीको मास्केवारी','report:advance_pending'],[16,'बैंक हिसाब मिलान विवरण','report:bankrec'],[17,'सन्तुलन परीक्षण','report:trial'],[18,'पेश्की सहायक खाता','report:advance_ledger'],[19,'गोश्वारा धरौटी खाता','report:deposit_goshwara'],[20,'व्यक्तिगत धरौटी खाता','report:deposit_personal'],[21,'धरौटीको वित्तीय विवरण','report:deposit_statement'],[22,'भ्रमण आदेश','reg:f22'],[23,'दैनिक तथा भ्रमण खर्च बिल','reg:f23'],[24,'सानो नगदी कोष विवरण','reg:f24']]]]},
 {id:'statements',no:'७',title:'वित्तीय प्रतिवेदन',parts:[['',[[25,'मासिक आय व्यय विवरण','report:ie_month'],[26,'चौमासिक आय व्यय विवरण','report:ie_quarter'],[27,'वार्षिक आय व्यय विवरण','report:ie_year'],[28,'वासलात','report:balance_sheet']]]]},
 {id:'stock',no:'८',title:'जिन्सी तथा सम्पत्ति व्यवस्थापन',parts:[['',[['','सामान आयो वा गयो लेख्ने','tab:stock'],[29,'माग फाराम','reg:f29'],[30,'खरिद आदेश','reg:f30'],[31,'दाखिला प्रतिवेदन','report:stock_receipts'],[32,'खप्ने जिन्सी सामान खाता','report:stock_consumable'],[33,'नखप्ने जिन्सी सामान खाता','report:stock_nonconsumable'],[34,'घर जग्गाको लगत किताब','reg:f34'],[35,'हस्तान्तरण फाराम','reg:f35'],[36,'जिन्सी मौज्दातको वार्षिक विवरण','report:stock_annual'],[37,'जिन्सी निरीक्षण फाराम','report:stock_inspection']]]]},
 {id:'audit',no:'९',title:'आन्तरिक नियन्त्रण र लेखापरीक्षण',parts:[['',[['','लेखापरीक्षणका सबै फाराम एकैपटक','tab:audit'],['','सच्याइएका र रद्द भौचरको अभिलेख','report:audit_trail'],['','बेरुजु फर्छ्योट (खाली फाराम)','blank:irregularity']]]]},
 {id:'other',no:'११',title:'विविध',parts:[['',[['','सवारी लगबुक (खाली फाराम)','blank:vehicle'],['','बैंक जमानत (खाली फाराम)','blank:guarantee']]],
  ['सहायक विवरण (निर्देशिकामा फाराम नं. नभएका)',[['','भौचर किताब','report:vouchers'],['','दैनिक लेखा','report:daily'],['','बैंक खाताअनुसार मौज्दात','report:bank_summary'],['','मासिक बैंक नगदी सारांश','report:cash_summary'],['','एउटा शीर्षकको मासिक विवरण','report:head_month'],['','छानेका महिनाको आय व्यय','report:ie_range']]]]}
]);
export const MANUAL_FORMS=Object.freeze(MANUAL_TOPICS.flatMap(t=>t.parts.flatMap(([,items])=>items)).filter(x=>x[0]).sort((a,b)=>a[0]-b[0]));
export const RECEIPT_HEADERS=Object.freeze(['क्र.सं.','प्राप्ति संकेत नं.','प्राप्ति शीर्षक विवरण','वापत / प्रयोजन','रकम रु.','प्राप्तिको माध्यम','चेक वा अन्य वित्तीय उपकरण नं.']);
export const receiptTypes=new Set(['income','deposit_in']);
export {VOUCHER_TYPES};
