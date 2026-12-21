import {verifySchoolSession} from './verified-school-session.mjs';
import {validateSchoolId} from './school-paths.mjs';
const roleAllowed=r=>['school_admin','viewer'].includes(r);
const boundedText=(v,max)=>typeof v==='string'&&v.length<=max;
const safePhoto=v=>typeof v==='string'&&v.length<=246000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v);
const safeLogo=v=>typeof v==='string'&&v.length<=900000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v);
export async function loadSchoolArchive({db,api,auth,schoolId,assertCurrent,expectedRole=null,scope='all'}){
 if(!['all','certificates','gallery'].includes(scope))throw Error('Invalid archive scope');
 validateSchoolId(schoolId);
 const uid=auth?.currentUser?.uid;
 if(!uid||typeof assertCurrent!=='function')throw Error('Verified school session required');
 const check=()=>{assertCurrent();if(auth.currentUser?.uid!==uid)throw Error('Session changed')};
 const read=async p=>{check();const s=await api.getDocFromServer(api.doc(db,...p.split('/')));check();return s.exists()?s.data():null};
 const verify=()=>verifySchoolSession({schoolId,uid,readDocument:read});
 const session=await verify();
 if(!roleAllowed(session.role))throw Error('School Admin or Viewer required');
 if(expectedRole!==null&&session.role!==expectedRole)throw Error('School membership changed');
 const list=async(collection,cap)=>{
  const q=api.query(api.collection(db,'schools',schoolId,collection),api.orderBy('__name__'),api.limit(cap+1));
  const result=await api.getDocsFromServer(q);check();
  if(!Array.isArray(result.docs)||result.docs.length>cap)throw Error('Archive inventory exceeds safe limit');
  const seen=new Set();
  return result.docs.map(d=>{
   const f=d.data();
   if(!/^[A-Za-z0-9_-]{1,128}$/.test(d.id??'')||seen.has(d.id)||d.ref?.path!=='schools/'+schoolId+'/'+collection+'/'+d.id||f?.schoolId!==schoolId)throw Error('Invalid school archive identity');
   seen.add(d.id);return {...f,id:d.id};
  });
 };
 const [certs,parts,profile,school]=await Promise.all([scope==='gallery'?Promise.resolve([]):list('certificates',300),scope==='certificates'?Promise.resolve([]):list('school_gallery',5),read('schools/'+schoolId+'/school_settings/profile'),read('schools/'+schoolId)]);
 if(profile&&profile.schoolId!==schoolId||school?.id!==schoolId||school.active!==true)throw Error('School profile changed');
 const certificates=certs.map(f=>{
  if(!boundedText(f.certificateNumber,128)||!f.certificateNumber.trim()||!['Transfer Certificate','Character Certificate','Study Certificate'].includes(f.certificateType)||!boundedText(f.studentName,300)||!boundedText(f.className,80)||!boundedText(f.issueDate,30)||!boundedText(f.academicYear,20)||['fatherName','guardianName','remarks','address','dob'].some(k=>f[k]!==undefined&&!boundedText(f[k],2000)))throw Error('Invalid original certificate format');
  return Object.freeze(Object.fromEntries(['id','certificateNumber','certificateType','studentName','className','issueDate','academicYear','fatherName','guardianName','remarks','address','dob'].map(k=>[k,f[k]??''])));
 }).sort((a,b)=>b.issueDate.localeCompare(a.issueDate)||a.certificateNumber.localeCompare(b.certificateNumber));
 const photos=[];
 for(const p of parts.sort((a,b)=>a.id.localeCompare(b.id))){
  if(!/^part_0[1-5]$/.test(p.id)||!Array.isArray(p.photos)||p.photos.length>4||!p.photos.every(safePhoto))throw Error('Unsafe or invalid school gallery');
  photos.push(...p.photos);
 }
 // Reuse the tenant's existing settings/branding logo; never use the reference school's logo.
 const base='schools/'+schoolId;
 const readLogoSource=async path=>{try{return await read(path)}catch(e){check();if(e?.code==='permission-denied')return null;throw e}};
 const branding=await readLogoSource(base+'/school_public_branding/main');
 const logoFrom=source=>{if(!source)return '';if(source.schoolId!==schoolId)throw Error('Cross-school branding rejected');return [source.logoDataUrl,source.logoUrl].find(safeLogo)||''};
 let schoolLogo=logoFrom(profile)||logoFrom(branding);
 if(!schoolLogo)schoolLogo=logoFrom(await readLogoSource(base+'/school_settings/main'));
 const fresh=await verify();check();
 if(fresh.role!==session.role||!roleAllowed(fresh.role))throw Error('School membership changed');
 const name=profile?.nameEnglish||profile?.schoolName||school.name;
 if(!boundedText(name,500)||!name.trim())throw Error('School name unavailable');
 return Object.freeze({schoolId,schoolName:name,schoolLogo,schoolAddress:profile?.addressEnglish||profile?.address||'',certificates:Object.freeze(certificates),photos:Object.freeze(photos),readOnly:true});
}
