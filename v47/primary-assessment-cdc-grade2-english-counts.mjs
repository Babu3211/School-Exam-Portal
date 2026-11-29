// CEHRD library resource 1279, CDC Student Assessment Guide 2076, PDF pages 99–108.
// Independently counted from the ten rendered source tables; not a wording certification.
// My Daily Life repeats the same handwriting indicator in writing rows 5 and 9.
// Keep the existing 31 distinct working rows; do not add/remove rating slots or change draft identities.
const reference={
  "Me and My Family": {
    "page": 99,
    "skills": [
      9,
      5,
      7,
      7
    ]
  },
  "My daily life": {
    "page": 100,
    "skills": [
      8,
      6,
      9,
      9
    ],
    "duplicateWritingRows": [
      5,
      9
    ]
  },
  "My school": {
    "page": 101,
    "skills": [
      7,
      5,
      8,
      8
    ]
  },
  "Our environment": {
    "page": 102,
    "skills": [
      7,
      6,
      8,
      8
    ]
  },
  "My Belongings": {
    "page": 103,
    "skills": [
      6,
      6,
      8,
      8
    ]
  },
  "Our culture": {
    "page": 104,
    "skills": [
      6,
      6,
      8,
      9
    ]
  },
  "Communication, technology and market": {
    "page": 105,
    "skills": [
      6,
      7,
      8,
      8
    ]
  },
  "Fruits and vegetables": {
    "page": 106,
    "skills": [
      6,
      6,
      8,
      7
    ]
  },
  "Hobbies and interests": {
    "page": 107,
    "skills": [
      6,
      5,
      8,
      7
    ]
  },
  "Birds and animals": {
    "page": 108,
    "skills": [
      6,
      6,
      8,
      8
    ]
  }
};
// Grade 1 PDF pp. 82–92 and Grade 3 pp. 114–123 independently checked on rendered pages.
const additionalReferences={
  "1": {
    "Alphabet": {
      "page": 82,
      "skills": [
        9,
        5,
        5,
        5
      ]
    },
    "Me and my family": {
      "page": 83,
      "skills": [
        4,
        5,
        5,
        4
      ]
    },
    "My daily life": {
      "page": 84,
      "skills": [
        5,
        4,
        5,
        3
      ]
    },
    "My school": {
      "page": 85,
      "skills": [
        4,
        4,
        6,
        7
      ]
    },
    "Our environment": {
      "page": 86,
      "skills": [
        4,
        4,
        7,
        6
      ]
    },
    "My belongings": {
      "page": 87,
      "skills": [
        5,
        4,
        6,
        6
      ]
    },
    "Our culture": {
      "page": 88,
      "skills": [
        5,
        4,
        6,
        7
      ]
    },
    "Communication technology and market": {
      "page": 89,
      "skills": [
        5,
        4,
        6,
        6
      ]
    },
    "Fruits and vegetables": {
      "page": 90,
      "skills": [
        4,
        4,
        6,
        6
      ]
    },
    "Hobbies and interests": {
      "page": 91,
      "skills": [
        3,
        3,
        6,
        6
      ]
    },
    "Birds and animals": {
      "page": 92,
      "skills": [
        5,
        5,
        6,
        6
      ]
    }
  },
  "3": {
    "Me and My Family": {
      "page": 114,
      "skills": [
        7,
        3,
        9,
        7
      ]
    },
    "My Daily Life": {
      "page": 115,
      "skills": [
        7,
        4,
        4,
        8
      ]
    },
    "Our School": {
      "page": 116,
      "skills": [
        5,
        5,
        5,
        7
      ]
    },
    "Our Environment": {
      "page": 117,
      "skills": [
        5,
        5,
        6,
        8
      ]
    },
    "My Belongings": {
      "page": 118,
      "skills": [
        4,
        4,
        4,
        8
      ]
    },
    "Our Culture": {
      "page": 119,
      "skills": [
        6,
        5,
        7,
        7
      ]
    },
    "Communication Technology and Market": {
      "page": 120,
      "skills": [
        6,
        6,
        7,
        8
      ]
    },
    "Fruits and Vegetables": {
      "page": 121,
      "skills": [
        6,
        5,
        6,
        9
      ]
    },
    "Hobbies and Interests": {
      "page": 122,
      "skills": [
        5,
        4,
        6,
        9
      ]
    },
    "Birds and Animals": {
      "page": 123,
      "skills": [
        5,
        4,
        6,
        4
      ]
    }
  }
};
export function grade2EnglishSourceEvidence(grade,subject,row,guide){
 if(subject!=='english')return {};
 const src=(grade==='2'?reference:additionalReferences[grade])?.[row.theme];if(!src||!guide.alternatePdf)return {};
 const printedCount=src.skills.reduce((n,v)=>n+v,0);
 return {alternateSourceUrl:guide.alternatePdf+'#page='+src.page,alternateSourcePage:src.page,printedCount,printedSkillCounts:[...src.skills],sourceCountNote:src.duplicateWritingRows?'मूल PDF मा लेखाइका ५ र ९ नम्बरको हस्तलेखन उपलब्धि दोहोरिएको छ। मूल पङ्क्ति ३२; कार्यगत फरक उपलब्धि ३१। पुरानो अङ्क यथावत्।':null};
}
