// CDC 2076 Student Assessment Guide, CEHRD library resource 1279, PDF pages 128–149.
// Visually counted all 30 theme forms across classes 1–3. The source uses one 0–4
// score for every four indicators. Counts only, not wording or official publication certification.
const reference={
  "1": {
    "म र मेरो परिवार": {
      "page": 128,
      "groups": [
        4,
        4,
        4,
        4,
        4
      ]
    },
    "मेरो दैनिक जीवन": {
      "page": 129,
      "groups": [
        4,
        4,
        4,
        4
      ]
    },
    "हाम्रो समुदाय": {
      "page": 130,
      "groups": [
        4,
        4,
        4
      ]
    },
    "हाम्रो विद्यालय": {
      "page": 131,
      "groups": [
        8,
        4
      ]
    },
    "हाम्रा वरपरका जीवजन्तु": {
      "page": 132,
      "groups": [
        4,
        4
      ]
    },
    "हाम्रो वातावरण": {
      "page": 132,
      "groups": [
        4,
        4
      ]
    },
    "मेरो सिर्जना": {
      "page": 133,
      "groups": [
        8,
        4
      ]
    },
    "हाम्रो संस्कृति": {
      "page": 133,
      "groups": [
        4
      ]
    },
    "सञ्चार प्रविधि र बजार": {
      "page": 134,
      "groups": [
        4,
        4
      ]
    },
    "हाम्रो वरपरको संसार": {
      "page": 134,
      "groups": [
        4,
        4
      ]
    }
  },
  "2": {
    "म र मेरो परिवार": {
      "page": 135,
      "groups": [
        4,
        4,
        4,
        4,
        4,
        4
      ]
    },
    "मेरो दैनिक जीवन": {
      "page": 136,
      "groups": [
        4,
        8,
        8,
        4
      ]
    },
    "हाम्रो समुदाय": {
      "page": 137,
      "groups": [
        8,
        8,
        8
      ]
    },
    "हाम्रो विद्यालय": {
      "page": 138,
      "groups": [
        8,
        4,
        4
      ]
    },
    "हाम्रा वरपरका जीवजन्तु": {
      "page": 139,
      "groups": [
        4,
        4
      ]
    },
    "हाम्रो वातावरण": {
      "page": 139,
      "groups": [
        4,
        8
      ]
    },
    "मेरो सिर्जना": {
      "page": 140,
      "groups": [
        8,
        4
      ]
    },
    "हाम्रो संस्कृति": {
      "page": 140,
      "groups": [
        4
      ]
    },
    "सञ्चार प्रविधि र बजार": {
      "page": 141,
      "groups": [
        4,
        4
      ]
    },
    "हाम्रो वरपरको संसार": {
      "page": 141,
      "groups": [
        4,
        4,
        4
      ]
    }
  },
  "3": {
    "म र मेरो परिवार": {
      "page": 142,
      "groups": [
        4,
        4,
        12,
        4
      ]
    },
    "मेरो दैनिक जीवन": {
      "page": 143,
      "groups": [
        4,
        8,
        4
      ]
    },
    "हाम्रो समुदाय": {
      "page": 144,
      "groups": [
        8,
        8,
        8
      ]
    },
    "हाम्रो विद्यालय": {
      "page": 145,
      "groups": [
        4,
        4,
        8
      ]
    },
    "हाम्रा वरपरका जीवजन्तु": {
      "page": 146,
      "groups": [
        8
      ]
    },
    "हाम्रो वातावरण": {
      "page": 146,
      "groups": [
        4,
        4
      ]
    },
    "मेरो सिर्जना": {
      "page": 147,
      "groups": [
        4,
        8
      ]
    },
    "हाम्रो संस्कृति": {
      "page": 148,
      "groups": [
        8
      ]
    },
    "सञ्चार प्रविधि र बजार": {
      "page": 148,
      "groups": [
        4,
        4
      ]
    },
    "हाम्रो वरपरको संसार": {
      "page": 149,
      "groups": [
        4,
        8,
        4
      ]
    }
  }
};
export function seropheroSourceEvidence(grade,subject,row,guide){
 if(subject!=='serophero'||!guide.alternatePdf)return {};
 const source=reference[grade]?.[row.theme];if(!source)return {};
 const indicators=source.groups.reduce((a,b)=>a+b,0);
 return {alternateSourceUrl:guide.alternatePdf+'#page='+source.page,alternateSourcePage:source.page,printedCount:source.groups.length,printedIndicatorGroups:[...source.groups],printedIndicators:indicators,printedScoreBlocks:indicators/4};
}
