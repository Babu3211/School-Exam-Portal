// Presentation only for authenticated native academic workspaces. No finance frames or data services.
import {classifySaveLabel} from './save-control-presentation.mjs';
import {desktopLayoutStyle} from './desktop-layout-style.mjs';
import {installTidyPresentation} from './tidy-presentation.mjs';
export const NATIVE_ACADEMIC_ROUTES=Object.freeze(['school-admin','school-archive','marks-preview','ledger-exceptions','computer-marks','primary-assessment','records','question-paper','teacher-draft-review','staff','subjects','assignments','mark-ledger','mark-entry-ledger','grade-ledger','grade-sheet','attendance','exams','report-preview','school-settings','students','marks-entry','teacher-assigned-class']);
// Ignore data-only table updates unless a control actually changed.
export function academicControlMutation(records,selector){
 const inside=node=>(node?.nodeType===1?node:node?.parentElement)?.closest?.(selector);
 const contains=node=>node?.nodeType===1&&(node.matches(selector)||node.querySelector(selector));
 return records.some(record=>inside(record.target)||(record.type==='childList'&&[...record.addedNodes,...record.removedNodes].some(contains)));
}
// Keep the original details node and controls intact; replace its visible
// disclosure affordance with an accessible V46-style real button.
export function installAcademicActionButtons(root){
 const doc=root.ownerDocument,buttons=new Map();let serial=0;
 const sync=()=>{
  for(const [details,button] of buttons){
   if(!root.contains(details)||!details.matches('main details')||details.closest('#financeRolePanel')||details.hasAttribute('data-keep-native-details')||!details.querySelector(':scope > summary')){
    button.remove();details.removeAttribute('data-academic-button-panel');buttons.delete(details);
   }
  }
  for(const details of root.querySelectorAll('main details')){
   if(details.closest('#financeRolePanel')||details.hasAttribute('data-keep-native-details'))continue;
   const summary=details.querySelector(':scope > summary');if(!summary)continue;
   if(!details.id){do{details.id='academicActionPanel'+(++serial)}while(root.querySelectorAll('[id="'+details.id+'"]').length>1)}
   let button=buttons.get(details);
   if(!button){
    button=doc.createElement('button');button.type='button';button.className='academic-action-button';
    button.setAttribute('aria-controls',details.id);details.before(button);
    details.setAttribute('data-academic-button-panel','');
    button.addEventListener('click',()=>{details.open=!details.open;button.setAttribute('aria-expanded',String(details.open));});
    buttons.set(details,button);
   }
   // A view may move a panel or rebuild its sibling controls without
   // replacing the panel itself. Restore the existing action in place.
   if(details.previousElementSibling!==button)details.before(button);
   if(button.getAttribute('aria-controls')!==details.id)button.setAttribute('aria-controls',details.id);
   const title=summary.textContent.trim();
   if(button.textContent!==title)button.textContent=title;
   if(button.getAttribute('aria-expanded')!==String(details.open))button.setAttribute('aria-expanded',String(details.open));
   const children=[...details.children].filter(n=>n!==summary);
   const hide=details.hidden||(children.length>0&&children.every(n=>n.hidden));
   // Setting the same hidden attribute retriggers the observer in Chromium.
   if(button.hidden!==hide)button.hidden=hide;
  }
 };
 sync();
 // Numeric cells and rows inside an existing disclosure do not change its
 // title, visibility or placement. Keep full reconciliation for structure changes.
 const observer=new MutationObserver(records=>{
  const affectsPanel=records.some(record=>{
   const el=record.target.nodeType===1?record.target:record.target.parentElement;
   if(!el)return false;
   if(el.closest('details > summary')||el.matches('details,.academic-action-button'))return true;
   if(record.type==='attributes')return (record.attributeName==='hidden'&&el.parentElement?.matches('details'))||(record.attributeName==='id'&&el.id==='financeRolePanel')||(record.attributeName==='id'&&record.oldValue==='financeRolePanel');
   if(record.type!=='childList')return false;
   return [...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===1&&(node.matches('details,.academic-action-button')||node.querySelector('details,.academic-action-button')));
  });
  if(affectsPanel)sync();
 });
 observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true,attributeFilter:['hidden','open','data-keep-native-details','id']});
 return ()=>{observer.disconnect();for(const [details,button] of buttons){button.remove();details.removeAttribute('data-academic-button-panel')}buttons.clear();};
}
// Navigation to a real existing form, never an extra save or a new page.
export function addRecordFormButton({root,host,formId,focusId,label,id,allowed}){
 const doc=root.ownerDocument,button=doc.createElement('button');
 button.type='button';button.id=id;button.textContent=label;button.className='record-add-button';button.hidden=!allowed;
 button.onclick=()=>{const form=root.getElementById(formId);if(!allowed||!form||form.hidden||host.closest('[hidden]'))return;form.scrollIntoView({block:'start'});root.getElementById(focusId)?.focus({preventScroll:true});};
 host.prepend(button);return button;
}
// Existing production Rules deliberately prohibit direct record deletion.
// An explicit review shows the selected identity and next action, without
// pretending a delete succeeded, changing the record, or issuing extra reads.
export const PERMANENT_DELETE_WARNING='चेतावनी: चयन गरिएको अभिलेख र त्यससँग सम्बन्धित डाटा स्थायी रूपमा मेटिनेछन्। यो कार्य सामान्य रूपमा Undo गर्न मिल्दैन।';
const reviewCancellation=new WeakMap();
export function clearProtectedRecordReview(root){const box=root.getElementById('protectedRecordReview');if(box){reviewCancellation.get(box)?.();box.remove();}}
export function showProtectedRecordReview({root,anchor,operation,recordLabel,reason,loadImpact=null,executeDelete=null,confirmationText=''}){
 const scope=anchor?.getRootNode?.()??root;
 if(!scope||!anchor?.parentNode)throw Error('Delete review anchor is unavailable');
 clearProtectedRecordReview(scope);
 const doc=root.ownerDocument??root,box=doc.createElement('section'),heading=doc.createElement('h3'),body=doc.createElement('p'),close=doc.createElement('button');
 box.id='protectedRecordReview';box.setAttribute('role','region');box.setAttribute('aria-label',operation+' review');box.setAttribute('aria-live','polite');
 heading.textContent=operation+' review — '+recordLabel;body.textContent=reason+' कुनै अभिलेख परिवर्तन वा मेटाइएको छैन।';
 close.type='button';close.textContent=operation==='Delete'?'Cancel':'Close';close.onclick=()=>box.remove();
 if(operation==='Delete'){
  const warning=doc.createElement('p');warning.className='permanent-delete-warning';warning.textContent=PERMANENT_DELETE_WARNING;
  const unavailable=doc.createElement('p');unavailable.textContent='स्थायी Delete अहिले सक्रिय छैन। सम्बन्धित अभिलेखको पूर्ण जाँच र सुरक्षित कार्यान्वयन प्रमाणित भएपछि मात्र Delete गर्न मिल्नेछ।';
  box.append(heading,warning,body,unavailable,close);
  if(typeof loadImpact==='function'){
   const impact=doc.createElement('p'),inspect=doc.createElement('button'),confirmInput=doc.createElement('input'),execute=doc.createElement('button');
   inspect.type='button';inspect.textContent='Check related records';impact.setAttribute('role','status');
   let controller=null,reviewed=null;reviewCancellation.set(box,()=>controller?.abort());close.onclick=()=>clearProtectedRecordReview(scope);
   inspect.onclick=async()=>{if(controller)return;controller=new AbortController();inspect.disabled=true;impact.textContent='सम्बन्धित अभिलेख जाँच हुँदैछ…';try{
    const result=await loadImpact(controller.signal);
    if(!box.isConnected||controller.signal.aborted)return;
    const count=Object.values(result.counts).reduce((a,b)=>a+b,0);
    reviewed=result;impact.textContent='जाँचमा भेटिएका सम्बन्धित अभिलेख: '+count+(result.candidateCounts?' | मेटाउने प्रस्ताव: '+result.candidateCounts.delete+' | साझा अभिलेख सुधार: '+result.candidateCounts.replace:' | थप जाँच आवश्यक।')+'। '+(result.blockerMessages??[]).join(' ');
    if(executeDelete&&result.reviewFingerprint&&Array.isArray(result.blockerMessages)&&result.blockerMessages.length===0){unavailable.remove();confirmInput.type='text';confirmInput.autocomplete='off';confirmInput.placeholder=confirmationText;confirmInput.setAttribute('aria-label','Type exact permanent Delete confirmation');execute.type='button';execute.textContent='Delete permanently';execute.disabled=true;confirmInput.oninput=()=>{execute.disabled=confirmInput.value!==confirmationText};execute.onclick=async()=>{if(!reviewed||confirmInput.value!==confirmationText||execute.disabled)return;execute.disabled=true;inspect.disabled=true;impact.textContent='स्थायी Delete चल्दैछ…';try{const result=await executeDelete(reviewed,confirmInput.value,controller?.signal);if(!box.isConnected)return;impact.textContent=result.verified?'Delete सम्पन्न र पुनः जाँच सफल भयो।':'Delete को अन्तिम जाँच आवश्यक छ।';if(result.verified)close.textContent='Close';}catch{if(box.isConnected)impact.textContent='Delete सम्पन्न भएन। कुनै सफलता पुष्टि गरिएको छैन।';}finally{if(box.isConnected)inspect.disabled=false;}};box.insertBefore(confirmInput,close);box.insertBefore(execute,close);}
   }catch(error){console.error('V47 Delete review failed',error);if(box.isConnected&&!controller.signal.aborted)impact.textContent='सम्बन्धित अभिलेखको जाँच उपलब्ध भएन। कुनै डाटा मेटाइएको छैन।';}finally{controller=null;if(box.isConnected)inspect.disabled=false;}};
   box.insertBefore(inspect,close);box.insertBefore(impact,close);
  }
 }else box.append(heading,body,close);anchor.before(box);box.scrollIntoView({block:'nearest'});close.focus({preventScroll:true});
}
const styleText=`@media screen{
 :host{display:block;min-width:0;max-width:100%}
 main{min-width:0;box-sizing:border-box;max-width:100%}
 main>section{min-width:0;max-width:100%;box-sizing:border-box}
 main :is(h2,h3,h4){color:#175e9e;overflow-wrap:anywhere}
 main :is(label,p,summary){overflow-wrap:anywhere}
 main :is(input,select,textarea,button){max-width:100%;box-sizing:border-box}
 main :is(.table-scroll,.mobile-table-scroll,.tablewrap){max-width:100%;overflow-x:auto}
 button[data-native-save]{background:#2563eb!important;color:white!important;border-color:#1d4ed8!important}
 button[data-native-save]:disabled{background:#dbeafe!important;color:#365b8c!important;border-color:#bfdbfe!important}
 button:focus-visible{outline:3px solid #93c5fd;outline-offset:2px}
 main button.academic-action-button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;margin:5px 6px 5px 0;padding:8px 14px;background:#fff;color:#175e9e;border:1px solid #9dbbda;border-radius:7px;font-weight:650;text-align:center;white-space:normal;max-width:100%}
 main button.academic-action-button[aria-expanded=true]{background:#175e9e;color:white;border-color:#175e9e}
 main button.academic-action-button[hidden],main button.record-add-button[hidden]{display:none!important}
 main button.record-add-button{background:#1764b2;color:white;border:1px solid #1764b2;min-height:44px;padding:8px 14px;font-weight:650}
 main button.record-edit{background:#fff;color:#1764b2;border:1px solid #1764b2;min-height:44px;margin:4px;padding:8px 14px;font-weight:650}
 main button.record-delete-review{background:#fff;color:#c43b3b;border:1px solid #c43b3b;min-height:44px;margin:4px;padding:8px 14px;font-weight:650}
 main #protectedRecordReview{border:1px solid #d5a5a7;border-radius:8px;padding:10px;margin:8px 0}
 main .permanent-delete-warning{color:#a52929;font-weight:700;line-height:1.5}
 main details[data-academic-button-panel]>summary{display:none!important}
 main details[data-academic-button-panel]:not([open]){display:none!important}
 @media(max-width:560px){main button.academic-action-button{width:100%}}
 @media(max-width:560px){main :is(input:not([type=checkbox]):not([type=radio]),select,textarea){font-size:16px;min-width:0} main button{min-height:40px;white-space:normal}}
}`;
// V46's verified list pattern: a readable 680px table within its own scroll region.
// Academic screens only; official ledger styles, print, question and finance workspaces remain separate.
export const V46_DAILY_ROUTES=Object.freeze(['students','staff','subjects','assignments','exams','attendance','marks-entry','primary-assessment','school-settings','school-admin','school-archive','marks-preview','ledger-exceptions','computer-marks','records','teacher-draft-review','report-preview','teacher-assigned-class']);
export const V46_LIST_ROUTES=Object.freeze(['students','staff','subjects','assignments','exams','attendance','school-admin','school-archive','marks-preview','ledger-exceptions','records','teacher-draft-review']);
const dailyStyle=`@media screen{
 main :is(.tablewrap,.table-wrap,.table-scroll,.mobile-table-scroll,.teacher-table-scroll,.wrap,.scroll,div[style*="overflow:auto"]){min-width:0;max-width:100%;overscroll-behavior-x:contain}
 main>section{border-color:#dce7f3;border-radius:10px;box-shadow:none}
 main>p.warn{font-size:13px;line-height:1.5;padding:8px 10px;margin:6px 0}
 main>section>h2:first-child{margin:0 0 10px}
 main :is(button,input,select,textarea){border-radius:7px}
 main details>summary{min-height:32px;cursor:pointer;color:#175e9e;font-weight:650}
 main :is(p[role=status],p[aria-live]){font-size:13px;line-height:1.5}
 main :is(p[role=status],p[aria-live]):empty{display:none}
 main :is(p[role=status],p[aria-live]){overflow-wrap:break-word}
 main :is(p[role=status],p[aria-live]):not(:empty){margin:6px 0}
 main :is(.student-list-actions,.subject-list-actions,.module-actions,.diagnostic-actions,.form-actions,.workspace-actions) button{white-space:normal}
 main :is(h2,h3,h4){font-weight:700}
 @media(max-width:700px){
  main{padding:8px}
  main>section{padding:10px;margin:8px 0}
  main :is(h2,h3){font-size:17px;line-height:1.4}
  main label:not(#financeRolePanel *){font-weight:600;line-height:1.5;min-width:0;max-width:100%}
  main label:not(#financeRolePanel *)>:is(input:not([type=checkbox]):not([type=radio]),select,textarea){min-height:44px;font-size:16px;min-width:0;max-width:100%}
  main button:not(#financeRolePanel *){min-height:44px}
 }
}`;
const listStyle=`@media screen{
 main :is(.tablewrap,.table-wrap,.table-scroll,.mobile-table-scroll,.teacher-table-scroll,.scroll,div[style*="overflow:auto"]){overflow-x:auto;width:100%;border:1px solid #e4ebf4;border-radius:10px;box-sizing:border-box;-webkit-overflow-scrolling:touch}
 main :is(.tablewrap,.table-wrap,.table-scroll,.mobile-table-scroll,.teacher-table-scroll,.scroll,div[style*="overflow:auto"])>table{min-width:680px;width:100%;border-collapse:collapse}
 main :is(.tablewrap,.table-wrap,.table-scroll,.mobile-table-scroll,.teacher-table-scroll,.scroll,div[style*="overflow:auto"])>table :is(th,td){padding:10px;min-width:80px;overflow-wrap:normal;word-break:normal;font-size:13px}
 main :is(.tablewrap,.table-wrap,.table-scroll,.mobile-table-scroll,.teacher-table-scroll,.scroll,div[style*="overflow:auto"])>table th{background:#f7faff;color:#405c78;font-weight:700}
 @media(max-width:430px){
  main :is(.tablewrap,.table-wrap,.table-scroll,.mobile-table-scroll,.teacher-table-scroll,.scroll,div[style*="overflow:auto"]):not(#financeRolePanel *)>table :is(th,td){padding:8px;line-height:1.45}
  main :is(.tablewrap,.table-wrap,.table-scroll,.mobile-table-scroll,.teacher-table-scroll,.scroll,div[style*="overflow:auto"]):not(#financeRolePanel *)>table td button:not([hidden]){min-height:44px;padding:7px 10px;margin:2px 4px 2px 0}
 }
}`;
// Consistent action geometry, only in native academic screens. Screen-only button rules do not restyle printed reports, question papers,
// finance, or numeric entry fields.
export function academicButtonAlignmentStyle(route){
 if(!NATIVE_ACADEMIC_ROUTES.includes(route)||route==='question-paper')return '';
 return `@media screen{
 main{--academic-action-gap:8px;--academic-action-height:44px}
 main button:not(#financeRolePanel *):not([hidden]){box-sizing:border-box;min-height:var(--academic-action-height);max-width:100%;padding:8px 14px;line-height:1.35;font-size:14px;vertical-align:middle;border-radius:8px;white-space:normal;overflow-wrap:anywhere;align-content:center}
 main :is(.student-list-actions,.subject-list-actions,.diagnostic-actions,.module-actions,.action-row,.form-actions,.toolbar,.actions,.button-row,.action-buttons,.workspace-actions,.mode-buttons,.entry-actions,.grid-actions,.report-actions,.marks-actions,.marks-entry-mode,.marks-excel,.marks-grid-tools,.marks-grid-footer):not(#financeRolePanel *){display:flex;column-gap:var(--academic-action-gap);row-gap:var(--academic-action-gap);align-items:center;justify-content:flex-start;flex-wrap:wrap}
 main :is(.student-list-actions,.subject-list-actions,.diagnostic-actions,.module-actions,.action-row,.form-actions,.toolbar,.actions,.button-row,.action-buttons,.workspace-actions,.mode-buttons,.entry-actions,.grid-actions,.report-actions,.marks-actions,.marks-entry-mode,.marks-excel,.marks-grid-tools,.marks-grid-footer)>button:not([hidden]){margin:0;min-width:0;flex:0 1 auto!important;width:auto!important;max-width:100%;justify-self:start}
 main button+button:not([hidden]){margin-inline-start:var(--academic-action-gap)}
 main button.academic-action-button:not([hidden]){width:auto;max-width:100%}
 main :is(.record-add-button,.record-edit,.record-delete-review){width:auto;flex:0 1 auto}
 main :is(.student-list-actions,.subject-list-actions,.diagnostic-actions,.module-actions,.action-row,.form-actions,.toolbar,.actions,.button-row,.action-buttons,.workspace-actions,.mode-buttons,.entry-actions,.grid-actions,.report-actions,.marks-actions,.marks-entry-mode,.marks-excel,.marks-grid-tools,.marks-grid-footer)>button+button{margin-inline-start:0}
 main td button:not([hidden]){margin:2px 4px 2px 0;min-height:44px;vertical-align:middle}
 main button:is(.record-add-button,.record-edit,.record-delete-review,.academic-action-button){padding:8px 14px;min-height:44px}
 main button[hidden]{display:none!important}
 @media(max-width:700px){main button:not(#financeRolePanel *):not([hidden]){font-size:14px;min-height:44px}main :is(.student-list-actions,.subject-list-actions,.action-row,.form-actions,.toolbar,.actions,.button-row,.action-buttons,.workspace-actions,.mode-buttons,.entry-actions,.grid-actions,.report-actions)>button{flex:0 1 auto}main :is(.student-list-actions,.subject-list-actions) label{flex:1 1 100%}}
 }`;
}
// Screen-only phone geometry. Never rearrange official report content, entry cells,
// finance controls, or the dedicated Marks Entry toolbars.
export function phoneAcademicPresentationStyle(route){
 if(!NATIVE_ACADEMIC_ROUTES.includes(route)||route==='question-paper')return '';
 const report=['mark-ledger','mark-entry-ledger','grade-ledger','grade-sheet'].includes(route);
 const shared=String.raw`@media screen and (max-width:700px){
 main :is(.student-list-actions,.subject-list-actions,.module-actions,.diagnostic-actions,.form-actions,.workspace-actions):not(#financeRolePanel *){display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));align-items:stretch!important;gap:8px;min-width:0}
 main :is(.student-list-actions,.subject-list-actions,.module-actions,.diagnostic-actions,.form-actions,.workspace-actions):not(#financeRolePanel *)>button:not([hidden]){width:100%!important;min-width:0;min-height:44px;justify-self:stretch!important;align-self:stretch!important;margin:0;padding:7px 6px;font-size:13px;line-height:1.35;overflow-wrap:normal}
 main :is(.student-list-actions,.subject-list-actions,.module-actions,.diagnostic-actions,.form-actions,.workspace-actions):not(#financeRolePanel *)>:not(button){grid-column:1/-1;min-width:0;max-width:100%}
 main :is(.student-list-actions,.subject-list-actions,.module-actions,.diagnostic-actions,.form-actions,.workspace-actions):not(#financeRolePanel *)>button:not([hidden]):not(:has(~button:not([hidden]))):not(button:not([hidden])~button){grid-column:1/-1}
 main :is(.student-list-actions,.subject-list-actions,.module-actions,.diagnostic-actions,.form-actions,.workspace-actions):not(#financeRolePanel *)>button:not([hidden]){text-align:center;overflow-wrap:anywhere;word-break:normal}
 @media(max-width:430px){
  main :is(.student-list-actions,.subject-list-actions,.module-actions,.diagnostic-actions,.form-actions,.workspace-actions):not(#financeRolePanel *){gap:8px}
  main :is(.student-list-actions,.subject-list-actions,.module-actions,.diagnostic-actions,.form-actions,.workspace-actions):not(#financeRolePanel *)>button:not([hidden]){padding:7px 6px;line-height:1.4}
 }
 main :is(.student-list-actions,.subject-list-actions) label{min-width:0;margin:0}
 main :is(.student-list-actions,.subject-list-actions) select{width:100%;min-height:44px;font-size:16px}
 main #catalogWork :is(#subjectAssessmentSettingsLink,#subjectStreamLink):not([hidden]){display:inline-flex;align-items:center;min-height:44px;max-width:100%;box-sizing:border-box;padding:7px 10px;border:1px solid #bdd4eb;border-radius:8px;color:#175e9e;text-decoration:none;font-size:13px;font-weight:650}
 main #catalogWork :is(#catalogMode,#catalogStatus){font-size:12px;line-height:1.45;margin:6px 0}
 main :is(.student-list-actions,.subject-list-actions)>button[hidden]{display:none!important}
}`;
 const reports=String.raw`@media screen and (max-width:700px){
 main>section{padding:9px;margin:6px 0}
 main>p.report-compact-notice{font-size:12px;line-height:1.45;padding:6px 9px;margin:4px 0 6px}
 main .report-tabs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 8px}
 main .report-tabs a{min-width:0;min-height:44px;box-sizing:border-box;font-size:13px;line-height:1.3;padding:7px 6px;text-align:center}
 main .report-filters{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
 main .report-source-field,main .report-filters>label:has(>#term){grid-column:1/-1}
 main .report-filters label{font-size:12px;min-width:0}
 main .report-filters select{min-height:44px;font-size:16px;padding:6px 8px}
 main .report-actions{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:stretch!important;margin:8px 0}
 main .report-actions>button:not([hidden]){width:100%!important;min-width:0;min-height:44px;justify-self:stretch!important;align-self:stretch!important;margin:0;padding:7px 6px;font-size:13px;line-height:1.35;overflow-wrap:anywhere;word-break:normal;text-align:center}
 main :is(#gradeOutput,#partialHistoryTable){min-width:0;max-width:100%;overflow-x:auto;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}
 main :is(#gradeOutput,#partialHistoryTable) table{width:max-content;min-width:100%}
 main :is(#gradeOutput,#partialHistoryTable) :is(th,td){overflow-wrap:normal;word-break:normal}
 main #sheetArea iframe{max-width:100%;box-sizing:border-box}
 main :is(#verifiedLabel,#progress,#message,#sheetStatus,.report-scroll-hint){font-size:12px;line-height:1.45;margin:6px 0}
 main :is(#progress,#message,#sheetStatus):empty{display:none}
 main #reportArea>details{padding:8px;margin:8px 0}
}`;
 return shared+(report?reports:'');
}

