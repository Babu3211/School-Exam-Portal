import {validSchoolClass} from './class-catalog.mjs';
const ID=/^[A-Za-z0-9_-]{1,128}$/;
// Only new subject names/corrections; historical records remain unchanged.
export function isEnglishSubjectName(value){
 const name=typeof value==='string'?value.trim():'';
 return name.length>=2&&name.length<=160&&/\p{Script=Latin}/u.test(name)&&/^[\p{Script=Latin}\p{Mark}0-9 &'’().,/:+_-]+$/u.test(name)&&!/[\u0900-\u097f\ua8e0-\ua8ff]/u.test(name);
}
export function validateEnglishSubjectName(value){
 if(!isEnglishSubjectName(value))throw Error('Subject name must be in English or Roman letters. विषयको नाम English वा Roman अक्षरमा राख्नुहोस्।');
 return value.trim();
}
export function validateSchoolSubject(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw new TypeError('Subject required');
 const {id,name}=input;
 if(typeof id!=='string'||!ID.test(id))throw new Error('Invalid subject ID');
 if(typeof name!=='string'||name.trim().length<2||name.trim().length>160)throw new Error('Invalid subject name');
 if(!validSchoolClass(input.class))throw new Error('Invalid subject class');
 if(input.active!==undefined&&typeof input.active!=='boolean')throw new Error('Invalid subject active flag');
 const marks={};
 for(const key of ['theoryFullMarks','practicalFullMarks']){
  const value=input[key];
  if(value===undefined||value===null||value==='')throw new Error('Examination Settings full marks required: '+key);
  if(typeof value!=='number'&&typeof value!=='string')throw new Error('Invalid Examination Settings full marks: '+key);
  if(typeof value==='string'&&!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value.trim()))throw new Error('Invalid Examination Settings full marks: '+key);
  const number=Number(value);
  if(!Number.isFinite(number)||number<0)throw new Error('Invalid Examination Settings full marks: '+key);
  marks[key]=number;
 }
 const rawCredit=input.creditHour;
 if(typeof rawCredit!=='number'&&typeof rawCredit!=='string'||typeof rawCredit==='string'&&!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(rawCredit.trim()))throw Error('Valid subject credit hours required for V46 GPA');
 const credit=Number(rawCredit);
 if(input.creditHour===undefined||input.creditHour===null||input.creditHour===''||!Number.isFinite(credit)||credit<=0||credit>100)throw new Error('Valid subject credit hours required for V46 GPA');
 return {id,name:name.trim(),class:input.class,active:input.active??true,creditHour:credit,...marks};
}
