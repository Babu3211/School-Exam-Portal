// CDC 2076, CEHRD resource 1279, PDF pp.54–80 (printed mathematics pp.1–27).
// Counts from inspected tables. Preserve all pinned working rubrics and existing draft hashes.
// Grade 3 Measurement was absent from the legacy list; append an independent working row.
// Nepali rubric below is a source-based paraphrase; English is a working translation.
const evidence={
  "1": [
    [
      "म र मेरो परिवार",
      54,
      54,
      4
    ],
    [
      "मेरो दैनिक जीवन",
      55,
      55,
      2
    ],
    [
      "हाम्रो समुदाय",
      56,
      57,
      8
    ],
    [
      "हाम्रो विद्यालय",
      58,
      58,
      5
    ],
    [
      "मेरो सिर्जना",
      59,
      59,
      2
    ],
    [
      "सञ्चार प्रविधि र बजार",
      60,
      60,
      2
    ]
  ],
  "2": [
    [
      "म र मेरो परिवार",
      61,
      61,
      2
    ],
    [
      "मेरो दैनिक जीवन",
      62,
      62,
      2
    ],
    [
      "हाम्रो समुदाय",
      63,
      63,
      4
    ],
    [
      "हाम्रो विद्यालय",
      64,
      65,
      5
    ],
    [
      "मेरो सिर्जना",
      66,
      66,
      3
    ],
    [
      "सञ्चार प्रविधि र बजार",
      67,
      67,
      4
    ],
    [
      "सङ्ख्याको ज्ञान",
      68,
      68,
      4
    ],
    [
      "गणितका आधारभूत क्रिया",
      69,
      69,
      4
    ]
  ],
  "3": [
    [
      "मेरो दैनिक जीवन",
      70,
      70,
      3
    ],
    [
      "हाम्रो समुदाय",
      71,
      72,
      6
    ],
    [
      "मेरो सिर्जना",
      73,
      74,
      6
    ],
    [
      "सञ्चार प्रविधि र बजार",
      75,
      76,
      10
    ],
    [
      "सङ्ख्याको ज्ञान",
      77,
      78,
      6
    ],
    [
      "गणितका आधारभूत क्रिया",
      79,
      79,
      5
    ],
    [
      "नाप",
      80,
      80,
      1
    ]
  ]
};
export function supplementLowerMathReference(grade,rows){
 if(grade!=='3'||rows.some(r=>r.theme==='नाप'))return rows;
 const sourceRows=Object.freeze([Object.freeze({title:'वर्ग कोठा गनेर वर्गाकार वा आयताकार समतल सतहको क्षेत्रफल पत्ता लगाउने',titleEn:'Find the area of a square or rectangular plane surface by counting unit squares',criteria:Object.freeze([
 Object.freeze(['आफैँ वर्ग कोठा गनेर क्षेत्रफल पत्ता लगाउने','Independently find the area by counting unit squares']),
 Object.freeze(['साथीको सहयोगमा वर्ग कोठा गनेर क्षेत्रफल पत्ता लगाउने','Find the area by counting unit squares with peer help']),
 Object.freeze(['शिक्षकको आंशिक सहयोगमा वर्ग कोठा गनेर क्षेत्रफल पत्ता लगाउने','Find the area by counting unit squares with partial teacher help']),
 Object.freeze(['शिक्षकको पूर्ण सहयोगमा वर्ग कोठा गनेर क्षेत्रफल पत्ता लगाउने','Find the area by counting unit squares with full teacher help'])
 ])})]);
 return Object.freeze([...rows,Object.freeze({theme:'नाप',en:'Measurement',count:1,fullMarks:4,page:80,printedPage:false,guide:'lower',status:'v46WorkingReference',sourceOrigin:'cehrd2076Supplement',sourceNote:'मूल CDC स्रोतबाट छुटेको थिम थपिएको; कार्यगत रूपान्तरण, आधिकारिक प्रमाणीकरण बाँकी।',indicators:null,scoreBlocks:null,sourceRows})]);
}
export function lowerMathSourceEvidence(grade,subject,row,guide){
 if(subject!=='mathematics'||!guide.alternatePdf)return {};
 const found=evidence[grade]?.find(r=>r[0]===row.theme);if(!found)return {};
 const [,page,end,count]=found;
 const url=guide.alternatePdf+'#page='+page;
 return {alternateSourceUrl:url,alternateSourcePage:page,alternateSourceEndPage:end,printedCount:count,printedRubricLevels:4,sourceCountNote:row.count!==count?'मूल स्रोत र कार्यगत उपलब्धि सङ्ख्या फरक छ; पुरानो अङ्क यथावत्।':row.sourceOrigin==='cehrd2076Supplement'?row.sourceNote:null,...(row.sourceOrigin==='cehrd2076Supplement'?{sourceUrl:url}:{})};
}
