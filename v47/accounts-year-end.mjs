// Year-end statements an auditor asks for beyond the forty forms of the 2076 manual. They follow the model annual
// financial statements for community schools (NPSAS, cash basis) of the Institute of Chartered Accountants of Nepal, 2082.
// Everything is worked out from the same vouchers, goods and land record as the forms, so the figures cannot differ.
import {advanceRegister,ascii,balanceSheet,bankSummary,fiscalIndex,headMatrix,journalLines,nepaliDigits,rupees,sourceColumn,depositRegister} from './accounts-core.mjs';
import {assetKind,budgetHistory} from './accounts-autofill.mjs';
import {costOf,itemLedger,qtyText} from './accounts-stock.mjs';

const R=n=>({money:n}),line=cells=>Object.assign(cells,{total:true}),part=(text,width)=>Object.assign([text,...Array(width-1).fill('')],{section:true});
const add=(list,k)=>list.reduce((a,x)=>a+(x[k]||0),0);

export const YEAR_END_REPORTS=Object.freeze([
 {id:'npsas',form:'विवरण १',title:'प्राप्ति र भुक्तानीको वार्षिक प्रतिवेदन',period:'year'},
 {id:'npsas_notes',form:'विवरण २',title:'प्राप्ति र भुक्तानीका टिप्पणीहरू (३.१ देखि ४.३.१)',period:'year'},
 {id:'npsas_budget',form:'विवरण ३',title:'बजेट तुलनात्मक विवरण',period:'year'},
 {id:'asset_register',form:'विवरण ४',title:'सम्पत्ति रजिस्टर',period:'year'},
 {id:'npsas_activity',form:'विवरण ५',title:'विस्तृत आर्थिक विवरण (क्रियाकलाप अनुसार)',period:'year'},
 {id:'beruju',form:'',title:'बेरुजु फर्छ्यौट प्रगति विवरण',period:'year'}
]);

// ---------- groups of the statement, by the head's own code ----------
// [note number, code shown, name, kind, which codes]. A head without a code goes to the last group of its kind.
const GROUPS=Object.freeze([
 ['३.१','13000','अनुदान','income',/^13/],['३.२','14000','संस्थागत आम्दानी','income',/^14/],['३.३','15000','बेरुजु तथा अन्य रकम प्राप्ति','income',/^15/],
 ['४.१.१','21000','पारिश्रमिक / सुविधा खर्च','recurrent',/^21/],['४.१.२','22000','मालसामान तथा सेवाको उपभोग खर्च','recurrent',/^22/],['४.१.३','24000','ब्याज, सेवा शुल्क तथा बैंक कमिशन','recurrent',/^24/],['४.१.४','27000','छात्रवृत्ति','recurrent',/^27/],['४.१.५','28000','अन्य','recurrent',/^28/],
 ['४.२.१','31110','भवन तथा संरचना','capital',/^3111/],['४.२.२','31120','सवारी साधन तथा मेशिनरी औजार','capital',/^3112/],['४.२.३','31130-40','अन्य पुँजीगत खर्च','capital',/^31[^1]/],['४.३.१','31411','जग्गा प्राप्ति','capital',/^314/]
]);
export function groupOf(head,kind){
 const code=ascii(head.code??'').trim(),type=kind==='income'?'income':head.kind==='capital'?'capital':'recurrent',hit=GROUPS.find(g=>g[3]===type&&g[4].test(code)&&!(g[0]==='४.२.३'&&/^314|^3111|^3112/.test(code)));
 return (hit??{income:GROUPS[1],recurrent:GROUPS[7],capital:GROUPS[10]}[type])[0];
}
// Every head with this year's and last year's amount. last is null when nothing is known of last year.
function yearHeads({book,vouchers,lastYear}){
 const typed=[...book.heads.income,...book.heads.expense].some(h=>h.past?.actual),known=!!lastYear||typed;
 const list=['income','expense'].flatMap(kind=>{const old=lastYear?headMatrix(lastYear.book,lastYear.vouchers,kind):[];
  const rows=headMatrix(book,vouchers,kind).map(r=>({head:r.head,kind,group:groupOf(r.head,kind),now:r.total,last:lastYear?old.find(o=>r.head.code?o.head.code===r.head.code:o.head.id===r.head.id)?.total??0:r.head.past?.actual??0}));
  // A head used last year and since removed still belongs to last year's total.
  for(const o of old)if(o.total&&!rows.some(r=>r.head.code?r.head.code===o.head.code:r.head.id===o.head.id))rows.push({head:o.head,kind,group:groupOf(o.head,kind),now:0,last:o.total});
  return rows});
 return {list,known};
}
// Money that came in or went out without being income or expense: advances, deposits and tax held back.
export function outsideBudget(book,vouchers){
 const o=balanceSheet(book,[]),b=balanceSheet(book,vouchers);
 return {opening:o.assets.cash+o.assets.bank,closing:b.assets.cash+b.assets.bank,advances:o.assets.advances-b.assets.advances,deposits:b.liabilities.deposits-o.liabilities.deposits,tds:b.liabilities.tds-o.liabilities.tds};
}

