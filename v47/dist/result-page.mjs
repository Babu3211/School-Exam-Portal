// Public Online Result page for students and parents. It has its own Firebase app without
// Auth, so it never touches (or needs) a school login on the same device. The same Rules apply.
import {installResult} from './online-result.mjs';
import {schoolFromAddress} from './online-result-link.mjs';
import {assertIemisSchoolId} from './iemis-school-identity.mjs';
import {brandingMain} from './school-branding.mjs';
import {V47_FIREBASE_CONFIG} from './v47-firebase-config.mjs';
const $=id=>document.getElementById(id),SDK='https://www.gstatic.com/firebasejs/11.10.0/';
let connection;
const connect=()=>connection??=Promise.all([import(SDK+'firebase-app.js'),import(SDK+'firebase-firestore-lite.js')])
 .then(([app,api])=>({api,db:api.getFirestore(app.initializeApp(V47_FIREBASE_CONFIG,'smss-public-result'))}))
 .catch(e=>{connection=null;throw e});
async function read(sid,collection,id){
 assertIemisSchoolId(sid);
 const {api,db}=await connect(),snapshot=await api.getDoc(api.doc(db,'schools',sid,collection,id));
 return snapshot.exists()?snapshot.data():null;
}
const result=installResult(document,read),school=$('dashboardSchool'),year=$('onlineResultYear');
async function load(){
 await result.load();
 // Most schools have one published year; choose it so that one step is saved.
 if(year.options.length===2&&!year.value){const text=$('onlineResultMessage').textContent;year.selectedIndex=1;year.onchange();$('onlineResultMessage').textContent=text}
}
async function showLogo(sid){
 try{const logo=brandingMain(sid,await read(sid,'login_branding','main'))?.logo;if(logo)$('resultLogo').src=logo}catch{/* keep the portal icon */}
}
const linked=schoolFromAddress(location);
$('resultForm').onsubmit=event=>event.preventDefault(); // the search runs on the button's click, also for Enter
if(linked){
 school.value=linked;$('schoolField').hidden=true;
 $('schoolLine').textContent='विद्यालय IEMIS ID: '+linked;$('schoolLine').hidden=false;
 void load();void showLogo(linked);
}else $('onlineResultMessage').textContent='पहिले विद्यालयको IEMIS ID राख्नुहोस्।';
// The form is emptied when the page is left; fill the lists again when the phone brings it back.
window.addEventListener('pageshow',event=>{if(event.persisted&&school.value)void load()});
