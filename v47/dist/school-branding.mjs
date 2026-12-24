// School logo and login photos. Pictures only: no login, role or student data.
// Public documents: schools/{id}/login_branding/main (logo, one Home banner)
// and .../photos (up to five login photos). Failure always keeps the default look.
export const MAX_LOGIN_PHOTOS=5;
export const LOGO_LIMIT=120000,PHOTO_LIMIT=140000;
// Shown on a device that has never opened a school before.
export const DEFAULT_BRANDING_SCHOOL='300160003';
const CACHE_PREFIX='smss-v47-branding-',RECHECK_MS=10*60*1000,SLIDE_MS=5000;
const IMAGE=/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export const safeImage=(value,limit=PHOTO_LIMIT)=>typeof value==='string'&&value.length<=limit&&IMAGE.test(value)?value:'';
export function brandingMain(schoolId,data){
 if(!data||data.schoolId!==schoolId||!Number.isSafeInteger(data.version))return null;
 return {version:data.version,logo:safeImage(data.logo,LOGO_LIMIT),banner:safeImage(data.banner)};
}
export function brandingPhotos(schoolId,data){
 if(!data||data.schoolId!==schoolId||!Array.isArray(data.photos))return [];
 return data.photos.slice(0,MAX_LOGIN_PHOTOS).map(v=>safeImage(v)).filter(Boolean);
}
export function installSchoolBranding(doc,{isSignedIn=()=>false,now=()=>Date.now()}={}){
 const win=doc.defaultView;
 let connection=null,current=null,timer=null,shown='';
 const wide=()=>win.matchMedia('(min-width:1000px)').matches;
 const readCache=id=>{try{const c=JSON.parse(win.localStorage.getItem(CACHE_PREFIX+id)||'null');return c&&c.schoolId===id?c:null}catch{return null}};
 const writeCache=(id,value)=>{try{
  for(const key of Object.keys(win.localStorage))if(key.startsWith(CACHE_PREFIX)&&key!==CACHE_PREFIX+id)win.localStorage.removeItem(key);
  win.localStorage.setItem(CACHE_PREFIX+id,JSON.stringify({...value,schoolId:id}));
 }catch{/* display convenience only */}};
 const read=async(id,name)=>{const s=await connection.api.getDocFromServer(connection.api.doc(connection.db,'schools',id,'login_branding',name));return s.exists()?s.data():null};
 function applyLogo(logo){
  for(const img of doc.querySelectorAll('.hero-logo,.portal-mark,.dashboard-school-logo,.sll-logo img')){
   if(logo){if(img.getAttribute('src')!==logo)img.src=logo;img.setAttribute('data-school-logo','');}
   else if(img.hasAttribute('data-school-logo')){img.src='./icon-192.png';img.removeAttribute('data-school-logo');}
  }
 }
 function stopSlides(){win.clearInterval(timer);timer=null;}
 function applyPhotos(photos){
  const key=photos.length+':'+photos.map(p=>p.length+p.slice(-24)).join('|');
  if(key===shown)return;shown=key;stopSlides();
  doc.getElementById('loginPhotos')?.remove();doc.body.classList.toggle('has-login-photos',photos.length>0);
  if(!photos.length)return;
  const box=doc.createElement('div');box.id='loginPhotos';box.setAttribute('aria-hidden','true');
  const slides=photos.map(src=>{const slide=doc.createElement('div');slide.className='login-slide';for(const cls of ['login-slide-back','login-slide-photo']){const img=doc.createElement('img');img.className=cls;img.alt='';img.src=src;slide.append(img)}box.append(slide);return slide});
  const dots=doc.createElement('div');dots.className='login-slide-dots';
  const marks=photos.map(()=>{const dot=doc.createElement('span');dots.append(dot);return dot});
  if(photos.length>1)box.append(dots);
  let index=0;const show=()=>{slides.forEach((s,i)=>s.classList.toggle('active',i===index));marks.forEach((d,i)=>d.classList.toggle('active',i===index))};
  show();doc.body.prepend(box);
  if(photos.length>1)timer=win.setInterval(()=>{if(doc.hidden||isSignedIn())return;index=(index+1)%photos.length;show()},SLIDE_MS);
 }
 // photos:null means "not read on this screen", so whatever is shown stays.
 const apply=c=>{applyLogo(c?.logo??'');if(!c||Array.isArray(c.photos))applyPhotos(c?.photos??[])};
 // One small read; the photos are read again only after the Admin changes them.
 async function load(id,{photos=false}={}){
  const cached=readCache(id);
  const fresh=cached&&Number.isFinite(cached.checkedAt)&&cached.checkedAt<=now()&&now()-cached.checkedAt<RECHECK_MS;
  if(!connection||(fresh&&(!photos||Array.isArray(cached.photos))))return cached;
  const main=fresh?cached:brandingMain(id,await read(id,'main'));
  const next={version:main?.version??0,logo:main?.logo??'',banner:main?.banner??'',photos:null,checkedAt:now()};
  if(!main||!next.version)next.photos=[];
  else if(cached?.version===next.version&&Array.isArray(cached.photos))next.photos=cached.photos;
  else if(photos)next.photos=brandingPhotos(id,await read(id,'photos'));
  writeCache(id,next);return next;
 }
 async function refresh(){
  const id=current;if(!id)return;
  try{const value=await load(id,{photos:!isSignedIn()&&wide()});if(current===id)apply(value)}catch{/* keep what is already shown */}
 }
 return {
  select(schoolId){const id=/^[0-9]{5,20}$/.test(schoolId??'')?schoolId:DEFAULT_BRANDING_SCHOOL;if(id!==current){current=id;apply(readCache(id));}void refresh();},
  connect(value){connection=value;void refresh();},
  // Home shows only the first photo. null = the school has not saved any branding yet.
  async banner(schoolId){const value=await load(schoolId);return value?.version?value.banner:null;},
  changed(schoolId){try{win.localStorage.removeItem(CACHE_PREFIX+schoolId)}catch{}if(schoolId===current)void refresh();}
 };
}