function npsas(out,x){
 const {list,known}=yearHeads(x),now=outsideBudget(x.book,x.vouchers),old=x.lastYear?outsideBudget(x.lastYear.book,x.lastYear.vouchers):null,past=n=>known?R(n):'';
 out.headers=['आर्थिक संकेत','विवरण','टिप्पणी नं.','चालु आ.व. को कारोबार','गत आ.व. को कारोबार'];
 const sums=no=>{const l=list.filter(r=>r.group===no);return [add(l,'now'),add(l,'last')]},put=no=>{const [,code,name]=GROUPS.find(g=>g[0]===no),[a,b]=sums(no);out.rows.push([code,name,no,R(a),past(b)])},all=kinds=>GROUPS.filter(g=>kinds.includes(g[3])).map(g=>sums(g[0])).reduce((a,s)=>[a[0]+s[0],a[1]+s[1]],[0,0]);
 out.rows.push(part('१. प्राप्ति',5),part('आम्दानी तथा अनुदान (टिप्पणी ३)',5));put('३.१');put('३.२');out.rows.push(part('अन्य प्राप्ति',5));put('३.३');
 const got=all(['income']),paid=all(['recurrent','capital']),keep=[got[0]-paid[0],got[1]-paid[1]];
 out.rows.push(line(['','क) कूल जम्मा प्राप्ति','',R(got[0]),past(got[1])]),part('२. भुक्तानी (टिप्पणी ४)',5),part('चालु खर्च ४.१',5));for(const n of ['४.१.१','४.१.२','४.१.३','४.१.४','४.१.५'])put(n);
 out.rows.push(part('पुँजीगत खर्च ४.२',5));for(const n of ['४.२.१','४.२.२','४.२.३'])put(n);out.rows.push(part('प्राकृतिक सम्पत्ति ४.३',5));put('४.३.१');
 out.rows.push(line(['','ख) कूल जम्मा भुक्तानी','',R(paid[0]),past(paid[1])]),line(['','ग) सञ्चित कोषको नगद तथा बैंक मौज्दात, बचत / (कमी) (ग = क − ख)','',R(keep[0]),past(keep[1])]),['','घ) गत आ.व. को नगद तथा बैंक मौज्दात','३.४',R(now.opening),old?R(old.opening):'']);
 const more=[['advances','पेश्की: फर्छ्योट भएको − दिएको'],['deposits','धरौटी: प्राप्त − फिर्ता र सदरस्याहा'],['tds','कर कट्टी: काटेको − दाखिला गरेको']].filter(([k])=>now[k]||old?.[k]);
 if(more.length){out.rows.push(part('आम्दानी वा खर्च नभई नगद तथा बैंकमा परेको फरक',5));for(const [k,t] of more)out.rows.push(['',t,'',R(now[k]),old?R(old[k]):''])}
 const end=o=>o.opening+o.advances+o.deposits+o.tds;
 out.rows.push(line(['','ङ) यस आ.व. को नगद तथा बैंक मौज्दात (ङ = ग + घ'+(more.length?' ± माथिको फरक':'')+')','३.४',R(keep[0]+end(now)),old?R(keep[1]+end(old)):R(now.opening)]));
 out.note='नेपाल सार्वजनिक क्षेत्र लेखामान (NPSAS) को नगदमा आधारित ढाँचा। नगद तथा बैंक मौज्दात वासलात (फा. २८) सँग मिल्छ।';
}
function notes(out,x){
 const {list,known}=yearHeads(x);out.headers=['टिप्पणी नं.','आर्थिक शीर्षक','विवरण','चालु आ.व.','गत आ.व.'];const past=n=>known?R(n):'';
 for(const [no,,name] of GROUPS){
  const rows=list.filter(r=>r.group===no&&(r.now||r.last));out.rows.push(part(no+' '+name,5));for(const r of rows)out.rows.push(['',r.head.code,r.head.name,R(r.now),past(r.last)]);
  out.rows.push(line(['','','जम्मा',R(add(rows,'now')),past(add(rows,'last'))]));
  if(no==='३.३'){const money=bankSummary(x.book,x.vouchers),cash=[balanceSheet(x.book,x.vouchers).assets.cash,balanceSheet(x.book,[]).assets.cash];
   out.rows.push(part('३.४ नगद तथा बैंक मौज्दात',5));for(const b of money)out.rows.push(['','32121',[b.bank.name||'बैंक',b.bank.accountNo].filter(Boolean).join(' — '),R(b.closing),R(b.opening)]);
   out.rows.push(['','32121','नगद',R(cash[0]),R(cash[1])],line(['','','जम्मा',R(add(money,'closing')+cash[0]),R(add(money,'opening')+cash[1])]))}
 }
}
const percent=(n,of)=>of?nepaliDigits(Math.round(n*100/of))+'%':'';
const sourceSum=map=>Object.values(map??{}).reduce((a,b)=>a+(b||0),0);
function budgetCompare(out,x){
 const {book,vouchers}=x,codes=new Map();for(const v of vouchers)if(v.status!=='cancelled'&&v.activityCode)for(const l of journalLines(v))if(l.headId)codes.set(l.headId,new Set([...(codes.get(l.headId)??[]),v.activityCode]));
 out.headers=['आर्थिक शीर्षक','क्रियाकलाप कोड','विवरण','शुरु बजेट','अन्तिम (परिमार्जित) कायम बजेट','वास्तविक आम्दानी / खर्च','प्रतिशत'];
 const rows=['income','expense'].flatMap(kind=>headMatrix(book,vouchers,kind).map(r=>{const final=sourceSum((kind==='income'?book.incomeEstimate:book.budget)?.[r.head.id]),first=kind==='income'?final:budgetHistory(book,r.head.id).first;return {head:r.head,kind,group:groupOf(r.head,kind),first,final,now:r.total}})).filter(r=>r.first||r.final||r.now);
 const sum=(label,l)=>line(['','',label,R(add(l,'first')),R(add(l,'final')),R(add(l,'now')),percent(add(l,'now'),add(l,'final'))]),both={};
 for(const [kind,title,mark] of [['income','आय','क'],['expense','व्यय','ख']]){
  const mine=both[kind]=rows.filter(r=>r.kind===kind);out.rows.push(part(title+'को विवरण',7));
  for(const [no,,name] of GROUPS.filter(g=>(g[3]==='income')===(kind==='income'))){const l=mine.filter(r=>r.group===no);if(!l.length)continue;out.rows.push(part(no+' '+name,7));for(const r of l)out.rows.push([r.head.code,[...(codes.get(r.head.id)??[])].slice(0,6).join(', '),r.head.name,R(r.first),R(r.final),R(r.now),percent(r.now,r.final)]);out.rows.push(sum('जम्मा',l))}
  out.rows.push(sum(mark+') कूल '+title,mine));
 }
 const gap=k=>add(both.income,k)-add(both.expense,k);out.rows.push(line(['','','फरक रकम (क − ख)',R(gap('first')),R(gap('final')),R(gap('now')),'']));
 for(const [col,code,name] of [['current','13312','सशर्त चालु अनुदान'],['capital','13313','सशर्त पुँजीगत अनुदान']]){
  const g=grantOf(book,vouchers,col,code);out.rows.push(part(name,7),['','','आम्दानी','',R(g.inBudget),R(g.got),percent(g.got,g.inBudget)],['','','खर्च','',R(g.outBudget),R(g.spent),percent(g.spent,g.outBudget)],line(['','','बचत','',R(g.inBudget-g.outBudget),R(g.got-g.spent),'']));
 }
 out.note='शुरु बजेट र अन्तिम बजेटको फरक सेटिङमा लेखेको बजेट परिवर्तनबाट आउँछ। सशर्त अनुदानको खर्च भौचरमा छानेको "संघीय अनुदान" स्रोतबाट आउँछ।';
}
// A conditional grant is known by its own income head, or by the federal source of the entry.
function grantOf(book,vouchers,col,code){
 const g={got:0,spent:0,inBudget:0,outBudget:0},is=(source,h,kind)=>kind==='income'?ascii(h.code)===code||!/^1331[123]$/.test(ascii(h.code))&&sourceColumn(source,h)===col&&source==='federal':sourceColumn(source,h)===col;
 for(const [kind,a,b,plan] of [['income','got','inBudget',book.incomeEstimate],['expense','spent','outBudget',book.budget]])for(const r of headMatrix(book,vouchers,kind)){for(const [s,n] of Object.entries(r.sources))if(is(s,r.head,kind))g[a]+=n;for(const [s,n] of Object.entries(plan?.[r.head.id]??{}))if(is(s,r.head,kind))g[b]+=n||0}
 return g;
}
function activity(out,x){
 out.headers=['आर्थिक शीर्षक','क्रियाकलाप कोड','विवरण','चालु आ.व.','गत आ.व.'];
 const sum=(book,vouchers)=>{const m=new Map();for(const v of vouchers)if(v.status!=='cancelled')for(const l of journalLines(v))if(l.headId){const h=[...book.heads.income,...book.heads.expense].find(y=>y.id===l.headId);if(!h)continue;const income=l.acct.startsWith('inc:'),k=[income?'i':'e',h.code||h.id,v.activityCode||''].join('|'),r=m.get(k)??{income,head:h,code:v.activityCode||'',n:0};r.n+=income?l.cr-l.dr:l.dr-l.cr;m.set(k,r)}return m};
 const now=sum(x.book,x.vouchers),old=x.lastYear?sum(x.lastYear.book,x.lastYear.vouchers):null,keys=[...new Set([...now.keys(),...(old?.keys()??[])])],rows=keys.map(k=>({...(now.get(k)??old.get(k)),now:now.get(k)?.n??0,last:old?.get(k)?.n??0})).filter(r=>r.now||r.last);
 for(const income of [true,false]){
  const mine=rows.filter(r=>r.income===income).sort((a,b)=>(a.head.code||'~').localeCompare(b.head.code||'~')||a.head.id.localeCompare(b.head.id)||a.code.localeCompare(b.code));out.rows.push(part(income?'आम्दानी':'खर्च',5));
  for(const r of mine)out.rows.push([r.head.code,r.code||'विद्यालय क्रियाकलाप',r.head.name,R(r.now),old?R(r.last):'']);
  out.rows.push(line(['','','जम्मा '+(income?'आम्दानी':'खर्च'),R(add(mine,'now')),old?R(add(mine,'last')):'']));
 }
 out.note='भौचरको "क्रियाकलाप संकेत नं." अनुसार छुट्टिन्छ। संकेत नलेखेको रकम "विद्यालय क्रियाकलाप" मा आउँछ।';
}

