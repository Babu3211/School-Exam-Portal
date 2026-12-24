// Transfer and character certificates: ten designs and the printable page. The wording is the
// school's own, from the CHARACTER sheet of its Excel result file (Result Management System).
// Pure text and drawing. Nothing is read or saved here, and a missing fact stays a dotted
// blank for the school to write by hand; it is never guessed.
import {safeImage,LOGO_LIMIT} from './school-branding.mjs';

export const CERTIFICATE_KINDS=Object.freeze({transfer:'Transfer Certificate',character:'Character Certificate',both:'Transfer/ Character Certificate'});
export const CONDUCTS=Object.freeze(['excellent','good','satisfactory']);
export const CERTIFICATE_DESIGNS=Object.freeze([
 {id:'excel',name:'विद्यालयको Excel ढाँचा',page:'landscape',photo:true},
 {id:'original',name:'V47 को पहिलेको ढाँचा',page:'landscape'},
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

const bare=v=>text(v).replace(/^(mr|mrs|ms|miss)\b\.?\s*/i,'');
export function certificateWording({kind,data}){
 if(!Object.hasOwn(CERTIFICATE_KINDS,kind))throw Error('Unknown certificate');
 const d=data??{},g=genderKey(d.gender),pick=(m,f,both)=>g==='m'?m:g==='f'?f:both;
 const fill=(v,size='m')=>v?'<b class="v">'+esc(v)+'</b>':'<b class="v blank '+size+'"></b>';
 const titled=(title,v)=>v?fill(title+' '+v):title+' '+fill('','l');
 const name=bare(d.name),father=bare(d.father),mother=bare(d.mother),address=text(d.address),klass=text(d.className),exam=text(d.exam),gpa=text(d.gpa);
 const passed=d.status!=='studied',conduct=CONDUCTS.includes(d.conduct)?d.conduct:'';
 const both=(bs,ad)=>{const t=[text(bs)&&text(bs)+' BS',text(ad)&&text(ad)+' AD'].filter(Boolean);return t.length===2?t[0]+' ('+t[1]+')':t[0]??''};
 const year=both(d.year,d.yearAD),dob=both(d.dob,d.dobAD);
 const child=pick('son of','daughter of','son/daughter of'),he=pick('He','She','He/She'),his=pick('his','her','his/her'),His=pick('His','Her','His/Her');
 const mr=pick('Mr.','Miss','Mr./Miss');
 const behaviour=His+' conduct while at this school was '+fill(conduct,'s')+'.',moral='Personally we know nothing against '+his+' moral character.',wish='We wish '+his+' bright future.';
 const paragraphs=[
  'This is to certify that '+titled(mr,name)+' '+child+' '+titled('Mr.',father)+' and '+titled('Mrs.',mother)+' a resident of '+fill(address,'l')+' was a bona fide student of this school. '
   +(passed?he+' has passed the '+fill(exam)+' of Grade '+fill(klass,'s')+' in the year of '+fill(year,'s')+' with '+fill(gpa,'s')+' GPA.':he+' was studying in Grade '+fill(klass,'s')+' in the year of '+fill(year,'s')+'.'),
  behaviour+' '+moral,
  His+' date of birth according to the school record is: '+fill(dob,'l'),
  wish];
 const rows=[['Name of student',name&&mr+' '+name],["Father's name",father&&'Mr. '+father],["Mother's name",mother&&'Mrs. '+mother],['Resident of',address],
  ...(passed?[['Passed examination',exam],['Grade',klass],['Year',year],['GPA',gpa]]:[['Studying in grade',klass],['Year',year]]),['Date of birth',dob]];
 const ids=[['Registration No.',text(d.registration)],['Symbol No.',text(d.symbol)],['Date of Issue',text(d.issueDate)]];
 return {title:CERTIFICATE_KINDS[kind],paragraphs,rows,ids,intro:'This is to certify that the student named below was a bona fide student of this school.',closing:behaviour+' '+moral+' '+wish,
  number:text(d.number),preparedBy:text(d.preparedBy),principal:text(d.principal)};
}

// ---------- drawing ----------
const COLORS={ // main, accent, paper
 excel:['#0000cc','#ff0000','#ffffff'], original:['#103c81','#d3ad52','#f8fbff'],classic:['#123f82','#c9a24b','#fbfdff'],gold:['#7a1f2b','#b98a2c','#fffaf0'],modern:['#14304f','#d6a02c','#ffffff'],wave:['#0f5d46','#6aa889','#fafffc'],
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
 if(id==='excel'){
  // Our own border in the Excel form's blue and red: a chain of diamonds, a rosette in each corner,
  // and an inner line that curves in around the rosettes.
  const at=15,n=11,lens='M-4.6 0L0 -2.3L4.6 0L0 2.3Z',petal='<path d="M0 -1.6C2.6 -3.6 2.2 -6.2 0 -8C-2.2 -6.2 -2.6 -3.6 0 -1.6Z"/>';let chain='';
  const run=(x,y,len,turn)=>{const count=Math.round(len/13),step=len/count;for(let i=0;i<count;i++){const c=((i+.5)*step).toFixed(2);chain+='<g transform="translate('+x+' '+y+') rotate('+turn+') translate('+c+' 0)"><path d="'+lens+'" fill="none" stroke-width=".6"/><path d="M-1.9 0L0 -1L1.9 0L0 1Z" fill="'+b+'" stroke="none"/>'+(i?'<circle cx="'+(-step/2).toFixed(2)+'" r=".8" fill="'+a+'" stroke="none"/>':'')+'</g>'}};
  run(27,9.8,W-54,0);run(27,H-9.8,W-54,0);run(9.8,27,H-54,90);run(W-9.8,27,H-54,90);
  const rose='<g transform="translate(14.5 14.5)">'+[0,45,90,135,180,225,270,315].map(t=>'<g transform="rotate('+t+')" fill="'+(t%90?'none':b)+'" stroke="'+(t%90?a:b)+'" stroke-width=".5">'+petal+'</g>').join('')+'<circle r="1.5" fill="'+a+'" stroke="none"/></g>';
  const inner='M'+(at+n)+' '+at+'H'+(W-at-n)+'A'+n+' '+n+' 0 0 0 '+(W-at)+' '+(at+n)+'V'+(H-at-n)+'A'+n+' '+n+' 0 0 0 '+(W-at-n)+' '+(H-at)+'H'+(at+n)+'A'+n+' '+n+' 0 0 0 '+at+' '+(H-at-n)+'V'+(at+n)+'A'+n+' '+n+' 0 0 0 '+(at+n)+' '+at+'Z';
  return box(4,W,H,{stroke:a,'stroke-width':1.4})+box(5.8,W,H,{stroke:b,'stroke-width':.4})+'<g stroke="'+b+'">'+chain+'</g>'+corners(W,H,0,rose)+'<path d="'+inner+'" fill="none" stroke="'+a+'" stroke-width="1.2"/>';
 }
 if(id==='original'){
  // The frame of the certificate already in V47 (archive-certificate-layout.mjs), at A4 size.
  const line='#194b92',flower='<path d="M3 73C8 34 23 13 73 3C56 18 38 19 28 35C47 21 64 27 57 42C51 53 40 42 47 37C28 39 20 53 19 71C16 55 9 57 3 73M5 42C18 15 34 7 50 6M10 20C24 23 24 36 12 37M23 10C25 22 40 23 44 11" fill="none" stroke="#17458a" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 5Q21 0 17 17Q1 21 5 5M29 9Q42 0 56 3Q47 13 29 9M9 29Q0 42 3 56Q13 47 9 29" fill="#17458a"/>';
  let chain='';const nx=Math.round((W-62)/5.2),ny=Math.round((H-62)/5.2);
  for(let i=0;i<nx;i++)for(const y of [11,H-11])chain+='M'+(31+i*(W-62)/nx).toFixed(2)+' '+y+'q2.4 -2.1 4.8 0q-2.4 2.1 -4.8 0';
  for(let i=0;i<ny;i++)for(const x of [11,W-11])chain+='M'+x+' '+(31+i*(H-62)/ny).toFixed(2)+'q-2.1 2.4 0 4.8q2.1 -2.4 0 -4.8';
  return box(5.5,W,H,{stroke:a,'stroke-width':.8})+box(7.2,W,H,{stroke:a,'stroke-width':.8})+box(9.4,W,H,{stroke:line,'stroke-width':.4})+box(12.4,W,H,{stroke:line,'stroke-width':.25})+'<path d="'+chain+'" fill="none" stroke="#245998" stroke-width=".25"/>'+corners(W,H,10,'<g transform="scale(.3)">'+flower+'</g>');
 }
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

const INNER={excel:'19mm 29mm 18mm',original:'17mm 26mm 15mm',classic:'17mm 26mm 14mm',gold:'20mm 29mm 17mm',modern:'14mm 30mm 13mm',wave:'19mm 27mm 17mm',simple:'16mm 24mm 13mm',letter:'14mm 20mm 14mm',dhaka:'24mm 26mm 23mm',table:'7mm 17mm 14mm'};
const FACE='Georgia,"Times New Roman",serif';
// The Grade Sheet's watermark, same size and shade: the school's name in small light rows, every
// second row shifted. It lies under the frame, so coloured borders stay clean.
export const WATERMARK='color:#000;opacity:.045;font:8pt/16px Arial,sans-serif';
const watermark=name=>'<div class="wm" aria-hidden="true">'+('<div>'+Array(12).fill(esc(name)).join(' &nbsp; &nbsp; ')+'</div>').repeat(80)+'</div>';
export const CERTIFICATE_CSS=`
.cert{position:relative;box-sizing:border-box;overflow:hidden;color:#1c2430;font-family:${FACE};font-size:var(--fs);line-height:1.75;background:var(--paper);-webkit-print-color-adjust:exact;print-color-adjust:exact}
.cert *{box-sizing:border-box}.cert p,.cert h1,.cert h2{margin:0}.cert p{font-size:inherit;line-height:inherit}
.cert .art{position:absolute;inset:0;width:100%;height:100%}
.cert .wm{position:absolute;inset:8mm;${WATERMARK};white-space:nowrap;overflow:hidden;pointer-events:none;user-select:none}.cert .wm div:nth-child(even){margin-left:-28mm}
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
.cert .photo{grid-column:3;justify-self:end;width:23mm;height:28mm;border:.5mm solid var(--a);border-radius:3mm;display:grid;place-items:center;color:#888;font-size:10pt}
.cert-excel{font-family:"Times New Roman",Tinos,serif;color:#002060;font-weight:700;text-transform:uppercase;line-height:1.65}.cert-excel h1{color:#002060}
.cert-excel .head{grid-template-columns:28mm 1fr 28mm}.cert-excel .v,.cert-excel .meta b,.cert-excel .ids b{font-family:"Courier New",Cousine,monospace;color:#000}
.cert-excel h2{color:var(--a);font-size:19pt;background:#f2f2f2;border:.7mm solid #31859c;border-radius:3mm;padding:.8mm 10mm;margin:2mm 0 3mm;box-shadow:-2mm 1.5mm 0 -.4mm #f2f2f2,-2mm 1.5mm 0 .1mm #31859c}
.cert-excel .body{text-align:left;gap:1mm}.cert-excel .ids{display:block;font-size:12.5pt}.cert-excel .ids span{display:block}.cert-excel .signs{margin-top:9mm}
.cert-original h1{text-transform:uppercase}.cert-original h2{background:linear-gradient(180deg,#164e9b,#0b2b65);color:#fff;border:.5mm solid var(--b);border-radius:2mm 2mm .8mm .8mm;padding:.5mm 16mm;text-transform:uppercase;box-shadow:0 .5mm 0 var(--b)}
.cert-original .body{font-style:italic}.cert-original .v{font-style:normal}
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
.cert-table .meta{margin-top:16mm}.cert-table .head+h2{margin-top:18mm}.cert-table h2{border-bottom:.8mm solid var(--b)}.cert-table .body{justify-content:flex-start}.cert-table .signs{margin-top:22mm}
`;

// school: {name, address, established, iemis, logo}
export function certificateMarkup({design,kind,school,data}){
 const d=certificateDesign(design),[W,H]=designSize(d.id),[a,b,paper]=COLORS[d.id],w=certificateWording({kind,data});
 const logo=safeImage(school?.logo,LOGO_LIMIT),name=text(school?.name);
 const under=[text(school?.address),school?.established&&'Estd. '+text(school.established)+' BS',school?.iemis&&'School Code: '+text(school.iemis)].filter(Boolean);
 const pair=([label,value])=>'<span>'+esc(label)+': '+(value?'<b>'+esc(value)+'</b>':'<b class="v blank s"></b>')+'</span>';
 const img=logo?'<img src="'+logo+'" alt="">':'';
 const body=d.table?'<p>'+esc(w.intro)+'</p><table><tbody>'+[...w.rows,...w.ids].map(([k,v])=>'<tr><th>'+esc(k)+'</th><td>'+esc(v)+'&nbsp;</td></tr>').join('')+'</tbody></table><p>'+w.closing+'</p>'
  :w.paragraphs.map(p=>'<p>'+p+'</p>').join('');
 return '<article class="cert cert-'+d.id+'" lang="en" style="width:'+W+'mm;height:'+H+'mm;--a:'+a+';--b:'+b+';--paper:'+paper+';--pad:'+INNER[d.id]+';--fs:'+(d.table?12:d.page==='portrait'?14.5:16)+'pt">'
  +watermark(name||'SCHOOL')+'<svg class="art" viewBox="0 0 '+W+' '+H+'" aria-hidden="true">'+frame(d.id,W,H)+'</svg>'
  +'<div class="inner"><header class="head'+(logo||d.photo?'':' nologo')+'">'+img+'<div><h1>'+esc(name)+'</h1><p class="sub">'+under.map(esc).join(' &nbsp;|&nbsp; ')+'</p></div>'+(d.photo?'<span class="photo">PHOTO</span>':'')+'</header>'
  +(w.number?'<div class="meta">'+pair(['Certificate No.',w.number])+'</div>':'')+'<h2>'+esc(w.title)+'</h2>'
  +'<div class="body">'+body+'</div>'+(!d.table?'<div class="ids">'+w.ids.map(pair).join('')+'</div>':'')
  +'<div class="signs"><div>'+(w.preparedBy?'<b>'+esc(w.preparedBy)+'</b><br>':'')+'Prepared by</div><div class="seal">School seal</div><div>'+(w.principal?'<b>'+esc(w.principal)+'</b><br>':'')+'Headteacher</div></div></div></article>';
}
// Long names or addresses: make the text a little smaller until everything is inside the frame.
export function fitCertificate(cert){
 const inner=cert.querySelector('.inner'),h1=cert.querySelector('h1');
 for(let size=24;size>=12&&h1.offsetHeight>parseFloat(getComputedStyle(h1).lineHeight)*1.5;size--)h1.style.fontSize=size+'pt';
 const start=parseFloat(cert.style.getPropertyValue('--fs'));
 // The signature row is measured itself: Safari leaves the bottom padding out of scrollHeight.
 const last=inner.lastElementChild,room=inner.clientHeight-parseFloat(getComputedStyle(inner).paddingBottom);
 for(let s=start;s>8.5&&last.offsetTop+last.offsetHeight>room+1;s-=.5)cert.style.setProperty('--fs',s+'pt');
}
export function certificateDocument(options){
 const d=certificateDesign(options.design),title=CERTIFICATE_KINDS[options.kind]+(options.data?.name?' - '+text(options.data.name):'');
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>@page{size:A4 '+d.page+';margin:0}html,body{margin:0;background:#fff}'+CERTIFICATE_CSS+'@media print{.cert{break-after:avoid;break-inside:avoid}}</style></head><body>'
  +certificateMarkup(options)+'<script>('+fitCertificate.toString()+')(document.querySelector(".cert"))</script></body></html>';
}
