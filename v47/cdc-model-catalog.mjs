/** Class and subject papers that follow a CDC model question and its specification grid.
 * `key` is the subject key of question-practice-duty.mjs. */
export const CDC_MODEL_PAPERS=Object.freeze([
 {grade:6,key:'nepali',name:'नेपाली (Nepali)',load:()=>import('./cdc-model-g6-nepali.mjs')},
 {grade:6,key:'math',name:'गणित (Mathematics)',load:()=>import('./cdc-model-g6-math.mjs')},
 {grade:7,key:'nepali',name:'नेपाली (Nepali)',load:()=>import('./cdc-model-g7-nepali.mjs')},
 {grade:7,key:'math',name:'गणित (Mathematics)',load:()=>import('./cdc-model-g7-math.mjs')},
 {grade:8,key:'nepali',name:'नेपाली (Nepali)',load:()=>import('./cdc-model-g8-nepali.mjs')},
 {grade:8,key:'math',name:'गणित (Mathematics)',load:()=>import('./cdc-model-g8-math.mjs')},
 {grade:9,key:'nepali',name:'नेपाली (Nepali)',load:()=>import('./cdc-model-g9-nepali.mjs')},
 {grade:9,key:'english',name:'English',load:()=>import('./cdc-model-g9-english.mjs')},
 {grade:9,key:'math',name:'गणित (Mathematics)',load:()=>import('./cdc-model-g9-math.mjs')},
 {grade:9,key:'science',name:'विज्ञान तथा प्रविधि (Science and Technology)',load:()=>import('./cdc-model-g9-science.mjs')},
 {grade:9,key:'social',name:'सामाजिक अध्ययन (Social Studies)',load:()=>import('./cdc-model-g9-social.mjs')},
 {grade:10,key:'nepali',name:'नेपाली (Nepali)',load:()=>import('./cdc-model-g10-nepali.mjs')},
 {grade:10,key:'english',name:'English',load:()=>import('./cdc-model-g10-english.mjs')},
 {grade:10,key:'science',name:'विज्ञान तथा प्रविधि (Science and Technology)',load:()=>import('./cdc-model-g10-science.mjs')},
 {grade:10,key:'math',name:'गणित (Mathematics)',load:()=>import('./cdc-model-g10-math.mjs')},
 {grade:10,key:'social',name:'सामाजिक अध्ययन (Social Studies)',load:()=>import('./cdc-model-g10-social.mjs')},
]);
