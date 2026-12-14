import assert from 'node:assert/strict';import {loadAttendanceByClassDate} from '../v47/attendance-query.mjs';
const filters=[];const api={collection:(_db,...p)=>p.join('/'),where:(...args)=>{filters.push(args);return args},orderBy:x=>x,limit:x=>x,startAfter:x=>x,query:(ref,...args)=>({ref,args}),getDocs:async()=>({docs:[{id:'2026-11-16_s1',data:()=>({schoolId:'12345678',date:'2026-11-16',class:'6',studentId:'s1',present:true})}]})};
const actor={uid:'viewer-a',role:'viewer',active:true,schoolId:'12345678'};const args={db:{},api,actor,schoolId:'12345678',schoolClass:'6',date:'2026-11-16'};
const result=await loadAttendanceByClassDate(args);assert.equal(result.records.length,1);assert.deepEqual(filters,[['date','==','2026-11-16'],['class','==','6']]);
await assert.rejects(()=>loadAttendanceByClassDate({...args,actor:{...actor,uid:undefined}}),/School membership required/);
await assert.rejects(()=>loadAttendanceByClassDate({...args,schoolId:'87654321'}));
const forged={...api,getDocs:async()=>({docs:[{id:'2026-11-16_s1',data:()=>({schoolId:'87654321',date:'2026-11-16',class:'6',studentId:'s1',present:true})}]})};
await assert.rejects(()=>loadAttendanceByClassDate({...args,api:forged}),/Cross-school or wrong-class attendance record/);await assert.rejects(()=>loadAttendanceByClassDate({...args,date:'2026-02-30'}));await assert.rejects(()=>loadAttendanceByClassDate({...args,schoolClass:'13'}));console.log('V47 attendance filtered query tests passed');

const longStudent='a'.repeat(128),longId=args.date+'_'+longStudent;
const longApi={...api,getDocs:async()=>({docs:[{id:longId,data:()=>({schoolId:args.schoolId,class:args.schoolClass,date:args.date,studentId:longStudent,present:false})}]})};
assert.equal((await loadAttendanceByClassDate({...args,api:longApi})).records[0].id,longId);
await assert.rejects(loadAttendanceByClassDate({...args,cursor:{id:'2026-11-15_s1'}}),/pagination cursor/);
await assert.rejects(loadAttendanceByClassDate({...args,api:{...longApi,getDocs:async()=>({docs:[{id:args.date+'_wrong',data:()=>({schoolId:args.schoolId,class:args.schoolClass,date:args.date,studentId:'s1',present:true})}]})}}),/identity or format/);
