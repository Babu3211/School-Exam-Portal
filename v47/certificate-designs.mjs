// Transfer and character certificates: wording, eight designs and the printable page.
// Pure text and drawing. Nothing is read or saved here, and a missing fact stays a dotted
// blank for the school to write by hand; it is never guessed.
import {nepaliDigits} from './school-settings-profile.mjs';
import {safeImage,LOGO_LIMIT} from './school-branding.mjs';

export const CERTIFICATE_KINDS=Object.freeze({
 transfer:{ne:'स्थानान्तरण प्रमाणपत्र',en:'Transfer Certificate'},
 character:{ne:'चारित्रिक प्रमाणपत्र',en:'Character Certificate'},
 both:{ne:'स्थानान्तरण तथा चारित्रिक प्रमाणपत्र',en:'Transfer & Character Certificate'}
});
export const CONDUCTS=Object.freeze({
 excellent:{ne:'अति उत्तम',en:'excellent'},good:{ne:'राम्रो',en:'good'},satisfactory:{ne:'सन्तोषजनक',en:'satisfactory'}
});
export const CERTIFICATE_DESIGNS=Object.freeze([
 {id:'classic',name:'शास्त्रीय नीलो',page:'landscape'},
 {id:'gold',name:'राजसी सुनौलो',page:'landscape'},
 {id:'modern',name:'आधुनिक',page:'landscape'},
 {id:'wave',name:'हरियो लहर',page:'landscape'},
 {id:'simple',name:'सादा (मसी कम लाग्ने)',page:'landscape'},
 {id:'letter',name:'कार्यालय पत्र',page:'portrait'},
 {id:'dhaka',name:'ढाका बुट्टा',page:'portrait'},
 {id:'table',name:'विवरण तालिका',page:'portrait',table:true}
]);
const SIZE={landscape:[297,210],portrait:[210,297]};
export const certificateDesign=id=>CERTIFICATE_DESIGNS.find(d=>d.id===id)??CERTIFICATE_DESIGNS[0];
export const designSize=id=>SIZE[certificateDesign(id).page];

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text=v=>typeof v==='string'||typeof v==='number'?String(v).trim().replace(/\s+/g,' '):'';

// The record keeps gender in several spellings. Anything else stays unknown and prints both forms.
export function genderKey(value){
 const g=text(value).toLowerCase();
 if(['male','m','boy','पुरुष','छात्र','केटा'].includes(g))return 'm';
 if(['female','f','girl','महिला','छात्रा','केटी','स्त्री'].includes(g))return 'f';
 return '';
}

