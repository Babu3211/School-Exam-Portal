// V47 school accounts: printable/exportable tables for the 2076 manual forms.
// Every report returns {id,title,form,headers:[...],rows:[[...]],foot:[...]|null,money:[colIndex...],note}.
import {annualStatement,itemLedger,inspection,qtyText,STOCK_KINDS,MOVE_TYPES} from './accounts-stock.mjs';
import {SOURCES,MONTH_NAMES,FISCAL_MONTHS,QUARTERS,VOUCHER_TYPES,fiscalIndex,rupees,nepaliDigits,journalLines,sortVouchers,
 cashBook,headMatrix,periodStatement,budgetLedger,advanceRegister,depositRegister,bankReconciliation,trialBalance,balanceSheet,accountName,rememberParties} from './accounts-core.mjs';

export const REPORTS=Object.freeze([
 {id:'vouchers',form:'फा. ५/९',title:'भौचर किताब (सबै गोश्वारा भौचर)',period:'month'},
 {id:'cashbook',form:'फा. १२',title:'बैंक नगदी किताब',period:'month'},
 {id:'income_month',form:'फा. ६',title:'मासिक आम्दानी खाता',period:'year'},
 {id:'income_year',form:'फा. ७',title:'वार्षिक आम्दानी खाता (स्रोतगत)',period:'year'},
 {id:'expense_month',form:'फा. १०',title:'मासिक खर्च खाता',period:'year'},
 {id:'expense_year',form:'फा. ११',title:'वार्षिक खर्च खाता (स्रोतगत)',period:'year'},
 {id:'budget',form:'फा. १३',title:'बजेट खाता',period:'year'},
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
 {id:'stock_consumable',form:'फा. ३२',title:'खप्ने जिन्सी सामान खाता',period:'year'},
 {id:'stock_nonconsumable',form:'फा. ३३',title:'नखप्ने जिन्सी सामान खाता',period:'year'},
 {id:'stock_annual',form:'फा. ३६',title:'जिन्सी मौज्दातको वार्षिक विवरण',period:'year'},
 {id:'stock_inspection',form:'फा. ३७',title:'जिन्सी निरीक्षण फाराम',period:'year'}
]);
// Printed together for the auditor (year-end packet).
export const AUDIT_PACKET=Object.freeze(['ie_year','balance_sheet','trial','budget','income_year','expense_year','cashbook','advance_pending','advance_ledger','deposit_goshwara','deposit_statement','bankrec','stock_annual','stock_inspection','audit_trail','vouchers']);

const R=n=>({money:n});            // marker for money cells (paisa)
const headName=h=>(h.code?h.code+' — ':'')+h.name;
const typeName=v=>VOUCHER_TYPES[v.type]?.name??v.type;
const monthName=m=>MONTH_NAMES[m-1];
const inPeriod=(v,months)=>months.includes(v.month);
const upTo=(v,month)=>fiscalIndex(v.month)<=fiscalIndex(month);
const headOf=(book,v)=>{const id=v.headId;return book.heads.income.find(h=>h.id===id)??book.heads.expense.find(h=>h.id===id)};

export function periodMonths(period,value){
 if(period==='month')return [Number(value)];
 if(period==='quarter')return QUARTERS.find(q=>q.id===Number(value))?.months??QUARTERS[0].months;
 return [...FISCAL_MONTHS];
}
export function periodLabel(period,value){
 if(period==='month')return monthName(Number(value))+' महिना';
 if(period==='quarter')return QUARTERS.find(q=>q.id===Number(value))?.name??'';
 return 'पूरा आर्थिक वर्ष';
}

