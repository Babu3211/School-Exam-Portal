// V47 school accounts: printable/exportable tables for the 2076 manual forms.
// Every report returns {id,title,form,headers:[...],rows:[[...]],foot:[...]|null,money:[colIndex...],note}.
import {annualStatement,itemLedger,inspection,qtyText,STOCK_KINDS,MOVE_TYPES} from './accounts-stock.mjs';
import {bankSummary,SOURCES,MONTH_NAMES,FISCAL_MONTHS,QUARTERS,VOUCHER_TYPES,fiscalIndex,rupees,nepaliDigits,journalLines,sortVouchers,
 cashBook,headMatrix,periodStatement,budgetLedger,advanceRegister,depositRegister,bankReconciliation,trialBalance,balanceSheet,openAdvances,accountName,rememberParties} from './accounts-core.mjs';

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
 {id:'stock_receipts',form:'फा. ३१',title:'दाखिला प्रतिवेदन (जिन्सी प्राप्ति)',period:'month'},
 {id:'stock_nonconsumable',form:'फा. ३२',title:'खर्च भएर नजाने (खप्ने) जिन्सी सामान खाता',period:'year'},
 {id:'stock_consumable',form:'फा. ३३',title:'खर्च भएर जाने (नखप्ने) जिन्सी सामान खाता',period:'year'},
 {id:'stock_annual',form:'फा. ३६',title:'जिन्सी मौज्दातको वार्षिक विवरण',period:'year'},
 {id:'stock_inspection',form:'फा. ३७',title:'जिन्सी निरीक्षण फाराम',period:'year'}
]);
// Printed together for the auditor (year-end packet).
export const AUDIT_PACKET=Object.freeze(['ie_year','balance_sheet','trial','budget','income_year','expense_year','bank_summary','cashbook','advance_pending','advance_ledger','deposit_goshwara','deposit_statement','bankrec','stock_annual','stock_inspection','audit_trail','vouchers']);

// Who signs, as printed under each form of the manual. Forms not listed use the usual four signatures.
const SIGN=Object.freeze({income_month:['तयार गर्ने','प्रधानाध्यापक'],income_year:['तयार गर्ने','प्रधानाध्यापक'],expense_month:['तयार गर्ने','प्रधानाध्यापक'],expense_year:['तयार गर्ने','प्रधानाध्यापक'],
 cashbook:['पेश गर्ने','प्रमाणित गर्ने'],budget:['पेश गर्ने','स्वीकृत गर्ने'],faatwari:['तयार गर्ने','पेश गर्ने','प्रमाणित गर्ने'],advance_pending:['तयार गर्ने','पेश गर्ने','स्वीकृत गर्ने'],bankrec:['पेश गर्ने','स्वीकृत गर्ने'],
 balance_sheet:['तयार गर्ने','प्रमाणित गर्ने'],stock_receipts:['तयार गर्ने','प्र.अ. / अध्यक्ष']});
// Source columns of forms 6 and 10, in the manual's order.
const SOURCE_COLUMNS=Object.freeze({
 income:[['current','सशर्त चालु अनुदान'],['capital','सशर्त पुँजीगत अनुदान'],['equal','समानीकरण अनुदान'],['province','प्रदेश सरकारबाट प्राप्त अनुदान'],['local','स्थानीय तहको आन्तरिक स्रोतबाट प्राप्त अनुदान'],['internal','विद्यालयको आन्तरिक स्रोतबाट प्राप्त आय'],['donation','चन्दाबाट प्राप्त आय'],['other','अन्य विविध आय'],['org','अन्य संघ संस्थाबाट प्राप्त आय']],
 expense:[['current','सशर्त चालु अनुदान'],['capital','सशर्त पुँजीगत अनुदान'],['equal','समानीकरण अनुदान'],['province','प्रदेश सरकारको अनुदान'],['local','स्थानीय तहको आन्तरिक स्रोत'],['internal','विद्यालयको आन्तरिक स्रोत'],['org','अन्य संघ संस्था'],['donation','चन्दा'],['other','अन्य शीर्षकको आय']]});
