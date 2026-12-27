// One way of choosing an examination on every page: the Academic Year, then the Exam Type, as in V46.
// The Exam Type is always the person's own choice: nothing stands chosen beforehand.
export const EXAM_YEAR='2083'; // V47 keeps one school year; its records carry no other year yet.
export const ASK_EXAM='Select Exam Type',ASK_EXAM_FIRST='पहिले Exam Type छान्नुहोस्।';
export function askOption(doc){const ask=doc.createElement('option');ask.value='';ask.textContent=ASK_EXAM;ask.disabled=true;ask.hidden=true;return ask}
export function askForExam(select,{year=true}={}){
 const doc=select.ownerDocument;
 select.prepend(askOption(doc));for(const option of select.options)option.defaultSelected=false;select.value='';
 const label=select.closest('label');if(!label)return;
 const words=[...label.childNodes].find(n=>n.nodeType===3&&n.data.trim());if(words)words.data='Exam Type ';
 if(!year)return;
 const box=doc.createElement('label'),years=doc.createElement('select');box.className='exam-year';years.id='examYear';
 const only=doc.createElement('option');only.value=only.textContent=EXAM_YEAR;years.append(only);
 box.append('Academic Year ',years);label.before(box);
}
