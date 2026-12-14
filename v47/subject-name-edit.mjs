import {requiresElectiveNameMigration} from './subject-elective-dependency.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {canAccessSchool} from './permissions.mjs';
import {validSchoolClass} from './class-catalog.mjs';
import {validateEnglishSubjectName} from './subject-validation.mjs';
// Name correction only. Stable subject identity and every numeric setting remain intact.
export async function updateSchoolSubjectName({db,api,auth,actor,schoolId,subjectId,classId,expectedName,name,assertCurrent}){
 validateSchoolId(schoolId);
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(subjectId)||!validSchoolClass(classId)||typeof expectedName!=='string'||typeof name!=='string'||typeof assertCurrent!=='function')throw Error('Invalid subject edit');
 const clean=validateEnglishSubjectName(name);
 if(clean.length<2||clean.length>160||/[\u0000-\u001f\u007f]/.test(clean))throw Error('Invalid subject name');
 const uid=auth?.currentUser?.uid;
 const check=()=>{assertCurrent();if(!uid||auth?.currentUser?.uid!==uid||actor?.uid!==uid||actor?.role!=='school_admin'||!canAccessSchool(actor,schoolId,'write'))throw Error('School Admin permission changed')};
 check();
 const school=api.doc(db,'schools',schoolId),member=api.doc(db,'schools',schoolId,'members',uid),ref=api.doc(db,'schools',schoolId,'subjects',subjectId);
 await api.runTransaction(db,async tx=>{
  check();
  const [ss,ms,ps]=await Promise.all([school,member,ref].map(r=>tx.get(r)));
  const s=ss.data(),m=ms.data(),p=ps.data();
  if(!ss.exists()||s?.id!==schoolId||s.active!==true||!ms.exists()||m?.uid!==uid||m.schoolId!==schoolId||m.role!=='school_admin'||m.active!==true)throw Error('School Admin permission changed');
  if(!ps.exists()||p?.schoolId!==schoolId||p.class!==classId||p.active!==true||p.name!==expectedName)throw Error('Subject changed; reload before editing');
  check();
  if(clean!==p.name&&(['9','10'].includes(classId)||requiresElectiveNameMigration(classId,p.name,clean)))throw Error('कक्षा ९–१० मा विषयको नाम परिवर्तन गर्न विद्यार्थीको ऐच्छिक विषय छनोटको सुरक्षित संयुक्त समीक्षा तथा Update आवश्यक छ।');
  if(clean!==p.name)tx.update(ref,{name:clean});
 });
 return {id:subjectId,name:clean,updated:true};
}
