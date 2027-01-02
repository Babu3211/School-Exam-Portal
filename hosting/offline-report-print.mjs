// Browser-only, original V47 A4 print helpers; no new grade calculations.
import {ledgerPrintHtml,singleSheetA4,withSchoolLogo} from '../v47/report-print.mjs';
import {v46LedgerHeadingHtml,V46_LEDGER_HEADING_CSS} from '../v47/v46-ledger-layout.mjs';
import {checkedReportData} from './offline-report-contract.mjs';
const csp='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">';
export function renderOfflineReport(doc,snapshot,studentId=null){
 const data=checkedReportData(snapshot.data);
 if(studentId!==null){
  const sheet=data.sheets.find(s=>s.id===studentId);if(!sheet)throw Error('Student not included in verified offline report');
  return singleSheetA4(doc,withSchoolLogo(sheet.html,data.logo)).replace('<head>','<head>'+csp);
 }
 const table=doc.createElement('table'),head=doc.createElement('thead'),body=doc.createElement('tbody');head.innerHTML=data.ledger.head;body.innerHTML=data.ledger.body;table.append(head,body);
 const heading=v46LedgerHeadingHtml({school:{...data.school,logoDataUrl:data.logo},classNo:snapshot.selection.classId,term:snapshot.selection.term,mode:'grade'}).replace('</div>','<p style="font-size:8pt;color:#8a1d28;font-weight:bold">OFFLINE COPY — INTERNAL ONLY — NOT OFFICIAL — Snapshot '+new Date(snapshot.issuedAt).toISOString()+'</p></div>');
 return ledgerPrintHtml(doc,{table,heading,headingCss:V46_LEDGER_HEADING_CSS,schoolCode:snapshot.scope.schoolId,title:'Grade Ledger — Class '+snapshot.selection.classId}).replace('<head>','<head>'+csp);
}
// Check device grant again for every open/print. Caller must clear these
// sensitive sandbox frames on logout, school switch and lease expiration.
export async function showOfflineReport({device,selection,studentId=null,frame}){
 if(!frame||frame.tagName!=='IFRAME')throw Error('Sandboxed print frame required');
 frame.removeAttribute('srcdoc');frame.hidden=true;
 const snapshot=await device.cachedReport(selection),html=renderOfflineReport(frame.ownerDocument,snapshot,studentId);
 frame.setAttribute('sandbox','allow-same-origin allow-modals');frame.srcdoc=html;frame.hidden=false;
 return {issuedAt:snapshot.issuedAt,expiresAt:snapshot.expiresAt};
}
