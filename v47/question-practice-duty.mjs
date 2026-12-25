// Client-side controls for local, unapproved practice only; no publication or database write.
// Explicit subject aliases; no fuzzy matching, optional/compulsory substitutions or inferred duties.
const norm=v=>String(v??'').normalize('NFC').toLowerCase().replace(/\(\s*\d{4}\s*\)\s*$/,'').replace(/[^\p{L}\p{M}\p{N}]/gu,'');
const aliases={
 science:['Science','Science and Technology','Science & Technology','Comp. Science and Technology','Compulsory Science and Technology','विज्ञान','विज्ञान तथा प्रविधि'],
 math:['Mathematics','Compulsory Mathematics','Comp. Mathematics','गणित','अनिवार्य गणित'],
 optionalMath:['Optional Mathematics','Additional Mathematics','Opt. I Additional Mathematics','Optional I Additional Mathematics','ऐच्छिक गणित','अतिरिक्त गणित','ऐच्छिक प्रथम अतिरिक्त गणित'],
 computer:['Optional Computer Science','Computer Science','Opt. II Computer Science','Optional II Computer Science','कम्प्युटर विज्ञान','ऐच्छिक द्वितीय कम्प्युटर विज्ञान'],
 social:['Social Studies','Comp. Social Studies','Compulsory Social Studies','Social Studies and Human Value Education','Social Studies & Human Value Education','Social Studies and Human Values Education','सामाजिक अध्ययन तथा मानवमूल्य शिक्षा','सामाजिक अध्ययन','सामाजिक अध्ययन तथा मानव मूल्य शिक्षा'],
 environment:['Environmental Science','Environment Science','Opt. I Environmental Science','Optional I Environmental Science','वातावरण विज्ञान','ऐच्छिक प्रथम वातावरण विज्ञान'],
 nepali:['Nepali','Comp. Nepali','Compulsory Nepali','नेपाली','अनिवार्य नेपाली'],
 english:['English','Comp. English','Compulsory English','अङ्ग्रेजी','अंग्रेजी','अनिवार्य अंग्रेजी'],
 economics:['Economics','अर्थशास्त्र'],
 accounting:['Office Operation and Accounting','कार्यालय सञ्चालन तथा लेखा'],
 health:['Health and Physical Education','स्वास्थ्य तथा शारीरिक शिक्षा'],
 creative:['Health, Physical Education and Creative Arts','Health, Physical Education and Creative Art','Health, Physical and Creative Arts','Health, Physical and Creative Art','Health Physical & Creative Arts','Health Physical & Creative Art','Health, Physical Education & Creative Arts','स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला','स्वास्थ्य, शारीरिक शिक्षा तथा सिर्जनात्मक कला']
};
const keyByName=new Map(Object.entries(aliases).flatMap(([key,names])=>names.map(name=>[norm(name),key])));
const BASIC=['nepali','english','math','science','social','creative'];
export const PRACTICE_GRADES=Object.freeze(['6','7','8','9','10']);
export function practiceKey(grade,name){
 const g=String(grade),key=keyByName.get(norm(name));
 if(!key)return null;
 if(['9','10'].includes(g))return key==='creative'?null:key;
 return ['6','7','8'].includes(g)&&BASIC.includes(key)?key:null;
}
export const curriculumKeys=Object.freeze(['science','social','math','environment','nepali','english','economics','accounting','health']);
export function verifiedGrant(member,duty,subject){
 if(member?.role!=='teacher'||duty?.active!==true||duty.schoolId!==member.schoolId||duty.uid!==member.uid||
 !/^[A-Za-z0-9_-]{1,128}$/.test(duty.subjectId??'')||subject?.schoolId!==member.schoolId||subject.active!==true||subject.class!==duty.classId)return null;
 const key=practiceKey(duty.classId,subject.name);
 return key?{grade:duty.classId,key,subjectId:duty.subjectId}:null;
}
