// Single source of truth for the per-class student ceiling (owner decision,
// 20 Dec 2026). Every Student Add/Import, roster, Mark Entry, Draft, Review
// and Ledger path must use this value; Firestore Rules mirror it (<= 100).
export const MAX_CLASS_STUDENTS=100;
export const classLimitMessage=()=>'एउटा कक्षामा अधिकतम '+'१००'+' विद्यार्थी मात्र राख्न मिल्छ। कुनै परिवर्तन सुरक्षित गरिएको छैन।';
export function assertClassSize(count,{adding=0}={}){
 if(!Number.isSafeInteger(count)||count<0||!Number.isSafeInteger(adding)||adding<0)throw new TypeError('Class size count required');
 if(count+adding>MAX_CLASS_STUDENTS)throw new RangeError(classLimitMessage());
 return count+adding;
}
