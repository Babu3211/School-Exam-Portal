const BUILTIN_TERM_LABELS=Object.freeze({weekly:'Weekly',monthly:'Monthly','1st':'First Term','2nd':'Second Term','3rd':'Third Term',final:'Final Term'});
export function verifiedExamTermLabel(termId,customLabel){
 if(typeof termId!=='string'||!termId||termId.includes('/'))throw new Error('Valid exam term ID required');
 if(Object.hasOwn(BUILTIN_TERM_LABELS,termId))return BUILTIN_TERM_LABELS[termId];
 if(/^custom_[a-z0-9]{12,32}$/.test(termId)&&typeof customLabel==='string'&&customLabel.trim()===customLabel&&customLabel.length>0&&customLabel.length<=60)return customLabel;
 throw new Error('Verified custom exam term label required');
}
