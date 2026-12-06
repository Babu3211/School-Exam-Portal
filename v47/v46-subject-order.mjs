// Reuse the exact V46 IEMIS subject ordering for daily selectors.
// Only presentation order changes: retain each school-specific ID and object.
import {iemisSubjects} from './iemis-ledger.js';
export function orderV46SubjectRows(rows,classNo){
 if(!Array.isArray(rows)||!/^(?:[1-9]|10)$/.test(String(classNo)))return rows;
 const name=row=>String(row.name??row.id??'');
 const queues=new Map();
 for(const row of rows){const key=name(row);if(!queues.has(key))queues.set(key,[]);queues.get(key).push(row)}
 return iemisSubjects(rows.map(name),'entry',Number(classNo)).map(key=>queues.get(key).shift());
}
