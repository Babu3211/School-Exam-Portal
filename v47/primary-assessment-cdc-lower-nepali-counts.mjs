// CEHRD resource 1279, CDC 2076 Grade 1 Nepali PDF pages 19–29 (printed 5–15).
// Count the learning outcomes separately from the final "मापन" row.
// This does not determine whether/how measurement should enter official grading.
// Keep all legacy draft rows and theme identities unchanged.
const grade1=[
  [
    "म र मेरो परिवार",
    "म र मेरो परिवार",
    19,
    8
  ],
  [
    "मेरो दैनिक जीवन",
    "मेरो दैनिक जीवन",
    20,
    12
  ],
  [
    "हाम्रो समुदाय",
    "हाम्रो समुदाय",
    21,
    13
  ],
  [
    "मेरो विद्यालय",
    "हाम्रो विद्यालय",
    22,
    13
  ],
  [
    "हाम्रो वातावरण",
    "हाम्रो वातावरण",
    23,
    14
  ],
  [
    "मेरो सिर्जना",
    "मेरो सिर्जना",
    24,
    14
  ],
  [
    "रुचि र बानी",
    "रुचि र बानी",
    25,
    15
  ],
  [
    "हाम्रो संस्कृति",
    "हाम्रो संस्कृति",
    26,
    15
  ],
  [
    "सञ्चार प्रविधि र बजार",
    "सूचना प्रविधि र बजार",
    27,
    15
  ],
  [
    "हाम्रा क्रियाकलाप",
    "हाम्रो क्रियाकलाप",
    28,
    15
  ],
  [
    "हाम्रो वरपरको संसार",
    "हाम्रो वरपरको संसार",
    29,
    16
  ]
];
// Grade 2: PDF pp.30–40; p.41 blank. Grade 3: pp.42–53, including continuation rows.
// Count printed outcome cells, not unique text. Two Grade 2 forms have a merged outcome
// with two independently scored aspects. Some later forms repeat outcome wording.
// Neither repetition nor separate measurement is silently collapsed into an official grade.
const additional={
  "2": [
    [
      "म र मेरो परिवार",
      "म र मेरो परिवार",
      30,
      30,
      11,
      1
    ],
    [
      "मेरो दैनिक जीवन",
      "मेरो दैनिक जीवन",
      31,
      31,
      12,
      1
    ],
    [
      "हाम्रो समुदाय",
      "हाम्रो समुदाय",
      32,
      32,
      13,
      0
    ],
    [
      "मेरो विद्यालय",
      "हाम्रो विद्यालय",
      33,
      33,
      14,
      0
    ],
    [
      "हाम्रो वातावरण",
      "हाम्रो वातावरण",
      34,
      34,
      15,
      0
    ],
    [
      "मेरो सिर्जना",
      "मेरो सिर्जना",
      35,
      35,
      16,
      0
    ],
    [
      "रुचि र बानी",
      "रुचि र बानी",
      36,
      36,
      16,
      0
    ],
    [
      "हाम्रो संस्कृति",
      "हाम्रो संस्कृति",
      37,
      37,
      16,
      0
    ],
    [
      "सञ्चार प्रविधि र बजार",
      "सञ्चार प्रविधि र बजार",
      38,
      38,
      17,
      0
    ],
    [
      "हाम्रा क्रियाकलाप",
      "हाम्रो क्रियाकलाप",
      39,
      39,
      17,
      0
    ],
    [
      "हाम्रो वरपरको संसार",
      "हाम्रो वरपरको संसार",
      40,
      40,
      18,
      0
    ]
  ],
  "3": [
    [
      "म र मेरो परिवार",
      "म र मेरो परिवार",
      42,
      42,
      11,
      0
    ],
    [
      "मेरो दैनिक जीवन",
      "मेरो दैनिक जीवन",
      43,
      43,
      13,
      0
    ],
    [
      "हाम्रो समुदाय",
      "हाम्रो समुदाय",
      44,
      44,
      15,
      0
    ],
    [
      "मेरो विद्यालय",
      "हाम्रो विद्यालय",
      45,
      45,
      17,
      0
    ],
    [
      "हाम्रो वातावरण",
      "हाम्रो वातावरण",
      46,
      46,
      18,
      0
    ],
    [
      "मेरो सिर्जना",
      "मेरो सिर्जना",
      47,
      47,
      19,
      0
    ],
    [
      "रुचि र बानी",
      "रुचि र बानी",
      48,
      49,
      20,
      0
    ],
    [
      "हाम्रो संस्कृति",
      "हाम्रो संस्कृति",
      49,
      50,
      22,
      0
    ],
    [
      "सञ्चार प्रविधि र बजार",
      "सञ्चार प्रविधि र बजार",
      50,
      51,
      22,
      0
    ],
    [
      "हाम्रा क्रियाकलाप",
      "हाम्रो क्रियाकलाप",
      51,
      52,
      23,
      0
    ],
    [
      "हाम्रो वरपरको संसार",
      "हाम्रो वरपरको संसार",
      52,
      53,
      23,
      0
    ]
  ]
};
export function lowerNepaliSourceEvidence(grade,subject,row,guide){
 if(subject!=='nepali'||!guide.alternatePdf)return {};
 if(grade!=='1'){
  const src=additional[grade]?.find(r=>r[0]===row.theme);if(!src)return {};
  const [,printedTheme,page,end,count,extra]=src;
  const note='मूल फाराममा '+count+' उपलब्धि पङ्क्ति, '+(count+extra)+' उपलब्धिगत अङ्कन पङ्क्ति र १ छुट्टै मापन पङ्क्ति छन्।'+(extra?' एउटै उपलब्धिमा दुई परीक्षण पक्ष छन्।':'')+(count!==row.count?' V47 कार्यगत सङ्ख्या '+row.count+' छ; दोहोरिएका पाठ तथा परीक्षण पक्षको मिलान बाँकी छ।':'')+' आधिकारिक औसत र अङ्कन प्रमाणीकरण बाँकी छ।';
  return {alternateSourceUrl:guide.alternatePdf+'#page='+page,alternateSourcePage:page,alternateSourceEndPage:end,printedTheme,printedCount:count,printedMeasurementRows:1,printedOutcomeRatingRows:count+extra,printedAssessmentRows:count+extra+1,sourceCountNote:note};
 }
 const item=grade1.find(r=>r[0]===row.theme);if(!item)return {};
 const [,printedTheme,page,count]=item;
 const note='मूल फाराममा '+count+' सिकाइ उपलब्धि र १ छुट्टै विषयक्षेत्रगत मापन पङ्क्ति छन्। मापनको आधिकारिक अङ्कन तथा औसत गणना प्रमाणीकरण बाँकी छ।'+(printedTheme!==row.theme?' मूल थिम: '+printedTheme+'।':'')+(count!==row.count?' कार्यगत उपलब्धि सङ्ख्या फरक छ।':'');
 return {alternateSourceUrl:guide.alternatePdf+'#page='+page,alternateSourcePage:page,printedTheme,printedCount:count,printedMeasurementRows:1,printedAssessmentRows:count+1,sourceCountNote:note};
}
