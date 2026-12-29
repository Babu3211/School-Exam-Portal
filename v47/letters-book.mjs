// दर्ता / चलानी: the school's registers of incoming and outgoing letters, one pair of books per fiscal year.
// Columns follow schedules 3 and 4 of आन्तरिक व्यवस्थापन कार्यविधि, २०५८.
//  schools/{sid}/letter_books/{fy}                 last number used in each book
//  schools/{sid}/letter_books/{fy}/letters/{k_no}  one letter: in_1, in_2 … out_1, out_2 …
// A number is given once, by the transaction that saves the letter. Nothing is deleted: a wrong entry is
// cancelled with its reason and keeps its number. School Admin only.
import {parseBsDate,ascii,nepaliDigits} from './accounts-core.mjs';
import {bsToday,bsWeekday} from './bs-today.mjs';
import {validateSchoolId} from './school-paths.mjs';

export const KINDS=Object.freeze({in:{last:'lastIn',number:'दर्ता नं.'},out:{last:'lastOut',number:'च.नं.'}});
export const TEXT_LIMITS=Object.freeze({party:200,subject:300,letterNo:80,person:120,peon:40,file:120,remark:300});
const clean=(v,max)=>String(v??'').replace(/[\u0000-\u001f]+/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
const HISTORY=50;

export function today(now=new Date()){return bsToday(now).replaceAll('/','-')}
export function fiscalYearOf(date){const m=/^(\d{4})-(\d\d)-/.exec(date);if(!m)return '';const y=+m[1]-(+m[2]<4?1:0);return y+'-'+String((y+1)%100).padStart(2,'0')}
export const fiscalLabel=fy=>fy.replace('-','/');
export function timeNow(now=new Date()){return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kathmandu',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now)}

// Digits in Nepali where a value is only a number, date or time; words such as "Ref-12" stay as typed.
export const nepaliNumber=v=>/^[\d\s/.:-]+$/.test(v)?nepaliDigits(v):String(v);
// Puts the "-" of a date and the ":" of a time in while the digits are typed: 20830913 is 2083-09-13, 1430 is 14:30.
export function typedNumber(value,type){
 const t=ascii(value);
 if(type==='date')return t.replace(/[/.\s-]+/g,'-').replace(/^(\d{4})-?([2-9])$/,'$1-0$2').replace(/^(\d{4})(\d{1,4})$/,'$1-$2').replace(/^(\d{4}-\d\d)(\d{1,2})$/,'$1-$2').replace(/^(\d{4}|\d{4}-\d\d)$/,'$1-');
 if(type==='time')return t.replace(/[:.\s-]+/g,':').replace(/^([3-9])$/,'0$1').replace(/^(\d\d)(\d{1,2})$/,'$1:$2').replace(/^(\d\d)$/,'$1:');
 return t;
}
const dateText=v=>{const t=ascii(v).trim();return /^\d{8}$/.test(t)?typedNumber(t,'date'):t};

function realDay(date){
 const year=+date.slice(0,4);
 if(year>=2083&&year<=2089&&bsWeekday(date)===null)throw new RangeError('मिति '+nepaliDigits(date)+' पात्रोमा छैन।');
 return date;
}
// A letter's own date may be of any year, B.S. or A.D.; it may be missing.
function letterDate(value,registered){
 const t=dateText(value);if(!t)return '';
 const m=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t);
 if(!m||+m[2]<1||+m[2]>12||+m[3]<1||+m[3]>32)throw new RangeError('पत्रको मिति २०८३-०४-१५ जस्तो लेख्नुहोस्।');
 const date=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
 if(+m[1]>=2070){realDay(date);if(date>registered)throw new RangeError('पत्रको मिति दर्ता/चलानी मितिभन्दा पछिको छ। मिति जाँच्नुहोस्।')}
 return date;
}
export function normaliseLetter(kind,input,fy,now=today()){
 if(!Object.hasOwn(KINDS,kind))throw new RangeError('किताब भेटिएन।');
 const date=realDay(parseBsDate(dateText(input.date),fy).date);
 if(now&&date>now)throw new RangeError('मिति आजभन्दा पछिको राख्न मिल्दैन।');
 const time=ascii(input.time).trim().replace(/^(\d):/,'0$1:');if(time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw new RangeError('समय १४:३० जस्तो लेख्नुहोस्।');
 const text=Object.fromEntries(Object.entries(TEXT_LIMITS).map(([k,max])=>[k,clean(input[k],max)]));
 if(!text.party)throw new RangeError(kind==='in'?'पत्र कसले पठाएको हो, लेख्नुहोस्।':'पत्र कसलाई पठाएको हो, लेख्नुहोस्।');
 if(!text.subject)throw new RangeError('पत्रको विषय लेख्नुहोस्।');
 if(kind==='in')text.peon='';
 let personDate='';
 if(ascii(input.personDate).trim()){
  personDate=realDay(parseBsDate(dateText(input.personDate)).date);
  if(personDate<date)throw new RangeError('बुझेको मिति दर्ता/चलानी मितिभन्दा अघिको छ। मिति जाँच्नुहोस्।');
  if(now&&personDate>now)throw new RangeError('बुझेको मिति आजभन्दा पछिको राख्न मिल्दैन।');
 }
 return {date,time,...text,letterDate:letterDate(input.letterDate,date),personDate};
}
export const LETTER_FIELDS=Object.freeze(['date','time',...Object.keys(TEXT_LIMITS),'letterDate','personDate']);

const bookRef=({db,api,schoolId,fy})=>{validateSchoolId(schoolId);if(!/^20\d\d-\d\d$/.test(fy))throw new RangeError('आर्थिक वर्ष मिलेन।');return api.doc(db,'schools',schoolId,'letter_books',fy)};
const letterRef=({db,api,schoolId,fy},kind,no)=>api.doc(db,'schools',schoolId,'letter_books',fy,'letters',kind+'_'+no);

export async function listLetterYears({db,api,schoolId}){
 validateSchoolId(schoolId);
 const s=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'letter_books'),api.limit(50)));
 return s.docs.map(d=>d.id).sort().reverse();
}
export async function loadLetterYear(at){
 const {db,api,schoolId,fy}=at;
 const [book,list]=await Promise.all([api.getDocFromServer(bookRef(at)),api.getDocsFromServer(api.collection(db,'schools',schoolId,'letter_books',fy,'letters'))]);
 const letters=list.docs.map(d=>({id:d.id,...d.data()}));
 if(letters.some(l=>l.schoolId!==schoolId||l.fiscalYear!==fy))throw new Error('अर्को विद्यालयको अभिलेख भेटियो।');
 const b=book.exists()?book.data():{lastIn:0,lastOut:0};
 return {lastIn:b.lastIn,lastOut:b.lastOut,letters:letters.sort((a,c)=>a.no-c.no)};
}
const conflict=()=>Object.assign(new Error('यो पत्र अर्को ठाउँबाट भर्खर बदलिएको छ। फेरि खोलेर मिलाउनुहोस्; तपाईंको परिवर्तन सुरक्षित भएको छैन।'),{code:'smss/letter-conflict'});
const signedIn=auth=>{const uid=auth?.currentUser?.uid;if(!uid)throw new Error('लगइन आवश्यक छ।');return uid};

