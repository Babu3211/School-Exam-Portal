// V47 school accounts (विद्यालय लेखाङ्कन दिग्दर्शन, २०७६): simple entry forms on top of a
// double-entry journal. Amounts are integer paisa. Pure functions, no Firestore here.

export const SOURCES=Object.freeze({federal:'संघीय अनुदान',province:'प्रदेश अनुदान',local:'स्थानीय तह अनुदान',internal:'आन्तरिक आम्दानी',other:'अन्य स्रोत',equal:'समानीकरण अनुदान',donation:'चन्दा / दान',org:'अन्य संघ संस्था'});
// A federal grant is told apart by its head: equalisation 13311, capital 13313 or a capital expense head.
export function sourceColumn(source,head){
 if(source==='federal')return head?.code==='13311'?'equal':head?.code==='13313'||head?.kind==='capital'?'capital':'current';
 return ['internal','other'].includes(source)&&head?.id==='i_donation'?'donation':source;
}
// Nepali fiscal year: Shrawan (4) … Asar (3).
export const FISCAL_MONTHS=Object.freeze([4,5,6,7,8,9,10,11,12,1,2,3]);
export const MONTH_NAMES=Object.freeze(['बैशाख','जेठ','असार','साउन','भदौ','असोज','कात्तिक','मंसिर','पुष','माघ','फागुन','चैत']);
export const QUARTERS=Object.freeze([{id:1,name:'प्रथम चौमासिक (साउन–कात्तिक)',months:[4,5,6,7]},{id:2,name:'दोस्रो चौमासिक (मंसिर–फागुन)',months:[8,9,10,11]},{id:3,name:'तेस्रो चौमासिक (चैत–असार)',months:[12,1,2,3]}]);