export function certificateWording({kind,lang,data}){
 if(!Object.hasOwn(CERTIFICATE_KINDS,kind)||!['ne','en'].includes(lang))throw Error('Unknown certificate');
 const ne=lang==='ne',num=v=>ne?nepaliDigits(text(v)):text(v),d=data??{},g=genderKey(d.gender);
 const fill=(v,size='m')=>v?'<b class="v">'+esc(v)+'</b>':'<b class="v blank '+size+'"></b>';
 const pick=(m,f,both)=>g==='m'?m:g==='f'?f:both;
 const name=text(d.name),father=text(d.father),mother=text(d.mother),address=num(d.address),klass=num(d.className);
 const from=num(d.from),to=num(d.to),year=num(d.year),gpa=num(d.gpa),reason=text(d.reason),passed=d.status==='passed';
 const conduct=CONDUCTS[d.conduct]?.[lang]??'';
 const dobText=[num(d.dob)&&(ne?'वि.सं. '+num(d.dob):num(d.dob)+' B.S.'),num(d.dobAD)&&(ne?'ई.सं. '+num(d.dobAD):num(d.dobAD)+' A.D.')].filter(Boolean);
 const dob=dobText.length===2?dobText[0]+' ('+dobText[1]+')':dobText[0]??'';
 const transfer=kind!=='character',character=kind!=='transfer';
 const paragraphs=[];
 if(ne){
  const parents=father&&mother?'श्री '+fill(father)+' तथा श्रीमती '+fill(mother):!father&&mother?'श्रीमती '+fill(mother):'श्री '+fill(father,'l');
  const span=from||to?' मिति '+fill(from,'s')+' देखि '+fill(to,'s')+' सम्म':'';
  paragraphs.push(fill(address,'l')+' निवासी '+parents+pick(' का छोरा ',' की छोरी ',' का/की छोरा/छोरी ')+fill(name,'l')+' ले यस विद्यालयमा'+span+(year?' शैक्षिक सत्र '+fill(year,'s')+' मा':'')+' कक्षा '+fill(klass,'s')+(passed?' उत्तीर्ण':' मा अध्ययन')+' गरेको व्यहोरा प्रमाणित गरिन्छ।');
  paragraphs.push('विद्यालयको अभिलेखअनुसार निजको जन्ममिति '+fill(dob,'l')+' रहेको छ।'+(gpa?' निजले '+fill(gpa)+' GPA प्राप्त गरेको छ।':''));
  const last=[];
  if(character)last.push('विद्यालयमा अध्ययन गर्दाको अवधिमा निजको चालचलन '+fill(conduct,'s')+' रहेको छ।');
  if(transfer)last.push((reason?'कारण: '+fill(reason)+'। ':'')+'निजलाई अन्य विद्यालयमा अध्ययन गर्न यो स्थानान्तरण प्रमाणपत्र प्रदान गरिएको छ।');
  last.push('निजको उज्ज्वल भविष्यको कामना गर्दछौँ।');paragraphs.push(last.join(' '));
 }else{
  const child=pick('son','daughter','son/daughter'),he=pick('He','She','He/She'),his=pick('his','her','his/her');
  const parents=father&&mother?'Mr. '+fill(father)+' and Mrs. '+fill(mother):!father&&mother?'Mrs. '+fill(mother):'Mr. '+fill(father,'l');
  const span=from||to?' from '+fill(from,'s')+' to '+fill(to,'s')+' (B.S.)':'';
  paragraphs.push('This is to certify that '+fill(name,'l')+', '+child+' of '+parents+', an inhabitant of '+fill(address,'l')+', was a bona fide student of this school'+span+' and '+(passed?'passed':'studied in')+' Class '+fill(klass,'s')+(year?' in the academic year '+fill(year,'s'):'')+'.');
  paragraphs.push('According to the school record, '+his+' date of birth is '+fill(dob,'l')+'.'+(gpa?' '+he+' obtained a GPA of '+fill(gpa)+'.':''));
  const last=[];
  if(character)last.push('During '+his+' stay at this school, '+his+' conduct was '+fill(conduct,'s')+'.');
  if(transfer)last.push((reason?'Reason for leaving: '+fill(reason)+'. ':'')+'This transfer certificate is issued for '+his+' further study at another school.');
  last.push('We wish '+pick('him','her','him/her')+' every success in life.');paragraphs.push(last.join(' '));
 }
 const L=(a,b)=>ne?a:b;
 const rows=[
  [L('विद्यार्थीको नाम','Name of student'),name],[L('बाबुको नाम',"Father's name"),father],[L('आमाको नाम',"Mother's name"),mother],
  [L('ठेगाना','Address'),address],[L('जन्ममिति','Date of birth'),dob],[L(passed?'उत्तीर्ण कक्षा':'अध्ययन गरेको कक्षा',passed?'Class passed':'Class studied'),klass],
  [L('शैक्षिक सत्र','Academic year'),year],[L('अध्ययन अवधि','Period of study'),from||to?(ne?(from||'……')+' देखि '+(to||'……')+' सम्म':(from||'……')+' to '+(to||'……')):''],
  ...(gpa?[[L('प्राप्त GPA','GPA obtained'),gpa]]:[]),
  ...(character?[[L('चालचलन','Conduct'),conduct]]:[]),...(transfer?[[L('विद्यालय छोड्नुको कारण','Reason for leaving'),reason]]:[])
 ];
 const ids=[[L('IEMIS नं.','IEMIS No.'),num(d.iemis)],[L('रोल नं.','Roll No.'),num(d.roll)],[L('सिम्बोल नं.','Symbol No.'),num(d.symbol)],[L('भर्ना नं.','Admission No.'),num(d.admission)]].filter(x=>x[1]);
 return {title:CERTIFICATE_KINDS[kind][lang],paragraphs,rows,ids,
  intro:L('यस विद्यालयको अभिलेखअनुसार निम्न विवरण भएको विद्यार्थीलाई यो प्रमाणपत्र प्रदान गरिएको छ।','This certificate is issued to the student named below, according to the record of this school.'),
  number:[L('प्रमाणपत्र नं.','Certificate No.'),num(d.number)],issued:[L('मिति','Date'),num(d.issueDate)&&num(d.issueDate)+(ne?'':' B.S.')],
  signs:[L('तयार गर्ने','Prepared by'),L('विद्यालयको छाप','School seal'),L('प्रधानाध्यापक','Principal')],principal:text(d.principal)};
}

