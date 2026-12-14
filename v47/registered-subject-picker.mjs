// Keep editable indexes owned by the V46 grid. Catalogue-only rows have no
// grid index, marks inputs, defaults, or draft/Excel/save handlers.
export function arrangeRegisteredPicker(picker,registered,scopes,missing){
 const controls=Array.from(picker.querySelectorAll('input[data-grid-subject]'));
 const active=new Map(scopes.map((s,j)=>[s.context.subjectId,j]));
 const pending=new Set(missing.map(s=>s.id));
 if(active.size!==scopes.length||controls.length!==scopes.length)throw Error('Subject selector mismatch');
 const seen=new Set(),items=[];
 for(const subject of registered){
  if(!subject.active||seen.has(subject.id))throw Error('Invalid registered subject');
  seen.add(subject.id);
  const index=active.get(subject.id);
  if(index!==undefined){
   const control=controls[index];
   if(control.dataset.gridSubject!==String(index)||subject.name!==scopes[index].name||pending.has(subject.id))throw Error('Subject picker identity mismatch');
   items.push(control.closest('label'));
  }else{
   const item=picker.ownerDocument.createElement('span');
   item.className='grid-subject-unavailable';
   const reason=pending.has(subject.id)?'Assessment Settings आवश्यक':'Single Subject प्रयोग गर्नुहोस्';
   item.textContent=subject.name;
   item.title=reason;
   item.setAttribute('role','note');
   item.setAttribute('aria-label',subject.name+' — '+reason);
   item.tabIndex=0;
   items.push(item);
  }
 }
 if([...active.keys(),...pending].some(id=>!seen.has(id)))throw Error('Unregistered subject');
 picker.append(...items);
}
export function reportSubjectNames(names,count){
 if(!Number.isInteger(count)||count<1||count>100||!Array.isArray(names)||names.length!==count||
    !names.every(n=>typeof n==='string'&&n.trim()&&n.length<=160&&!/[\u0000-\u001f\u007f]/.test(n)))return '';
 return ' पूर्णाङ्क सेटिङ बाँकी भएका विषयहरू — '+names.join(', ')+'।';
}
