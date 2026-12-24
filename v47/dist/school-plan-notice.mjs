// A school's yearly end date: a notice for its Admin in the last 30 days, and the true reason when login stops.
async function readPlan({auth,schoolId,win=window}){
 if(win.location.pathname.startsWith('/demo/')||!auth?.currentUser)return null;
 try{const r=await win.fetch('/__smss/school:plan',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+await auth.currentUser.getIdToken()},body:JSON.stringify({iemisCode:schoolId}),cache:'no-store',credentials:'omit'});return r.ok?await r.json():null}catch{return null}
}
export async function planStopReason(o){const p=await readPlan(o);return p?.expired?'विद्यालयको वार्षिक म्याद '+p.paidUntil.slice(0,10)+' (A.D.) मा सकियो। नवीकरण गर्न सम्पर्क गर्नुहोस्। तपाईंहरूको सबै data सुरक्षित छ।':''}
export async function showPlanNotice({auth,schoolId,role,doc=document,isCurrent}){
 doc.getElementById('schoolPlanNotice')?.remove();if(role!=='school_admin')return;
 const p=await readPlan({auth,schoolId});if(!p?.paidUntil||p.expired||p.daysLeft>30||!isCurrent())return;
 const e=doc.createElement('p');e.id='schoolPlanNotice';e.setAttribute('role','status');e.style.cssText='margin:0 0 12px;padding:12px 14px;border:1px solid #c98a1b;border-radius:10px;background:#fff6e0;color:#4a3000;font-size:15px;line-height:1.5';
 e.textContent='वार्षिक म्याद '+p.daysLeft+' दिनमा सकिन्छ ('+p.paidUntil.slice(0,10)+' A.D.)। नरोकियोस् भन्न समयमै नवीकरण गर्नुहोस्।';doc.getElementById('dashboard-top').prepend(e);
}
