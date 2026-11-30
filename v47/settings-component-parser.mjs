export function parseSettingsComponents(raw){
 const lines=raw.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 return lines.map(line=>{
  const parts=line.split(',').map(part=>part.trim());
  if(parts.length!==3||!parts[0]||!parts[1]||!parts[2]||!/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/.test(parts[2]))throw Error('Use key,name,positive fullMarks on each line');
  const fullMarks=Number(parts[2]);
  if(!Number.isFinite(fullMarks)||fullMarks<=0||fullMarks>100000)throw Error('Invalid positive full marks');
  return {key:parts[0],name:parts[1],fullMarks};
 });
}

// Explicit primary form shortcut; creates no documents and never guesses a count.
export function primarySettingsFromAchievementCount(raw,classId){
 if(!/^[1-5]$/.test(classId)||typeof raw!=='string')throw Error('Primary class required');
 const normalized=raw.trim().replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d)));
 if(!/^\d+$/.test(normalized))throw Error('Whole learning achievement count required');
 const count=Number(normalized);
 if(!Number.isSafeInteger(count)||count<1||count>5000)throw Error('Invalid learning achievement count');
 return [{key:'count',name:'No. of Learning Achievement',fullMarks:count},{key:'obtained',name:'Obtained Learning Achievement',fullMarks:count*4}];
}