// `first` is used only for the first letter of a book: a school that began the year on paper goes on from there.
export async function addLetter({auth,kind,input,token,first,...at}){
 const uid=signedIn(auth),letter=normaliseLetter(kind,input,at.fy),{db,api,schoolId,fy}=at,ref=bookRef(at),key=KINDS[kind].last;
 // A transaction is run again when the answer was lost on the way, and the letter may already be written then:
 // the numbers taken since the first try are looked at before a new one is given.
 let seen=null;
 return api.runTransaction(db,async tx=>{
  const s=await tx.get(ref),book=s.exists()?s.data():{lastIn:0,lastOut:0};
  if(seen===null)seen=book[key];
  else if(book[key]>seen){
   const from=seen||Math.max(1,book[key]-9),taken=await Promise.all(Array.from({length:Math.min(10,book[key]-from+1)},(_,i)=>tx.get(letterRef(at,kind,book[key]-i))));
   const mine=taken.find(d=>d.exists()&&d.data().token===token);if(mine)return {id:mine.id,...mine.data()};
  }
  const no=book[key]?book[key]+1:first;
  if(!Number.isInteger(no)||no<1||no>99999)throw new RangeError('यो वर्षको सुरुको नम्बर “सुरुको नम्बर” मा लेख्नुहोस्। नयाँ किताब भए १ लेख्नुहोस्।');
  const stamp={updatedBy:uid,updatedAt:api.serverTimestamp()};
  const row={schoolId,fiscalYear:fy,kind,no,version:1,status:'active',token,...letter,cancelReason:'',history:[],createdBy:uid,createdAt:api.serverTimestamp(),...stamp};
  tx.set(ref,{schoolId,fiscalYear:fy,lastIn:book.lastIn,lastOut:book.lastOut,[key]:no,...stamp});
  tx.set(letterRef(at,kind,no),row);
  return {id:kind+'_'+no,...row};
 });
}
async function change({auth,letter,make,...at}){
 const uid=signedIn(auth),{db,api}=at,ref=letterRef(at,letter.kind,letter.no);
 let again=false;
 return api.runTransaction(db,async tx=>{
  const s=await tx.get(ref);if(!s.exists())throw new Error('पत्र भेटिएन।');
  const old=s.data();
  // Run again after a lost answer: this very change is already there.
  if(again&&old.version===letter.version+1&&old.updatedBy===uid&&Object.entries(make(old)).every(([k,v])=>old[k]===v))return {id:letter.id,...old};
  again=true;if(old.version!==letter.version)throw conflict();
  if(old.status!=='active')throw new Error('रद्द भएको पत्र बदल्न मिल्दैन।');
  const next=make(old),before={};for(const k of LETTER_FIELDS)if(k in next&&next[k]!==old[k])before[k]=old[k];
  if(!Object.keys(before).length&&!next.status)return {id:letter.id,...old};
  const row={...old,...next,version:old.version+1,updatedBy:uid,updatedAt:api.serverTimestamp(),
   history:[...old.history,{at:Date.now(),by:uid,action:next.status?'cancel':'edit',before}].slice(-HISTORY)};
  tx.set(ref,row);return {id:letter.id,...row};
 });
}
export function editLetter({input,...at}){const next=normaliseLetter(at.letter.kind,input,at.fy);return change({...at,make:()=>next})}
export function cancelLetter({reason,...at}){
 const cancelReason=clean(reason,200);if(!cancelReason)throw new RangeError('रद्द गर्नुको कारण लेख्नुहोस्।');
 return change({...at,make:()=>({status:'cancelled',cancelReason})});
}

