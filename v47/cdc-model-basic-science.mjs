/** Shared frame of the Class 6, 7 and 8 Science and Technology papers.
 * CDC gives the same question plan for Class 6 (2078) and Class 8 (2080): 10 multiple choice,
 * 8 very short, 8 short and 4 long questions = 30 questions, 50 marks.
 * In every MCQ the first option is the answer; the engine shuffles the printed order. */
export const M=(ne,en,...o)=>({ne,en,o});
export const Q=(ne,en,a,x={})=>({ne,en,a,...x});
export const P=(ne,en,a,m=1)=>({m,ne,en,a});
/** Long question made of parts. */
export const L=(ne,en,...parts)=>({ne,en,parts});
const S=(u,l,t,m,...v)=>({u,l,t,m,v});
export const mcq=(u,l,...v)=>S(u,l,'mcq',1,...v),vs=(u,l,...v)=>S(u,l,'vs',1,...v),sh=(u,l,...v)=>S(u,l,'short',2,...v),lo=(u,l,...v)=>S(u,l,'long',4,...v);
const unitNames={1:'वैज्ञानिक सिकाइ',2:'सूचना तथा सञ्चार प्रविधि',3:'जीव र तिनीहरूको बनोट',4:'जैविक विविधता र वातावरण',5:'जीवन प्रक्रिया',6:'बल र चाल',7:'दैनिक जीवनमा शक्ति',8:'विद्युत् र चुम्बक',9:'पृथ्वी र अन्तरिक्ष',10:'पदार्थ',11:'दैनिक जीवनमा प्रयोग हुने पदार्थहरू'};
export const basicScience=(grade,{source,gridYear,units,groups,heads,mcqs,very,short,long})=>({key:`g${grade}-science`,grade,subject:'science',lang:'both',titleNe:'विज्ञान तथा प्रविधि',titleEn:'Science and Technology',fullMarks:50,timeNe:'२ घण्टा',timeEn:'2 hours',showPartMarks:false,
 allNe:'सबै प्रश्नहरू अनिवार्य छन् ।',allEn:'All the questions are compulsory.',source,gridYear,unitNames,
 grid:{count:30,levels:{K:10,U:15,A:15,H:10},levelTolerance:0,units,unitTolerance:2,unitGroups:groups,types:{mcq:[2,3,3,2],vs:[2,2,2,2],short:[1,3,3,1],long:[1,1,1,1]}},
 sections:[['mcq',mcqs,'10 × 1 = 10',10,'तलका प्रश्नको सही उत्तरमा गोलो चिह्न (O) लगाउनुहोस् ।','Circle the correct answer to the following questions.'],
  ['vs',very,'8 × 1 = 8',8,'तलका प्रश्नको अति छोटो उत्तर लेख्नुहोस् ।','Write very short answers to the following questions.'],
  ['short',short,'8 × 2 = 16',16,'तलका प्रश्नको छोटो उत्तर लेख्नुहोस् ।','Write short answers to the following questions.'],
  ['long',long,'4 × 4 = 16',16,'तलका प्रश्नको लामो उत्तर लेख्नुहोस् ।','Write long answers to the following questions.']]
  .map(([,slots,calc,marks,instrNe,instrEn],i)=>({ne:heads[i][0],en:heads[i][1],headNe:heads[i][2],headEn:heads[i][3],instrNe,instrEn,calc,marks,...(grade===6?{}:i?{headNe:undefined,instrNe:heads[i][2],instrEn:'('+heads[i][3]+')'}:{asOne:{ne:instrNe,en:instrEn,calc,capital:true},instrNe:undefined}),numbering:i===1&&grade===6?'restart':'continue',slots}))});
const type=[['बहुवैकल्पिक प्रश्नहरू','Multiple Choice Questions'],['अति छोटो उत्तर आउने प्रश्नहरू','Very Short Answer Questions'],['छोटो उत्तर आउने प्रश्नहरू','Short Answer Questions'],['लामो उत्तर आउने प्रश्नहरू','Long Answer Questions']];
export const groupHeads=type.map((x,i)=>['समूह ('+'कखगघ'[i]+')','Group '+'ABCD'[i],...x]);
export const sectionHeads=[['खण्ड क','Section A','वस्तुगत प्रश्न','Objective Questions'],['खण्ड ख','Section B','अति छोटो प्रश्न','Very Short Questions'],['खण्ड ग','Section C','छोटो प्रश्न','Short Questions'],['खण्ड घ','Section D','लामो प्रश्न','Long Questions']];