// A federal grant is told apart by its head: equalisation 13311, capital 13313 or a capital expense head.
function sourceColumn(source,head){
 if(source==='federal')return head?.code==='13311'?'equal':head?.code==='13313'||head?.kind==='capital'?'capital':'current';
 return ['internal','other'].includes(source)&&head?.id==='i_donation'?'donation':source;
}
const R=n=>({money:n});            // marker for money cells (paisa)
const total=(rows,i)=>R(rows.reduce((a,r)=>a+(r[i]?.money??0),0));
// A heading that runs across the whole table (one person, or one part of a form).
const section=(text,width)=>Object.assign([text,...Array(width-1).fill('')],{section:true});
const goods=r=>r.inQty!=null?[qtyText(r.inQty),R(r.inRate??(r.inQty?Math.round(r.inValue*1000/r.inQty):0)),R(r.inValue)]:['','',''];
const no=i=>nepaliDigits(i+1);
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

export function buildReport(id,{book,vouchers,stock=null,period='year',value=null,bankId=null,headId=null,asOf='',statementBalance=0,statements=null,releases=[],uidName=u=>u}){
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
  out.headers=['मिति','भौचर नं.','विवरण','नगद मौज्दात — डेबिट','नगद मौज्दात — क्रेडिट','नगद मौज्दात — बाँकी','बैंक मौज्दात — डेबिट','बैंक मौज्दात — क्रेडिट','बैंक मौज्दात — चेक / विद्युतीय कारोबार नं.','बैंक मौज्दात — बाँकी','बजेट खर्च — संकेत नं.','बजेट खर्च — रकम','चालु आ.व. को पेश्की — दिइएको','चालु आ.व. को पेश्की — फर्छ्योट','गत विगत आ.व. को पेश्की — फर्छ्योट','विविध — डेबिट','विविध — क्रेडिट','कैफियत'];
  const t=Array(17).fill(0);let open=null;
  for(const r of cb.rows){
   if(r.opening){open=r;continue}
   if(r.cancelled){if(inPeriod(r.v,months))out.rows.push([r.v.date,r.v.no,'रद्द भौचर — '+(r.v.cancelReason||''),...Array(15).fill('')])
    ;continue}
   if(fiscalIndex(r.v.month)<fiscalIndex(months[0])){open={cash:r.cash,bank:r.bank};continue}
   if(!inPeriod(r.v,months))continue;
   const vals=[r.cashDr,r.cashCr,null,r.bankDr,r.bankCr,null,null,null,r.budget,r.advGiven,r.advSettled,r.priorSettled,r.miscDr,r.miscCr];
   out.rows.push([r.v.date,r.v.no,[typeName(r.v),r.v.party,story(r.v)].filter(Boolean).join(' — '),R(r.cashDr),R(r.cashCr),R(r.cash),R(r.bankDr),R(r.bankCr),r.v.chequeNo||r.v.bankVoucherNo||'',R(r.bank),r.budgetCode,R(r.budget),R(r.advGiven),R(r.advSettled),R(r.priorSettled),R(r.miscDr),R(r.miscCr),'']);
   for(const [i,k] of [[3,'cashDr'],[4,'cashCr'],[6,'bankDr'],[7,'bankCr'],[11,'budget'],[12,'advGiven'],[13,'advSettled'],[14,'priorSettled'],[15,'miscDr'],[16,'miscCr']])t[i]+=r[k];
  }
  out.rows.unshift(['','','अघिल्लो मौज्दात (ल्याएको)','','',R(open?.cash??0),'','','',R(open?.bank??0),'','','','','','','','']);
  const lastCash=out.rows.at(-1)?.[5]?.money??0,lastBank=out.rows.at(-1)?.[9]?.money??0;
  out.foot=['','','जम्मा / बाँकी',R(t[3]),R(t[4]),R(lastCash),R(t[6]),R(t[7]),'',R(lastBank),'',R(t[11]),R(t[12]),R(t[13]),R(t[14]),R(t[15]),R(t[16]),''];break}
 case 'income_month':case 'expense_month':{
  const kind=id.startsWith('income')?'income':'expense',cols=SOURCE_COLUMNS[kind],heads=new Map(book.heads[kind].map(h=>[h.id,h])),prefix=kind==='income'?'inc:':'exp:';
  out.headers=['सि.नं.','गो.भौ.नं.','मिति',(kind==='income'?'आम्दानी':'खर्च')+' शीर्षक नं.','शीर्षकको नाम',...cols.map(([,n])=>(kind==='income'?'आम्दानीको स्रोत':'खर्चको स्रोत')+' — '+n),'जम्मा रु.'];
  for(const v of sortVouchers(active.filter(v=>inPeriod(v,months)))){
   const rows=new Map();
   for(const l of journalLines(v))if(l.acct.startsWith(prefix)){const h=heads.get(l.acct.slice(4)),key=l.acct+l.source,n=kind==='income'?l.cr-l.dr:l.dr-l.cr;const r=rows.get(key)??{h,col:sourceColumn(l.source||'internal',h),n:0};r.n+=n;rows.set(key,r)}
   for(const {h,col,n} of rows.values())out.rows.push([no(out.rows.length),v.no,v.date,h?.code??'',h?.name??'',...cols.map(([k])=>R(k===col?n:0)),R(n)]);
  }
  out.foot=['','','','','जम्मा',...cols.map((_,i)=>total(out.rows,i+5)),total(out.rows,cols.length+5)];break}
 case 'income_year':case 'expense_year':{
  const kind=id.startsWith('income')?'income':'expense',m=headMatrix(book,vouchers,kind).filter(r=>r.total);
  out.headers=['सि.नं.',(kind==='income'?'आम्दानी':'खर्च')+' शीर्षक नं.','शीर्षकको नाम',...FISCAL_MONTHS.map(monthName),'जम्मा रु.'];
  m.forEach((r,i)=>out.rows.push([no(i),r.head.code,r.head.name,...FISCAL_MONTHS.map(x=>R(r.months[x])),R(r.total)]));
  out.foot=['','','जम्मा',...FISCAL_MONTHS.map((_,i)=>total(out.rows,i+3)),total(out.rows,15)];break}
 case 'budget':{
  // Form 13: budget, money received and spending, one column for each expense head.
  const first=fiscalIndex(months[0]),last=fiscalIndex(lastMonth),got=released(last),spent=active.filter(v=>fiscalIndex(v.month)<=last);
  const lines=v=>{const m={};for(const l of journalLines(v))if(l.acct.startsWith('exp:'))m[l.acct.slice(4)]=(m[l.acct.slice(4)]||0)+l.dr-l.cr;return m};
  const heads=budgetLedger(book,vouchers).filter(r=>r.budget||r.spent||got.some(g=>g.code&&String(g.code)===r.head.code)).map(r=>({...r.head,budget:r.budget}));
  out.headers=['मिति','भौचर नं.','चेक / विद्युतीय कारोबार नं.','विवरण','जम्मा रु.',...heads.map(h=>'खर्च शीर्षक — '+headName(h))];
  const width=out.headers.length,sum=list=>heads.map((_,i)=>list.reduce((a,r)=>a+r[i],0)),add=(label,all,per,lead=['','',''])=>out.rows.push([...lead,label,R(all),...per.map(R)]);
  const money=(label,list)=>{const before=list.filter(x=>x.at<first),now=list.filter(x=>x.at>=first);for(const x of now)add(x.text,x.all,x.per,x.lead);
   const all=l=>l.reduce((a,x)=>a+x.all,0);add('जम्मा',all(now),sum(now.map(x=>x.per)));add('गत महिनासम्मको '+label,all(before),sum(before.map(x=>x.per)));add('कुल '+label,all(list),sum(list.map(x=>x.per)));return {all:all(list),per:sum(list.map(x=>x.per))}};
  const blank=label=>out.rows.push(['','','',label,...Array(width-4).fill('')]);
  out.rows.push(section('बजेट',width));for(const x of ['स्वीकृत आ.व. को विनियोजन','थप बजेट विनियोजन','रकमान्तरबाट थप / घट','स्रोतान्तरबाट थप / घट'])blank(x);
  const budget=heads.map(h=>h.budget),budgetAll=budget.reduce((a,b)=>a+b,0);add('जम्मा कायम भएको बजेट',budgetAll,budget);
  out.rows.push(section('निकासा',width));
  const known=r=>heads.findIndex(h=>h.code&&h.code===String(r.code??'').trim());
  money('निकासा',got.map(r=>({at:fiscalIndex(Number(r.date.slice(5,7))),all:r.amount,per:heads.map((_,i)=>i===known(r)?r.amount:0),text:[r.letter,r.source,r.period].filter(Boolean).join(' — ')||'निकासा',lead:[r.date,r.number??'',r.bankRef??'']})));
  out.rows.push(section('खर्च',width));
  const cost=money('खर्च',sortVouchers(spent).map(v=>({v,m:lines(v)})).filter(x=>Object.keys(x.m).length).map(({v,m})=>({at:fiscalIndex(v.month),all:Object.values(m).reduce((a,b)=>a+b,0),per:heads.map(h=>m[h.id]||0),text:[v.party,story(v)].filter(Boolean).join(' — ')||typeName(v),lead:[v.date,v.no,v.chequeNo||v.bankVoucherNo||'']})));
  out.foot=['','','','बजेट बाँकी',R(budgetAll-cost.all),...budget.map((b,i)=>R(b-cost.per[i]))];
  out.note=(heads.some((h,i)=>h.budget<cost.per[i])?'⚠ केही शीर्षकमा बजेटभन्दा बढी खर्च भएको छ। ':'')+'निकासा फा. ४० बाट आउँछ। सेटिङमा अन्तिम बजेट मात्र राखिन्छ, त्यसैले विनियोजन, थप र रकमान्तरका चार लाइन हातले भर्नुहोस्।';break}
 case 'faatwari':{
  // Form 14. Column 7 = 5 + 6, column 9 = 7 - 8, column 10 = 3 - 7.
  const st=periodStatement(book,vouchers,months),got=released(fiscalIndex(lastMonth)),adv=until=>openAdvances(book,vouchers.filter(v=>fiscalIndex(v.month)<=until),asOf).reduce((a,x)=>a+(x.prior?0:x.amount),0);
  out.headers=['खर्च शीर्षक नं.','खर्च शीर्षकको नाम','अन्तिम बजेट','यो महिनासम्मको निकासा','गत महिनासम्मको खर्च','यो महिनाको खर्च','यो महिनासम्मको खर्च','पेश्की','पेश्की बाहेक खर्च रकम','बाँकी बजेट'];
  const row=(code,name,budget,release,before,during,advance)=>out.rows.push([code,name,...[budget,release,before,during,before+during,advance,before+during-advance,budget-before-during].map(R)]);
  let left=got.reduce((a,r)=>a+r.amount,0);
  for(const r of st.expense){const g=r.head.code?got.filter(x=>String(x.code??'').trim()===r.head.code).reduce((a,x)=>a+x.amount,0):0;if(!r.approved&&!r.toDate&&!g)continue;left-=g;row(r.head.code,r.head.name,r.approved,g,r.before,r.during,0)}
  if(left>0)row('','शीर्षक नं. नमिलेको निकासा',0,left,0,0,0);
  const before=adv(fiscalIndex(months[0])-1),now=adv(fiscalIndex(lastMonth));if(before||now)row('','फर्छ्योट गर्न बाँकी पेश्की (यो आ.व.)',0,0,before,now-before,now);
  out.foot=['','जम्मा',...Array.from({length:8},(_,i)=>total(out.rows,i+2))];break}
 case 'ie_month':case 'ie_quarter':case 'ie_year':case 'ie_range':{
  const st=periodStatement(book,vouchers,months);
  const side=(rows,label)=>rows.filter(r=>r.approved||r.toDate).map(r=>[label,headName(r.head),R(r.approved),R(r.before),R(r.during),R(r.toDate),R(r.remaining)]);
  out.headers=['','संकेत / शीर्षक','स्वीकृत','गत अवधिसम्म','यो अवधिको','हालसम्मको','बाँकी'];
  out.rows.push(...side(st.income,'आय'),['','जम्मा आय',...['approved','before','during','toDate','remaining'].map(k=>R(st.incomeTotal[k]))]);
  out.rows.push(...side(st.expense,'व्यय'),['','जम्मा व्यय',...['approved','before','during','toDate','remaining'].map(k=>R(st.expenseTotal[k]))]);
  const bal=balanceSheet(book,vouchers.filter(v=>upTo(v,lastMonth)));
  out.foot=['','यो अवधिसम्म आय−व्यय (बचत)','','',R(st.incomeTotal.during-st.expenseTotal.during),R(st.incomeTotal.toDate-st.expenseTotal.toDate),''];
  out.note='अवधिको अन्त्यमा नगद मौज्दात रु. '+rupees(bal.assets.cash)+', बैंक मौज्दात रु. '+rupees(bal.assets.bank)+', बाँकी पेश्की रु. '+rupees(bal.assets.advances)+', धरौटी रु. '+rupees(bal.liabilities.deposits)+'।';
  break}
 case 'advance_pending':case 'advance_ledger':{
  const upto=id==='advance_pending'?vouchers.filter(v=>upTo(v,lastMonth)):vouchers;
  const a=advanceRegister(book,upto);
  if(id==='advance_pending'){
   // Form 15. An opening advance has no due date here; it was due at the end of its own year.
   const both=(k,x)=>k+' — '+x,three=['म्याद ननाघेको रकम','फर्छ्योटको अन्तिम म्याद','म्याद नाघेको रकम'];
   out.headers=['पेश्की लिएको मिति','गो.भौ.नं.','पेश्कीको विवरण','पेश्की लिने व्यक्ति / फर्म','कर्मचारी भए पद','पेश्की संकेत नं.','खर्च उपशीर्षक नं.',...three.map(x=>both('चालु आ.व. को पेश्की',x)),...three.map(x=>both('गत आ.व. को पेश्की',x)),...['म्याद ननाघेको','म्याद नाघेको','जम्मा'].map(x=>both('कुल पेश्की',x)),'कैफियत'];
   for(const x of openAdvances(book,upto,asOf)){const late=x.overdue||(x.prior&&!x.due),cell=[R(late?0:x.amount),x.due,R(late?x.amount:0)],none=[R(0),'',R(0)];
    out.rows.push([x.v?.date??'गत वर्ष',x.v?.no??'',x.narration,x.party,'','',x.v?.activityCode??'',...(x.prior?none:cell),...(x.prior?cell:none),R(late?0:x.amount),R(late?x.amount:0),R(x.amount),''])}
   const T=i=>total(out.rows,i);out.foot=['','','','जम्मा','','','',T(7),'',T(9),T(10),'',T(12),T(13),T(14),T(15),''];
   if(T(14).money)out.note='⚠ म्याद नाघेको पेश्की रु. '+rupees(T(14).money)+' छ।';
  }else{
   out.headers=['मिति','भौचर नं.','कारोबार संकेत नं.','कारोबारको विवरण','डेबिट रु.','क्रेडिट रु.','बाँकी रु.','कैफियत'];
   for(const r of a.list){let bal=0;out.rows.push(section('पेश्की पाउनेको नाम: '+r.party,8));for(const x of r.rows){bal+=x.dr-x.cr;out.rows.push([x.v?.date??'',x.v?.no??'',x.v?.activityCode??'',x.opening?x.narration:[typeName(x.v),story(x.v)].filter(Boolean).join(' — '),R(x.dr),R(x.cr),R(bal),''])}}
  }break}
 case 'deposit_goshwara':case 'deposit_personal':case 'deposit_statement':{
  const d=depositRegister(book,id==='deposit_statement'?vouchers.filter(v=>upTo(v,lastMonth)):vouchers);
  if(id==='deposit_statement'){
   out.headers=['धरौटी राख्ने','शुरु बाँकी','प्राप्त','फिर्ता / सदरस्याहा','बाँकी धरौटी'];
   for(const r of d.list.filter(r=>r.balance||r.received||r.paid))out.rows.push([r.party,R(r.opening),R(r.received),R(r.paid),R(r.balance)]);
   out.foot=['जम्मा',R(d.list.reduce((s,r)=>s+r.opening,0)),R(d.list.reduce((s,r)=>s+r.received,0)),R(d.list.reduce((s,r)=>s+r.paid,0)),R(d.total)];
   const bs=balanceSheet(book,vouchers.filter(v=>upTo(v,lastMonth)));out.note='बैंक मौज्दात रु. '+rupees(bs.assets.bank)+' भित्र धरौटी रु. '+rupees(d.total)+' समावेश छ; धरौटी रकम अन्य खर्चमा प्रयोग गर्न मिल्दैन।';
  }else if(id==='deposit_goshwara'){
   // Form 19: one line for each depositor. Column 7 = 5 + 6, column 8 = 4 - 7.
   out.headers=['सि.नं.','धरौटी राख्ने व्यक्ति / संस्थाको नाम','खाता पाना नं.','धरौटी प्राप्त रु.','धरौटी फिर्ता रु.','सदरस्याहा रु.','जम्मा रु.','बाँकी रु.','कैफियत'];
   d.list.forEach((r,i)=>{const kept=r.rows.reduce((s,x)=>s+(x.v?.type==='deposit_forfeit'?x.dr:0),0);out.rows.push([no(i),r.party,r.rows.map(x=>x.v?.ledgerPage).find(Boolean)??'',R(r.opening+r.received),R(r.paid-kept),R(kept),R(r.paid),R(r.balance),r.opening?'गत वर्षको बाँकी समेत':''])});
   out.foot=['','जम्मा','',...[3,4,5,6,7].map(i=>total(out.rows,i)),''];
  }else{
   out.headers=['मिति','भौचर नं.','कारोबारको विवरण','धरौटी प्राप्त रु.','धरौटी फिर्ता रु.','सदरस्याहा रु.','बाँकी रु.','कैफियत'];
   for(const r of d.list){let bal=0;out.rows.push(section('धरौटी राख्नेको नाम: '+r.party,8));for(const x of r.rows){bal+=x.cr-x.dr;const kept=x.v?.type==='deposit_forfeit';out.rows.push([x.v?.date??'',x.v?.no??'',x.opening?x.narration:[typeName(x.v),story(x.v)].filter(Boolean).join(' — '),R(x.cr),R(kept?0:x.dr),R(kept?x.dr:0),R(bal),''])}}
  }break}
 case 'bankrec':{
  const banks=bankId?[book.banks.find(b=>b.id===bankId)].filter(Boolean):book.banks;
  // Form 16 goes from the school's own balance to what the bank should show.
  out.headers=['सि.नं.','मिति','चेक / बैंक भौचर / विद्युतीय कारोबार नं.','विवरण','रकम रु.'];
  const line=(mark,label,n)=>out.rows.push([mark,'','',label,R(n)]),part=(mark,label,list,sum)=>{out.rows.push([mark,'','',label,'']);list.forEach((x,i)=>out.rows.push([no(i),x.v.date,x.v.chequeNo||x.v.bankVoucherNo||'भौचर '+x.v.no,[x.v.party,story(x.v)].filter(Boolean).join(' — ')||typeName(x.v),R(x.amount)]));line('','जम्मा',sum)};
  for(const b of banks){
   const r=bankReconciliation(book,vouchers,{bankId:b.id,statementBalance:Number(statements?statements[b.id]:statementBalance)||0,uptoMonth:lastMonth});
   out.rows.push(section('बैंकको नाम र खाता नं.: '+[b.name||'बैंक',b.accountNo].filter(Boolean).join(' — '),5));
   line('क','श्रेस्ता अनुसारको मौज्दात',r.bookBalance);
   part('ख','जोड्ने: श्रेस्तामा भुक्तानी जनाइएको तर बैंकबाट भुक्तानी नभएको',r.unclearedOut,r.outSum);
   part('ग','घटाउने: श्रेस्तामा आम्दानी जनाइएको तर बैंकमा जम्मा नभएको',r.unclearedIn,r.inSum);
   line('घ','कायम हुने बैंकको मौज्दात (क + ख − ग)',r.bookBalance+r.outSum-r.inSum);
   line('ङ','बैंक स्टेटमेन्ट अनुसारको मौज्दात',r.statementBalance);
   line('च','फरक रकम (घ − ङ)',0-r.difference);
   if(r.difference&&statements&&statements[b.id]==null)out.note='बैंक स्टेटमेन्टको रकम नभरिएका खाताको फरक मिलाउन बाँकी छ।';
   else if(r.difference)out.note='⚠ फरक देखियो: बैंक स्टेटमेन्ट मौज्दात र "बैंकमा देखियो" चिन्ह जाँच्नुहोस्।';
  }break}
 case 'trial':{
  const tb=trialBalance(book,vouchers.filter(v=>upTo(v,lastMonth)));
  out.headers=['विवरण','डेबिट रु.','क्रेडिट रु.','कैफियत'];
  for(const r of tb.rows)out.rows.push([r.name,R(r.dr),R(r.cr),'']);
  out.foot=['जम्मा',R(tb.dr),R(tb.cr),''];if(tb.dr!==tb.cr)out.note='⚠ डेबिट र क्रेडिट बराबर भएन।';break}
 case 'balance_sheet':{
  const b=balanceSheet(book,vouchers),o=balanceSheet(book,[]);
  const cols=['विवरण','गत वर्षको रकम','यो वर्षको रकम','फरक जम्मा'];out.headers=[...cols.map(x=>'दायित्व — '+x),...cols.map(x=>'सम्पत्ति — '+x)];
  // Capital spending of the year stands as property on one side and as the capital fund on the other.
  const KINDS=[['जग्गा',/^314/],['भवन',/^3111[12]/],['फर्निचर',/^31115/],['मेसिनरी औजार',/^31122/],['सवारी साधन',/^31121/]],own=KINDS.map(()=>0);let other=0;
  for(const r of headMatrix(book,vouchers,'expense'))if(r.head.kind==='capital'){const i=KINDS.findIndex(([,code])=>code.test(r.head.code));if(i<0)other+=r.total;else own[i]+=r.total}
  const L=[['पूँजी कोष',0,b.capital],...[['अन्य कोषहरू: सञ्चित कोष','openingFund'],['अन्य कोषहरू: यो वर्षको बचत','surplus'],['दिनुपर्ने बाँकी (कर कट्टी)','tds'],['धरौटी','deposits']].map(([n,k])=>[n,o.liabilities[k],b.liabilities[k]]),['सापटी',0,0]];
  const A=[...KINDS.map(([n],i)=>[n,0,own[i]]),...(other?[['अन्य पुँजीगत सम्पत्ति',0,other]]:[]),['पेश्की बाँकी',o.assets.advances,b.assets.advances],['लिनुपर्ने बाँकी',0,0],['नगद मौज्दात',o.assets.cash,b.assets.cash],['बैंक मौज्दात',o.assets.bank,b.assets.bank]];
  const side=x=>x?[x[0],R(x[1]),R(x[2]),R(x[2]-x[1])]:['','','',''];
  for(let i=0;i<Math.max(L.length,A.length);i++)out.rows.push([...side(L[i]),...side(A[i])]);
  out.foot=[...side(['जम्मा',o.liabilities.total,b.liabilities.total+b.capital]),...side(['जम्मा',o.assets.total,b.assets.total+b.capital])];
  out.note='जग्गा, भवन, फर्निचर आदिमा यो वर्ष भएको पुँजीगत खर्च मात्र जोडिएको छ, र त्यति नै रकम पूँजी कोषमा छ। अघिल्ला वर्षका सम्पत्तिको मूल्य फा. ३२ र फा. ३४ बाट थप्नुहोस्।';break}
 case 'audit_trail':{
  out.headers=['भौचर नं.','मिति','कार्य','कहिले','कसले','कारण / पहिलेको विवरण'];
  const act={create:'बनाइयो',edit:'सच्याइयो',cancel:'रद्द गरियो'};
  for(const v of sortVouchers(vouchers))for(const h of v.history??[])if(h.action!=='create'||v.history.length>1)out.rows.push([v.no,v.date,act[h.action]??h.action,new Date(h.at).toLocaleString('en-GB',{timeZone:'Asia/Kathmandu'}),uidName(h.by),[h.note,h.before?'पहिले: '+[h.before.date,'रु. '+rupees(h.before.amount),h.before.party].filter(Boolean).join(', '):''].filter(Boolean).join(' — ')]);
  if(!out.rows.length)out.note='यो वर्ष कुनै भौचर सच्याइएको वा रद्द गरिएको छैन।';break}
 case 'stock_receipts':{
  out.headers=['क्र.सं.','जिन्सी खा.पा.नं.','सामानको नाम','स्पेसिफिकेशन','इकाई','परिमाण',...['प्रति इकाई दर','मु.अ.कर प्रति इकाई','इकाई मूल्य','अन्य खर्च','जम्मा'].map(x=>'मूल्य (बिल अनुसार) — '+x),'कैफियत'];
  const ins=stock.moves.filter(m=>m.type==='in'&&m.status!=='cancelled'&&months.includes(m.month)).sort((a,b)=>fiscalIndex(a.month)-fiscalIndex(b.month)||a.date.localeCompare(b.date));
  for(const m of ins){const it=stock.items.find(i=>i.id===m.itemId);out.rows.push([no(out.rows.length),it?.code??'',it?.name??'','',it?.unit??'',qtyText(m.qty),R(m.rate),'',R(m.rate),'',R(Math.round(m.qty*m.rate/1000)),[nepaliDigits(m.date),'दा.नं. '+m.no,m.party,m.demandNo&&'माग '+m.demandNo,m.orderNo&&'खरिद आदेश '+m.orderNo,m.voucherNo&&'भौचर '+m.voucherNo].filter(Boolean).join(' · ')])}
  out.foot=['','','जम्मा','','','','','','','',total(out.rows,10),''];break}
 case 'stock_nonconsumable':{
  // Form 32: goods that last a year or more, one page for each kind of goods.
  const inn=['परिमाण','प्रति इकाई मूल्य','अन्य खर्च','जम्मा परल मूल्य'].map(x=>'आम्दानी — '+x),two=k=>['परिमाण','जम्मा परल मूल्य'].map(x=>k+' — '+x);
  out.headers=['मिति','दाखिला / निकासा नं.','स्पेसिफिकेशन','कम्पनी','साइज','अनुमानित आयु','प्राप्तिको स्रोत',...inn,...two('खर्च'),...two('बाँकी'),'कैफियत'];
  for(const it of stock.items.filter(i=>i.kind==='nonconsumable')){out.rows.push(section('सामानको नाम: '+[it.name,it.code&&'खाता पाना नं. '+it.code,'इकाई: '+it.unit,it.location&&'स्थान: '+it.location].filter(Boolean).join(' · '),16));
   for(const r of itemLedger(stock,it.id).rows){const [qty,rate,value]=goods(r);out.rows.push([r.m?.date??'',r.m?.no??'','','','','',r.m?.type==='in'?r.m.party:'',qty,rate,'',value,...(r.outQty!=null?[qtyText(r.outQty),R(r.outValue)]:['','']),qtyText(r.qty),R(r.value),r.opening?'शुरु मौज्दात':[MOVE_TYPES[r.m.type],r.m.type==='in'?'':r.m.party,r.m.note].filter(Boolean).join(' — ')])}}
  break}
 case 'stock_consumable':{
  // Form 33: goods that are used up.
  const three=k=>['परिमाण','दर','रकम'].map(x=>k+' — '+x);
  out.headers=['क्र.सं.','मिति','खाता पाना नं.','सामानको नाम','इकाई','दाखिला / निकासा नं.',...three('आम्दानी'),...three('खर्च'),...three('बाँकी'),'कैफियत'];
  const rate=(value,qty)=>R(qty?Math.round(value*1000/qty):0);
  for(const it of stock.items.filter(i=>i.kind==='consumable'))for(const r of itemLedger(stock,it.id).rows)
   out.rows.push([no(out.rows.length),r.m?.date??'',it.code,it.name,it.unit,r.m?.no??'',...goods(r),...(r.outQty!=null?[qtyText(r.outQty),rate(r.outValue,r.outQty),R(r.outValue)]:['','','']),qtyText(r.qty),rate(r.value,r.qty),R(r.value),r.opening?'शुरु मौज्दात':[MOVE_TYPES[r.m.type],r.m.party,r.m.note].filter(Boolean).join(' — ')]);
  break}
 case 'stock_annual':{
  out.headers=['संकेत','सामान','प्रकार','एकाइ','शुरु परिमाण','शुरु रकम','प्राप्त परिमाण','प्राप्त रकम','निकासा परिमाण','निकासा रकम','बाँकी परिमाण','बाँकी रकम'];
  const a=annualStatement(stock);
  for(const r of a)out.rows.push([r.item.code,r.item.name,STOCK_KINDS[r.item.kind],r.item.unit,qtyText(r.openQty),R(r.openValue),qtyText(r.inQty),R(r.inValue),qtyText(r.outQty),R(r.outValue),qtyText(r.qty),R(r.value)]);
  const t=k=>R(a.reduce((s,r)=>s+r[k],0));out.foot=['','जम्मा','','','',t('openValue'),'',t('inValue'),'',t('outValue'),'',t('value')];break}
 case 'stock_inspection':{
  out.headers=['संकेत','सामान','प्रकार','एकाइ','स्थान','खाता अनुसार','निरीक्षणमा भेटिएको','फरक','कैफियत'];
  for(const r of inspection(stock))out.rows.push([r.item.code,r.item.name,STOCK_KINDS[r.item.kind],r.item.unit,r.item.location,qtyText(r.book),r.counted==null?'':qtyText(r.counted),r.diff==null?'':(r.diff===0?'0':(r.diff<0?'-':'+')+qtyText(Math.abs(r.diff))),r.diff?'जाँच आवश्यक':'']);
  break}
 }
 out.blankZero=['daily','cash_summary','cashbook','advance_pending','income_month','expense_month','income_year','expense_year','advance_ledger','deposit_goshwara','deposit_personal','budget','faatwari','balance_sheet','trial'].includes(id);
 out.money=out.headers.map((_,i)=>out.rows.some(r=>r[i]&&typeof r[i]==='object'));
 return out;
}
// Plain values for Excel: money cells become rupee numbers.
export const cellValue=c=>c&&typeof c==='object'?Math.round(c.money)/100:(c??'');
