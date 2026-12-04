// Targeted read-only review of three V46 archival collections. No executor.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const keys=['certificates','school_gallery','school_public_branding'];
const str=v=>({stringValue:v}),value=v=>v?.stringValue;
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const json=v=>JSON.stringify(stable(v)),same=(a,b)=>json(a)===json(b),hash=v=>createHash('sha256').update(json(v)).digest('hex');
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
const fieldsOf=(f,allowed)=>Object.keys(f).every(k=>allowed.includes(k)||k==='schoolId');
const allowedCertificate=['certificateNumber','certificateType','studentId','studentName','fatherName','guardianName','className','rollNo','admissionNo','dob','address','issueDate','remarks','academicYear','issuedBy','issuedAt','issuedAtIso'];
const allowedBranding=['schoolName','schoolNameNe','addressNe','municipality','address','academicYear','logoDataUrl','schoolPhotos'];
const array=v=>Array.isArray(v?.arrayValue?.values)?v.arrayValue.values:v?.arrayValue&&Object.keys(v.arrayValue).length===0?[]:null;
const image=v=>typeof v==='string'&&v.length<=246000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v);
const textFields=(f,keys)=>keys.every(k=>f[k]===undefined||typeof value(f[k])==='string');
function inventory(rows,max,schoolId,target){
 if(!Array.isArray(rows)||rows.length>max)throw Error('Bounded inventory required');
 const map=new Map();
 for(const row of rows){
  if(!validId(row?.id)||map.has(row.id)||!row.fields||Array.isArray(row.fields)||typeof row.fields!=='object'||(target||Object.hasOwn(row.fields,'schoolId'))&&!same(row.fields.schoolId,str(schoolId)))throw Error('Wrong archive scope');
  map.set(row.id,row.fields);
 }
 return map;
}
export function reviewArchives({schoolId,sourceProfile,targetSchool,source,target,studentLinks}){
 if(!/^\d{5,20}$/.test(schoolId)||!(same(sourceProfile?.iemisCode,str(schoolId))||same(sourceProfile?.iemisCode,{integerValue:schoolId}))||!same(targetSchool?.id,str(schoolId))||targetSchool?.active?.booleanValue!==true)throw Error('Exact school identity required');
 const limits={certificates:50,school_gallery:5,school_public_branding:1},summary={},candidates=[];
 const validStudents=new Set(studentLinks.filter(link=>link.verified===true).map(link=>link.id));
 for(const name of keys){
  const s=inventory(source[name],limits[name],schoolId,false),t=inventory(target[name],limits[name],schoolId,true);
  const count={source:s.size,target:t.size,existingExact:0,existingConflict:0,eligibleCreate:0,held:0,targetOnly:[...t.keys()].filter(id=>!s.has(id)).length};
  const numbers=new Set();
  const photoCount=name==='school_gallery'?[...s.values()].reduce((n,f)=>n+(array(f.photos)?.length??21),0):0;
  for(const [id,f] of s){
   const projected={...f,schoolId:str(schoolId)};
   if(t.has(id)){if(same(t.get(id),projected))count.existingExact++;else count.existingConflict++;continue}
   let valid=false;
   if(name==='certificates'){
    const number=value(f.certificateNumber),sid=value(f.studentId);
    valid=fieldsOf(f,allowedCertificate)&&textFields(f,allowedCertificate.filter(k=>k!=='issuedAt'))&&typeof number==='string'&&/^MSS\/(?:TC|CC|SC)\/\d{4}\/[A-F0-9]{16}$/.test(number)&&!numbers.has(number)&&validStudents.has(sid)&&['Transfer Certificate','Character Certificate','Study Certificate'].includes(value(f.certificateType))&&/^\d{4}-\d{2}-\d{2}$/.test(value(f.issueDate)??'')&&/^\d{4}$/.test(value(f.academicYear)??'')&&typeof value(f.studentName)==='string'&&!!value(f.studentName).trim();
    if(number)numbers.add(number);
    if([...t.values()].some(g=>value(g.certificateNumber)===number))valid=false;
   }else if(name==='school_gallery'){
    const photos=array(f.photos);
    valid=/^part_0[1-5]$/.test(id)&&fieldsOf(f,['photos','updatedAt','updatedBy'])&&photos?.length>=1&&photos.length<=4&&photoCount<=20&&photos.every(p=>image(value(p)))&&textFields(f,['updatedBy']);
   }else{
    const photos=array(f.schoolPhotos);
    valid=id==='main'&&fieldsOf(f,allowedBranding)&&textFields(f,allowedBranding.filter(k=>k!=='schoolPhotos'))&&typeof value(f.schoolName)==='string'&&!!value(f.schoolName).trim()&&value(f.schoolName)===value(sourceProfile.schoolName)&&photos!==null&&photos.length<=20&&photos.every(p=>image(value(p)))&&(!value(f.logoDataUrl)||image(value(f.logoDataUrl)));
   }
   // Never overwrite, merge, choose a conflicting record, or expose content.
   if(!valid||count.targetOnly||Buffer.byteLength(json(projected))>950000){count.held++;continue}
   count.eligibleCreate++;candidates.push({collection:name,id,fields:projected});
  }
  summary[name]=count;
 }
 candidates.sort((a,b)=>a.collection.localeCompare(b.collection)||a.id.localeCompare(b.id));
 return {schoolId,summary,candidateCount:candidates.length,digest:hash({schoolId,source,target,studentLinks:studentLinks.map(s=>({id:s.id,verified:s.verified})),candidates}),writeAuthorized:false,publicationAuthorized:false};
}
export function selfTest(){
 const schoolId='12345',sourceProfile={iemisCode:str(schoolId),schoolName:str('Synthetic')},targetSchool={id:str(schoolId),active:{booleanValue:true}};
 const certificate={certificateNumber:str('MSS/SC/2083/ABCDEF0123456789'),certificateType:str('Study Certificate'),studentId:str('s1'),studentName:str('Synthetic pupil'),issueDate:str('2026-12-01'),academicYear:str('2083')};
 const photo=str('data:image/png;base64,AAAA'),gallery={photos:{arrayValue:{values:[photo]}}},branding={schoolName:str('Synthetic'),schoolPhotos:{arrayValue:{}}};
 const source={certificates:[{id:'c1',fields:certificate}],school_gallery:[{id:'part_01',fields:gallery}],school_public_branding:[{id:'main',fields:branding}]};
 const target={certificates:[],school_gallery:[],school_public_branding:[]};
 const input={schoolId,sourceProfile,targetSchool,source,target,studentLinks:[{id:'s1',verified:true}]};
 const p=reviewArchives(input);assert.equal(p.candidateCount,3);assert.equal(p.writeAuthorized,false);assert.match(p.digest,/^[a-f0-9]{64}$/);
 assert.equal(reviewArchives({...input,studentLinks:[]}).candidateCount,2);
 assert.equal(reviewArchives({...input,target:{...target,certificates:[{id:'c1',fields:{...certificate,schoolId:str(schoolId)}}]}}).summary.certificates.existingExact,1);
 assert.throws(()=>reviewArchives({...input,targetSchool:{...targetSchool,id:str('99999')}}),/school identity/);
 const changed={...source,school_gallery:[{id:'part_01',fields:{photos:{arrayValue:{values:[str('data:image/svg+xml;base64,AAAA')]}}}}]};
 assert.equal(reviewArchives({...input,source:changed}).summary.school_gallery.held,1);
 console.log('PASS scoped archive review, exact existing, invalid student and unsafe image rejection; no writes');
}
