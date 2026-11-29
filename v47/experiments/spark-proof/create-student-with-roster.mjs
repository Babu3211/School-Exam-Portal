// Standalone experiment keeps its own collection and never authorizes production.
import {createStudentWithRosterManifest as create} from '../../student-roster-transaction.mjs';
export async function createStudentWithRosterManifest(args){
 const result=await create({...args,experimental:true});
 return {...result,productionApproved:false};
}
