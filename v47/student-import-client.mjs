// Same-origin trusted runtime only, never a Firestore fallback.
export async function requestStudentImport({schoolId,cells,reviewDigest=null,getIdToken,fetchImpl,assertCurrent}){
 if(typeof getIdToken!=='function'||typeof fetchImpl!=='function'||typeof assertCurrent!=='function'||!Array.isArray(cells)||cells.length<2||cells.length>101||(reviewDigest!==null&&!/^[a-f0-9]{64}$/.test(reviewDigest)))throw Error('Invalid import request');
 assertCurrent();const token=await getIdToken();assertCurrent();
 if(typeof token!=='string'||!token.trim())throw Error('Verified login required');
 const response=await fetchImpl('/api/v47/students/import',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',redirect:'error',body:JSON.stringify({schoolId,cells,reviewDigest})});
 assertCurrent();if(!response?.ok)throw Error('Trusted student import unavailable or review changed');
 let body;try{body=await response.json()}catch{throw Error('Import response unavailable')}
 assertCurrent();const r=body?.result;
 if(r?.schoolId!==schoolId||!Number.isInteger(r.count)||r.count<1||r.count>=cells.length||!Array.isArray(r.classes)||r.committed!==(reviewDigest!==null)||(reviewDigest===null&&!/^[a-f0-9]{64}$/.test(r.reviewDigest??'')))throw Error('Unexpected import response');
 return r;
}
export async function studentImportAvailable(fetchImpl){
 try{const response=await fetchImpl('/api/v47/runtime-status',{cache:'no-store',credentials:'same-origin',redirect:'error'});if(!response.ok)return false;const result=await response.json();return result?.format==='smss-v47-runtime-status-v1'&&result.version==='V47'&&result.studentImportEnabled===true}catch{return false}
}
