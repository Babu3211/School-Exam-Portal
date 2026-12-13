// Display-only projection of the existing primary validation contract.
// No stored component, Firestore request or Save payload is added.
import {primaryAchievementPair} from './configured-mark-preflight.mjs';
// Keep the IEMIS primary labels free of attached maxima on entry screens.
export function achievementLabel(name){
 const text=String(name??'').trim();
 if(/^no\.?\s*of\s*learning achievement$/i.test(text))return 'No. of Learning Achievement';
 if(/^obtained learning achievement$/i.test(text))return 'Obtained Learning Achievement';
 return null;
}
export function entryComponentLabel(component){
 return achievementLabel(component.name)??(component.name+' / '+component.fullMarks);
}
export function teacherDisplayColumns(components,classId){
 const pair=primaryAchievementPair(components,classId);
 if(!pair)return components.map(c=>({component:c,label:entryComponentLabel(c)}));
 const count=components.find(c=>c.key===pair.countKey),score=components.find(c=>c.key===pair.scoreKey);
 return [{component:count,label:'LA'},{derived:true,label:'Full Marks'},{component:score,label:'Obtained LA'}];
}
export function displayedPrimaryFullMarks(raw,max,absent){
 if(absent===true)return '—';
 const text=String(raw??'').trim(),n=Number(text);
 return /^\d+$/.test(text)&&Number.isSafeInteger(n)&&n>=1&&n<=max?String(n*4):'—';
}
export function refreshTeacherRowFullMarks(row,components,classId){
 const output=row.querySelector('[data-derived-full-marks]');
 if(!output)return;
 const pair=primaryAchievementPair(components,classId);
 if(!pair){output.textContent='—';return;}
 const count=[...row.querySelectorAll('input[data-component]')].find(i=>i.dataset.component===pair.countKey);
 const max=components.find(c=>c.key===pair.countKey).fullMarks;
 output.textContent=displayedPrimaryFullMarks(count?.value,max,row.querySelector('input[data-absent]')?.checked);
}
