// A subject without marks in the chosen term, whose marks were saved under another term by mistake:
// the same marks, read for the chosen term. Only reads; the record of the other term is never changed.
const entriesOf=stored=>Array.isArray(stored?.entries)?stored.entries:Object.entries(stored?.entries??{}).map(([studentId,e])=>({...e,studentId}));
// "First Term Examination" and "Second Term Examination" are the same part of their own term.
const part=name=>String(name??'').trim().toLowerCase().replace(/^(first|second|third|final|annual)\s+(?=term\b|exam)/,'').replace(/^term\s+/,'').replace(/\s+/g,' ');
export function marksForTerm({ledger,components,inClass}){
 const from=ledger.components??[];
 if(from.length!==components.length||from.some((c,i)=>Number(c.fullMarks)!==Number(components[i].fullMarks)||part(c.name)!==part(components[i].name)))return {reason:'दुई Term को पूर्णाङ्क फरक छ'};
 const entries=entriesOf(ledger.draft).filter(e=>inClass.has(e.studentId)).map(e=>e.isAbsent===true?{studentId:e.studentId,isAbsent:true}:{studentId:e.studentId,isAbsent:false,values:Object.fromEntries(components.map((c,i)=>[c.key,e.values?.[from[i].key]]).filter(([,v])=>v!==undefined))});
 return entries.length?{entries}:{reason:'यी विद्यार्थी अहिले यो कक्षामा छैनन्'};
}
