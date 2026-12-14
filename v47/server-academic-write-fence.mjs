// Trusted transaction guard; missing/false matches the Rules candidate.
// Read the school document INSIDE the transaction that performs writes,
// so a concurrent freeze changes the transaction's read set.
export function assertAcademicWritesOpen(school){
 if(!school||typeof school!=='object'||Array.isArray(school)||
   (Object.hasOwn(school,'academicWriteFrozen')&&school.academicWriteFrozen!==false))
  throw Error('School academic maintenance: writes temporarily blocked');
}
