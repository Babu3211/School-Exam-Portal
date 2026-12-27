/** Question shapes shared by the Class 9 and Class 10 Nepali papers (same CDC question frame). */
export const Q=(ne,a,x={})=>({ne,a,...x});
export const S=(u,m,...v)=>({u,m,v});
export const P=(ne,a,m)=>({m,ne,a});
export const either=(...x)=>({head:'कुनै एक प्रश्नको उत्तर दिनुहोस् :',either:x.map(([ne,a,o={}])=>({ne,a,...o})),label:'letters'});

export const match=(tatsam,tadbhav,agantuk)=>t=>{
 const w=[...t.shuffle(tatsam).slice(0,2),t.pick(tadbhav),t.pick(agantuk)],used=new Set(w.map(x=>x[0]));
 const extra=t.shuffle([...tatsam,...tadbhav].filter(x=>!used.has(x[0]))).slice(0,2),left=t.shuffle(w),right=t.shuffle([...w,...extra]);
 return {ne:'समूह ‘क’ मा दिइएका शब्दको अर्थ समूह ‘ख’ बाट पहिचान गरी जोडा मिलाउनुहोस् :',table:{plain:true,head:['समूह ‘क’','समूह ‘ख’'],rows:right.map((r,i)=>[left[i]?.[0]||'',r[1]])},a:left.map(x=>x[0]+' – '+x[1]).join('; ')};
};
export const spelling=(spell,wrong)=>t=>{const w=t.shuffle(spell).slice(0,2).map(x=>[x[0],t.shuffle(x)]),s=t.pick(wrong),l=['अ','आ','इ','ई'];
 return {subs:true,parts:[
  {m:1,ne:'दिइएका शब्द समूहबाट शुद्ध शब्द छानी लेख्नुहोस् :',lines:w.map((x,i)=>'('+'कख'[i]+')  '+x[1].map((y,j)=>'('+l[j]+') '+y).join('     ')),a:w.map(x=>x[0]).join('; ')},
  {m:2,ne:'दिइएको वाक्यलाई शुद्ध पारी लेख्नुहोस् :',lines:[s[0]],a:s[1]}]};};
export const find=(p,...x)=>Q('दिइएको अनुच्छेदबाट उपयुक्त शब्द पहिचान गरी खाली ठाउँ भर्नुहोस् :',x.map(y=>y[1]).join('; '),{passage:p,lines:x.map((y,i)=>'('+'कखगघ'[i]+')  '+y[0]+' ............... हो ।')});
export const use=(p,a)=>Q('दिइएको अनुच्छेदबाट एउटा उखान वा टुक्का र एउटा पारिभाषिक शब्द पहिचान गरी तिनलाई वाक्यमा प्रयोग गर्नुहोस् :',a+'; दुवैको फरक वाक्यमा सही प्रयोग (पहिचान ½ + प्रयोग ½ प्रत्येक)',{passage:p});
export const pos=(p,a)=>Q('दिइएको अनुच्छेदमा रेखाङ्कन गरिएका शब्दको शब्दवर्ग पहिचान गर्नुहोस् :',a+' (प्रत्येक ½)',{passage:p});
export const build=(p1,a1,p2,a2)=>({ne:'दिइएका प्रश्नको उत्तर दिनुहोस् :',mark:'2+2=4',subs:true,parts:[
 {m:2,ne:'दिइएको अनुच्छेदबाट दुईओटा उपसर्ग र दुईओटा प्रत्यय लागेर बनेका शब्द पहिचान गरी निर्माण प्रक्रियासमेत देखाउनुहोस् :',lines:[p1],a:a1},
 {m:2,ne:'दिइएको अनुच्छेदबाट एउटा समस्त शब्द पहिचान गरी विग्रह गर्नुहोस्, एउटा विग्रह पदावली पहिचान गरी समस्त शब्द बनाउनुहोस् र द्वित्व भएर बनेका दुईओटा शब्द पहिचान गरी निर्माण प्रक्रियासमेत देखाउनुहोस् :',lines:[p2],a:a2}]});
