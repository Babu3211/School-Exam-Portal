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
export function lowerNepaliSourceEvidence(grade,subject,row,guide){
 if(grade!=='1'||subject!=='nepali'||!guide.alternatePdf)return {};
 const item=grade1.find(r=>r[0]===row.theme);if(!item)return {};
 const [,printedTheme,page,count]=item;
 const note='मूल फाराममा '+count+' सिकाइ उपलब्धि र १ छुट्टै विषयक्षेत्रगत मापन पङ्क्ति छन्। मापनको आधिकारिक अङ्कन तथा औसत गणना प्रमाणीकरण बाँकी छ।'+(printedTheme!==row.theme?' मूल थिम: '+printedTheme+'।':'')+(count!==row.count?' कार्यगत उपलब्धि सङ्ख्या फरक छ।':'');
 return {alternateSourceUrl:guide.alternatePdf+'#page='+page,alternateSourcePage:page,printedTheme,printedCount:count,printedMeasurementRows:1,printedAssessmentRows:count+1,sourceCountNote:note};
}
