// Read-only school archive presentation. No issuance or invented official facts.
export const ARCHIVE_CERTIFICATE_STYLE=`
.certificate.archive-landscape{position:relative;isolation:isolate;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;min-height:0;aspect-ratio:297/210;border:7px double #143f82;outline:1px solid #143f82;outline-offset:-12px;padding:clamp(18px,3vw,42px);color:#15376d;background:#f8fbff;font-family:Georgia,'Times New Roman',serif;line-height:1.5;overflow:hidden;overflow-wrap:anywhere}
.archive-watermarks{position:absolute;inset:14px;z-index:-1;overflow:hidden;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(12,minmax(0,1fr));align-items:center;justify-items:center;pointer-events:none;user-select:none;color:#245998;opacity:.085;font:600 clamp(8px,1.1vw,13px)/1.2 Arial,sans-serif;text-align:center}
.archive-watermarks span{max-width:100%;white-space:normal;padding:0 3px;transform:none;overflow-wrap:anywhere}
.archive-landscape .archive-heading{text-align:center;margin:0 0 14px;padding:0;background:transparent;border:0;color:inherit}
.archive-landscape .archive-school{font-size:clamp(21px,3.1vw,35px);font-weight:700;text-transform:uppercase;margin:0 0 3px;color:#10336c;line-height:1.18}
.archive-landscape .archive-address{font-size:clamp(12px,1.5vw,16px);margin:0}
.archive-landscape .archive-title{font-size:clamp(18px,2.2vw,27px);text-transform:uppercase;line-height:1.3;text-align:center;margin:12px 0 16px;padding-bottom:8px;border-bottom:3px double #143f82;color:#10336c}
.archive-landscape .archive-fields{font-size:clamp(13px,1.7vw,19px);display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;margin:0}
.archive-landscape .archive-field{display:flex;flex-wrap:wrap;align-items:baseline;gap:5px;margin:0;min-width:0}
.archive-landscape .archive-field-wide{grid-column:1/-1}
.archive-landscape .archive-field-label{font-style:italic;font-weight:500}
.archive-landscape .archive-field-value{font-weight:700;border-bottom:1px solid #56709b;flex:1;min-width:0;white-space:pre-wrap;overflow-wrap:anywhere}
.archive-landscape .archive-copy-notice{font:700 11px/1.35 system-ui,sans-serif;text-align:center;margin:15px 0 0;color:#294d7a;border-top:1px solid #9fb4ce;padding-top:8px}
@media screen and (max-width:600px){.archive-landscape .archive-fields{grid-template-columns:1fr}.certificate.archive-landscape{aspect-ratio:auto;padding:20px;min-height:0}.archive-watermarks{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media print{.certificate.archive-landscape{width:100%;max-width:none;min-height:174mm;aspect-ratio:auto;break-inside:avoid;box-sizing:border-box;padding:9mm;border:2mm double #143f82;outline-offset:-3mm;print-color-adjust:exact;-webkit-print-color-adjust:exact}.archive-landscape .archive-school{font-size:25pt}.archive-landscape .archive-title{font-size:19pt}.archive-landscape .archive-fields{font-size:13pt;gap:3mm 7mm}.archive-landscape .archive-address{font-size:11pt}.archive-watermarks{font-size:9pt}.archive-landscape .archive-copy-notice{font-size:8pt}}
/* Ornamental double frame and translucent school-specific security layer. */
.certificate.archive-landscape{border:8px double #103c81;outline:1px solid #2866a6;outline-offset:-13px;background:#f8fbff;padding:clamp(24px,4vw,49px)}
.archive-ornament{position:absolute;inset:10px;width:calc(100% - 20px);height:calc(100% - 20px);pointer-events:none;z-index:-1;overflow:visible}
.archive-watermarks{inset:25px;opacity:.085;z-index:-2;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(12,minmax(0,1fr))}
.archive-logo-watermark{position:absolute;width:38%;height:58%;top:25%;left:31%;object-fit:contain;opacity:.105;z-index:-1;pointer-events:none}
.archive-landscape .archive-heading{position:relative;padding:0;margin:0 0 12px}
.archive-landscape .archive-school{font-size:clamp(21px,3.2vw,36px);margin:0 0 5px}
.archive-brand-line{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,7fr) minmax(0,1fr);align-items:center;gap:8px;min-height:70px}
.archive-brand-line.no-logo{grid-template-columns:minmax(0,1fr)}
.archive-logo{width:100%;max-width:90px;max-height:84px;object-fit:contain;justify-self:start}
.archive-brand-line .archive-brand-text{grid-column:2}
.archive-brand-line.no-logo .archive-brand-text{grid-column:1}
.archive-landscape .archive-title{position:relative;background:#103c81;background:linear-gradient(180deg,#164e9b,#0b2b65);color:white;border:2px solid #d3ad52;border-radius:8px 8px 3px 3px;padding:8px 12px;margin:12px auto 18px;width:86%;box-sizing:border-box;letter-spacing:.015em;box-shadow:0 2px 0 #d3ad52;text-shadow:0 1px 1px #0b2652}
.archive-landscape .archive-title::before,.archive-landscape .archive-title::after{content:'';position:absolute;top:5px;bottom:3px;width:16px;z-index:-1;background:#143f82;border-top:1px solid #d3ad52;border-bottom:1px solid #d3ad52}
.archive-landscape .archive-title::before{left:-15px;clip-path:polygon(0 0,100% 0,100% 100%,0 100%,35% 50%)}
.archive-landscape .archive-title::after{right:-15px;clip-path:polygon(0 0,100% 0,65% 50%,100% 100%,0 100%)}
.archive-landscape .archive-copy-notice{border-top:1px solid #9fb4ce}
@media screen and (max-width:600px){.certificate.archive-landscape{padding:23px 17px;aspect-ratio:auto}.archive-watermarks{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(18,minmax(0,1fr));inset:18px}.archive-brand-line{grid-template-columns:42px minmax(0,1fr) 0;gap:4px}.archive-landscape .archive-title{font-size:15px;width:95%}.archive-landscape .archive-school{font-size:19px}.archive-logo-watermark{width:65%;left:17.5%}}
@media print{.certificate.archive-landscape{border:2mm double #103c81;outline-offset:-3mm;padding:12mm;min-height:174mm;print-color-adjust:exact;-webkit-print-color-adjust:exact}.archive-ornament{inset:3mm;width:calc(100% - 6mm);height:calc(100% - 6mm)}.archive-watermarks{inset:7mm}.archive-brand-line{min-height:22mm}.archive-logo{max-width:24mm;max-height:24mm}.archive-landscape .archive-school{font-size:24pt}.archive-landscape .archive-title{font-size:18pt;padding:2mm 4mm}}

/* Fixed reference-style certificate narrative and record metadata. */
.archive-landscape .archive-narrative{font-size:clamp(14px,1.75vw,21px);line-height:1.58;color:#182439;font-style:italic;margin:0 0 9px;text-align:justify}
.archive-landscape .archive-narrative p{margin:0 0 8px}
.archive-landscape .archive-inline-value{font-weight:700;font-style:normal;border-bottom:1px solid #32496d;padding:0 5px;color:#111c2e;white-space:pre-wrap;overflow-wrap:anywhere}
.archive-landscape .archive-metadata{display:grid;grid-template-columns:1fr 1fr;gap:3px 18px;font-size:clamp(12px,1.4vw,17px);margin:4px 0}
.archive-landscape .archive-metadata p{margin:0}
.archive-landscape .archive-metadata strong{color:#142e5d}
.archive-landscape .archive-signatures{display:flex;justify-content:space-between;gap:20px;margin:22px 0 4px;text-align:center;font-size:clamp(13px,1.6vw,18px);font-weight:bold}
.archive-landscape .archive-signatures span{display:block;width:24%;min-width:85px;border-top:1px solid #143f82;padding-top:4px}
.archive-landscape .archive-record-limit{font:11px/1.4 system-ui,sans-serif;color:#34517d;margin:2px 0 0}
.archive-landscape .archive-remarks{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.9em;text-align:left}
@media screen and (max-width:600px){.archive-landscape .archive-narrative{text-align:left;font-size:14px}.archive-landscape .archive-metadata{grid-template-columns:1fr}.archive-landscape .archive-signatures{margin-top:18px}}
@media print{.archive-landscape .archive-narrative{font-size:13pt;line-height:1.45;margin:0 0 2mm}.archive-landscape .archive-narrative p{margin:0 0 2mm}.archive-landscape .archive-metadata{font-size:10.5pt;gap:1mm 5mm}.archive-landscape .archive-signatures{margin:7mm 0 1mm;font-size:11pt}.archive-landscape .archive-record-limit{font-size:8pt}.archive-landscape .archive-title{margin:2mm auto 4mm}.archive-landscape .archive-copy-notice{margin:2mm 0 0;padding-top:1mm}}

`;
export function renderArchivedCertificate(article,school,record){
 const doc=article.ownerDocument;
 const make=(tag,cls,value)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e};
 article.replaceChildren();article.classList.add('archive-landscape');
 const watermarks=make('div','archive-watermarks');watermarks.setAttribute('aria-hidden','true');
 for(let i=0;i<36;i++)watermarks.append(make('span','',school.schoolName));
 // Draw an original, resolution-independent floral frame, not a copied school seal.
 const ns='http://www.w3.org/2000/svg';
 const svg=doc.createElementNS(ns,'svg');svg.setAttribute('class','archive-ornament');svg.setAttribute('viewBox','0 0 1000 700');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-hidden','true');
 const shape=(tag,attrs,parent=svg)=>{const e=doc.createElementNS(ns,tag);for(const [key,value] of Object.entries(attrs))e.setAttribute(key,String(value));parent.append(e);return e};
 shape('rect',{x:8,y:8,width:984,height:684,fill:'none',stroke:'#194b92','stroke-width':1.4});
 shape('rect',{x:14,y:14,width:972,height:672,fill:'none',stroke:'#194b92','stroke-width':.8});
 const cornerPath='M3 73 C8 34 23 13 73 3 C56 18 38 19 28 35 C47 21 64 27 57 42 C51 53 40 42 47 37 C28 39 20 53 19 71 C16 55 9 57 3 73 M5 42 C18 15 34 7 50 6 M10 20 C24 23 24 36 12 37 M23 10 C25 22 40 23 44 11';
 for(const transform of ['translate(16 16)','translate(984 16) scale(-1 1)','translate(16 684) scale(1 -1)','translate(984 684) scale(-1 -1)']){
  const g=shape('g',{transform},svg);shape('path',{d:cornerPath,fill:'none',stroke:'#17458a','stroke-width':2.3,'stroke-linecap':'round','stroke-linejoin':'round'},g);shape('path',{d:'M5 5 Q21 0 17 17 Q1 21 5 5 M29 9 Q42 0 56 3 Q47 13 29 9 M9 29 Q0 42 3 56 Q13 47 9 29',fill:'#17458a'},g);
 }
 for(let x=94;x<=906;x+=18){for(const y of [11,689])shape('path',{d:'M'+(x-8)+' '+y+' q8 -7 16 0 q-8 7 -16 0',fill:'none',stroke:'#245998','stroke-width':.8})}
 for(let y=94;y<=606;y+=18){for(const x of [11,989])shape('path',{d:'M'+x+' '+(y-8)+' q-7 8 0 16 q7 -8 0 -16',fill:'none',stroke:'#245998','stroke-width':.8})}
 const safeLogo=typeof school.schoolLogo==='string'&&school.schoolLogo.length<=900000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(school.schoolLogo);
 const logo=(cls,alt)=>{const img=make('img',cls);img.src=school.schoolLogo;img.alt=alt;return img};
 const header=make('header','archive-heading'),brand=make('div','archive-brand-line'+(safeLogo?'':' no-logo')),brandText=make('div','archive-brand-text');
 brandText.append(make('h2','archive-school',school.schoolName));if(school.schoolAddress)brandText.append(make('p','archive-address',school.schoolAddress));
 if(safeLogo)brand.append(logo('archive-logo','School logo'));brand.append(brandText);header.append(brand);
 const watermarkLogo=safeLogo?logo('archive-logo-watermark',''):null;if(watermarkLogo)watermarkLogo.setAttribute('aria-hidden','true');
 header.append(make('h3','archive-title',record.certificateType));
 const narrative=make('div','archive-narrative');
 const value=v=>typeof v==='string'&&v.trim()?v:'Not recorded';
 const para=parts=>{const p=make('p','');for(const part of parts){if(typeof part==='string')p.append(doc.createTextNode(part));else p.append(make('strong','archive-inline-value',value(part.value)))}narrative.append(p);return p};
 const v=x=>({value:x});
 const parents=[record.fatherName,record.guardianName].filter((x,i,all)=>typeof x==='string'&&x.trim()&&all.indexOf(x)===i).join(' / ');
 // The archived certificate proves only its recorded fields, not new exam or conduct findings.
 para(['This is to certify that ',v(record.studentName),', son/daughter of Mr/Ms ',v(parents),', an inhabitant of ',v(record.address),', is recorded as a bona fide student of this school in Grade ',v(record.className),', during the academic year ',v(record.academicYear),'.']);
 para(['According to the record of this school, his/her date of birth is ',v(record.dob),'.']);
 const limit=make('p','archive-record-limit','Examination completion, GPA, registration number, symbol number and moral character are not separately verified in this archived record.');
 if(record.remarks){const remarks=make('p','archive-remarks');remarks.append(make('strong','','Remarks: '),doc.createTextNode(record.remarks));narrative.append(remarks)}
 const metadata=make('div','archive-metadata');
 const meta=(label,x)=>{const p=make('p','');p.append(make('strong','',label+': '),doc.createTextNode(value(x)));metadata.append(p)};
 meta('Certificate No.',record.certificateNumber);meta('Date of Issue',record.issueDate);
 meta('Registration No.','');meta('Symbol No.','');
 const signatures=make('div','archive-signatures');signatures.append(make('span','','Checked by'),make('span','','Principal'));
 article.append(watermarks,svg);if(watermarkLogo)article.append(watermarkLogo);article.append(header,narrative,metadata,limit,signatures,make('p','archive-copy-notice','ARCHIVED RECORD COPY — original signature and school seal not reproduced.'));
}
