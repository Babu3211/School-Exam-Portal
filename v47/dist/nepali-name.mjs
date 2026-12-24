// English → Nepali spelling of a person's name. A suggestion only: English spelling does not
// say which vowel or consonant is meant, so every form keeps the Nepali field open to correction.
const NAMES=`
aarati आरती,aarti आरती,arati आरती,aayush आयुष,ayush आयुष,abhishek अभिषेक,achyut अच्युत,aditi अदिति,aditya आदित्य,ajay अजय,ajaya अजय,ajit अजित,akash आकाश,alisha अलिशा,alok आलोक,aman अमन,amar अमर,ambika अम्बिका,amit अमित,amrit अमृत,amrita अमृता,anand आनन्द,ananda आनन्द,anil अनिल,anish अनिश,anisha अनिशा,anita अनिता,anjali अञ्जली,anju अञ्जु,ankit अंकित,anu अनु,anup अनुप,anuradha अनुराधा,anusha अनुशा,apsara अप्सरा,arjun अर्जुन,arun अरुण,aruna अरुणा,asha आशा,ashish आशिष,ashmita अस्मिता,asmita अस्मिता,ashok अशोक,asok अशोक,ashwin अश्विन,asim असीम,
babu बाबु,babita बबिता,badri बद्री,bahadur बहादुर,bal बाल,bala बाला,balaram बलराम,balram बलराम,balkrishna बालकृष्ण,bandana बन्दना,vandana वन्दना,barsha वर्षा,basanta बसन्त,basant बसन्त,basanti बसन्ती,basudev बासुदेव,vasudev वासुदेव,basundhara वसुन्धरा,bed वेद,bhagawati भगवती,bhagwati भगवती,bhagirath भगीरथ,bhakta भक्त,bhanu भानु,bharat भरत,bhawana भावना,bhawani भवानी,bhavana भावना,bhim भीम,bhima भीमा,bhimsen भीमसेन,bhola भोला,bhumika भूमिका,bhupendra भूपेन्द्र,bhuwan भुवन,bidhya विद्या,bidya विद्या,vidya विद्या,bijay विजय,bijaya विजय,vijay विजय,bikash विकास,bikas विकास,vikas विकास,bikram विक्रम,vikram विक्रम,bimal विमल,bimala विमला,vimala विमला,bimla विमला,bina बिना,bindu बिन्दु,binita विनिता,binod विनोद,vinod विनोद,bipin विपिन,bir वीर,birendra वीरेन्द्र,bishal विशाल,vishal विशाल,bishnu विष्णु,vishnu विष्णु,bishwa विश्व,bishwanath विश्वनाथ,bishow विश्व,bishwas विश्वास,biswas विश्वास,bivek विवेक,bibek विवेक,vivek विवेक,brinda वृन्दा,buddha बुद्ध,buddhi बुद्धि,budhi बुद्धि,
chandra चन्द्र,chanda चन्दा,chandika चण्डिका,chandan चन्दन,chandrakala चन्द्रकला,chet चेत,chhabi छवि,chhabilal छविलाल,chiranjibi चिरञ्जीवी,chitra चित्र,churamani चूडामणि,chudamani चूडामणि,
dal दल,damodar दामोदर,dambar डम्बर,dan दान,deb देव,dev देव,debendra देवेन्द्र,devendra देवेन्द्र,debi देवी,devi देवी,deepa दीपा,dipa दीपा,deepak दीपक,dipak दीपक,deependra दीपेन्द्र,dipendra दीपेन्द्र,deepika दीपिका,dipika दीपिका,deepesh दीपेश,dipesh दीपेश,dhan धन,dhana धना,dhanmaya धनमाया,dharma धर्म,dhruba ध्रुव,dhurba ध्रुव,dhruva ध्रुव,dil दिल,dilip दिलीप,dilli दिल्ली,dinesh दिनेश,dipti दीप्ति,durga दुर्गा,dev देव,
ekraj एकराज,ek एक,elina एलिना,
gagan गगन,ganesh गणेश,ganga गंगा,gauri गौरी,gaurav गौरव,gayatri गायत्री,geeta गीता,gita गीता,ghanashyam घनश्याम,ghanshyam घनश्याम,girija गिरिजा,gobinda गोविन्द,govinda गोविन्द,gopal गोपाल,gopi गोपी,gokul गोकुल,gyan ज्ञान,gyanendra ज्ञानेन्द्र,gyanu ज्ञानु,
hari हरि,harka हर्क,harisharan हरिशरण,hem हेम,hema हेमा,hemanta हेमन्त,himal हिमाल,hira हिरा,homnath होमनाथ,hom होम,
indira इन्दिरा,indra इन्द्र,isha इशा,ishwar ईश्वर,ishwari ईश्वरी,iswar ईश्वर,iswari ईश्वरी,
jagadish जगदीश,jagat जगत,jamuna जमुना,yamuna यमुना,janak जनक,janaki जानकी,janardan जनार्दन,jaya जया,jay जय,jeevan जीवन,jeewan जीवन,jiban जीवन,jivan जीवन,jit जित,jitendra जितेन्द्र,jyoti ज्योति,juna जुना,
kabita कविता,kavita कविता,kailash कैलाश,kala कला,kali काली,kalpana कल्पना,kalyan कल्याण,kamal कमल,kamala कमला,kancha कान्छा,kanchan कञ्चन,kanchhi कान्छी,karishma करिश्मा,karna कर्ण,karuna करुणा,kedar केदार,keshab केशव,keshav केशव,kesh केश,keshari केशरी,khadga खड्ग,khem खेम,khim खिम,kiran किरण,kishor किशोर,kishore किशोर,kopila कोपिला,komal कोमल,krishna कृष्ण,krisna कृष्ण,krishnamaya कृष्णमाया,kul कुल,kumar कुमार,kumari कुमारी,kusum कुसुम,
lal लाल,lalit ललित,lalita ललिता,laxmi लक्ष्मी,lakshmi लक्ष्मी,laxman लक्ष्मण,lakshman लक्ष्मण,lila लीला,leela लीला,lok लोक,loknath लोकनाथ,lokendra लोकेन्द्र,
madan मदन,madhav माधव,madhab माधव,madhavi माधवी,madhu मधु,madhusudan मधुसूदन,mahendra महेन्द्र,mahesh महेश,maiya मैया,maya माया,man मान,mana मना,manisha मनिषा,manish मनिष,manita मनिता,manju मञ्जु,manoj मनोज,mani मणि,maniraj मणिराज,mandira मन्दिरा,mamata ममता,mamta ममता,meena मीना,mina मीना,meera मीरा,mira मीरा,menuka मेनुका,menaka मेनका,milan मिलन,min मिन,minraj मिनराज,mohan मोहन,mohit मोहित,mukti मुक्ति,mukunda मुकुन्द,muna मुना,murari मुरारी,
nabaraj नवराज,navaraj नवराज,nabin नवीन,naveen नवीन,nabina नविना,nanda नन्द,nar नर,narayan नारायण,narayani नारायणी,narendra नरेन्द्र,naresh नरेश,nara नर,neelam निलम,nilam निलम,neha नेहा,netra नेत्र,nikita निकिता,nirajan निराजन,niraj निरज,niranjan निरञ्जन,nirmal निर्मल,nirmala निर्मला,niruta निरुता,nisha निशा,nita निता,nitesh नितेश,niva निभा,
om ओम,omprakash ओमप्रकाश,
padam पदम,padma पद्मा,pabitra पवित्रा,pampha पम्फा,parbati पार्वती,parwati पार्वती,parvati पार्वती,pashupati पशुपति,pawan पवन,pitambar पिताम्बर,phul फूल,phulmaya फूलमाया,poonam पुनम,punam पुनम,prabha प्रभा,prabhat प्रभात,prabin प्रविण,pradip प्रदीप,pradeep प्रदीप,prakash प्रकाश,prakriti प्रकृति,pramila प्रमिला,pramod प्रमोद,pramesh प्रमेश,pramisha प्रमिशा,pranisha प्रनिशा,prasad प्रसाद,prashant प्रशान्त,prasanna प्रसन्न,pratap प्रताप,pratima प्रतिमा,pratibha प्रतिभा,pratiksha प्रतीक्षा,pravin प्रविण,prem प्रेम,premkumari प्रेमकुमारी,prithvi पृथ्वी,puja पूजा,pooja पूजा,purna पूर्ण,purnima पूर्णिमा,purushottam पुरुषोत्तम,pushpa पुष्पा,puspa पुष्पा,puskar पुष्कर,pushkar पुष्कर,
rabi रवि,ravi रवि,rabin रविन,rabindra रविन्द्र,ravindra रविन्द्र,rabina रविना,radha राधा,radhika राधिका,raghu रघु,raj राज,raja राजा,rajan राजन,rajani रजनी,rajendra राजेन्द्र,rajesh राजेश,raju राजु,rajiv राजिव,rajkumar राजकुमार,rakesh राकेश,raksha रक्षा,ram राम,rama रमा,ramchandra रामचन्द्र,ramesh रमेश,rameshwor रामेश्वर,rameshwar रामेश्वर,ramila रमिला,ramkrishna रामकृष्ण,ranjana रञ्जना,ranjit रञ्जित,rashmi रश्मि,rasmi रश्मि,ratna रत्न,reena रीना,rina रिना,reeta रीता,rita रीता,rekha रेखा,renu रेणु,renuka रेणुका,resham रेशम,reshma रेश्मा,rishi ऋषि,ritu ऋतु,riya रिया,rohit रोहित,rojina रोजिना,roshan रोशन,roshani रोशनी,rosani रोशनी,rubina रुबिना,rudra रुद्र,rupa रुपा,rupesh रुपेश,rukmini रुक्मिणी,
sabin सविन,sabina सविना,sabita सविता,savita सविता,sabitri सावित्री,savitri सावित्री,sachin सचिन,sadhana साधना,sagar सागर,sahadev सहदेव,samikshya समीक्षा,samiksha समीक्षा,samjhana सम्झना,samir समिर,sameer समिर,sandesh सन्देश,sandhya सन्ध्या,sandip सन्दीप,sandeep सन्दीप,sangita संगीता,sangeeta संगीता,sanjay सञ्जय,sanjaya सञ्जय,sanjeev सञ्जीव,sanjiv सञ्जीव,sanjib सञ्जीव,sanju सञ्जु,sanjita सञ्जिता,santa सन्त,santi शान्ति,shanti शान्ति,santosh सन्तोष,sanu सानु,sapana सपना,sapna सपना,sarada शारदा,sharada शारदा,saraswati सरस्वती,saraswoti सरस्वती,sarita सरिता,sarala सरला,sarmila शर्मिला,sharmila शर्मिला,saroj सरोज,saroja सरोजा,sarojini सरोजिनी,saugat सौगात,saurav सौरव,seema सीमा,sima सीमा,shambhu शम्भु,sambhu शम्भु,shankar शंकर,sankar शंकर,sharan शरण,shashi शशि,shekhar शेखर,sher शेर,shiba शिव,shiva शिव,siva शिव,shila शिला,shova शोभा,shobha शोभा,sova शोभा,shree श्री,shri श्री,shreekrishna श्रीकृष्ण,shrijana सृजना,srijana सृजना,shristi सृष्टि,shrishti सृष्टि,sristi सृष्टि,shyam श्याम,shyama श्यामा,siddhartha सिद्धार्थ,sita सीता,seeta सीता,smriti स्मृति,sobha शोभा,som सोम,soniya सोनिया,sonu सोनु,srijan सृजन,subash सुवास,subhash सुभाष,subarna सुवर्ण,suman सुमन,sumitra सुमित्रा,sumit सुमित,sumnima सुम्निमा,sundar सुन्दर,sunil सुनिल,sunita सुनिता,suraj सुरज,surendra सुरेन्द्र,suresh सुरेश,surya सूर्य,sushil सुशील,susil सुशील,sushila सुशीला,susila सुशीला,sushma सुष्मा,susma सुष्मा,sushmita सुस्मिता,susmita सुस्मिता,swastika स्वस्तिका,swasthani स्वस्थानी,
tara तारा,tej तेज,tek टेक,teknath टेकनाथ,thakur ठाकुर,thir थिर,tika टिका,tikaram टीकाराम,til तिल,tilak तिलक,tul तुल,tulasi तुलसी,tulsi तुलसी,toya तोया,toyanath तोयानाथ,tirtha तीर्थ,trilochan त्रिलोचन,
uddhav उद्धव,uddhab उद्धव,uma उमा,umesh उमेश,upendra उपेन्द्र,urmila उर्मिला,usha उषा,utsav उत्सव,uttam उत्तम,
yadav यादव,yagya यज्ञ,yam यम,yamlal यमलाल,yogendra योगेन्द्र,yogesh योगेश,yubaraj युवराज,yuvraj युवराज,yubraj युवराज,yashoda यशोदा,
nath नाथ,ratan रतन,bhai भाइ,maharaj महाराज,singh सिंह,sing सिंह,sinha सिन्हा,das दास,dash दास,jang जङ्ग,jung जङ्ग,sham शाम,shamsher शमशेर,
acharya आचार्य,adhikari अधिकारी,agrawal अग्रवाल,ale आले,amatya अमात्य,ansari अन्सारी,aryal अर्याल,awasthi अवस्थी,baidya वैद्य,bajracharya वज्राचार्य,bajgain बजगाईं,balami बलामी,baniya बानियाँ,banjade बञ्जाडे,banjara बन्जारा,baral बराल,baruwal बरुवाल,basnet बस्नेत,basnyat बस्न्यात,bashyal बस्याल,basyal बस्याल,bastola बास्तोला,bhandari भण्डारी,bhatta भट्ट,bhattarai भट्टराई,bhat भट्ट,bhusal भुसाल,bhujel भुजेल,bista विष्ट,bisht विष्ट,bishta विष्ट,bishwakarma विश्वकर्मा,biswokarma विश्वकर्मा,bishwokarma विश्वकर्मा,vishwakarma विश्वकर्मा,bohara बोहरा,bohora बोहोरा,budha बुढा,budhathoki बुढाथोकी,burlakoti बुर्लाकोटी,
chalise चालिसे,chand चन्द,chapagain चापागाईं,chaudhary चौधरी,chaudhari चौधरी,choudhary चौधरी,chaulagain चौलागाईं,chhetri क्षेत्री,chhettri क्षेत्री,chetri क्षेत्री,kshetri क्षेत्री,chitrakar चित्रकार,
dahal दाहाल,dangal दंगाल,dangol डंगोल,darji दर्जी,darjee दर्जी,darlami दर्लामी,deuba देउवा,deuja देउजा,devkota देवकोटा,dewan देवान,dhakal ढकाल,dhamala धमला,dhami धामी,dhital धिताल,dhungana ढुंगाना,dhungel ढुंगेल,dulal दुलाल,dura दुरा,gaire गैरे,gautam गौतम,gauli गौली,gelal गेलाल,gharti घर्ती,ghale घले,ghimire घिमिरे,ghising घिसिङ,giri गिरी,godar गोदार,gole गोले,gurung गुरुङ,gyawali ज्ञवाली,hamal हमाल,humagain हुमागाईं,
jha झा,jaisi जैसी,joshi जोशी,kafle काफ्ले,kaphle काफ्ले,karki कार्की,karmacharya कर्माचार्य,karn कर्ण,kandel कँडेल,kattel कट्टेल,katuwal कटुवाल,kc के.सी.,khadka खड्का,khan खान,khanal खनाल,khatri खत्री,khatiwada खतिवडा,khatun खातुन,kharel खरेल,khatiwoda खतिवडा,koirala कोइराला,kunwar कुँवर,kuikel कुइकेल,kushwaha कुशवाहा,
lama लामा,lamichhane लामिछाने,lamsal लम्साल,limbu लिम्बु,lohani लोहनी,lopchan लोप्चन,lohar लोहार,magar मगर,magarati मगराती,mahat महत,mahato महतो,mahara महरा,maharjan महर्जन,mahatara महतारा,mainali मैनाली,majhi माझी,malla मल्ल,manandhar मानन्धर,mandal मण्डल,marahatta मरहट्टा,mishra मिश्र,misra मिश्र,moktan मोक्तान,nakarmi नकर्मी,neupane न्यौपाने,nepal नेपाल,nepali नेपाली,niraula निरौला,niroula निरौला,oli ओली,ojha ओझा,
pakhrin पाख्रिन,panday पाण्डे,pande पाण्डे,pandey पाण्डे,pandeya पाण्डेय,pandit पण्डित,panta पन्त,pant पन्त,pariyar परियार,parajuli पराजुली,paudel पौडेल,poudel पौडेल,paudyal पौड्याल,poudyal पौड्याल,pathak पाठक,phuyal फुयाल,pokharel पोखरेल,pokhrel पोखरेल,pradhan प्रधान,prajapati प्रजापति,praja प्रजा,pudasaini पुडासैनी,pun पुन,puri पुरी,pyakurel प्याकुरेल,
rai राई,rajbanshi राजवंशी,rana राना,ranabhat रानाभाट,rauniyar रौनियार,raut राउत,rawal रावल,rawat रावत,regmi रेग्मी,rijal रिजाल,rimal रिमाल,rokaya रोकाया,roka रोका,rumba रुम्बा,sah साह,shah शाह,shahi शाही,sahi शाही,sapkota सापकोटा,sarki सार्की,saru सारु,saud साउद,shakya शाक्य,sharma शर्मा,sherchan शेरचन,sherpa शेर्पा,shrestha श्रेष्ठ,shreshtha श्रेष्ठ,shresta श्रेष्ठ,sigdel सिग्देल,silwal सिलवाल,simkhada सिम्खडा,sitaula सिटौला,siwakoti सिवाकोटी,subedi सुवेदी,sunar सुनार,sunuwar सुनुवार,syangtan स्याङ्तान,tamang तामाङ,tandukar ताण्डुकार,thapa थापा,thapaliya थपलिया,tharu थारू,thing थिङ,thokar थोकर,timalsina तिमल्सिना,timilsina तिमिल्सिना,titung तितुङ,tiwari तिवारी,tripathi त्रिपाठी,tuladhar तुलाधर,upadhyaya उपाध्याय,upadhyay उपाध्याय,upreti उप्रेती,uprety उप्रेती,waiba वाइबा,wagle वाग्ले,wagley वाग्ले,yonjan योञ्जन,
aakriti आकृति,akriti आकृति,bimarsha विमर्श,dawa दावा,dolma डोल्मा,kaji काजी,lhakpa ल्हाक्पा,mingma मिङ्मा,nima निमा,pasang पासाङ,phurba फुर्बा,prabesh प्रवेश,sangmo साङ्मो,sonam सोनाम,suntali सुन्तली,tenzing तेन्जिङ,tsering छिरिङ,tshering छिरिङ,bk वि.क.,gc जी.सी.,mr श्री,mrs श्रीमती,ms सुश्री,miss सुश्री,dr डा.,md मो.,mohammad मोहम्मद,mohammed मोहम्मद,abdul अब्दुल,ali अली,begum बेगम`;
const KNOWN=new Map(NAMES.split(',').map(x=>x.trim().split(' ')));
const LETTERS=Object.fromEntries('a ए,b बी,c सी,d डी,e ई,f एफ,g जी,h एच,i आई,j जे,k के,l एल,m एम,n एन,o ओ,p पी,q क्यू,r आर,s एस,t टी,u यू,v भी,w डब्लू,x एक्स,y वाई,z जेड'.split(',').map(x=>x.split(' ')));
const CONSONANTS={ksh:'क्ष',chh:'छ',shr:'श्र',kh:'ख',gh:'घ',gy:'ज्ञ',ch:'च',jh:'झ',th:'थ',dh:'ध',ph:'फ',bh:'भ',sh:'श',ck:'क',b:'ब',c:'क',d:'द',f:'फ',g:'ग',h:'ह',j:'ज',k:'क',l:'ल',m:'म',n:'न',p:'प',q:'क',r:'र',s:'स',t:'त',v:'व',w:'व',x:'क्स',y:'य',z:'ज'};
// [standing alone, after a consonant]
const VOWELS={aa:['आ','ा'],ai:['ऐ','ै'],au:['औ','ौ'],ee:['ई','ी'],ii:['ई','ी'],oo:['ऊ','ू'],uu:['ऊ','ू'],ou:['औ','ौ'],a:['अ',''],e:['ए','े'],i:['इ','ि'],o:['ओ','ो'],u:['उ','ु']};
const take=(table,s,i)=>{for(let n=3;n;n--){const k=s.slice(i,i+n);if(k.length===n&&Object.hasOwn(table,k))return k}return ''};
function bySound(w){
 let out='',i=0,open=false; // open: the last sign is a consonant still waiting for its vowel
 while(i<w.length){
  const v=take(VOWELS,w,i);
  if(v){
   const last=i+v.length===w.length,sign=v==='a'&&last&&i>0?['आ','ा']:v==='i'&&last?['ई','ी']:VOWELS[v];
   out+=sign[open?1:0];open=false;i+=v.length;continue;
  }
  if(w.startsWith('kri',i)&&!open){out+='कृ';open=false;i+=3;continue}
  if(w[i]==='y'&&open&&i+1===w.length){out+='ी';break}
  // "Tamang", "Mingma": ng is one sound unless a vowel or r, l, y, h follows.
  if(w.startsWith('ng',i)&&!/[aeiourlyh]/.test(w[i+2]??'')){out+=(open?'्':'')+'ङ';open=true;i+=2;continue}
  const c=take(CONSONANTS,w,i);if(!c){out+=w[i++];open=false;continue}
  const next=w[i+1];
  out+=(open?'्':'')+(c==='n'&&(next==='k'||next==='g')?'ङ':c==='n'&&(next==='c'||next==='j')?'ञ':CONSONANTS[c]);
  open=true;i+=c.length;
 }
 return out;
}
function word(w){
 const s=w.toLowerCase();
 if(KNOWN.has(s))return KNOWN.get(s);
 if(s.length===1)return LETTERS[s];
 // "Ramkumar", "Dilbahadur": two known names written together.
 for(let n=s.length-3;n>=3;n--){const a=KNOWN.get(s.slice(0,n)),b=KNOWN.get(s.slice(n));if(a&&b&&!(a+b).includes('.'))return a+b}
 return bySound(s);
}
export const isNepali=v=>/[\u0900-\u097F]/.test(String(v??''));
export function nepaliName(english){
 const s=String(english??'').normalize('NFC').trim().replace(/\s+/g,' ');
 return s.replace(/\b([A-Za-z])\.\s?([A-Za-z])\b\.?/g,(all,a,b)=>KNOWN.get((a+b).toLowerCase())??LETTERS[a.toLowerCase()]+'.'+LETTERS[b.toLowerCase()]+'.')
  .replace(/\b(mr|mrs|ms|dr|md)\./gi,'$1').replace(/[A-Za-z]+/g,word);
}
// Fill the Nepali field while the English one is typed. A name the person wrote or corrected
// is never replaced; an empty field, or one still holding the suggestion, follows the English.
export function followEnglishName(english,nepali){
 let suggested='';
 const fill=()=>{
  if(nepali.value.trim()&&nepali.value!==suggested)return false;
  suggested=nepaliName(english.value).slice(0,nepali.maxLength>0?nepali.maxLength:160);nepali.value=suggested;return !!suggested;
 };
 english.addEventListener('input',fill);
 return fill;
}
// Only English letters stay in an English name field. Returns the check used before saving.
const NOT_ENGLISH=/[^A-Za-z0-9 .,'()\/&-]/g;
export const isEnglishName=v=>/[A-Za-z]/.test(v)&&!isNepali(v);
export function englishOnly(input,warn){
 const clean=e=>{
  if(e.isComposing)return;
  const kept=input.value.replace(/[\u2018\u2019]/g,"'").replace(NOT_ENGLISH,'');
  if(kept!==input.value){input.value=kept;warn('Name (English) मा English अक्षर मात्र लेख्नुहोस्। नेपाली नाम तलको कोठामा आफैं बन्छ।')}
 };
 input.addEventListener('input',clean);input.addEventListener('compositionend',clean);
}
// One pair of name fields. open() is called after a saved record is shown.
export function pairNameFields(english,nepali,warn){
 englishOnly(english,warn);
 const fill=followEnglishName(english,nepali);english.addEventListener('compositionend',fill);
 return {open(){
  // Older records can hold the Nepali name in the English field: it moves, it is not lost.
  if(isNepali(english.value)){const old=english.value;english.value='';if(!nepali.value.trim())nepali.value=old;return 'यो कर्मचारीको English नाम छैन। Name (English) मा English मा लेख्नुहोस्।'}
  return english.value.trim()&&!nepali.value.trim()&&fill()?'नेपाली नाम English बाट बनाइएको छ। हिज्जे जाँचेर Update गर्नुहोस्।':'';
 }};
}