// ---------- drawing ----------
const COLORS={ // main, accent, paper
 classic:['#123f82','#c9a24b','#fbfdff'],gold:['#7a1f2b','#b98a2c','#fffaf0'],modern:['#14304f','#d6a02c','#ffffff'],wave:['#0f5d46','#6aa889','#fafffc'],
 simple:['#222222','#777777','#ffffff'],letter:['#1a4a8a','#c0272d','#ffffff'],dhaka:['#8e1b2f','#1d2a4d','#fffdfb'],table:['#0b5f6e','#d9822b','#ffffff']};
const attrs=o=>Object.entries(o).map(([k,v])=>' '+k+'="'+v+'"').join('');
const tag=(n,o,inner='')=>'<'+n+attrs(o)+'>'+inner+'</'+n+'>';
const box=(x,W,H,o)=>tag('rect',{x,y:x,width:W-2*x,height:H-2*x,fill:'none',...o});
const corners=(W,H,at,inner)=>[[at,at,1,1],[W-at,at,-1,1],[at,H-at,1,-1],[W-at,H-at,-1,-1]].map(([x,y,a,b])=>'<g transform="translate('+x+' '+y+') scale('+a+' '+b+')">'+inner+'</g>').join('');
function wavePath(W,H,at,amp,step,phase){
 const side=(x0,y0,x1,y1)=>{const len=Math.hypot(x1-x0,y1-y0),n=Math.round(len/step)*8,ux=(x1-x0)/len,uy=(y1-y0)/len;let p='';
  for(let i=0;i<=n;i++){const t=i/n,a=amp*Math.sin(t*Math.round(len/step)*2*Math.PI+phase);p+=(i?'L':'M')+(x0+(x1-x0)*t-uy*a).toFixed(2)+' '+(y0+(y1-y0)*t+ux*a).toFixed(2)}return p};
 return side(at,at,W-at,at)+side(W-at,at,W-at,H-at)+side(W-at,H-at,at,H-at)+side(at,H-at,at,at);
}
function frame(id,W,H){
 const [a,b]=COLORS[id];
 if(id==='classic'){
  const leaf='<path d="M0 26C1 11 11 1 26 0C18 5 13 7 9 9C7 13 5 18 0 26Z" fill="'+a+'"/><path d="M4 34C5 25 8 19 14 14C19 8 25 5 34 4C27 9 24 14 18 18C14 24 9 27 4 34Z" fill="none" stroke="'+b+'" stroke-width=".7"/><circle cx="12" cy="12" r="2" fill="'+b+'"/>';
  return box(6,W,H,{stroke:a,'stroke-width':2.2})+box(8.6,W,H,{stroke:b,'stroke-width':.6})+box(10.4,W,H,{stroke:a,'stroke-width':.35})+corners(W,H,11.4,'<g transform="scale(.5)">'+leaf+'</g>');
 }
 if(id==='gold'){
  const grad='<defs><linearGradient id="certGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8f6416"/><stop offset=".25" stop-color="#e9cf86"/><stop offset=".5" stop-color="#a87a20"/><stop offset=".75" stop-color="#f0dc9c"/><stop offset="1" stop-color="#8f6416"/></linearGradient></defs>';
  let beads='';const nx=Math.round((W-24)/6),ny=Math.round((H-24)/6);
  for(let i=0;i<=nx;i++)for(const y of [9,H-9])beads+='<circle cx="'+(12+i*(W-24)/nx).toFixed(2)+'" cy="'+y+'" r="1"/>';
  for(let i=0;i<=ny;i++)for(const x of [9,W-9])beads+='<circle cx="'+x+'" cy="'+(12+i*(H-24)/ny).toFixed(2)+'" r="1"/>';
  const knot='<path d="M0 0H20L0 20Z" fill="url(#certGold)"/><path d="M3 24C10 22 22 10 24 3" fill="none" stroke="'+a+'" stroke-width=".8"/><path d="M3 29C13 26 26 13 29 3" fill="none" stroke="'+b+'" stroke-width=".5"/>';
  return grad+box(9,W,H,{stroke:'url(#certGold)','stroke-width':6})+'<g fill="'+a+'">'+beads+'</g>'+box(13.4,W,H,{stroke:a,'stroke-width':.6})+corners(W,H,13.4,'<g transform="scale(.55)">'+knot+'</g>');
 }
 if(id==='modern')return '<path d="M0 0H78L0 58Z" fill="'+a+'"/><path d="M82 0H90L0 67V61Z" fill="'+b+'"/><path d="M'+W+' '+H+'H'+(W-78)+'L'+W+' '+(H-58)+'Z" fill="'+a+'"/><path d="M'+(W-82)+' '+H+'H'+(W-90)+'L'+W+' '+(H-67)+'V'+(H-61)+'Z" fill="'+b+'"/><path d="M'+W+' 0V24L'+(W-32)+' 0Z" fill="'+a+'" opacity=".14"/><path d="M0 '+H+'V'+(H-24)+'L32 '+H+'Z" fill="'+a+'" opacity=".14"/>'+box(7,W,H,{stroke:b,'stroke-width':.5});
 if(id==='wave'){
  let p='';for(let i=0;i<6;i++)p+='<path d="'+wavePath(W,H,10,2.8,11,i*Math.PI/3)+'" stroke="'+(i%2?b:a)+'"/>';
  return '<g fill="none" stroke-width=".32">'+p+'</g>'+box(5.6,W,H,{stroke:a,'stroke-width':1})+box(14.4,W,H,{stroke:a,'stroke-width':.6})+corners(W,H,10,'<circle r="5.6" fill="#fff" stroke="'+a+'" stroke-width=".8"/><circle r="3.4" fill="'+a+'"/><circle r="1.3" fill="#fff"/>');
 }
 if(id==='simple')return box(8,W,H,{stroke:a,'stroke-width':.8})+box(10,W,H,{stroke:b,'stroke-width':.25});
 if(id==='letter')return '<rect width="'+W+'" height="5" fill="'+a+'"/><rect y="5" width="'+W+'" height="1.6" fill="'+b+'"/><rect y="'+(H-5)+'" width="'+W+'" height="5" fill="'+a+'"/><rect y="'+(H-6.6)+'" width="'+W+'" height="1.6" fill="'+b+'"/>';
 if(id==='dhaka'){
  // Stepped diamonds of Dhaka cloth, on all four sides.
  const s=12,cell=(x,y,i)=>{const c=i%2?b:a,o=i%2?a:'#d9902f';const steps=(k,f)=>{const u=s*k/2,q=u/3;
    const d='M'+[[-q,-u],[q,-u],[q,-2*q],[2*q,-2*q],[2*q,-q],[u,-q],[u,q],[2*q,q],[2*q,2*q],[q,2*q],[q,u],[-q,u],[-q,2*q],[-2*q,2*q],[-2*q,q],[-u,q],[-u,-q],[-2*q,-q],[-2*q,-2*q],[-q,-2*q]].map(p=>p.map(n=>n.toFixed(2)).join(' ')).join('L')+'Z';return '<path d="'+d+'" fill="'+f+'"/>'};
   return '<g transform="translate('+x.toFixed(2)+' '+y.toFixed(2)+')">'+steps(.94,c)+steps(.6,'#fff')+steps(.36,o)+'</g>'};
  let out='';const nx=Math.round((W-8)/s),ny=Math.round((H-8)/s),dx=(W-8)/nx,dy=(H-8)/ny;
  for(let i=0;i<nx;i++)for(const [k,y] of [4+dy/2,H-4-dy/2].entries())out+=cell(4+dx*(i+.5),y,i+k*(ny-1));
  for(let i=1;i<ny-1;i++)for(const [k,x] of [4+dx/2,W-4-dx/2].entries())out+=cell(x,4+dy*(i+.5),i+k*(nx-1));
  return box(3,W,H,{stroke:a,'stroke-width':.8})+out+box(17.4,W,H,{stroke:a,'stroke-width':.8})+box(19,W,H,{stroke:b,'stroke-width':.3});
 }
 return '<rect width="'+W+'" height="46" fill="'+a+'"/><path d="M0 46H'+W+'V49H0Z" fill="'+b+'"/><rect y="'+(H-8)+'" width="'+W+'" height="8" fill="'+a+'"/>';
}