// ---------- assets ----------
// Yearly rates of the model statements, on the value left; the year something is bought counts from its month.
export const DEPRECIATION=Object.freeze({land:0,building:5,furniture:25,vehicle:20,machine:15,other:20});
const KIND_NAMES={land:'जग्गा',building:'भवन तथा संरचना',furniture:'फर्निचर तथा फिक्स्चर',vehicle:'सवारी साधन',machine:'मेशिनरी तथा उपकरण',other:'अन्य सम्पत्ति'};
const bsDate=v=>/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(ascii(v??'').trim());
const fiscalYearOf=m=>+m[2]>=4?+m[1]:+m[1]-1,monthsLeft=month=>12-fiscalIndex(month);
export function assetRegister({stock,land=[],yearStart}){
 const start=+String(yearStart).slice(0,4),rows=[];
 // open: [value, date]; bought: this year's [{value, month}]; gone: value written off this year.
 const put=({name,kind,mark,spec,qty,open,date,bought=[],gone=0,note=''})=>{
  const cost=add(bought,'value');if(!open&&!cost)return;const rate=DEPRECIATION[kind]/100,d=bsDate(date);let left=open;
  if(open&&d&&fiscalYearOf(d)<start){left=open*(1-rate*monthsLeft(+d[2])/12);for(let y=fiscalYearOf(d)+1;y<start;y++)left*=1-rate}
  left=Math.round(left);const out=open+cost?Math.round(gone*(left+cost)/(open+cost)):0,now=left+cost-out,share=left+cost?now/(left+cost):0;
  const year=Math.min(now,Math.round(rate*share*(left+bought.reduce((a,b)=>a+b.value*monthsLeft(b.month)/12,0)))),before=open-left;
  rows.push({name,kind,mark,spec,qty,open,cost,out,date:date||bought[0]?.date||'',left,now,rate:DEPRECIATION[kind],before,year,all:before+year,net:now-year,note:[note,open&&!d&&rate?'प्राप्त मिति नराखिएकोले अघिल्ला वर्षको ह्रासकट्टी जोडिएको छैन':''].filter(Boolean).join('। ')});
 };
 for(const x of land){
  const place=[x.district,x.local,x.ward&&'वडा '+x.ward].filter(Boolean).join(', '),one=(kind,value,date,name,spec,qty)=>{if(!value)return;const d=bsDate(date),fresh=d&&fiscalYearOf(d)>=start;put({name,kind,mark:[x.kitta&&'कित्ता '+x.kitta,place].filter(Boolean).join(', '),spec,qty,open:fresh?0:value,date,bought:fresh?[{value,month:+d[2],date}]:[],note:x.note})};
  one('land',x.landCost,x.acquired,'जग्गा',x.kind,x.area);one('building',x.buildingCost,x.built||x.acquired,x.building||'भवन','',x.floor);
 }
 for(const i of stock?.items??[])if(i.kind==='nonconsumable'){
  const L=itemLedger(stock,i.id),moves=L.rows.slice(1),ins=moves.filter(r=>r.m.type==='in').map(r=>({value:costOf(r.m),month:r.m.month,date:r.m.date})),drop=moves.filter(r=>r.m.type==='writeoff');
  put({name:i.name,kind:assetKind(i),mark:[i.idNo||i.code,i.location].filter(Boolean).join(', '),spec:i.spec??'',qty:qtyText(i.openingQty+moves.reduce((a,r)=>a+(r.inQty||0),0)-drop.reduce((a,r)=>a+r.outQty,0))+' '+i.unit,open:L.rows[0].value,date:i.bought??'',bought:ins,gone:drop.reduce((a,r)=>a+r.outValue,0),note:i.condition??''});
 }
 return rows;
}
function assets(out,x){
 out.headers=['क्र.सं.','सम्पत्तिको नाम','वर्ग','पहिचान नम्बर तथा रहेको स्थान','स्पेसिफिकेशन','परिमाण',...['सुरु मूल्य','खरिद वा प्राप्ति रकम','विक्री तथा हस्तान्तरण रकम','खरिद वा प्राप्ति मिति','गत वर्षसम्मको खुद कायम मूल्य','यस वर्ष थप वा घट भएपछिको मूल्य','ह्रासकट्टी दर','गत वर्षसम्मको कुल ह्रासकट्टी','यस वर्षको ह्रासकट्टी','जम्मा ह्रासकट्टी (१६ = १४ + १५)','यस वर्षसम्मको खुद कायम मूल्य (१७ = १२ − १५)'].map(h=>'सम्पत्तिको मूल्याङ्कन विवरण — '+h),'कैफियत'];
 const rows=assetRegister(x);rows.forEach((r,i)=>out.rows.push([nepaliDigits(i+1),r.name,KIND_NAMES[r.kind],r.mark,r.spec??'',r.qty??'',R(r.open),R(r.cost),R(r.out),r.date,R(r.left),R(r.now),nepaliDigits(r.rate)+'%',R(r.before),R(r.year),R(r.all),R(r.net),r.note]));
 const T=k=>R(add(rows,k));out.foot=['','जम्मा','','','','',T('open'),T('cost'),T('out'),'',T('left'),T('now'),'',T('before'),T('year'),T('all'),T('net'),''];
 out.note='जिन्सी सूचीका खप्ने सामान र फा. ३४ को घर जग्गाबाट आएको हो। ह्रासकट्टी यो रजिस्टरमा मात्र देखाइन्छ, खर्चमा लेखिँदैन। सामानको प्राप्त मिति जिन्सी सामानको "थप विवरण" मा राख्नुहोस्।';
}

