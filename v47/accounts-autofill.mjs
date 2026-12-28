// Fills the 2076 forms from what the portal already holds, so that nothing has to be copied by hand.
import {ascii,fiscalIndex,journalLines,partyKey as sameName,sortVouchers} from './accounts-core.mjs';
import {itemLedger,qtyText} from './accounts-stock.mjs';
import {REGISTER_FORMS} from './accounts-registers.mjs';

// ---------- budget changes during the year (form 13) ----------
// The budget kept in Settings is always the final one; each change is written down, so the first allocation is known too.
export const BUDGET_CHANGES=Object.freeze({add:'थप बजेट आयो',cut:'बजेट घट्यो',head:'रकमान्तर (एक शीर्षकबाट अर्कोमा)',source:'स्रोतान्तर (एक स्रोतबाट अर्कोमा)'});
const moveOf=c=>({add:[[c.head,c.source,1]],cut:[[c.head,c.source,-1]],head:[[c.fromHead,c.source,-1],[c.head,c.source,1]],source:[[c.head,c.fromSource,-1],[c.head,c.source,1]]})[c.kind];
export function applyBudgetChange(book,change,sign=1){
 const c=change,moves=moveOf(c);if(!moves)throw new RangeError('के परिवर्तन भयो छान्नुहोस्');
 if(!(c.amount>0))throw new RangeError('रकम लेख्नुहोस्');
 if(moves.some(([h])=>!book.heads.expense.some(x=>x.id===h)))throw new RangeError('खर्च शीर्षक छान्नुहोस्');
 if(moves.length===2&&moves[0][0]===moves[1][0]&&moves[0][1]===moves[1][1])throw new RangeError('कहाँबाट र कहाँ एउटै भयो');
 const budget=structuredClone(book.budget);
 for(const [h,s,n] of moves){const next=(budget[h]?.[s]||0)+n*sign*c.amount;if(next<0)throw new RangeError('त्यो शीर्षक र स्रोतमा त्यति बजेट छैन');budget[h]={...budget[h],[s]:next}}
 return budget;
}
// {first, added, moved, sourced} of one head; first + added + moved + sourced is the budget in Settings.
export function budgetHistory(book,headId){
 const r={added:0,moved:0,sourced:0};
 for(const c of book.heads.changes??[])for(const [h,,n] of moveOf(c)??[])if(h===headId)r[c.kind==='head'?'moved':c.kind==='source'?'sourced':'added']+=n*c.amount;
 const final=Object.values(book.budget?.[headId]??{}).reduce((a,b)=>a+(b||0),0);
 return {first:final-r.added-r.moved-r.sourced,...r,final};
}

// ---------- registers ----------
const number=v=>{const t=ascii(v??'').trim();return /^\d+$/.test(t)?Number(t):null};
export const nextNumber=(rows,key='number')=>String(Math.max(0,...rows.map(r=>number(r[key])??0))+1);
// Numbers the school gives itself; the others come from the municipality's letter.
const OWN_NUMBER=['f22','f29','f30','f35','f39'];
export function newRow(form,rows,{today='',book}={}){
 const f=REGISTER_FORMS[form],r={};
 if(f.cols.some(c=>c.key==='date')&&form!=='f40'&&form!=='f38')r.date=today;
 if(OWN_NUMBER.includes(form))r.number=nextNumber(rows);
 if(form==='f39'){r.subhead=book?.school.budgetSub||'';r.body=[...rows].reverse().find(x=>x.body)?.body||'';if(book?.banks.length===1){r.bank=[book.banks[0].name,book.banks[0].branch].filter(Boolean).join(', ');r.account=book.banks[0].accountNo}}
 if(form==='f35')r.giver=book?.school.accountant||'';
 return r;
}
// Another line of the same order, bill or letter: what stands above the table is the same.
export function sameSheet(form,row){const d=REGISTER_FORMS[form].doc;return d?Object.fromEntries([d.by,...d.head].filter(k=>row[k]).map(k=>[k,row[k]])):{}}
const daysOf=(a,b)=>a&&b&&a.slice(0,7)===b.slice(0,7)&&b>=a?Number(b.slice(8))-Number(a.slice(8))+1:0;
const count=(a,b)=>{const x=number(a),y=number(b);return x!=null&&y!=null&&y>=x?y-x+1:0};

