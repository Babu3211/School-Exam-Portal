import {buildReaderSource} from './build-reader.mjs';
import {buildMobileWriterSource} from './build-mobile-writer.mjs';
import {readFileSync} from 'node:fs';

// Build a sparse manual source from explicitly entered cells, not SMSS data.
// Unchanged fields are blank in source so only user-selected cells can be filled.
export function manualMarkPlan(T,grid,edits){
 if(grid?.mode!=='marks'||!Array.isArray(edits)||!edits.length||edits.length>1500)throw Error('Manual marks only');
 const keys=new Set(),rows=new Map(),subjects=new Set();
 for(const edit of edits){
  const {row,column,value}=edit||{},col=grid.columns[column-4],cell=grid.cells[row]?.[column];
  if(!Number.isInteger(row)||row<0||!Number.isInteger(column)||column<4||!col||!cell||cell.readonly||cell.disabled||cell.unavailable||keys.has(row+':'+column))throw Error('Invalid manual cell');
  const kind=T.componentKey(col.label);
  if(kind==='full'||!['absent','count','obtained','participation','practical','term','theory'].includes(kind))throw Error('Read-only component');
  if(kind==='absent'?typeof value!=='boolean':typeof value!=='number'||!Number.isFinite(value)||value<0||cell.max!==null&&value>cell.max)throw Error('Invalid manual value');
  keys.add(row+':'+column);subjects.add(T.subjectKey(col.subject));
  if(!rows.has(row))rows.set(row,new Map());rows.get(row).set(column,value);
 }
 const columns=grid.columns.map((c,i)=>({...c,targetIndex:i+4})).filter(c=>subjects.has(T.subjectKey(c.subject))).map((c,i)=>({...c,index:i+4}));
 const source={context:grid.context,columns:columns.map(({subject,label,index})=>({subject,label,index})),rows:[...rows].map(([row,values])=>[...grid.rows[row].slice(0,4),...columns.map(c=>values.has(c.targetIndex)?values.get(c.targetIndex):'')])};
 const plan=T.makePlan(source,grid,true,{autoConvert:'labeled',allowUnchanged:true});
 if(plan.changes.some(c=>!keys.has(c.row+':'+c.column)))throw Error('Unexpected manual change');
 if(!plan.changes.length)throw Error('No manual changes');
 return {source,plan};
}
export function buildMobileManualEditSource(){
 const reader=buildReaderSource(),ending=' return data;\n })';
 if(!reader.endsWith(ending))throw Error('Pinned reader boundary changed');
 const parser=reader.slice(0,-ending.length)+' return {data,raw:g,transfer};\n })';
 const helpers=readFileSync(new URL('./fill-handoff.mjs',import.meta.url),'utf8').replace(/export /g,'');
 return `(async function(observation,grid,edits,isCurrent){
  'use strict';
  ${helpers}
  const read=${parser},before=read(observation);
  if(!isCurrent()||observation.loadConfirmed!==true||grid.loadVerified!==true||before.data.mode!=='marks'||JSON.stringify(fillTarget(before.data))!==JSON.stringify(fillTarget(grid)))throw Error('Fresh official form required');
  const T=before.transfer;
  const {source,plan}=(${manualMarkPlan.toString()})(T,before.data,edits);
  const context=fillTarget(before.data).context;
  const handoff=validateHandoff({request:{mode:'marks',examTerm:T.termKey(context.term),context,columns:before.data.columns},overwrite:true,sourceHash:await fillDigest(fillSource(source)),targetHash:await fillDigest(fillTarget(before.data)),planHash:await fillDigest(fillChanges(plan))});
  if(!isCurrent())throw Error('Manual review cancelled');
  return await (${buildMobileWriterSource()})(observation,{handoff,source,confirmed:true},isCurrent);
 })`;
}