// ---------- audit findings (बेरुजु) ----------
export const BERUJU_KINDS=Object.freeze(['असुल गर्नुपर्ने','नियमित गर्नुपर्ने','पेश्की']);
export const berujuLeft=r=>Math.max(0,(r.amount||0)-(r.settled||0));
export function berujuTotals(list=[]){const amount=add(list,'amount'),settled=list.reduce((a,r)=>a+(r.amount||0)-berujuLeft(r),0);return {count:list.length,amount,settled,left:amount-settled,percent:amount?Math.round(settled*1000/amount)/10:null}}
function beruju(out,x){
 const list=x.book.school?.audit?.beruju??[],t=berujuTotals(list);
 out.headers=['क्र.सं.','आर्थिक वर्ष','प्रतिवेदनको बुँदा नं.','के नमिलेको','रकम रु.','प्रकार','जिम्मेवार व्यक्ति','के गरेर मिलाइयो','मिलाएको मिति','फर्छ्यौट रकम रु.','बाँकी रकम रु.','कैफियत'];
 list.forEach((r,i)=>out.rows.push([nepaliDigits(i+1),r.year,r.ref,r.detail,R(r.amount),r.kind,r.person,r.action,r.date,R(r.amount-berujuLeft(r)),R(berujuLeft(r)),r.note]));
 out.foot=['','','','जम्मा',R(t.amount),'','','','',R(t.settled),R(t.left),''];
 out.note=t.percent==null?(list.length?'':'बेरुजु लेखिएको छैन।'):'फर्छ्यौट प्रगति '+nepaliDigits(t.percent)+'%।';
}
const BUILD={npsas,npsas_notes:notes,npsas_budget:budgetCompare,npsas_activity:activity,asset_register:assets,beruju};
export const YEAR_SIGN=Object.freeze({npsas:['वि.व्य.स. अध्यक्ष','प्रधानाध्यापक','लेखा प्रमुख','वि.व्य.स. सदस्य','वि.व्य.स. सदस्य','लेखापरीक्षक (यसै मितिको हाम्रो प्रतिवेदन अनुसार)'],npsas_notes:['लेखा प्रमुख','प्रधानाध्यापक','वि.व्य.स. अध्यक्ष'],npsas_budget:['लेखा प्रमुख','प्रधानाध्यापक','वि.व्य.स. अध्यक्ष'],npsas_activity:['लेखा प्रमुख','प्रधानाध्यापक'],asset_register:['स्टोर प्रमुख','लेखा प्रमुख','प्रधानाध्यापक'],beruju:['तयार गर्ने','प्रधानाध्यापक','वि.व्य.स. अध्यक्ष']});
export function yearEndReport(id,out,x){BUILD[id](out,x);out.sign=YEAR_SIGN[id];return out}

