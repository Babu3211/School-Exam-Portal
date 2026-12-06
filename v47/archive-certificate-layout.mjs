// Read-only school archive presentation. No issuance or invented official facts.
export const ARCHIVE_CERTIFICATE_STYLE=`
.certificate.archive-landscape{position:relative;isolation:isolate;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;min-height:0;aspect-ratio:297/210;border:7px double #143f82;outline:1px solid #143f82;outline-offset:-12px;padding:clamp(18px,3vw,42px);color:#15376d;background:#f8fbff;font-family:Georgia,'Times New Roman',serif;line-height:1.5;overflow:hidden;overflow-wrap:anywhere}
.archive-watermarks{position:absolute;inset:14px;z-index:-1;overflow:hidden;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(12,minmax(0,1fr));align-items:center;justify-items:center;pointer-events:none;user-select:none;color:#245998;opacity:.085;font:600 clamp(8px,1.1vw,13px)/1.2 Arial,sans-serif;text-align:center}
.archive-watermarks span{max-width:100%;white-space:normal;padding:0 3px;transform:none}
.archive-landscape .archive-heading{text-align:center;margin:0 0 14px;padding:0;background:transparent;border:0;color:inherit}
.archive-landscape .archive-school{font-size:clamp(21px,3.1vw,35px);font-weight:700;text-transform:uppercase;margin:0 0 3px;color:#10336c;line-height:1.18}
.archive-landscape .archive-address{font-size:clamp(12px,1.5vw,16px);margin:0}
.archive-landscape .archive-title{font-size:clamp(18px,2.2vw,27px);text-transform:uppercase;line-height:1.3;text-align:center;margin:12px 0 16px;padding-bottom:8px;border-bottom:3px double #143f82;color:#10336c}
.archive-landscape .archive-fields{font-size:clamp(13px,1.7vw,19px);display:grid;grid-template-columns:1fr 1fr;gap:10px 24px;margin:0}
.archive-landscape .archive-field{display:flex;flex-wrap:wrap;align-items:baseline;gap:5px;margin:0;min-width:0}
.archive-landscape .archive-field-wide{grid-column:1/-1}
.archive-landscape .archive-field-label{font-style:italic;font-weight:500}
.archive-landscape .archive-field-value{font-weight:700;border-bottom:1px solid #56709b;flex:1;min-width:0;white-space:pre-wrap}
.archive-landscape .archive-copy-notice{font:700 11px/1.35 system-ui,sans-serif;text-align:center;margin:15px 0 0;color:#294d7a;border-top:1px solid #9fb4ce;padding-top:8px}
@media screen and (max-width:600px){.archive-landscape .archive-fields{grid-template-columns:1fr}.certificate.archive-landscape{aspect-ratio:auto;padding:20px;min-height:0}.archive-watermarks{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media print{.certificate.archive-landscape{width:100%;max-width:none;min-height:174mm;aspect-ratio:auto;break-inside:avoid;box-sizing:border-box;padding:9mm;border:2mm double #143f82;outline-offset:-3mm;print-color-adjust:exact;-webkit-print-color-adjust:exact}.archive-landscape .archive-school{font-size:25pt}.archive-landscape .archive-title{font-size:19pt}.archive-landscape .archive-fields{font-size:13pt;gap:3mm 7mm}.archive-landscape .archive-address{font-size:11pt}.archive-watermarks{font-size:9pt}.archive-landscape .archive-copy-notice{font-size:8pt}}
`;
export function renderArchivedCertificate(article,school,record){
 const doc=article.ownerDocument;
 const make=(tag,cls,value)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=value;return e};
 article.replaceChildren();article.classList.add('archive-landscape');
 const watermarks=make('div','archive-watermarks');watermarks.setAttribute('aria-hidden','true');
 for(let i=0;i<36;i++)watermarks.append(make('span','',school.schoolName));
 const header=make('header','archive-heading');header.append(make('h2','archive-school',school.schoolName));if(school.schoolAddress)header.append(make('p','archive-address',school.schoolAddress));
 header.append(make('h3','archive-title',record.certificateType));
 const fields=make('div','archive-fields');
 const field=(label,value,wide=false)=>{if(!value)return;const row=make('p','archive-field'+(wide?' archive-field-wide':''));row.append(make('span','archive-field-label',label+':'),make('span','archive-field-value',value));fields.append(row)};
 field('Student Name',record.studentName,true);field('Parent / Guardian',record.fatherName||record.guardianName,true);field('Class',record.className);field('Academic Year',record.academicYear);field('Certificate No.',record.certificateNumber);field('Date of Issue',record.issueDate);field('Remarks',record.remarks,true);
 article.append(watermarks,header,fields,make('p','archive-copy-notice','ARCHIVED RECORD COPY — original signature and school seal not reproduced.'));
}