export function buildReport(id,{book,vouchers,stock=null,period='year',value=null,bankId=null,statementBalance=0,uidName=u=>u}){
 stock=stock??{items:[],moves:[],inspection:{}};
 const meta=REPORTS.find(r=>r.id===id);if(!meta)throw new RangeError('रिपोर्ट भेटिएन');
 const months=periodMonths(period,value),lastMonth=months.at(-1);
 const active=vouchers.filter(v=>v.status!=='cancelled');
 rememberParties(book,vouchers);
 const out={id,form:meta.form,title:meta.title,period:periodLabel(period,value),headers:[],rows:[],foot:null,note:''};
 switch(id){
 case 'vouchers':{
  out.headers=['भौचर नं.','मिति','प्रकार','स्रोत','शीर्षक','विवरण / व्यक्ति','भुक्तानी माध्यम','डेबिट खाता','क्रेडिट खाता','रकम','स्थिति'];
  for(const v of sortVouchers(vouchers.filter(v=>inPeriod(v,months)))){
   const L=v.status==='cancelled'?[]:journalLines(v);
   out.rows.push([v.no,v.date,typeName(v),SOURCES[v.source]??'',headOf(book,v)?headName(headOf(book,v)):(v.lines||[]).map(l=>headName(book.heads.expense.find(h=>h.id===l.headId)??{name:l.headId})).join(', '),
    [v.party,v.narration].filter(Boolean).join(' — '),v.mode==='cash'?'नगद':'बैंक'+(v.chequeNo?' (चेक '+v.chequeNo+')':''),
    L.filter(l=>l.dr).map(l=>accountName(l.acct,book)).join(', '),L.filter(l=>l.cr).map(l=>accountName(l.acct,book)).join(', '),
    R(v.status==='cancelled'?0:L.reduce((a,l)=>a+l.dr,0)),v.status==='cancelled'?'रद्द: '+(v.cancelReason||''):(v.history?.length>1?'सच्याइएको':'')]);
  }
  out.foot=['जम्मा','','','','','','','','',R(out.rows.reduce((a,r)=>a+r[9].money,0)),''];break}
 case 'cashbook':{
  const cb=cashBook(book,vouchers,{bankId});
  out.headers=['मिति','भौचर नं.','विवरण','नगद डेबिट','नगद क्रेडिट','नगद बाँकी','बैंक डेबिट','बैंक क्रेडिट','चेक नं.','बैंक बाँकी','बजेट खर्च संकेत','बजेट खर्च रकम','पेश्की दिइएको','पेश्की फर्छ्योट','गत वर्षको पेश्की फर्छ्योट','विविध डेबिट','विविध क्रेडिट'];
  const t=Array(17).fill(0);let open=null;
  for(const r of cb.rows){
   if(r.opening){open=r;continue}
   if(r.cancelled){if(inPeriod(r.v,months))out.rows.push([r.v.date,r.v.no,'रद्द भौचर — '+(r.v.cancelReason||''),'','','','','','','','','','','','','',''])
    ;continue}
   if(fiscalIndex(r.v.month)<fiscalIndex(months[0])){open={cash:r.cash,bank:r.bank};continue}
   if(!inPeriod(r.v,months))continue;
   const vals=[r.cashDr,r.cashCr,null,r.bankDr,r.bankCr,null,null,null,r.budget,r.advGiven,r.advSettled,r.priorSettled,r.miscDr,r.miscCr];
   out.rows.push([r.v.date,r.v.no,[typeName(r.v),r.v.party,r.v.narration].filter(Boolean).join(' — '),R(r.cashDr),R(r.cashCr),R(r.cash),R(r.bankDr),R(r.bankCr),r.v.chequeNo||'',R(r.bank),r.budgetCode,R(r.budget),R(r.advGiven),R(r.advSettled),R(r.priorSettled),R(r.miscDr),R(r.miscCr)]);
   for(const [i,k] of [[3,'cashDr'],[4,'cashCr'],[6,'bankDr'],[7,'bankCr'],[11,'budget'],[12,'advGiven'],[13,'advSettled'],[14,'priorSettled'],[15,'miscDr'],[16,'miscCr']])t[i]+=r[k];
  }
  out.rows.unshift(['','','अघिल्लो मौज्दात (ल्याएको)','','',R(open?.cash??0),'','','',R(open?.bank??0),'','','','','','','']);
  const lastCash=out.rows.at(-1)?.[5]?.money??0,lastBank=out.rows.at(-1)?.[9]?.money??0;
  out.foot=['','','जम्मा / बाँकी',R(t[3]),R(t[4]),R(lastCash),R(t[6]),R(t[7]),'',R(lastBank),'',R(t[11]),R(t[12]),R(t[13]),R(t[14]),R(t[15]),R(t[16])];break}
 case 'income_month':case 'expense_month':{
  const kind=id.startsWith('income')?'income':'expense';
  const m=headMatrix(book,vouchers,kind).filter(r=>r.total);
  out.headers=['संकेत / शीर्षक',...FISCAL_MONTHS.map(monthName),'जम्मा'];
  for(const r of m)out.rows.push([headName(r.head),...FISCAL_MONTHS.map(x=>R(r.months[x])),R(r.total)]);
  out.foot=['जम्मा',...FISCAL_MONTHS.map(x=>R(m.reduce((a,r)=>a+r.months[x],0))),R(m.reduce((a,r)=>a+r.total,0))];break}
 case 'income_year':case 'expense_year':{
  const kind=id.startsWith('income')?'income':'expense',src=Object.keys(SOURCES);
  const m=headMatrix(book,vouchers,kind).filter(r=>r.total);
  out.headers=['संकेत / शीर्षक',...src.map(s=>SOURCES[s]),'जम्मा'];
  for(const r of m)out.rows.push([headName(r.head),...src.map(s=>R(r.sources[s])),R(r.total)]);
  out.foot=['जम्मा',...src.map(s=>R(m.reduce((a,r)=>a+r.sources[s],0))),R(m.reduce((a,r)=>a+r.total,0))];break}
 case 'budget':{
  const b=budgetLedger(book,vouchers).filter(r=>r.budget||r.spent);
  out.headers=['संकेत / शीर्षक','प्रकार','स्वीकृत बजेट','खर्च (हालसम्म)','बाँकी बजेट','खर्च %','बजेट स्रोत'];
  for(const r of b)out.rows.push([headName(r.head),r.head.kind==='capital'?'पुँजीगत':'चालु',R(r.budget),R(r.spent),R(r.remaining),r.percent==null?'-':nepaliDigits(r.percent)+'%',Object.entries(r.budgetBySource).map(([k,v])=>SOURCES[k]+': '+rupees(v)).join(', ')]);
  out.foot=['जम्मा','',R(b.reduce((a,r)=>a+r.budget,0)),R(b.reduce((a,r)=>a+r.spent,0)),R(b.reduce((a,r)=>a+r.remaining,0)),'',''];
  if(b.some(r=>r.remaining<0))out.note='⚠ केही शीर्षकमा बजेटभन्दा बढी खर्च भएको छ।';break}
 case 'faatwari':case 'ie_month':case 'ie_quarter':case 'ie_year':{
  const st=periodStatement(book,vouchers,months);
  const side=(rows,label)=>rows.filter(r=>r.approved||r.toDate).map(r=>[label,headName(r.head),R(r.approved),R(r.before),R(r.during),R(r.toDate),R(r.remaining)]);
  out.headers=['','संकेत / शीर्षक','स्वीकृत','गत अवधिसम्म','यो अवधिको','हालसम्मको','बाँकी'];
  if(id!=='faatwari')out.rows.push(...side(st.income,'आय'),['','जम्मा आय',...['approved','before','during','toDate','remaining'].map(k=>R(st.incomeTotal[k]))]);
  out.rows.push(...side(st.expense,'व्यय'),['','जम्मा व्यय',...['approved','before','during','toDate','remaining'].map(k=>R(st.expenseTotal[k]))]);
  if(id!=='faatwari'){
   const bal=balanceSheet(book,vouchers.filter(v=>upTo(v,lastMonth)));
   out.foot=['','यो अवधिसम्म आय−व्यय (बचत)','','',R(st.incomeTotal.during-st.expenseTotal.during),R(st.incomeTotal.toDate-st.expenseTotal.toDate),''];
   out.note='अवधिको अन्त्यमा नगद मौज्दात रु. '+rupees(bal.assets.cash)+', बैंक मौज्दात रु. '+rupees(bal.assets.bank)+', बाँकी पेश्की रु. '+rupees(bal.assets.advances)+', धरौटी रु. '+rupees(bal.liabilities.deposits)+'।';
  }break}
 case 'advance_pending':case 'advance_ledger':{
  const upto=id==='advance_pending'?vouchers.filter(v=>upTo(v,lastMonth)):vouchers;
  const a=advanceRegister(book,upto);
  if(id==='advance_pending'){
   out.headers=['पेश्की लिने','गत वर्षको बाँकी','यो वर्ष दिइएको','फर्छ्योट','बाँकी पेश्की','अन्तिम कारोबार'];
   for(const r of a.list.filter(r=>r.balance))out.rows.push([r.party,R(r.prior),R(r.given),R(r.settled),R(r.balance),r.rows.at(-1)?.v?.date??'गत वर्ष']);
   out.foot=['जम्मा',R(a.list.reduce((s,r)=>s+r.prior,0)),R(a.list.reduce((s,r)=>s+r.given,0)),R(a.list.reduce((s,r)=>s+r.settled,0)),R(a.outstanding),''];
  }else{
   out.headers=['पेश्की लिने','मिति','भौचर नं.','विवरण','दिइएको (डेबिट)','फर्छ्योट (क्रेडिट)','बाँकी'];
   for(const r of a.list){let bal=0;for(const x of r.rows){bal+=x.dr-x.cr;out.rows.push([r.party,x.v?.date??'',x.v?.no??'',x.opening?x.narration:[typeName(x.v),x.v.narration].filter(Boolean).join(' — '),R(x.dr),R(x.cr),R(bal)])}}
  }break}
 case 'deposit_goshwara':case 'deposit_personal':case 'deposit_statement':{
  const d=depositRegister(book,id==='deposit_statement'?vouchers.filter(v=>upTo(v,lastMonth)):vouchers);
  if(id==='deposit_statement'){
   out.headers=['धरौटी राख्ने','शुरु बाँकी','प्राप्त','फिर्ता / सदरस्याहा','बाँकी धरौटी'];
   for(const r of d.list.filter(r=>r.balance||r.received||r.paid))out.rows.push([r.party,R(r.opening),R(r.received),R(r.paid),R(r.balance)]);
   out.foot=['जम्मा',R(d.list.reduce((s,r)=>s+r.opening,0)),R(d.list.reduce((s,r)=>s+r.received,0)),R(d.list.reduce((s,r)=>s+r.paid,0)),R(d.total)];
   const bs=balanceSheet(book,vouchers.filter(v=>upTo(v,lastMonth)));out.note='बैंक मौज्दात रु. '+rupees(bs.assets.bank)+' भित्र धरौटी रु. '+rupees(d.total)+' समावेश छ; धरौटी रकम अन्य खर्चमा प्रयोग गर्न मिल्दैन।';
  }else if(id==='deposit_goshwara'){
   out.headers=['मिति','भौचर नं.','धरौटी राख्ने','विवरण','जम्मा (क्रेडिट)','फिर्ता (डेबिट)'];
   const all=d.list.flatMap(r=>r.rows.map(x=>({...x,party:r.party}))).sort((a,b)=>(a.v?fiscalIndex(a.v.month):-1)-(b.v?fiscalIndex(b.v.month):-1)||String(a.v?.date??'').localeCompare(String(b.v?.date??'')));
   for(const x of all)out.rows.push([x.v?.date??'',x.v?.no??'',x.party,x.opening?x.narration:typeName(x.v),R(x.cr),R(x.dr)]);
   out.foot=['','','जम्मा','',R(all.reduce((s,x)=>s+x.cr,0)),R(all.reduce((s,x)=>s+x.dr,0))];
  }else{
   out.headers=['धरौटी राख्ने','मिति','भौचर नं.','विवरण','जम्मा','फिर्ता','बाँकी'];
   for(const r of d.list){let bal=0;for(const x of r.rows){bal+=x.cr-x.dr;out.rows.push([r.party,x.v?.date??'',x.v?.no??'',x.opening?x.narration:typeName(x.v),R(x.cr),R(x.dr),R(bal)])}}
  }break}
 case 'bankrec':{
  const banks=bankId?[book.banks.find(b=>b.id===bankId)].filter(Boolean):book.banks;
  out.headers=['विवरण','रकम'];
  for(const b of banks){
   const r=bankReconciliation(book,vouchers,{bankId:b.id,statementBalance:Number(statementBalance)||0,uptoMonth:lastMonth});
   out.rows.push(['बैंक: '+[b.name,b.accountNo].filter(Boolean).join(' — '),''],['बैंक स्टेटमेन्ट अनुसार मौज्दात',R(r.statementBalance)],
    ['जोड्ने: बैंकमा नदेखिएको जम्मा ('+r.unclearedIn.length+')',R(r.inSum)],...r.unclearedIn.map(x=>['   भौचर '+x.v.no+' — '+x.v.date+' '+(x.v.party||''),R(x.amount)]),
    ['घटाउने: भुक्तानी नभएका चेक ('+r.unclearedOut.length+')',R(r.outSum)],...r.unclearedOut.map(x=>['   भौचर '+x.v.no+' — चेक '+(x.v.chequeNo||'-')+' '+(x.v.party||''),R(x.amount)]),
    ['मिलान पछिको मौज्दात',R(r.adjusted)],['बैंक नगदी किताब अनुसार मौज्दात',R(r.bookBalance)],['फरक',R(r.difference)]);
   if(r.difference)out.note='⚠ फरक देखियो: बैंक स्टेटमेन्ट मौज्दात र "बैंकमा देखियो" चिन्ह जाँच्नुहोस्।';
  }break}
 case 'trial':{
  const tb=trialBalance(book,vouchers.filter(v=>upTo(v,lastMonth)));
  out.headers=['खाता','डेबिट','क्रेडिट'];
  for(const r of tb.rows)out.rows.push([r.name,R(r.dr),R(r.cr)]);
  out.foot=['जम्मा',R(tb.dr),R(tb.cr)];if(tb.dr!==tb.cr)out.note='⚠ डेबिट र क्रेडिट बराबर भएन।';break}
 case 'balance_sheet':{
  const b=balanceSheet(book,vouchers);
  out.headers=['दायित्व तथा कोष','रकम','सम्पत्ति','रकम'];
  const L=[['सञ्चित कोष (शुरु)',b.liabilities.openingFund],['यो वर्षको बचत (आय − व्यय)',b.liabilities.surplus],['धरौटी',b.liabilities.deposits],['कर कट्टी तिर्न बाँकी',b.liabilities.tds]];
  const A=[['नगद मौज्दात',b.assets.cash],['बैंक मौज्दात',b.assets.bank],['पेश्की बाँकी',b.assets.advances],['',null]];
  for(let i=0;i<4;i++)out.rows.push([L[i][0],R(L[i][1]),A[i][0],A[i][1]==null?'':R(A[i][1])]);
  out.foot=['जम्मा',R(b.liabilities.total),'जम्मा',R(b.assets.total)];
  out.note='यो वर्ष पुँजीगत खर्च रु. '+rupees(b.capital)+' (जग्गा, भवन, फर्निचर आदि) खर्चमा लेखिएको छ; यस्ता सम्पत्ति जिन्सी/लगत किताबमा राख्नुहोस्।';break}
 case 'audit_trail':{
  out.headers=['भौचर नं.','मिति','कार्य','कहिले','कसले','कारण / पहिलेको विवरण'];
  const act={create:'बनाइयो',edit:'सच्याइयो',cancel:'रद्द गरियो'};
  for(const v of sortVouchers(vouchers))for(const h of v.history??[])if(h.action!=='create'||v.history.length>1)out.rows.push([v.no,v.date,act[h.action]??h.action,new Date(h.at).toLocaleString('en-GB',{timeZone:'Asia/Kathmandu'}),uidName(h.by),[h.note,h.before?'पहिले: '+[h.before.date,'रु. '+rupees(h.before.amount),h.before.party].filter(Boolean).join(', '):''].filter(Boolean).join(' — ')]);
  if(!out.rows.length)out.note='यो वर्ष कुनै भौचर सच्याइएको वा रद्द गरिएको छैन।';break}
 case 'stock_receipts':{
  out.headers=['मिति','दाखिला नं.','सामान','एकाइ','परिमाण','दर','रकम','आपूर्तिकर्ता','माग फा. नं.','खरिद आदेश नं.','भौचर नं.'];
  const ins=stock.moves.filter(m=>m.type==='in'&&m.status!=='cancelled'&&months.includes(m.month)).sort((a,b)=>fiscalIndex(a.month)-fiscalIndex(b.month)||a.date.localeCompare(b.date));
  for(const m of ins){const it=stock.items.find(i=>i.id===m.itemId);out.rows.push([m.date,m.no,it?.name??'',it?.unit??'',qtyText(m.qty),R(m.rate),R(Math.round(m.qty*m.rate/1000)),m.party,m.demandNo,m.orderNo,m.voucherNo])}
  out.foot=['','','जम्मा','','','',R(ins.reduce((a,m)=>a+Math.round(m.qty*m.rate/1000),0)),'','','',''];break}
 case 'stock_consumable':case 'stock_nonconsumable':{
  const kind=id==='stock_consumable'?'consumable':'nonconsumable';
  out.headers=['सामान (संकेत)','मिति','नं.','विवरण','प्राप्त परिमाण','प्राप्त दर','प्राप्त रकम','निकासा परिमाण','निकासा रकम','बाँकी परिमाण','बाँकी रकम'];
  for(const it of stock.items.filter(i=>i.kind===kind)){const L=itemLedger(stock,it.id);
   for(const r of L.rows)out.rows.push([it.name+(it.code?' ('+it.code+')':'')+' — '+it.unit,r.m?.date??'',r.m?.no??'',r.opening?'शुरु मौज्दात':[MOVE_TYPES[r.m.type],r.m.party,r.m.note].filter(Boolean).join(' — '),r.inQty!=null?qtyText(r.inQty):'',r.inRate!=null?R(r.inRate):'',r.inValue!=null?R(r.inValue):'',r.outQty!=null?qtyText(r.outQty):'',r.outValue!=null?R(r.outValue):'',qtyText(r.qty),R(r.value)])}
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
 out.blankZero=['cashbook','income_month','expense_month','income_year','expense_year','advance_ledger','deposit_goshwara','deposit_personal'].includes(id);
 out.money=out.headers.map((_,i)=>out.rows.some(r=>r[i]&&typeof r[i]==='object'));
 return out;
}
// Plain values for Excel: money cells become rupee numbers.
export const cellValue=c=>c&&typeof c==='object'?Math.round(c.money)/100:(c??'');
