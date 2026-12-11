// Native-only assessment planning. Preserve original source/target hashes,
// original before values, and explicit overwrite protection for non-default marks.
// IEMIS calculates Full Marks; never add a write for that field.
export function mobileAssessmentPlan(T,source,target,overwrite,options){
 if(!['1','2','3','4','5'].includes(T.classKey(target.context.className))||target.mode!=='marks')return T.makePlan(source,target,overwrite,options);
 const columns=target.columns.map((c,i)=>({...c,index:i+4}));
 const bySubject=new Map();
 for(const c of columns){const k=T.subjectKey(c.subject);if(!bySubject.has(k))bySubject.set(k,new Map());bySubject.get(k).set(T.componentKey(c.label),c.index);}
 const sourceColumns=new Map(source.columns.map(c=>[T.columnKey(c.subject,c.label),c.index]));
 const sourceRows=new Map(source.rows.map(r=>[T.clean(r[2]),r]));
 const numeric=v=>v!==null&&v!==undefined&&String(v).trim()!==''&&Number.isFinite(Number(v))?Number(v):null;
 const falseFlag=v=>v===false||/^(false|no|0)$/i.test(String(v));
 const empty=v=>v===null||v===undefined||String(v).trim()==='';
 const cells=target.cells.map(row=>row.map(c=>({...c})));
 const defaultCells=new Set(),converted=[],adjusted=source.rows.map(r=>[...r]);
 const adjustedById=new Map(adjusted.map(r=>[T.clean(r[2]),r]));
 for(let r=0;r<target.rows.length;r++){
  const row=target.rows[r],saved=sourceRows.get(T.clean(row[2]));if(!saved)continue;
  for(const group of bySubject.values()){
   const count=group.get('count'),full=group.get('full'),om=group.get('obtained'),abs=group.get('absent');
   if(count===undefined||full===undefined||om===undefined)continue;
   const get=i=>{const c=columns[i-4],j=sourceColumns.get(T.columnKey(c.subject,c.label));return j===undefined?undefined:saved[j];};
   const n=numeric(get(count)),fm=numeric(get(full)),score=numeric(get(om));
   if(n===null||fm===null)continue;
   if(!Number.isInteger(n)||n<0||fm!==n*4||score!==null&&(score<0||score>fm))throw Error('Full Marks and Learning Achievement count × 4 mismatch');
   const oldCount=numeric(row[count]),oldFull=numeric(row[full]);
   // Preserve the verified positive IEMIS assessment scale. Only a truly
   // unconfigured (zero/blank) scale may use the saved SMSS count as a proposal.
   // A conflicting nonzero count/full pair is never guessed or overwritten.
   if((oldCount>0||oldFull>0)&&(!Number.isInteger(oldCount)||oldCount<=0||oldFull!==oldCount*4))throw Error('IEMIS Full Marks and Learning Achievement count mismatch');
   if(oldCount>0&&oldFull>0){
    if(cells[r][om].max!=null&&cells[r][om].max!==oldFull)throw Error('IEMIS Full Marks and input maximum mismatch');
    const dest=adjustedById.get(T.clean(row[2]));
    const set=(i,v)=>{const c=columns[i-4],j=sourceColumns.get(T.columnKey(c.subject,c.label));if(j!==undefined)dest[j]=v;};
    set(count,oldCount);set(full,oldFull);
    if(score!==null){
     if(!(fm>0))throw Error('SMSS Full Marks unavailable for conversion');
     const raw=score/fm*oldFull,mark=Math.round(raw);
     set(om,mark);
     if(fm!==oldFull)converted.push({row:r,column:om,subject:columns[om-4].subject,component:columns[om-4].label,before:score,from:fm,to:oldFull,after:mark,rounded:Math.abs(mark-raw)>1e-9});
    }
    continue;
   }
   // A zero/blank assessment tuple has no previously assessed achievements.
   // Do not treat a valid zero score on a positive scale as empty.
   if(n>0&&(oldCount===0||empty(row[count]))&&(oldFull===0||empty(row[full]))&&(numeric(row[om])===0||empty(row[om]))&&abs!==undefined&&falseFlag(row[abs])){
    defaultCells.add(r+':'+count);defaultCells.add(r+':'+om);
   }
   // The live max can reflect the OLD count. Allow planning against the new
   // calculated maximum only when the observed cap is demonstrably derived.
   if(cells[r][om].max===oldCount*4&&oldCount!==null&&oldFull===oldCount*4)cells[r][om].max=fm;
  }
 }
 const plan=T.makePlan({...source,rows:adjusted},{...target,cells},true,options);
 plan.conversions.push(...converted);
 if(!overwrite)for(const change of plan.changes){
  const current=change.before;
  if(!defaultCells.has(change.row+':'+change.column)&&(change.kind==='absent'?current===true:!empty(current)))throw Error('Replace Existing Values required');
 }
 if(plan.changes.some(c=>c.kind==='full'))throw Error('Calculated Full Marks cannot be written');
 return plan;
}
