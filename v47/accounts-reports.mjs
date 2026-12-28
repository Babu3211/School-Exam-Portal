// V47 school accounts: printable/exportable tables for the 2076 manual forms.
// Every report returns {id,title,form,headers:[...],rows:[[...]],foot:[...]|null,money:[colIndex...],note}.
import {annualStatement,itemLedger,inspection,qtyText,costOf,MOVE_TYPES} from './accounts-stock.mjs';
import {bankSummary,SOURCES,MONTH_NAMES,FISCAL_MONTHS,QUARTERS,VOUCHER_TYPES,fiscalIndex,rupees,nepaliDigits,journalLines,sortVouchers,
 cashBook,headMatrix,periodStatement,budgetLedger,advanceRegister,depositRegister,bankReconciliation,trialBalance,balanceSheet,openAdvances,sourceColumn,accountName,rememberParties,partyKey} from './accounts-core.mjs';
import {budgetHistory,propertyHeld,findings} from './accounts-autofill.mjs';
import {YEAR_END_REPORTS,yearEndReport} from './accounts-year-end.mjs';

export const REPORTS=Object.freeze([
 {id:'vouchers',form:'फा. ५/९',title:'भौचर किताब (सबै गोश्वारा भौचर)',period:'month'},
 {id:'daily',form:'',title:'दैनिक लेखा (प्राप्ति र भुक्तानी)',period:'month'},
 {id:'cashbook',form:'फा. १२',title:'बैंक नगदी किताब',period:'month'},
 {id:'bank_summary',form:'',title:'बैंक खाताअनुसार मौज्दात',period:'month'},
 {id:'cash_summary',form:'',title:'मासिक बैंक नगदी किताब (सारांश)',period:'year'},
 {id:'head_month',form:'',title:'एउटा शीर्षकको मासिक विवरण',period:'year'},
 {id:'ie_range',form:'',title:'आय व्यय — कुन महिनादेखि कुनसम्म',period:'range'},
 {id:'income_month',form:'फा. ६',title:'मासिक आम्दानी खाता',period:'month'},
 {id:'income_year',form:'फा. ७',title:'वार्षिक आम्दानी खाता',period:'year'},
 {id:'expense_month',form:'फा. १०',title:'मासिक खर्च खाता',period:'month'},
 {id:'expense_year',form:'फा. ११',title:'वार्षिक खर्च खाता',period:'year'},
 {id:'budget',form:'फा. १३',title:'बजेट खाता',period:'month'},
 {id:'faatwari',form:'फा. १४',title:'खर्चको फाँटवारी',period:'month'},
 {id:'advance_pending',form:'फा. १५',title:'फर्छ्योट गर्न बाँकी पेश्कीको मास्केवारी',period:'month'},
 {id:'bankrec',form:'फा. १६',title:'बैंक हिसाब मिलान विवरण',period:'month'},
 {id:'trial',form:'फा. १७',title:'सन्तुलन परीक्षण (Trial Balance)',period:'month'},
 {id:'advance_ledger',form:'फा. १८',title:'पेश्की सहायक खाता',period:'year'},
 {id:'deposit_goshwara',form:'फा. १९',title:'गोश्वारा धरौटी खाता',period:'year'},
 {id:'deposit_personal',form:'फा. २०',title:'व्यक्तिगत धरौटी खाता',period:'year'},
 {id:'deposit_statement',form:'फा. २१',title:'धरौटीको वित्तीय विवरण',period:'month'},
 {id:'ie_month',form:'फा. २५',title:'मासिक आय व्यय विवरण',period:'month'},
 {id:'ie_quarter',form:'फा. २६',title:'चौमासिक आय व्यय विवरण',period:'quarter'},
 {id:'ie_year',form:'फा. २७',title:'वार्षिक आय व्यय विवरण',period:'year'},
 {id:'balance_sheet',form:'फा. २८',title:'वासलात',period:'year'},
 {id:'audit_trail',form:'',title:'परिवर्तन/रद्दको अभिलेख (Audit Trail)',period:'year'},
 {id:'stock_receipts',form:'फा. ३१',title:'दाखिला प्रतिवेदन',period:'month'},
 {id:'stock_nonconsumable',form:'फा. ३२',title:'खर्च भएर नजाने (खप्ने मालसामान) सामानको जिन्सी खाता',period:'year'},
 {id:'stock_consumable',form:'फा. ३३',title:'खर्च भएर जाने (नखप्ने मालसामान) सामानको जिन्सी खाता',period:'year'},
 {id:'stock_annual',form:'फा. ३६',title:'जिन्सी मौज्दातको वार्षिक विवरण',period:'year'},
 {id:'stock_inspection',form:'फा. ३७',title:'जिन्सी निरीक्षण फाराम',period:'year'},
 ...YEAR_END_REPORTS
]);
// Printed together for the auditor (year-end packet): the statements first, then manual 11.3 and 11.4 in its order, then the books behind them.
export const AUDIT_PACKET=Object.freeze(['npsas','npsas_notes','npsas_budget','npsas_activity','ie_year','faatwari','advance_pending','bankrec','trial','deposit_goshwara','deposit_personal','deposit_statement','balance_sheet','beruju','stock_annual','stock_inspection','asset_register',
 'budget','income_year','expense_year','bank_summary','cashbook','advance_ledger','audit_trail','vouchers']);
// Asked for as the month of Asar, not the whole year (manual 11.3).
export const YEAR_END_MONTH=Object.freeze(['faatwari']);

// Who signs, as printed under each form of the manual. Forms not listed use the usual four signatures.
const MADE=['तयार गर्ने','प्रधानाध्यापक'],PROVED=['तयार गर्ने','प्रमाणित गर्ने'],STORE=['स्टोर प्रमुख','प्रधानाध्यापक'];
const SIGN=Object.freeze({income_month:MADE,income_year:MADE,expense_month:MADE,expense_year:MADE,cashbook:['पेश गर्ने','प्रमाणित गर्ने'],budget:['पेश गर्ने','स्वीकृत गर्ने'],faatwari:PROVED,advance_pending:['तयार गर्ने','पेश गर्ने','प्रमाणित गर्ने'],bankrec:['पेश गर्ने','स्वीकृत गर्ने'],
 trial:['तयार गर्ने','स्वीकृत गर्ने'],advance_ledger:MADE,deposit_goshwara:PROVED,deposit_personal:PROVED,deposit_statement:PROVED,ie_month:PROVED,ie_quarter:PROVED,ie_year:PROVED,balance_sheet:PROVED,
 stock_receipts:['फाँटवाला','भण्डार प्रमुख','प्रमाणित गर्ने'],stock_nonconsumable:['फाँटवाला','शाखा प्रमुख','प्रधानाध्यापक'],stock_consumable:STORE,stock_annual:STORE,stock_inspection:['निरीक्षण समिति संयोजक','सदस्य','सदस्य']});
