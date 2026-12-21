// V47 only adapts term IDs; the assessment schema is the actual V46 implementation.
import {iemisEntrySchema} from './iemis-entry.js';
export const V47_IEMIS_TERMS=Object.freeze(['weekly','monthly','1st','2nd','3rd','final']);
export const V46_TERM_MAP=Object.freeze({'1st':'first','2nd':'second','3rd':'third','final':'annual'});
export function iemisComponentPreview(classValue,term,subject=''){
 const klass=String(classValue).trim();
 if(!/^(?:[1-9]|10)$/.test(klass))throw Error('Verified V46 IEMIS component preview is limited to Classes 1–10');
 if(!V47_IEMIS_TERMS.includes(term))throw Error('Unsupported V47 exam term');
 if(Number(klass)>5&&!V46_TERM_MAP[term])throw Error('Weekly and Monthly have no verified V46 IEMIS component mapping yet');
 return iemisEntrySchema(klass,V46_TERM_MAP[term],subject);
}
