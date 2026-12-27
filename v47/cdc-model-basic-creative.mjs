/** Shared frame of the Class 6, 7 and 8 Health, Physical Education and Creative Arts papers: the CDC
 * 6–8 grid (25 questions, 50 marks: Health 26, Physical 12, Creative Arts 12) in the question order
 * of its Class 8 model question. */
export const Q=(ne,en,a)=>({ne,en,a});
const units=[['मानव शरीर',4],['सामुदायिक स्वास्थ्य र मानसिक स्वास्थ्य',7],['पोषण र खाद्य सुरक्षा',4],['रोग, सुरक्षा र प्राथमिक उपचार',7],['यौनिक तथा प्रजनन स्वास्थ्य',4],['शारीरिक व्यायाम र कवाज',2],['एथलेटिक्स र साहसिक क्रियाकलाप',2],['खेलहरू',6],['योग',2],['कलाको परिचय, रेखाचित्र र रङ',4],['छपाइ, माटाको काम, कोलाज र निर्माण',2],['गायन र वादन',4],['नृत्य र अभिनय',2]];
const plan={vs:['1K','1K','2K','3K','3U','5K','8K','8K','11K','11U'],short:['1U','2A','3A','5H','6K','7U','9A','12U','13H','12H'],long:['4H','2U','4A','8U','10A']},mark={vs:1,short:2,long:4};
const slots=(t,list)=>{if(list.length!==plan[t].length||list.some(x=>x.length<3))throw Error('creative slots '+t+' '+list.length);return list.map((v,i)=>({u:+plan[t][i].slice(0,-1),l:plan[t][i].slice(-1),t,m:mark[t],v}));};
export const basicCreative=(grade,vs,short,long)=>({key:`g${grade}-creative`,grade,subject:'creative',lang:'both',titleNe:'स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला',titleEn:'Health, Physical and Creative Arts',fullMarks:50,timeNe:'२ घण्टा',timeEn:'2 hours',
 allNe:'सबै प्रश्नको उत्तर दिनुहोस् ।',allEn:'Answer all the questions.',source:'CDC: कक्षा ६–८ स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला विशिष्टीकरण तालिका र कक्षा ८ को नमुना प्रश्न'+(grade===8?'':` (उही ढाँचामा कक्षा ${grade===6?'६':'७'} को पाठ्यवस्तु)`),gridYear:'२०८०',
 unitNames:Object.fromEntries(units.map((x,i)=>[i+1,x[0]])),
 grid:{count:25,levels:{K:10,U:16,A:14,H:10},levelTolerance:0,units:Object.fromEntries(units.map((x,i)=>[i+1,x[1]])),unitTolerance:2,unitGroups:[{units:[1,2,3,4,5],marks:26},{units:[6,7,8,9],marks:12},{units:[10,11,12,13],marks:12}],types:{vs:[8,2,0,0],short:[1,3,3,3],long:[0,2,2,1]}},
 sections:[{ne:'समूह (क)',en:'Group A',instrNe:'अति छोटो उत्तर आउने प्रश्नहरू',instrEn:'Very short answer questions',calc:'10 × 1 = 10',marks:10,numbering:'continue',slots:slots('vs',vs)},
  {ne:'समूह (ख)',en:'Group B',instrNe:'छोटो उत्तर आउने प्रश्नहरू',instrEn:'Short answer questions',calc:'10 × 2 = 20',marks:20,numbering:'continue',slots:slots('short',short)},
  {ne:'समूह (ग)',en:'Group C',instrNe:'लामो उत्तर आउने प्रश्नहरू',instrEn:'Long answer questions',calc:'5 × 4 = 20',marks:20,numbering:'continue',slots:slots('long',long)}]});