export const tense=(to,p,a)=>Q(`दिइएको अनुच्छेदलाई ${to} कालमा परिवर्तन गर्नुहोस् :`,a,{passage:p});
export const mood=(m,topic,ask,p,a)=>either([`${m}का फरक फरक क्रियापद प्रयोग गरी चार वाक्यमा ${topic} वर्णन गर्नुहोस् ।`,m+'का फरक फरक क्रियापद भएका चार शुद्ध वाक्य (प्रत्येक ½)'],[ask,a,{lines:[p]}]);
export const change=(...x)=>({ne:'कोष्ठकमा दिइएका सङ्केतका आधारमा वाक्यपरिवर्तन गर्नुहोस् :',parts:x.map(y=>P(y[0]+'   ('+y[1]+')',y[2],1))});
export const seen=(tag,p,...x)=>({tag:[tag],ne:'दिइएको अनुच्छेद पढी सोधिएका प्रश्नको उत्तर लेख्नुहोस् :',passage:p,partsHead:'प्रश्नहरू',parts:x.map(y=>P(y[0],y[1],1))});
export const unseen=(p,...x)=>({ne:'दिइएको गद्यांश पढी सोधिएका प्रश्नको उत्तर लेख्नुहोस् :',passage:p,partsHead:'प्रश्नहरू',parts:x.map(y=>P(y[0],y[1],1))});
export const life=(rows,dots,debate)=>either(['दिइएका बुँदाका आधारमा जीवनी तयार पारी शीर्षकसमेत लेख्नुहोस् :','शीर्षक (½); क्रम मिलेको बुँदा विस्तार (२½); भाषिक शुद्धता (१)',{lines:[...rows.map(r=>r[0]+' : '+r[1]),...dots.map(d=>'— '+d)]}],debate);
export const lifeQ=(rows,dots,d,a)=>life(rows,dots,[d,a||'सम्बोधन/ढाँचा (१); तर्क वा कुराकानीको विकास (२); भाषिक शुद्धता (१)']);
export const story=(dots,d,a)=>either(['दिइएका बुँदाका आधारमा कथा तयार पारी शीर्षकसमेत लेख्नुहोस् :','शीर्षक (½); बुँदाको क्रमिक विस्तार र संवाद (२½); भाषिक शुद्धता (१)',{lines:[dots.join(' – ')]}],[d,a||'ढाँचा (१); विषयको विकास (२); भाषिक शुद्धता (१)']);
export const practical=(a,b)=>either([a,'मिति, सम्बोधन, विषय र अन्त्य (१); विषयवस्तु (२); भाषिक शुद्धता (१)'],[b,'आवश्यक ढाँचा (१); सबै जानकारी समेटिएको विषयवस्तु (२); भाषिक शुद्धता (१)']);
export const points=(tag,p,a)=>({tag:[tag],ne:'दिइएको अनुच्छेदबाट चारओटा बुँदा टिप्नुहोस् :',passage:p,a});
export const summary=(tag,p,a)=>({tag:[tag],ne:'दिइएको अनुच्छेदबाट एक तृतीयांशमा सारांश लेख्नुहोस् :',passage:p,a:a+' (मूल भाव २, संक्षेप र भाषा १)'});
export const text=(t1,k1,p1,q1,t2,k2,p2,q2)=>({tag:[t1,t2],ne:'दिइएका प्रश्नको उत्तर दिनुहोस् :',mark:'4+4=8',subs:true,parts:[
 {m:4,ne:`दिइएको ${k1} पढी सोधिएका प्रश्नको उत्तर दिनुहोस् :`,lines:p1,ask:q1.map(x=>x[0]),a:q1.map(x=>x[1]).join(' | ')+' (२+२)'},
 {m:4,ne:`दिइएको ${k2} पढी सोधिएका प्रश्नको उत्तर दिनुहोस् :`,lines:p2,ask:q2.map(x=>x[0]),a:q2.map(x=>x[1]).join(' | ')+' (२+२)'}]});
export const logic=(tag,ne,a)=>({tag:[tag],ne:ne+' तर्क दिनुहोस् ।',a:a+' (चार मिल्दा तर्क, प्रत्येक १)'});
export const explain=(t1,l1,a1,t2,l2,a2)=>({tag:[t1,t2],head:'कुनै एक उद्धरणको व्याख्या गर्नुहोस् :',label:'letters',either:[{lines:l1,a:a1+' (प्रसङ्ग १, व्याख्या २, निष्कर्ष १)'},{lines:l2,a:a2+' (प्रसङ्ग १, व्याख्या २, निष्कर्ष १)'}]});
export const review=(t1,k1,p1,q1,a1,t2,k2,p2,q2,a2)=>({tag:[t1,t2],head:'कुनै एक प्रश्नको समीक्षात्मक उत्तर दिनुहोस् :',label:'letters',either:[{ne:`दिइएको ${k1} पढी सोधिएको प्रश्नको उत्तर दिनुहोस् :`,lines:p1,ask:[q1],a:a1+' (परिचय १, विषय विश्लेषण ४, निष्कर्ष १, भाषा १)'},{ne:`दिइएको ${k2} पढी सोधिएको प्रश्नको उत्तर दिनुहोस् :`,lines:p2,ask:[q2],a:a2+' (परिचय १, विषय विश्लेषण ४, निष्कर्ष १, भाषा १)'}]});
export const essay=(...x)=>({head:'कुनै एक शीर्षकमा कम्तीमा 150 शब्दसम्मको निबन्ध लेख्नुहोस् :',label:'letters',either:x.map(y=>({ne:y,a:'विषय प्रवेश (१); विषय विस्तार र मौलिकता (४); निष्कर्ष (१); भाषिक शुद्धता (१)'}))});