// Called after `key` of a row changed. Only empty places are filled; what a person wrote always stays.
export function fillRow(form,row,key,{rows=[],registers={},staff=[],stock=null,book=null}={}){
 const put=o=>{for(const [k,v] of Object.entries(o??{}))if(!row[k]&&v)row[k]=v},from=(id,k,v)=>v?(registers[id]?.rows??[]).filter(r=>String(r[k]??'').trim()===String(v).trim()):[];
 const person=row.staffName&&staff.find(t=>sameName(t.name)===sameName(row.staffName)),item=row.item&&stock?.items.find(i=>sameName(i.name)===sameName(row.item));
 const by=REGISTER_FORMS[form].doc?.by;if(by&&key===by){const twin=rows.find(r=>r!==row&&row[by]&&r[by]===row[by]);if(twin)put(sameSheet(form,twin))}
 if((form==='f22'||form==='f23')&&key==='staffName'&&person)put({position:person.post,staffCode:person.code});
 if(form==='f23'){
  if(key==='orderNo'){const o=from('f22','number',row.orderNo)[0];if(o)put({staffName:o.staffName,position:o.position,staffCode:o.staffCode,purpose:o.purpose,means:o.mode,fromPlace:book?.school.address,fromDate:o.start,toPlace:o.destination,toDate:o.end,...(rows.some(r=>r!==row&&r.orderNo===row.orderNo)?{}:{advance:o.advance})})}
  if(['orderNo','fromDate','toDate'].includes(key))put({days:daysOf(row.fromDate,row.toDate)});
 }
 if(key==='item'&&item){const L=itemLedger(stock,item.id),got=L.rows.filter(r=>r.m?.type==='in').at(-1)?.m;
  put({unit:item.unit,spec:item.spec});
  if(form==='f30')put({code:item.code,rate:got?.rate||item.openingRate});
  if(form==='f35')put({code:item.code,ledgerPage:item.ledgerPage,idNo:item.idNo,modelNo:item.modelNo,condition:item.condition,received:stock.moves.filter(m=>m.itemId===item.id&&m.type==='in'&&m.status!=='cancelled').map(m=>m.date).sort()[0]});
 }
 if(form==='f35'&&['item','qty'].includes(key)&&item){const L=itemLedger(stock,item.id);if(L.qty&&row.qty)put({value:Math.round(L.value*row.qty*1000/L.qty)})}
 if(form==='f30'&&key==='demandNo'){const d=from('f29','number',row.demandNo),used=rows.filter(r=>r!==row&&r.demandNo===row.demandNo).map(r=>r.item),next=d.find(x=>!used.includes(x.item));if(next){put({item:next.item,spec:next.spec,unit:next.unit,qty:next.qty});fillRow(form,row,'item',{rows,registers,staff,stock,book})}}
 if(form==='f30'&&key==='supplier'){const old=rows.find(r=>r!==row&&sameName(r.supplier)===sameName(row.supplier));if(old)put({address:old.address,phone:old.phone,regNo:old.regNo,pan:old.pan})}
 if(form==='f40'&&key==='demandNo'){const d=from('f39','number',row.demandNo)[0];if(d)put({body:d.body,subhead:d.subhead,source:d.source,period:d.period,code:d.code,amount:d.amount,bankRef:[d.bank,d.account].filter(Boolean).join(' — '),letter:'माग च.नं. '+d.number});}
 if(['f38','f40'].includes(form)&&row.code){const h=book?.heads.expense.find(x=>x.code&&x.code===String(row.code).trim());if(h)put({head:h.name})}
 if(form==='f4'){put({inCount:count(row.inFrom,row.inTo),outCount:count(row.outFrom,row.outTo)});
  const last=number(row.outTo),end=number(row.inTo)??number([...rows].slice(0,rows.indexOf(row)).reverse().find(r=>r.inTo)?.inTo);if(last!=null&&end!=null&&end>last)put({balFrom:String(last+1),balTo:String(end),balCount:end-last})}
 return row;
}
// What can be chosen while typing: {column: [values]}.
export function choices(form,{registers={},staff=[],stock=null,book=null,parties=[]}={}){
 const own=(id,k)=>[...new Set((registers[id]?.rows??[]).map(r=>r[k]).filter(Boolean))],names=staff.map(t=>t.name).filter(Boolean),items=(stock?.items??[]).map(i=>i.name),heads=book?.heads.expense??[];
 return {f4:{receiver:names,giver:names,certifier:names},f22:{staffName:names,destination:own('f22','destination')},f23:{orderNo:own('f22','number'),staffName:names},f24:{head:heads.map(h=>h.name)},f29:{item:items,requester:names},
  f30:{demandNo:own('f29','number'),item:items,supplier:parties,head:heads.map(h=>h.name)},f35:{item:items,giver:names},f38:{code:heads.map(h=>h.code).filter(Boolean),body:own('f38','body')},f39:{code:heads.map(h=>h.code).filter(Boolean),body:own('f39','body')},f40:{demandNo:own('f39','number'),code:heads.map(h=>h.code).filter(Boolean)}}[form]??{};
}