// ---------- finding, and the printed register ----------
const plain=v=>ascii(v).normalize('NFC').toLowerCase();
export function filterLetters(letters,{kind,text='',month=''}={}){
 const words=plain(text).split(/\s+/).filter(Boolean);
 return letters.filter(l=>l.kind===kind&&(!month||l.date.slice(5,7)===month)&&words.every(w=>plain([l.no,...LETTER_FIELDS.map(k=>l[k]),l.cancelReason].join(' ')).includes(w)));
}
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const BOOK_NAMES=Object.freeze({in:'दर्ता किताब',out:'चलानी किताब'});
export function registerHtml({kind,letters,fy,school,note=''}){
 const n=v=>esc(nepaliDigits(v)),number=v=>esc(nepaliNumber(v)),rows=[...letters].sort((a,b)=>a.no-b.no);
 const head=kind==='in'
  ?[['क्र.सं. (दर्ता नं.)','दर्ता मिति',['प्राप्त पत्रको','पत्र संख्या','मिति'],'पठाउनेको नाम','विषय','दाखिला समय',['बुझिलिनेको दस्तखत','नाम','सही','मिति'],'कैफियत'],[6,8,8,8,16,18,6,9,7,7,7]]
  :[['क्र.सं.','चलानी मिति','च.नं.',['पत्रको','पत्र संख्या','मिति'],'पाउनेको नाम','विषय','परिचर किताब नं.','चलानी समय',['बुझिलिनेको दस्तखत','नाम','सही','मिति'],'कैफियत'],[4,8,5,7,8,14,16,6,6,8,6,6,6]];
 const top=head[0].map(h=>Array.isArray(h)?'<th colspan="'+(h.length-1)+'">'+h[0]+'</th>':'<th rowspan="2">'+h+'</th>').join('');
 const sub=head[0].filter(Array.isArray).flatMap(h=>h.slice(1)).map(h=>'<th>'+h+'</th>').join('');
 const remark=l=>[l.status==='cancelled'&&'रद्द: '+l.cancelReason,l.file&&'फाइल: '+l.file,l.remark].filter(Boolean).map(esc).join('; ');
 const body=rows.map((l,i)=>{
  const who=[esc(l.person),'',n(l.personDate)],cells=kind==='in'
   ?[n(l.no),n(l.date),number(l.letterNo),n(l.letterDate),esc(l.party),esc(l.subject),n(l.time),...who,remark(l)]
   :[n(i+1),n(l.date),n(l.no),number(l.letterNo),n(l.letterDate),esc(l.party),esc(l.subject),number(l.peon),n(l.time),...who,remark(l)];
  return '<tr'+(l.status==='cancelled'?' class="off"':'')+'>'+cells.map(c=>'<td>'+c+'</td>').join('')+'</tr>';
 }).join('');
 return '<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>'+BOOK_NAMES[kind]+' '+fiscalLabel(fy)+'</title><style>@page{size:A4 landscape;margin:10mm}body{font:12px "Noto Sans Devanagari",Kalimati,system-ui,sans-serif;color:#000;margin:0}h1,h2,p{margin:0;text-align:center}h1{font-size:17px}h2{font-size:15px;margin:4px 0 6px}table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{border:1px solid #000;padding:4px;overflow-wrap:anywhere;vertical-align:top}th{font-weight:700;text-align:center;vertical-align:middle}thead{display:table-header-group}tr{break-inside:avoid}.off td:not(:last-child){text-decoration:line-through}</style></head><body><div class="form-page" data-orientation="landscape" data-sheet="'+BOOK_NAMES[kind]+'"><h1>'+esc(school.name)+'</h1><p>'+esc(school.address)+'</p><h2>'+BOOK_NAMES[kind]+' — आर्थिक वर्ष '+n(fiscalLabel(fy))+esc(note)+'</h2><table><colgroup>'+head[1].map(w=>'<col style="width:'+w+'%">').join('')+'</colgroup><thead><tr>'+top+'</tr><tr>'+sub+'</tr></thead><tbody>'+body+'</tbody></table></div></body></html>';
}
