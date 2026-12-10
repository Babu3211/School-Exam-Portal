// Native-only selected subject scope; full official target and handoff hashes remain unchanged.
export async function scopedSavedRead(request,subject,provider,T){
 if(!request||request.mode!=='marks'||!Array.isArray(request.columns)||!request.columns.length||typeof subject!=='string'||typeof provider!=='function'||!T)throw Error('Invalid subject scope');
 const columns=subject===''?request.columns:request.columns.filter(c=>c.subject===subject);
 if(!columns.length)throw Error('Selected subject is not loaded in IEMIS');
 const expected=new Set(columns.map(c=>T.columnKey(c.subject,c.label)));
 if(expected.size!==columns.length)throw Error('Duplicate subject component');
 const result=await provider({...request,columns});
 if(result?.format!=='SMSS-IEMIS-DIRECT-1'||result.savedOnly!==true||result.mode!=='marks'||result.examTerm!==request.examTerm||!Array.isArray(result.grid?.columns)||result.grid.columns.length!==columns.length||result.grid.columns.some((c,i)=>c.index!==i+4||!expected.delete(T.columnKey(c.subject,c.label)))||expected.size)throw Error('Saved subject scope mismatch');
 return result;
}
export const buildMobileSubjectScopeSource=()=> '('+scopedSavedRead.toString()+')';
