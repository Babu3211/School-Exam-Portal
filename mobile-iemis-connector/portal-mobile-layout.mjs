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
 // Make it first even if the portal subsequently inserts another panel.
 if(!root.__smssPriorityObserver&&typeof w.MutationObserver==='function'){
  const observer=new w.MutationObserver(()=>{
   if(!root.isConnected||!card.isConnected||!root.hasAttribute('data-smss-mobile-workspace')){observer.disconnect();delete root.__smssPriorityObserver;return;}
   if(root.firstElementChild!==card&&card.parentElement===root)root.prepend(card);
  });
  observer.observe(root,{childList:true});root.__smssPriorityObserver=observer;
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