// Default heads: codes that appear in the 2076 manual; every school can edit names/codes and add heads.
export const DEFAULT_INCOME_HEADS=Object.freeze([
 ['i_grant_eq','13311','समानीकरण अनुदान'],['i_grant_cur','13312','सशर्त चालु अनुदान'],['i_grant_cap','13313','सशर्त पुँजीगत अनुदान'],
 ['i_rent','14151','विद्यालय सम्पत्तिको भाडाबाट प्राप्त आय'],['i_edu','14223','शिक्षा क्षेत्रको आम्दानी'],
 ['i_donation','','चन्दा/दान/सहयोग'],['i_interest','','बैंक ब्याज'],['i_other','','अन्य आम्दानी'],
 ['i_beruju','15111','बेरुजु फिर्ता'],['i_refund','15112','निकासा फिर्ता'],['i_advref','15113','पेश्की फिर्ता (गत वर्ष)']
].map(([id,code,name])=>({id,code,name})));
export const DEFAULT_EXPENSE_HEADS=Object.freeze([
 ['e_salary','21111','पारिश्रमिक शिक्षक/कर्मचारी','recurrent'],['e_dearness','21132','महँगी भत्ता','recurrent'],
 ['e_utility','22111','पानी तथा बिजुली','recurrent'],['e_stationery','22311','मसलन्द तथा कार्यालय सामग्री','recurrent'],
 ['e_books','22313','पुस्तक तथा सामग्री खर्च','recurrent'],['e_software','22412','सूचना प्रणाली तथा सफ्टवेयर सञ्चालन खर्च','recurrent'],
 ['e_misc','22711','विविध खर्च','recurrent'],['e_scholar','27211','छात्रवृत्ति','recurrent'],
 ['e_building','31112','भवन निर्माण','capital'],['e_furniture','31115','फर्निचर तथा फिक्स्चर','capital'],['e_machine','31122','मेसिनरी तथा औजार','capital']
].map(([id,code,name,kind])=>({id,code,name,kind})));
// The full government list the school's own Excel uses. Added on request (settings button), by code.
export const OFFICIAL_INCOME_HEADS=Object.freeze([['13311','समानीकरण अनुदान'],['13312','सशर्त चालु अनुदान'],['13313','सशर्त पुँजीगत अनुदान'],['14119','लगानीबाट प्राप्त ब्याज तथा लाभांश'],['14121','वित्तीय निकायबाट प्राप्त लाभांश'],['14151','सरकारी सम्पत्तिको बहालबाट प्राप्त आय'],['14211','कृषि उत्पादनको बिक्रीबाट प्राप्त रकम'],['14212','सरकारी सम्पत्तिको बिक्रीबाट प्राप्त रकम'],['14213','अन्य बिक्रीबाट प्राप्त रकम'],['14223','शिक्षा क्षेत्रको आम्दानी'],['14229','अन्य प्रशासनिक सेवा शुल्क'],['14312','प्रशासनिक दण्ड जरिवाना र जफत'],['14411','चालु हस्तान्तरण'],['14421','पुँजीगत हस्तान्तरण'],['15111','बेरुजु'],['15112','निकासा फिर्ता'],['15113','पेश्की फिर्ता']]);
export const OFFICIAL_EXPENSE_HEADS=Object.freeze([['21111','पारिश्रमिक शिक्षक/कर्मचारी'],['21121','पोशाक'],['21123','औषधी उपचार खर्च'],['21131','स्थानीय भत्ता'],['21132','महँगी भत्ता'],['21134','बैठक भत्ता'],['21135','शिक्षक/कर्मचारी प्रोत्साहन पुरस्कार'],['21139','अन्य भत्ता'],['21211','कर्मचारीको सामाजिक सुरक्षा कोष खर्च'],['21212','कर्मचारीको योगदानमा आधारित निवृत्तिभरण तथा उपदान कोष खर्च'],['21213','कर्मचारीको योगदानमा आधारित बीमा कोष खर्च'],['21214','कर्मचारी कल्याण कोष'],['22111','पानी तथा बिजुली'],['22112','सञ्चार महसुल'],['22212','इन्धन (कार्यालय प्रयोजन)'],['22213','सवारी साधन मर्मत खर्च'],['22214','बिमा तथा नवीकरण खर्च'],['22221','मेसिनरी तथा औजार सञ्चालन तथा सम्भार खर्च'],['22231','निर्मित सार्वजनिक सम्पत्तिको मर्मत सम्भार खर्च'],['22311','मसलन्द तथा कार्यालय सामग्री'],['22312','पशुपंक्षीको आहार'],['22313','पुस्तक तथा सामग्री खर्च'],['22315','पत्रपत्रिका, छपाइ तथा सूचना प्रकाशन खर्च'],['22411','सेवा र परामर्श खर्च'],['22412','सूचना प्रणाली तथा सफ्टवेयर सञ्चालन खर्च'],['22413','करार सेवा शुल्क'],['22511','शिक्षक/कर्मचारी तालिम खर्च'],['22512','सीप विकास तथा जनचेतना तालिम तथा गोष्ठी खर्च'],['22521','उत्पादन सामग्री/सेवा'],['22529','विविध कार्यक्रम खर्च'],['22612','भ्रमण खर्च'],['22619','अन्य भ्रमण खर्च'],['22711','विविध खर्च'],['27211','छात्रवृत्ति'],['28142','घरभाडा'],['28143','सवारी साधन तथा मेसिन/औजार भाडा'],['31112','गैर आवासीय भवन निर्माण/खरिद'],['31113','निर्मित भवनको संरचनात्मक सुधार'],['31114','जग्गा विकास कार्य'],['31115','फर्निचर तथा फिक्स्चर'],['31121','सवारी साधन'],['31122','मेसिनरी तथा औजार'],['31134','कम्प्युटर सफ्टवेयर निर्माण तथा खरिद खर्च'],['31159','अन्य सार्वजनिक निर्माण'],['31411','जग्गा प्राप्ति खर्च']]);
// Adds only codes the school does not have; existing heads, names and budgets stay as they are.
export function missingOfficialHeads(heads){
 const pick=(kind,list,make)=>{const codes=new Set(heads[kind].map(h=>ascii(h.code).trim())),ids=new Set(heads[kind].map(h=>h.id));return list.filter(([code])=>!codes.has(code)&&!ids.has(kind[0]+'_'+code)).map(make)};
 return {income:pick('income',OFFICIAL_INCOME_HEADS,([code,name])=>({id:'i_'+code,code,name})),expense:pick('expense',OFFICIAL_EXPENSE_HEADS,([code,name])=>({id:'e_'+code,code,name,kind:code[0]==='3'?'capital':'recurrent'}))};
}

