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
