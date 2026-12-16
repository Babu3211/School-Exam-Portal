// Stable identifiers shared by V47 exam, marks and assessment-settings validation.
export const BUILTIN_EXAM_TERMS=Object.freeze(['weekly','monthly','1st','2nd','3rd','final']);
export const EXAM_TERMS=BUILTIN_EXAM_TERMS;
const CUSTOM_TERM_ID=/^custom_[a-z0-9](?:[a-z0-9-]{0,39})$/;
export function validateExamTerm(term){
 if(typeof term!=='string'||(!BUILTIN_EXAM_TERMS.includes(term)&&!CUSTOM_TERM_ID.test(term)))throw new Error('Unsupported exam term');
 return term;
}
export function prepareCustomExamTerm(label){
 if(typeof label!=='string')throw new Error('Exam term name required');
 const displayName=label.normalize('NFKC').trim().replace(/\s+/g,' ');
 if(displayName.length<2||displayName.length>48||!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]*$/u.test(displayName))throw new Error('Exam term name must be 2–48 letters or numbers');
 let slug=displayName.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40).replace(/-$/,'');
 if(!slug){let a=2166136261,b=0x9e3779b9,index=0;for(const ch of displayName){const cp=ch.codePointAt(0);a=Math.imul(a^cp,16777619)>>>0;b=Math.imul(b^(cp+index++),2246822519)>>>0;}slug='term-'+a.toString(36)+b.toString(36);}
 return Object.freeze({id:validateExamTerm('custom_'+slug),label:displayName});
}