export const VOUCHER_TYPES=Object.freeze({
 income:{name:'आम्दानी',form:'आम्दानी गोश्वारा भौचर (फाराम ५)'},
 expense:{name:'खर्च',form:'खर्च गोश्वारा भौचर (फाराम ९)'},
 advance_issue:{name:'पेश्की दिने',form:'खर्च गोश्वारा भौचर (फाराम ९)'},
 advance_settle:{name:'पेश्की फर्छ्योट',form:'खर्च गोश्वारा भौचर (फाराम ९)'},
 deposit_in:{name:'धरौटी प्राप्त',form:'आम्दानी गोश्वारा भौचर (फाराम ५)'},
 deposit_out:{name:'धरौटी फिर्ता',form:'खर्च गोश्वारा भौचर (फाराम ९)'},
 deposit_forfeit:{name:'धरौटी सदरस्याहा (आम्दानीमा)',form:'आम्दानी गोश्वारा भौचर (फाराम ५)'},
 cash_withdraw:{name:'बैंकबाट नगद झिकेको',form:'गोश्वारा भौचर'},
 cash_deposit:{name:'नगद बैंकमा जम्मा',form:'गोश्वारा भौचर'},
 bank_transfer:{name:'बैंक खाताबीच रकमान्तर',form:'गोश्वारा भौचर'},
 tds_pay:{name:'कर कट्टी (TDS) दाखिला',form:'खर्च गोश्वारा भौचर (फाराम ९)'}
});

