// Eight more teacher card designs, drawn for this portal. The layouts follow what teacher cards commonly use
// (round photo, name band, two-colour diagonal, waves, side bar, corner wedges, flag stripes); no template artwork is copied.
import {escapeHtml as e,safePicture,EMBLEM} from './card-parts.mjs';
export const STAFF_CARD_DESIGNS=Object.freeze([
 {id:'staff-1',name:'गोलो फोटो · नीलो कुना',accent:'#0b5cad',upright:true},
 {id:'staff-2',name:'हरियो नाम पट्टी',accent:'#15803d',upright:true},
 {id:'staff-3',name:'दुई रङ छड्के',accent:'#0f766e',upright:true},
 {id:'staff-4',name:'सुन्तला लहर',accent:'#d9480f',upright:true},
 {id:'staff-5',name:'ठाडो पट्टी (TEACHER)',accent:'#6d28d9',upright:true},
 {id:'staff-6',name:'देब्रे रङ्गीन भाग',accent:'#0e4c92'},
 {id:'staff-7',name:'झण्डा रङ · सरकारी शैली',accent:'#c8102e'},
 {id:'staff-8',name:'गाढा · सुनौलो धर्का',accent:'#111827'}
].map(d=>Object.freeze({...d,staff:true})));
export function staffCardHtml({design:d,person,school,valid,ne,hasLogo,hasSign,qr=''}){
 const row=(ner,en,v)=>'<div class="wallet-row"><b>'+(ne?ner:en)+'</b><span>:</span><span class="v">'+e(v)+'</span></div>';
 const photo=safePicture(person.photo),emblem=hasLogo?'':EMBLEM;
 return '<div class="wallet st '+(d.upright?'upright':'across')+(ne?' nep':'')+'" data-design="'+d.id+'" style="--accent:'+d.accent+'"><div class="wallet-art"><div class="st-a"></div><div class="st-b"></div>'+
  '<div class="wallet-logo">'+emblem+'</div><div class="wallet-qr" aria-label="QR code">'+(qr||'')+'</div><div class="wallet-head"><div class="wallet-school">'+e(school.name)+'</div><div>'+e(school.address)+'</div><div>'+e([school.phone,school.email].filter(Boolean).join(' · '))+'</div></div>'+
  (photo?'<img class="wallet-face" alt="" src="'+photo+'">':'<div class="wallet-face blank-face">'+(ne?'फोटो':'PHOTO')+'</div>')+
  '<div class="st-who"><div class="st-name">'+e(person.name)+'</div><div class="st-role">'+e(person.position)+'</div></div>'+
  '<div class="wallet-lines" style="--rows:5">'+row('परिचय नं.','ID No.',person.serial)+(person.subject?row('विषय','Subject',person.subject):'')+row('ठेगाना','Address',person.home)+row('सम्पर्क नं.','Contact No.',person.contact)+row('मान्य मिति','Valid Date',valid)+'</div>'+
  '<div class="wallet-side"><div class="wallet-sign'+(hasSign?' signed':'')+'"></div><div class="wallet-authority">'+(ne?'प्रधानाध्यापक':'Principal')+'</div></div>'+
  '<div class="st-title">'+(ne?'शिक्षक परिचय-पत्र':'TEACHER ID CARD')+'</div></div></div>';
}
export const STAFF_CARD_CSS=`.wallet.st{--ink:#12263f}.wallet.st .wallet-art{font-family:Arial,"Noto Sans Devanagari","Nirmala UI",Mangal,sans-serif;box-shadow:inset 0 0 0 2px #c7d3e4;background:#fff}
.st .wallet-head{color:var(--ink)}.wallet.st .wallet-head>div{text-align:center;padding:0;font-size:1em;color:inherit;font-weight:600}.wallet.st .wallet-head>.wallet-school{font-size:1.36em;font-weight:800}
.wallet.st .wallet-head>.wallet-school{font-size:1.04em;line-height:1.12;max-width:100%;white-space:normal;overflow-wrap:anywhere;text-wrap:balance}.wallet.st .wallet-head>div:last-child{font-size:.86em}
.st .st-who{text-align:center}.st .st-name{font-size:1.34em;font-weight:800;line-height:1.25;color:var(--accent)}.st .st-role{font-size:.95em;line-height:1.3;color:var(--ink)}
.st .st-title{left:0;right:0;bottom:0;height:46px;line-height:46px;text-align:center;background:var(--accent);color:#fff;font-weight:800;font-size:1em;letter-spacing:.03em}
.wallet.st .wallet-row:first-child .v{color:inherit;font-weight:600}.st .wallet-seal{display:none}
.wallet.st.upright .wallet-logo{left:224px;top:18px;width:92px;height:92px}.wallet.st.upright .wallet-head{inset:114px 34px auto;font-size:.76em}
.wallet.st.upright .wallet-face{left:177px;top:214px;width:186px;height:196px;margin:0}.wallet.st.upright .st-who{left:28px;right:28px;top:420px}
.wallet.st.upright .wallet-lines{inset:506px 40px 126px;font-size:.88em}.wallet.st.upright .wallet-row{grid-template-columns:32% 5% 63%}
.wallet.st.upright .wallet-side{inset:auto 150px 54px;width:auto;height:66px}.wallet.st .wallet-authority{color:var(--ink)}
.st[data-design=staff-1] .st-a{inset:0;background:var(--accent);clip-path:polygon(0 0,38% 0,0 15%)}.st[data-design=staff-1] .st-b{inset:0;background:repeating-linear-gradient(135deg,#0a3a70 0 14px,#0b5cad 14px 20px);clip-path:polygon(100% 76%,100% 100%,64% 100%)}
.wallet.st[data-design=staff-1] .wallet-face{width:196px;left:172px;border-radius:50%;outline-width:5px}
.st[data-design=staff-2] .st-a{inset:0 0 auto;height:12px;background:var(--accent)}.st[data-design=staff-2] .st-b{inset:410px 0 auto;height:56px;background:var(--accent)}.wallet.st[data-design=staff-2] .wallet-face{border-radius:0;outline:0;border:3px solid var(--accent);border-bottom:0}.st[data-design=staff-2] .st-name{color:#fff;line-height:44px}.wallet.st[data-design=staff-2] .st-who{top:415px}.st[data-design=staff-2] .st-role{margin-top:9px;font-weight:800}.wallet.st[data-design=staff-2] .wallet-lines{top:514px}
.st[data-design=staff-3] .st-a{inset:0 0 auto;height:420px;background:linear-gradient(120deg,#f2b705,#f7ce46);clip-path:polygon(0 0,100% 0,100% 62%,0 100%)}.st[data-design=staff-3] .st-b{inset:0 0 auto;height:432px;background:var(--accent);clip-path:polygon(0 97%,100% 60%,100% 64%,0 100%)}.wallet.st[data-design=staff-3] .wallet-face{width:196px;left:172px;border-radius:50%;border-width:7px;outline-width:4px}
.st[data-design=staff-4] .st-a{inset:0 0 auto;height:140px;background:linear-gradient(110deg,#d9480f,#f59f00);clip-path:ellipse(72% 78% at 88% 0)}.st[data-design=staff-4] .st-b{inset:auto 0 0;height:190px;background:linear-gradient(110deg,#f59f00,#d9480f);opacity:.22;clip-path:ellipse(70% 82% at 8% 100%)}.wallet.st[data-design=staff-4] .wallet-face{border-radius:34px}
.st[data-design=staff-5] .st-a{inset:0 auto 0 0;width:74px;background:linear-gradient(180deg,#6d28d9,#db2777)}.wallet.st[data-design=staff-5] .st-title{left:0;right:auto;top:0;bottom:0;width:74px;height:auto;line-height:74px;writing-mode:vertical-rl;transform:rotate(180deg);background:none;font-size:1.5em;letter-spacing:.08em}.wallet.st[data-design=staff-5] .wallet-logo{left:261px}.wallet.st[data-design=staff-5] .wallet-head{left:86px;right:12px}.wallet.st[data-design=staff-5] .wallet-face{left:214px;border-radius:22px}.wallet.st[data-design=staff-5] .st-who{left:86px;right:12px}.wallet.st[data-design=staff-5] .wallet-lines{left:100px;right:24px;bottom:104px}.wallet.st[data-design=staff-5] .wallet-side{left:200px;right:110px;bottom:24px}
.wallet.st.across .wallet-logo{left:24px;top:18px;width:104px;height:104px}.wallet.st.across .wallet-head{left:140px;right:20px;top:18px;font-size:.88em}.wallet.st.across .wallet-lines{left:270px;right:24px;width:auto;top:262px;bottom:118px;font-size:.9em}.wallet.st.across .wallet-row{grid-template-columns:27% 4% 69%}.wallet.st.across .wallet-face{left:40px;top:160px;width:186px;height:222px;margin:0}.wallet.st.across .st-who{left:270px;right:24px;top:172px;text-align:left}.wallet.st.across .wallet-side{right:30px;left:auto;top:auto;bottom:52px;width:200px;height:64px}
.st[data-design=staff-6] .st-a{inset:0 auto 0 0;width:262px;background:linear-gradient(160deg,#0e4c92,#0a2f5c)}.st[data-design=staff-6] .st-b{inset:0 auto 0 262px;width:8px;background:#e2c346}.wallet.st.across[data-design=staff-6] .wallet-logo{left:79px;top:22px}.wallet.st.across[data-design=staff-6] .wallet-head{left:284px}.wallet.st.across[data-design=staff-6] .wallet-face{left:38px;top:148px}.wallet.st.across[data-design=staff-6] .st-title{right:auto;width:262px;bottom:46px;background:none}.wallet.st.across[data-design=staff-6] .st-who,.wallet.st.across[data-design=staff-6] .wallet-lines{left:298px}.wallet.st.across[data-design=staff-6] .st-who{top:158px}.wallet.st.across[data-design=staff-6] .wallet-lines{top:246px;bottom:96px}.wallet.st.across[data-design=staff-6] .wallet-side{bottom:22px}
.st[data-design=staff-7] .st-a{inset:0 0 auto;height:14px;background:linear-gradient(#c8102e 0 60%,#003893 60%)}.st[data-design=staff-7] .st-b{inset:134px 24px auto;height:3px;background:#003893}.wallet.st[data-design=staff-7] .wallet-head{color:#c8102e;right:140px;top:26px}.wallet.st.across[data-design=staff-7] .wallet-logo{top:24px}.wallet.st.across[data-design=staff-7] .wallet-face{left:auto;right:36px;top:152px;width:164px;height:194px;border-radius:0;outline-width:2px}.wallet.st.across[data-design=staff-7] .st-who{left:36px;right:230px;top:150px}.wallet.st.across[data-design=staff-7] .wallet-lines{left:36px;right:230px;top:240px;bottom:64px}.wallet.st.across[data-design=staff-7] .wallet-row{grid-template-columns:27% 4% 69%}.wallet.st.across[data-design=staff-7] .wallet-side{right:26px;width:184px}.st[data-design=staff-7] .st-title{background:#003893;border-top:5px solid #c8102e;line-height:41px}
.st[data-design=staff-8] .st-a{inset:0;background:linear-gradient(120deg,#111827,#1f3a5f);clip-path:polygon(0 0,100% 0,100% 24%,30% 30%,30% 100%,0 100%)}.st[data-design=staff-8] .st-b{inset:0;background:#d4a72c;clip-path:polygon(100% 24%,100% 25.8%,31% 31.6%,31% 100%,30% 100%,30% 30%)}.wallet.st[data-design=staff-8] .wallet-head{color:#fff}.wallet.st[data-design=staff-8] .wallet-head>div:nth-child(2){color:#f7d774}.wallet.st.across[data-design=staff-8] .wallet-face{left:34px;top:176px;border-radius:50%;width:190px;height:204px;outline-color:#d4a72c}.wallet.st.across[data-design=staff-8] .st-who{left:290px;top:180px}.wallet.st.across[data-design=staff-8] .wallet-lines{left:290px;top:268px;bottom:92px}.wallet.st.across[data-design=staff-8] .wallet-side{bottom:18px}.wallet.st.across[data-design=staff-8] .st-title{right:auto;width:257px;bottom:70px;background:none;color:#f7d774}
.wallet.st.across .wallet-head{right:210px}
.wallet.st.across[data-design=staff-6] .wallet-head{right:210px}
.wallet.st[data-design=staff-7] .wallet-head{right:210px}
.wallet.st.upright .wallet-head{inset:164px 140px auto 34px}
.wallet.st.upright[data-design=staff-5] .wallet-head{right:175px}
/* Reserve a clear right-hand column for the QR code on every teacher layout. */
.wallet.st .wallet-head{right:210px}
.wallet.st.upright .wallet-head{right:176px}`;
