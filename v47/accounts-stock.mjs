// V47 school stock (जिन्सी) registers — विद्यालय लेखाङ्कन दिग्दर्शन, २०७६ forms 31–33, 36, 37.
// Quantities in thousandths (integer), money in paisa. Issues are valued at average cost.
import {ascii,parseBsDate,fiscalIndex,toPaisa} from './accounts-core.mjs';

// Manual 8.1.4: "खप्ने" lasts a year or more (form 32), "नखप्ने" is used up (form 33). The stored words stay as they are.
export const STOCK_KINDS=Object.freeze({consumable:'खर्च भएर जाने (नखप्ने), जस्तै कागज',nonconsumable:'खर्च भएर नजाने (खप्ने), जस्तै डेस्क'});
export const MOVE_TYPES=Object.freeze({in:'दाखिला (प्राप्त)',out:'निकासा / खर्च',transfer:'हस्तान्तरण',writeoff:'मिन्हा / लिलाम'});
export const toQty=v=>{const t=ascii(v).replace(/,/g,'').trim();if(!/^\d+(\.\d{1,3})?$/.test(t))throw new RangeError('परिमाण मिलेन: '+v);return Math.round(Number(t)*1000)};
export const qtyText=q=>{const n=(q||0)/1000;return Number.isInteger(n)?String(n):n.toFixed(3).replace(/0+$/,'')};
const text=(v,max=120)=>String(v??'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,max);

// What the manual writes about one article (forms 31, 32, 33, 35 and 36); all optional.
export const ITEM_DETAILS=Object.freeze([['ledgerPage','जिन्सी खाता पाना नं.'],['spec','स्पेसिफिकेशन'],['idNo','सामानको पहिचान नं.'],['modelNo','मोडेल नं.'],['maker','उत्पादन गर्ने देश वा कम्पनी'],['size','साइज'],['life','अनुमानित आयु'],['condition','भौतिक अवस्था'],['bought','प्राप्त मिति']]);
// Full cost of goods received: price, VAT and other cost (carriage, loading).
export const costOf=m=>Math.round(m.qty*m.rate/1000)+(m.vat||0)+(m.other||0);
export function emptyStock(){return {items:[],moves:[],nextNo:1,inspection:{}}}
// What the inspection committee found (form 37), as quantities.
function checkOf(i){const c={};for(const k of ['bad','idle','repair','sell','drop','keep']){const n=i.check?.[k];if(Number.isSafeInteger(n)&&n>0)c[k]=n}return Object.keys(c).length?{check:c}:{}}
export function cleanItem(i){
 return {id:/^[A-Za-z0-9_-]{1,40}$/.test(String(i.id??''))?String(i.id):'it'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),
  code:text(i.code,30),name:text(i.name)||'सामान',unit:text(i.unit,20)||'वटा',kind:i.kind==='nonconsumable'?'nonconsumable':'consumable',
  location:text(i.location,80),openingQty:typeof i.openingQty==='number'?Math.max(0,Math.round(i.openingQty)):toQty(i.openingQty||'0'),
  openingRate:typeof i.openingRate==='number'?Math.max(0,Math.round(i.openingRate)):toPaisa(i.openingRate||'0'),
  ...(['furniture','machine','vehicle','other'].includes(i.asset)?{asset:i.asset}:{}),...checkOf(i),
  ...Object.fromEntries(ITEM_DETAILS.map(([k])=>[k,text(i[k])]).filter(([,v])=>v))};
}
export function normaliseMove(input,{fyKey,items}){
 const m={...input};
 if(!MOVE_TYPES[m.type])throw new RangeError('प्रकार छान्नुहोस्');
 if(!items.some(i=>i.id===m.itemId))throw new RangeError('सामान छान्नुहोस्');
 const d=parseBsDate(m.date,fyKey);m.date=d.date;m.month=d.month;
 m.qty=typeof m.qty==='number'?m.qty:toQty(m.qty);if(!(m.qty>0))throw new RangeError('परिमाण लेख्नुहोस्');
 m.rate=m.type==='in'?(typeof m.rate==='number'?m.rate:toPaisa(m.rate)):0;
 if(m.type==='in'&&!(m.rate>=0))throw new RangeError('दर लेख्नुहोस्');
 for(const k of ['vat','other']){const n=m.type==='in'?(typeof m[k]==='number'?m[k]:toPaisa(m[k]||'0')):0;if(n)m[k]=n;else delete m[k]}
 for(const k of ['party','demandNo','orderNo','voucherNo','note'])m[k]=text(m[k],k==='note'?200:120);
 return m;
}
const order=(a,b)=>fiscalIndex(a.month)-fiscalIndex(b.month)||a.date.localeCompare(b.date)||a.no-b.no;
// Item ledger (forms 32/33) with running quantity and value (average cost).
export function itemLedger(stock,itemId){
 const item=stock.items.find(i=>i.id===itemId);if(!item)return null;
 let qty=item.openingQty,value=Math.round(item.openingQty*item.openingRate/1000);
 const rows=[{opening:true,inQty:qty,inValue:value,qty,value}];
 for(const m of stock.moves.filter(x=>x.itemId===itemId&&x.status!=='cancelled').sort(order)){
  if(m.type==='in'){const v=costOf(m);qty+=m.qty;value+=v;rows.push({m,inQty:m.qty,inRate:m.rate,inValue:v,qty,value})}
  else{if(m.qty>qty)throw new RangeError(item.name+': मौज्दातभन्दा बढी निकासा ('+m.date+')');const v=qty?Math.round(value*m.qty/qty):0;qty-=m.qty;value-=v;rows.push({m,outQty:m.qty,outValue:v,qty,value})}
 }
 return {item,rows,qty,value};
}
export function stockBalance(stock,itemId,excludeMoveId=null){
 const s={...stock,moves:stock.moves.filter(m=>m.id!==excludeMoveId)};return itemLedger(s,itemId)?.qty??0;
}
// Form 36 annual statement.
export function annualStatement(stock){
 return stock.items.map(item=>{
  const L=itemLedger(stock,item.id);let inQ=0,inV=0,outQ=0,outV=0;
  for(const r of L.rows.slice(1)){inQ+=r.inQty||0;inV+=r.inValue||0;outQ+=r.outQty||0;outV+=r.outValue||0}
  return {item,openQty:item.openingQty,openValue:L.rows[0].value,inQty:inQ,inValue:inV,outQty:outQ,outValue:outV,qty:L.qty,value:L.value};
 });
}
// Form 37: physical count vs book.
export function inspection(stock){
 return stock.items.map(item=>{const book=itemLedger(stock,item.id).qty,c=stock.inspection?.[item.id];const counted=c==null?null:c;return {item,book,counted,diff:counted==null?null:counted-book}});
}
export function cleanStock(s){
 const src=s??emptyStock(),items=(src.items??[]).slice(0,800).map(cleanItem),ids=new Set(items.map(i=>i.id));
 const moves=(src.moves??[]).slice(0,4000).filter(m=>ids.has(m.itemId));
 const insp={};for(const [k,v] of Object.entries(src.inspection??{}))if(ids.has(k)&&Number.isSafeInteger(v)&&v>=0)insp[k]=v;
 return {items,moves,nextNo:Number.isSafeInteger(src.nextNo)&&src.nextNo>0?src.nextNo:1,inspection:insp};
}
