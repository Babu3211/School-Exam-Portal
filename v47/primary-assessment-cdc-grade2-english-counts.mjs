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
export function grade2EnglishSourceEvidence(grade,subject,row,guide){
 if(grade!=='2'||subject!=='english')return {};
 const src=reference[row.theme];if(!src||!guide.alternatePdf)return {};
 const printedCount=src.skills.reduce((n,v)=>n+v,0);
 return {alternateSourceUrl:guide.alternatePdf+'#page='+src.page,alternateSourcePage:src.page,printedCount,printedSkillCounts:[...src.skills],sourceCountNote:src.duplicateWritingRows?'मूल PDF मा लेखाइका ५ र ९ नम्बरको हस्तलेखन उपलब्धि दोहोरिएको छ। मूल पङ्क्ति ३२; कार्यगत फरक उपलब्धि ३१। पुरानो अङ्क यथावत्।':null};
}