// ---------- whole registers brought from another part of the portal ----------
// Each gives the new list of rows. Rows a person wrote stay; rows brought before are brought up to date.
export const BRING=Object.freeze({f8:'विद्यार्थी र शुल्क ल्याउने',f24:'नगद कारोबार ल्याउने',f38:'बजेटबाट ल्याउने'});
export function bringCash(rows,book,vouchers){
 const old=new Map(rows.map(r=>[r.id,r])),names=new Map([...book.heads.expense,...book.heads.income].map(h=>[h.id,h.name])),out=rows.filter(r=>!/^cash_/.test(r.id??''));
 if(book.opening.cash)out.push({...old.get('cash_open'),id:'cash_open',detail:'गत वर्षबाट आएको नगद',received:book.opening.cash,paid:0});
 for(const v of sortVouchers(vouchers)){if(v.status==='cancelled')continue;const L=journalLines(v).filter(l=>l.acct==='cash');if(!L.length)continue;const id=('cash_'+v.id).slice(0,40);
  out.push({billNo:v.receiptNo||'',purpose:'',...old.get(id),id,date:v.date,head:names.get(v.headId)??(v.lines??[]).map(l=>names.get(l.headId)).filter(Boolean).join(', '),detail:[v.party,String(v.narration||'').replace(/\s*\[तलब:[^\]]*\]/g,'').trim()].filter(Boolean).join(' — ')||'भौचर '+v.no,received:L.reduce((a,l)=>a+l.dr,0),paid:L.reduce((a,l)=>a+l.cr,0)})}
 const at=r=>r.id==='cash_open'?-1:/^\d{4}-\d{2}/.test(r.date??'')?fiscalIndex(Number(r.date.slice(5,7)))*100+Number(r.date.slice(8)):9999;
 return out.map((r,i)=>[r,i]).sort((a,b)=>at(a[0])-at(b[0])||a[1]-b[1]).map(x=>x[0]);
}
export function bringBudget(rows,book){
 const have=new Set(rows.map(r=>String(r.code??'')+'|'+(r.head??''))),out=[...rows],top=rows.at(-1)??{};
 for(const h of book.heads.expense){const b=book.budget[h.id]??{};if(!Object.values(b).some(Boolean)||have.has(h.code+'|'+h.name))continue;
  out.push({ref:top.ref??'',number:top.number??'',date:top.date??'',body:top.body??'',subhead:top.subhead||book.school.budgetSub||'',code:h.code,head:h.name,federal:(b.federal||0)+(b.equal||0),province:b.province||0,local:b.local||0,other:['internal','other','donation','org'].reduce((a,k)=>a+(b[k]||0),0)})}
 return out;
}
// Pupils of one class, with the fees already received by voucher. Two pupils of one name are left for a person to fill.
export function bringPupils(rows,cls,pupils,vouchers){
 const old=new Map(rows.map(r=>[r.id,r])),times=new Map();for(const p of pupils)times.set(sameName(p.name),(times.get(sameName(p.name))||0)+1);
 const paid=new Map();for(const v of vouchers)if(v.status!=='cancelled'&&v.type==='income'){const k=sameName(v.party)+'|m'+v.month;paid.set(k,(paid.get(k)||0)+v.amount)}
 const mine=pupils.map(p=>{const id=('st_'+p.id).slice(0,40),r={...old.get(id),id,cls:String(cls),roll:String(p.roll??''),student:p.name};
  if(sameName(p.name)&&times.get(sameName(p.name))===1)for(let m=1;m<=12;m++){const n=paid.get(sameName(p.name)+'|m'+m);if(n&&!r['m'+m])r['m'+m]=n}return r}),ids=new Set(mine.map(r=>r.id));
 return [...rows.filter(r=>!ids.has(r.id)),...mine];
}