// Source columns of forms 6 and 10, in the manual's order.
const SOURCE_COLUMNS=Object.freeze([['current','सशर्त चालु अनुदान'],['capital','सशर्त पुँजीगत अनुदान'],['equal','समानीकरण अनुदान'],['province','प्रदेश सरकारबाट प्राप्त अनुदान'],['local','स्थानीय तहको आन्तरिक स्रोतबाट प्राप्त अनुदान'],['internal','विद्यालयको आन्तरिक स्रोतबाट प्राप्त आय'],['org','अन्य संघ संस्थाबाट प्राप्त आय'],['donation','चन्दादाताबाट प्राप्त आय'],['other','अन्य विविध आय']]);
const R=n=>({money:n});            // marker for money cells (paisa)
const total=(rows,i)=>R(rows.reduce((a,r)=>a+(r[i]?.money??0),0));
// A heading that runs across the whole table (one person, or one part of a form).
const section=(text,width)=>Object.assign([text,...Array(width-1).fill('')],{section:true});
const goods=r=>r.inQty!=null?[qtyText(r.inQty),R(r.inQty?Math.round(r.inValue*1000/r.inQty):0),R(r.inValue)]:['','',''];
const article=it=>['जिन्सी सामानको नाम: '+it.name,'इकाई: '+it.unit,it.spec&&'स्पेसिफिकेशन: '+it.spec,it.code&&'जिन्सी संकेत नं.: '+it.code,it.ledgerPage&&'जिन्सी खाता पाना नं.: '+it.ledgerPage].filter(Boolean).join(' · ');
const no=i=>nepaliDigits(i+1);
// A line of totals inside the table.
const sumLine=cells=>Object.assign(cells,{total:true});
const group=(name,list)=>list.map(x=>name+' — '+x);
const headName=h=>(h.code?h.code+' — ':'')+h.name;
// Salary entries carry a hidden tag that stops double posting; it is not for the reader.
const story=v=>String(v.narration||'').replace(/\s*\[तलब:[^\]]*\]/g,'').trim();
const typeName=v=>VOUCHER_TYPES[v.type]?.name??v.type;
const monthName=m=>MONTH_NAMES[m-1];
const inPeriod=(v,months)=>months.includes(v.month);
const upTo=(v,month)=>fiscalIndex(v.month)<=fiscalIndex(month);
const headOf=(book,v)=>{const id=v.headId;return book.heads.income.find(h=>h.id===id)??book.heads.expense.find(h=>h.id===id)};

export function periodMonths(period,value){
 if(period==='month')return [Number(value)];
 if(period==='quarter')return QUARTERS.find(q=>q.id===Number(value))?.months??QUARTERS[0].months;
 if(period==='range'){const [a,b]=String(value??'').split('-').map(m=>fiscalIndex(Number(m)));return a>=0&&b>=a?FISCAL_MONTHS.slice(a,b+1):[...FISCAL_MONTHS]}
 return [...FISCAL_MONTHS];
}
export function periodLabel(period,value){
 if(period==='month')return monthName(Number(value))+' महिना';
 if(period==='quarter')return QUARTERS.find(q=>q.id===Number(value))?.name??'';
 if(period==='range'&&value){const months=periodMonths(period,value);return monthName(months[0])+' देखि '+monthName(months.at(-1))+' सम्म'}
 return 'पूरा आर्थिक वर्ष';
}