export function dailyPresentationStyle(route){
 return (V46_DAILY_ROUTES.includes(route)?dailyStyle:'')+(V46_LIST_ROUTES.includes(route)?listStyle:'');
}

export function nativeAcademicRoute(pathname){
 const name=String(pathname).split('/').pop().replace(/\.html$/,'');
 return String(pathname).endsWith('.html')&&NATIVE_ACADEMIC_ROUTES.includes(name)?name:null;
}
export function installNativeAcademicPresentation({host,pathname}){
 if(!nativeAcademicRoute(pathname))return ()=>{};
 const root=host.firstElementChild?.shadowRoot;
 if(!root)return ()=>{};
 const doc=host.ownerDocument,style=doc.createElement('style');
 style.id='nativeAcademicPresentation';style.textContent=styleText+dailyPresentationStyle(nativeAcademicRoute(pathname))+academicButtonAlignmentStyle(nativeAcademicRoute(pathname))+phoneAcademicPresentationStyle(nativeAcademicRoute(pathname))+desktopLayoutStyle;root.append(style);
 const stopTidy=installTidyPresentation({root,route:nativeAcademicRoute(pathname),doc});
 const stopActions=nativeAcademicRoute(pathname)==='question-paper'?()=>{}:installAcademicActionButtons(root);
 const original=new WeakMap();
 function decorate(button){
  if(!root.contains(button)||button.classList.contains('academic-action-button'))return;
  const label=button.textContent.replace(/\s+/g,' ').trim(),prior=original.get(button);
  if(prior&&label==='Save')return;
  const decision=classifySaveLabel(label);
  if(prior){
   if(prior.title&&button.getAttribute('title')===prior.label)button.removeAttribute('title');
   if(prior.aria&&button.getAttribute('aria-label')===prior.label)button.removeAttribute('aria-label');
   original.delete(button);
  }
  if(!decision.save){button.removeAttribute('data-native-save');return}
  if(!button.hasAttribute('data-native-save'))button.setAttribute('data-native-save','');
  // Preserve explicit draft/publication/verification/review distinctions and disabled actions.
  if(!decision.shorten||button.disabled||button.children.length||label==='Save')return;
  const title=!button.hasAttribute('title'),aria=!button.hasAttribute('aria-label');
  if(title)button.title=label;
  if(aria)button.setAttribute('aria-label',label);
  original.set(button,{label,title,aria});button.textContent='Save';
 }
 for(const button of root.querySelectorAll('button'))decorate(button);
 // Recheck only changed controls, not every button in a large student table.
 const observer=new MutationObserver(records=>{
  const changed=new Set();
  for(const record of records){
   const target=record.target.nodeType===1?record.target:record.target.parentElement;
   const button=target?.closest('button');if(button)changed.add(button);
   if(record.type==='childList')for(const node of record.addedNodes){
    if(node.nodeType!==1)continue;
    if(node.matches('button'))changed.add(node);
    for(const child of node.querySelectorAll('button'))changed.add(child);
   }
  }
  for(const button of changed)decorate(button);
 });
 observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['disabled']});
 return ()=>{observer.disconnect();stopTidy();stopActions();style.remove()};
}
