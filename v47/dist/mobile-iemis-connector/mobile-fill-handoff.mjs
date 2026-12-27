// Create an ephemeral mobile handoff from an exact reviewed snapshot and a
// fresh authenticated saved-only provider response. No credentials or storage.
import {validateTarget} from '../iemis-inline-importer.js';
import {registrationIds,requestFor,sourceGrid} from './preview.mjs';
import {fillDigest,fillSource,fillTarget,fillChanges,validateHandoff} from './fill-handoff.mjs';
const same=(a,b)=>!!a?.id&&a.id===b?.id&&a.schoolCode===b.schoolCode&&a.year==='2083'&&b.year==='2083'&&a.admin===true&&b.admin===true&&a.active===true&&b.active===true;
export async function prepareMobileFill({T,grid,owner,session,readSaved,review,overwrite=false,guard=()=>{}}){
 guard();if(!same(owner,await session()))throw Error('Admin Login changed');
 if(grid?.mode!=='marks'||!review||review.snapshotOnly!==true)throw Error('Reviewed Marks snapshot required');
 const target=validateTarget(T,structuredClone(grid));
 if(target.context.schoolCode!==owner.schoolCode||target.context.year!==owner.year)throw Error('School/year changed');
 const request=requestFor(target,review.examTerm);
 const source=sourceGrid(await readSaved(request),request,registrationIds(target.rows,'IEMIS'));
 guard();if(!same(owner,await session()))throw Error('Admin Login changed');
 const plan=T.makePlan(source,target,overwrite,{autoConvert:'labeled',allowUnchanged:true});
 if(!plan.changes.length||JSON.stringify(plan.changes)!==JSON.stringify(review.changes)||JSON.stringify(plan.conversions)!==JSON.stringify(review.conversions)||JSON.stringify(target.context)!==JSON.stringify(review.context))throw Error('Review changed; recapture');
 const handoff=validateHandoff({request,overwrite,sourceHash:await fillDigest(fillSource(source)),targetHash:await fillDigest(fillTarget(grid)),planHash:await fillDigest(fillChanges(plan))});
 guard();if(!same(owner,await session()))throw Error('Admin Login changed');
 guard();return {handoff,source,confirmed:false};
}
