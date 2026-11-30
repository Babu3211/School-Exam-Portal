import {connectFinanceIdentity} from './finance-firebase-identity.mjs';
const el=id=>document.getElementById(id);
let client=null,session=null,busy=false,checking=false;
const message=t=>el('message').textContent=t;
function draw(){
 el('financeLogin').hidden=!!session;el('financeVerified').hidden=!session;
 el('financeSubmit').disabled=!client||busy;el('financeLogout').disabled=busy;
 el('financeIdentity').textContent=session?'विद्यालय '+session.schoolId:'';
 el('financeRole').textContent=session?({accountant:'लेखापाल',approver:'स्वीकृति दिने अधिकारी',auditor:'लेखापरीक्षक'})[session.role]:'';
}
function clear(){session=null;el('financePassword').value='';draw();}
async function recheck(){
 if(!session||busy||checking)return;checking=true;
 try{await client.reverify();}
 catch{clear();try{await client.logout()}catch{}message('लेखा अनुमति वा Login सत्र समाप्त भयो। पुनः Login गर्नुहोस्।');}
 finally{checking=false;}
}
el('financeLogin').addEventListener('submit',async e=>{
 e.preventDefault();if(!client||busy||session)return;busy=true;draw();message('अनुमति जाँच हुँदैछ।');
 const password=el('financePassword').value;el('financePassword').value='';
 try{session=await client.login({schoolId:el('financeSchool').value.trim(),email:el('financeEmail').value,password});message('लेखा पहिचान प्रमाणित भयो। यो आर्थिक कारोबार गर्ने अनुमति होइन।');}
 catch{clear();message('Login वा Accounting अनुमति पुष्टि भएन। विवरण र विद्यालय अनुमति जाँच्नुहोस्।');}
 finally{busy=false;draw();}
});
el('financeLogout').addEventListener('click',async()=>{if(busy||!client)return;busy=true;clear();try{await client.logout();message('Logout भयो।')}catch{message('Logout पुष्टि भएन। पृष्ठ बन्द गर्नुहोस्।')}finally{busy=false;draw();}});
try{
 client=await connectFinanceIdentity();client.observe(()=>{if(session){clear();message('Login सत्र समाप्त भयो।');}});
 for(const event of ['pointerdown','keydown'])document.addEventListener(event,()=>client.touch(),{passive:true});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void recheck();});
 window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
 setInterval(()=>{if(session&&client.isExpired())void recheck();},30000);
 setInterval(()=>{if(!document.hidden)void recheck();},300000);
 message('विद्यालयको Accounting खाताबाट Login गर्नुहोस्।');draw();
}catch{message('V47 Login जडान भएन। पुनः प्रयास गर्न पृष्ठ खोल्नुहोस्।');}
