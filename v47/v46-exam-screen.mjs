// V46 .panel, .fields, .toolbar and .btn tokens. Keep print layouts independent.
export const examScreen=`@media screen {
 main.v46-exam{--blue:#1769d2;--line:#e4ebf4;color:#18344d;font:15px/1.45 system-ui,sans-serif}
 main.v46-exam :is(#work,#reportArea,#ledgerArea,#sheetArea){
  box-sizing:border-box;background:white;border:1px solid var(--line);border-radius:13px;
  padding:17px!important;min-width:0;margin:8px 0;box-shadow:0 4px 14px #12345b0a
 }
 main.v46-exam :is(#work,#reportArea) :is(.marks-filters,.report-filters){
  display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px;margin:0
 }
 main.v46-exam :is(.marks-filters,.report-filters,#sheetArea) label:not([hidden]){
  display:flex;flex-direction:column;gap:7px;font-size:13px;font-weight:bold;color:#53677e;margin:0;min-width:0
 }
 main.v46-exam :is(.marks-filters,.report-filters,#sheetArea) select,
 main.v46-exam #v46GridSearch{
  box-sizing:border-box;width:100%;min-width:0;min-height:44px;padding:10px 11px;
  border:1px solid #dce5f0;border-radius:8px;color:#193550;background:#fff;font-size:14px
 }
 main.v46-exam :is(#work,#reportArea) :is(.marks-entry-mode,.marks-grid-tools,.report-actions,.report-tabs){
  display:flex!important;align-items:center;flex-wrap:wrap;gap:8px;margin:13px 0
 }
 main.v46-exam #reportArea .report-tabs a,
 main.v46-exam :is(#work,#reportArea,#sheetArea,#ledgerArea) :is(.marks-grid-tools,.marks-entry-mode,.report-actions,.marks-grid-footer) button:not([hidden]),
 main.v46-exam :is(#exportExcel,#previewSheet,#printSheet,#saveSheetJpeg,#printLedger,#printClassSheets,#wallClass,#wallAll):not([hidden]){
  box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;
  background:#edf3fb;color:#31516f;border:0;border-radius:8px;font:bold 13px/1.35 system-ui,sans-serif;
  padding:10px 14px;text-align:center;text-decoration:none;min-height:44px;min-width:0;
  width:auto!important;margin:0!important;grid-column:auto;cursor:pointer
 }
 main.v46-exam #reportArea .report-tabs a[aria-current],
 main.v46-exam #reportArea .report-actions #load,
 main.v46-exam #work :is(.marks-grid-tools,.marks-grid-footer,.marks-entry-mode) button:is(#v46GridLoad,#v46GridSave,[aria-pressed=true]),
 main.v46-exam #sheetArea #previewSheet{background:var(--blue)!important;color:white!important}
 main.v46-exam :is(button,a,select,input):focus-visible{outline:3px solid #559ce6;outline-offset:2px}
 main.v46-exam #reportArea .report-actions #cancel:disabled{display:none!important}
 main.v46-exam #reportArea .report-actions:has(#cancel:disabled) #load{grid-column:auto;max-width:none!important}
 main.v46-exam #reportArea .report-tabs{border-top:1px solid var(--line);padding-top:12px;margin-bottom:0}
 main.v46-exam #work .marks-filters label:has(#subjectId){grid-column:1/-1}
 main.v46-exam #work .compact-marks-grid:has(#v46GridBody:empty) :is(.marks-student-search,.marks-grid-footer){display:none!important}
 main.v46-exam :is(#gradeOutput,#v46GridBody .tablewrap){max-width:100%;overflow:auto;max-height:65vh}
 main.v46-exam :is(#gradeOutput,#v46GridBody) thead{position:sticky;top:0;z-index:2;background:#edf3fb}
 main.v46-exam :is(#gradeOutput,#v46GridBody) tbody tr:nth-child(even){background:#f7faff}
 main.v46-exam .grid-subject-unavailable{display:inline-block;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere;margin:4px 6px;padding:5px 8px;border:1px solid #e9cc85;border-radius:7px;color:#71490b;background:#fff8e8;font-size:13px}
 main.v46-exam #sheetArea label:not([hidden]){margin:8px 0}
 @media(max-width:700px){
  main.v46-exam :is(#work,#reportArea,#ledgerArea,#sheetArea){padding:10px!important}
  main.v46-exam :is(#work,#reportArea) :is(.marks-filters,.report-filters){grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px}
  main.v46-exam :is(#work,#reportArea) :is(.marks-filters,.report-filters)>label:has(>:is(#term,#draftTerm)){grid-column:1/-1}
  main.v46-exam :is(.marks-filters,.report-filters,#sheetArea) select{font-size:16px;min-height:46px;padding:7px 5px}
  main.v46-exam :is(#work,#reportArea) :is(.marks-entry-mode,.marks-grid-tools,.report-tabs){
   display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:stretch
  }
  main.v46-exam #reportArea .report-actions #load{flex:1}
  main.v46-exam #ledgerArea>#exportExcel{margin-inline-end:8px}
  main.v46-exam #reportArea .report-tabs a{width:100%!important;align-self:stretch;padding:7px 4px;overflow-wrap:anywhere}
  main.v46-exam #work :is(.marks-grid-tools,.marks-entry-mode)>button:not([hidden]){width:100%!important;padding:8px 4px}
 }
}`;
