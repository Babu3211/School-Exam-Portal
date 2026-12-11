// Presentation-only enhancement for the hosted SMSS page inside the Android APK.
// Keep the existing authorized workspace button, consent, listeners and data intact.
export function prioritizeMobileWorkspace(doc){
 const w=doc.defaultView;
 if(!w||w.top!==w||w.location.origin!=='https://exam-portal-smss-95016.web.app')return false;
 const root=doc.querySelector('#mobileIemisRoot[data-smss-mobile-workspace]');
 if(!root||doc.getElementById('inlineIemisRoot'))return false;
 const card=[...root.children].find(el=>el.matches('section[aria-label="Native Marks Review Pilot"]'));
 if(!card)return false;
 const button=[...card.querySelectorAll('button')].find(b=>['Open IEMIS Marks Workspace','Open IEMIS Workspace'].includes(b.textContent.trim()));
 if(!button)return false;
 if(root.firstElementChild!==card)root.prepend(card);
 card.setAttribute('data-smss-priority-workspace','');
 const title=card.querySelector('h3');
 if(title)title.textContent='IEMIS Marks Workspace';
 button.textContent='Open IEMIS Workspace';
 // Replace only known user-facing wording; preserve checkboxes, consent,
 // original event handlers, capability checks, and errors.
 const wording=new Map([
  ['I am authorized to review and, on a supported test app, fill this school’s IEMIS marks.','I am authorized to review and fill this school’s IEMIS data.'],
  ['Allow replacing existing marks in the reviewed Fill','Allow replacing existing values after review'],
  ['Open IEMIS once. Select Class, Term and Subjects on the official page. Load → Read IEMIS → Read SMSS → Fill. Official Save remains manual.','Select class, term and subjects for marks, or year, class and month for attendance. Load → Read IEMIS → Read SMSS → Fill. Review and Save in IEMIS.'],
  ['Class 1–10 · 2083. Read IEMIS → Read SMSS → Compare → Fill IEMIS. Official Save is manual. Native Fill is still a device-test feature.','Read IEMIS → Read SMSS → Compare → Fill IEMIS. Review and Save in IEMIS.'],
  ['Mobile Preview · V1.7.1 QA','SMSS IEMIS Importer · V1.0.133'],
  ['प्रत्यक्ष IEMIS कामका लागि तलको एउटै Marks Workspace खोल्नुहोस्।','अङ्क र हाजिरीका लागि माथिको IEMIS Workspace खोल्नुहोस्।'],
  ['परीक्षण App: Native Marks Review बाट IEMIS Login, Load, Review र Fill परीक्षण गर्नुहोस्। Save IEMIS मै गर्नुहोस्।','IEMIS मा Login गरी Load, Read र Fill गर्नुहोस्। समीक्षा गरी Save IEMIS मै गर्नुहोस्।'],
  ['Preview हटाइयो। पुनः Capture गर्नुहोस्।','Workspace खोल्न माथिको बटन थिच्नुहोस्।'],
  ['Native workspace बन्द भयो। SMSS बाट Save गरिएको छैन।','Workspace बन्द भयो। IEMIS मा Save आफैँ गर्नुहोस्।'],
  ['कक्षा, Term र अनुमति मिलाई पुनः Read IEMIS Data गर्नुहोस्।','अनुमति स्वीकार गरी IEMIS Workspace खोल्नुहोस्।'],
  ['IEMIS कै पेजमा कक्षा र Term छान्नुहोस्। अनुमति स्वीकार गरी Workspace खोल्नुहोस्।','अनुमति स्वीकार गरी IEMIS Workspace खोल्नुहोस्।']
 ]);
 const clean=()=>{
  if(!root.isConnected||!card.isConnected||!root.hasAttribute('data-smss-mobile-workspace'))return;
  const walker=doc.createTreeWalker(root,w.NodeFilter.SHOW_TEXT);
  while(walker.nextNode()){
   const n=walker.currentNode;
   if(n.parentElement?.closest('script,style,textarea,option,table'))continue;
   const old=n.nodeValue,key=old.trim(),next=wording.get(key);
   if(next)n.nodeValue=old.replace(key,next);
  }
  if(root.firstElementChild!==card&&card.parentElement===root)root.prepend(card);
 };
 clean();
 if(root.__smssPriorityObserver)root.__smssPriorityObserver.disconnect();
 if(typeof w.MutationObserver==='function'){
  const observer=new w.MutationObserver(()=>{
   if(!root.isConnected||!card.isConnected||!root.hasAttribute('data-smss-mobile-workspace')){observer.disconnect();delete root.__smssPriorityObserver;return;}
   clean();
  });
  observer.observe(root,{childList:true,subtree:true,characterData:true});root.__smssPriorityObserver=observer;
 }
 // The second capability query may run after this enhancement; tolerate the
 // new label on subsequent calls without creating or invoking new controls.
 const styleId='smss-native-workspace-priority-style';
 if(!root.querySelector('#'+styleId)){
  const style=doc.createElement('style');style.id=styleId;
  style.textContent='#mobileIemisRoot>[data-smss-priority-workspace]{border-top:3px solid #1769d2!important;display:grid!important;gap:7px!important}#mobileIemisRoot>[data-smss-priority-workspace] .mobile-two:has(>button:not([hidden]):only-of-type){grid-template-columns:1fr!important}';
  card.append(style);
 }
 const actions=button.parentElement;
 if(actions?.classList.contains('mobile-two'))actions.style.setProperty('grid-template-columns','minmax(0,1fr)','important');
 return true;
}
export function buildPortalMobileLayoutSource(){return '('+prioritizeMobileWorkspace.toString()+')(document);'}