const INNER={classic:'17mm 26mm 14mm',gold:'20mm 29mm 17mm',modern:'14mm 30mm 13mm',wave:'19mm 27mm 17mm',simple:'16mm 24mm 13mm',letter:'14mm 20mm 14mm',dhaka:'24mm 26mm 23mm',table:'7mm 17mm 14mm'};
const FACE='Georgia,"Times New Roman","Noto Serif Devanagari","Kokila","Nirmala UI","Mangal","Noto Sans Devanagari",serif';
export const CERTIFICATE_CSS=`
.cert{position:relative;box-sizing:border-box;overflow:hidden;color:#1c2430;font-family:${FACE};font-size:var(--fs);line-height:1.75;background:var(--paper);-webkit-print-color-adjust:exact;print-color-adjust:exact}
.cert *{box-sizing:border-box}.cert p,.cert h1,.cert h2{margin:0}
.cert .art{position:absolute;inset:0;width:100%;height:100%}
.cert .mark{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3mm;opacity:.1;padding:18mm 30mm 0;text-align:center;color:var(--a);font-weight:700;font-size:25pt;line-height:1.3}
.cert .mark img{height:88mm;max-width:110mm;object-fit:contain}
.cert .inner{position:absolute;inset:0;display:flex;flex-direction:column;padding:var(--pad)}
.cert .head{display:grid;grid-template-columns:27mm 1fr 27mm;align-items:center;text-align:center;gap:3mm}
.cert .head img{width:26mm;height:26mm;object-fit:contain}.cert .head>div{grid-column:2}
.cert h1{font-size:25pt;line-height:1.3;color:var(--a);overflow-wrap:anywhere}.cert .sub{font-size:11.5pt;line-height:1.5}
.cert .meta{display:flex;justify-content:space-between;gap:6mm;font-size:11.5pt;margin-top:3mm}
.cert h2{align-self:center;text-align:center;font-size:23pt;line-height:1.4;color:var(--a);margin:3mm 0 4mm;padding:0 8mm}
.cert .body{flex:1;display:flex;flex-direction:column;justify-content:center;gap:2.5mm;text-align:justify}
.cert .v{font-weight:700;border-bottom:.3mm dotted #444;padding:0 1mm}
.cert .v.blank{display:inline-block;height:1em;min-width:45mm}.cert .v.blank.s{min-width:24mm}.cert .v.blank.l{min-width:62mm}
.cert p:has(.blank){text-align:left}
.cert .ids{display:flex;flex-wrap:wrap;gap:1mm 8mm;font-size:11pt;margin-top:2mm}
.cert .signs{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12mm;margin-top:13mm;text-align:center;font-size:11.5pt;line-height:1.5}
.cert .signs>div{border-top:.35mm solid #333;padding-top:1mm}.cert .signs>div.seal{border-color:transparent;color:#777}
.cert table{width:100%;border-collapse:collapse;margin-top:3mm;text-align:left}.cert th,.cert td{border:.25mm solid #8fb3ba;padding:1.6mm 3mm;vertical-align:top;font-size:1em;line-height:1.5;background:none;color:inherit;overflow-wrap:anywhere}
.cert th{width:38%;font-weight:400;color:var(--a);background:#0b5f6e14}.cert td{font-weight:700}
.cert-classic h2{border-top:.4mm solid var(--b);border-bottom:.4mm solid var(--b)}
.cert-gold h2{background:var(--a);color:#fff;border:.6mm solid var(--b);outline:.3mm solid var(--a);outline-offset:.8mm;border-radius:20mm;padding:.5mm 12mm}
.cert-gold h1{letter-spacing:.2pt}
.cert-modern .head{grid-template-columns:1fr 28mm;text-align:right;padding-left:42mm}.cert-modern .head>div{grid-column:auto}.cert-modern .head img{order:2;justify-self:end}.cert-modern .head.nologo{grid-template-columns:1fr}
.cert-modern h2{border-bottom:1mm solid var(--b);padding:0 3mm}.cert-modern .meta{padding-left:30mm}.cert-modern .signs{padding-right:52mm}
.cert-wave h2{background:var(--a);color:#fff;padding:.5mm 14mm;clip-path:polygon(0 0,100% 0,calc(100% - 5mm) 50%,100% 100%,0 100%,5mm 50%)}
.cert-simple h2{text-decoration:underline;text-decoration-thickness:.3mm;text-underline-offset:2mm}
.cert-letter .head{border-bottom:.6mm solid var(--a);padding-bottom:4mm}.cert-letter h2{color:var(--b);margin:12mm 0 8mm;border-bottom:.5mm solid var(--b)}
.cert-letter .body{justify-content:flex-start;gap:6mm;line-height:2}.cert-letter .signs,.cert-dhaka .signs{margin-top:26mm}
.cert-dhaka .head{grid-template-columns:1fr;justify-items:center}.cert-dhaka .head>div{grid-column:1}.cert-dhaka .head img{width:30mm;height:30mm}
.cert-dhaka h2{margin:6mm 0;border-top:.8mm double var(--a);border-bottom:.8mm double var(--a)}.cert-dhaka .body{gap:5mm;line-height:1.95}
.cert-table .head{min-height:32mm;color:#fff}.cert-table h1{color:#fff}.cert-table .head img{background:#fff;border-radius:3mm;padding:1mm}
.cert-table .meta{margin-top:16mm}.cert-table h2{border-bottom:.8mm solid var(--b)}.cert-table .body{justify-content:flex-start}.cert-table .signs{margin-top:22mm}
`;

