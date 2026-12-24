import {validateSchoolId} from './school-paths.mjs';

// School ID and the registry's IEMIS identity are immutable in this form.
// This profile is deliberately scoped to the verified school's settings document.
export const SCHOOL_PROFILE_FIELDS=['nameEnglish','nameNepali','addressEnglish','addressNepali','establishedEnglish','establishedNepali'];
function clean(value,max,label,required=false){
 if(typeof value!=='string')throw new TypeError(label+' must be text');
 const text=value.trim().replace(/\s+/g,' ');
 if((required&&text.length<3)||text.length>max)throw new RangeError(label+' length is invalid');
 if(/[\u0000-\u001f\u007f]/.test(text))throw new Error(label+' contains unsupported characters');
 return text;
}
export function schoolProfileView(profile={},registryName=''){
 const source=profile&&typeof profile==='object'&&!Array.isArray(profile)?profile:{};
 const text=key=>typeof source[key]==='string'?source[key]:'';
 return Object.freeze({
  nameEnglish:text('nameEnglish')||String(registryName||''),
  nameNepali:text('nameNepali'),
  addressEnglish:text('addressEnglish'),
  addressNepali:text('addressNepali'),
  establishedEnglish:text('establishedEnglish'),
  establishedNepali:text('establishedNepali')
 });
}
export function validateSchoolProfile(input,schoolId){
 const id=validateSchoolId(schoolId);
 if(!input||typeof input!=='object'||Array.isArray(input))throw new TypeError('School profile required');
 if(input.schoolId!==undefined&&input.schoolId!==id)throw new Error('School ID cannot be changed');
 return Object.freeze({
  schoolId:id,
  nameEnglish:clean(input.nameEnglish,160,'English school name',true),
  nameNepali:clean(input.nameNepali,160,'Nepali school name'),
  addressEnglish:clean(input.addressEnglish,300,'English address'),
  addressNepali:clean(input.addressNepali,300,'Nepali address'),
  establishedEnglish:clean(input.establishedEnglish??'',60,'English establishment date'),
  establishedNepali:clean(input.establishedNepali??'',60,'Nepali establishment date')
 });
}
// Establishment is written in Bikram Sambat: a year, or a full date. Any other wording is left for the Admin.
const BS_DATE=/^(?:वि\.?\s*सं\.?\s*)?([12]\d{3}(?:[\/.-]\d{1,2}){0,2})\s*(?:साल|वि\.?\s*सं\.?)?$/;
const asciiDigits=text=>String(text??'').replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d));
export const nepaliDigits=text=>String(text??'').replace(/[0-9]/g,d=>'०१२३४५६७८९'[d]);
export const establishedBs=text=>asciiDigits(text).trim().match(BS_DATE)?.[1]??'';
export const establishedEnglishFrom=text=>{const date=establishedBs(text);return date?date+' B.S.':''};
export function canEditSchoolProfile(role){return role==='school_admin'}
export function profileSignature(profile){
 return JSON.stringify(SCHOOL_PROFILE_FIELDS.map(key=>String(profile?.[key]??'')));
}

// A missing or partially populated profile still needs a first explicit Save.
// Compare actual persisted fields, not fallback registry display values.
export function schoolProfileAlreadyStored(record,data){
 return !!record&&record.schoolId===data.schoolId&&SCHOOL_PROFILE_FIELDS.every(k=>Object.hasOwn(record,k)&&record[k]===data[k]);
}

// Optional migrated school banner. Only bounded raster data URLs from the
// verified tenant are allowed; never fetch a remote URL or reuse another school.
export function schoolBannerPhoto(schoolId,records){
 validateSchoolId(schoolId);
 if(!Array.isArray(records)||records.length>20)throw Error('Invalid photo inventory');
 for(const record of records){
  if(!record)continue;
  if(record.schoolId!==schoolId)throw Error('Cross-school photo rejected');
 }
 for(const record of records){
  if(!record)continue;
  const photos=Array.isArray(record.schoolPhotos)?record.schoolPhotos:Array.isArray(record.photos)?record.photos:[];
  for(const src of photos.slice(0,20)){
   if(typeof src==='string'&&src.length<=900000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(src))return src;
  }
 }
 return null;
}
