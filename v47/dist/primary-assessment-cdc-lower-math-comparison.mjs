// CDC 2076 Student Assessment Guide, CEHRD resource 1279, PDF page 60 (printed 7).
// Visual transcription; preserve the pinned working rows, their rubric, and saved draft identity.
const rows=[
  {
    "text": "चलन चल्तीमा रहेका रु. १०० सम्मका नेपाली सिक्का तथा नोट चिन्न",
    "criteria": [
      "चलन चल्तीमा रहेका रु. १०० सम्मका सबै नेपाली सिक्का तथा नोट चिन्न सकेमा",
      "चलन चल्तीमा रहेका रुपियाँका सबै नेपाली सिक्का तथा नोट चिन्न सकेमा",
      "साथीको सहयोगमा चलन चल्तीमा रहेका रु. १०० सम्मका नेपाली सिक्का तथा नोट चिन्न सकेमा",
      "शिक्षकको सहयोगमा रु. १०० सम्मका नेपाली सिक्का तथा नोट चिन्न सकेमा"
    ],
    "legacy": {
      "title": "चलनचल्तीका रु. १०० सम्मका नेपाली सिक्का र नोट चिन्ने",
      "titleEn": "Recognize Nepalese coins and notes through Rs 100",
      "criteria": [
        [
          "सबै रु. १०० सम्मका सिक्का र नोट",
          "All coins and notes through Rs 100"
        ],
        [
          "चलनचल्तीका रुपियाँका सबै सिक्का र नोट चिन्ने (स्रोतको शब्दावली पुनः पुष्टि गर्नुपर्ने)",
          "Recognize circulating rupee coins and notes (source wording requires review)"
        ],
        [
          "साथीको सहयोगमा रु. १०० सम्म",
          "Through Rs 100 with peer help"
        ],
        [
          "शिक्षकको सहयोगमा रु. १०० सम्म",
          "Through Rs 100 with teacher help"
        ]
      ]
    }
  },
  {
    "text": "चित्रग्राफबाट जानकारी लिन र दिन",
    "criteria": [
      "आफैँ चित्रग्राफबाट पूर्ण जानकारी लिन र दिन सकेमा",
      "आफैँ चित्रग्राफबाट आंशिक जानकारी लिन र दिन सकेमा",
      "साथीको सहयोगमा चित्रग्राफबाट आंशिक जानकारी लिन र दिन सकेमा",
      "शिक्षकको सहयोगमा चित्रग्राफबाट आंशिक जानकारी लिन र दिन सकेमा"
    ],
    "legacy": {
      "title": "चित्रग्राफबाट सूचना लिने र दिने",
      "titleEn": "Read and communicate pictograph information",
      "criteria": [
        [
          "आफैँ पूर्ण जानकारी",
          "Complete independently"
        ],
        [
          "आफैँ आंशिक जानकारी",
          "Partial independently"
        ],
        [
          "साथीको सहयोगमा आंशिक",
          "Partial with peer help"
        ],
        [
          "शिक्षकको सहयोगमा आंशिक",
          "Partial with teacher help"
        ]
      ]
    }
  }
];
export function cdcLowerMathComparison(model,theme,index){
 if(model.grade!=='1'||model.key!=='mathematics'||theme.theme!=='सञ्चार प्रविधि र बजार'||theme.count!==rows.length||theme.sourceRows?.length!==rows.length)return null;
 if(rows.some((r,i)=>r.legacy.title!==theme.sourceRows[i].title||r.legacy.titleEn!==theme.sourceRows[i].titleEn||JSON.stringify(r.legacy.criteria)!==JSON.stringify(theme.sourceRows[i].criteria)))return null;
 const r=rows[index];return r?Object.freeze({edition:'2076',page:60,skill:'मुख्य सिकाइ उपलब्धि',text:r.text,criteria:Object.freeze([...r.criteria])}):null;
}