// ---------- accounting policies and the letter to the auditor ----------
// What only the school knows is written in these places; the rest is filled in.
export const POLICY_FIELDS=Object.freeze([['receivable','लिन बाँकी शुल्क वा अन्य रकम'],['payable','तिर्न बाँकी तलब, बिल वा भाडा'],['inkind','नगदबाहेक आएको सहयोग (सामान, सेवा) र मूल्य'],['restricted','छुट्टै राखिएको कोष (अक्षय कोष, छात्रवृत्ति कोष)'],['related','विद्यालयसँग कारोबार गर्ने पदाधिकारी वा तिनको परिवार'],['contracts','भइरहेका ठेक्का, सम्झौता वा मुद्दा'],['later','असारपछि हिसाबमा असर पार्ने घटना']]);
export function policyDoc({book,vouchers,stock,land,yearStart,fyLabel}){
 const typed=book.school.audit?.text??{},b=balanceSheet(book,vouchers),rs=n=>'रु. '+rupees(n),banks=bankSummary(book,vouchers),dep=depositRegister(book,vouchers).total,own=book.banks.filter(x=>x.deposit),a=assetRegister({stock,land,yearStart}),q=berujuTotals(book.school.audit?.beruju),field=k=>({k:'text.'+k,auto:'छैन।',long:true});
 return {id:'policy',form:'विवरण ६',title:'वित्तीय विवरणका लेखा नीति तथा टिप्पणीहरू',sign:['लेखा प्रमुख','प्रधानाध्यापक','वि.व्य.स. अध्यक्ष'],blocks:[
  {h:'१. विद्यालयको परिचय',p:book.school.name+(book.school.address?', '+book.school.address:'')+' सामुदायिक विद्यालय हो।'+(book.school.code?' विद्यालय संकेत नं. '+nepaliDigits(book.school.code)+' हो।':'')+' यो विवरण आ.व. '+fyLabel+' (साउन १ देखि असार मसान्त) को हो।'},
  {h:'२. विवरण तयार गर्ने आधार',p:'यो विवरण नेपाल सार्वजनिक क्षेत्र लेखामान (NPSAS) को नगदमा आधारित लेखाङ्कन र विद्यालय लेखाङ्कन दिग्दर्शन, २०७६ अनुसार तयार गरिएको हो। लेखा दोहोरो लेखा प्रणालीमा राखिएको छ। रकम नेपाली रुपैयाँमा छ।'},
  {h:'३. आम्दानी तथा अनुदान',p:'पैसा प्राप्त भएको मितिमा आम्दानी लेखिन्छ। यो वर्ष जम्मा आम्दानी '+rs(b.income)+' छ।'},
  {h:'४. खर्च',p:'पैसा भुक्तानी भएको वा पेश्की फर्छ्योट भएको मितिमा खर्च लेखिन्छ। यो वर्ष जम्मा खर्च '+rs(b.expense)+' छ, जसमा पुँजीगत खर्च '+rs(b.capital)+' छ।'},
  {h:'५. लिन बाँकी रकम',cell:field('receivable')},{h:'६. तिर्न बाँकी रकम',cell:field('payable')},
  {h:'७. नगद तथा बैंक मौज्दात',p:'वर्षको अन्त्यमा नगद '+rs(b.assets.cash)+' र बैंकमा '+rs(b.assets.bank)+' छ।',table:{headers:['बैंक खाता','मौज्दात रु.'],rows:banks.map(x=>[[x.bank.name||'बैंक',x.bank.accountNo].filter(Boolean).join(' — '),R(x.closing)])}},
  {h:'८. प्रयोगमा सीमा भएको रकम',p:'धरौटी बाँकी '+rs(dep)+' र राजस्वमा दाखिला गर्न बाँकी कर कट्टी '+rs(b.liabilities.tds)+' विद्यालयको खर्चमा प्रयोग गरिँदैन।'+(own.length?' धरौटी '+own.map(x=>[x.name,x.accountNo].filter(Boolean).join(' ')).join(', ')+' खातामा राखिएको छ।':''),cell:field('restricted')},
  {h:'९. पेश्की',p:'फर्छ्योट गर्न बाँकी पेश्की '+rs(b.assets.advances)+' छ। विवरण फा. १५ र १८ मा छ।'},
  {h:'१०. सम्पत्ति र ह्रासकट्टी',p:'सम्पत्ति परल मूल्यमा राखिन्छ। ह्रासकट्टी घट्दो मूल्यमा भवन ५%, फर्निचर २५%, सवारी साधन २०%, मेशिनरी १५% र अन्य २०% का दरले सम्पत्ति रजिस्टरमा मात्र देखाइन्छ। वर्षको अन्त्यमा खुद मूल्य '+rs(add(a,'net'))+' छ।'},
  {h:'११. नगदबाहेकको सहयोग',cell:field('inkind')},
  {h:'१२. बेरुजु',p:q.amount?'जम्मा बेरुजु '+rs(q.amount)+' मध्ये '+rs(q.settled)+' फर्छ्यौट भई '+rs(q.left)+' बाँकी छ।':'लेखिएको बेरुजु छैन।'}
 ]};
}
export function letterDoc({book,fyLabel}){
 const f=(k,auto='छैन।')=>({k:'text.'+k,auto,long:true}),s=book.school,line=(k,auto='')=>({k:'text.'+k,auto});
 return {id:'letter',form:'अनुसूची १०',title:'लिखित प्रतिनिधित्व पत्र',plain:true,sign:['वि.व्य.स. सदस्य सचिव / प्रधानाध्यापक','वि.व्य.स. अध्यक्ष'],blocks:[
  {pairs:[['च.न.',line('letterNo')],['मिति',line('letterDate')]]},{pairs:[['श्री लेखापरीक्षक',line('auditor')],['फर्म',line('auditorFirm')]]},
  {center:'विषय: लिखित प्रतिनिधित्व पत्र पठाइएको बारे।'},
  {p:'प्रस्तुत विषयमा '+s.name+' को आ.व. '+fyLabel+' को बाह्य लेखापरीक्षणका सन्दर्भमा, वित्तीय विवरण तयार गर्ने र सही रूपमा प्रस्तुत गर्ने जिम्मेवारी विद्यालय व्यवस्थापनको भएको स्वीकार गर्दै हामीलाई थाहा भएसम्म हामी पुष्टि गर्दछौं कि:'},
  {list:['विद्यालय व्यवस्थापन समितिका पदाधिकारी, प्रधानाध्यापक वा कर्मचारीबाट वित्तीय विवरणमा असर पर्ने कुनै आर्थिक अनियमितता भएको छैन।','सबै लेखा, बिल भरपाई, तलबी विवरण, बैंक विवरण र समितिका बैठकका निर्णय लेखापरीक्षकलाई उपलब्ध गराइएको छ।','वित्तीय विवरणमा महत्वपूर्ण त्रुटि वा छुट छैन।','शिक्षा ऐन नियम, आयकर ऐन र नियामक निकायका निर्देशन पालना गरिएको छ।','सम्बन्धित पक्ष र तिनीहरूसँगको कारोबारको विवरण दिइएको छ।','विद्यालयले गरेका सबै करार र सम्झौता लेखामा समावेश गरिएको छ।','सम्भावित जोखिम र दायित्व खुलाइएको छ।','विद्यालयका सबै बैंक खाता, नगद, सम्पत्ति र दायित्वको पूरा अभिलेख राखिएको छ।','आर्थिक वर्षपछि भएका र विवरणमा असर पार्ने घटना समायोजन वा खुलासा गरिएको छ।','विद्यालयको निरन्तर सञ्चालन क्षमताको समीक्षा गरिएको छ र विद्यालय बन्द गर्ने कुनै योजना छैन।']},
  {pairs:[['सम्बन्धित पक्षसँगको कारोबार',f('related')],['भइरहेका ठेक्का, सम्झौता वा मुद्दा',f('contracts')],['आर्थिक वर्षपछिका घटना',f('later')],['स्थान',line('place',s.address)]]}
 ]};
}

