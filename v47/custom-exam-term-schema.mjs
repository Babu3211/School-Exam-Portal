import {validateSchoolId} from './school-paths.mjs';

// Pure schema checks only. A valid shape is NOT proof that the caller may use
// the term; callers must resolve the document under a freshly verified school.
const CUSTOM_ID=/^custom_[a-z0-9]{12,32}$/;
const MAX_LABEL_LENGTH=60;
const MAX_ORDER=9999;

export function validateCustomExamTermId(id){
 if(typeof id!=='string'||!CUSTOM_ID.test(id))throw new Error('Invalid custom exam term ID');
 return id;
}

export function normalizeExamTermLabel(label){
 if(typeof label!=='string')throw new Error('Invalid exam term label');
 const normalized=label.normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('en');
 if(!normalized||normalized.length>MAX_LABEL_LENGTH||normalized.includes('/')||/[\\u0000-\\u001f\\u007f]/u.test(normalized)||normalized==='.'||normalized==='..'||/^__.*__$/.test(normalized))throw new Error('Invalid exam term label');
 return normalized;
}

export function validateCustomExamTermDocument({id,data,schoolId}){
 validateSchoolId(schoolId);
 validateCustomExamTermId(id);
 if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('Invalid custom exam term document');
 const keys=Object.keys(data).sort();
 const expected=['active','createdAt','createdBy','kind','label','labelKey','normalizedLabel','order','schemaVersion','schoolId','term','updatedAt','updatedBy'].sort();
 if(keys.length!==expected.length||keys.some((key,index)=>key!==expected[index]))throw new Error('Invalid custom exam term document fields');
 if(data.schoolId!==schoolId||data.term!==id||data.kind!=='custom'||data.schemaVersion!==1)throw new Error('Custom exam term identity mismatch');
 const normalizedLabel=normalizeExamTermLabel(data.label);
 if(normalizedLabel.includes('/')||data.normalizedLabel!==normalizedLabel||data.labelKey!==normalizedLabel)throw new Error('Invalid custom exam term label index identity');
 if(typeof data.label!=='string'||data.label.trim()!==data.label||data.label.length>MAX_LABEL_LENGTH)throw new Error('Invalid custom exam term label');
 if(!Number.isSafeInteger(data.order)||data.order<0||data.order>MAX_ORDER)throw new Error('Invalid custom exam term order');
 if(typeof data.active!=='boolean')throw new Error('Invalid custom exam term active state');
 for(const field of ['createdAt','updatedAt'])if(data[field]===null||data[field]===undefined)throw new Error('Missing custom exam term timestamp');
 for(const field of ['createdBy','updatedBy'])if(typeof data[field]!=='string'||!data[field].trim()||data[field].length>128)throw new Error('Invalid custom exam term actor');
 return Object.freeze({id,schoolId,label:data.label,labelKey:data.labelKey,normalizedLabel,createdBy:data.createdBy,order:data.order,active:data.active,kind:'custom'});
}

export function assertUniqueExamTermLabel(label,existingLabels){
 const normalized=normalizeExamTermLabel(label);
 if(!Array.isArray(existingLabels))throw new TypeError('Existing exam term labels must be an array');
 if(existingLabels.some(value=>normalizeExamTermLabel(value)===normalized))throw new Error('Exam term label already exists');
 return normalized;
}
