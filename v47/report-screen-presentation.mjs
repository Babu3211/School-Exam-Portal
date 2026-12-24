// Screen-only ledger presentation; no record or grading changes.
export const REPORT_SCREEN_STYLE=`@media screen {
 main,section,#reportArea,#ledgerArea,#partialHistoryArea,#gradeOutput,#partialHistoryTable{box-sizing:border-box;min-width:0;max-width:100%}
 #gradeOutput,#partialHistoryTable{display:block;width:100%;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch;touch-action:pan-x pan-y}
 :is(#gradeOutput,#partialHistoryTable) table{width:max-content;min-width:0;max-width:none;table-layout:auto;border-collapse:collapse;font-size:13px}
 :is(#gradeOutput,#partialHistoryTable) :is(th,td){min-width:0;max-width:220px;overflow-wrap:normal;word-break:normal;white-space:normal;padding:5px 7px;vertical-align:middle;text-align:center}
 /* A heading is only as wide as its longest word: columns follow the marks, close together. */
 :is(#gradeOutput,#partialHistoryTable) td{white-space:nowrap}
 :is(#gradeOutput,#partialHistoryTable) th{width:1px;background:#eaf3fd;color:#174c85;font-weight:650}
 #reportArea label,#reportArea details,#sheetArea label{box-sizing:border-box;min-width:0;max-width:100%}
 #reportArea :is(select,input,button),#sheetArea :is(select,input,button){box-sizing:border-box;max-width:100%;min-width:0}
 #reportArea label>select,#sheetArea label>select{width:100%}
 .report-source-field{display:flex;flex-direction:column;margin:8px 0;max-width:100%}
 .report-compact-notice{margin:0 0 8px;padding:7px 10px;font-size:12px;line-height:1.45}
 .report-scroll-hint{font-size:12px;color:#465e78;margin:5px 0 8px}
 #reportArea #progress,#message{font-size:13px;line-height:1.55}
 #reportArea details{margin:8px 0 0;padding:8px 10px}
 @media(max-width:560px){
   main>section{padding:10px;margin:8px 0}
   #reportArea label>select,#sheetArea label>select{min-height:44px;font-size:16px}
   #reportArea .report-actions button{min-height:44px}
   .report-filters,.report-actions{gap:6px}
   .report-actions{margin:8px 0}
   #reportArea #verifiedLabel{font-size:12px;margin:0 0 8px;overflow-wrap:anywhere}
 }
}`;
export function installReportScreenStyle(root){
 const doc=root.ownerDocument??root,style=doc.createElement('style');
 style.id='v47ReportScreenStyle';style.textContent=REPORT_SCREEN_STYLE;
 (root.head??root).append(style);
 return ()=>style.remove();
}
