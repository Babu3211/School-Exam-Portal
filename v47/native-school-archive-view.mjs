import {ARCHIVE_CERTIFICATE_STYLE} from './archive-certificate-layout.mjs';
const MARKUP="\n\n<p class=\"warning\">पहिले जारी भएका प्रमाणपत्र तथा विद्यालयका फोटो हेर्न मात्र मिल्छ। नयाँ प्रमाणपत्र जारी गर्ने वा Academic Transcript तयार गर्ने सुविधा यस अभिलेखमा उपलब्ध छैन।</p>\n<p id=\"message\" role=\"status\" aria-live=\"polite\">Loading…</p><button id=\"refresh\" disabled>Refresh</button>\n<section id=\"certificates\" hidden><h2>Issued Certificates</h2><div class=\"tablewrap\"><table><thead><tr><th>Certificate No.</th><th>Student Name</th><th>Class</th><th>Type</th><th>Issue Date</th><th>Print</th></tr></thead><tbody id=\"rows\"></tbody></table></div></section>\n<section id=\"gallery\" hidden><h2>School Gallery</h2><div id=\"photos\" class=\"photos\"></div></section>\n<section id=\"printArea\" hidden><article id=\"certificatePrint\" class=\"certificate\"></article><p><button id=\"print\">Print / PDF</button> <button id=\"closePrint\">Close</button></p></section>\n";
const SOURCE_STYLE="\nbody{margin:0;background:#f2f7fd;color:#193550;font:16px system-ui,sans-serif}main{max-width:1000px;margin:auto;padding:16px}section{background:white;border:1px solid #d8e5f1;padding:16px;border-radius:10px;margin:14px 0}h1{font-size:22px}h2{color:#2866a6;font-size:19px}button{font:inherit;background:#d8eafa;color:#174e86;border:1px solid #b9d5ed;padding:10px 14px;border-radius:7px}button:disabled{opacity:.5}.tablewrap{overflow:auto}table{border-collapse:collapse;width:100%;min-width:620px}th,td{padding:10px;border-bottom:1px solid #d8e5f1;text-align:left}th{background:#eef5fc}.photos{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:12px}.photos img{width:100%;height:180px;object-fit:contain;border-radius:6px;background:#eef5fc}.certificate{border:4px double #2866a6;padding:24px;line-height:1.8}.certificate h2,.certificate h3{text-align:center}.warning{background:#eaf3fc;padding:12px;border-radius:8px}[hidden]{display:none!important}\n@media print{@page{size:A4;margin:20mm}body{background:white}main{max-width:none;padding:0}main>*:not(#printArea){display:none!important}#printArea{margin:0;border:none;padding:0}#printArea button{display:none} .certificate{min-height:220mm}}\n";
export function mountNativeSchoolArchive({host,connection,member,isCurrent,authorization=Promise.resolve(true),destination}){
 const element=document.createElement('div');element.id='nativeSchoolArchive';
 const root=element.attachShadow({mode:'open'}),css=document.createElement('style'),main=document.createElement('main');
 css.textContent=SOURCE_STYLE.replace(/body\s*\{/g,':host{')+' :host{display:block;min-width:0} main{max-width:100%;padding:0;min-width:0} section{min-width:0;max-width:100%;box-sizing:border-box} .certificate{overflow-wrap:anywhere}';
 main.innerHTML=MARKUP;root.append(css,main);host.replaceChildren(element);
 let disposed=false,dispose=null,clone=null,printStyle=null;
 const clearPrint=()=>{clone?.remove();printStyle?.remove();clone=null;printStyle=null;document.body.classList.remove('native-archive-printing')};
 const printDocument=article=>{
  if(disposed||!isCurrent())throw Error('Archive session changed');clearPrint();
  clone=article.cloneNode(true);clone.id='nativeArchivePrint';printStyle=document.createElement('style');
  printStyle.textContent=ARCHIVE_CERTIFICATE_STYLE+' @media screen{body>#nativeArchivePrint{display:none!important}} @media print{@page{size:A4 landscape;margin:10mm}body.native-archive-printing>*:not(#nativeArchivePrint){display:none!important}body.native-archive-printing{background:white;color:black;margin:0}body.native-archive-printing>#nativeArchivePrint{display:flex!important}}';
  document.head.append(printStyle);document.body.append(clone);document.body.classList.add('native-archive-printing');try{window.print()}finally{clearPrint()}
 };
 void Promise.all([authorization,import('./school-archive-console.mjs')]).then(([allowed,{mountSchoolArchive}])=>{
  if(disposed||!isCurrent()||allowed!==true)return;
  dispose=mountSchoolArchive({root,connection,requestedSchool:member.schoolId,expectedRole:member.role,isCurrent,requestedHash:destination.hash,printDocument});
 }).catch(()=>{if(!disposed&&isCurrent())root.getElementById('message').textContent='अभिलेख खोल्न सकिएन। मेनुबाट पुनः खोल्नुहोस्।'});
 return ()=>{disposed=true;dispose?.();clearPrint();element.remove()};
}
