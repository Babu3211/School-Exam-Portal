// Clean, simple screens (owner request 2026-12-24). Presentation only: every control keeps its id, handler,
// value and permission. Rarely used parts move behind one button; nothing is removed from a page.
const LIST_ROUTES=['students','staff','subjects','exams','school-admin','assignments'];
// Routine confirmations that need nothing from the user. Errors and every other message stay visible.
const QUIET=[/^विद्यालय प्रमाणित भयो।$/,/^विद्यालयको विवरण प्रमाणित भयो।$/,/^\d+ सदस्य लोड भए।$/,/^स्रोत सूची खुल्यो।/,/^School Admin — परीक्षा अवधि सिर्जना गर्न मिल्छ।$/,/^School Admin may edit this school profile\./,/^हेर्न मात्र मिल्ने प्रतिवेदनका विवरण लोड भए।/];
export const isQuietMessage=text=>QUIET.some(pattern=>pattern.test(String(text??'').replace(/\s+/g,' ').trim()));
const shared=`@media screen{
 :host{background:transparent!important}
 main>section{margin:0 0 12px}
 main>p:is(.warn,.warning){background:transparent;border:0;padding:0 2px;margin:0 0 8px;color:#4a6078;font-size:13px;line-height:1.5}
 [data-tidy-quiet],main>section:has(>[data-tidy-quiet]:only-child){display:none!important}
 @media(max-width:700px){main{padding:0}}
}`;
const outlined='background:#fff;color:#1764b2;border:1px solid #9dbbda;font-weight:600';
// One filled button per list (Add); the rest are outlined so the main action is seen first.
const lists=`@media screen{
 main :is(#refresh,#refreshCatalog,#exportExcel,#exportAllExcel,#studentExcelAction,#sampleExcel,#nepaliNamesAction,#exportAll,#staffExcelAction,#downloadStaffTemplate){${outlined}}
}`;
const byRoute={
 'school-admin':`@media screen{#schoolTitle{display:none}}`,
 students:`@media screen{#recordsArea #heading{display:none}}`,
 staff:`@media screen{#records>#heading{display:none}}`,
 subjects:`@media screen{#catalogWork>h2:first-child{display:none}}`,
 exams:`@media screen{
 #work>#heading{display:none}
 @media(max-width:700px){#work>label>#term{display:block;width:100%;min-height:44px;margin-top:4px}}
 #terms{list-style:none;margin:0;padding:0;border:1px solid #e4ebf4;border-radius:10px;overflow:hidden}
 #terms>li{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px;padding:6px 12px;border-bottom:1px solid #e4ebf4;font-weight:600}
 #terms>li:last-child{border-bottom:0}#terms>li:nth-child(even){background:#f7faff}
 p:has(>#examMarksLink){margin:0 0 8px}
}`,
 'school-settings':`@media screen{
 #settings>dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 14px;margin:0 0 8px;font-size:14px}
 #settings>dl :is(dt,dd){margin:0}#settings>dl dt{color:#4a6078;font-weight:600}#settings>dl dd{font-weight:600}
 #settings>dl :is(#role,dt:has(+#role)){display:none}
 #settings>p.warning{background:transparent;padding:0;margin:0 0 12px;color:#4a6078;font-size:13px}
}`,
 'report-preview':`@media screen{
 .tidy-pick{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;max-width:560px}
 .tidy-pick label{margin:0;font-weight:600;font-size:13px}
 .tidy-pick select{display:block;box-sizing:border-box;width:100%;min-height:44px;margin-top:4px;padding:8px;font:inherit;font-size:16px;border:1px solid #b9c9d9;border-radius:8px;background:#fff}
 table:has(>#summaryRows:empty){display:none}
 #summaryRun{margin-top:10px}
 #tidyReportMore{border-top:1px solid #e1e8f0;margin-top:10px;padding-top:6px}
}`,
 'question-paper':`@media screen{
 #resourceArea details.tidy-more{border:1px solid #d8e2ee;border-radius:10px;margin:10px 0;padding:0 12px;background:#fff}
 #resourceArea details.tidy-more>summary{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:48px;cursor:pointer;list-style:none;color:#145495;font-weight:700}
 #resourceArea details.tidy-more>summary::-webkit-details-marker{display:none}
 #resourceArea details.tidy-more>summary::after{content:"›";font-size:22px;line-height:1;transition:transform .15s}
 #resourceArea details.tidy-more[open]>summary::after{transform:rotate(90deg)}
 #tidyOther>details.tidy-more>section{border:0;padding:0;margin:0 0 12px}
 #tidyOther>details.tidy-more>section>h3:first-child{display:none}
 #tidyOther>details.tidy-more:has(>section[hidden]){display:none}
 #grade9CurriculumTopics label{display:flex;flex-direction:row;align-items:center;gap:8px}
 main>header{display:none}
 #cdcModelArea{border:0;padding:0;margin:0;overflow:visible}#cdcModelArea h2{margin-top:0}#cdcModelStatus{scroll-margin-top:120px}
 #resourceArea>#tidyOther{margin-top:28px}#practiceDutyNotice:empty{display:none}
 @media(max-width:700px){#resourceArea{padding:14px}}
}`
};
export function tidyStyle(route){return shared+(LIST_ROUTES.includes(route)?lists:'')+(byRoute[route]??'')}
function fold(doc,title,nodes,id){
 const details=doc.createElement('details'),summary=doc.createElement('summary');
 details.id=id;details.className='tidy-more';summary.textContent=title;
 nodes[0].before(details);details.append(summary,...nodes);return details;
}
const arrange={
 'school-settings'(root){
  const settings=root.getElementById('settings'),notice=root.querySelector('main>p.warning'),list=settings?.querySelector('dl');if(!list||!notice)return;
  settings.querySelector('h2').textContent='विद्यालयको विवरण';settings.querySelector('h3').textContent='नाम र ठेगाना';
  notice.textContent='IEMIS ID, दर्ता नाम र अवस्था Super Admin ले मात्र बदल्छन्।';list.after(notice);
 },
 'report-preview'(root,doc){
  const $=id=>root.getElementById(id),report=$('report');if(!report)return;
  const field=id=>$(id).closest('label'),pick=doc.createElement('div');pick.className='tidy-pick';
  report.querySelector('h2').textContent='कक्षा र परीक्षाको ग्रेड';
  $('summaryRun').before(pick);pick.append(field('summaryClass'),field('summaryExam'));
  const publication=[...report.children].find(node=>node.tagName==='P'&&/^Publication allowed/.test(node.textContent));
  const rest=[$('school'),$('counts').closest('table'),field('summaryAnnual'),field('coverageSection'),field('coverageSubject'),$('coverageRun'),$('coverageResult'),$('audit'),...(publication?[publication]:[])];
  const marker=doc.createElement('span');report.append(marker);
  const more=fold(doc,'थप जाँच र अभिलेख संख्या',[marker],'tidyReportMore');marker.remove();more.append(...rest);
 },
 'question-paper'(root,doc){
  const $=id=>root.getElementById(id),area=$('resourceArea');if(!area)return;
  const heading=[...area.children].find(node=>node.tagName==='H2'),note=heading.nextElementSibling,grade=$('grade').closest('label');
  heading.remove();$('practiceDutyNotice').after(grade);
  fold(doc,'CDC स्रोत सूची',[note,$('sourceStatus'),$('sourceList')],'tidySources');
  fold(doc,'Class 9 — Specification Grid',[$('grade9GridLibraryArea')],'tidyGrade9Grid');
  fold(doc,'Computer Science — Specification Grid (50 अङ्कको अभ्यास)',[$('computerGridArea')],'tidyComputerGrid');
  fold(doc,'Class 9 Optional Mathematics — अभ्यासपत्र (75 अङ्क)',[$('mathPracticeArea')],'tidyMathPractice');
  fold(doc,'Class 9 — विषय र Topic छानेर अभ्यासपत्र',[$('grade9CurriculumArea')],'tidyCurriculum');
  // The page is the paper maker; sources and the older practice tools wait behind one closed line.
  const notice=root.querySelector('main>.warn'),rest=[...area.children].slice([...area.children].indexOf($('practiceDutyNotice'))+1);
  fold(doc,'अन्य सामग्री (CDC स्रोत र पुराना अभ्यास)',[...rest],'tidyOther').querySelector('summary').after(notice);
 }
};
// Runs once on a freshly rendered page, before its controller can receive data.
export function installTidyPresentation({root,route,doc}){
 const style=doc.createElement('style');style.id='tidyPresentation';style.textContent=tidyStyle(route);root.append(style);
 arrange[route]?.(root,doc);
 const mark=node=>{const quiet=isQuietMessage(node.textContent);if(node.hasAttribute('data-tidy-quiet')!==quiet)node.toggleAttribute('data-tidy-quiet',quiet)};
 const notes=root.querySelectorAll('#message,#examRoleNotice,#profileAccess'),watch=new MutationObserver(records=>{for(const record of records)mark(record.target.nodeType===1?record.target:record.target.parentElement)});
 for(const note of notes){mark(note);watch.observe(note,{childList:true,characterData:true,subtree:true})}
 return ()=>{watch.disconnect();style.remove()};
}
