// V47 school accounts: the remaining forms of विद्यालय लेखाङ्कन दिग्दर्शन, २०७६.
// Manual registers (one Firestore document per form and year) plus a map of all 40 forms.
import {ascii,toPaisa,rupees,parseBsDate,headMatrix,MONTH_NAMES,VOUCHER_TYPES} from './accounts-core.mjs';

// type: text | date | money | number | calc (computed, not stored) | blank (printed empty, for signing by hand)
// doc: printed as the manual's own sheet: `head` once above the table, `cols` in the table, all rows with the same number together.
const C=(key,label,type='text')=>({key,label,type});
export const REGISTER_FORMS=Object.freeze({
 f4:{form:'फा. ४',title:'रसिद नियन्त्रण खाता',cols:[C('date','मिति','date'),C('detail','विवरण'),C('code','ठेली संकेत'),C('inFrom','प्राप्त — देखि'),C('inTo','प्राप्त — सम्म'),C('inCount','प्राप्त — थान','number'),C('outFrom','निकासा — देखि'),C('outTo','निकासा — सम्म'),C('outCount','निकासा — थान','number'),C('receiver','बुझिलिने — नाम'),C('receiverSign','बुझिलिने — सही','blank'),C('giver','बुझाउने — नाम'),C('giverSign','बुझाउने — सही','blank'),C('balFrom','बाँकी — देखि'),C('balTo','बाँकी — सम्म'),C('balCount','बाँकी — थान','number'),C('certifier','प्रमाणित गर्ने — नाम'),C('certifierSign','प्रमाणित गर्ने — सही','blank'),C('note','कैफियत')],sign:['तयार गर्ने','प्रधानाध्यापक']},
 f8:{form:'फा. ८',title:'शुल्क दर्ता किताब',cols:[C('cls','कक्षा'),C('roll','रोल नं.'),C('student','विद्यार्थीको नाम थर'),...MONTH_NAMES.map((n,i)=>C('m'+(i+1),n,'money')),C('total','जम्मा','calc')],calc:r=>({total:MONTH_NAMES.reduce((a,_,i)=>a+(r['m'+(i+1)]||0),0)}),note:'सामुदायिक विद्यालयमा कानुनले अनुमति दिएको शुल्क मात्र। प्रत्येक रकमको रसिद (फा. ३) काट्नुहोस्।'},
 f22:{form:'फा. २२',title:'भ्रमण आदेश',cols:[C('number','आदेश नं.'),C('date','आदेश मिति','date'),C('staffName','भ्रमण गर्नेको नाम'),C('staffCode','कर्मचारी संकेत'),C('position','पद'),C('destination','गन्तव्य'),C('purpose','उद्देश्य'),C('start','जाने मिति','date'),C('end','फर्कने मिति','date'),C('mode','साधन'),C('advance','माग पेश्की','money'),C('note','अन्य विवरण')],sign:['भ्रमण गर्ने','स्वीकृत गर्ने','हाजिरीमा जनाउने'],perRowPrint:true},
 f23:{form:'फा. २३',title:'दैनिक तथा भ्रमण खर्च बिल',cols:[C('orderNo','भ्रमण आदेश नं.'),C('staffName','नाम'),C('fromPlace','देखि स्थान'),C('fromDate','देखि मिति','date'),C('toPlace','सम्म स्थान'),C('toDate','सम्म मिति','date'),C('means','साधन'),C('fare','भ्रमण खर्च','money'),C('days','दिन','number'),C('rate','दैनिक भत्ता दर','money'),C('da','दैनिक भत्ता','calc'),C('miscDetail','फुटकर विवरण'),C('misc','फुटकर','money'),C('total','कुल','calc'),C('note','कैफियत')],
  calc:r=>{const da=Math.round((r.days||0)*(r.rate||0));return {da,total:(r.fare||0)+da+(r.misc||0)}},sign:['बिल पेश गर्ने','जाँच गर्ने','स्वीकृत गर्ने'],perRowPrint:true},
 f24:{form:'फा. २४',title:'सानो नगदी कोष विवरण',cols:[C('date','मिति','date'),C('head','खर्च शीर्षक'),C('detail','विवरण'),C('billNo','बिल नं.'),C('received','प्राप्ति','money'),C('paid','भुक्तानी','money'),C('balance','बाँकी','calc'),C('purpose','प्रयोजन')],running:true},
 f29:{form:'फा. २९',title:'माग फाराम',cols:[C('number','माग नं.'),C('date','मिति','date'),C('item','सामानको नाम'),C('spec','स्पेसिफिकेशन'),C('qty','सामानको परिमाण','number'),C('unit','इकाई'),C('issued','निकासी सामानको परिमाण','number'),C('ledgerPage','जिन्सी खाता पाना नं.'),C('requester','माग गर्ने'),C('purpose','प्रयोजन'),C('note','कैफियत')],
  doc:{head:['number','date','requester','purpose'],cols:['item','spec','qty','unit','issued','ledgerPage','note']},sign:['माग गर्ने','जिन्सीमा चढाउने','आदेश दिने','मालसामान बुझिलिने'],perRowPrint:true},
 f30:{form:'फा. ३०',title:'खरिद आदेश',cols:[C('number','खरिद आदेश नं.'),C('date','मिति','date'),C('supplier','आपूर्तिकर्ता व्यक्ति / फर्म'),C('address','ठेगाना'),C('phone','फोन नं.'),C('pan','मु.अ.कर / PAN नं.'),C('regNo','संस्था दर्ता नं.'),C('decisionNo','खरिद सम्बन्धी निर्णय नं.'),C('decisionDate','निर्णय मिति','date'),C('demandNo','माग नं.'),C('code','जि.व. संकेत नं.'),C('item','सामानको विवरण'),C('spec','स्पेसिफिकेशन'),C('unit','एकाइ'),C('qty','परिमाण','number'),C('rate','मूल्य / दर','money'),C('amount','जम्मा','calc'),C('vat','मु.अ.कर रकम','money'),C('head','बजेट शीर्षक'),C('due','दाखिला गर्ने मिति','date'),C('note','कैफियत')],
  doc:{head:['supplier','number','address','date','phone','decisionNo','pan','decisionDate','regNo','due'],cols:['code','item','spec','unit','qty','rate','amount','note'],vat:true},calc:r=>({amount:Math.round((r.qty||0)*(r.rate||0))}),sign:['फाँटवाला','प्रधानाध्यापक','आपूर्तिकर्ता (दस्तखत र छाप)'],perRowPrint:true},
 f34:{form:'फा. ३४',title:'घर जग्गाको लगत किताब',cols:[C('district','जग्गा रहेको स्थान — जिल्ला'),C('local','जग्गा रहेको स्थान — स्थानीय तह'),C('ward','जग्गा रहेको स्थान — वडा नं.'),C('sheet','जग्गाको विवरण — नक्सा सिट नं.'),C('kitta','जग्गाको विवरण — कित्ता नं.'),C('area','जग्गाको विवरण — क्षेत्रफल'),C('kind','जग्गाको विवरण — किसिम'),C('owner','जग्गा धनी — नाम'),C('certificate','जग्गा धनी — प्रमाणपत्र नं.'),C('acquired','जग्गा प्राप्त हुँदाको — मिति','date'),C('landCost','जग्गा प्राप्त हुँदाको — मूल्य','money'),
  C('covered','घर तथा संरचना — चर्चेको जग्गाको क्षेत्रफल'),C('floor','घर तथा संरचना — संरचनाको क्षेत्रफल'),C('building','घर तथा संरचना — प्रकार'),C('built','घर तथा संरचना — निर्माण मिति','date'),C('buildingCost','घर तथा संरचना — लागत मूल्य','money'),C('total','जग्गा तथा संरचनाको जम्मा परल मूल्य','calc'),C('revalued','पुनर्मूल्याङ्कन — मिति','date'),C('newValue','पुनर्मूल्याङ्कन — मूल्य','money'),C('note','कैफियत')],
  calc:r=>({total:(r.landCost||0)+(r.buildingCost||0)}),sign:['फाँटवाला','प्रधानाध्यापक'],perRowPrint:true},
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
 const foot=list.length&&moneyCols.length&&!f.running?['जम्मा',...f.cols.map(c=>moneyCols.includes(c)?R(list.reduce((a,r)=>a+(r[c.key]||0),0)):'')]:null;
 return {id:formId,form:f.form,title:f.title,headers,rows:out,foot,note:f.note??''};
}

// One printed sheet (forms 29 and 30): every row that carries the same number goes on it.
export function registerSheet(formId,rows,index){
 const f=REGISTER_FORMS[formId],all=computedRows(formId,rows),at=all[index],R=n=>({money:n}),col=k=>f.cols.find(c=>c.key===k);
 const list=text(at.number)?all.filter(r=>text(r.number)===text(at.number)):[at];
 const head=f.doc.head.map(k=>[col(k).label,list.map(r=>r[k]).find(Boolean)??'']);
 const body=list.map((r,i)=>[i+1,...f.doc.cols.map(k=>{const c=col(k);return c.type==='money'||c.type==='calc'?R(r[k]||0):c.type==='number'?(r[k]?String(r[k]):''):(r[k]??'')})]);
 const table={headers:['क्र.सं.',...f.doc.cols.map(k=>col(k).label)],rows:body,foot:null};
 if(f.doc.vat){const at=f.doc.cols.indexOf('amount')+1,sum=list.reduce((a,r)=>a+(r.amount||0),0),vat=list.reduce((a,r)=>a+(r.vat||0),0);
  const line=(label,n)=>table.headers.map((_,i)=>i===2?label:i===at?R(n):'');table.rows.push(line('जम्मा रकम',sum),line('मु.अ.कर',vat));table.foot=line('कुल जम्मा',sum+vat)}
 return {head,table};
}

// ---------- automatic forms ----------
// Form 1: income on the left, spending on the right. `last` is the year before the budget year (its budget is the
// revised estimate) and `before` the year before that (its entries are the actual figures). Either may be missing.
export function budgetForm(book,{last=null,before=null}={}){
 const R=n=>({money:n}),sum=m=>Object.values(m??{}).reduce((a,b)=>a+(b||0),0),same=(a,b)=>a.code?a.code===b.code:a.id===b.id;
 const side=(kind,map)=>book.heads[kind].map(h=>{
  const old=last?.book.heads[kind].find(x=>same(h,x)),older=before?headMatrix(before.book,before.vouchers,kind).find(r=>same(h,r.head)):null;
  return {code:h.code,name:h.name,actual:older?.total??0,revised:sum(old&&last.book[map]?.[old.id]),approved:sum(book[map]?.[h.id])};
 }).filter(r=>r.actual||r.revised||r.approved);
 const inc=side('income','incomeEstimate'),exp=side('expense','budget'),cells=r=>r?[r.code,r.name,before?R(r.actual):'',last?R(r.revised):'',R(r.approved)]:['','','','',''];
 const all=(list,k)=>list.reduce((a,r)=>a+r[k],0),foot=list=>['','जम्मा',before?R(all(list,'actual')):'',last?R(all(list,'revised')):'',R(all(list,'approved'))];
 const cols=(side,x)=>[x+' शीर्षक नं.',x+' शीर्षकको नाम','गत वर्षको यथार्थ '+x,'चालु वर्षको संशोधित अनुमान','स्वीकृत रकम'].map(n=>side+' — '+n);
 const need=all(exp,'approved')-all(inc,'approved');
 return {id:'f1',blankZero:true,form:'फा. १',title:'वार्षिक बजेट तर्जुमा',headers:[...cols('आय','आय'),...cols('व्यय','खर्च'),'कैफियत'],rows:Array.from({length:Math.max(inc.length,exp.length)},(_,i)=>[...cells(inc[i]),...cells(exp[i]),'']),foot:[...foot(inc),...foot(exp),''],sign:['तयार गर्ने','प्रधानाध्यापक','वि.व्य.स. अध्यक्ष'],
  note:(need>0?'⚠ अनुमानित आयभन्दा व्यय बजेट रु. '+rupees(need)+' बढी छ (घाटा बजेट)।':'आयभन्दा व्यय बजेट बढी छैन।')+(last&&before?'':' पोर्टलमा अघिल्ला वर्षको हिसाब नभएकाले त्यसका महल खाली छन्।')};
}
// Form 2: teacher salary demand from the V47 Salary Book (calculated rows for the period).
export function salaryDemandForm(salaryCalc,months,{dress=false}={}){
 const R=n=>({money:Math.round(n*100)}),rows=salaryCalc.included.map((t,i)=>{
  const fest=t.festivalAllowance||0,[,level,rank]=/^(.*?शि\.)\s*(.+)$/.exec(String(t.rank||'').trim())??[null,t.rank,''];
  const pay=[t.scale*months,t.gradeAmount*months,t.mahangi*months,t.local*months,t.ht*months,0,dress?fest:0,0,t.incentive*months+(dress?0:fest)],added=[t.epfAdd*months,t.insAdd*months,0,(t.ssfAdd||0)*months];
  const sum=list=>list.reduce((a,b)=>a+b,0);
  return [i+1,[t.name,t.post].filter(Boolean).join(', '),level||'',rank||'',t.appType||'',...pay.map(R),R(sum(pay)),...added.map(R),R(sum(pay)+sum(added)),t.daysWorked<30?t.daysWorked+' दिन':''];
 });
 const sum=i=>({money:rows.reduce((a,r)=>a+r[i].money,0)});
 return {id:'f2',blankZero:true,form:'फा. २',title:'शिक्षक तलब माग फाराम',headers:['सि.नं.','शिक्षकको नाम र पद','तह','श्रेणी','नियुक्तिको किसिम',...['सुरु तलब','ग्रेड','महँगी भत्ता','स्थानीय भत्ता','प्र.अ. भत्ता','बिरामी / बिदा खर्च','पोशाक','योगदानमा आधारित निवृत्तिभरण / उपदान','अन्य भत्ता','जम्मा'].map(x=>'तलब भत्ता — '+x),...['कर्मचारी सञ्चयकोष','बिमा','योगदानमा आधारित निवृत्तिभरण','अन्य'].map(x=>'थप रकम — '+x),'कुल जम्मा','कैफियत'],
  rows,foot:rows.length?['','जम्मा','','','',...Array.from({length:15},(_,i)=>sum(i+5)),'']:null,sign:['तयार गर्ने','प्रधानाध्यापक'],note:'तलब विवरण Salary को तलब किताबबाट आएको हो (दिन मिलान समेत)। अन्य भत्तामा प्रोत्साहन'+(dress?'':' र चाडपर्व')+' भत्ता छ।'+(salaryCalc.included.some(t=>t.ssfAdd)?' अन्य थपमा सामाजिक सुरक्षा कोषको विद्यालय योगदान (२०%) छ।':'')};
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
 {id:'stock',no:'८',title:'जिन्सी तथा सम्पत्ति व्यवस्थापन',parts:[['',[['','सामान आयो वा गयो लेख्ने','tab:stock'],[29,'माग फाराम','reg:f29'],[30,'खरिद आदेश','reg:f30'],[31,'दाखिला प्रतिवेदन','report:stock_receipts'],[32,'खर्च भएर नजाने (खप्ने) जिन्सी सामान खाता','report:stock_nonconsumable'],[33,'खर्च भएर जाने (नखप्ने) जिन्सी सामान खाता','report:stock_consumable'],[34,'घर जग्गाको लगत किताब','reg:f34'],[35,'हस्तान्तरण फाराम','reg:f35'],[36,'जिन्सी मौज्दातको वार्षिक विवरण','report:stock_annual'],[37,'जिन्सी निरीक्षण फाराम','report:stock_inspection']]]]},
 {id:'audit',no:'९',title:'आन्तरिक नियन्त्रण र लेखापरीक्षण',parts:[['',[['','लेखापरीक्षणका सबै फाराम एकैपटक','tab:audit'],['','सच्याइएका र रद्द भौचरको अभिलेख','report:audit_trail'],['','बेरुजु फर्छ्योट (खाली फाराम)','blank:irregularity']]]]},
 {id:'other',no:'११',title:'विविध',parts:[['',[['','सवारी लगबुक (खाली फाराम)','blank:vehicle'],['','बैंक जमानत (खाली फाराम)','blank:guarantee']]],
  ['सहायक विवरण (निर्देशिकामा फाराम नं. नभएका)',[['','भौचर किताब','report:vouchers'],['','दैनिक लेखा','report:daily'],['','बैंक खाताअनुसार मौज्दात','report:bank_summary'],['','मासिक बैंक नगदी सारांश','report:cash_summary'],['','एउटा शीर्षकको मासिक विवरण','report:head_month'],['','छानेका महिनाको आय व्यय','report:ie_range']]]]}
]);
export const MANUAL_FORMS=Object.freeze(MANUAL_TOPICS.flatMap(t=>t.parts.flatMap(([,items])=>items)).filter(x=>x[0]).sort((a,b)=>a[0]-b[0]));
export const RECEIPT_HEADERS=Object.freeze(['क्र.सं.','प्राप्ति संकेत नं.','प्राप्ति शीर्षक विवरण','वापत / प्रयोजन','रकम रु.','प्राप्तिको माध्यम','चेक वा अन्य वित्तीय उपकरण नं.']);
export const receiptTypes=new Set(['income','deposit_in']);
export {VOUCHER_TYPES};
