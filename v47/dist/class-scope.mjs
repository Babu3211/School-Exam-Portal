// Classes and terms of the Main Mark Ledger, in one place.
export const LEDGER_CLASS=/^(?:[1-9]|1[0-2])$/;
export const isLedgerClass=v=>typeof v==='string'&&LEDGER_CLASS.test(v);
export const LEDGER_TERMS=Object.freeze(['1st','2nd','3rd','final']);
// Classes 11 and 12: Theory and Internal/Practical in every term, and each student may take different subjects.
export const isUpperClass=v=>['11','12'].includes(String(v));
// Student rows kept in a saved class record (Admin rows are a list, Teacher rows a map).
export const savedRowIds=stored=>Array.isArray(stored?.entries)?stored.entries.map(r=>r?.studentId):Object.keys(stored?.entries??{});
