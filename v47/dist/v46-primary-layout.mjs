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
 // Keep the original controls and their IDs; only arrange their presentation.
 const details=(id,title,nodes)=>{
  // Explicit disclosure button and hidden content work inside the native
  // shadow-root workspace without depending on nested details rendering.
  const panel=doc.createElement('div'),toggle=doc.createElement('button'),content=doc.createElement('div');
  panel.id=id;panel.className='cdc-panel';
  toggle.type='button';toggle.className='cdc-panel-toggle';toggle.textContent=title;
  content.id=id+'Content';content.className='cdc-panel-content';content.hidden=true;
  toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',content.id);
  toggle.onclick=()=>{const open=content.hidden;content.hidden=!open;toggle.setAttribute('aria-expanded',String(open));};
  const first=nodes[0];first.before(panel);panel.append(toggle,content);content.append(...nodes);
  return panel;
 };
 const range=(first,last)=>{
  const nodes=[];for(let n=first;n;n=n.nextElementSibling){nodes.push(n);if(n===last)return nodes;}
  throw Error('Assessment section boundary missing');
 };
 const toolbar=(ids,labels)=>{
  const buttons=ids.map(get),bar=doc.createElement('div');bar.className='cdc-toolbar';
  buttons[0].before(bar);bar.append(...buttons);
  if(labels)buttons.forEach((button,i)=>{button.title=button.textContent;button.textContent=labels[i]});
  return bar;
 };
 const wrap=id=>get(id).closest('.wrap');
 const admin=get('adminDraftArea');
 const headings=Array.from(admin.children).filter(n=>n.tagName==='H3');
 if(headings.length!==4)throw Error('Assessment report section boundary changed');
 const [annualHeading,reviewHeading,classHeading,subjectHeading]=headings;
 const indicatorHeading=Array.from(portfolio.children).find(n=>n.tagName==='H3');
 const migratedHeading=Array.from(admin.children).find(n=>n.tagName==='H4');
 const annualTable=wrap('annualReviewRows'),migratedTable=wrap('annualMigratedRows');
 const reviewTable=wrap('adminDraftRows');
 const ordinaryButtons=['portfolioPrintOrdinary','portfolioWordOrdinary','portfolioExport'];
 const indicatorButtons=['portfolioPrintIndicators','portfolioWordIndicators','indicatorExport'];
 // Move each export to its relevant result, instead of displaying seven large actions up front.
 const ordinaryExport=toolbar(ordinaryButtons,['PDF','Word','Excel']);
 wrap('portfolioRows').after(ordinaryExport);
 details('cdcPortfolioExports','Export Portfolio',[ordinaryExport]);
 const indicatorBar=toolbar(indicatorButtons,['PDF','Word','Excel']);
 indicatorHeading.after(get('indicatorRead'),indicatorBar);
 get('indicatorRead').textContent='View Indicators';
 details('cdcIndicatorPanel','Our Surroundings — Indicators',[indicatorHeading,get('indicatorRead'),indicatorBar,wrap('indicatorRows')]);
 indicatorHeading.remove();
 // Each review opens on demand, with a shared student selection above.
 const annual=details('cdcAnnualPanel','Annual Progress',range(annualHeading,annualTable));
 annualHeading.remove();
 group(['annualOperatingDays','annualRegisterSource']);
 const annualFields=get('annualOperatingDays').closest('.cdc-fields');
 const attendanceNote=annualFields.nextElementSibling;
 details('cdcAttendanceOptions','Attendance details (optional)',[annualFields,...(attendanceNote?.tagName==='P'?[attendanceNote]:[])]);
 const annualExport=toolbar(['annualReviewPrint','annualReviewWord','annualReviewExcel'],['PDF','Word','Excel']);
 details('cdcAnnualExports','Export Annual Progress',[annualExport]);
 annualTable.after(migratedHeading,get('annualMigratedStatus'),migratedTable);
 details('cdcMigratedPanel','V46 — Historical Records',[migratedHeading,get('annualMigratedStatus'),migratedTable]);migratedHeading.remove();
 const review=details('cdcTeacherReview','Teacher Draft Review',range(reviewHeading,reviewTable));
 reviewHeading.remove();
 group(['adminDraftLoad','adminDraftTeacher','adminDraftSubject','adminDraftOpen','adminDraftTheme']);
 const reviewExport=toolbar(['adminDraftPrint','adminDraftWord','adminDraftExcel'],['PDF','Word','Excel']);
 const classExport=toolbar(['adminClassPrint','adminClassWord','adminClassExcel'],['PDF','Word','Excel']);
 details('cdcReviewExports','Export selected student',[reviewExport]);
 details('cdcClassExports','Export all students',[classExport]);
 // Keep selected draft result next to its View button.
 get('adminDraftRead').after(get('adminDraftStatus'),reviewTable);
 const classPanel=details('cdcClassCoveragePanel','Class Coverage',range(classHeading,wrap('adminClassCoverageRows')));classHeading.remove();
 const subjectPanel=details('cdcSubjectCoveragePanel','Subject Coverage',range(subjectHeading,wrap('adminSubjectCoverageRows')));subjectHeading.remove();
 const progressEnd=wrap('adminProgressRows');
 const progress=details('cdcProgressPanel','Subject Progress',range(get('adminDraftProgress'),progressEnd));
 const progressExport=toolbar(['adminProgressPrint','adminProgressWord','adminProgressExcel'],['PDF','Word','Excel']);
 details('cdcProgressExports','Export Subject Progress',[progressExport]);
 details('cdcAdvancedPanel','More Tools',[classPanel,subjectPanel,progress]);
 // Hide empty grid headers; the existing status message remains visible.
 for(const bodyId of ['portfolioRows','indicatorRows','annualReviewRows','annualMigratedRows','adminDraftRows','adminClassCoverageRows','adminSubjectCoverageRows','adminProgressRows','localSourceRows','rows']){
  wrap(bodyId).classList.add('cdc-result');
 }
 group(['localSourceGrade','localSourceLoad','localSourceSubject','localSourceOpen']);
 // Short labels keep controls legible while retaining their original actions.
 get('portfolioRead').textContent='View Portfolio';
 get('adminDraftLoad').textContent='Load Teachers & Subjects';
 get('annualReviewRead').textContent='View Annual Progress';
 get('adminDraftProgress').textContent='View Subject Progress';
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
 main,main section,main .cdc-panel,main .wrap{box-sizing:border-box;min-width:0;max-width:100%}
 main .wrap{width:100%;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}
 main .wrap table:not(.assessment-sheet):not(.class-matrix-table){width:max-content;min-width:100%;table-layout:auto}
 main .wrap table:not(.assessment-sheet):not(.class-matrix-table) th{white-space:nowrap;word-break:normal;overflow-wrap:normal}
 main .wrap table:not(.assessment-sheet):not(.class-matrix-table) td{min-width:75px;max-width:320px;white-space:normal;overflow-wrap:break-word;word-break:normal}
 main .cdc-result:has(tbody:empty){display:none}
 main .cdc-panel{border:1px solid #dce5f0;border-radius:9px;padding:0 10px;margin:10px 0;background:#fff}
 main .cdc-panel>button.cdc-panel-toggle{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:44px;text-align:left;padding:12px 2px;margin:0;border:0;border-radius:0;background:transparent;color:#17466e;font-size:14px;font-weight:650;line-height:1.4;cursor:pointer}
 main .cdc-panel>button.cdc-panel-toggle::after{content:'▸';flex-shrink:0}
 main .cdc-panel>button.cdc-panel-toggle[aria-expanded="true"]{border-bottom:1px solid #e4ebf4;margin-bottom:10px}
 main .cdc-panel>button.cdc-panel-toggle[aria-expanded="true"]::after{content:'▾'}
 main .cdc-panel-content{min-width:0;max-width:100%}
 main .cdc-panel-content[hidden]{display:none!important}
 main .cdc-panel p.note{font-size:13px;line-height:1.5;margin:8px 0;padding:8px}
 main :is(#portfolioArea,#teacherWorksheet,#localSourceArea) :is(button,select,input,textarea){box-sizing:border-box;max-width:100%;min-width:0}
 main :is(#portfolioArea,#teacherWorksheet,#localSourceArea) button{margin:4px 0;min-height:40px;white-space:normal;overflow-wrap:normal;border-radius:8px;padding:8px 12px;font-size:13px}
 main :is(#annualReviewRead,#adminDraftLoad,#adminDraftOpen,#adminDraftRead,#adminClassCoverage,#adminSubjectCoverage,#adminDraftProgress,#indicatorRead):enabled{background:#1769d2;color:#fff;border-color:#1769d2;font-weight:600}
 main button:disabled{opacity:.55;cursor:not-allowed}
 main :is(#localSourceSave,#teacherSaveDraft,#teacherMatrixSave):enabled{background:#1769d2;color:#fff}
 main .cdc-fields label{width:100%}
 main #localSourceText{width:100%;box-sizing:border-box}
 main .cdc-access{padding:8px;font-size:12px}
 main #status{font-size:13px}
 main #identity{font-size:13px}
 main .assessment-sheet :is(th,td){padding:8px 6px;font-size:14px}
 @media(max-width:700px){
 main .cdc-fields{grid-template-columns:minmax(0,1fr);gap:8px}
 main .cdc-fields :is(select,input){font-size:16px;min-height:46px}
 main .cdc-toolbar{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
 main .cdc-toolbar button:not([hidden]){width:100%;padding:8px 5px;font-size:13px;overflow-wrap:normal}
 main :is(#teacherWorksheet,#portfolioArea,#referenceArea,#localSourceArea){padding:14px!important}
 }
 }`;
 root.append(style);
}