const NE='०१२३४५६७८९';
export const ascii=s=>String(s??'').replace(/[०-९]/g,d=>String(NE.indexOf(d)));
export const nepaliDigits=s=>String(s??'').replace(/[0-9]/g,d=>NE[d]);
// Whole paisa. ("n|0" would cut every amount above Rs 2,14,74,836.)
const whole=n=>Math.trunc(Number(n)||0);
export const toPaisa=v=>{const t=ascii(v).replace(/,/g,'').trim();if(t==='')return 0;if(!/^\d+(\.\d{1,2})?$/.test(t))throw new RangeError('रकम मिलेन: '+v);return Math.round(Number(t)*100)};
export const rupees=p=>(Number(p||0)/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
export const partyKey=s=>String(s??'').trim().replace(/\s+/g,' ').toLowerCase();

// FY '2083-84' → BS date range checks. Date strings are 'YYYY-MM-DD' (ASCII or Nepali digits).
export function parseBsDate(value,fyKey){
 const m=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(ascii(value).trim());
 if(!m)throw new RangeError('मिति २०८३-०४-१५ जस्तो लेख्नुहोस्');
 const y=+m[1],mo=+m[2],d=+m[3];
 if(mo<1||mo>12||d<1||d>32)throw new RangeError('मिति मिलेन');
 if(fyKey){const start=+fyKey.slice(0,4);if(!((y===start&&mo>=4)||(y===start+1&&mo<=3)))throw new RangeError('मिति यो आर्थिक वर्ष ('+nepaliDigits(fyKey.replace('-','/'))+') भित्र हुनुपर्छ')}
 return {date:y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0'),month:mo};
}
export const fiscalIndex=month=>FISCAL_MONTHS.indexOf(month);

// ---------------- journal ----------------
export function moneyAccount(v){return v.mode==='cash'?'cash':'bank:'+(v.bankId||'main')}
// Returns [{acct,dr,cr,source,headId}] for one active voucher; throws if unbalanced or invalid.
export function journalLines(v){
 const L=[],dr=(acct,amt,x={})=>amt&&L.push({acct,dr:amt,cr:0,...x}),cr=(acct,amt,x={})=>amt&&L.push({acct,dr:0,cr:amt,...x});
 const amt=whole(v.amount),src={source:v.source||'internal'},money=moneyAccount(v),party=partyKey(v.party);
 switch(v.type){
  case 'income':dr(money,amt,src);cr('inc:'+v.headId,amt,{...src,headId:v.headId});break;
  case 'expense':{const tds=whole(v.tds);if(tds>amt)throw new RangeError('कर कट्टी खर्चभन्दा बढी भयो');dr('exp:'+v.headId,amt,{...src,headId:v.headId});cr(money,amt-tds,src);cr('tds',tds);break}
  case 'advance_issue':if(!party)throw new RangeError('पेश्की लिनेको नाम चाहिन्छ');dr('adv:'+party,amt,src);cr(money,amt,src);break;
  case 'advance_settle':{
   if(!party)throw new RangeError('पेश्की फर्छ्योट गर्नेको नाम चाहिन्छ');
   const lines=(v.lines||[]).filter(l=>whole(l.amount)>0),bills=lines.reduce((a,l)=>a+whole(l.amount),0),ret=whole(v.returned),extra=whole(v.extraPaid);
   const cleared=bills+ret-extra;if(cleared<=0)throw new RangeError('फर्छ्योट रकम शून्य भयो');
   for(const l of lines)dr('exp:'+l.headId,whole(l.amount),{...src,headId:l.headId});
   dr(money,ret,src);cr(money,extra,src);cr('adv:'+party,cleared,src);break}
  case 'deposit_in':if(!party)throw new RangeError('धरौटी राख्नेको नाम चाहिन्छ');dr(money,amt);cr('dep:'+party,amt);break;
  case 'deposit_out':if(!party)throw new RangeError('धरौटी फिर्ता लिनेको नाम चाहिन्छ');dr('dep:'+party,amt);cr(money,amt);break;
  case 'deposit_forfeit':if(!party)throw new RangeError('धरौटीवालाको नाम चाहिन्छ');dr('dep:'+party,amt);cr('inc:'+v.headId,amt,{...src,headId:v.headId});break;
  case 'cash_withdraw':dr('cash',amt);cr('bank:'+(v.bankId||'main'),amt);break;
  case 'cash_deposit':dr('bank:'+(v.bankId||'main'),amt);cr('cash',amt);break;
  // Money moved between the school's own accounts: neither income nor expense.
  case 'bank_transfer':if(!v.toBankId||v.toBankId===(v.bankId||'main'))throw new RangeError('पैसा जाने बैंक खाता अर्को हुनुपर्छ');dr('bank:'+v.toBankId,amt);cr('bank:'+(v.bankId||'main'),amt);break;
  case 'tds_pay':dr('tds',amt);cr(money,amt);break;
  default:throw new RangeError('भौचरको प्रकार मिलेन');
 }
 const d=L.reduce((a,l)=>a+l.dr,0),c=L.reduce((a,l)=>a+l.cr,0);
 if(!L.length||d!==c||d<=0)throw new RangeError('डेबिट र क्रेडिट बराबर भएन');
 return L;
}
export function voucherTotal(v){return journalLines(v).reduce((a,l)=>a+l.dr,0)}

// Validate & normalise a voucher entered in the form. Throws Nepali messages.
export function normaliseVoucher(input,{fyKey,heads,banks}){
 const v={...input};
 if(!VOUCHER_TYPES[v.type])throw new RangeError('भौचरको प्रकार छान्नुहोस्');
 const {date,month}=parseBsDate(v.date,fyKey);v.date=date;v.month=month;
 v.amount=typeof v.amount==='number'?v.amount:toPaisa(v.amount);
 v.tds=typeof v.tds==='number'?v.tds:toPaisa(v.tds);
 v.returned=typeof v.returned==='number'?v.returned:toPaisa(v.returned);
 v.extraPaid=typeof v.extraPaid==='number'?v.extraPaid:toPaisa(v.extraPaid);
 v.mode=v.mode==='cash'?'cash':'bank';
 if(['cash_withdraw','cash_deposit','bank_transfer'].includes(v.type))v.mode='bank';
 // Never guess the account: with several banks a wrong guess would spoil two balances.
 const known=id=>(banks||[]).some(b=>b.id===id);
 if(!v.bankId||!known(v.bankId)){if((banks||[]).length>1&&v.mode==='bank'&&v.type!=='deposit_forfeit')throw new RangeError('कुन बैंक खाता हो छान्नुहोस्');v.bankId=(banks?.[0]?.id)||'main'}
 if(v.type==='bank_transfer'){if(!known(v.toBankId))throw new RangeError('पैसा जाने बैंक खाता छान्नुहोस्')}else delete v.toBankId;
 v.source=SOURCES[v.source]?v.source:'internal';
 const inc=new Set((heads?.income||[]).map(h=>h.id)),exp=new Set((heads?.expense||[]).map(h=>h.id));
 if(['income','deposit_forfeit'].includes(v.type)&&!inc.has(v.headId))throw new RangeError('आम्दानी शीर्षक छान्नुहोस्');
 if(v.type==='expense'&&!exp.has(v.headId))throw new RangeError('खर्च शीर्षक छान्नुहोस्');
 if(v.type==='advance_settle'){
  v.lines=(v.lines||[]).map(l=>({headId:l.headId,amount:typeof l.amount==='number'?l.amount:toPaisa(l.amount)})).filter(l=>l.amount>0);
  if(v.lines.some(l=>!exp.has(l.headId)))throw new RangeError('बिलको खर्च शीर्षक छान्नुहोस्');
  v.amount=v.lines.reduce((a,l)=>a+l.amount,0)+v.returned-v.extraPaid;
 }else{delete v.lines;if(v.type!=='expense')v.tds=0;if(v.type!=='advance_settle'){v.returned=0;v.extraPaid=0}if(!(v.amount>0))throw new RangeError('रकम लेख्नुहोस्')}
 if(v.amount>1e13)throw new RangeError('रकम धेरै ठूलो भयो');
 for(const k of ['party','pan','chequeNo','receiptNo','bankVoucherNo','narration','activityCode','ledgerPage'])v[k]=String(v[k]??'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,k==='narration'?300:120);
 // What the advance is for (forms 14 and 15); left out when it is not known.
 if(v.type!=='advance_issue'||!exp.has(v.forHead))delete v.forHead;
 v.dueDate=v.type==='advance_issue'&&String(v.dueDate??'').trim()?parseBsDate(v.dueDate,null).date:'';
 if(v.dueDate&&v.dueDate<v.date)throw new RangeError('पेश्की बुझाउने अन्तिम मिति पेश्की दिएको मितिभन्दा अघि भयो');
 v.attachments=Math.max(0,Math.min(999,parseInt(ascii(v.attachments),10)||0));
 journalLines(v);
 return v;
}

// ---------------- ledger ----------------
const active=vs=>vs.filter(v=>v.status!=='cancelled');
export function sortVouchers(vs){return [...vs].sort((a,b)=>fiscalIndex(a.month)-fiscalIndex(b.month)||a.date.localeCompare(b.date)||a.no-b.no)}
export function openingLines(opening){
 const L=[],o=opening||{};
 if(o.cash)L.push({acct:'cash',dr:o.cash,cr:0});
 for(const [id,a] of Object.entries(o.banks||{}))if(a)L.push({acct:'bank:'+id,dr:a,cr:0});
 for(const a of o.advances||[])if(a.amount)L.push({acct:'adv:'+partyKey(a.party),dr:a.amount,cr:0,prior:true});
 for(const d of o.deposits||[])if(d.amount)L.push({acct:'dep:'+partyKey(d.party),dr:0,cr:d.amount});
 if(o.tds)L.push({acct:'tds',dr:0,cr:o.tds});
 const diff=L.reduce((s,l)=>s+l.dr-l.cr,0);
 if(diff)L.push({acct:'fund',dr:diff<0?-diff:0,cr:diff>0?diff:0});
 return L;
}
// Balances: positive = debit balance.
export function balances(book,vouchers,{uptoMonth=null}={}){
 const bal=new Map(),add=(a,n)=>bal.set(a,(bal.get(a)||0)+n);
 for(const l of openingLines(book.opening))add(l.acct,l.dr-l.cr);
 const limit=uptoMonth?fiscalIndex(uptoMonth):99;
 for(const v of active(vouchers))if(fiscalIndex(v.month)<=limit)for(const l of journalLines(v))add(l.acct,l.dr-l.cr);
 return bal;
}
export function accountName(acct,book){
 const [k,...r]=acct.split(':'),id=r.join(':');
 if(k==='cash')return 'नगद मौज्दात';
 if(k==='bank'){const b=(book.banks||[]).find(x=>x.id===id),label=[b?.name,b?.accountNo&&'('+b.accountNo+')'].filter(Boolean).join(' ');return 'बैंक मौज्दात'+(label?' — '+label:'')}
 if(k==='inc'){const h=book.heads.income.find(x=>x.id===id);return (h?.code?h.code+' ':'')+(h?.name||id)}
 if(k==='exp'){const h=book.heads.expense.find(x=>x.id===id);return (h?.code?h.code+' ':'')+(h?.name||id)}
 if(k==='adv')return 'पेश्की — '+displayParty(id,book);
 if(k==='dep')return 'धरौटी — '+displayParty(id,book);
 if(k==='tds')return 'कर कट्टी (TDS) तिर्न बाँकी';
 if(k==='fund')return 'सञ्चित कोष (शुरु मौज्दात)';
 return acct;
}
let partyNames=new WeakMap();
export function rememberParties(book,vouchers){const m=new Map();for(const a of [...(book.opening?.advances||[]),...(book.opening?.deposits||[])])m.set(partyKey(a.party),a.party);for(const v of vouchers)if(v.party)m.set(partyKey(v.party),v.party);partyNames.set(book,m);return m}
const displayParty=(k,book)=>partyNames.get(book)?.get(k)||k;

export function trialBalance(book,vouchers,opts){
 rememberParties(book,vouchers);
 const rows=[...balances(book,vouchers,opts)].filter(([,n])=>n).map(([acct,n])=>({acct,name:accountName(acct,book),dr:n>0?n:0,cr:n<0?-n:0}));
 const order=a=>['cash','bank','adv','exp','inc','dep','tds','fund'].indexOf(a.split(':')[0]);
 rows.sort((a,b)=>order(a.acct)-order(b.acct)||a.name.localeCompare(b.name));
 return {rows,dr:rows.reduce((s,r)=>s+r.dr,0),cr:rows.reduce((s,r)=>s+r.cr,0)};
}

// Form 12: bank cash book with running balances.
export function cashBook(book,vouchers,{bankId=null}={}){
 const o=book.opening||{},banks=bankId?[bankId]:(book.banks||[]).map(b=>b.id);
 let cash=o.cash||0,bank=banks.reduce((s,id)=>s+(o.banks?.[id]||0),0);
 const rows=[{opening:true,narration:'शुरु मौज्दात',cash,bank}];
 for(const v of sortVouchers(vouchers)){
  if(v.status==='cancelled'){rows.push({v,cancelled:true});continue}
  const L=journalLines(v),r={v,cashDr:0,cashCr:0,bankDr:0,bankCr:0,budgetCode:'',budget:0,advGiven:0,advSettled:0,priorSettled:0,miscDr:0,miscCr:0};
  for(const l of L){
   if(l.acct==='cash'){r.cashDr+=l.dr;r.cashCr+=l.cr}
   else if(l.acct.startsWith('bank:')&&banks.includes(l.acct.slice(5))){r.bankDr+=l.dr;r.bankCr+=l.cr}
   else if(l.acct.startsWith('exp:')){r.budget+=l.dr;r.budgetCode=[r.budgetCode,(book.heads.expense.find(h=>h.id===l.headId)?.code)||''].filter(Boolean).join(', ')}
   else if(l.acct.startsWith('adv:')){if(l.dr)r.advGiven+=l.dr;else{const prior=(o.advances||[]).some(a=>partyKey(a.party)===l.acct.slice(4));if(prior)r.priorSettled+=l.cr;else r.advSettled+=l.cr}}
   else if(!l.acct.startsWith('bank:')){r.miscDr+=l.dr;r.miscCr+=l.cr}
  }
  cash+=r.cashDr-r.cashCr;bank+=r.bankDr-r.bankCr;r.cash=cash;r.bank=bank;rows.push(r);
 }
 return {rows,cash,bank};
}

// Income or expense register / budget comparison by head, source and month.
export function headMatrix(book,vouchers,kind){
 const heads=kind==='income'?book.heads.income:book.heads.expense,prefix=kind==='income'?'inc:':'exp:';
 const m=new Map(heads.map(h=>[h.id,{head:h,months:Object.fromEntries(FISCAL_MONTHS.map(x=>[x,0])),sources:Object.fromEntries(Object.keys(SOURCES).map(s=>[s,0])),total:0}]));
 for(const v of active(vouchers))for(const l of journalLines(v)){
  if(!l.acct.startsWith(prefix))continue;
  const row=m.get(l.acct.slice(prefix.length));if(!row)continue;
  const n=kind==='income'?l.cr-l.dr:l.dr-l.cr;row.months[v.month]+=n;row.sources[l.source||'internal']+=n;row.total+=n;
 }
 return [...m.values()];
}
// Forms 14/25/26/27: approved, before period, this period, to date, remaining.
export function periodStatement(book,vouchers,months){
 const first=Math.min(...months.map(fiscalIndex)),last=Math.max(...months.map(fiscalIndex));
 const part=(kind,budgetMap)=>headMatrix(book,vouchers,kind).map(r=>{
  let before=0,during=0;for(const mo of FISCAL_MONTHS){const i=fiscalIndex(mo);if(i<first)before+=r.months[mo];else if(i<=last)during+=r.months[mo]}
  const approved=Object.values(budgetMap?.[r.head.id]||{}).reduce((a,b)=>a+whole(b),0);
  return {head:r.head,approved,before,during,toDate:before+during,remaining:approved-(before+during)};
 });
 const sum=(rows,k)=>rows.reduce((a,r)=>a+r[k],0);
 const income=part('income',book.incomeEstimate),expense=part('expense',book.budget);
 const totals=rows=>Object.fromEntries(['approved','before','during','toDate','remaining'].map(k=>[k,sum(rows,k)]));
 return {income,expense,incomeTotal:totals(income),expenseTotal:totals(expense)};
}
export function budgetLedger(book,vouchers){
 return headMatrix(book,vouchers,'expense').map(r=>{
  const b=book.budget?.[r.head.id]||{},budget=Object.values(b).reduce((a,x)=>a+whole(x),0);
  return {head:r.head,budgetBySource:b,budget,spentBySource:r.sources,spent:r.total,remaining:budget-r.total,percent:budget?Math.round(r.total*1000/budget)/10:null,months:r.months};
 });
}
// Forms 15/18: advances per person.
export function advanceRegister(book,vouchers){
 rememberParties(book,vouchers);
 const p=new Map(),get=k=>{if(!p.has(k))p.set(k,{party:displayParty(k,book),key:k,prior:0,rows:[],given:0,settled:0});return p.get(k)};
 for(const a of book.opening?.advances||[])if(a.amount){const r=get(partyKey(a.party));r.prior+=a.amount;r.rows.push({opening:true,narration:'गत वर्षको बाँकी पेश्की'+(a.note?' — '+a.note:''),dr:a.amount,cr:0})}
 for(const v of sortVouchers(active(vouchers)))for(const l of journalLines(v))if(l.acct.startsWith('adv:')){const r=get(l.acct.slice(4));r.rows.push({v,dr:l.dr,cr:l.cr});r.given+=l.dr;r.settled+=l.cr}
 const list=[...p.values()].map(r=>({...r,balance:r.prior+r.given-r.settled}));
 return {list,outstanding:list.reduce((a,r)=>a+r.balance,0)};
}
// Form 15: which advances are still open. Settlements clear the oldest advance first.
export function openAdvances(book,vouchers,asOf=''){
 const out=[];
 for(const r of advanceRegister(book,vouchers).list){
  let cleared=r.rows.reduce((a,x)=>a+x.cr,0);
  for(const x of r.rows.filter(x=>x.dr)){const used=Math.min(cleared,x.dr);cleared-=used;const left=x.dr-used;if(!left)continue;
   const due=x.v?.dueDate||'';out.push({party:r.party,v:x.v??null,narration:x.opening?x.narration:x.v.narration||'',amount:left,due,prior:!!x.opening,overdue:!!due&&!!asOf&&due<asOf})}
 }
 return out.sort((a,b)=>(a.prior?0:1)-(b.prior?0:1)||(a.v?.date??'').localeCompare(b.v?.date??''));
}
// Forms 19/20/21: deposits per person.
export function depositRegister(book,vouchers){
 rememberParties(book,vouchers);
 const p=new Map(),get=k=>{if(!p.has(k))p.set(k,{party:displayParty(k,book),key:k,opening:0,rows:[],received:0,paid:0});return p.get(k)};
 for(const d of book.opening?.deposits||[])if(d.amount){const r=get(partyKey(d.party));r.opening+=d.amount;r.rows.push({opening:true,narration:'शुरु बाँकी धरौटी',dr:0,cr:d.amount})}
 for(const v of sortVouchers(active(vouchers)))for(const l of journalLines(v))if(l.acct.startsWith('dep:')){const r=get(l.acct.slice(4));r.rows.push({v,dr:l.dr,cr:l.cr});r.received+=l.cr;r.paid+=l.dr}
 const list=[...p.values()].map(r=>({...r,balance:r.opening+r.received-r.paid}));
 return {list,total:list.reduce((a,r)=>a+r.balance,0)};
}
// Form 16: bank reconciliation (vouchers marked as seen in the bank statement are "cleared").
// A transfer is seen in two statements: `cleared` for the account it left, `clearedTo` for the one it reached.
export const seenInBank=(v,bankId)=>v.type==='bank_transfer'&&v.toBankId===bankId?v.clearedTo===true:v.cleared===true;
export const vouchersBanks=v=>[...new Set(journalLines(v).filter(l=>l.acct.startsWith('bank:')).map(l=>l.acct.slice(5)))];
// Every account of the school side by side; the closing column adds up to the bank balance of the balance sheet.
export function bankSummary(book,vouchers,months=FISCAL_MONTHS){
 const first=Math.min(...months.map(fiscalIndex)),last=Math.max(...months.map(fiscalIndex));
 return (book.banks||[]).map(bank=>{
  const r={bank,opening:book.opening?.banks?.[bank.id]||0,received:0,paid:0,movedIn:0,movedOut:0,count:0};
  for(const v of active(vouchers)){const at=fiscalIndex(v.month);if(at>last)continue;
   for(const l of journalLines(v))if(l.acct==='bank:'+bank.id){
    if(at<first){r.opening+=l.dr-l.cr;continue}
    r.count++;if(v.type==='bank_transfer'){r.movedIn+=l.dr;r.movedOut+=l.cr}else{r.received+=l.dr;r.paid+=l.cr}}}
  return {...r,closing:r.opening+r.received+r.movedIn-r.paid-r.movedOut};
 });
}
// `older`: entries of the year before. A cheque of that year which the bank had not paid yet is still on its way.
export function bankReconciliation(book,vouchers,{bankId,statementBalance,uptoMonth,older=[]}){
 const acct='bank:'+bankId,limit=fiscalIndex(uptoMonth);
 let bookBal=book.opening?.banks?.[bankId]||0;const unclearedIn=[],unclearedOut=[];
 for(const v of sortVouchers(active(vouchers))){if(fiscalIndex(v.month)>limit)continue;for(const l of journalLines(v))if(l.acct===acct){bookBal+=l.dr-l.cr;if(!seenInBank(v,bankId)){if(l.dr)unclearedIn.push({v,amount:l.dr});else unclearedOut.push({v,amount:l.cr})}}}
 const before=active(older).filter(v=>journalLines(v).some(l=>l.acct===acct));
 // Only when that year's entries were compared with the bank at all.
 if(before.some(v=>seenInBank(v,bankId)))for(const v of sortVouchers(before).reverse())if(!seenInBank(v,bankId))for(const l of journalLines(v))if(l.acct===acct)(l.dr?unclearedIn:unclearedOut).unshift({v,amount:l.dr||l.cr,older:true});
 const inSum=unclearedIn.reduce((a,x)=>a+x.amount,0),outSum=unclearedOut.reduce((a,x)=>a+x.amount,0);
 const adjusted=statementBalance+inSum-outSum;
 return {bookBalance:bookBal,statementBalance,unclearedIn,unclearedOut,inSum,outSum,adjusted,difference:adjusted-bookBal};
}
// Form 28: balance sheet (modified cash basis).
export function balanceSheet(book,vouchers){
 const tb=balances(book,vouchers);let cash=0,bank=0,adv=0,dep=0,tds=0,fund=0,income=0,expense=0,capital=0;
 const capitalIds=new Set(book.heads.expense.filter(h=>h.kind==='capital').map(h=>h.id));
 for(const [a,n] of tb){const k=a.split(':')[0];if(k==='cash')cash+=n;else if(k==='bank')bank+=n;else if(k==='adv')adv+=n;else if(k==='dep')dep-=n;else if(k==='tds')tds-=n;else if(k==='fund')fund-=n;else if(k==='inc')income-=n;else if(k==='exp'){expense+=n;if(capitalIds.has(a.slice(4)))capital+=n}}
 const surplus=income-expense;
 return {assets:{cash,bank,advances:adv,total:cash+bank+adv},liabilities:{deposits:dep,tds,openingFund:fund,surplus,total:dep+tds+fund+surplus},income,expense,capital};
}