// ---------- goods as property (form 28) ----------
export const ASSET_KINDS=Object.freeze({furniture:'फर्निचर',machine:'मेशिनरी उपकरण',vehicle:'सवारी साधन',other:'अन्य'});
export function assetKind(item){
 if(ASSET_KINDS[item.asset])return item.asset;const n=String(item.name).toLowerCase();
 return /डेस्क|बेन्च|बेञ्च|कुर्सी|टेबल|टेबुल|दराज|फर्निचर|desk|bench|chair|table|cupboard|furniture/.test(n)?'furniture':/कम्प्यु|कम्प्यू|प्रिन्टर|ल्यापटप|प्रोजेक्टर|मेसिन|मेशिन|टिभी|computer|printer|laptop|projector|machine/.test(n)?'machine':/मोटर|बस|साइकल|bus|vehicle|bike/.test(n)?'vehicle':'other';
}
// Property held when the year began, less what was written off since.
export function propertyHeld(stock,land,yearStart){
 const r={land:[0,0],building:[0,0],furniture:[0,0],machine:[0,0],vehicle:[0,0],other:[0,0]},add=(k,open,gone=0)=>{r[k][0]+=open;r[k][1]+=open-gone};
 for(const x of land??[]){if(!x.acquired||x.acquired<yearStart)add('land',x.landCost||0);if(!(x.built||x.acquired)||(x.built||x.acquired)<yearStart)add('building',x.buildingCost||0)}
 for(const i of stock?.items??[])if(i.kind==='nonconsumable'){const L=itemLedger(stock,i.id),open=L.rows[0].value;add(assetKind(i),open,Math.min(open,L.rows.filter(x=>x.m?.type==='writeoff').reduce((a,x)=>a+x.outValue,0)))}
 return r;
}

// ---------- committee's findings (form 37) ----------
export const CHECKS=Object.freeze([['bad','स्पेसिफिकेशन नभिडेको'],['idle','चालु नरहेको'],['repair','मर्मत गर्नुपर्ने'],['sell','लिलाम / बिक्री गर्नुपर्ने'],['drop','मिन्हा गर्नुपर्ने'],['keep','संरक्षण गर्नुपर्ने']]);
// The count says how many are there; what is not noted as faulty is in order.
export function findings(item,counted){
 if(counted==null)return {good:'',bad:'',running:'',idle:'',repair:'',sell:'',drop:'',keep:'',all:''};
 const c=item.check??{},q=n=>qtyText(Math.max(0,n));
 return {good:q(counted-(c.bad||0)),bad:q(c.bad||0),running:q(counted-(c.idle||0)),idle:q(c.idle||0),repair:q(c.repair||0),sell:q(c.sell||0),drop:q(c.drop||0),keep:q(c.keep||0),all:q(counted)};
}