// school: {name, address, established, iemis, logo}
export function certificateMarkup({design,kind,lang,school,data}){
 const d=certificateDesign(design),[W,H]=designSize(d.id),[a,b,paper]=COLORS[d.id],w=certificateWording({kind,lang,data});
 const logo=safeImage(school?.logo,LOGO_LIMIT),name=text(school?.name),ne=lang==='ne',num=v=>ne?nepaliDigits(text(v)):text(v);
 const under=[num(school?.address),school?.established&&(ne?'स्थापना: ':'Estd: ')+num(school.established),school?.iemis&&(ne?'IEMIS कोड: ':'IEMIS Code: ')+num(school.iemis)].filter(Boolean);
 const pair=([label,value])=>'<span>'+esc(label)+': '+(value?'<b>'+esc(value)+'</b>':'<b class="v blank s"></b>')+'</span>';
 const img=logo?'<img src="'+logo+'" alt="">':'';
 const body=d.table?'<p>'+esc(w.intro)+'</p><table><tbody>'+[...w.rows,...w.ids].map(([k,v])=>'<tr><th>'+esc(k)+'</th><td>'+esc(v)+'&nbsp;</td></tr>').join('')+'</tbody></table>'+(kind==='character'?'':'<p>'+w.paragraphs[2].replace(/^.*?(?=निजलाई|This transfer)/,'')+'</p>')
  :w.paragraphs.map(p=>'<p>'+p+'</p>').join('');
 return '<article class="cert cert-'+d.id+'" lang="'+lang+'" style="width:'+W+'mm;height:'+H+'mm;--a:'+a+';--b:'+b+';--paper:'+paper+';--pad:'+INNER[d.id]+';--fs:'+(d.table?12:d.page==='portrait'?14.5:16)+'pt">'
  +'<svg class="art" viewBox="0 0 '+W+' '+H+'" aria-hidden="true">'+frame(d.id,W,H)+'</svg>'
  +'<div class="mark" aria-hidden="true">'+img+'<span>'+esc(name)+'</span></div>'
  +'<div class="inner"><header class="head'+(logo?'':' nologo')+'">'+img+'<div><h1>'+esc(name)+'</h1><p class="sub">'+under.map(esc).join(' &nbsp;|&nbsp; ')+'</p></div></header>'
  +'<div class="meta">'+pair(w.number)+pair(w.issued)+'</div><h2>'+esc(w.title)+'</h2>'
  +'<div class="body">'+body+'</div>'+(!d.table&&w.ids.length?'<div class="ids">'+w.ids.map(pair).join('')+'</div>':'')
  +'<div class="signs"><div>'+esc(w.signs[0])+'</div><div class="seal">'+esc(w.signs[1])+'</div><div>'+(w.principal?'<b>'+esc(w.principal)+'</b><br>':'')+esc(w.signs[2])+'</div></div></div></article>';
}
// Long names or addresses: make the text a little smaller until everything is inside the frame.
export function fitCertificate(cert){
 const inner=cert.querySelector('.inner'),h1=cert.querySelector('h1');
 for(let size=24;size>=12&&h1.offsetHeight>parseFloat(getComputedStyle(h1).lineHeight)*1.5;size--)h1.style.fontSize=size+'pt';
 const start=parseFloat(cert.style.getPropertyValue('--fs'));
 for(let s=start;s>8.5&&inner.scrollHeight>inner.clientHeight+1;s-=.5)cert.style.setProperty('--fs',s+'pt');
}
export function certificateDocument(options){
 const d=certificateDesign(options.design),title=CERTIFICATE_KINDS[options.kind][options.lang]+(options.data?.name?' - '+text(options.data.name):'');
 return '<!doctype html><html lang="'+options.lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>@page{size:A4 '+d.page+';margin:0}html,body{margin:0;background:#fff}'+CERTIFICATE_CSS+'@media print{.cert{break-after:avoid;break-inside:avoid}}</style></head><body>'
  +certificateMarkup(options)+'<script>('+fitCertificate.toString()+')(document.querySelector(".cert"))</script></body></html>';
}
