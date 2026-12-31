// ID card designs from the school owner's own site (babukrishnakhanal.com.np → Smart Template Maker → ID Card).
// Same ten formats, same proportions: 856×540 units = 85.6×54 mm, or 540×856 when upright.
import {toNepaliDigits} from './salary-book-store.mjs';
import {idCardQrSvg} from './id-card-qr.mjs';
import {escapeHtml,safePicture,EMBLEM} from './card-parts.mjs';
import {STAFF_CARD_DESIGNS,STAFF_CARD_CSS,staffCardHtml} from './staff-card-designs.mjs';
export const ID_CARD_DESIGNS=Object.freeze([
 {id:'id-1',name:'नीलो ठाडो',accent:'#164aa5',upright:true},
 {id:'id-3',name:'Vertical Modern',accent:'#164aa5',upright:true},
 {id:'id-7',name:'Cyan Curve',accent:'#07549d',upright:true},
 {id:'id-2',name:'नीलो तेर्सो',accent:'#2268b4'},
 {id:'id-4',name:'हरियो तेर्सो',accent:'#08756e'},
 {id:'id-9',name:'Royal Blue Gold',accent:'#193a89'},
 {id:'id-10',name:'रातो पट्टी',accent:'#08478f'},
 {id:'id-8',name:'हल्का नीलो',accent:'#17669c',teacher:true},
 {id:'id-5',name:'Executive',accent:'#263750',teacher:true},
 {id:'id-6',name:'Ribbon',accent:'#a32140',upright:true,teacher:true}
].map(Object.freeze));
// Teachers choose from the extra teacher designs and all ten formats; students from the ten.
export const designsFor=teacher=>teacher?[...STAFF_CARD_DESIGNS,...ID_CARD_DESIGNS.filter(d=>d.teacher),...ID_CARD_DESIGNS.filter(d=>!d.teacher)]:ID_CARD_DESIGNS;
export const idCardDesign=id=>[...ID_CARD_DESIGNS,...STAFF_CARD_DESIGNS].find(d=>d.id===id)??ID_CARD_DESIGNS[0];
const LABELS={name:['नाम','Name'],guardian:['अभिभावक','Parent’s Name'],home:['ठेगाना','Address'],grade:['कक्षा','Class'],dob:['जन्म मिति','Date of Birth'],contact:['सम्पर्क नं.','Contact No.'],valid:['मान्य मिति','Valid Date'],position:['पद / श्रेणी','Position'],workplace:['विद्यालय','School'],serial:['परिचय नं.','ID No.']};
// person: {name,guardian,home,grade,dob,contact,position,serial,photo}; school: {name,address,established,phone,email}
export function idCardHtml({design,person,school,valid='',language='ne',teacher=false,hasLogo=false,hasSign=false,schoolId='',academicYear=''}){
 const d=idCardDesign(design),ne=language==='ne',wide=!d.upright,strip=d.id==='id-10',i=ne?0:1,e=escapeHtml;
 const line=(text,cls='')=>'<div'+(cls?' class="'+cls+'"':'')+'>'+e(text)+'</div>';
 const qrFields=teacher?{'RECORD':'SMSS TEACHER ID','SCHOOL':school.name,'SCHOOL ID':schoolId,'SCHOOL ADDRESS':school.address,'SCHOOL PHONE':school.phone,'SCHOOL EMAIL':school.email,'TEACHER NAME':person.name,'EMPLOYEE ID':person.serial||person.id,'POSITION':person.position,'SUBJECT':person.subject,'ADDRESS':person.home,'CONTACT':person.contact,'STATUS':person.working?'Working':'Not active','ACADEMIC YEAR':academicYear,'VALID UNTIL':valid}:{'RECORD':'SMSS STUDENT ID','SCHOOL':school.name,'SCHOOL ID':schoolId,'SCHOOL ADDRESS':school.address,'SCHOOL PHONE':school.phone,'SCHOOL EMAIL':school.email,'STUDENT NAME':person.name,'STUDENT ID':person.serial||person.id,'ADMISSION NO':person.admissionNo,'IEMIS ID':person.iemisId,'SYMBOL NO':person.symbol,'NEB REG NO':person.registration,'CLASS':person.klass||person.grade,'ROLL NO':person.roll,'DATE OF BIRTH':person.dob,'GENDER':person.gender,'GUARDIAN':person.guardian,'ADDRESS':person.home,'CONTACT':person.contact,'ACADEMIC YEAR':academicYear,'VALID UNTIL':valid};
 const qr=idCardQrSvg(qrFields);
 if(d.staff)return staffCardHtml({design:d,person,school,valid,ne,hasLogo,hasSign,qr});
 const value={...person,workplace:school.name,valid};
 const keys=strip?(teacher?['name','position','home','contact']:['name','grade','home','dob','contact']):teacher?['name','position','home','workplace','serial','contact','valid']:['name','guardian','home','grade','dob','contact','valid'];
 const title=teacher?['शिक्षक परिचय-पत्र','TEACHER ID CARD'][i]:strip?['विद्यार्थी परिचय-पत्र','STUDENT IDENTITY CARD'][i]:['विद्यार्थी परिचय-पत्र','IDENTITY-CARD'][i];
 const photo=safePicture(person.photo),emblem=hasLogo?'':EMBLEM;
 return '<div class="wallet '+(wide?'across':'upright')+(ne?' nep':'')+(teacher&&!strip?' faculty':'')+'" data-design="'+d.id+'" style="--accent:'+d.accent+'"><div class="wallet-art"><div class="wallet-wave"></div>'+
  '<div class="wallet-logo">'+emblem+'</div><div class="wallet-qr" aria-label="QR code">'+qr+'</div><div class="wallet-seal">'+emblem+'</div>'+
  '<div class="wallet-head">'+line(school.name,'wallet-school')+(strip?line(school.established||school.address):line(school.address)+(teacher&&wide?'':line(school.established??'')))+'</div>'+
  '<div class="wallet-title">'+title+'</div>'+
  (strip?(person.serial?'<div class="eng-number">'+(ne?'परिचय नं. ':'ID No. ')+e(person.serial)+'</div>':'')+(valid?'<div class="eng-valid">'+(ne?'मान्य मिति : ':'Valid up to : ')+e(valid)+'</div>':''):'')+
  '<div class="wallet-lines" style="--rows:'+keys.length+'">'+keys.map(k=>'<div class="wallet-row"><b>'+LABELS[k][i]+'</b><span>:</span><span class="v">'+e(value[k])+'</span></div>').join('')+'</div>'+
  '<div class="wallet-side">'+(photo?'<img class="wallet-face" alt="" src="'+photo+'">':'<div class="wallet-face blank-face">'+(ne?'फोटो':'PHOTO')+'</div>')+
  '<div class="wallet-sign'+(hasSign?' signed':'')+'"></div><div class="wallet-authority">'+(ne?'प्रधानाध्यापक':'Principal')+'</div></div>'+
  '<div class="wallet-foot">'+(strip?line(school.address):'')+line(school.phone??'')+line(school.email??'')+'</div></div></div>';
}
export const nepaliDate=(v,language)=>language==='ne'?toNepaliDigits(v):String(v??'').replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d));
// Logo and signature are written once here, not in every card, so a full class stays light on a phone.
export function idCardCss({logo='',sign=''}={}){
 const L=safePicture(logo),S=safePicture(sign);
 return `.wallet,.wallet *{box-sizing:border-box}
.wallet{position:relative;width:856px;height:540px;background:#fff;color:#101e35;overflow:hidden;font:normal 25px/1.18 Georgia,"Noto Sans Devanagari","Nirmala UI",Mangal,serif;--ink:#102d64;--trim:#e2c346;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.wallet.upright{width:540px;height:856px}
.wallet.nep .wallet-art{font-family:"Noto Sans Devanagari","Kohinoor Devanagari","Nirmala UI",Mangal,sans-serif}
.wallet-art{width:100%;height:100%;position:relative;isolation:isolate;overflow:hidden;box-shadow:inset 0 0 0 3px var(--ink);font-weight:600}
.wallet-art>*{position:absolute}
.wallet-qr{z-index:4;right:18px;top:18px;width:176px;height:176px;padding:3px;background:#fff;border:2px solid #fff;border-radius:8px;box-shadow:0 2px 8px #102d6440;display:grid;place-items:center}.wallet-qr svg{display:block;width:100%;height:100%;shape-rendering:crispEdges}
.wallet-head{right:210px}
.wallet.upright .wallet-qr{right:8px;top:8px;width:160px;height:160px}.wallet.upright .wallet-head{inset:164px 140px auto 15px}
.wallet.st.across .wallet-head{right:210px}
.wallet[data-design=id-10] .wallet-qr{right:18px;top:340px;width:150px;height:150px}
.wallet[data-design=id-10] .wallet-foot{height:145px;bottom:-95px;padding-top:16px}
.wallet[data-design=id-10] .eng-valid{left:160px;width:440px;text-align:left}
.wallet-wave{inset:0 0 auto;height:198px;background:var(--trim);clip-path:polygon(0 0,100% 0,100% 79%,96% 87%,91% 93%,85% 96%,78% 96%,70% 92%,49% 72%,36% 65%,24% 63%,14% 66%,5% 77%,0 88%)}
.wallet-wave:before{content:"";position:absolute;inset:0;background:linear-gradient(115deg,var(--accent),var(--ink));clip-path:inherit;transform:translateY(-6px)}
.wallet-logo{width:137px;height:137px;top:28px;left:29px;background:#fff center/82% no-repeat;border:4px double var(--trim);border-radius:50%;padding:5px;color:var(--accent)}
.wallet-seal{top:215px;left:263px;width:290px;height:290px;opacity:.055;background:center/contain no-repeat;color:var(--accent)}
${L?'.wallet-logo,.wallet-seal{background-image:url('+L+')}':''}
.wallet-head{top:17px;left:178px;right:175px;text-align:center;color:#fff;font:700 .89em/1.32 Arial,"Noto Sans Devanagari","Nirmala UI",Mangal,sans-serif}
.wallet-school{font-size:1.31em;font-weight:800;letter-spacing:-.02em}
.wallet-school{font-size:1.02em;line-height:1.12;max-width:100%;white-space:normal;overflow-wrap:anywhere;text-wrap:balance}
.wallet-head>div:nth-child(2){color:#fff599}
.wallet-head>div:last-child{font-size:.86em;text-align:right;padding-right:10%}
.wallet-title{top:164px;left:36%;padding:7px 30px 6px;background:var(--ink);border-bottom:5px solid #b22e35;border-radius:44px;color:#fff696;font-size:1.38em;font-weight:900;white-space:nowrap;letter-spacing:.012em}
.wallet-lines{left:5%;width:68%;top:235px;bottom:61px;display:flex;flex-direction:column;justify-content:space-evenly;font-size:min(1em,calc(187px / max(7,var(--rows))))}
.wallet-row{display:grid;grid-template-columns:36% 5% 59%;align-items:baseline;border-bottom:1px solid #133c7817;padding-block:1px}
.wallet-row:last-child{border-bottom:0}.wallet-row b{color:var(--ink)}.wallet-row span{min-width:0;overflow-wrap:anywhere}
.wallet-row:first-child .v{font-weight:850;color:var(--accent)}
.wallet-side{right:3.4%;top:222px;width:20%;bottom:51px;text-align:center;display:flex;align-items:center;justify-content:flex-end;flex-direction:column}
.wallet-face{flex:none;width:147px;height:173px;object-fit:cover;object-position:center 30%;border:3px solid #fff;outline:2px solid var(--accent);border-radius:13px;margin-bottom:6px}
.wallet .blank-face{display:grid;place-items:center;border:2px dashed #97abc6;background:#f3f7fc;outline:none;color:#536982;font:600 18px system-ui}
.wallet-sign{flex:none;height:34px;width:130px;background:center/contain no-repeat;mix-blend-mode:multiply}${S?'.wallet-sign.signed{background-image:url('+S+')}':''}
.wallet-authority{width:100%;border-top:2px solid var(--ink);padding-top:4px;font-size:.72em;line-height:1.15;color:var(--ink)}
.wallet-foot{bottom:0;left:0;right:0;min-height:42px;display:flex;justify-content:space-between;background:linear-gradient(110deg,var(--ink),var(--accent));color:#fff;padding:10px 21px;font:700 .72em/1.2 Arial,sans-serif}
.wallet[data-design=id-2]{--ink:#082975;--trim:#efda47}.wallet[data-design=id-4]{--ink:#004d51}.wallet[data-design=id-5]{--ink:#15263d;--trim:#bc935b}.wallet[data-design=id-6]{--ink:#6a1234}.wallet[data-design=id-7]{--ink:#016984}
.wallet.across.faculty .wallet-wave{clip-path:none;height:148px}
.wallet.across.faculty .wallet-head>div:last-child{text-align:center;padding:0}
.wallet.across.faculty .wallet-title{top:153px;left:30%;font-size:1.23em}
.wallet.across.faculty .wallet-lines{top:209px;width:71%;left:3%;bottom:57px}
.wallet.across.faculty .wallet-row{grid-template-columns:27% 4% 69%}
.wallet.across.faculty .wallet-side{top:206px}.wallet.across.faculty .wallet-face{height:175px;width:148px}
.wallet[data-design=id-8] .wallet-art{background:linear-gradient(132deg,#fff 2%,#eaf6ff 62%,#cfeafa);border-radius:23px;box-shadow:inset 0 0 0 3px #6492b8}
.wallet[data-design=id-8] .wallet-wave,.wallet[data-design=id-8] .wallet-seal{display:none}
.wallet[data-design=id-8] .wallet-head,.wallet[data-design=id-8] .wallet-head>div{color:#9d1948}
.wallet[data-design=id-8] .wallet-head{right:210px}
.wallet[data-design=id-8] .wallet-title{background:linear-gradient(105deg,#0a447d,#176bad);color:#fff;border:0;border-left:6px solid #b92048;border-radius:16px}
.wallet[data-design=id-8] .wallet-foot{background:#153d73}
.wallet.upright .wallet-wave{height:238px;clip-path:ellipse(78% 100% at 50% 0)}
.wallet.upright .wallet-logo{left:221px;top:12px;width:98px;height:98px}
.wallet.upright .wallet-head{inset:117px 15px auto;font-size:.78em}
.wallet.upright .wallet-head>div:last-child{text-align:center;padding:0}
.wallet.upright .wallet-title{left:50%;transform:translateX(-50%);top:217px;font-size:1.12em}
.wallet.upright .wallet-seal{left:120px;top:458px}
.wallet.upright .wallet-side{inset:282px 0 auto;width:100%}
.wallet.upright .wallet-face{width:116px;height:138px;margin-bottom:4px}
.wallet.upright .wallet-authority{max-width:290px}
.wallet.upright .wallet-lines{inset:495px 22px 65px;width:auto;font-size:min(.88em,calc(205px / max(8,var(--rows))))}
.wallet.upright .wallet-foot{font-size:.62em}
.wallet[data-design=id-3] .wallet-wave{clip-path:polygon(0 0,100% 0,100% 92%,50% 100%,0 92%)}
.wallet[data-design=id-7] .wallet-face{border-radius:50%}
.wallet[data-design=id-10] .wallet-art{font:600 24px/1.15 Arial,"Noto Sans Devanagari","Nirmala UI",Mangal,sans-serif;--ink:#073d88;box-shadow:inset 0 0 0 1px #c7d3e4}
.wallet[data-design=id-10] .wallet-wave{inset:141px 0 auto;height:55px;background:#eb1522;clip-path:none}.wallet[data-design=id-10] .wallet-wave:before{display:none}
.wallet[data-design=id-10] .wallet-logo{inset:9px auto auto 32px;width:124px;height:124px;border:3px double var(--accent)}
.wallet[data-design=id-10] .wallet-head{inset:14px 241px auto 176px;text-align:left;color:var(--accent);font-weight:900;font-size:1em;line-height:1.15}
.wallet[data-design=id-10] .wallet-school{font-size:1.52em}
.wallet[data-design=id-10] .wallet-head>div:last-child{color:#d41125;text-align:left;font-size:1em;padding:0;margin-top:6px}
.wallet[data-design=id-10] .wallet-title{inset:141px 246px auto 0;transform:none;text-align:center;line-height:55px;background:none;padding:0;color:#fff;border:0;font-size:1.52em}
.wallet[data-design=id-10] .wallet-side{inset:94px 35px auto auto;width:202px;justify-content:start}
.wallet[data-design=id-10] .wallet-face{width:200px;height:230px;border:4px solid var(--accent);outline:none;border-radius:0;margin:0}
.wallet[data-design=id-10] .wallet-authority{border:0;border-top:2px solid var(--ink);color:#111;font-size:.85em}
.wallet .eng-number{right:35px;top:55px;width:202px;text-align:center;white-space:nowrap;font-size:1em;color:#0e2344}
.wallet[data-design=id-10] .wallet-lines{inset:207px auto auto 40px;width:575px;height:170px;font-size:1em}
.wallet[data-design=id-10] .wallet-row{grid-template-columns:27% 5% 68%;border:0}
.wallet[data-design=id-10] .wallet-seal{inset:206px auto auto 219px;width:213px;height:213px;opacity:.08}
.wallet .eng-valid{inset:384px auto auto 40px;width:540px;text-align:center;color:#cf1429;font-size:1.06em}
.wallet[data-design=id-10] .wallet-foot{inset:auto -13% -95px;height:210px;padding:35px 12% 0;justify-content:center;align-content:flex-start;flex-wrap:wrap;gap:4px 18px;background:var(--accent);border-top:8px solid #df172b;box-shadow:inset 0 5px #fff;border-radius:50% 50% 0 0/20% 20% 0 0;font-size:.9em}
.wallet[data-design=id-10] .wallet-foot>div:first-child{width:100%;text-align:center;font-size:1.16em}`+STAFF_CARD_CSS+`\n/* Keep the school heading completely outside the QR-code footprint. */\n.wallet:not([data-design=id-10]) .wallet-head{right:210px}\n.wallet.upright:not([data-design=id-10]) .wallet-head{right:176px}\n.wallet.st.upright:not([data-design=id-10]) .wallet-head{right:176px}`;
}
// Sheets: A4 with 10 across or 9 upright cards, or one card per page for a PVC card printer.
export function idCardPages(cards,{upright=false,paper='a4'}={}){
 const per=paper==='pvc'?1:upright?9:10,pages=[];
 for(let i=0;i<cards.length;i+=per)pages.push('<div class="page '+(paper==='pvc'?'pvc ':'')+(upright?'tall':'wide')+'">'+cards.slice(i,i+per).map(c=>'<div class="slot">'+c+'</div>').join('')+'</div>');
 return pages.join('');
}
// contain:strict keeps a printed card whole: without it the unscaled height is cut at the page edge.
export const PAGE_CSS=`.page{box-sizing:border-box;width:210mm;height:296.5mm;background:#fff;display:grid;overflow:hidden;break-after:page}.page:last-child{break-after:auto}
.page.wide{grid-template-columns:repeat(2,85.6mm);grid-auto-rows:54mm;gap:3.5mm 4mm;padding:6.2mm 17.4mm}.page.tall{grid-template-columns:repeat(3,54mm);grid-auto-rows:85.6mm;gap:5mm 6mm;padding:14.8mm 18mm}
.page.pvc.wide{width:85.6mm;height:53.9mm;padding:0;display:block}.page.pvc.tall{width:54mm;height:85.5mm;padding:0;display:block}
.slot{contain:strict;break-inside:avoid;position:relative;overflow:hidden;width:85.6mm;height:54mm}.tall .slot{width:54mm;height:85.6mm}.slot>.wallet{position:absolute;left:0;top:0;transform-origin:0 0;transform:scale(.377952756)}`;
export const pageRule=({upright=false,paper='a4',landscape=false}={})=>'@page{margin:0;size:'+(paper==='pvc'?(upright?'54mm 85.6mm':'85.6mm 54mm'):landscape?'A4 landscape':'A4 portrait')+'}';
// Long school names, addresses and rows shrink to their box; nothing is cut off.
export function fitCards(root){
 const px=el=>parseFloat(root.ownerDocument.defaultView.getComputedStyle(el).fontSize);
 for(const el of root.querySelectorAll('.wallet-head>div,.eng-number,.st-name,.st-role,.wallet-foot>div')){
  if(!el.textContent)continue;const first=px(el);let size=first;el.style.whiteSpace='nowrap';
  while(el.scrollWidth>el.clientWidth+1&&size>first*.76)el.style.fontSize=(size-=1)+'px';
  if(el.scrollWidth>el.clientWidth+1)el.style.whiteSpace='normal';
 }
 for(const el of root.querySelectorAll('.wallet-lines')){
  const first=px(el);let size=first;const height=()=>[...el.children].reduce((n,r)=>n+r.offsetHeight,0);
  while(height()>el.clientHeight&&size>first*.5)el.style.fontSize=(size-=1)+'px';
 }
}
