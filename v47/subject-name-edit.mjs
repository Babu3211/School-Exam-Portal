import {requiresElectiveNameMigration} from './subject-elective-dependency.mjs';
import {electiveSlotForSubject} from './elective-roster-review.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {canAccessSchool} from './permissions.mjs';
import {validSchoolClass} from './class-catalog.mjs';
import {validateEnglishSubjectName} from './subject-validation.mjs';
const normalized=v=>typeof v==='string'?v.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' '):'';
// Name correction keeps the subject document ID and updates name-based elective
// selections in the same transaction. Oversized/ambiguous migrations stop whole.
export async function updateSchoolSubjectName({db,api,auth,actor,schoolId,subjectId,classId,expectedName,name,assertCurrent}){
 validateSchoolId(schoolId);
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(subjectId)||!validSchoolClass(classId)||typeof expectedName!=='string'||typeof name!=='string'||typeof assertCurrent!=='function')throw Error('Invalid subject edit');
 const clean=validateEnglishSubjectName(name);
 if(clean.length<2||clean.length>160||/[\u0000-\u001f\u007f]/.test(clean))throw Error('Invalid subject name');
 const uid=auth?.currentUser?.uid;
 const check=()=>{assertCurrent();if(!uid||auth?.currentUser?.uid!==uid||actor?.uid!==uid||actor?.role!=='school_admin'||!canAccessSchool(actor,schoolId,'write'))throw Error('School Admin permission changed')};
 check();
 const school=api.doc(db,'schools',schoolId),member=api.doc(db,'schools',schoolId,'members',uid),ref=api.doc(db,'schools',schoolId,'subjects',subjectId);
 let migratedStudents=0;
 // A browser transaction reads single documents only, never a query. The two lists are read first, and every record
 // that will change is read again inside the transaction, so a choice changed meanwhile stops the whole correction.
 const migrate=requiresElectiveNameMigration(classId,expectedName,clean),oldSlot=electiveSlotForSubject(expectedName);
 let subjectSnapshot,studentSnapshot;
 if(migrate){
  if(typeof api.collection!=='function'||typeof api.query!=='function'||typeof api.where!=='function'||typeof api.getDocsFromServer!=='function')throw Error('Safe elective migration query unavailable');
  const list=name=>api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,name),api.where('class','==',classId)));
  [subjectSnapshot,studentSnapshot]=await Promise.all([list('subjects'),oldSlot?list('students'):null]);
 }
 await api.runTransaction(db,async tx=>{
  check();
  const [ss,ms,ps]=await Promise.all([school,member,ref].map(r=>tx.get(r)));
  const s=ss.data(),m=ms.data(),p=ps.data();
  if(!ss.exists()||s?.id!==schoolId||s.active!==true||!ms.exists()||m?.uid!==uid||m.schoolId!==schoolId||m.role!=='school_admin'||m.active!==true)throw Error('School Admin permission changed');
  if(!ps.exists()||p?.schoolId!==schoolId||p.class!==classId||p.active!==true||p.name!==expectedName)throw Error('Subject changed; reload before editing');
  if(clean===p.name)return;
  check();
  const newSlot=electiveSlotForSubject(clean);
  if(migrate){
   if(!Array.isArray(subjectSnapshot.docs)||subjectSnapshot.docs.length>100)throw Error('Subject catalogue requires review before rename');
   const subjectRows=subjectSnapshot.docs.map(d=>({id:d.id,data:d.data()}));
   if(subjectRows.some(x=>!x.data||x.data.schoolId!==schoolId||x.data.class!==classId))throw Error('Unverified subject catalogue');
   if(newSlot&&subjectRows.some(x=>x.id!==subjectId&&x.data.active===true&&electiveSlotForSubject(x.data.name)===newSlot&&normalized(x.data.name)===normalized(clean)))throw Error('त्यही ऐच्छिक समूहमा उही नामको विषय पहिल्यै छ।');
   if(oldSlot){
    const oldMatches=subjectRows.filter(x=>x.data.active===true&&electiveSlotForSubject(x.data.name)===oldSlot&&normalized(x.data.name)===normalized(p.name));
    if(oldMatches.length!==1||oldMatches[0].id!==subjectId)throw Error('पुरानो ऐच्छिक विषयको नाम दोहोरिएको छ; पहिले duplicate सच्याउनुहोस्।');
    if(!Array.isArray(studentSnapshot.docs)||studentSnapshot.docs.length>1500)throw Error('विद्यार्थी सूचीको सुरक्षित सीमा नाघ्यो।');
    const changes=[];
    for(const studentDoc of studentSnapshot.docs){
     const d=studentDoc.data();
     if(!d||d.schoolId!==schoolId||d.class!==classId)throw Error('Unverified student in elective migration');
     const has1=Object.hasOwn(d,'optionalSubject1'),has2=Object.hasOwn(d,'optionalSubject2');
     if((has1&&typeof d.optionalSubject1!=='string')||(has2&&typeof d.optionalSubject2!=='string'))throw Error('विद्यार्थीको ऐच्छिक विषय विवरण जाँच आवश्यक छ।');
     const match1=has1&&normalized(d.optionalSubject1)===normalized(p.name);
     const match2=has2&&normalized(d.optionalSubject2)===normalized(p.name);
     if(!match1&&!match2)continue;
     if((match1&&oldSlot!=='optionalSubject1')||(match2&&oldSlot!=='optionalSubject2')||(match1&&match2))throw Error('विद्यार्थीको ऐच्छिक विषय छनोट अस्पष्ट छ।');
     if(newSlot&&newSlot!==oldSlot&&normalized(d[newSlot]))throw Error('विद्यार्थीको अर्को ऐच्छिक विषय पहिले नै छ; छनोट नमेटी नाम बदल्न मिल्दैन।');
     const patch={};
     if(newSlot)patch[newSlot]=clean;
     if(!newSlot||newSlot!==oldSlot)patch[oldSlot]='';
     changes.push({ref:api.doc(db,'schools',schoolId,'students',studentDoc.id),patch,seen:d});
    }
    if(changes.length>450)throw Error('४५० भन्दा बढी विद्यार्थीको छनोट बदलिनुपर्ने भएकाले सुरक्षित रूपमा एकैपटक Update गर्न सकिँदैन।');
    const current=await Promise.all(changes.map(x=>tx.get(x.ref)));
    if(current.some((x,i)=>!x.exists()||['schoolId','class','optionalSubject1','optionalSubject2'].some(k=>x.data()[k]!==changes[i].seen[k])))throw Error('विद्यार्थीको विवरण भर्खरै बदलियो। पेज फेरि खोलेर नाम बदल्नुहोस्।');
    check();
    for(const change of changes)tx.update(change.ref,change.patch);
    migratedStudents=changes.length;
   }
  }
  check();
  tx.update(ref,{name:clean});
 });
 return {id:subjectId,name:clean,updated:true,migratedStudents};
}
