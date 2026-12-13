// Build only public metadata. No user-entered labels, personal identifiers or codes.
import {assertIemisSchoolId} from '../iemis-school-identity.mjs';
const titles=new Map([['1st','First Term'],['2nd','Second Term'],['3rd','Third Term'],['final','Final Term']]);
export function prepareCatalog(schoolId,scopes,expiresAt){
 assertIemisSchoolId(schoolId);
 if(!Array.isArray(scopes)||!scopes.length||scopes.length>240||!(expiresAt instanceof Date&&expiresAt.getTime()>Date.now()))throw Error('Missing or expired exam metadata');
 const versions={};
 const exams=scopes.map(scope=>{
  const {year,classId,term,version}=scope;
  if(scope.schoolId!==schoolId||scope.active!==true||scope.status!=='published'||typeof year!=='string'||!/^\d{4}$/.test(year)||
     typeof classId!=='string'||!/^(?:[1-9]|1[012])$/.test(classId)||!titles.has(term)||typeof version!=='string'||!/^v[1-9]\d{0,8}$/.test(version))throw Error('Invalid exam metadata');
  const id=[year,classId,term].join('_');
  if(Object.hasOwn(versions,id))throw Error('Duplicate result scope');
  versions[id]=version;
  return {schoolId,year,classId,id,version,name:titles.get(term),active:true};
 });
 return {schoolId,active:true,expiresAt,exams,versions};
}
