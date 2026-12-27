// Hash canonical values only; no credentials, persistent storage or native writes.
export async function fillDigest(value){
 const bytes=new TextEncoder().encode(JSON.stringify(value));
 if(bytes.length>8*1024*1024)throw Error('Reviewed data too large');
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
}
export function fillTarget(g){
 return {mode:g.mode,context:Object.fromEntries(['schoolCode','year','className','term','section'].map(k=>[k,g.context[k]])),columns:g.columns.map(({subject,label})=>({subject,label})),rows:g.rows,cells:g.cells.map(row=>row.map(c=>({value:c.value,readonly:!!c.readonly||!!c.disabled,disabled:!!c.disabled,unavailable:!!c.unavailable,max:Number.isFinite(c.max)&&c.max>=0?c.max:null})))};
}
export function fillSource(g){
 return {context:Object.fromEntries(['schoolCode','year','className','term','section'].map(k=>[k,g.context[k]])),columns:g.columns.map(({subject,label,index})=>({subject,label,index})),rows:g.rows};
}
export function fillChanges(p){
 return {students:p.students,changes:p.changes.map(({row,column,value,before,kind,subject})=>({row,column,value,before,kind,subject}))};
}
export function validateHandoff(h){
 if(!h||typeof h.overwrite!=='boolean'||!['sourceHash','targetHash','planHash'].every(k=>typeof h[k]==='string'&&/^[a-f0-9]{64}$/.test(h[k])))throw Error('Invalid reviewed handoff');
 const q=h.request;
 if(!q||q.mode!=='marks'||!['first','second','third','final'].includes(q.examTerm)||!q.context||q.context.year!=='2083'||!/^\d{5,20}$/.test(q.context.schoolCode)||!['schoolCode','year','className','term','section'].every(k=>typeof q.context[k]==='string'&&q.context[k].trim()&&q.context[k].length<=180&&!/UNVERIFIED/i.test(q.context[k]))||!Array.isArray(q.columns)||!q.columns.length||q.columns.length>150||q.columns.some(c=>!c||typeof c.subject!=='string'||typeof c.label!=='string'||!c.subject.trim()||!c.label.trim()||c.subject.length>200||c.label.length>200))throw Error('Invalid reviewed scope');
 return {overwrite:h.overwrite,sourceHash:h.sourceHash,targetHash:h.targetHash,planHash:h.planHash,request:{mode:'marks',examTerm:q.examTerm,context:Object.fromEntries(['schoolCode','year','className','term','section'].map(k=>[k,q.context[k]])),columns:q.columns.map(({subject,label})=>({subject,label}))}};
}
