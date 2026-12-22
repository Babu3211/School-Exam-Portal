// School Admin picker for the logo and up to five login photos.
import {MAX_LOGIN_PHOTOS,LOGO_LIMIT,PHOTO_LIMIT,brandingMain,brandingPhotos,safeImage} from './school-branding.mjs';
import {neError} from './nepali-feedback.mjs';
const STYLE=`#brandingArea .branding-row{display:flex;flex-wrap:wrap;align-items:center;gap:14px;margin:10px 0}
#brandingArea .branding-logo{width:96px;height:96px;object-fit:contain;border:1px solid #d5e2f1;border-radius:12px;background:#fff;padding:6px;box-sizing:border-box}
#brandingArea .branding-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin:12px 0;max-width:1000px}
#brandingArea figure{margin:0;border:1px solid #d5e2f1;border-radius:10px;padding:8px;background:#f8fbff}
#brandingArea figure img{display:block;width:100%;aspect-ratio:3/2;object-fit:cover;border-radius:7px}
#brandingArea figcaption{font-size:13px;font-weight:600;margin:7px 0 4px;color:#1f4a75}
#brandingArea figure button{margin:4px 4px 0 0!important;padding:6px 10px!important;font-size:13px!important;background:#fff!important;color:#195d96!important;border:1px solid #b8cde1!important}
#brandingArea .branding-empty{border:1px dashed #b8cde1;border-radius:10px;padding:16px;color:#4b6176;font-size:14px}
#brandingArea .branding-note{font-size:14px;line-height:1.6;margin:8px 0}`;
const TYPES=['image/png','image/jpeg','image/webp'];
function loadImage(src){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Photo खोल्न सकिएन। JPG वा PNG छान्नुहोस्।'));img.src=src})}
function draw(img,max,background){
 const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
 const context=canvas.getContext('2d');if(background){context.fillStyle=background;context.fillRect(0,0,canvas.width,canvas.height)}
 context.imageSmoothingQuality='high';context.drawImage(img,0,0,canvas.width,canvas.height);return canvas;
}
export async function smallPhoto(src){
 const img=await loadImage(src);
 for(const max of [1280,1120,960,800,640,480])for(const quality of [.82,.72,.62]){const out=draw(img,max,'#fff').toDataURL('image/jpeg',quality);if(safeImage(out,PHOTO_LIMIT))return out}
 throw Error('Photo सानो बनाउन सकिएन। अर्को Photo छान्नुहोस्।');
}
export async function smallLogo(src){
 const img=await loadImage(src);
 for(const max of [320,256,200,160]){const out=draw(img,max).toDataURL('image/png');if(safeImage(out,LOGO_LIMIT))return out}
 const out=draw(img,256,'#fff').toDataURL('image/jpeg',.85);if(safeImage(out,LOGO_LIMIT))return out;
 throw Error('Logo सानो बनाउन सकिएन। अर्को Logo छान्नुहोस्।');
}
export function mountBrandingEditor({root,host,connection,schoolId,uid,isCurrent=()=>true}){
 const {auth,db,api}=connection,doc=host.ownerDocument;
 const ref=(...path)=>api.doc(db,'schools',schoolId,...path);
 const style=doc.createElement('style');style.textContent=STYLE;
 const area=doc.createElement('section');area.id='brandingArea';
 area.innerHTML=`<h2>Logo र Photo</h2>
<p class="branding-note">Logo Login पेज, Home र Grade Sheet मा देखिन्छ। बढीमा ५ Photo राख्न मिल्छ: सबै Login पेजमा पालैपालो देखिन्छन्, पहिलो Photo मात्र Home मा देखिन्छ।</p>
<p class="branding-note"><strong>ध्यान दिनुहोस्:</strong> Login पेजका Photo जसले पनि हेर्न सक्छ।</p>
<div class="branding-row"><img id="brandingLogo" class="branding-logo" alt="विद्यालयको Logo" src="./icon-192.png"><label>Logo छान्नुहोस्<input id="brandingLogoFile" type="file" accept="image/png,image/jpeg,image/webp" disabled></label></div>
<div class="branding-row"><label>Photo थप्नुहोस् (बढीमा ५)<input id="brandingPhotoFiles" type="file" accept="image/png,image/jpeg,image/webp" multiple disabled></label></div>
<div id="brandingPhotos" class="branding-photos"></div>
<button id="brandingSave" type="button" disabled>Logo र Photo Save गर्नुहोस्</button>
<p id="brandingStatus" role="status" aria-live="polite">Logo र Photo खुल्दैछ…</p>`;
 host.append(style,area);
 const $=id=>root.getElementById(id);
 let disposed=false,busy=false,dirty=false,logo='',photos=[];
 const active=()=>!disposed&&isCurrent()&&auth?.currentUser?.uid===uid;
 const say=text=>{if(!disposed)$('brandingStatus').textContent=text};
 const lock=value=>{busy=value;$('brandingLogoFile').disabled=value;$('brandingPhotoFiles').disabled=value||photos.length>=MAX_LOGIN_PHOTOS;$('brandingSave').disabled=value||!dirty;for(const b of area.querySelectorAll('figure button'))b.disabled=value};
 function paint(){
  $('brandingLogo').src=logo||'./icon-192.png';
  const nodes=photos.map((src,i)=>{
   const figure=doc.createElement('figure'),img=doc.createElement('img'),caption=doc.createElement('figcaption');
   img.src=src;img.alt='Photo '+(i+1);caption.textContent='Photo '+(i+1)+(i===0?' (Home मा पनि)':'');figure.append(img,caption);
   const button=(text,run)=>{const b=doc.createElement('button');b.type='button';b.textContent=text;b.onclick=()=>{if(busy)return;run();dirty=true;paint();say('Save गरेपछि मात्र लागू हुन्छ।')};figure.append(b)};
   if(i>0)button('पहिलो बनाउने',()=>photos.unshift(...photos.splice(i,1)));
   button('हटाउने',()=>photos.splice(i,1));return figure;
  });
  if(!nodes.length){const empty=doc.createElement('div');empty.className='branding-empty';empty.textContent='अहिले कुनै Photo छैन।';nodes.push(empty)}
  $('brandingPhotos').replaceChildren(...nodes);lock(busy);
 }
 const readFile=file=>{
  if(!TYPES.includes(file.type))throw Error('JPG, PNG वा WEBP Photo मात्र छान्नुहोस्।');
  if(file.size>25*1024*1024)throw Error('Photo धेरै ठूलो छ (25 MB भन्दा सानो छान्नुहोस्)।');
  return URL.createObjectURL(file);
 };
 async function prepare(file,convert){const url=readFile(file);try{return await convert(url)}finally{URL.revokeObjectURL(url)}}
 $('brandingLogoFile').onchange=async()=>{
  // Keep the element: event.target is cleared after an await inside a shadow root.
  const input=$('brandingLogoFile'),file=input.files?.[0];if(!file||busy)return;lock(true);say('Logo तयार हुँदैछ…');
  try{logo=await prepare(file,smallLogo);dirty=true;say('Logo तयार भयो। Save थिच्नुहोस्।')}catch(e){say(e.message)}
  input.value='';busy=false;if(!disposed)paint();
 };
 $('brandingPhotoFiles').onchange=async()=>{
  const input=$('brandingPhotoFiles'),files=[...(input.files??[])];if(!files.length||busy)return;
  const room=MAX_LOGIN_PHOTOS-photos.length,picked=files.slice(0,room);lock(true);say('Photo तयार हुँदैछ…');
  try{for(const file of picked){photos.push(await prepare(file,smallPhoto));dirty=true}say(files.length>room?'५ वटा मात्र राख्न मिल्छ, बाँकी छोडियो। Save थिच्नुहोस्।':'Photo तयार भयो। Save थिच्नुहोस्।')}catch(e){say(e.message)}
  input.value='';busy=false;if(!disposed)paint();
 };
 $('brandingSave').onclick=async()=>{
  if(busy||!dirty||!active())return;lock(true);say('Save हुँदैछ…');
  try{
   const version=Date.now(),base={schoolId,version,updatedAt:api.serverTimestamp()},batch=api.writeBatch(db);
   batch.set(ref('login_branding','main'),{...base,logo,banner:photos[0]??''});
   batch.set(ref('login_branding','photos'),{...base,photos:[...photos]});
   await batch.commit();
   if(!active())return;
   const saved=brandingMain(schoolId,(await api.getDocFromServer(ref('login_branding','main'))).data());
   if(saved?.version!==version)throw Error('Save पुष्टि भएन। फेरि प्रयास गर्नुहोस्।');
   dirty=false;say('Logo र '+photos.length+' वटा Photo सुरक्षित भयो।');
   doc.defaultView.dispatchEvent(new CustomEvent('smss-branding-changed',{detail:{schoolId}}));
  }catch(e){say('Save भएन: '+neError(e))}finally{busy=false;if(!disposed)paint()}
 };
 void(async()=>{
  lock(true);
  try{
   const main=await api.getDocFromServer(ref('login_branding','main'));
   if(main.exists()){
    logo=brandingMain(schoolId,main.data())?.logo??'';
    const saved=await api.getDocFromServer(ref('login_branding','photos'));photos=brandingPhotos(schoolId,saved.exists()?saved.data():null);
    say('');
   }else{
    // First use: offer the pictures the school already had, nothing is saved yet.
    const old=await api.getDocFromServer(ref('school_public_branding','main')),data=old.exists()&&old.data().schoolId===schoolId?old.data():{};
    const gallery=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'school_gallery'),api.limit(5)));
    const earlier=[...(Array.isArray(data.schoolPhotos)?data.schoolPhotos:[]),...gallery.docs.map(d=>d.data()).filter(d=>d.schoolId===schoolId).flatMap(d=>Array.isArray(d.photos)?d.photos:[])].filter(v=>safeImage(v,900000)).slice(0,MAX_LOGIN_PHOTOS);
    try{if(safeImage(data.logoDataUrl,900000))logo=await smallLogo(data.logoDataUrl)}catch{}
    for(const src of earlier)try{photos.push(await smallPhoto(src))}catch{}
    dirty=!!logo||photos.length>0;
    say(dirty?'पहिलेका Logo/Photo भेटिए। चाहिएका मात्र राखेर Save थिच्नुहोस्।':'Logo र Photo छानेर Save थिच्नुहोस्।');
   }
  }catch(e){say('Logo र Photo खोल्न सकिएन: '+neError(e))}
  busy=false;if(!disposed)paint();
 })();
 return ()=>{disposed=true;area.remove();style.remove()};
}