export function buildReport(id,{book,vouchers,stock=null,period='year',value=null,bankId=null,headId=null,asOf='',statementBalance=0,statements=null,releases=[],lastYear=null,posts=null,land=[],yearStart='',uidName=u=>u}){
 stock=stock??{items:[],moves:[],inspection:{}};
 const meta=REPORTS.find(r=>r.id===id);if(!meta)throw new RangeError('रिपोर्ट भेटिएन');
 const months=periodMonths(period,value),lastMonth=months.at(-1);
 const active=vouchers.filter(v=>v.status!=='cancelled');
 rememberParties(book,vouchers);
 const out={id,form:meta.form,title:meta.title,period:periodLabel(period,value),headers:[],rows:[],foot:null,note:'',sign:SIGN[id]};
 // Budget money received so far (form 40), by expense head code.
 const released=until=>releases.filter(r=>r.amount&&/^\d{4}-\d{2}/.test(r.date||'')&&fiscalIndex(Number(r.date.slice(5,7)))<=until);
 switch(id){
 case 'vouchers':{
  out.headers=['भौचर नं.','मिति','प्रकार','स्रोत','शीर्षक','विवरण / व्यक्ति','भुक्तानी माध्यम','डेबिट खाता','क्रेडिट खाता','रकम','स्थिति'];
  for(const v of sortVouchers(vouchers.filter(v=>inPeriod(v,months)))){
   const L=v.status==='cancelled'?[]:journalLines(v);
   out.rows.push([v.no,v.date,typeName(v),SOURCES[v.source]??'',headOf(book,v)?headName(headOf(book,v)):(v.lines||[]).map(l=>headName(book.heads.expense.find(h=>h.id===l.headId)??{name:l.headId})).join(', '),
    [v.party,story(v)].filter(Boolean).join(' — '),v.mode==='cash'?'नगद':'बैंक'+(v.chequeNo?' (चेक '+v.chequeNo+')':''),
    L.filter(l=>l.dr).map(l=>accountName(l.acct,book)).join(', '),L.filter(l=>l.cr).map(l=>accountName(l.acct,book)).join(', '),
    R(v.status==='cancelled'?0:L.reduce((a,l)=>a+l.dr,0)),v.status==='cancelled'?'रद्द: '+(v.cancelReason||''):(v.history?.length>1?'सच्याइएको':'')]);
  }
  out.foot=['जम्मा','','','','','','','','',R(out.rows.reduce((a,r)=>a+r[9].money,0)),''];break}
 case 'daily':{
  out.headers=['क्र.सं.','मिति','विवरण','सं. नं.','शीर्षक','भौचर / बिल नं.','प्राप्ति','भुक्तानी','माध्यम'];
  let got=0,paid=0;
  for(const v of sortVouchers(active.filter(v=>inPeriod(v,months)&&!['cash_withdraw','cash_deposit'].includes(v.type)))){
   let dr=0,cr=0;for(const l of journalLines(v))if(l.acct==='cash'||l.acct.startsWith('bank:')){dr+=l.dr;cr+=l.cr}
   if(!dr&&!cr)continue;got+=dr;paid+=cr;
   const heads=headOf(book,v)?[headOf(book,v)]:(v.lines||[]).map(l=>book.heads.expense.find(h=>h.id===l.headId)).filter(Boolean);
   out.rows.push([nepaliDigits(out.rows.length+1),v.date,[v.party,story(v)].filter(Boolean).join(' — ')||typeName(v),heads.map(h=>h.code).filter(Boolean).join(', '),heads.map(h=>h.name).join(', ')||typeName(v),[v.no,v.receiptNo].filter(Boolean).join(' / '),R(dr),R(cr),v.mode==='cash'?'नगद':'बैंक']);
  }
  out.foot=['','','जम्मा','','','',R(got),R(paid),''];
  const end=balanceSheet(book,vouchers.filter(v=>upTo(v,lastMonth)));out.note='अवधिको अन्त्यमा नगद रु. '+rupees(end.assets.cash)+', बैंक रु. '+rupees(end.assets.bank)+', जम्मा रु. '+rupees(end.assets.cash+end.assets.bank)+'।';break}
 case 'cash_summary':{
  out.headers=['महिना','भौचर नं.','नगद — डेबिट','नगद — क्रेडिट','नगद — बाँकी','बैंक — डेबिट','बैंक — क्रेडिट','बैंक — बाँकी','पेश्की — डेबिट','पेश्की — क्रेडिट','पेश्की — बाँकी','नगद र बैंक जम्मा'];
  const o=balanceSheet(book,[]).assets,bal=[o.cash,o.bank,o.advances],total=[0,0,0,0,0,0];
  out.rows.push(['अ.ल्या.','','','',R(bal[0]),'','',R(bal[1]),'','',R(bal[2]),R(bal[0]+bal[1])]);
  for(const m of FISCAL_MONTHS){
   const list=active.filter(v=>v.month===m),sum=[0,0,0,0,0,0],nos=list.map(v=>v.no).sort((a,b)=>a-b);
   for(const v of list)for(const l of journalLines(v)){const i=l.acct==='cash'?0:l.acct.startsWith('bank:')?1:l.acct.startsWith('adv:')?2:-1;if(i<0)continue;sum[i*2]+=l.dr;sum[i*2+1]+=l.cr;bal[i]+=l.dr-l.cr}
   sum.forEach((n,i)=>total[i]+=n);
   out.rows.push([monthName(m),nos.length?nepaliDigits(nos[0]+(nos.length>1?'–'+nos.at(-1):'')):'',R(sum[0]),R(sum[1]),R(bal[0]),R(sum[2]),R(sum[3]),R(bal[1]),R(sum[4]),R(sum[5]),R(bal[2]),R(bal[0]+bal[1])]);
  }
  out.foot=['जम्मा','',R(total[0]),R(total[1]),R(bal[0]),R(total[2]),R(total[3]),R(bal[1]),R(total[4]),R(total[5]),R(bal[2]),R(bal[0]+bal[1])];
  if(bal[0]<0||out.rows.some(r=>r[4].money<0))out.note='⚠ नगद बाँकी ऋणात्मक देखियो। गत वर्षको नगद मौज्दात वा बैंकबाट नगद झिकेको लेख्न छुटेको छ कि जाँच्नुहोस्।';break}
 case 'head_month':{
  const all=[...book.heads.income.map(h=>['income',h]),...book.heads.expense.map(h=>['expense',h])],[kind,h]=all.find(([,x])=>x.id===headId)??all[0];
  const row=headMatrix(book,vouchers,kind).find(r=>r.head.id===h.id);let run=0;
  out.title=headName(h)+' — मासिक '+(kind==='income'?'प्राप्ति':'भुक्तानी');
  out.headers=['सि.नं.','महिना','मासिक जम्मा रकम','हालसम्मको','कैफियत'];
  FISCAL_MONTHS.forEach((m,i)=>{run+=row.months[m];out.rows.push([nepaliDigits(i+1),monthName(m),R(row.months[m]),R(run),''])});
  out.foot=['','जम्मा रकम',R(row.total),R(row.total),''];break}
 case 'bank_summary':{
  const list=bankSummary(book,vouchers,months),sum=k=>list.reduce((a,b)=>a+b[k],0),keys=['opening','received','movedIn','paid','movedOut','closing'];
  out.headers=['बैंक खाता','अघिल्लो मौज्दात','प्राप्त','अर्को खाताबाट आएको','भुक्तानी','अर्को खातामा गएको','बाँकी मौज्दात'];
  for(const b of list)out.rows.push([[b.bank.name||'बैंक',b.bank.branch,b.bank.accountNo].filter(Boolean).join(' — '),...keys.map(k=>R(b[k]))]);
  out.foot=['जम्मा',...keys.map(k=>R(sum(k)))];
  if(sum('movedIn')!==sum('movedOut'))out.note='⚠ खाताबीच सारेको रकम मिलेन।';break}
 case 'cashbook':{
  if(bankId&&book.banks.length>1){const b=book.banks.find(x=>x.id===bankId);if(b)out.title+=' — '+[b.name||'बैंक',b.accountNo].filter(Boolean).join(' ')}
  const cb=cashBook(book,vouchers,{bankId});
  // Form 12. Column 9 is the money left in cash and bank together: (4 + 6) - (5 + 7), as the manual counts it.
  out.headers=['मिति','भौचर नं.','विवरण',...group('नगद मौज्दात',['डेबिट','क्रेडिट']),...group('बैंक मौज्दात',['डेबिट','क्रेडिट','चेक नम्बर / विद्युतीय कारोबार संकेत','बाँकी']),...group('बजेट खर्च',['खर्च संकेत नम्बर','रकम रु.']),...group('चालु आर्थिक वर्षको पेश्की',['दिइएको','फर्छिएको']),...group('गत विगत आर्थिक वर्षको पेश्की',['जिम्मेवारी सारिएको','फर्छिएको']),...group('विविध',['डेबिट','क्रेडिट']),'कैफियत'];
  const KEYS=['cashDr','cashCr','bankDr','bankCr','budget','advGiven','advSettled','priorMoved','priorSettled','miscDr','miscCr'],zero=()=>Object.fromEntries(KEYS.map(k=>[k,0]));
  const line=(lead,r,left,cheque='',code='',note='')=>[...lead,R(r.cashDr),R(r.cashCr),R(r.bankDr),R(r.bankCr),cheque,R(left),code,...KEYS.slice(4).map(k=>R(r[k])),note];
  const start=fiscalIndex(months[0]),now=zero(),before=zero(),grow=(t,r)=>{for(const k of KEYS)t[k]+=r[k]||0};let end={cash:0,bank:0};
  for(const r of cb.rows){
   if(r.opening){const first={...zero(),cashDr:r.cash,bankDr:r.bank,priorMoved:(book.opening?.advances||[]).reduce((a,x)=>a+x.amount,0)};end=r;if(start)grow(before,first);else{grow(now,first);out.rows.push(line(['','','अघिल्लो वर्षको मौज्दात (जिम्मेवारी सारिएको)'],first,r.cash+r.bank))}continue}
   if(r.cancelled){if(inPeriod(r.v,months))out.rows.push([r.v.date,r.v.no,'रद्द भौचर — '+(r.v.cancelReason||''),...Array(15).fill('')]);continue}
   if(fiscalIndex(r.v.month)<start){grow(before,r);end=r;continue}
   if(!inPeriod(r.v,months))continue;grow(now,r);end=r;
   out.rows.push(line([r.v.date,r.v.no,[typeName(r.v),r.v.party,story(r.v)].filter(Boolean).join(' — ')],r,r.cash+r.bank,r.v.chequeNo||r.v.bankVoucherNo||'',r.budgetCode));
  }
  const left=t=>t.cashDr+t.bankDr-t.cashCr-t.bankCr,all=zero();grow(all,before);grow(all,now);
  out.rows.push(sumLine(line(['','','यो महिनाको जम्मा रु.'],now,left(now))),sumLine(line(['','','गत महिनासम्मको जम्मा रु.'],before,left(before))));
  out.foot=line(['','','हालसम्मको जम्मा रु.'],all,left(all));out.note='अन्त्यमा नगद रु. '+rupees(end.cash)+' र बैंक रु. '+rupees(end.bank)+'।';break}
 case 'income_month':case 'expense_month':{
  const kind=id.startsWith('income')?'income':'expense',cols=SOURCE_COLUMNS,label=kind==='income'?'आय':'खर्च',heads=new Map(book.heads[kind].map(h=>[h.id,h])),prefix=kind==='income'?'inc:':'exp:';
  out.headers=['सि.नं.','गो.भौ.नं.','मिति',label+' शीर्षक नं.',label+' शीर्षकको नाम',...group((kind==='income'?'आम्दानी':'खर्च')+' रकम र शीर्षकको नाम',cols.map(([,n])=>n)),'जम्मा रु.'];
  const before=[];
  for(const v of sortVouchers(active.filter(v=>upTo(v,lastMonth)))){
   const rows=new Map(),to=inPeriod(v,months)?out.rows:before;
   for(const l of journalLines(v))if(l.acct.startsWith(prefix)){const h=heads.get(l.acct.slice(4)),key=l.acct+l.source,n=kind==='income'?l.cr-l.dr:l.dr-l.cr;const r=rows.get(key)??{h,col:sourceColumn(l.source||'internal',h),n:0};r.n+=n;rows.set(key,r)}
   for(const {h,col,n} of rows.values())to.push([no(to.length),v.no,v.date,h?.code??'',h?.name??'',...cols.map(([k])=>R(k===col?n:0)),R(n)]);
  }
  const now=[...out.rows],sum=(name,list)=>['','','','',name,...Array.from({length:cols.length+1},(_,i)=>total(list,i+5))];
  out.rows.push(sumLine(sum('यस महिनाको जम्मा रु.',now)),sumLine(sum('गत महिनासम्मको जम्मा रु.',before)));out.foot=sum('यस महिनासम्मको जम्मा रु.',[...now,...before]);break}
 case 'income_year':case 'expense_year':{
  const kind=id.startsWith('income')?'income':'expense',m=headMatrix(book,vouchers,kind).filter(r=>r.total);
  out.headers=['सि.नं.',(kind==='income'?'आय':'खर्च')+' शीर्षक नं.',(kind==='income'?'आय':'खर्च')+' शीर्षकको नाम',...group((kind==='income'?'आम्दानी':'खर्च')+' रकम रु.',FISCAL_MONTHS.map(monthName)),'जम्मा रु.'];
  m.forEach((r,i)=>out.rows.push([no(i),r.head.code,r.head.name,...FISCAL_MONTHS.map(x=>R(r.months[x])),R(r.total)]));
  out.foot=['','','जम्मा',...FISCAL_MONTHS.map((_,i)=>total(out.rows,i+3)),total(out.rows,15)];break}
 case 'budget':{
  // Form 13: budget, money received and spending, one column for each expense head.
  const first=fiscalIndex(months[0]),last=fiscalIndex(lastMonth),got=released(last),spent=active.filter(v=>fiscalIndex(v.month)<=last);
  const lines=v=>{const m={};for(const l of journalLines(v))if(l.acct.startsWith('exp:'))m[l.acct.slice(4)]=(m[l.acct.slice(4)]||0)+l.dr-l.cr;return m};
  const heads=budgetLedger(book,vouchers).filter(r=>r.budget||r.spent||got.some(g=>g.code&&String(g.code)===r.head.code)).map(r=>({...r.head,budget:r.budget}));
  out.headers=['मिति','भौचर नं.','संकेत नं.','विवरण','जम्मा',...group('खर्च उपशीर्षकको नाम',heads.map(headName))];
  const width=out.headers.length,sum=list=>heads.map((_,i)=>list.reduce((a,r)=>a+r[i],0)),add=(label,all,per,lead=['','',''])=>out.rows.push([...lead,label,R(all),...per.map(R)]);
  const money=(label,list)=>{const before=list.filter(x=>x.at<first),all=l=>l.reduce((a,x)=>a+x.all,0);add('अघिल्लो महिनासम्मको '+label,all(before),sum(before.map(x=>x.per)));
   for(const x of list)if(x.at>=first)add(x.text,x.all,x.per,x.lead);
   add('जम्मा '+label,all(list),sum(list.map(x=>x.per)));out.rows.at(-1).total=true;return {all:all(list),per:sum(list.map(x=>x.per))}};
  out.rows.push(section('प्रथम खण्ड: बजेट',width));const story13=heads.map(h=>budgetHistory(book,h.id));for(const [x,k] of [['स्वीकृत आर्थिक वर्षको विनियोजन रु.','first'],['स्वीकृत आर्थिक वर्षको थप बजेट विनियोजन रु.','added'],['रकमान्तरबाट थप / घट रु.','moved'],['स्रोतान्तरबाट थप / घट रु.','sourced']]){const per=story13.map(b=>b[k]);add(x,per.reduce((a,b)=>a+b,0),per)}
  const budget=heads.map(h=>h.budget),budgetAll=budget.reduce((a,b)=>a+b,0);add('जम्मा कायम भएको बजेट',budgetAll,budget);
  out.rows.push(section('द्वितीय खण्ड: निकासा',width));
  const known=r=>heads.findIndex(h=>h.code&&h.code===String(r.code??'').trim());
  money('निकासा',got.map(r=>({at:fiscalIndex(Number(r.date.slice(5,7))),all:r.amount,per:heads.map((_,i)=>i===known(r)?r.amount:0),text:[r.letter,r.source,r.period].filter(Boolean).join(' — ')||'निकासा',lead:[r.date,r.number??'',r.code??'']})));
  out.rows.push(section('तृतीय खण्ड: खर्च',width));
  const cost=money('खर्च',sortVouchers(spent).map(v=>({v,m:lines(v)})).filter(x=>Object.keys(x.m).length).map(({v,m})=>({at:fiscalIndex(v.month),all:Object.values(m).reduce((a,b)=>a+b,0),per:heads.map(h=>m[h.id]||0),text:[v.party,story(v)].filter(Boolean).join(' — ')||typeName(v),lead:[v.date,v.no,heads.filter(h=>m[h.id]).map(h=>h.code).filter(Boolean).join(', ')]})));
  out.foot=['','','','बजेट बाँकी',R(budgetAll-cost.all),...budget.map((b,i)=>R(b-cost.per[i]))];
  out.note=(heads.some((h,i)=>h.budget<cost.per[i])?'⚠ केही शीर्षकमा बजेटभन्दा बढी खर्च भएको छ। ':'')+'निकासा फा. ४० बाट र थप बजेट, रकमान्तर सेटिङको बजेटबाट आउँछ।';break}
 case 'faatwari':{
  // Form 14. Column 7 = 5 + 6, column 9 = 7 - 8, column 10 = 3 - 7.
  const st=periodStatement(book,vouchers,months),got=released(fiscalIndex(lastMonth)),adv=(until,head='')=>openAdvances(book,vouchers.filter(v=>fiscalIndex(v.month)<=until),asOf).reduce((a,x)=>a+(x.prior||(x.v?.forHead??'')!==head?0:x.amount),0),from=fiscalIndex(months[0])-1,till=fiscalIndex(lastMonth);
  out.headers=['खर्च शीर्षक नं.','खर्च शीर्षकको नाम','अन्तिम बजेट (स्वीकृत बजेट)','यस महिनासम्मको निकासा','गत महिनासम्मको खर्च','यस महिनाको खर्च','यस महिनासम्मको खर्च','पेश्की','पेश्की बाहेक खर्च रकम','बाँकी बजेट'];
  const row=(code,name,budget,release,before,during,advance)=>out.rows.push([code,name,...[budget,release,before,during,before+during,advance,before+during-advance,budget-before-during].map(R)]);
  let left=got.reduce((a,r)=>a+r.amount,0);
  for(const r of st.expense){const g=r.head.code?got.filter(x=>String(x.code??'').trim()===r.head.code).reduce((a,x)=>a+x.amount,0):0;const a0=adv(from,r.head.id),a1=adv(till,r.head.id);if(!r.approved&&!r.toDate&&!g&&!a0&&!a1)continue;left-=g;row(r.head.code,r.head.name,r.approved,g,r.before+a0,r.during+a1-a0,a1)}
  if(left>0)row('','शीर्षक नं. नमिलेको निकासा',0,left,0,0,0);
  const before=adv(from),now=adv(till);if(before||now)row('','शीर्षक नखुलेको बाँकी पेश्की (यो आ.व.)',0,0,before,now-before,now);
  const sums=Array.from({length:8},(_,i)=>total(out.rows,i+2)),full=sums[0].money;out.rows.push(sumLine(['','कुल जम्मा',...sums]));
  out.foot=['','अन्तिम बजेटको तुलना (% प्रतिशतमा)','','',...sums.slice(2).map(c=>full?nepaliDigits((c.money*100/full).toFixed(1))+'%':'')];break}
 case 'ie_month':case 'ie_quarter':case 'ie_year':case 'ie_range':{
  const st=periodStatement(book,vouchers,months);
  // Forms 25, 26 and 27: spending on the left, income on the right, what is left at the foot (income - spending).
  const year=id==='ie_year',got=released(fiscalIndex(lastMonth)),word=id==='ie_quarter'?'चौमासिक':id==='ie_range'?'अवधि':'महिना';
  const older=kind=>{const rows=lastYear?headMatrix(lastYear.book,lastYear.vouchers,kind):[];return h=>lastYear?rows.find(r=>h.code?r.head.code===h.code:r.head.id===h.id)?.total??0:h.past?.actual??0},known=!!lastYear||[...book.heads.income,...book.heads.expense].some(h=>h.past?.actual),spentBefore=older('expense'),gotBefore=older('income');
  const release=h=>h.code?got.filter(x=>String(x.code??'').trim()===h.code).reduce((a,x)=>a+x.amount,0):0;
  const figures=(r,kind)=>year?(kind==='expense'?[r.approved,release(r.head),r.toDate,spentBefore(r.head)]:[r.approved,r.toDate,r.toDate,gotBefore(r.head)]):[r.approved,r.before,r.during,r.toDate];
  const list=kind=>st[kind].map(r=>({h:r.head,n:figures(r,kind)})).filter(x=>x.n.some(Boolean)),exp=list('expense'),inc=list('income'),cells=x=>x?[x.h.code,x.h.name,...x.n.map((n,i)=>year&&i===3&&!known?'':R(n))]:Array(6).fill('');
  const names=first=>year?null:[first,'गत '+word+'सम्मको','यो '+word+'को','यो '+word+'सम्मको'],Y='चालु आ.व. को ';
  out.headers=['खर्च संकेत नं.','खर्चको विवरण',...group('व्यय',names('स्वीकृत बजेट')??['स्वीकृत बजेट',Y+'निकासा रकम',Y+'व्यय रकम','गत आ.व. को व्यय रकम']),'आम्दानी संकेत नं.','आम्दानीको विवरण',...group('आय',[...(names('स्वीकृत आय')??['स्वीकृत आय / बजेट',Y+'आय / निकासा रकम',Y+'कुल आय रकम','गत आ.व. को आय रकम']),'बाँकी'])];
  for(let i=0;i<Math.max(exp.length,inc.length);i++)out.rows.push([...cells(exp[i]),...cells(inc[i]),'']);
  const sums=list=>[0,1,2,3].map(i=>year&&i===3&&!known?'':R(list.reduce((a,x)=>a+x.n[i],0)));
  out.rows.push(sumLine(['','जम्मा',...sums(exp),'','जम्मा',...sums(inc),'']));
  out.foot=['','बाँकी = आय − व्यय',...Array(10).fill(''),R(st.incomeTotal.toDate-st.expenseTotal.toDate)];
  const bal=balanceSheet(book,vouchers.filter(v=>upTo(v,lastMonth)));
  out.note='अवधिको अन्त्यमा नगद मौज्दात रु. '+rupees(bal.assets.cash)+', बैंक मौज्दात रु. '+rupees(bal.assets.bank)+', बाँकी पेश्की रु. '+rupees(bal.assets.advances)+', धरौटी रु. '+rupees(bal.liabilities.deposits)+'।'+(year&&!known?' गत वर्षको रकम सेटिङको "गत वर्षको रकम" मा एकपटक राखेपछि यहाँ आफैं आउँछ।':'');
  break}
 case 'advance_pending':case 'advance_ledger':{
  const upto=id==='advance_pending'?vouchers.filter(v=>upTo(v,lastMonth)):vouchers;
  const a=advanceRegister(book,upto);
  if(id==='advance_pending'){
   // Form 15. An opening advance has no due date here; it was due at the end of its own year.
   const both=(k,x)=>k+' — '+x,three=['म्याद ननाघेको रकम','फर्छ्योटको अन्तिम म्याद','म्याद नाघेको रकम'];
   out.headers=['पेश्की लिएको मिति','गो.भौ.नं.','पेश्कीको विवरण','पेश्की लिने व्यक्ति / फर्म','कर्मचारी भए पद','पेश्की संकेत नं.','खर्च उपशीर्षक नं.',...three.map(x=>both('चालु आ.व. को',x)),...three.map(x=>both('गत आ.व. को',x)),...['म्याद ननाघेको','म्याद नाघेको','जम्मा'].map(x=>both('कुल जम्मा पेश्की',x)),'कैफियत'];
   for(const x of openAdvances(book,upto,asOf)){const late=x.overdue||(x.prior&&!x.due),cell=[R(late?0:x.amount),x.due,R(late?x.amount:0)],none=[R(0),'',R(0)];
    out.rows.push([x.v?.date??'गत वर्ष',x.v?.no??'',x.narration,x.party,posts?.get(partyKey(x.party))??'',x.v?.activityCode??'',book.heads.expense.find(h=>h.id===x.v?.forHead)?.code??'',...(x.prior?none:cell),...(x.prior?cell:none),R(late?0:x.amount),R(late?x.amount:0),R(x.amount),''])}
   const T=i=>total(out.rows,i);out.foot=['','','','जम्मा','','','',T(7),'',T(9),T(10),'',T(12),T(13),T(14),T(15),''];
   if(T(14).money)out.note='⚠ म्याद नाघेको पेश्की रु. '+rupees(T(14).money)+' छ।';
  }else{
   out.headers=['मिति','भौचर नं.','कारोबार संकेत नं.','कारोबारको विवरण','डेबिट रु.','क्रेडिट रु.','बाँकी रु.','कैफियत'];
   for(const r of a.list){let bal=0;out.rows.push(section('पेश्की पाउनेको नाम: '+r.party,8));for(const x of r.rows){bal+=x.dr-x.cr;out.rows.push([x.v?.date??'',x.v?.no??'',x.v?.activityCode??'',x.opening?x.narration:[typeName(x.v),story(x.v)].filter(Boolean).join(' — '),R(x.dr),R(x.cr),R(bal),''])}
    const dr=r.rows.reduce((s,x)=>s+x.dr,0),cr=r.rows.reduce((s,x)=>s+x.cr,0);out.rows.push(sumLine(['','','','बाँकी मौज्दात',R(bal<0?-bal:0),R(bal>0?bal:0),R(bal),'']),sumLine(['','','','जम्मा',R(Math.max(dr,cr)),R(Math.max(dr,cr)),'','']))}
  }break}
 case 'deposit_goshwara':case 'deposit_personal':case 'deposit_statement':{
  const d=depositRegister(book,id==='deposit_statement'?vouchers.filter(v=>upTo(v,lastMonth)):vouchers);
  if(id==='deposit_statement'){
   // Form 21: a statement, not a list. Cash is deposit money taken in cash and not yet given back.
   out.headers=['विवरण','रकम रु.'];const first=fiscalIndex(months[0]),n={open:0,got:0,back:0,kept:0,cash:0};
   for(const r of d.list){n.open+=r.opening;for(const x of r.rows)if(x.v){if(x.v.mode==='cash')n.cash+=x.cr-(x.v.type==='deposit_forfeit'?0:x.dr);if(fiscalIndex(x.v.month)<first)n.open+=x.cr-x.dr;else{n.got+=x.cr;if(x.v.type==='deposit_forfeit')n.kept+=x.dr;else n.back+=x.dr}}}
   const term=period==='year'?'आ.व.':'महिना',old='गत '+term,now=period==='year'?'चालु आ.व.':'यस महिना',say=(t,v)=>out.rows.push([t,R(v)]),sum=(t,v)=>out.rows.push(sumLine([t,R(v)])),cash=Math.min(Math.max(n.cash,0),Math.max(d.total,0));
   out.rows.push(section('१. आम्दानी',2));say('क. '+old+'को धरौटी मौज्दात',n.open);say('ख. '+now+'मा प्राप्त भएको धरौटी',n.got);sum('जम्मा',n.open+n.got);
   out.rows.push(section('२. खर्च',2));say('क. '+now+'मा फिर्ता भएको धरौटी',n.back);say('ख. '+now+'मा सदर स्याहा भएको धरौटी',n.kept);sum('जम्मा',n.back+n.kept);
   out.rows.push(section('३. श्रेस्ता अनुसारको बाँकी (१ − २)',2));say('क. नगद',cash);say('ख. बैंक',d.total-cash);sum('जम्मा',d.total);
   // The bank's side comes from the statement balances of form 16: of the deposit account, or of all accounts when deposits have none of their own.
   const own=book.banks.filter(b=>b.deposit),look=own.length?own:book.banks,recs=statements&&look.every(b=>statements[b.id]!=null)?look.map(b=>bankReconciliation(book,vouchers,{bankId:b.id,statementBalance:statements[b.id],uptoMonth:lastMonth,older:lastYear?.vouchers})):null;
   const atBank=!recs?null:own.length?recs.reduce((a,r)=>a+r.statementBalance,0):recs.every(r=>!r.difference)?d.total-cash:null,why=[];
   if(atBank!=null&&d.total!==atBank){if(cash)why.push('हातमा नगद रु. '+rupees(cash));if(own.length){const o=recs.reduce((a,r)=>a+r.outSum,0),i=recs.reduce((a,r)=>a+r.inSum,0);if(o)why.push('साट्न बाँकी चेक रु. '+rupees(o));if(i)why.push('बैंकमा जम्मा हुन बाँकी रु. '+rupees(i));if(!why.length)why.push('धरौटी खातामा अन्य रकम समेत')}}
   out.rows.push(['४. बैंक अनुसारको धरौटी मौज्दात',atBank==null?'':R(atBank)],['५. फरक (३ − ४)',atBank==null?'':R(d.total-atBank)],['६. फरक पर्नाको कारण',atBank==null?'':why.join(', ')||'फरक छैन']);
   out.note=(atBank!=null?(own.length?'':'धरौटीको छुट्टै बैंक खाता नभएकाले सबै खाता फा. १६ मा मिलेको आधारमा लेखिएको हो। '):recs?'⚠ फा. १६ मा बैंक हिसाब मिलेपछि ४, ५ र ६ आफैं भरिन्छ। ':'फा. १६ मा यो महिनाको बैंक स्टेटमेन्ट रकम राखेपछि ४, ५ र ६ आफैं भरिन्छ। ')+'धरौटी रकम अन्य खर्चमा प्रयोग गर्न मिल्दैन।';
  }else if(id==='deposit_goshwara'){
   // Form 19: one line for each depositor. Column 7 = 5 + 6, column 8 = 4 - 7.
   out.headers=['सि.नं.','धरौटी राख्ने व्यक्ति / संस्थाको नाम','खाता पाना नं.','धरौटी प्राप्त रु.',...group('फर्छ्योट',['फिर्ता रु.','सदर स्याहा रु.','जम्मा रु.']),'बाँकी','कैफियत'];
   d.list.forEach((r,i)=>{const kept=r.rows.reduce((s,x)=>s+(x.v?.type==='deposit_forfeit'?x.dr:0),0);out.rows.push([no(i),r.party,r.rows.map(x=>x.v?.ledgerPage).find(Boolean)??'',R(r.opening+r.received),R(r.paid-kept),R(kept),R(r.paid),R(r.balance),r.opening?'गत वर्षको बाँकी समेत':''])});
   out.foot=['','जम्मा','',...[3,4,5,6,7].map(i=>total(out.rows,i)),''];
  }else{
   // Form 20: one account for each depositor.
   out.headers=['मिति','गोश्वारा भौचर नं.','बैंक भौचर नं. / रसिद नं.','प्रयोजन / विवरण','संकेत नं.','धरौटी प्राप्त रु.',...group('फर्छ्योट रकम रु.',['फिर्ता रु.','सदर स्याहा रु.','जम्मा रु.']),'बाँकी','कैफियत'];
   for(const r of d.list){let bal=0;const pan=r.rows.map(x=>x.v?.pan).find(Boolean),rows=[];out.rows.push(section(['धरौटी राख्ने व्यक्ति / संस्थाको नाम: '+r.party,pan&&'मूल्य अभिवृद्धि कर / स्थायी लेखा नं.: '+pan].filter(Boolean).join(' · '),11));
    for(const x of r.rows){bal+=x.cr-x.dr;const kept=x.v?.type==='deposit_forfeit';rows.push([x.v?.date??'',x.v?.no??'',x.v?.bankVoucherNo||x.v?.receiptNo||'',x.opening?x.narration:[typeName(x.v),story(x.v)].filter(Boolean).join(' — '),x.v?.activityCode??'',R(x.cr),R(kept?0:x.dr),R(kept?x.dr:0),R(x.dr),R(bal),''])}
    out.rows.push(...rows,sumLine(['','','','जम्मा','',...[5,6,7,8].map(i=>total(rows,i)),R(bal),'']))}
  }break}
 case 'bankrec':{
  const banks=bankId?[book.banks.find(b=>b.id===bankId)].filter(Boolean):book.banks;
  // Form 16 goes from the school's own balance to what the bank should show.
  out.headers=['सि.नं.','मिति','चेक / बैंक भौचर / विद्युतीय कारोबार नं.','विवरण','रकम रु.'];
  const line=(mark,label,n)=>out.rows.push([mark,'','',label,n==null?'':R(n)]),part=(mark,label,list,sum)=>{out.rows.push([mark,'','',label,'']);list.forEach((x,i)=>out.rows.push([no(i),x.v.date,x.v.chequeNo||x.v.bankVoucherNo||'भौचर '+x.v.no,[x.older&&'गत वर्षको',x.v.party,story(x.v)].filter(Boolean).join(' — ')||typeName(x.v),R(x.amount)]));line('','जम्मा',sum)};
  for(const b of banks){
   const known=!statements||statements[b.id]!=null;
   const r=bankReconciliation(book,vouchers,{bankId:b.id,statementBalance:Number(statements?statements[b.id]:statementBalance)||0,uptoMonth:lastMonth,older:lastYear?.vouchers});
   out.rows.push(section('बैंकको नाम र खाता नं.: '+[b.name||'बैंक',b.accountNo].filter(Boolean).join(' — '),5));
   line('क','श्रेस्ता अनुसारको मौज्दात',r.bookBalance);
   part('ख','जोड्ने: श्रेस्तामा भुक्तानी जनाइएको तर बैंकबाट भुक्तानी नभएको',r.unclearedOut,r.outSum);
   part('ग','घटाउने: श्रेस्तामा आम्दानी जनाइएको तर बैंकमा जम्मा नभएको',r.unclearedIn,r.inSum);
   line('घ','कायम हुने बैंकको मौज्दात (क + ख − ग)',r.bookBalance+r.outSum-r.inSum);
   line('ङ','बैंक स्टेटमेन्ट अनुसारको मौज्दात',known?r.statementBalance:null);
   line('च','फरक रकम (घ − ङ)',known?0-r.difference:null);
   if(!known)out.note||='बैंक स्टेटमेन्टको रकम नभरिएका खाताको फरक मिलाउन बाँकी छ।';
   else if(r.difference)out.note='⚠ फरक देखियो: बैंक स्टेटमेन्ट मौज्दात र "बैंकमा देखियो" चिन्ह जाँच्नुहोस्।';
  }break}
 case 'trial':{
  const tb=trialBalance(book,vouchers.filter(v=>upTo(v,lastMonth)));
  out.headers=['विवरण','डेबिट रु.','क्रेडिट रु.','कैफियत'];
  for(const r of tb.rows)out.rows.push([r.name,R(r.dr),R(r.cr),'']);
  out.foot=['जम्मा',R(tb.dr),R(tb.cr),''];if(tb.dr!==tb.cr)out.note='⚠ डेबिट र क्रेडिट बराबर भएन।';break}
 case 'balance_sheet':{
  const b=balanceSheet(book,vouchers),o=balanceSheet(book,[]);
  const cols=['विवरण','गत वर्षको रकम','यो वर्षको रकम'];out.headers=[...group('दायित्व',cols),...group('सम्पत्ति',cols)];
  // Capital spending of the year stands as property on one side and as the capital fund on the other.
  const KINDS=[['जग्गा',/^314/],['भवन',/^3111[12]/],['फर्निचर',/^31115/],['मेशिनरी उपकरण',/^31122/],['सवारी साधन',/^31121/]],own=KINDS.map(()=>0);let other=0;
  for(const r of headMatrix(book,vouchers,'expense'))if(r.head.kind==='capital'){const i=KINDS.findIndex(([,code])=>code.test(r.head.code));if(i<0)other+=r.total;else own[i]+=r.total}
  const held=propertyHeld(stock,land,yearStart),H=['land','building','furniture','machine','vehicle'].map(k=>held[k]),all=k=>Object.values(held).reduce((a,x)=>a+x[k],0),L=[['पूँजी कोष',all(0),b.capital+all(1)],...[['अन्य कोषहरू: सञ्चित कोष','openingFund'],['अन्य कोषहरू: यो वर्षको बचत','surplus'],['दिनुपर्ने बाँकी (कर कट्टी)','tds'],['धरौटी','deposits']].map(([n,k])=>[n,o.liabilities[k],b.liabilities[k]]),['सापटी',0,0]];
  const A=[...KINDS.map(([n],i)=>[n,H[i][0],own[i]+H[i][1]]),...(other||held.other[0]?[['अन्य पुँजीगत सम्पत्ति',held.other[0],other+held.other[1]]]:[]),['पेश्की बाँकी',o.assets.advances,b.assets.advances],['लिनुपर्ने बाँकी',0,0],['नगद मौज्दात',o.assets.cash,b.assets.cash],['बैंक मौज्दात',o.assets.bank,b.assets.bank]];
  const side=x=>x?[x[0],R(x[1]),R(x[2])]:['','',''];
  for(let i=0;i<Math.max(L.length,A.length);i++)out.rows.push([...side(L[i]),...side(A[i])]);
  out.foot=[...side(['जम्मा',o.liabilities.total+all(0),b.liabilities.total+b.capital+all(1)]),...side(['जम्मा',o.assets.total+all(0),b.assets.total+b.capital+all(1)])];
  out.note='सम्पत्तिमा वर्षको सुरुमा भएको मूल्य (जिन्सी सूचीका खप्ने सामान र फा. ३४ को घर जग्गा), यो वर्षको पुँजीगत खर्च जोडेर र मिन्हा घटाएर राखिएको छ। त्यति नै रकम पूँजी कोषमा छ।';break}
 case 'audit_trail':{
  out.headers=['भौचर नं.','मिति','कार्य','कहिले','कसले','कारण / पहिलेको विवरण'];
  const act={create:'बनाइयो',edit:'सच्याइयो',cancel:'रद्द गरियो'};
  for(const v of sortVouchers(vouchers))for(const h of v.history??[])if(h.action!=='create'||v.history.length>1)out.rows.push([v.no,v.date,act[h.action]??h.action,new Date(h.at).toLocaleString('en-GB',{timeZone:'Asia/Kathmandu'}),uidName(h.by),[h.note,h.before?'पहिले: '+[h.before.date,'रु. '+rupees(h.before.amount),h.before.party].filter(Boolean).join(', '):''].filter(Boolean).join(' — ')]);
  if(!out.rows.length)out.note='यो वर्ष कुनै भौचर सच्याइएको वा रद्द गरिएको छैन।';break}
 case 'stock_receipts':{
  // Form 31. 14 = 12 + 13, 16 = 14 + 15.
  out.headers=['क्र.सं.','खरिद आदेश / हस्तान्तरण फाराम नं.','जिन्सी वर्गीकरण संकेत नं.','जिन्सी खाता पाना नं.','सामानको नाम','स्पेसिफिकेशन','सामानको पहिचान नं.','मोडेल नं.',...group('मूल्य (बिल बिजक अनुसार)',['इकाई','परिमाण','दर','जम्मा मु.अ.कर बाहेक','मु.अ.कर','सामानको जम्मा मूल्य']),'अन्य खर्च','अन्य खर्च समेत जम्मा रकम','कैफियत'];
  const ins=stock.moves.filter(m=>m.type==='in'&&m.status!=='cancelled'&&months.includes(m.month)).sort((a,b)=>fiscalIndex(a.month)-fiscalIndex(b.month)||a.date.localeCompare(b.date));
  for(const m of ins){const it=stock.items.find(i=>i.id===m.itemId)??{},net=Math.round(m.qty*m.rate/1000);out.rows.push([no(out.rows.length),m.orderNo??'',it.code??'',it.ledgerPage??'',it.name??'',it.spec??'',it.idNo??'',it.modelNo??'',it.unit??'',qtyText(m.qty),R(m.rate),R(net),R(m.vat||0),R(net+(m.vat||0)),R(m.other||0),R(costOf(m)),['दाखिला नं. '+m.no+', '+nepaliDigits(m.date),m.party,m.demandNo&&'माग '+m.demandNo,m.voucherNo&&'भौचर '+m.voucherNo].filter(Boolean).join(' · ')])}
  out.foot=['','','','','जम्मा','','','','','','',...[11,12,13,14,15].map(i=>total(out.rows,i)),''];break}
 case 'stock_nonconsumable':{
  // Form 32: goods that last a year or more, one account for each article.
  out.headers=['मिति','दाखिला नं. / हस्तान्तरण फाराम नं.','स्पेसिफिकेशन','सामानको पहिचान नं.','मोडेल नं.',...group('विवरण',['उत्पादन गर्ने देश वा कम्पनीको नाम','साइज','अनुमानित आयु','सामान प्राप्तिको स्रोत']),...group('आम्दानी',['परिमाण','प्रति इकाई दर (अन्य खर्च समेत)','जम्मा परल मूल्य']),...group('हस्तान्तरण',['परिमाण','जम्मा परल मूल्य']),...group('बाँकी',['परिमाण','जम्मा परल मूल्य']),'कैफियत'];
  for(const it of stock.items.filter(i=>i.kind==='nonconsumable')){out.rows.push(section(article(it),17));
   for(const r of itemLedger(stock,it.id).rows){const isIn=r.opening||r.m.type==='in',about=isIn?['spec','idNo','modelNo','maker','size','life'].map(k=>it[k]??''):Array(6).fill('');
    out.rows.push([r.m?.date??'',r.m?.no??'',...about,r.m?.type==='in'?r.m.party:'',...goods(r),...(r.outQty!=null?[qtyText(r.outQty),R(r.outValue)]:['','']),qtyText(r.qty),R(r.value),r.opening?'शुरु मौज्दात':[MOVE_TYPES[r.m.type],isIn?'':r.m.party,r.m.note].filter(Boolean).join(' — ')])}}
  break}
 case 'stock_consumable':{
  // Form 33: goods that are used up, one account for each article.
  const three=k=>group(k,['परिमाण','दर','रकम']),rate=(value,qty)=>R(qty?Math.round(value*1000/qty):0);
  out.headers=['मिति','दाखिला / निकासी नं.',...three('स्टोर दाखिला (आम्दानी)'),...three('निकासा (खर्च)'),...three('बाँकी'),'कैफियत'];
  for(const it of stock.items.filter(i=>i.kind==='consumable')){out.rows.push(section(article(it),12));
   for(const r of itemLedger(stock,it.id).rows)out.rows.push([r.m?.date??'',r.m?.no??'',...goods(r),...(r.outQty!=null?[qtyText(r.outQty),rate(r.outValue,r.outQty),R(r.outValue)]:['','','']),qtyText(r.qty),rate(r.value,r.qty),R(r.value),r.opening?'शुरु मौज्दात':[MOVE_TYPES[r.m.type],r.m.party,r.m.note].filter(Boolean).join(' — ')])}
  break}
 case 'stock_annual':{
  out.headers=['क्र.सं.','जिन्सी खाता पाना नं.','जिन्सी वर्गीकरण संकेत नं.','जिन्सी सामानको नाम','इकाई',...group('मौज्दात बाँकी',['परिमाण','दर','जम्मा मूल्य रु.']),'जिन्सी सामानको भौतिक अवस्था','कैफियत'];
  annualStatement(stock).forEach((r,i)=>out.rows.push([no(i),r.item.ledgerPage??'',r.item.code,r.item.name,r.item.unit,qtyText(r.qty),R(r.qty?Math.round(r.value*1000/r.qty):0),R(r.value),r.item.condition??'',r.item.location]));
  out.foot=['','','','जम्मा','','','',total(out.rows,7),'',''];break}
 case 'stock_inspection':{
  // Form 37. The committee's findings are noted beside the count on the stock page.
  out.headers=['क्र.सं.','जिन्सी संकेत नं.','जिन्सी खाता पाना नं.','विवरण','इकाई',...group('जिन्सी खाता बमोजिमको मौज्दात',['परिमाण','मूल्य']),...group('स्पेसिफिकेशन अनुसार',['भिडेको','नभिडेको']),...group('भौतिक परीक्षण गर्दा',['घट संख्या','बढ संख्या','घट / बढको मूल्य']),...group('चालु हालतमा',['रहेको','नरहेको']),...group('सामानको अवस्था',['मर्मत गर्नुपर्ने','लिलाम / बिक्री गर्नुपर्ने','मिन्हा गर्नुपर्ने','संरक्षण गर्नुपर्ने']),'कुल परिमाण','कैफियत'];
  const value=new Map(annualStatement(stock).map(r=>[r.item.id,r.value]));
  inspection(stock).forEach((r,i)=>{const worth=value.get(r.item.id)||0,off=r.diff||0;const f=findings(r.item,r.counted);out.rows.push([no(i),r.item.code,r.item.ledgerPage??'',r.item.name,r.item.unit,qtyText(r.book),R(worth),f.good,f.bad,off<0?qtyText(-off):'',off>0?qtyText(off):'',off&&r.book?R(Math.round(worth*Math.abs(off)/r.book)):'',f.running,f.idle,f.repair,f.sell,f.drop,f.keep,f.all,r.counted==null?'गन्न बाँकी':''])});break}
 default:yearEndReport(id,out,{book,vouchers,stock,land,yearStart,lastYear});
 }
 out.blankZero=['daily','cash_summary','cashbook','advance_pending','income_month','expense_month','income_year','expense_year','advance_ledger','deposit_goshwara','deposit_personal','budget','faatwari','balance_sheet','trial','ie_month','ie_quarter','ie_year','ie_range','stock_receipts','asset_register'].includes(id);
 out.money=out.headers.map((_,i)=>out.rows.some(r=>r[i]&&typeof r[i]==='object'));
 return out;
}
// Plain values for Excel: money cells become rupee numbers.
export const cellValue=c=>c&&typeof c==='object'?Math.round(c.money)/100:(c??'');
