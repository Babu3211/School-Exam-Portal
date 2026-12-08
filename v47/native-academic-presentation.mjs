// Presentation only for authenticated native academic workspaces. No finance frames or data services.
import {classifySaveLabel} from './save-control-presentation.mjs';
export const NATIVE_ACADEMIC_ROUTES=Object.freeze(['school-admin','school-archive','marks-preview','ledger-exceptions','computer-marks','primary-assessment','records','question-paper','teacher-draft-review','staff','subjects','assignments','mark-ledger','mark-entry-ledger','grade-ledger','grade-sheet','attendance','exams','report-preview','school-settings','students','marks-entry','teacher-assigned-class']);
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
 @media(max-width:560px){main :is(input:not([type=checkbox]):not([type=radio]),select,textarea){font-size:16px;min-width:0} main button{min-height:40px;white-space:normal}}
}`;
export function nativeAcademicRoute(pathname){
 const name=String(pathname).split('/').pop().replace(/\.html$/,'');
 return String(pathname).endsWith('.html')&&NATIVE_ACADEMIC_ROUTES.includes(name)?name:null;
}
export function installNativeAcademicPresentation({host,pathname}){
 if(!nativeAcademicRoute(pathname))return ()=>{};
 const root=host.firstElementChild?.shadowRoot;
 if(!root)return ()=>{};
 const doc=host.ownerDocument,style=doc.createElement('style');
 style.id='nativeAcademicPresentation';style.textContent=styleText;root.append(style);
 const original=new WeakMap();
 function decorate(){
  for(const button of root.querySelectorAll('button')){
   const label=button.textContent.replace(/\s+/g,' ').trim(),prior=original.get(button);
   if(prior&&label==='Save')continue;
   const decision=classifySaveLabel(label);
   if(!decision.save){button.removeAttribute('data-native-save');original.delete(button);continue}
   button.setAttribute('data-native-save','');
   // Preserve explicit draft/publication/verification/review distinctions and disabled actions.
   if(!decision.shorten||button.disabled||button.children.length||label==='Save')continue;
   if(!button.hasAttribute('title'))button.title=label;
   if(!button.hasAttribute('aria-label'))button.setAttribute('aria-label',label);
   original.set(button,label);button.textContent='Save';
  }
 }
 decorate();
 const observer=new MutationObserver(decorate);
 observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['disabled']});
 return ()=>{observer.disconnect();style.remove()};
}
