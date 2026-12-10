// Desktop review uses the verified official capture's year, not a global default.
// All saved responses are checked against exact scope and stable student IDs.
export async function reviewSelectedForm({T,grid,session,owner,readSaved,examTerm,replaceExisting=false,requestFor,sourceGrid,registrationIds}){
 const same=(a,b)=>a?.id&&a.id===b?.id&&a.schoolCode===b.schoolCode&&a.year===b.year&&a.active===true&&b.active===true&&a.admin===true&&b.admin===true;
 if(!same(owner,await session())||grid.context.schoolCode!==owner.schoolCode||!['marks','attendance'].includes(grid.mode)||!/^(?:20|21)\d{2}$/.test(grid.context.year))throw Error('Admin or selected IEMIS scope changed');
 if(new TextEncoder().encode(JSON.stringify(grid)).length>240000)throw Error('Form too large');
 const target=structuredClone(grid);
 const ids=registrationIds(target.rows,'IEMIS'),request=requestFor(target,examTerm);
 const source=sourceGrid(await readSaved(request),request,ids);
 if(!same(owner,await session()))throw Error('Admin Login changed');
 const plan=T.makePlan(source,target,replaceExisting===true,{autoConvert:grid.mode==='attendance'?false:'labeled',allowUnchanged:true});
 const rows=target.rows.map(r=>[...r]);
 for(const change of plan.changes){
  rows[change.row][change.column]=change.value;
  if(change.kind==='count'){
   const index=target.columns.findIndex(c=>T.subjectKey(c.subject)===T.subjectKey(change.subject)&&T.componentKey(c.label)==='full');
   if(index>=0&&!target.cells[change.row][index+4].unavailable)rows[change.row][index+4]=change.value*4;
  }
 }
 const byId=new Map(source.rows.map(r=>[T.clean(r[2]),r]));
 const byCol=new Map(source.columns.map(c=>[T.columnKey(c.subject,c.label),c.index]));
 const sourceValues=target.rows.map(r=>target.columns.map(c=>{const i=byCol.get(T.columnKey(c.subject,c.label));return i===undefined?null:byId.get(T.clean(r[2]))?.[i]??null;}));
 return {mode:target.mode,examTerm:request.examTerm,context:target.context,columns:target.columns,rows,originalRows:target.rows,sourceValues,changes:plan.changes,conversions:plan.conversions,matchedStudents:plan.students,snapshotOnly:true,canWrite:false};
}
export async function prepareSelectedMarks({T,grid,owner,session,readSaved,overwrite,requestFor,sourceGrid,registrationIds,reviewSelectedForm,fillDigest,fillTarget,fillSource,fillChanges}){
 const request=requestFor(grid);
 let source;
 const result=await reviewSelectedForm({T,grid,owner,session,examTerm:request.examTerm,replaceExisting:overwrite,requestFor,sourceGrid,registrationIds,readSaved:async r=>{const reply=await readSaved(r);source=structuredClone(reply.grid);return reply;}});
 const handoff=grid.loadVerified===true&&result.changes.length?{request,overwrite,sourceKind:'saved',sourceHash:await fillDigest(fillSource(source)),targetHash:await fillDigest(fillTarget(grid)),planHash:await fillDigest(fillChanges({students:result.matchedStudents,changes:result.changes}))}:null;
 return {result:{...result,loadVerified:grid.loadVerified===true},handoff,source};
}
