// Move original controls only. The controller owns role visibility, draft state and permissions.
export function arrangePrimary(root){
 const get=id=>root.getElementById(id),doc=root.ownerDocument;
 const reference=get('referenceArea'),local=get('localSourceArea');
 const teacher=get('teacherWorksheet'),portfolio=get('portfolioArea');
 const group=(ids)=>{
  const controls=ids.map(id=>get(id).closest('label')||get(id));
  const fields=doc.createElement('div');fields.className='cdc-fields';
  controls[0].before(fields);fields.append(...controls);
 };
 function fold(section,title){
  const heading=section.querySelector('h2'),box=doc.createElement('details'),summary=doc.createElement('summary');
  summary.textContent=title||heading.textContent;
  box.append(summary,...Array.from(section.childNodes).filter(n=>n!==heading));
  heading.remove();section.append(box);
 }
 const main=root.querySelector('main');
 main.append(reference,local);
 fold(reference,'Theme, Learning Achievement & Full Marks — Classes 1–5');
 fold(local,'Local Curriculum (2083)');
 for(const [section,title] of [[teacher,'CDC विद्यार्थी मूल्याङ्कन — कक्षा १–५'],[portfolio,'विद्यार्थी मूल्याङ्कन अभिलेख — कक्षा १–५']]){
  section.querySelector('h2').textContent=title;
  const note=section.querySelector('p.note'),help=doc.createElement('details'),label=doc.createElement('summary');
  label.textContent='निर्देशिका र थप जानकारी';note.before(help);help.append(label,note);
  const notice=doc.createElement('p');notice.className='cdc-access';
  notice.textContent=section===teacher?'तोकिएको विषयको Draft मात्र सुरक्षित हुन्छ। विषय वा विद्यार्थी बदल्नुअघि Save गर्नुहोस्।':'सुरक्षित अभिलेख हेर्न मात्र मिल्छ। आधिकारिक नतिजा प्रकाशन बन्द छ।';
  help.before(notice);
 }
 group(['teacherGrade','teacherLoadSubjects','teacherSubject','teacherOpenWorksheet']);
 group(['teacherEntryMode','teacherStudent','teacherTheme','teacherStage','teacherDate']);
 group(['portfolioGrade','portfolioRoster','portfolioStudent','portfolioRead']);
 group(['grade','subject']);
 const exports=doc.createElement('div');exports.className='cdc-toolbar';
 get('portfolioExport').before(exports);
 for(const id of ['indicatorRead','portfolioPrintOrdinary','portfolioWordOrdinary','portfolioExport','portfolioPrintIndicators','portfolioWordIndicators','indicatorExport'])exports.append(get(id));
 const style=doc.createElement('style');
 style.textContent=`@media screen{
 main :is(#teacherWorksheet,#portfolioArea,#referenceArea,#localSourceArea){padding:17px!important;background:#fff;border:1px solid #e4ebf4;border-radius:13px;box-shadow:0 4px 14px #12345b0a;margin:10px 0;min-width:0}
 main h2{font-size:17px;margin:0 0 8px;color:#17466e}
 main .cdc-access{background:#eef4fa;border-left:3px solid #17466e;padding:10px 12px;font-size:13px;font-weight:600}
 main summary{color:#17466e;font-weight:650;cursor:pointer;padding:8px 0}
 main .cdc-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px;align-items:end;margin:13px 0}
 main .cdc-fields label:not([hidden]){display:flex;flex-direction:column;gap:7px;margin:0;font-size:13px;font-weight:bold;color:#53677e;min-width:0}
 main .cdc-fields :is(select,input){box-sizing:border-box;width:100%;min-width:0;border:1px solid #dce5f0;border-radius:8px;background:white;padding:10px;font-size:14px;min-height:44px}
 main .cdc-toolbar{display:flex;gap:9px;flex-wrap:wrap;margin:13px 0}
 main :is(.cdc-fields,.cdc-toolbar) button:not([hidden]){justify-self:start;min-height:44px;border:0;border-radius:8px;padding:10px 14px;margin:0!important;background:#1769d2;color:white;font-weight:bold}
 main .cdc-toolbar button:not([hidden]){background:#edf3fb;color:#31516f}
 main .wrap{max-width:100%;overflow:auto}
 main .assessment-sheet :is(th,td){padding:8px 6px;font-size:14px}
 @media(max-width:700px){
 main .cdc-fields{grid-template-columns:minmax(0,1fr);gap:8px}
 main .cdc-fields :is(select,input){font-size:16px;min-height:46px}
 main .cdc-toolbar{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 main .cdc-toolbar button:not([hidden]){width:100%;padding:8px 5px;font-size:13px;overflow-wrap:anywhere}
 main :is(#teacherWorksheet,#portfolioArea,#referenceArea,#localSourceArea){padding:14px!important}
 }
 }`;
 root.append(style);
}