// ---------- do all the reports say the same? ----------
// build(id,options) gives any report, so what is compared is what is printed.
export function accountChecks({book,vouchers,stock,land=[],yearStart,lastYear=null,statements={},salary=null,build}){
 const b=balanceSheet(book,vouchers),out=[],m=c=>typeof c==='object'&&c?c.money:0,cash=b.assets.cash+b.assets.bank,T=(id,opt)=>build(id,opt),find=(t,re)=>t.rows.find(r=>re.test(r[1]??''));
 const same=(name,...pairs)=>out.push({name,pairs,state:pairs.every(p=>p[1]===pairs[0][1])?'ok':'bad'}),note=(name,items)=>out.push({name,pairs:[],items,state:items.length?'todo':'ok'});
 const trial=T('trial'),year=T('ie_year'),np=T('npsas'),compare=T('npsas_budget'),f13=T('budget'),f14=T('faatwari',{period:'month',value:3}),yearSum=year.rows.find(r=>r.total&&r[1]==='जम्मा');
 same('सन्तुलन परीक्षणको डेबिट र क्रेडिट',['डेबिट',m(trial.foot[1])],['क्रेडिट',m(trial.foot[2])]);
 const sheet=T('balance_sheet').foot;same('वासलातको दायित्व र सम्पत्ति',['दायित्व',m(sheet[2])],['सम्पत्ति',m(sheet[5])]);
 same('नगद र बैंक मौज्दात',['वासलात (फा. २८)',cash],['बैंक नगदी किताब (फा. १२)',m(T('cashbook').foot[8])],['प्राप्ति र भुक्तानी प्रतिवेदन',m(np.rows.at(-1)[3])],['टिप्पणी ३.४',m(T('npsas_notes').rows.filter(r=>r.total)[3][3])]);
 same('सबै बैंक खाताको जम्मा',['खाताअनुसार मौज्दात',m(T('bank_summary').foot[6])],['वासलात',b.assets.bank]);
 same('वर्षभरको आम्दानी',['वार्षिक आम्दानी खाता (फा. ७)',m(T('income_year').foot.at(-1))],['वार्षिक आय व्यय (फा. २७)',m(yearSum[10])],['प्राप्ति र भुक्तानी प्रतिवेदन',m(find(np,/^क\)/)[3])],['बजेट तुलनात्मक',m(compare.rows.find(r=>/^क\)/.test(r[2]))[5])]);
 same('वर्षभरको खर्च',['वार्षिक खर्च खाता (फा. ११)',m(T('expense_year').foot.at(-1))],['वार्षिक आय व्यय (फा. २७)',m(yearSum[4])],['बजेट खाता (फा. १३)',m(f13.rows.find(r=>r[3]==='जम्मा खर्च')[4])],['प्राप्ति र भुक्तानी प्रतिवेदन',m(find(np,/^ख\)/)[3])],['बजेट तुलनात्मक',m(compare.rows.find(r=>/^ख\)/.test(r[2]))[5])]);
 same('अन्तिम बजेट',['बजेट खाता (फा. १३)',m(f13.rows.find(r=>r[3]==='जम्मा कायम भएको बजेट')[4])],['खर्चको फाँटवारी (फा. १४)',m(f14.rows.at(-1)[2])],['बजेट तुलनात्मक',m(compare.rows.find(r=>/^ख\)/.test(r[2]))[4])]);
 same('फर्छ्योट गर्न बाँकी पेश्की',['वासलात',b.assets.advances],['मास्केवारी (फा. १५)',m(T('advance_pending').foot[15])],['सहायक खाता (फा. १८)',T('advance_ledger').rows.filter(r=>r[3]==='बाँकी मौज्दात').reduce((a,r)=>a+m(r[6]),0)]);
 const over=[...advanceRegister(book,vouchers).list.map(r=>['पेश्की',r]),...depositRegister(book,vouchers).list.map(r=>['धरौटी',r])].filter(([,r])=>r.balance<0);if(over.length)out.push({name:'दिएको वा राखेकोभन्दा बढी फर्छ्यौट भएको',pairs:[],items:over.map(([k,r])=>r.party+' ('+k+'): रु. '+rupees(-r.balance)),state:'bad'});
 same('धरौटी बाँकी',['वासलात',b.liabilities.deposits],['गोश्वारा धरौटी (फा. १९)',m(T('deposit_goshwara').foot[7])],['धरौटीको वित्तीय विवरण (फा. २१)',m(T('deposit_statement').rows.filter(r=>r.total)[2][1])]);
 same('जिन्सी सामानको मूल्य',['वार्षिक विवरण (फा. ३६)',m(T('stock_annual').foot[7])],['जिन्सी खाता (फा. ३२ र ३३)',(stock?.items??[]).reduce((a,i)=>a+itemLedger(stock,i.id).value,0)]);
 if(lastYear){const o=balanceSheet(book,[]),p=balanceSheet(lastYear.book,lastYear.vouchers);
  same('गत वर्षको अन्तिम र यो वर्षको सुरु नगद तथा बैंक',['गत वर्ष असार मसान्त',p.assets.cash+p.assets.bank],['यो वर्ष साउन १',o.assets.cash+o.assets.bank]);
  same('गत वर्षबाट आएको पेश्की',['गत वर्षको अन्त्य',p.assets.advances],['यो वर्षको सुरु',o.assets.advances]);same('गत वर्षबाट आएको धरौटी',['गत वर्षको अन्त्य',p.liabilities.deposits],['यो वर्षको सुरु',o.liabilities.deposits])}
 // What is not a wrong figure but still needs a person.
 const named=x=>[x.name||'बैंक',x.accountNo].filter(Boolean).join(' — '),missing=book.banks.filter(x=>statements[x.id]==null),rec=T('bankrec').rows,gaps=[];let at='';
 for(const r of rec){if(r.section)at=r[0].replace('बैंकको नाम र खाता नं.: ','');if(r[0]==='च'&&m(r[4]))gaps.push(at+': फरक रु. '+rupees(m(r[4])))}
 if(gaps.length)out.push({name:'बैंक हिसाब मिलान (फा. १६)',pairs:[],items:gaps,state:'bad'});
 note('असार मसान्तको बैंक स्टेटमेन्ट मिलाइएको',missing.map(named));
 const spent=b.capital,put=assetRegister({stock,land,yearStart}).reduce((a,r)=>a+r.cost,0);note('पुँजीगत खर्चबाट किनेको सामान जिन्सीमा चढेको',spent===put?[]:['पुँजीगत खर्च रु. '+rupees(spent)+', जिन्सी र घर जग्गामा यो वर्ष थपिएको रु. '+rupees(put)]);
 if(salary)note('भुक्तानी भएको तलब लेखामा चढेको',salary);
 return out;
}
