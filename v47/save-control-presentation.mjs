// V47 presentation only. Never change handlers, form values, permissions or disabled state.
const selector='button,input[type="submit"],input[type="button"],[role="button"]';
const styleText='[data-v47-save-control]{background:#2563eb!important;color:#fff!important;border-color:#1d4ed8!important}[data-v47-save-control]:not(:disabled):not([aria-disabled="true"]):hover{background:#1d4ed8!important}[data-v47-save-control]:focus-visible{outline:3px solid #93c5fd!important;outline-offset:2px}[data-v47-save-control]:disabled,[data-v47-save-control][aria-disabled="true"]{background:#dbeafe!important;color:#365b8c!important;border-color:#bfdbfe!important}';
// Distinct draft, sample, blocked, review and multi-record operations must not
// appear to be official single-record saves. Keep their explicit safety labels.
export function classifySaveLabel(value){
 const label=String(value??'').replace(/\s+/g,' ').trim();
 const save=/^save\b|^(?:individual|draft|bulk|class) save\b|^review\s*(?:&|and|&amp;)\s*save\b|सुरक्षित\s*(?:गर्नुहोस्|गर्नुस्|गर)|बचत\s*(?:गर्नुहोस्|गर्नुस्|गर)|सेभ\s*(?:गर्नुहोस्|गर्नुस्|गर)/iu.test(label);
 if(/^update\b/iu.test(label))return {save:true,shorten:false};
 if(!save)return {save:false,shorten:false};
 const qualified=/draft|publish|unavailable|disabled|sample|preview|review|complete|selected|atomic|server|source|verify|नमुना|मस्यौदा|प्रकाशन|परीक्षण|छानिएका|प्रमाणित|स्रोत/iu.test(label);
 return {save:true,shorten:!qualified};
}
// The controller supplies the persisted revision, never merely dirty form state.
export function setRevisionAction(button,revision,scope){
 const label=Number.isSafeInteger(revision)&&revision>0?'Update':'Save';
 const detail=label+' '+scope;
 if(button.textContent!==label)button.textContent=label;
 if(button.title!==detail)button.title=detail;
 if(button.getAttribute('aria-label')!==detail)button.setAttribute('aria-label',detail);
 return label;
}
export function installSavePresentation(doc){
 if(doc.getElementById('v47-save-control-style'))return;
 const style=doc.createElement('style');style.id='v47-save-control-style';style.textContent=styleText;doc.head.append(style);
 const own=new WeakMap();
 const apply=el=>{
  if(!el?.matches?.(selector))return;
  const input=el.tagName==='INPUT';
  const label=(input?el.value:el.textContent).replace(/\s+/g,' ').trim();
  const prior=own.get(el);
  if(prior&&label===prior.english)return;
  const decision=classifySaveLabel(label);
  // Restore only attributes previously supplied by this presentation module.
  if(prior){
   if(prior.aria&&el.getAttribute('aria-label')===prior.label)el.removeAttribute('aria-label');
   if(prior.title&&el.getAttribute('title')===prior.label)el.removeAttribute('title');
   own.delete(el);
  }
  if(!decision.save){el.removeAttribute('data-v47-save-control');return;}
  el.setAttribute('data-v47-save-control','');
  // Do not replace input values (which can be form data), child icons,
  // interactive descendants, or a label with an explicit safety distinction.
  if(input||el.tagName!=='BUTTON'||el.children.length||label==='Save')return;
  // Translate the reviewed Nepali sample label without concealing sample scope.
  const english=decision.shorten?'Save':label==='स्केल सुरक्षित गर्नुहोस् (नमुना)'?'Save (Sample)':null;
  if(!english)return;
  const aria=!el.hasAttribute('aria-label'),title=!el.hasAttribute('title');
  if(aria)el.setAttribute('aria-label',label);
  if(title)el.setAttribute('title',label);
  own.set(el,{label,aria,title,english});
  el.textContent=english;
 };
 const scan=node=>{
  if(node.nodeType!==1)return;
  apply(node);for(const el of node.querySelectorAll(selector))apply(el);
 };
 scan(doc.body);
 // Modules may create buttons later, or change a label after a save.
 const observer=new MutationObserver(records=>{
  for(const record of records){
   const target=record.target.nodeType===1?record.target:record.target.parentElement;
   apply(target?.closest(selector));
   for(const node of record.addedNodes)scan(node);
  }
 });
 observer.observe(doc.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['value']});
}
if(typeof document!=='undefined'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>installSavePresentation(document),{once:true});
 else installSavePresentation(document);
}
