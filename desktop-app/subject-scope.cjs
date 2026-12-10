'use strict';
// Fixed subject-scoped request. Full native target and review hashes remain intact.
// This function is also serialized into the authenticated portal for fresh reads.
async function readSelectedSubject(request,subject,readSaved){
 if(!request||request.mode!=='marks'||!Array.isArray(request.columns)||!request.columns.length||typeof subject!=='string'||typeof readSaved!=='function')throw Error('Invalid subject scope');
 const columns=subject===''?request.columns:request.columns.filter(c=>c.subject===subject);
 if(!columns.length)throw Error('छानिएको विषय IEMIS मा छैन।');
 const result=await readSaved({...request,columns});
 if(result?.format!=='SMSS-IEMIS-DIRECT-1'||result.savedOnly!==true||result.mode!=='marks'||result.examTerm!==request.examTerm||!Array.isArray(result.grid?.columns)||result.grid.columns.length!==columns.length)throw Error('Saved subject scope invalid');
 // Exact subject/component names can differ across systems; the transfer engine
 // checks their canonical keys, original scales and student identifiers.
 const T=globalThis.SmssIemisTransfer;
 if(!T)throw Error('Transfer engine unavailable');
 const expected=new Set(columns.map(c=>T.columnKey(c.subject,c.label)));
 if(expected.size!==columns.length||result.grid.columns.some((c,i)=>c.index!==i+4||!expected.delete(T.columnKey(c.subject,c.label)))||expected.size)throw Error('Saved subject scope mismatch');
 return result;
}
module.exports={readSelectedSubject};
