// GENERATED from V46 index.html by v46-assessment-port.mjs. Do not edit by hand.
import {SmssIemisTransfer,classNoFromName,entrySubjectKey,auth,db,window,getById,marksStudents,currentSchoolSettings,currentUserRole,roleHas,isAdmin,rolePageAllowed,safeNoticeError,classTeacherNames,ledgerSubjectsForClass,entryClassGroup,doc,collection,query,where,getDocs,getDocsFromServer,getDocFromServer,setDoc,serverTimestamp,runTransaction,attendanceDigitsToEnglish,attendancePad,attendanceAdToBs,attendanceBsToAd,attendanceNepalTodayAD,setReadUnit,setLeaveGuard} from './v46-assessment-bridge.mjs?build=93ccbb50bcac165dc36deaae17874e147d20e567';
// Ordered national subjects. The last slot uses the school's local curriculum.
const cdcCoreSubjects = [
  ['nepali','नेपाली','Nepali'], ['english','अङ्ग्रेजी','English'], ['mathematics','गणित','Mathematics']
];
const cdcLocalSubject = ['hamrodhunibeshi','मातृभाषा वा स्थानीय विषय','Mother Tongue or Local Subject'];
const cdcPrimarySubjects = [...cdcCoreSubjects,['serophero','हाम्रो सेरोफेरो','Our Surroundings'],cdcLocalSubject];
const cdcUpperPrimarySubjects = [...cdcCoreSubjects,
  ['science','विज्ञान तथा प्रविधि','Science and Technology'],
  ['socialstudies','सामाजिक अध्ययन तथा मानवमूल्य शिक्षा','Social Studies and Human Values Education'],
  ['healthphysicalcreativeart','स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला','Health, Physical Education and Creative Arts'],
  cdcLocalSubject];
const cdcSubjectAliases = new Map();
for (const [key,ne,en] of [...cdcPrimarySubjects,...cdcUpperPrimarySubjects]) {
  for (const name of [ne,en]) cdcSubjectAliases.set(SmssIemisTransfer.key(name),key);
}
for (const name of ['Local','Local Subject','Our Dhunibesi','Our Dhunibeshi','हाम्रो धुनिवेशी','हाम्रो धुनिबेशी','हाम्रो धुनिबेसी','स्थानीय विषय','स्थानीय','मातृभाषा']) {
  cdcSubjectAliases.set(SmssIemisTransfer.key(name),cdcLocalSubject[0]);
}
cdcSubjectAliases.set('healthphysicalandcreativearts','healthphysicalcreativeart');
function cdcAssessmentSubjectKey(value) {
  const transfer=SmssIemisTransfer;
  return cdcSubjectAliases.get(transfer.key(value)) || transfer.subjectKey(value);
}

// Theme names checked against the integrated curriculum and the 2083 guide.
const cdcSeroferoUnits = [
  ['म र मेरो परिवार','Me and my family'],
  ['मेरो दैनिक जीवन','My daily life'],
  ['हाम्रो समुदाय','Our community'],
  ['हाम्रो विद्यालय','Our school'],
  ['हाम्रा वरपरका जीवजन्तु','Living beings around us'],
  ['हाम्रो वातावरण','Our environment'],
  ['मेरो सिर्जना','My creation'],
  ['हाम्रो संस्कृति','Our culture'],
  ['सञ्चार प्रविधि र बजार','Communication technology and market'],
  ['हाम्रो वरपरको संसार','Our immediate world']
];
function cdcVerifiedUnits(className,subject) {
  const key = cdcAssessmentSubjectKey(subject);
  if (Number(className)<=3&&key==='serophero') return cdcSeroferoUnits;
  if (['2','3'].includes(String(className))&&key==='nepali') {
    return ["सुनाइ र बोलाइ","शब्द र उच्चारण","पठनबोध","लेखन"].map(area=>[area,'']);
  }
  if (Number(className)===1&&key==='nepali') return ['म र मेरो परिवार','मेरो दैनिक जीवन','हाम्रो समुदाय','हाम्रो विद्यालय','हाम्रो वातावरण','मेरो सिर्जना',
    'बोध र वाणी','हाम्रो संस्कृति','सूचना प्रविधि र बजार','हाम्रो क्रियाकलाप','हाम्रो वरपरको संसार'
  ].map(unit=>[unit,'']);
  if (['2','3'].includes(String(className))&&key==='english') {
    return ['Listening','Speaking','Reading','Writing'].map(skill=>[skill,skill]);
  }
  if (['4','5'].includes(String(className))&&['english','nepali','socialstudies'].includes(key)) {
    const titles = new Set(cdcVerifiedOutcomes[className+':'+key].map(([unit])=>unit));
    return [...titles].map(title=>[title,key==='english' ? title : '']);
  }
  if (Number(className)===1&&key==='english') return [['वर्णमाला','Alphabet'], ...cdcSeroferoUnits.slice(0,2), cdcSeroferoUnits[3], cdcSeroferoUnits[5],
    ["मेरा सरसामान","My Belongings"],
    ["हाम्रो संस्कृति","Our Culture"],
    ["सञ्चार प्रविधि र बजार","Communication Technology and Market"],
    ["फलफूल र तरकारी","Fruits and Vegetables"],
    ["रुचि र सोख","Hobbies and Interests"],
    ["चराचुरुङ्गी र जनावर","Birds and Animals"]
  ];
  if (Number(className)===1&&key==='mathematics') return [cdcSeroferoUnits[1],cdcSeroferoUnits[2],cdcSeroferoUnits[3],cdcSeroferoUnits[6],cdcSeroferoUnits[8]];
  if (['2','3'].includes(String(className))&&key==='mathematics') return [["ज्यामिति","Geometry"],["सङ्ख्याको ज्ञान","Number concepts"],["गणितका आधारभूत क्रिया","Basic operations"],["नाप","Measurement"],["साधारण ग्राफ","Simple graphs"]];

  if (['4','5'].includes(String(className))&&key==='healthphysicalcreativeart') return [
    ["व्यक्तिगत स्वच्छता","Personal hygiene"],
    ["वातावरणीय सरसफाइ","Environmental sanitation"],
    ["खाना र पोषण","Food and nutrition"],
    ["रोग, धूमपान र मद्यपान","Disease, smoking and alcohol"],
    ["सुरक्षा र प्राथमिक उपचार","Safety and first aid"],
    ["कवाज र शारीरिक कसरत","Drill and physical exercise"],
    ["एथलेटिक्स र जिम्नास्टिक्स","Athletics and gymnastics"],
    ["साधारण स्थानीय र बल खेलहरू","Simple, local and ball games"],
    ["योग","Yoga"],
    ["रेखाचित्र र रङ","Drawing and colour"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","Printmaking, clay, collage and construction"],
    ["गायन र वादन","Singing and playing instruments"],
    ["नृत्य र अभिनय","Dance and acting"]
  ];
  if (['4','5'].includes(String(className))&&key==='science') return [
    ["वैज्ञानिक सिकाइ","Scientific learning"],
    ["सूचना तथा सञ्चार प्रविधि","Information and communication technology"],
    ["जीव र वातावरण","Living things and their environment"],
    ["जीवहरूको वर्गीकरण","Classification of living things"],
    ["जीवन प्रक्रिया","Life processes"],
    ["पदार्थ","Matter"],
    ["दैनिक जीवनमा शक्ति","Energy in everyday life"],
    ["पृथ्वी र अन्तरिक्ष","Earth and space"]
  ];
  if (Number(className)>=4&&key==='mathematics') return [
    ['ज्यामिति','Geometry'], ['अङ्कगणित','Arithmetic'], ['नाप','Measurement'],
    ['तथ्याङ्कशास्त्र','Statistics'], ['बीजगणित','Algebra']
  ];
  return [];
}

function cdcTeacherAssignment(role, className, subject, student) {
  const grade = classNoFromName(className);
  if (role?.active !== true || role.roles?.includes('viewer') ||
      !['1','2','3','4','5'].includes(grade) || !subject) return false;
  if (student && (student.active === false || classNoFromName(student.class ?? student.className)!==grade)) return false;
  if (role.roles?.includes('admin')) return true;
  if (!role.roles?.includes('subject_teacher')) return false;
  const section = String(student?.section ?? '').trim().toLowerCase();
  return (role.subjectAssignments || []).some(assignment => {
    if(classNoFromName(assignment.className)!==grade || entrySubjectKey(assignment.subject)!==entrySubjectKey(subject)) return false;
    const assigned = String(assignment.section ?? '').trim().toLowerCase();
    return !student || !assigned || assigned==='all' || assigned==='all sections' || assigned===section;
  });
}

// Short bilingual labels for outcomes identified in the source assessment forms.
// CDC 2076 integrated curriculum, printed p.153 (PDF index 159).
// This theme-specific pilot preserves the old Measurement catalogue and its records.
// Rubric wording is a bilingual working paraphrase, not a verbatim transcription.
const cdcPrimaryDailyLifeRubrics = [
  {ne:'घडी हेरेर घण्टा, मिनेट र सेकेन्डमा समय बताउने र लेख्ने',en:'Tell and write time in hours, minutes and seconds using a clock',criteria:[
    ['स्वतन्त्र रूपमा समय बताउने र लेख्ने','Tell and write the time independently'],
    ['साथीको मद्दतमा समय बताउने र लेख्ने','Tell and write the time with peer help'],
    ['शिक्षकको केही सहयोगमा समय बताउने र लेख्ने','Tell and write the time with partial teacher help'],
    ['शिक्षकको पूर्ण सहयोगमा समय बताउने र लेख्ने','Tell and write the time with full teacher help']]},
  {ne:'समयका एकाइहरूबीचको सम्बन्ध बताउने र लेख्ने',en:'Explain and write relationships between units of time',criteria:[
    ['वर्षदेखि सेकेन्डसम्मका सबै ६ क्रमिक एकाइ सम्बन्ध बताउने','Explain all six consecutive unit relationships from year to second'],
    ['कुनै चार एकाइ सम्बन्ध बताउने','Explain any four relationships'],
    ['कुनै तीन एकाइ सम्बन्ध बताउने','Explain any three relationships'],
    ['कुनै दुई एकाइ सम्बन्ध बताउने','Explain any two relationships']]},
  {ne:'काम पूरा गर्न लागेको समय निकाल्ने',en:'Determine the elapsed time of an activity',criteria:[
    ['स्वतन्त्र रूपमा लागेको समय निकाल्ने','Determine elapsed time independently'],
    ['साथीको मद्दतमा लागेको समय निकाल्ने','Determine elapsed time with peer help'],
    ['शिक्षकको केही सहयोगमा लागेको समय निकाल्ने','Determine elapsed time with partial teacher help'],
    ['शिक्षकको पूर्ण सहयोगमा लागेको समय निकाल्ने','Determine elapsed time with full teacher help']]}
];
// Revised CDC 2082, Annex 3(g), printed pp.202–203,207–208,214–215.
 // Each row stores a topic label and stable observation title; English is a working translation.
 // 2076 curriculum, printed pp.149,150,153. Working bilingual paraphrases.
 // Store the older themes separately from the 2084 revised curriculum.
 const cdcLegacyMathRubrics={
 '2:मेरो सिर्जना':{page:149,en:'My creation',rows:[
 {ne:'ठोस वस्तुबाट त्रिभुज र चतुर्भुज बनाउने',en:'Construct triangles and quadrilaterals using objects',criteria:[
 ['आफैँ बनाउने','Independently'],['साथीको सहयोगमा बनाउने','With peer help'],['शिक्षकको आंशिक सहयोगमा बनाउने','With partial teacher help'],['शिक्षकको पूर्ण सहयोगमा बनाउने','With full teacher help']]},
 {ne:'त्रिभुज, चतुर्भुज र वृत्तको खाका उतार्ने',en:'Trace triangles, quadrilaterals and circles',criteria:[
 ['आफैँ खाका उतार्ने','Independently'],['साथीको सहयोगमा खाका उतार्ने','With peer help'],['शिक्षकको आंशिक सहयोगमा खाका उतार्ने','With partial teacher help'],['शिक्षकको पूर्ण सहयोगमा खाका उतार्ने','With full teacher help']]},
 {ne:'भुजा र कुनाका आधारमा त्रिभुज र चतुर्भुज चिन्ने',en:'Identify triangles and quadrilaterals by sides and corners',criteria:[
 ['आकार पहिचान र भुजा–कुना सङ्ख्या बताउने','Identify shapes and state counts of sides and corners'],['पहिचान वा सङ्ख्या बताउने','Identify or state counts'],['साथीको सहयोगमा दुवै गर्ने','Both with peer help'],['शिक्षकको आंशिक सहयोगमा दुवै गर्ने','Both with partial teacher help']]}]},
 '2:सञ्चार प्रविधि र बजार':{page:150,en:'Communication technology and market',rows:[
 {ne:'रु. १००० सम्मका सिक्का र नोट चिन्ने',en:'Recognize coins and notes up to Rs 1,000',criteria:[
 ['आफैँ चिन्ने','Independently'],['साथीको सहयोगमा चिन्ने','With peer help'],['शिक्षकको आंशिक सहयोगमा चिन्ने','With partial teacher help'],['शिक्षकको पूर्ण सहयोगमा चिन्ने','With full teacher help']]},
 {ne:'रूपान्तरण नगरी मुद्रा जोड्ने र घटाउने',en:'Add and subtract money without conversion',criteria:[
 ['आफैँ गर्ने','Independently'],['साथीको सहयोगमा गर्ने','With peer help'],['शिक्षकको आंशिक सहयोगमा गर्ने','With partial teacher help'],['शिक्षकको पूर्ण सहयोगमा गर्ने','With full teacher help']]},
 {ne:'तालिकाबाट जानकारी लिने र दिने',en:'Read and communicate table data',criteria:[
 ['आफैँ पूर्ण जानकारी दिने','Complete independently'],['आफैँ आंशिक जानकारी दिने','Partial independently'],['साथीको सहयोगमा आंशिक जानकारी दिने','Partial with peer help'],['शिक्षकको सहयोगमा आंशिक जानकारी दिने','Partial with teacher help']]},
 {ne:'चित्रग्राफका सदस्य गनेर तालिकामा प्रस्तुत गर्ने',en:'Count pictograph entries and tabulate them',criteria:[
 ['आफैँ पूरा प्रस्तुत गर्ने','Complete independently'],['आफैँ आंशिक प्रस्तुत गर्ने','Partial independently'],['साथीको सहयोगमा प्रस्तुत गर्ने','With peer help'],['शिक्षकको सहयोगमा प्रस्तुत गर्ने','With teacher help']]}]},
 '3:मेरो दैनिक जीवन':{page:153,en:'My daily life',rows:cdcPrimaryDailyLifeRubrics}
 };
 // Further 2076 forms, printed pp.147–148,151–152,154–155; working paraphrases.
 Object.assign(cdcLegacyMathRubrics,{
  "2:हाम्रो विद्यालय": {
    "page": 147,
    "en": "Our school",
    "rows": [
      {
        "ne": "गुणनलाई दोहोरिएको जोडको रूपमा व्यक्त गर्ने",
        "en": "Express multiplication as repeated addition",
        "criteria": [
          [
            "स्वतन्त्र रूपमा",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "सिङ्गो, आधा र एक चौथाइबाट वस्तु तुलना गर्ने",
        "en": "Compare objects as whole, half and quarter",
        "criteria": [
          [
            "तीनै अवधारणाबाट तुलना",
            "Compare using all three concepts"
          ],
          [
            "आफैँ दुई अवधारणा वा साथीको सहयोगमा तीनै",
            "Two independently or all three with peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा तुलना",
            "Compare with partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा तुलना",
            "Compare with full teacher help"
          ]
        ]
      },
      {
        "ne": "उस्तै दुई सतहको क्षेत्रफल अवलोकन गरी तुलना गर्ने",
        "en": "Compare areas of two similar surfaces by observation",
        "criteria": [
          [
            "स्वतन्त्र रूपमा",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "मानक लम्बाइ एकाइ चिनेर रुलरमा सेन्टिमिटर र मिलिमिटर पढ्ने",
        "en": "Recognize standard units and read cm and mm on a ruler",
        "criteria": [
          [
            "आफैँ एकाइ चिन्ने र दुवै स्केल पढ्ने",
            "Identify units and read both scales independently"
          ],
          [
            "साथीको सहयोगमा दुवै वा आफैँ सेन्टिमिटर पढ्ने",
            "Both with peer help or cm independently"
          ],
          [
            "आंशिक शिक्षक सहयोगमा दुवै वा साथीको सहयोगमा सेन्टिमिटर",
            "Both with partial teacher help or cm with peer help"
          ],
          [
            "पूर्ण शिक्षक सहयोगमा दुवै वा आफैँ एकाइ पहिचान",
            "Both with full teacher help or identify units independently"
          ]
        ]
      },
      {
        "ne": "सेन्टिमिटरमा लम्बाइ अनुमान, नाप र पुष्टि गर्ने",
        "en": "Estimate, measure and verify length in centimetres",
        "criteria": [
          [
            "स्वतन्त्र रूपमा",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      }
    ]
  },
  "2:सङ्ख्याको ज्ञान": {
    "page": 151,
    "en": "Number concepts",
    "rows": [
      {
        "ne": "देवनागरी पद्धतिमा १००० सम्म स्थानमान तालिका, स्थानमान, पढाइ र लेखाइ",
        "en": "Represent, state place value, read and write through 1,000 in Devanagari",
        "criteria": [
          [
            "चारै कार्य",
            "All four tasks"
          ],
          [
            "कुनै तीन कार्य",
            "Any three tasks"
          ],
          [
            "कुनै दुई कार्य",
            "Any two tasks"
          ],
          [
            "कुनै एक कार्य",
            "Any one task"
          ]
        ]
      },
      {
        "ne": "देवनागरी पद्धतिमा १०० सम्म अक्षरमा पढ्ने र लेख्ने",
        "en": "Read and write numbers in words to 100 in Devanagari",
        "criteria": [
          [
            "१०० सम्म पढ्ने र लेख्ने",
            "Read and write through 100"
          ],
          [
            "१०० सम्म पढ्ने वा लेख्ने अथवा ७० सम्म दुवै",
            "Read or write through 100, or both through 70"
          ],
          [
            "५० सम्म दुवै",
            "Both through 50"
          ],
          [
            "३० सम्म दुवै",
            "Both through 30"
          ]
        ]
      },
      {
        "ne": "हिन्दु–अरेबिक पद्धतिमा १००० सम्म स्थानमान तालिका, स्थानमान, पढाइ र लेखाइ",
        "en": "Represent, state place value, read and write through 1,000 in Hindu-Arabic",
        "criteria": [
          [
            "चारै कार्य",
            "All four tasks"
          ],
          [
            "कुनै तीन कार्य",
            "Any three tasks"
          ],
          [
            "कुनै दुई कार्य",
            "Any two tasks"
          ],
          [
            "कुनै एक कार्य",
            "Any one task"
          ]
        ]
      },
      {
        "ne": "हिन्दु–अरेबिक पद्धतिमा १०० सम्म अक्षरमा पढ्ने र लेख्ने",
        "en": "Read and write numbers in words to 100 in Hindu-Arabic",
        "criteria": [
          [
            "१०० सम्म पढ्ने र लेख्ने",
            "Read and write through 100"
          ],
          [
            "१०० सम्म पढ्ने वा लेख्ने अथवा ७० सम्म दुवै",
            "Read or write through 100, or both through 70"
          ],
          [
            "५० सम्म दुवै",
            "Both through 50"
          ],
          [
            "३० सम्म दुवै",
            "Both through 30"
          ]
        ]
      }
    ]
  },
  "2:गणितका आधारभूत क्रिया": {
    "page": 152,
    "en": "Basic operations",
    "rows": [
      {
        "ne": "योगफल १००० सम्म हुने तीन अङ्कका सङ्ख्या जोड्ने",
        "en": "Add up to three-digit numbers with sum through 1,000",
        "criteria": [
          [
            "सामग्री, चित्र, स्थानमान तालिका र सङ्केतबाट",
            "Using objects, pictures, place-value table and notation"
          ],
          [
            "सामग्री वा चित्र, स्थानमान तालिका र सङ्केतबाट",
            "Using objects or pictures, place-value table and notation"
          ],
          [
            "सामग्री र चित्रबाट",
            "Using objects and pictures"
          ],
          [
            "सामग्रीबाट",
            "Using objects"
          ]
        ]
      },
      {
        "ne": "तीन अङ्कसम्मको सङ्ख्या घटाउने",
        "en": "Subtract numbers of up to three digits",
        "criteria": [
          [
            "सामग्री, चित्र, स्थानमान तालिका र सङ्केतबाट",
            "Using objects, pictures, place-value table and notation"
          ],
          [
            "सामग्री वा चित्र, स्थानमान तालिका र सङ्केतबाट",
            "Using objects or pictures, place-value table and notation"
          ],
          [
            "सामग्री र चित्रबाट",
            "Using objects and pictures"
          ],
          [
            "सामग्रीबाट",
            "Using objects"
          ]
        ]
      },
      {
        "ne": "१० सम्मको गुणन तालिका बनाउने",
        "en": "Construct multiplication tables through 10",
        "criteria": [
          [
            "आफैँ १० सम्म",
            "Through 10 independently"
          ],
          [
            "आफैँ ७ वा साथीको सहयोगमा १० सम्म",
            "Through 7 independently or 10 with peer help"
          ],
          [
            "आफैँ ५ वा आंशिक शिक्षक सहयोगमा १० सम्म",
            "Through 5 independently or 10 with partial teacher help"
          ],
          [
            "आफैँ ३ वा पूर्ण शिक्षक सहयोगमा १० सम्म",
            "Through 3 independently or 10 with full teacher help"
          ]
        ]
      },
      {
        "ne": "दुई अङ्कसम्मको सङ्ख्यालाई १० सम्मको भाजकले निःशेष भाग गर्ने",
        "en": "Divide up to two-digit numbers exactly by divisors through 10",
        "criteria": [
          [
            "आफैँ १० सम्मका भाजक",
            "Divisors through 10 independently"
          ],
          [
            "आफैँ ७ वा साथीको सहयोगमा १० सम्म",
            "Through 7 independently or 10 with peer help"
          ],
          [
            "आफैँ ५ वा आंशिक शिक्षक सहयोगमा १० सम्म",
            "Through 5 independently or 10 with partial teacher help"
          ],
          [
            "आफैँ ३ वा पूर्ण शिक्षक सहयोगमा १० सम्म",
            "Through 3 independently or 10 with full teacher help"
          ]
        ]
      }
    ]
  },
  "3:हाम्रो समुदाय": {
    "page": 154,
    "en": "Our community",
    "rows": [
      {
        "ne": "चार अङ्कसम्मका सङ्ख्या बढ्दो वा घट्दो क्रममा पढ्ने र लेख्ने",
        "en": "Read and write up to four-digit numbers in ascending or descending order",
        "criteria": [
          [
            "चार अङ्कसम्म तुलना र क्रम मिलाउने",
            "Compare and order up to four digits"
          ],
          [
            "७००० सम्म आफैँ वा ९९९९ सम्म साथीको सहयोगमा",
            "Through 7,000 independently or 9,999 with peer help"
          ],
          [
            "५००० सम्म आफैँ वा ९९९९ सम्म आंशिक शिक्षक सहयोगमा",
            "Through 5,000 independently or 9,999 with partial teacher help"
          ],
          [
            "३००० सम्म आफैँ वा ९९९९ सम्म पूर्ण शिक्षक सहयोगमा",
            "Through 3,000 independently or 9,999 with full teacher help"
          ]
        ]
      },
      {
        "ne": "स्थानीय सङ्ख्याङ्कमा २० सम्म पढ्ने र लेख्ने",
        "en": "Read and write through 20 in local numerals",
        "criteria": [
          [
            "२० सम्म पढ्ने र लेख्ने",
            "Read and write through 20"
          ],
          [
            "२० सम्म पढ्ने वा लेख्ने अथवा १५ सम्म दुवै",
            "Read or write through 20, or both through 15"
          ],
          [
            "१५ सम्म पढ्ने वा लेख्ने अथवा १० सम्म दुवै",
            "Read or write through 15, or both through 10"
          ],
          [
            "१० सम्म पढ्ने वा लेख्ने अथवा ५ सम्म दुवै",
            "Read or write through 10, or both through 5"
          ]
        ]
      },
      {
        "ne": "आधा, एक चौथाइ, तीन चौथाइ, एक तिहाइ र दुई तिहाइ भिन्नमा लेख्ने",
        "en": "Write the five specified fractions",
        "criteria": [
          [
            "पाँचै भिन्न",
            "All five"
          ],
          [
            "कुनै चार",
            "Any four"
          ],
          [
            "कुनै तीन",
            "Any three"
          ],
          [
            "कुनै एक",
            "Any one"
          ]
        ]
      },
      {
        "ne": "१/२, १/४, ३/४, १/३ र २/३ सामग्रीबाट देखाउने",
        "en": "Model the five specified fractions",
        "criteria": [
          [
            "पाँचै भिन्न",
            "All five"
          ],
          [
            "कुनै चार",
            "Any four"
          ],
          [
            "कुनै तीन",
            "Any three"
          ],
          [
            "कुनै दुई",
            "Any two"
          ]
        ]
      },
      {
        "ne": "चित्रबाट उल्लिखित भिन्नमध्ये दुई तुलना गर्ने",
        "en": "Compare two of the listed fractions using pictures",
        "criteria": [
          [
            "स्वतन्त्र रूपमा",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "मिटर वा सेन्टिमिटरमा लम्बाइ अनुमान, नाप र पुष्टि गर्ने",
        "en": "Estimate, measure and verify lengths in metres or centimetres",
        "criteria": [
          [
            "अनुमान, नाप र पुष्टि",
            "Estimate, measure and verify"
          ],
          [
            "अनुमान र नाप वा नाप र पुष्टि",
            "Estimate and measure or measure and verify"
          ],
          [
            "अनुमान वा नाप",
            "Estimate or measure"
          ],
          [
            "शिक्षकको सहयोगमा तीनै कार्य",
            "All three with teacher help"
          ]
        ]
      }
    ]
  }
});
 // Source-reviewed 2076 Grade 3 forms, printed pp.156–163. Working paraphrases, not verbatim; ambiguous source wording requires final audit.
 Object.assign(cdcLegacyMathRubrics,{
  "3:मेरो सिर्जना": {
    "page": 156,
    "en": "My creation",
    "rows": [
      {
        "ne": "वस्तुको किनारा वा रेखाखण्ड नापेर तोकिएको नापको रेखाखण्ड खिच्ने",
        "en": "Measure an edge or segment and draw a segment of specified length",
        "criteria": [
          [
            "दुवै काम आफैँ",
            "Both independently"
          ],
          [
            "कुनै एक आफैँ वा दुवै साथीको सहयोगमा",
            "Either independently or both with peer help"
          ],
          [
            "दुवै शिक्षकको आंशिक सहयोगमा",
            "Both with partial teacher help"
          ],
          [
            "दुवै शिक्षकको पूर्ण सहयोगमा",
            "Both with full teacher help"
          ]
        ]
      },
      {
        "ne": "वरपरका ठोस वस्तुमा कोण देखाउने",
        "en": "Identify angles in nearby solid objects",
        "criteria": [
          [
            "आफैँ",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "रुलरले कोण खिच्ने, नाम लेख्ने र तुलना गर्ने",
        "en": "Draw, name and compare angles with a ruler",
        "criteria": [
          [
            "तीनै काम",
            "All three tasks"
          ],
          [
            "खिच्ने र नाम लेख्ने वा तुलना गर्ने",
            "Draw and name or compare"
          ],
          [
            "कुनै एक काम",
            "Any one task"
          ],
          [
            "शिक्षकको सहयोगमा तीनै",
            "All with teacher help"
          ]
        ]
      },
      {
        "ne": "समकोण पहिचान गर्ने",
        "en": "Identify right angles",
        "criteria": [
          [
            "आफैँ",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "सिधा किनारा भएको वस्तु र सिसाकलमले त्रिभुज र चतुर्भुज खिच्ने र नाम लेख्ने",
        "en": "Draw and name triangles and quadrilaterals using a straight edge and pencil",
        "criteria": [
          [
            "दुवै खिच्ने र नाम लेख्ने",
            "Draw and name both"
          ],
          [
            "एउटा खिचेर नाम लेख्ने वा दुवै खिच्ने वा दुवैको नाम लेख्ने",
            "Draw and name one, draw both, or name both"
          ],
          [
            "एउटा आकार खिच्ने",
            "Draw one shape"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा खिच्ने वा नाम लेख्ने",
            "Draw or name with full teacher help"
          ]
        ]
      },
      {
        "ne": "आयताकार र वर्गाकार सतह पहिचान गर्ने",
        "en": "Identify rectangular and square surfaces",
        "criteria": [
          [
            "दुवै सतह",
            "Both surfaces"
          ],
          [
            "कुनै एक",
            "Either surface"
          ],
          [
            "साथीको सहयोगमा दुवै",
            "Both with peer help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा दुवै",
            "Both with full teacher help"
          ]
        ]
      }
    ]
  },
  "3:सञ्चार प्रविधि र बजार": {
    "page": 158,
    "en": "Communication technology and market",
    "rows": [
      {
        "ne": "रुपियाँ र पैसाको एकअर्कामा रूपान्तरण गर्ने",
        "en": "Convert rupees and paisa in both directions",
        "criteria": [
          [
            "दुवै रूपान्तरण",
            "Both conversions"
          ],
          [
            "कुनै एक रूपान्तरण",
            "Either conversion"
          ],
          [
            "रुपियाँबाट पैसा",
            "Rupees to paisa"
          ],
          [
            "शिक्षकको सहयोगमा दुवै",
            "Both with teacher help"
          ]
        ]
      },
      {
        "ne": "मुद्रासम्बन्धी जोड र घटाउ गर्ने",
        "en": "Add and subtract amounts of money",
        "criteria": [
          [
            "रूपान्तरण पर्ने र नपर्ने दुवै किसिमका जोड र घटाउ",
            "Add and subtract with and without conversion"
          ],
          [
            "दुवै किसिमका जोड वा घटाउ",
            "Either operation with and without conversion"
          ],
          [
            "रूपान्तरण नपर्ने जोड र घटाउ",
            "Both without conversion"
          ],
          [
            "रूपान्तरण नपर्ने जोड वा घटाउ",
            "Either without conversion"
          ]
        ]
      },
      {
        "ne": "मिटर, सेन्टिमिटर र मिलिमिटरको सम्बन्ध बताउने",
        "en": "Relate metres, centimetres and millimetres",
        "criteria": [
          [
            "आफैँ",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "मिटरलाई सेन्टिमिटर र सेन्टिमिटरलाई मिलिमिटरमा बदल्ने",
        "en": "Convert metres to centimetres and centimetres to millimetres",
        "criteria": [
          [
            "दुवै रूपान्तरण",
            "Both conversions"
          ],
          [
            "कुनै एक",
            "Either conversion"
          ],
          [
            "साथीको सहयोगमा दुवै",
            "Both with peer help"
          ],
          [
            "शिक्षकको सहयोगमा दुवै",
            "Both with teacher help"
          ]
        ]
      },
      {
        "ne": "वस्तुको तौल अनुमान गरी नापबाट पुष्टि गर्ने",
        "en": "Estimate and verify object weight",
        "criteria": [
          [
            "अनुमान, नाप र पुष्टि",
            "Estimate, measure and verify"
          ],
          [
            "अनुमान र नाप वा नाप र पुष्टि",
            "Estimate and measure or measure and verify"
          ],
          [
            "अनुमान वा नाप",
            "Estimate or measure"
          ],
          [
            "शिक्षकको सहयोगमा तीनै",
            "All with teacher help"
          ]
        ]
      },
      {
        "ne": "किलोग्रामलाई ग्राममा रूपान्तरण गर्ने",
        "en": "Convert kilograms to grams",
        "criteria": [
          [
            "आफैँ",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "लिटर र मिलिलिटरको सम्बन्ध बताउने",
        "en": "Relate litres and millilitres",
        "criteria": [
          [
            "आफैँ",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "भाँडाको क्षमता लिटर र मिलिलिटरमा नाप्ने",
        "en": "Measure container capacity in litres and millilitres",
        "criteria": [
          [
            "आफैँ",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "लिटर र मिलिलिटरको जोड र घटाउ गर्ने",
        "en": "Add and subtract litres and millilitres",
        "criteria": [
          [
            "आफैँ",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "सङ्केत प्रयोग गरी चित्रग्राफ बनाउने",
        "en": "Construct a pictograph using symbols",
        "criteria": [
          [
            "आफैँ",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      }
    ]
  },
  "3:सङ्ख्याको ज्ञान": {
    "page": 160,
    "en": "Number concepts",
    "rows": [
      {
        "ne": "देवनागरी पद्धतिमा पाँच अङ्कसम्मका सङ्ख्या स्थानमान तालिकामा देखाउने, स्थानमान भन्ने र लेख्ने",
        "en": "Represent up to five-digit numbers in a Devanagari place-value table and state and write place values",
        "criteria": [
          [
            "तीनै काम",
            "All three tasks"
          ],
          [
            "कुनै दुई",
            "Any two"
          ],
          [
            "कुनै एक",
            "Any one"
          ],
          [
            "स्थानमान तालिका बनाउने",
            "Construct a place-value table"
          ]
        ]
      },
      {
        "ne": "देवनागरी पद्धतिमा १००० सम्मका सङ्ख्या अक्षरमा पढ्ने र लेख्ने",
        "en": "Read and write numbers through 1,000 in Devanagari words",
        "criteria": [
          [
            "१००० सम्म दुवै",
            "Both through 1,000"
          ],
          [
            "१००० सम्म कुनै एक वा ७०० सम्म दुवै",
            "Either through 1,000 or both through 700"
          ],
          [
            "५०० सम्म दुवै",
            "Both through 500"
          ],
          [
            "३०० सम्म दुवै",
            "Both through 300"
          ]
        ]
      },
      {
        "ne": "हिन्दु–अरेबिक पद्धतिमा पाँच अङ्कसम्मका सङ्ख्या स्थानमान तालिकामा देखाउने, स्थानमान भन्ने र लेख्ने",
        "en": "Represent up to five-digit numbers in a Hindu-Arabic place-value table and state and write place values",
        "criteria": [
          [
            "तीनै काम",
            "All three tasks"
          ],
          [
            "कुनै दुई",
            "Any two"
          ],
          [
            "कुनै एक",
            "Any one"
          ],
          [
            "स्थानमान तालिका बनाउने",
            "Construct a place-value table"
          ]
        ]
      },
      {
        "ne": "हिन्दु–अरेबिक पद्धतिमा १००० सम्मका सङ्ख्या अक्षरमा पढ्ने र लेख्ने",
        "en": "Read and write numbers through 1,000 in Hindu-Arabic words",
        "criteria": [
          [
            "१००० सम्म दुवै",
            "Both through 1,000"
          ],
          [
            "१००० सम्म कुनै एक वा ७०० सम्म पढ्ने र लेख्ने",
            "Either through 1,000 or read and write through 700"
          ],
          [
            "५०० सम्म पढ्ने र लेख्ने",
            "Read and write through 500"
          ],
          [
            "३०० सम्म पढ्ने र लेख्ने",
            "Read and write through 300"
          ]
        ]
      },
      {
        "ne": "सङ्ख्याको ढाँचा पहिचान गर्ने",
        "en": "Recognize number patterns",
        "criteria": [
          [
            "आफैँ",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "चार अङ्कसम्मका सङ्ख्या =, >, < सङ्केतले तुलना गर्ने",
        "en": "Compare up to four-digit numbers using equality and inequality signs",
        "criteria": [
          [
            "चार अङ्कसम्म",
            "Up to four digits"
          ],
          [
            "७००० सम्म वा साथीको सहयोगमा ९९९९ सम्म",
            "Through 7,000 or 9,999 with peer help"
          ],
          [
            "५००० सम्म वा शिक्षकको आंशिक सहयोगमा ९९९९ सम्म",
            "Through 5,000 or 9,999 with partial teacher help"
          ],
          [
            "३००० सम्म वा शिक्षकको पूर्ण सहयोगमा ९९९९ सम्म",
            "Through 3,000 or 9,999 with full teacher help"
          ]
        ]
      }
    ]
  },
  "3:गणितका आधारभूत क्रिया": {
    "page": 162,
    "en": "Basic operations",
    "rows": [
      {
        "ne": "योगफल १०००० सम्म हुने चार अङ्कसम्मका सङ्ख्या जोड्ने",
        "en": "Add up to four-digit numbers with sum through 10,000",
        "criteria": [
          [
            "स्थानमान तालिका र सङ्केतले हात लागी नआउने वा तीन स्थानसम्म हात लागी आउने",
            "Place-value table and notation, no carrying or up to three carries"
          ],
          [
            "हात लागी नआउने वा दुई स्थानसम्म",
            "No carrying or up to two carries"
          ],
          [
            "हात लागी नआउने वा एक स्थानसम्म",
            "No carrying or one carry"
          ],
          [
            "हात लागी नआउने",
            "Without carrying"
          ]
        ]
      },
      {
        "ne": "जोड र घटाउबिचको सम्बन्ध पहिचान गर्ने",
        "en": "Identify the relationship between addition and subtraction",
        "criteria": [
          [
            "आफैँ",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "चार अङ्कले बनेका सङ्ख्या घटाउने",
        "en": "Subtract four-digit numbers",
        "criteria": [
          [
            "स्थानमान तालिका र सङ्केतले सापटी नलिने वा तीन स्थानबाट लिने",
            "Use place value and notation, without borrowing or borrowing across three places"
          ],
          [
            "सापटी नलिने वा दुई स्थानबाट लिने",
            "Without borrowing or across two places"
          ],
          [
            "सापटी नलिने वा एक स्थानबाट लिने",
            "Without borrowing or across one place"
          ],
          [
            "सापटी नलिने",
            "Without borrowing"
          ]
        ]
      },
      {
        "ne": "तीन अङ्कसम्मको सङ्ख्यालाई दुई अङ्कसम्मले गुणन गर्ने",
        "en": "Multiply up to three-digit numbers by up to two-digit numbers",
        "criteria": [
          [
            "तीन अङ्क × दुई अङ्क",
            "Three digits × two digits"
          ],
          [
            "दुई अङ्क × दुई अङ्क",
            "Two digits × two digits"
          ],
          [
            "तीन अङ्क × एक अङ्क",
            "Three digits × one digit"
          ],
          [
            "दुई अङ्क × एक अङ्क",
            "Two digits × one digit"
          ]
        ]
      },
      {
        "ne": "तीन अङ्कसम्मको सङ्ख्यालाई १० सम्मको सङ्ख्याले भाग गर्ने",
        "en": "Divide up to three-digit numbers by divisors up to 10",
        "criteria": [
          [
            "तीन अङ्क, शेष रहने र नरहने",
            "Three digits, with and without remainder"
          ],
          [
            "दुई अङ्क, शेष रहने र नरहने",
            "Two digits, with and without remainder"
          ],
          [
            "तीन अङ्क, शेष नरहने",
            "Three digits without remainder"
          ],
          [
            "दुई अङ्क, शेष नरहने",
            "Two digits without remainder"
          ]
        ]
      }
    ]
  }
});
 // CDC 2076 Annex 3(b), printed pages 136–146; concise bilingual working paraphrases, pending wording audit.
 Object.assign(cdcLegacyMathRubrics,{
  "1:म र मेरो परिवार": {
    "page": 136,
    "en": "Me and my family",
    "rows": [
      {
        "ne": "स्थानका आधारमा भित्र–बाहिर, अगाडि–पछाडि, तल–माथि, दायाँ–बायाँ–बिच, नजिक–टाढा छुट्याउने",
        "en": "Distinguish spatial positions and relationships",
        "criteria": [
          [
            "सबै स्थानसम्बन्ध",
            "All relationships"
          ],
          [
            "कुनै तीन स्थानसम्बन्ध",
            "Any three relationships"
          ],
          [
            "कुनै दुई स्थानसम्बन्ध",
            "Any two relationships"
          ],
          [
            "कुनै एक स्थानसम्बन्ध",
            "Any one relationship"
          ]
        ]
      },
      {
        "ne": "देवनागरी पद्धतिमा १० सम्म गन्ने, पढ्ने, लेख्ने र तुलना गर्ने",
        "en": "Count, read, write and compare through 10 in Devanagari",
        "criteria": [
          [
            "चारै कार्य",
            "All four tasks"
          ],
          [
            "कुनै तीन",
            "Any three"
          ],
          [
            "कुनै दुई",
            "Any two"
          ],
          [
            "कुनै एक",
            "Any one"
          ]
        ]
      },
      {
        "ne": "देवनागरी पद्धतिमा ११–२० गन्ने, पढ्ने, लेख्ने र तुलना गर्ने",
        "en": "Count, read, write and compare 11–20 in Devanagari",
        "criteria": [
          [
            "चारै कार्य",
            "All four tasks"
          ],
          [
            "कुनै तीन",
            "Any three"
          ],
          [
            "कुनै दुई",
            "Any two"
          ],
          [
            "कुनै एक",
            "Any one"
          ]
        ]
      },
      {
        "ne": "हिन्दु–अरेबिक पद्धतिमा २० सम्म गन्ने, पढ्ने, लेख्ने र तुलना गर्ने",
        "en": "Count, read, write and compare through 20 in Hindu-Arabic",
        "criteria": [
          [
            "चारै कार्य",
            "All four tasks"
          ],
          [
            "कुनै तीन",
            "Any three"
          ],
          [
            "कुनै दुई",
            "Any two"
          ],
          [
            "कुनै एक",
            "Any one"
          ]
        ]
      }
    ]
  },
  "1:मेरो दैनिक जीवन": {
    "page": 138,
    "en": "My daily life",
    "rows": [
      {
        "ne": "दैनिक काम कुन समयमा गरिन्छ बताउने",
        "en": "Tell when daily activities take place",
        "criteria": [
          [
            "4 वटा सही",
            "4 correct"
          ],
          [
            "3 वटा सही",
            "3 correct"
          ],
          [
            "2 वटा सही",
            "2 correct"
          ],
          [
            "1 वटा सही",
            "1 correct"
          ]
        ]
      },
      {
        "ne": "हप्ताका दिन भन्ने र लेख्ने",
        "en": "Say and write the days of the week",
        "criteria": [
          [
            "क्रम मिलाएर दुवै",
            "Say and write in order"
          ],
          [
            "क्रम मिलाएर कुनै एक",
            "Either in order"
          ],
          [
            "क्रम नमिलाई भन्ने वा लेख्ने",
            "Say or write out of order"
          ],
          [
            "क्रम नमिलाई भन्ने",
            "Say out of order"
          ]
        ]
      }
    ]
  },
  "1:हाम्रो समुदाय": {
    "page": 139,
    "en": "Our community",
    "rows": [
      {
        "ne": "देवनागरी पद्धतिमा २१–१०० गन्ने, पढ्ने, लेख्ने र तुलना गर्ने",
        "en": "Count, read, write and compare 21–100 in Devanagari",
        "criteria": [
          [
            "चारै कार्य",
            "All four tasks"
          ],
          [
            "कुनै तीन",
            "Any three"
          ],
          [
            "कुनै दुई",
            "Any two"
          ],
          [
            "कुनै एक",
            "Any one"
          ]
        ]
      },
      {
        "ne": "देवनागरीमा १ देखि २० सम्म अक्षरमा पढ्ने र लेख्ने",
        "en": "Read and write 1–20 in Devanagari words",
        "criteria": [
          [
            "२० सम्म पढ्ने र लेख्ने",
            "Read and write through 20"
          ],
          [
            "२० सम्म पढ्ने वा लेख्ने, वा १५ सम्म दुवै",
            "Either through 20 or both through 15"
          ],
          [
            "१५ सम्म पढ्ने वा लेख्ने, वा १० सम्म दुवै",
            "Either through 15 or both through 10"
          ],
          [
            "१० सम्म पढ्ने वा लेख्ने, वा ५ सम्म दुवै",
            "Either through 10 or both through 5"
          ]
        ]
      },
      {
        "ne": "हिन्दु–अरेबिक पद्धतिमा २१–१०० गन्ने, पढ्ने, लेख्ने र तुलना गर्ने",
        "en": "Count, read, write and compare 21–100 in Hindu-Arabic",
        "criteria": [
          [
            "चारै कार्य",
            "All four tasks"
          ],
          [
            "कुनै तीन",
            "Any three"
          ],
          [
            "कुनै दुई",
            "Any two"
          ],
          [
            "कुनै एक",
            "Any one"
          ]
        ]
      },
      {
        "ne": "हिन्दु–अरेबिक पद्धतिमा १ देखि २० सम्म अक्षरमा पढ्ने र लेख्ने",
        "en": "Read and write 1–20 in Hindu-Arabic words",
        "criteria": [
          [
            "२० सम्म पढ्ने र लेख्ने",
            "Read and write through 20"
          ],
          [
            "२० सम्म पढ्ने वा लेख्ने, वा १५ सम्म दुवै",
            "Either through 20 or both through 15"
          ],
          [
            "१५ सम्म पढ्ने वा लेख्ने, वा १० सम्म दुवै",
            "Either through 15 or both through 10"
          ],
          [
            "१० सम्म पढ्ने वा लेख्ने, वा ५ सम्म दुवै",
            "Either through 10 or both through 5"
          ]
        ]
      },
      {
        "ne": "ठोस वस्तुबाट २० सम्मका सङ्ख्या जोर र बिजोरमा वर्गीकरण गर्ने",
        "en": "Classify numbers through 20 as even or odd with objects",
        "criteria": [
          [
            "20 वटा सही",
            "20 correct"
          ],
          [
            "15 वटा सही",
            "15 correct"
          ],
          [
            "10 वटा सही",
            "10 correct"
          ],
          [
            "5 वटा सही",
            "5 correct"
          ]
        ]
      },
      {
        "ne": "योगफल १० सम्म आउने गरी दुई सङ्ख्या जोड्ने",
        "en": "Add two numbers with sum up to 10",
        "criteria": [
          [
            "सामग्री, चित्र र सङ्केतबाट",
            "Objects, pictures and notation"
          ],
          [
            "सामग्री वा चित्र, र सङ्केतबाट",
            "Objects or pictures, and notation"
          ],
          [
            "सामग्री र चित्रबाट",
            "Objects and pictures"
          ],
          [
            "सामग्रीबाट",
            "Objects"
          ]
        ]
      },
      {
        "ne": "योगफल २० सम्म आउने गरी बढीमा तीन सङ्ख्या जोड्ने",
        "en": "Add up to three numbers with sum up to 20",
        "criteria": [
          [
            "सामग्री, चित्र र सङ्केतबाट",
            "Objects, pictures and notation"
          ],
          [
            "सामग्री वा चित्र, र सङ्केतबाट",
            "Objects or pictures, and notation"
          ],
          [
            "सामग्री र चित्रबाट",
            "Objects and pictures"
          ],
          [
            "सामग्रीबाट दुई सङ्ख्या जोड्ने",
            "Add two numbers using objects"
          ]
        ]
      },
      {
        "ne": "अप्रामाणिक नापले वस्तु नापेर अग्लो–होचो र लामो–छोटो छुट्याउने",
        "en": "Measure using informal units and compare height and length",
        "criteria": [
          [
            "आफैँ नाप्ने र तुलना गर्ने",
            "Measure and compare independently"
          ],
          [
            "नाप्ने र सहयोगमा तुलना गर्ने",
            "Measure and compare with help"
          ],
          [
            "नाप्ने",
            "Measure"
          ],
          [
            "अप्रामाणिक नापबारे बताउने",
            "Describe informal units"
          ]
        ]
      }
    ]
  },
  "1:हाम्रो विद्यालय": {
    "page": 141,
    "en": "Our school",
    "rows": [
      {
        "ne": "पहिलोदेखि दसौँसम्मको स्थान पहिचान गर्ने",
        "en": "Identify first through tenth positions",
        "criteria": [
          [
            "10 वटा सही",
            "10 correct"
          ],
          [
            "8 वटा सही",
            "8 correct"
          ],
          [
            "5 वटा सही",
            "5 correct"
          ],
          [
            "3 वटा सही",
            "3 correct"
          ]
        ]
      },
      {
        "ne": "हात नलिई योगफल १०० सम्म हुने दुई सङ्ख्या जोड्ने",
        "en": "Add two numbers to 100 without carrying",
        "criteria": [
          [
            "सामग्री, चित्र र सङ्केतबाट",
            "Objects, pictures and notation"
          ],
          [
            "सामग्री वा चित्र, र सङ्केतबाट",
            "Objects or pictures, and notation"
          ],
          [
            "सामग्री र चित्रबाट",
            "Objects and pictures"
          ],
          [
            "सामग्रीबाट",
            "Objects"
          ]
        ]
      },
      {
        "ne": "ठोस वस्तुबाट १० सम्मका सङ्ख्या घटाउने",
        "en": "Subtract numbers through 10 using objects",
        "criteria": [
          [
            "स्वतन्त्र रूपमा",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "ठोस वस्तुबाट २० सम्मका सङ्ख्या घटाउने",
        "en": "Subtract numbers through 20 using objects",
        "criteria": [
          [
            "स्वतन्त्र रूपमा",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "सापटी नलिई दुई अङ्कसम्मका सङ्ख्या घटाउने",
        "en": "Subtract up to two-digit numbers without borrowing",
        "criteria": [
          [
            "स्वतन्त्र रूपमा",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      }
    ]
  },
  "1:मेरो सिर्जना": {
    "page": 142,
    "en": "My creation",
    "rows": [
      {
        "ne": "सिधा र वक्र रेखा चिन्ने, ट्रेस गर्ने र चित्र कोर्ने",
        "en": "Identify straight and curved lines, trace and draw",
        "criteria": [
          [
            "चारै कार्य",
            "All four tasks"
          ],
          [
            "कुनै तीन",
            "Any three"
          ],
          [
            "कुनै दुई",
            "Any two"
          ],
          [
            "कुनै एक",
            "Any one"
          ]
        ]
      },
      {
        "ne": "वरपरका वस्तुमा त्रिभुज, चतुर्भुज र वृत्त चिन्ने",
        "en": "Recognize triangles, quadrilaterals and circles in nearby objects",
        "criteria": [
          [
            "तीनै आकार छुट्याउने",
            "Distinguish all three"
          ],
          [
            "कुनै दुई",
            "Any two"
          ],
          [
            "कुनै एक",
            "Any one"
          ],
          [
            "आकार भएको बुझ्ने तर छुट्याउन नसक्ने",
            "Recognize shapes exist but cannot distinguish them"
          ]
        ]
      }
    ]
  },
  "1:सञ्चार प्रविधि र बजार": {
    "page": 143,
    "en": "Communication technology and market",
    "rows": [
      {
        "ne": "चलनचल्तीका रु. १०० सम्मका नेपाली सिक्का र नोट चिन्ने",
        "en": "Recognize Nepalese coins and notes through Rs 100",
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
      },
      {
        "ne": "चित्रग्राफबाट सूचना लिने र दिने",
        "en": "Read and communicate pictograph information",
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
    ]
  },
  "2:म र मेरो परिवार": {
    "page": 144,
    "en": "Me and my family",
    "rows": [
      {
        "ne": "समान प्रकृतिका भाँडाको क्षमता अवलोकनबाट तुलना गर्ने",
        "en": "Compare capacities of similar containers by observation",
        "criteria": [
          [
            "स्वतन्त्र रूपमा",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "भाँडाको क्षमता अनुमान गरी अप्रामाणिक नापबाट पुष्टि गर्ने",
        "en": "Estimate capacity and verify using informal units",
        "criteria": [
          [
            "अनुमान, नाप र पुष्टि",
            "Estimate, measure and verify"
          ],
          [
            "अनुमान र नाप वा नाप र पुष्टि",
            "Estimate and measure or measure and verify"
          ],
          [
            "अनुमान वा नाप",
            "Estimate or measure"
          ],
          [
            "शिक्षकको सहयोगमा तीनै",
            "All three with teacher help"
          ]
        ]
      }
    ]
  },
  "2:मेरो दैनिक जीवन": {
    "page": 145,
    "en": "My daily life",
    "rows": [
      {
        "ne": "घडी हेरेर घण्टा र मिनेटमा समय भन्ने र लेख्ने",
        "en": "Tell and write time in hours and minutes",
        "criteria": [
          [
            "स्वतन्त्र रूपमा",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "क्यालेन्डरबाट साल, महिना, गते र बार भन्ने र लेख्ने",
        "en": "Read and write year, month, date and weekday from a calendar",
        "criteria": [
          [
            "स्वतन्त्र रूपमा",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      }
    ]
  },
  "2:हाम्रो समुदाय": {
    "page": 146,
    "en": "Our community",
    "rows": [
      {
        "ne": "तीन अङ्कसम्मका जोर र बिजोर सङ्ख्या पहिचान गर्ने",
        "en": "Identify even and odd numbers of up to three digits",
        "criteria": [
          [
            "तीन अङ्कसम्म",
            "Up to three digits"
          ],
          [
            "७०० सम्म आफैँ वा साथीको सहयोगमा तीन अङ्कसम्म",
            "Through 700 independently or three digits with peer help"
          ],
          [
            "५०० सम्म आफैँ वा आंशिक शिक्षक सहयोगमा तीन अङ्कसम्म",
            "Through 500 independently or three digits with partial teacher help"
          ],
          [
            "१०० सम्म आफैँ वा पूर्ण शिक्षक सहयोगमा तीन अङ्कसम्म",
            "Through 100 independently or three digits with full teacher help"
          ]
        ]
      },
      {
        "ne": "तीन अङ्कसम्मका सङ्ख्या तुलना गरी बढ्दो वा घट्दो क्रममा पढ्ने र लेख्ने",
        "en": "Compare and order up to three-digit numbers",
        "criteria": [
          [
            "तीन अङ्कसम्म",
            "Up to three digits"
          ],
          [
            "७०० सम्म आफैँ वा साथीको सहयोगमा तीन अङ्कसम्म",
            "Through 700 independently or three digits with peer help"
          ],
          [
            "५०० सम्म आफैँ वा आंशिक शिक्षक सहयोगमा तीन अङ्कसम्म",
            "Through 500 independently or three digits with partial teacher help"
          ],
          [
            "१०० सम्म आफैँ वा पूर्ण शिक्षक सहयोगमा तीन अङ्कसम्म",
            "Through 100 independently or three digits with full teacher help"
          ]
        ]
      },
      {
        "ne": "किलोग्राम र ग्रामबीचको सम्बन्ध बताउने",
        "en": "Relate kilograms and grams",
        "criteria": [
          [
            "स्वतन्त्र रूपमा",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      },
      {
        "ne": "१०० ग्रामदेखि १ किलोग्रामसम्मका ढकबाट वस्तुको तौल लिने",
        "en": "Weigh objects using standard weights from 100 g to 1 kg",
        "criteria": [
          [
            "स्वतन्त्र रूपमा",
            "Independently"
          ],
          [
            "साथीको सहयोगमा",
            "With peer help"
          ],
          [
            "शिक्षकको आंशिक सहयोगमा",
            "With partial teacher help"
          ],
          [
            "शिक्षकको पूर्ण सहयोगमा",
            "With full teacher help"
          ]
        ]
      }
    ]
  }
});
 const cdcRevisedMathForms={
 '1:म र मेरो परिवार':{page:202,rows:[
 ['स्थानगत अवधारणा','वस्तुको सापेक्ष स्थान छुट्याउने','Distinguish relative positions'],
 ['रेखा','सिधा र बक्र रेखा चिन्ने र कोर्ने','Identify and draw straight and curved lines'],
 ['आकार','त्रिभुज, चतुर्भुज र वृत्त चिन्ने','Identify triangles, quadrilaterals and circles'],
 ['२० सम्मका सङ्ख्या','दुवै अङ्क पद्धतिमा २० सम्म गन्ने, पढ्ने, लेख्ने र तुलना गर्ने','Count, read, write and compare up to 20 in both numeral systems']]},
 '1:मेरो दैनिक जीवन':{page:203,rows:[
 ['दैनिक कामको समय','दैनिक काम कुन समयमा गरिन्छ बताउने','Tell when daily activities take place'],
 ['हप्ताका दिन','हप्ताका दिन भन्ने र लेख्ने','Say and write the days of the week']]},
 '2:म र मेरो परिवार':{page:207,rows:[
 ['ज्यामितीय आकार','ठोस वस्तुबाट त्रिभुज र चतुर्भुज बनाउने','Build triangles and quadrilaterals using objects'],
 ['ज्यामितीय आकार','त्रिभुज, चतुर्भुज र वृत्तको खाका उतार्ने','Trace triangles, quadrilaterals and circles'],
 ['भुजा र कुना','भुजा र कुनाबाट त्रिभुज र चतुर्भुज बुझ्ने','Distinguish triangles and quadrilaterals by sides and corners'],
 ['भाँडाको क्षमता','उस्तै भाँडाको क्षमता तुलना गर्ने','Compare capacities of similar containers'],
 ['क्षमता','अमानक नापबाट क्षमता अनुमान जाँच्ने','Estimate capacity and verify with informal measures']]},
 '2:मेरो दैनिक जीवन':{page:208,rows:[
 ['घण्टा र मिनेट','घडी हेरेर घण्टा र मिनेटमा समय भन्ने र लेख्ने','Tell and write time in hours and minutes'],
 ['मिति','पात्रोबाट साल, महिना, गते र बार भन्ने र लेख्ने','Read and write a date from a calendar']]},
 '3:म र मेरो परिवार':{page:214,rows:[
 ['रेखाखण्ड','किनारा नाप्ने र तोकिएको लम्बाइको रेखाखण्ड कोर्ने','Measure an edge and draw a given line segment'],
 ['कोण','वरपरका ठोस वस्तुमा कोण देखाउने','Identify angles in solid objects'],
 ['कोणको रचना','रुलरले कोण कोर्ने, नाम दिने र तुलना गर्ने','Draw, name and compare angles with a ruler'],
 ['समकोण','समकोण पहिचान गर्ने','Identify right angles'],
 ['ज्यामितीय आकार','त्रिभुज र चतुर्भुज कोर्ने र नाम लेख्ने','Draw and name triangles and quadrilaterals'],
 ['आयत र वर्ग','आयताकार तथा वर्गाकार सतह चिन्ने','Identify rectangular and square surfaces']]},
 '3:मेरो दैनिक जीवन':{page:215,rows:cdcPrimaryDailyLifeRubrics.map((r,i)=>[['घडीअनुसार समय','समयका एकाइको सम्बन्ध','काममा लागेको समय'][i],r.ne,r.en])}
 };
 // Remaining printed forms, pp. 204–206, 209–213 and 216–220.
 Object.assign(cdcRevisedMathForms,{
  "1:हाम्रो समुदाय": {
    "page": 204,
    "rows": [
      [
        "२० सम्म अक्षरमा",
        "दुवै अङ्क पद्धतिमा १–२० अक्षरमा पढ्ने र लेख्ने",
        "Read and write 1–20 in words in both numeral systems"
      ],
      [
        "जोर र बिजोर",
        "वस्तुबाट २० सम्मका सङ्ख्या जोर र बिजोरमा वर्गीकरण गर्ने",
        "Sort numbers through 20 into even and odd using objects"
      ],
      [
        "जोड",
        "योगफल २० सम्म हुने तीनवटासम्म सङ्ख्या जोड्ने",
        "Add up to three numbers with total at most 20"
      ],
      [
        "२१–१००",
        "दुवै अङ्क पद्धतिमा २१–१०० गन्ने, पढ्ने, लेख्ने र तुलना गर्ने",
        "Count, read, write and compare 21–100 in both numeral systems"
      ],
      [
        "लम्बाइ",
        "अमानक नापबाट वस्तु नापेर अग्लो–होचो र लामो–छोटो छुट्याउने",
        "Measure using informal units and compare height and length"
      ]
    ]
  },
  "1:मेरो विद्यालय": {
    "page": 205,
    "rows": [
      [
        "क्रमात्मक सङ्ख्या",
        "पहिलोदेखि दसौँसम्म स्थान पहिचान गर्ने",
        "Identify first through tenth positions"
      ],
      [
        "जोड",
        "हात नलिई योगफल १०० सम्म हुने दुई सङ्ख्या जोड्ने",
        "Add two numbers up to 100 without carrying"
      ],
      [
        "घटाउ",
        "ठोस वस्तुको प्रयोगबाट २० सम्मका सङ्ख्या घटाउने",
        "Subtract numbers up to 20 using objects"
      ],
      [
        "दुई अङ्कको घटाउ",
        "सापटी नलिई दुई अङ्कसम्मका सङ्ख्या घटाउने",
        "Subtract up to two-digit numbers without borrowing"
      ]
    ]
  },
  "1:सञ्चार प्रविधि र बजार": {
    "page": 206,
    "rows": [
      [
        "सिक्का र नोट",
        "चलनचल्तीका रु. १०० सम्मका नेपाली सिक्का र नोट चिन्ने",
        "Recognize Nepalese coins and notes up to Rs 100"
      ],
      [
        "चित्रग्राफ",
        "चित्रग्राफबाट सूचना लिने र दिने",
        "Read and communicate information using pictographs"
      ]
    ]
  },
  "2:सङ्ख्याको ज्ञान": {
    "page": 209,
    "rows": [
      [
        "१००० सम्मका सङ्ख्या",
        "दुवै अङ्क पद्धतिमा १००० सम्मका सङ्ख्या स्थानमान तालिकामा देखाउने, पढ्ने र लेख्ने",
        "Represent, read and write numbers to 1,000 using place value in both scripts"
      ],
      [
        "१०० सम्म अक्षरमा",
        "दुवै अङ्क पद्धतिअनुसार १०० सम्मका सङ्ख्या अक्षरमा पढ्ने र लेख्ने",
        "Read and write numbers to 100 in words in both systems"
      ]
    ]
  },
  "2:हाम्रो समुदाय": {
    "page": 210,
    "rows": [
      [
        "बढ्दो र घट्दो क्रम",
        "तीन अङ्कसम्मका सङ्ख्या तुलना गरी बढ्दो वा घट्दो क्रममा पढ्ने र लेख्ने",
        "Compare and order up to three-digit numbers"
      ],
      [
        "जोर र बिजोर",
        "तीन अङ्कसम्मका जोर र बिजोर सङ्ख्या चिन्ने",
        "Identify even and odd numbers up to three digits"
      ],
      [
        "तौल",
        "१०० ग्रामदेखि १ किलोग्रामसम्मको मानक ढकबाट वस्तु तौलने",
        "Weigh objects using standard weights from 100 g to 1 kg"
      ],
      [
        "तौलका एकाइ",
        "किलोग्राम र ग्रामबीचको सम्बन्ध बताउने",
        "Explain the relationship between kilograms and grams"
      ]
    ]
  },
  "2:मेरो विद्यालय": {
    "page": 211,
    "rows": [
      [
        "मानक लम्बाइ",
        "मानक एकाइ चिन्ने र रुलरबाट सेन्टिमिटर तथा मिलिमिटरमा नाप पढ्ने",
        "Recognize standard units and read cm and mm on a ruler"
      ],
      [
        "लम्बाइ अनुमान",
        "वस्तुको लम्बाइ सेन्टिमिटरमा अनुमान, नाप र पुष्टि गर्ने",
        "Estimate and check lengths in centimetres"
      ],
      [
        "क्षेत्रफल",
        "समान प्रकृतिका दुई सतहको क्षेत्रफल अवलोकनबाट तुलना गर्ने",
        "Compare areas of two similar surfaces by observation"
      ],
      [
        "गुणन",
        "दोहोरिने जोडको रूपमा गुणन व्यक्त गर्ने",
        "Express multiplication as repeated addition"
      ],
      [
        "भिन्न",
        "सिङ्गो, आधा र एक चौथाइका आधारमा वस्तु तुलना गर्ने",
        "Compare objects as whole, half and quarter"
      ]
    ]
  },
  "2:सञ्चार प्रविधि र बजार": {
    "page": 212,
    "rows": [
      [
        "तालिका",
        "दिइएको तालिकाबाट जानकारी लिने र दिने",
        "Read and communicate data from a table"
      ],
      [
        "चित्रग्राफ र तालिका",
        "चित्रग्राफका सदस्य गनेर तालिकामा प्रस्तुत गर्ने",
        "Count pictograph entries and display them in a table"
      ],
      [
        "सिक्का र नोट",
        "रु. १००० सम्मका सिक्का तथा नोट चिन्ने",
        "Recognize coins and notes up to Rs 1,000"
      ],
      [
        "मुद्रा",
        "रूपान्तरण नगरी रकम जोड्ने र घटाउने",
        "Add and subtract money without conversion"
      ]
    ]
  },
  "2:गणितका आधारभूत क्रिया": {
    "page": 213,
    "rows": [
      [
        "जोड",
        "योगफल १००० सम्म हुने तीन अङ्कसम्मका सङ्ख्या जोड्ने",
        "Add up to three-digit numbers with sum at most 1,000"
      ],
      [
        "घटाउ",
        "तीन अङ्कसम्मको सङ्ख्या घटाउने",
        "Subtract numbers of up to three digits"
      ],
      [
        "गुणन",
        "१० सम्मको गुणन तालिका निर्माण गर्ने",
        "Construct multiplication tables through 10"
      ],
      [
        "भाग",
        "गुणन तालिकाको आधारमा दुई अङ्कसम्मको सङ्ख्यालाई १० सम्मको भाजकले निःशेष भाग गर्ने",
        "Use multiplication tables for exact division of up to two-digit numbers by divisors through 10"
      ]
    ]
  },
  "3:सङ्ख्याको ज्ञान": {
    "page": 216,
    "rows": [
      [
        "पाँच अङ्कसम्म",
        "दुवै अङ्क पद्धतिमा पाँच अङ्कसम्मका सङ्ख्या स्थानमान तालिकामा देखाउने, पढ्ने र लेख्ने",
        "Represent, read and write up to five-digit numbers using place value in both scripts"
      ],
      [
        "१००० सम्म अक्षरमा",
        "दुवै पद्धतिमा १००० सम्मका सङ्ख्या अक्षरमा पढ्ने र लेख्ने",
        "Read and write numbers to 1,000 in words in both systems"
      ],
      [
        "तुलना",
        "चार अङ्कसम्मका सङ्ख्या =, > र < सङ्केतले तुलना गर्ने",
        "Compare up to four-digit numbers using equality and inequality signs"
      ],
      [
        "ढाँचा",
        "सङ्ख्याको ढाँचा पहिचान गर्ने",
        "Recognize number patterns"
      ]
    ]
  },
  "3:हाम्रो समुदाय": {
    "page": 217,
    "rows": [
      [
        "बढ्दो र घट्दो क्रम",
        "चार अङ्कसम्मका सङ्ख्या बढ्दो वा घट्दो क्रममा पढ्ने र लेख्ने",
        "Read and write up to four-digit numbers in ascending or descending order"
      ],
      [
        "स्थानीय सङ्ख्याङ्क",
        "स्थानीय सङ्ख्याङ्कमा २० सम्म पढ्ने र लेख्ने",
        "Read and write through 20 in local notation"
      ],
      [
        "लम्बाइ",
        "मिटर वा सेन्टिमिटरमा वस्तुको लम्बाइ अनुमान, नाप र पुष्टि गर्ने",
        "Estimate and verify lengths in metres or centimetres"
      ]
    ]
  },
  "3:मेरो विद्यालय": {
    "page": 218,
    "rows": [
      [
        "भिन्न लेखन",
        "आधा, एक चौथाइ, तीन चौथाइ, एक तिहाइ र दुई तिहाइ भिन्नमा लेख्ने",
        "Write halves, quarters, three quarters, thirds and two thirds as fractions"
      ],
      [
        "भिन्न प्रदर्शन",
        "१/२, १/४, ३/४, १/३ र २/३ सामग्रीबाट देखाउने",
        "Model the five specified fractions using materials"
      ],
      [
        "भिन्न तुलना",
        "चित्रबाट उल्लिखित भिन्नमध्ये दुई तुलना गर्ने",
        "Compare two of the listed fractions using pictures"
      ],
      [
        "क्षेत्रफल",
        "वर्ग कोठा गनेर वर्गाकार वा आयताकार सतहको क्षेत्रफल निकाल्ने",
        "Find square or rectangular area by counting unit squares"
      ]
    ]
  },
  "3:गणितका आधारभूत क्रिया": {
    "page": 219,
    "rows": [
      [
        "जोड",
        "योगफल १०००० सम्म हुने चार अङ्कसम्मका सङ्ख्या जोड्ने",
        "Add up to four-digit numbers with sum at most 10,000"
      ],
      [
        "जोड र घटाउ",
        "जोड र घटाउको सम्बन्ध चिन्ने",
        "Identify the relationship between addition and subtraction"
      ],
      [
        "घटाउ",
        "चार अङ्कसम्मका सङ्ख्या घटाउने",
        "Subtract up to four-digit numbers"
      ],
      [
        "गुणन",
        "तीन अङ्कसम्मको सङ्ख्यालाई दुई अङ्कसम्मको सङ्ख्याले गुणन गर्ने",
        "Multiply up to three-digit by up to two-digit numbers"
      ],
      [
        "भाग",
        "तीन अङ्कसम्मको सङ्ख्यालाई १० सम्मको सङ्ख्याले भाग गर्ने",
        "Divide up to three-digit numbers by divisors through 10"
      ]
    ]
  },
  "3:सञ्चार प्रविधि र बजार": {
    "page": 220,
    "rows": [
      [
        "मुद्रा",
        "मुद्रासम्बन्धी जोड र घटाउ गर्ने",
        "Add and subtract amounts of money"
      ],
      [
        "क्षमताका एकाइ",
        "लिटर र मिलिलिटरको सम्बन्ध बताउने",
        "Explain the relationship between litres and millilitres"
      ],
      [
        "क्षमता नाप",
        "भाँडाको क्षमता लिटर र मिलिलिटरमा नाप्ने",
        "Measure container capacity in litres and millilitres"
      ],
      [
        "क्षमताको जोड र घटाउ",
        "लिटर र मिलिलिटरसम्बन्धी जोड र घटाउ गर्ने",
        "Add and subtract litres and millilitres"
      ],
      [
        "लम्बाइका एकाइ",
        "मिटर, सेन्टिमिटर र मिलिमिटरको सम्बन्ध बताउने",
        "Relate metres, centimetres and millimetres"
      ],
      [
        "तौल",
        "वस्तुको तौल अनुमान गरी नापबाट पुष्टि गर्ने",
        "Estimate and verify object weights"
      ],
      [
        "चित्रग्राफ",
        "चित्रग्राफ बनाउने",
        "Construct a pictograph"
      ]
    ]
  }
});
 const revisedMathThemes=[["1","हाम्रो समुदाय","Our community"],["1","मेरो विद्यालय","My school"],["1","सञ्चार प्रविधि र बजार","Communication technology and market"],["2","सङ्ख्याको ज्ञान","Number concepts"],["2","हाम्रो समुदाय","Our community"],["2","मेरो विद्यालय","My school"],["2","सञ्चार प्रविधि र बजार","Communication technology and market"],["2","गणितका आधारभूत क्रिया","Basic operations"],["3","सङ्ख्याको ज्ञान","Number concepts"],["3","हाम्रो समुदाय","Our community"],["3","मेरो विद्यालय","My school"],["3","गणितका आधारभूत क्रिया","Basic operations"],["3","सञ्चार प्रविधि र बजार","Communication technology and market"]];
 function revisedMathRows(grade){
   return Object.entries(cdcRevisedMathForms).filter(([key])=>key.startsWith(grade+':'))
     .flatMap(([key,form])=>form.rows.map(([,ne,en])=>[key.slice(2),ne,en]));
 }
// CDC 2076 Nepali, printed pp.103–113. One rating per outcome;
// multiple instruments belong in one cell. Keep established observation keys.
// Community/school vowel coverage differs from the old catalogue; review only.
const cdcPrimaryNepaliTools=[
 ['श्रुतिकथन तथा श्रुतिवर्णन','संवाद, हाउभाउ र कथन अवलोकन, छलफल, प्रश्नोत्तर'],
 ['शब्दभण्डार','शब्दसूची, अर्थबोध र प्रयोग'],
 ['पुनरुत्पादन','ढाँचा लेखन, रङ भर्ने'],
 ['सङ्केतन र विसङ्केतन','श्रवण र उच्चारण'],
 ['सङ्केतन, विसङ्केतन र शब्दभण्डार','उच्चारण, परियोजना'],
 ['सङ्केतन र विसङ्केतन','लिपि सङ्केत'],
 ['सङ्केतन र विसङ्केतन','शब्द निर्माण'],
 ['सङ्केतन र विसङ्केतन','श्रवण अवलोकन'],
 ['पठनबोध','छलफल, प्रश्नोत्तर र वर्णन'],
 ['चिह्न, काल र सङ्गति','मौखिक प्रयोग'],
 ['पठनबोध','सूचना प्रयोग, छलफल, प्रश्नोत्तर र तुलना'],
 ['दृश्यबोध','चित्र तथा श्रव्यदृश्य सामग्री'],
 ['चिह्न, काल र सङ्गति','मौखिक प्रयोग'],
 ['सङ्केतन, विसङ्केतन, पठन र वर्ण विश्लेषण','श्रवण, उच्चारण, सस्वर पठन, लिखित कार्य'],
 ['पठन, पुनरुत्पादन र लेखन अभ्यास','प्रवाहयुक्त पठन, पाठसामग्री, अनुलेखन, श्रुतिलेखन र प्रश्नोत्तर'],
 ['सङ्केतन र विसङ्केतन','श्रवण अवलोकन तथा उच्चारण']
];
const cdcPrimaryNepaliExtended=[0,1,2,3,13,4,5,6,7,8,9,10,11,12];
const cdcPrimaryNepaliOrder=[0,1,2,3,13,4,5,6,7,8,9,10,11,12];
const cdcPrimaryNepaliFullOrder=[0,1,2,3,13,4,5,6,7,8,9,10,11,14,12];
const cdcPrimaryNepaliFullIndices=[0,1,2,3,13,4,5,6,7,8,9,10,11,14,12];
const cdcPrimaryNepaliForms={
 'म र मेरो परिवार':{page:103,indices:[0,1,2,4,8,10,11,12],editable:true},
 'मेरो दैनिक जीवन':{page:104,indices:[0,1,2,3,4,5,6,7,8,10,11,12],editable:true},
 'हाम्रो समुदाय':{page:105,indices:[0,1,2,3,4,5,6,7,8,9,10,11,12],vowels:'उ, ऊ, ऋ र ए स्वर वर्ण चिन्ने र उच्चारण गर्ने',editable:true},
 'हाम्रो विद्यालय':{page:106,displayTitle:'मेरो विद्यालय',indices:[0,1,2,3,4,5,6,7,8,9,10,11,12],vowels:'ऐ, ओ, औ, अं र अः स्वर वर्ण चिन्ने र उच्चारण गर्ने',replaceVowels:true,editable:true},
 'हाम्रो वातावरण':{page:107,indices:cdcPrimaryNepaliExtended,order:cdcPrimaryNepaliOrder,editable:true},
 'मेरो सिर्जना':{page:108,indices:cdcPrimaryNepaliExtended,order:cdcPrimaryNepaliOrder,consonants:'ख, ग र घ व्यञ्जन तथा मात्रा पहिचान, उच्चारण र वर्ण विश्लेषण गर्ने',editable:true},
 'बोध र वाणी':{page:109,displayTitle:'रुचि र बानी',indices:cdcPrimaryNepaliFullIndices,order:cdcPrimaryNepaliFullOrder,consonants:'ङ, च, छ, ज, झ र ञ व्यञ्जन तथा मात्रा पहिचान, उच्चारण र वर्ण विश्लेषण गर्ने',editable:true},
 'हाम्रो संस्कृति':{page:110,indices:cdcPrimaryNepaliFullIndices,order:cdcPrimaryNepaliFullOrder,editable:true},
 'सूचना प्रविधि र बजार':{page:111,displayTitle:'सञ्चार प्रविधि र बजार',indices:cdcPrimaryNepaliFullIndices,order:cdcPrimaryNepaliFullOrder,editable:true},
 'हाम्रो क्रियाकलाप':{page:112,displayTitle:'हाम्रा क्रियाकलाप',indices:cdcPrimaryNepaliFullIndices,order:[0,1,2,3,10,4,5,6,'शब्दका सुरु र अन्त्यका ध्वनि पहिचान र उच्चारण गर्ने',7,8,'पाठको परिवेश, पात्र र सन्दर्भ चिन्ने तथा तुलना गर्ने',9,11,'उचित काल, पदसङ्गति र चिह्नसहित मौखिक तथा लिखित अभिव्यक्ति दिने'],editable:true},
 'हाम्रो वरपरको संसार':{page:113,indices:[0,1,2,3,13,15,4,5,6,7,8,9,10,11,14,12],order:[0,1,2,3,4,5,'दैनिक प्रयोगका शब्द सुनेर दोहोर्‍याउने','पढेका वर्ण र मात्राको लेखन ढाँचा उतार्ने','शब्दका अक्षर छुट्याउने र जोड्ने','शब्दको सुरु र अन्त्यको ध्वनि चिन्ने र उच्चारण गर्ने','चित्र, शीर्षक र पाठको सन्दर्भबाट छलफल तथा प्रश्नोत्तर गर्ने','संवेगात्मक अभिव्यक्ति बुझेर प्रतिक्रिया दिने','पाठको परिवेश, पात्र र सन्दर्भ चिन्ने तथा तुलना गर्ने','चित्र र त्यससँग मिल्ने शब्द चिनेर प्रश्नोत्तर गर्ने','पाठसामग्री पढेर नयाँ शब्द चिन्ने, अर्थ बुझ्ने र प्रयोग गर्ने','उचित काल, पदसङ्गति र चिह्नसहित मौखिक तथा लिखित अभिव्यक्ति दिने'],editable:true}
};
// Grade 2: CDC 2076 printed pp.114–120, visually inspected.
// Concise working paraphrases; theme keys are distinct from the old skill catalogue.
const cdcGrade2NepaliRows=[
  [
    "संवाद र छलफलमा प्रसङ्गअनुकूल भाषा प्रयोग गर्ने",
    "श्रुतिकथन र श्रुतिवर्णन",
    "अवलोकन, संवाद, प्रश्नोत्तर"
  ],
  [
    "विषयगत छलफलपछि लिखित अभिव्यक्ति दिने",
    "श्रुतिरचना",
    "लिखित सञ्चार"
  ],
  [
    "घर र विद्यालयमा प्रचलित शब्द चिन्ने र प्रयोग गर्ने",
    "शब्दभण्डार",
    "शब्दसूची, अर्थ र प्रयोग"
  ],
  [
    "मिल्दो ध्वनि र संरचनाका शब्द सञ्चारमा प्रयोग गर्ने",
    "पठन र वर्ण विभेदीकरण",
    "उच्चारण, लिखित अभ्यास"
  ],
  [
    "नयाँ शब्द पढ्ने, अर्थ बुझ्ने र लेखनमा प्रयोग गर्ने",
    "पठन र पुनरुत्पादन",
    "सस्वर पठन, पाठसामग्री"
  ],
  [
    "सन्दर्भअनुसार शब्दको अर्थ बुझ्ने र प्रयोग गर्ने",
    "शब्दभण्डार",
    "अर्थबोध, प्रयोग"
  ],
  [
    "अनुलेखन, श्रुतिलेखन, निर्देशित र सिर्जनात्मक लेखन गर्ने",
    "लेखन अभ्यास",
    "लेखन, प्रश्नोत्तर, रचना"
  ],
  [
    "पाठका दैनिक, लक्ष्य र शीर्ष शब्द पढ्ने",
    "सङ्केतन, विसङ्केतन र शब्दभण्डार",
    "शब्द निर्माण, उच्चारण, परियोजना"
  ],
  [
    "संवेगात्मक अभिव्यक्ति बुझी प्रतिक्रिया दिने",
    "चिह्न, काल र सङ्गति",
    "मौखिक प्रयोग"
  ],
  [
    "हलन्त र संयुक्त व्यञ्जन भएका शब्द चिन्ने, उच्चारण र अर्थ बुझ्ने",
    "पठन र शब्दभण्डार",
    "सस्वरवाचन, शब्दसूची"
  ],
  [
    "चित्र, शीर्षक, परिवेश र सन्दर्भबाट छलफल, प्रश्नोत्तर र तुलना गर्ने",
    "पठनबोध",
    "छलफल, प्रश्नोत्तर, वर्णन"
  ],
  [
    "शब्द र चित्र मिलाएर प्रश्नोत्तर गर्ने",
    "दृश्यबोध",
    "चित्र, श्रव्यदृश्य सामग्री, भ्रमण"
  ],
  [
    "सूचना र पाठबाट विषय, पात्र र घटना बुझी प्रतिक्रिया दिने",
    "पठनबोध",
    "सूचना प्रयोग"
  ],
  [
    "वर्ण छुट्याएर, जोडेर वा परिवर्तन गरेर नयाँ शब्द बनाउने",
    "सङ्केतन र विसङ्केतन",
    "शब्द सङ्केत, शब्द निर्माण"
  ],
  [
    "पदसङ्गति, विरामचिह्न र काल मिलाएर वाक्य र अनुच्छेद लेख्ने",
    "चिह्न, काल र सङ्गति",
    "मौखिक र लिखित प्रयोग"
  ],
  [
    "पाठ पढी छलफल गर्ने र संरचना, घटनाक्रम तथा सार बताउने",
    "पठनबोध",
    "सूचना, प्रश्नोत्तर, वर्णन"
  ],
  [
    "शब्द जोडेर वा छुट्याएर बनेका नयाँ शब्द पहिचान, उच्चारण र प्रयोग गर्ने",
    "सङ्केतन र विसङ्केतन",
    "शब्द निर्माण"
  ],
  [
    "शब्द निर्माण अभ्यासमा सन्दर्भअनुसार शब्दको अर्थ पहिचान र प्रयोग गर्ने",
    "सङ्केतन र विसङ्केतन",
    "शब्द निर्माण"
  ]
];
const cdcGrade2NepaliForms={
  "म र मेरो परिवार": {
    "page": 114,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      8,
      10,
      11,
      14
    ],
    "editable": true,
    "grade": 2
  },
  "मेरो दैनिक जीवन": {
    "page": 115,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      8,
      10,
      11,
      13,
      14
    ],
    "editable": true,
    "grade": 2
  },
  "हाम्रो समुदाय": {
    "page": 116,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      8,
      9,
      10,
      11,
      13,
      14
    ],
    "editable": true,
    "grade": 2
  },
  "मेरो विद्यालय": {
    "page": 117,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      8,
      9,
      10,
      11,
      13,
      14,
      15
    ],
    "editable": true,
    "grade": 2
  },
  "हाम्रो वातावरण": {
    "page": 118,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      8,
      9,
      10,
      11,
      12,
      13,
      14,
      15
    ],
    "editable": true,
    "grade": 2
  },
  "मेरो सिर्जना": {
    "page": 119,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      10,
      11,
      12,
      13,
      14,
      15
    ],
    "editable": true,
    "grade": 2
  },
  "रुचि र बानी": {
    "page": 120,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      10,
      11,
      12,
      13,
      14,
      15
    ],
    "editable": true,
    "grade": 2
  },
  "हाम्रो संस्कृति": {
    "page": 121,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      10,
      11,
      12,
      13,
      14,
      15
    ],
    "editable": true,
    "grade": 2
  },
  "सञ्चार प्रविधि र बजार": {
    "page": 122,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      10,
      11,
      12,
      13,
      16,
      14,
      15
    ],
    "editable": true,
    "grade": 2
  },
  "हाम्रा क्रियाकलाप": {
    "page": 123,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      10,
      11,
      12,
      13,
      16,
      14,
      15
    ],
    "editable": true,
    "grade": 2
  },
  "हाम्रो वरपरको संसार": {
    "page": 124,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      10,
      11,
      12,
      13,
      16,
      17,
      14,
      15
    ],
    "editable": true,
    "grade": 2
  }
};
// CDC 2076 printed pp.125–135: working paraphrases, separate class scope.
const cdcGrade3NepaliRows=[
  [
    "कुराकानी, संवाद, छलफल र प्रश्नोत्तरमा उचित भाषा प्रयोग गर्ने",
    "श्रुतिकथन र श्रुतिवर्णन",
    "अवलोकन, संवाद, प्रश्नोत्तर"
  ],
  [
    "विषयगत छलफलपछि लिखित अभिव्यक्ति दिने",
    "श्रुतिरचना",
    "लिखित सञ्चार"
  ],
  [
    "घर, विद्यालय र समाजमा प्रचलित शब्द चिन्ने र प्रयोग गर्ने",
    "शब्दभण्डार",
    "शब्दसूची, अर्थ र प्रयोग"
  ],
  [
    "मिल्दो ध्वनि र संरचनाका शब्द सञ्चारमा प्रयोग गर्ने",
    "पठन र वर्ण विभेदीकरण",
    "उच्चारण, लिखित अभ्यास"
  ],
  [
    "सन्दर्भ सामग्री पढी बुझेको विषय लेख्ने",
    "पठन र पुनरुत्पादन",
    "सस्वर पठन, पाठसामग्री"
  ],
  [
    "सन्दर्भअनुसार शब्दको अर्थ बुझ्ने र प्रयोग गर्ने",
    "शब्दभण्डार",
    "अर्थबोध, प्रयोग"
  ],
  [
    "अनुलेखन, श्रुतिलेखन, निर्देशित र सिर्जनात्मक लेखन गर्ने",
    "लेखन अभ्यास",
    "लेखन, प्रश्नोत्तर, रचना"
  ],
  [
    "पाठका दैनिक, लक्ष्य र शीर्ष शब्द पढ्ने",
    "सङ्केतन, विसङ्केतन र शब्दभण्डार",
    "शब्द निर्माण, उच्चारण, परियोजना"
  ],
  [
    "संवेगात्मक अभिव्यक्ति बुझी प्रतिक्रिया दिने",
    "चिह्न, काल र सङ्गति",
    "मौखिक प्रयोग"
  ],
  [
    "हलन्त र संयुक्त व्यञ्जन भएका शब्द चिन्ने, उच्चारण र अर्थ बुझ्ने",
    "पठन र शब्दभण्डार",
    "सस्वरवाचन, शब्दसूची"
  ],
  [
    "चित्र, शीर्षक, परिवेश र सन्दर्भबाट छलफल, प्रश्नोत्तर र तुलना गर्ने",
    "पठनबोध",
    "छलफल, प्रश्नोत्तर, वर्णन"
  ],
  [
    "शब्द र चित्र मिलाएर प्रश्नोत्तर गर्ने",
    "दृश्यबोध",
    "चित्र, श्रव्यदृश्य सामग्री, भ्रमण"
  ],
  [
    "सूचना र पाठबाट विषय, पात्र र घटना बुझी प्रतिक्रिया दिने",
    "पठनबोध",
    "सूचना प्रयोग"
  ],
  [
    "वर्ण छुट्याएर, जोडेर वा परिवर्तन गरेर नयाँ शब्द बनाउने",
    "सङ्केतन र विसङ्केतन",
    "शब्द सङ्केत, शब्द निर्माण"
  ],
  [
    "पदसङ्गति, विरामचिह्न र काल मिलाएर वाक्य र अनुच्छेद लेख्ने",
    "चिह्न, काल र सङ्गति",
    "मौखिक र लिखित प्रयोग"
  ],
  [
    "पाठ पढी छलफल गर्ने र संरचना, घटनाक्रम तथा सार बताउने",
    "पठनबोध",
    "सूचना, प्रश्नोत्तर, वर्णन"
  ],
  [
    "लिङ्ग, वचन, पुरुष र आदरअनुसार सरल वाक्य परिवर्तन गर्ने",
    "चिह्न, काल र सङ्गति",
    "वाक्य रूपान्तरण"
  ],
  [
    "तथ्य, सन्दर्भ, सूचना र पूर्वज्ञानमा आधारित मौखिक तथा लिखित उत्तर दिने",
    "पठनबोध",
    "छलफल र प्रश्नोत्तर"
  ],
  [
    "स्थानीय परिवेश र विषय झल्काउने शीर्षक छानी अनुच्छेद लेख्ने",
    "लेखन अभ्यास",
    "सिर्जनात्मक कार्य"
  ],
  [
    "पाठका घटना र अनुभव वर्णन गरी बुँदा लेख्ने तथा तर्कसहित विश्लेषण गर्ने",
    "पठनबोध",
    "सूचना प्रयोग, छलफल, प्रश्नोत्तर, वर्णन र सारांश"
  ],
  [
    "पाठका पात्र, परिवेश र घटनाको वर्णन गर्ने",
    "पठनबोध",
    "सूचना प्रयोग, छलफल, प्रश्नोत्तर र वर्णन"
  ],
  [
    "शीर्षक र पूर्वज्ञानका आधारमा पाठ पढी आफ्नै सिकाइ परीक्षण गर्ने",
    "पठनबोध",
    "परीक्षण"
  ],
  [
    "शब्द जोड्ने वा छुट्याउने, नयाँ शब्द उच्चारण गर्ने, शब्दसूची बनाउने र प्रयोग गर्ने",
    "सङ्केतन र विसङ्केतन",
    "शब्द निर्माण"
  ],
  [
    "पाठका दैनिक, लक्ष्य र शीर्ष शब्द पढ्ने — परियोजना कार्य",
    "शब्दभण्डार",
    "परियोजना कार्य"
  ]
];
const cdcGrade3NepaliForms={
  "म र मेरो परिवार": {
    "page": 125,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      8,
      11,
      14,
      16
    ],
    "editable": true,
    "grade": 3
  },
  "मेरो दैनिक जीवन": {
    "page": 126,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      8,
      11,
      12,
      17,
      14,
      16
    ],
    "editable": true,
    "grade": 3
  },
  "हाम्रो समुदाय": {
    "page": 127,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      8,
      11,
      12,
      18,
      19,
      17,
      14,
      16
    ],
    "editable": true,
    "grade": 3
  },
  "मेरो विद्यालय": {
    "page": 128,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      8,
      11,
      12,
      20,
      18,
      19,
      17,
      14,
      16,
      13
    ],
    "editable": true,
    "grade": 3
  },
  "हाम्रो वातावरण": {
    "page": 129,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      8,
      11,
      12,
      20,
      18,
      19,
      17,
      14,
      16,
      13,
      5
    ],
    "editable": true,
    "grade": 3
  },
  "मेरो सिर्जना": {
    "page": 130,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      8,
      11,
      12,
      20,
      18,
      19,
      17,
      14,
      16,
      13,
      5,
      9
    ],
    "editable": true,
    "grade": 3
  },
  "रुचि र बानी": {
    "page": 131,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      8,
      11,
      12,
      20,
      18,
      19,
      17,
      14,
      16,
      13,
      5,
      9,
      21
    ],
    "editable": true,
    "grade": 3
  },
  "हाम्रो संस्कृति": {
    "page": 132,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      22,
      8,
      11,
      12,
      20,
      18,
      19,
      17,
      14,
      16,
      13,
      5,
      9,
      21,
      23
    ],
    "editable": true,
    "grade": 3
  },
  "सञ्चार प्रविधि र बजार": {
    "page": 133,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      8,
      11,
      12,
      22,
      20,
      18,
      19,
      17,
      14,
      16,
      13,
      5,
      9,
      21,
      23
    ],
    "editable": true,
    "grade": 3
  },
  "हाम्रा क्रियाकलाप": {
    "page": 134,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      8,
      11,
      12,
      22,
      20,
      18,
      19,
      17,
      14,
      16,
      13,
      5,
      9,
      21,
      23
    ],
    "editable": true,
    "grade": 3
  },
  "हाम्रो वरपरको संसार": {
    "page": 135,
    "indices": [
      0,
      1,
      2,
      3,
      4,
      6,
      7,
      8,
      11,
      12,
      22,
      20,
      18,
      19,
      17,
      14,
      16,
      13,
      5,
      9,
      21,
      23
    ],
    "editable": true,
    "grade": 3
  }
};
const cdcNepaliThemeForms={2:cdcGrade2NepaliForms,3:cdcGrade3NepaliForms};
const cdcNepaliThemeRows={2:cdcGrade2NepaliRows,3:cdcGrade3NepaliRows};
// CDC 2076 Annex 3 English Grade 1. Skill grouping of the existing
// paraphrased catalogue; retain original stored unit/outcome keys.
// PDF text reviewed; final visual/wording verification is still required.
const cdcGrade1EnglishForms={
  "वर्णमाला": {
    "name": "Alphabet",
    "groups": [
      9,
      5,
      5,
      5
    ]
  },
  "म र मेरो परिवार": {
    "name": "Me and my family",
    "groups": [
      4,
      5,
      5,
      4
    ]
  },
  "मेरो दैनिक जीवन": {
    "name": "My daily life",
    "groups": [
      5,
      4,
      5,
      3
    ]
  },
  "हाम्रो विद्यालय": {
    "name": "My school",
    "groups": [
      4,
      4,
      6,
      7
    ]
  },
  "हाम्रो वातावरण": {
    "name": "Our environment",
    "groups": [
      4,
      4,
      7,
      6
    ]
  },
  "मेरा सरसामान": {
    "name": "My belongings",
    "groups": [
      5,
      4,
      6,
      6
    ]
  },
  "हाम्रो संस्कृति": {
    "name": "Our culture",
    "groups": [
      5,
      4,
      6,
      7
    ]
  },
  "सञ्चार प्रविधि र बजार": {
    "name": "Communication technology and market",
    "groups": [
      5,
      4,
      6,
      6
    ]
  },
  "फलफूल र तरकारी": {
    "name": "Fruits and vegetables",
    "groups": [
      4,
      4,
      6,
      6
    ]
  },
  "रुचि र सोख": {
    "name": "Hobbies and interests",
    "groups": [
      3,
      3,
      6,
      6
    ]
  },
  "चराचुरुङ्गी र जनावर": {
    "name": "Birds and animals",
    "groups": [
      5,
      5,
      6,
      6
    ]
  }
};
// Grade 2: ten thematic forms. First six mapped from the curriculum PDF text;
// last four from the Grade 2 Evaluation Book copy, pp.36–41 (visual audit pending).
// Map the source subset to the existing skill catalogue; no legacy skill records are moved.
const cdcGrade2EnglishForms={
  "Me and My Family": {
    "name": "Me and My Family",
    "groups": [
      9,
      5,
      7,
      7
    ],
    "indices": [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      10,
      11,
      12,
      14,
      15,
      17,
      18,
      20,
      21,
      22,
      25,
      26,
      27,
      28,
      29,
      30,
      32,
      35,
      36
    ],
    "grade": 2
  },
  "My daily life": {
    "name": "My daily life",
    "groups": [
      8,
      6,
      9,
      8
    ],
    "indices": [
      0,
      1,
      2,
      3,
      5,
      6,
      7,
      8,
      11,
      12,
      13,
      14,
      15,
      16,
      18,
      19,
      20,
      21,
      22,
      23,
      24,
      25,
      26,
      27,
      28,
      29,
      31,
      36,
      32,
      34,
      35
    ],
    "grade": 2,
    "note": "The extracted source repeats handwriting; scored once pending visual verification."
  },
  "My school": {
    "name": "My school",
    "groups": [
      7,
      5,
      8,
      8
    ],
    "indices": [
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      11,
      12,
      14,
      15,
      16,
      19,
      20,
      21,
      22,
      23,
      24,
      25,
      26,
      27,
      28,
      29,
      30,
      31,
      32,
      35,
      36
    ],
    "grade": 2
  },
  "Our environment": {
    "name": "Our environment",
    "groups": [
      7,
      6,
      8,
      8
    ],
    "indices": [
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      11,
      12,
      13,
      14,
      15,
      16,
      19,
      20,
      21,
      22,
      23,
      24,
      25,
      26,
      27,
      28,
      29,
      30,
      31,
      32,
      35,
      36
    ],
    "grade": 2
  },
  "My Belongings": {
    "name": "My Belongings",
    "groups": [
      6,
      6,
      8,
      8
    ],
    "indices": [
      4,
      5,
      6,
      7,
      8,
      9,
      11,
      12,
      13,
      14,
      15,
      16,
      19,
      20,
      21,
      22,
      23,
      24,
      25,
      26,
      27,
      28,
      29,
      31,
      32,
      33,
      35,
      36
    ],
    "grade": 2
  },
  "Our culture": {
    "name": "Our culture",
    "groups": [
      6,
      6,
      8,
      9
    ],
    "indices": [
      4,
      5,
      6,
      7,
      8,
      9,
      11,
      12,
      13,
      14,
      15,
      16,
      19,
      20,
      21,
      22,
      23,
      24,
      25,
      26,
      27,
      28,
      29,
      31,
      32,
      33,
      34,
      35,
      36
    ],
    "grade": 2
  },
  "Communication, technology and market": {
    "name": "Communication, technology and market",
    "groups": [
      6,
      7,
      8,
      8
    ],
    "indices": [
      4,
      5,
      6,
      7,
      8,
      9,
      10,
      11,
      12,
      13,
      14,
      15,
      16,
      19,
      20,
      21,
      22,
      23,
      24,
      25,
      26,
      27,
      28,
      29,
      31,
      32,
      33,
      35,
      36
    ],
    "grade": 2
  },
  "Fruits and vegetables": {
    "name": "Fruits and vegetables",
    "groups": [
      6,
      6,
      8,
      7
    ],
    "indices": [
      4,
      5,
      6,
      7,
      8,
      9,
      11,
      12,
      13,
      14,
      15,
      16,
      19,
      20,
      21,
      22,
      23,
      24,
      25,
      26,
      27,
      28,
      29,
      31,
      33,
      35,
      36
    ],
    "grade": 2
  },
  "Hobbies and interests": {
    "name": "Hobbies and interests",
    "groups": [
      6,
      5,
      8,
      7
    ],
    "indices": [
      4,
      5,
      6,
      7,
      8,
      9,
      11,
      12,
      14,
      15,
      16,
      19,
      20,
      21,
      22,
      23,
      24,
      25,
      26,
      27,
      28,
      29,
      31,
      32,
      35,
      36
    ],
    "grade": 2
  },
  "Birds and animals": {
    "name": "Birds and animals",
    "groups": [
      6,
      6,
      8,
      8
    ],
    "indices": [
      4,
      5,
      6,
      7,
      8,
      9,
      11,
      12,
      13,
      14,
      15,
      16,
      19,
      20,
      21,
      22,
      23,
      24,
      25,
      26,
      27,
      28,
      29,
      31,
      32,
      33,
      35,
      36
    ],
    "grade": 2
  }
};
// CDC 2076 Student Assessment Guide, PDF pp.114–123 (1-based): Grade 3 assessment tables.
// Keep existing unit and topic keys stable; wording and layout review remains pending.
const cdcGrade3EnglishForms={"Me and My Family":{"name":"Me and My Family","grade":3,"groups":[7,3,9,7],"indices":[0,2,3,4,5,7,8,9,10,14,17,19,20,21,22,24,25,26,27,28,29,30,32,34,36,39],"note":"CDC 2076 Student Assessment Guide, PDF page 114 (https://hemantaparajuli.com.np/wp-content/uploads/2025/08/%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%A5%E0%A5%80-%E0%A4%AE%E0%A5%82%E0%A4%B2%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%99%E0%A5%8D%E2%80%8D%E0%A4%95%E0%A4%A8-%E0%A4%AE%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%97%E0%A4%A6%E0%A4%B0%E0%A5%8D%E0%A4%B6%E0%A4%A8-%E0%A5%A7-%E0%A5%A9.pdf). Skill mapping checked against the assessment table; wording and layout remain review items."},"My Daily Life":{"name":"My Daily Life","grade":3,"groups":[7,4,4,8],"indices":[0,1,2,4,5,6,7,9,11,13,14,21,22,24,27,28,29,31,32,33,35,36,39],"note":"CDC 2076 Student Assessment Guide, PDF page 115 (https://hemantaparajuli.com.np/wp-content/uploads/2025/08/%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%A5%E0%A5%80-%E0%A4%AE%E0%A5%82%E0%A4%B2%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%99%E0%A5%8D%E2%80%8D%E0%A4%95%E0%A4%A8-%E0%A4%AE%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%97%E0%A4%A6%E0%A4%B0%E0%A5%8D%E0%A4%B6%E0%A4%A8-%E0%A5%A7-%E0%A5%A9.pdf). Skill mapping checked against the assessment table; wording and layout remain review items."},"My School":{"name":"Our School","grade":3,"groups":[5,5,5,7],"indices":[1,2,5,7,8,9,10,12,13,14,19,20,21,24,27,29,30,32,36,37,38,39],"note":"CDC 2076 Student Assessment Guide, PDF page 116 (https://hemantaparajuli.com.np/wp-content/uploads/2025/08/%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%A5%E0%A5%80-%E0%A4%AE%E0%A5%82%E0%A4%B2%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%99%E0%A5%8D%E2%80%8D%E0%A4%95%E0%A4%A8-%E0%A4%AE%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%97%E0%A4%A6%E0%A4%B0%E0%A5%8D%E0%A4%B6%E0%A4%A8-%E0%A5%A7-%E0%A5%A9.pdf). Skill mapping checked against the assessment table; wording and layout remain review items."},"Our Environment":{"name":"Our Environment","grade":3,"groups":[5,5,6,8],"indices":[2,5,6,7,8,9,10,11,12,14,19,21,23,24,25,27,28,29,32,33,36,37,38,39],"note":"CDC 2076 Student Assessment Guide, PDF page 117 (https://hemantaparajuli.com.np/wp-content/uploads/2025/08/%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%A5%E0%A5%80-%E0%A4%AE%E0%A5%82%E0%A4%B2%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%99%E0%A5%8D%E2%80%8D%E0%A4%95%E0%A4%A8-%E0%A4%AE%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%97%E0%A4%A6%E0%A4%B0%E0%A5%8D%E0%A4%B6%E0%A4%A8-%E0%A5%A7-%E0%A5%A9.pdf). Skill mapping checked against the assessment table; wording and layout remain review items."},"My Belongings":{"name":"My Belongings","grade":3,"groups":[4,4,4,8],"indices":[2,4,5,7,9,11,12,14,22,24,25,27,29,30,32,33,36,37,38,39],"note":"CDC 2076 Student Assessment Guide, PDF page 118 (https://hemantaparajuli.com.np/wp-content/uploads/2025/08/%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%A5%E0%A5%80-%E0%A4%AE%E0%A5%82%E0%A4%B2%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%99%E0%A5%8D%E2%80%8D%E0%A4%95%E0%A4%A8-%E0%A4%AE%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%97%E0%A4%A6%E0%A4%B0%E0%A5%8D%E0%A4%B6%E0%A4%A8-%E0%A5%A7-%E0%A5%A9.pdf). Skill mapping checked against the assessment table; wording and layout remain review items."},"Our Culture":{"name":"Our Culture","grade":3,"groups":[6,5,7,7],"indices":[2,4,5,6,7,8,9,10,11,13,14,19,21,22,23,24,26,27,28,29,31,34,36,38,39],"note":"CDC 2076 Student Assessment Guide, PDF page 119 (https://hemantaparajuli.com.np/wp-content/uploads/2025/08/%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%A5%E0%A5%80-%E0%A4%AE%E0%A5%82%E0%A4%B2%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%99%E0%A5%8D%E2%80%8D%E0%A4%95%E0%A4%A8-%E0%A4%AE%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%97%E0%A4%A6%E0%A4%B0%E0%A5%8D%E0%A4%B6%E0%A4%A8-%E0%A5%A7-%E0%A5%A9.pdf). Skill mapping checked against the assessment table; wording and layout remain review items."},"Communication Technology and Market":{"name":"Communication Technology and Market","grade":3,"groups":[6,6,7,8],"indices":[1,2,4,5,7,8,10,11,12,13,14,15,21,22,23,24,25,26,27,29,30,32,33,36,37,38,39],"note":"CDC 2076 Student Assessment Guide, PDF page 120 (https://hemantaparajuli.com.np/wp-content/uploads/2025/08/%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%A5%E0%A5%80-%E0%A4%AE%E0%A5%82%E0%A4%B2%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%99%E0%A5%8D%E2%80%8D%E0%A4%95%E0%A4%A8-%E0%A4%AE%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%97%E0%A4%A6%E0%A4%B0%E0%A5%8D%E0%A4%B6%E0%A4%A8-%E0%A5%A7-%E0%A5%A9.pdf). Skill mapping checked against the assessment table; wording and layout remain review items."},"Fruits and Vegetables":{"name":"Fruits and Vegetables","grade":3,"groups":[6,5,6,9],"indices":[2,4,5,6,7,8,9,10,11,12,14,21,22,23,24,25,27,29,30,32,33,35,36,37,38,39],"note":"CDC 2076 Student Assessment Guide, PDF page 121 (https://hemantaparajuli.com.np/wp-content/uploads/2025/08/%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%A5%E0%A5%80-%E0%A4%AE%E0%A5%82%E0%A4%B2%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%99%E0%A5%8D%E2%80%8D%E0%A4%95%E0%A4%A8-%E0%A4%AE%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%97%E0%A4%A6%E0%A4%B0%E0%A5%8D%E0%A4%B6%E0%A4%A8-%E0%A5%A7-%E0%A5%A9.pdf). Skill mapping checked against the assessment table; wording and layout remain review items."},"Hobbies and Interests":{"name":"Hobbies and Interests","grade":3,"groups":[5,4,6,9],"indices":[2,4,5,7,8,11,12,13,14,21,22,23,24,25,27,28,29,30,31,32,33,36,37,39],"note":"CDC 2076 Student Assessment Guide, PDF page 122 (https://hemantaparajuli.com.np/wp-content/uploads/2025/08/%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%A5%E0%A5%80-%E0%A4%AE%E0%A5%82%E0%A4%B2%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%99%E0%A5%8D%E2%80%8D%E0%A4%95%E0%A4%A8-%E0%A4%AE%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%97%E0%A4%A6%E0%A4%B0%E0%A5%8D%E0%A4%B6%E0%A4%A8-%E0%A5%A7-%E0%A5%A9.pdf). Skill mapping checked against the assessment table; wording and layout remain review items."},"Birds and Animals":{"name":"Birds and Animals","grade":3,"groups":[5,4,6,4],"indices":[2,4,5,7,8,10,11,13,14,21,22,23,25,26,27,31,33,38,39],"note":"CDC 2076 Student Assessment Guide, PDF page 123 (https://hemantaparajuli.com.np/wp-content/uploads/2025/08/%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%A5%E0%A5%80-%E0%A4%AE%E0%A5%82%E0%A4%B2%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%99%E0%A5%8D%E2%80%8D%E0%A4%95%E0%A4%A8-%E0%A4%AE%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%97%E0%A4%A6%E0%A4%B0%E0%A5%8D%E0%A4%B6%E0%A4%A8-%E0%A5%A7-%E0%A5%A9.pdf). Skill mapping checked against the assessment table; wording and layout remain review items."}};
const cdcPrimaryEnglishForms={1:cdcGrade1EnglishForms,2:cdcGrade2EnglishForms,3:cdcGrade3EnglishForms};
// CDC 2076 assessment guide PDF pp.128–130, source-based working paraphrases.
// Reference only: binary indicator persistence and group scoring must be separately verified.
// All four binary indicators must be explicitly evaluated; blank is not a failure.
// Zero is a count in the preview, not a persisted 1–4 achievement level.
function cdcSeroferoIndicatorCount(values){
  return Array.isArray(values)&&values.length===4&&values.every(v=>v==='yes'||v==='no')?values.filter(v=>v==='yes').length:null;
}
const cdcSeroferoReferenceForms={1:{"म र मेरो परिवार":{"page":128,"start":1,"groups":[["आफू र परिवारको परिचय",["आफ्नो नाम, ठेगाना, पहिरन र परिवारका नाम बताउने","पारिवारिक नाता बताई अभिवादन गर्ने","आफूभन्दा सानालाई माया गर्ने","परिवारका मुख्य काम बताउने"],["प्रश्नोत्तर","रेटिङ स्केल","अवलोकन","परियोजना अवलोकन, मौखिक प्रश्न"]],["बालगीतको लयमा चाल र रेखाचित्र",["समूहमा गीतको तालमा खुट्टा चलाउने","गीतको तालमा शरीर हल्लाउने","मोटा, मसिना र सिधा रेखा कोर्ने","मोटा, मसिना र बाङ्गाटिङ्गा रेखा कोर्ने"],["अवलोकन","अवलोकन","अवलोकन","अवलोकन"]],["सफा र ताजा खाना खाने बानी",["खाने कुराका नाम बताउने","स्थानीय सफा र ताजा खानेकुरा चिन्ने","खानेकुरा सफा राख्ने","स्थानीय सफा ताजा खाना खाने बानी बसाल्ने"],["प्रश्नोत्तर","प्रश्नोत्तर","अवलोकन, अभिभावक प्रतिक्रिया","अवलोकन, प्रश्नोत्तर, अभिभावक प्रतिक्रिया"]],["खेलौना प्रयोग र खेल",["आफ्नो खेलौना चिनाई घरका खेलौना प्रयोग गर्ने","साथीसँग स्थानीय खेल खेल्ने","लाइनमा मिलेर हिँड्ने बानी विकास गर्ने","निर्देशनअनुसार कथामा आधारित खेल खेल्ने"],["अवलोकन","अवलोकन","अवलोकन","अवलोकन"]],["घरायसी सामानको जतन र प्रयोग",["घरका सामानको नाम बताउने","घरका सामानको जतन गर्ने","सामान उचित स्थानमा राख्ने","सामान्य उपकरण हेरी आवश्यक मापनमा प्रयोग गर्ने"],["प्रश्नोत्तर","अवलोकन, प्रश्नोत्तर, अभिभावक प्रतिक्रिया","अभिभावक प्रतिक्रिया","अवलोकन, प्रश्नोत्तर, अभिभावक प्रतिक्रिया"]]]},"मेरो दैनिक जीवन":{"page":129,"start":6,"groups":[["आधारभूत शारीरिक अभ्यास",["निर्देशनमा सुखासन, शिशु आसन र शवासन अभ्यास गर्ने","विभिन्न दिशामा शरीर तन्काउने र झुकाउने","भकुण्डो गुडाउने र समाउने","हिँड्ने, उफ्रने, बस्ने, सुत्ने र सिधा रेखामा दौडने"],["अवलोकन","अवलोकन","अवलोकन","अवलोकन"]],["स्वस्थ र सुरक्षित बानी",["बाहिरी अङ्ग चिनेर सफा गर्ने","हात धोएर खाने बानी बसाल्ने","चर्पीमा दिसापिसाब गर्ने","सफा सुरक्षित पानी पिउने"],["प्रश्नोत्तर, अवलोकन","प्रश्नोत्तर, अवलोकन","प्रश्नोत्तर","प्रश्नोत्तर, अवलोकन"]],["तालमा हिँड्ने र स्वतन्त्र चित्र बनाउने",["सिधा र बाङ्गोटिङ्गो रेखामा तालमा हिँड्ने","विभिन्न दिशामा तालअनुसार शरीर घुमाउने र बटार्ने","स्थानीय सामग्रीका रङले औँला वा छेस्काले चित्र बनाउने","इच्छाअनुसार स्वतन्त्र चित्र कोर्ने"],["अवलोकन","अवलोकन","अवलोकन","अवलोकन"]],["दैनिक शक्तिका स्रोत पहिचान",["विद्युत्को दैनिक उपयोग बताउने","खाना पकाउने इन्धनका नाम बताउने","ध्वनि र तिनका स्रोत पहिचान गर्ने","देख्न प्रकाश आवश्यक हुने र मुख्य स्रोत चिन्ने"],["प्रश्नोत्तर","प्रश्नोत्तर","प्रश्नोत्तर","प्रश्नोत्तर"]]]},"हाम्रो समुदाय":{"page":130,"start":10,"groups":[["सहयोगात्मक भावना विकास",["साथी र परिवारसँग मिलेर बस्ने, खेल्ने र सहयोग गर्ने","धारा र शौचालय प्रयोगमा पालो पर्खने","साथीसँग घेरामा वा समूहमा रमाइला खेल खेल्ने","समूहमा पात, बोक्रा, सिक्का र कपडाबाट बुट्टा छाप्ने"],["अवलोकन, परियोजना कार्य","अवलोकन, प्रश्नोत्तर","अवलोकन","अवलोकन, परियोजना कार्य"]],["आफ्नो स्वास्थ्यप्रति सचेत",["सन्चो नभएको कुरा परिवार, साथी र शिक्षकलाई बताउने","उपचारका लागि जाने स्वास्थ्य संस्थाको नाम बताउने","बिरामी हुँदा परिवार, साथी र शिक्षकको सहयोग लिने","सर्ने रोगका नाम बताउने"],["अवलोकन, प्रश्नोत्तर","प्रश्नोत्तर","अवलोकन, प्रश्नोत्तर","प्रश्नोत्तर"]],["वरपरका जनावर र हेरचाह",["वरपरका जनावर र तिनका खाना चिन्ने","जनावरका बच्चा चिनेर नाम बताउने","जनावरको हेरचाहमा सहयोग गर्ने","पशुपन्छीका क्रियाकलाप हेरी अभिनय गर्ने"],["परियोजना कार्य","प्रश्नोत्तर","अवलोकन","मौखिक अभिव्यक्ति"]]]},"हाम्रा वरपरका जीवजन्तु":{"page":140,"source":"curriculum","referenceOnly":true,"start":16,"groups":[["सजीव र निर्जीव वस्तुको वर्गीकरण",["दुवै प्रकारका वस्तु चिन्ने","सजीवको लक्षण बताउने","निर्जीवको लक्षण बताउने","दुई प्रकारबीच भिन्नता छुट्याउने"],["प्रश्नोत्तर, अवलोकन","प्रश्नोत्तर","प्रश्नोत्तर","प्रश्नोत्तर"]],["स्थानीय बिरुवाको वर्गीकरण",["वरपरका बिरुवा चिन्ने","आकारअनुसार रुख, बुट्यान र झारपातमा वर्गीकरण तथा वर्णन गर्ने","तीन प्रकार छुट्याउने","जरा, डाँठ, पात, फूल र फल चिन्ने"],["प्रश्नोत्तर, परियोजना कार्य","परियोजना कार्य, अवलोकन","परियोजना कार्य, प्रश्नोत्तर","परियोजना कार्य, प्रश्नोत्तर, अवलोकन"]]]},"हाम्रो वातावरण":{"page":141,"source":"curriculum","referenceOnly":true,"start":18,"groups":[["वातावरणको सरसफाइ",["आफ्नो कोठा सफा गर्ने","कक्षाकोठा सफा गर्ने","वरपर सफा राख्न सहयोग गर्ने","फोहोर निर्धारित ठाउँमा राख्ने"],["अभिभावक प्रतिवेदन, प्रश्नोत्तर","अवलोकन","परियोजना कार्य, अवलोकन","अभिभावक प्रतिवेदन, अवलोकन"]],["वरपरका वस्तु र घटनाको पहिचान",["खोजमूलक प्रश्न सोध्ने","प्राकृतिक र मानव निर्मित वस्तु चिन्ने","आकार र साइजअनुसार छुट्याउने","गन्ध, ताप र कडा/नरम गुणबाट वस्तु छुट्याउने"],["प्रश्नोत्तर","परियोजना कार्य","परियोजना कार्य, प्रश्नोत्तर","मौखिक तथा लिखित अभिव्यक्ति, अवलोकन"]]]},"हाम्रो संस्कृति":{"page":143,"source":"curriculum","referenceOnly":true,"start":23,"groups":[["सांस्कृतिक गतिविधिसँग परिचय",["पारिवारिक चाडपर्व र तिनका परिकारको सूची बनाउने","घरका संस्कार र अवसरका गतिविधि बताउने","समुदायका चाडपर्व वा संस्कारसम्बन्धी चित्रमा रङ भर्ने","राष्ट्रिय चिह्न चिन्ने"],["लिखित तथा मौखिक प्रश्नोत्तर","मौखिक अभिव्यक्ति","अवलोकन","मौखिक अभिव्यक्ति"]]]}}};
 const cdcVerifiedOutcomes = {
  '1:serophero': [
    ['म र मेरो परिवार','आफू र परिवारको परिचय','Introduce yourself and your family'],
    ['म र मेरो परिवार','परिवारका सदस्यहरूको नाता र अभिवादन','Identify family relationships and greet appropriately'],
    ['म र मेरो परिवार','परिवारका सदस्यका मुख्य काम','Describe the main work of family members'],
    ["मेरो दैनिक जीवन","सुखासन, शिशु आसन र शवासनको अभ्यास गर्ने"],
    ["मेरो दैनिक जीवन","शरीरलाई विभिन्न दिशामा तन्काउने र झुकाउने"],
    ["मेरो दैनिक जीवन","भकुण्डो गुडाएर खेल्ने"],
    ["मेरो दैनिक जीवन","ठीक तरिकाले हिँड्ने, उफ्रिने, बस्ने र सुत्ने"],
    ["मेरो दैनिक जीवन","शरीरका बाहिरी अङ्ग चिन्ने र सफा राख्ने"],
    ["मेरो दैनिक जीवन","खानुअघि हात धुने र चर्पी प्रयोग गर्ने"],
    ["मेरो दैनिक जीवन","पिउन सफा र सुरक्षित पानी छान्ने"],
    ["मेरो दैनिक जीवन","घरमा विद्युत् र खाना पकाउने इन्धनको उपयोग बताउने"],
    ["मेरो दैनिक जीवन","सुनेका ध्वनि र तिनका स्रोत चिन्ने"],
    ["मेरो दैनिक जीवन","उज्यालो दिने मुख्य स्रोत चिन्ने"],
    ["हाम्रो समुदाय","साथी र परिवारसँग मिलेर काम गर्ने"],
    ["हाम्रो समुदाय","आफ्नो पालो पर्खने र समूहमा खेल्ने"],
    ["हाम्रो समुदाय","पात, बोक्रा वा सिक्का घोटेर बुट्टा छाप्ने"],
    ["हाम्रो समुदाय","स्थानीय स्वास्थ्य संस्थाको नाम बताउने"],
    ["हाम्रो समुदाय","बिरामी हुँदा परिवार, साथी वा शिक्षकको सहयोग लिने"],
    ["हाम्रो समुदाय","सर्ने रोगका उदाहरण बताउने"],
    ["हाम्रो समुदाय","वरपरका जनावर, तिनको खाना र बच्चा चिन्ने"],
    ["हाम्रो समुदाय","घरपालुवा जनावरको हेरचाहमा सहयोग गर्ने"],
    ["हाम्रो विद्यालय","आफ्नो विद्यालयको नाम र ठेगाना बताउने"],
    ["हाम्रो विद्यालय","साथी र कक्षा शिक्षकको नाम बताउने"],
    ["हाम्रो विद्यालय","विद्यालयमा प्रयोग हुने सामग्री चिन्ने"],
    ["हाम्रो विद्यालय","शरीर तताउने सामान्य कसरत गर्ने"],
    ["हाम्रो विद्यालय","प्राकृतिक सामग्री टाँसेर सरल आकृति बनाउने"],
    ["हाम्रो विद्यालय","फूलबारी र बोटबिरुवाको हेरचाह गर्ने"],
    ["हाम्रो विद्यालय","घर र विद्यालयमा हुने दुर्घटनाप्रति सजग रहने"],
    ["हाम्रा वरपरका जीवजन्तु","सजीव र निर्जीव वस्तु छुट्याउने"],
    ["हाम्रा वरपरका जीवजन्तु","वरपरका बिरुवा चिन्ने"],
    ["हाम्रा वरपरका जीवजन्तु","रुख, बुट्यान र झारपात छुट्याउने"],
    ["हाम्रा वरपरका जीवजन्तु","बिरुवाको जरा, डाँठ, पात, फूल र फल चिन्ने"],
    ["हाम्रो वातावरण","आफ्नो कोठा र कक्षाकोठा सफा राख्ने"],
    ["हाम्रो वातावरण","घर र विद्यालयको फोहोर छुट्याउने"],
    ["हाम्रो वातावरण","वरपरका वस्तु र घटनाबारे खोजी गर्ने प्रश्न सोध्ने"],
    ["हाम्रो वातावरण","प्राकृतिक र मानिसले बनाएका वस्तु छुट्याउने"],
    ["हाम्रो वातावरण","आकार, गन्ध, ताप र कडापनका आधारमा वस्तुको गुण बताउने"],
    ["मेरो सिर्जना","आफूले जानेका स्थानीय गीत गाउने"],
    ["मेरो सिर्जना","राष्ट्रिय गान र राष्ट्रिय भावनाका गीत गाउने"],
    ["मेरो सिर्जना","बालगीत वा कविताको लयमा ताली बजाउने"],
    ["मेरो सिर्जना","एक्लै र समूहमा नृत्य गर्ने"],
    ["मेरो सिर्जना","स्थानीय बाजा चिन्ने"],
    ["मेरो सिर्जना","माटो वा पिठोमा वस्तु थिचेर आकृति छाप्ने"],
    ["हाम्रो संस्कृति","परिवारमा मनाइने चाडपर्वको नाम बताउने"],
    ["हाम्रो संस्कृति","चाडपर्वमा खाइने खानेकुरा चिन्ने"],
    ["हाम्रो संस्कृति","घरमा गरिने संस्कार र तिनका क्रियाकलाप बताउने"],
    ["हाम्रो संस्कृति","समुदायको चाडपर्व वा जात्रा हेरेर चित्र बनाउने र रङ भर्ने"],
    ["हाम्रो संस्कृति","राष्ट्रिय चिह्न चिन्ने"],
    ["सञ्चार प्रविधि र बजार","सञ्चारका माध्यम चिन्ने"],
    ["सञ्चार प्रविधि र बजार","परिवार र साथीसँग बोलेर सूचना साट्ने"],
    ["सञ्चार प्रविधि र बजार","सञ्चारका साधन चलाउँदा अपनाउने सावधानी बताउने"],
    ["सञ्चार प्रविधि र बजार","यातायातका मुख्य साधन चिन्ने"],
    ["सञ्चार प्रविधि र बजार","बजारमा किनबेच हुने सामग्री चिन्ने"],
    ["हाम्रो वरपरको संसार","विभिन्न मौसम चिन्ने र तिनको सामान्य परिचय दिने"],
    ["हाम्रो वरपरको संसार","मौसमअनुसार लुगा छान्ने"],
    ["हाम्रो वरपरको संसार","घर र विद्यालय वरपरको अवस्था बताउने"],
    ["हाम्रो वरपरको संसार","पानीका स्रोत चिन्ने र पानीको उपयोग बताउने"],
    ["हाम्रो वरपरको संसार","दैनिक जीवनमा हावाले गर्ने कामका उदाहरण दिने"],
    ["हाम्रो वरपरको संसार","विभिन्न आकृति र बुट्टामा रङ भर्ने"]
  ],
  // Class 1 Mathematics assessment record, 2076 curriculum.
  '1:mathematics': [
    ['मेरो दैनिक जीवन','दैनिक काम कुन समयमा गरिन्छ बताउने','Tell when daily activities take place'],
    ['मेरो दैनिक जीवन','हप्ताका दिन भन्ने र लेख्ने','Say and write the days of the week'],
    ['हाम्रो समुदाय','देवनागरीमा २१–१०० गन्ने, पढ्ने, लेख्ने र तुलना गर्ने','Count, read, write and compare 21–100 in Devanagari notation'],
    ['हाम्रो समुदाय','देवनागरीमा एकदेखि बीससम्म अक्षरमा पढ्ने र लेख्ने','Read and write one to twenty in words in Devanagari'],
    ['हाम्रो समुदाय','हिन्दु-अरबी अङ्कमा 21–100 गन्ने, पढ्ने, लेख्ने र तुलना गर्ने','Count, read, write and compare 21–100 in Hindu–Arabic notation'],
    ['हाम्रो समुदाय','हिन्दु-अरबी पद्धतिमा एकदेखि बीससम्म अक्षरमा पढ्ने र लेख्ने','Read and write one to twenty in words in Hindu–Arabic notation'],
    ['हाम्रो समुदाय','वस्तु प्रयोग गरी २० सम्मका सङ्ख्यालाई जोर वा बिजोर छुट्याउने','Use objects to sort numbers up to 20 as even or odd'],
    ['हाम्रो समुदाय','योगफल १० सम्म आउने गरी दुई सङ्ख्या जोड्ने','Add two numbers with a sum up to 10'],
    ['हाम्रो समुदाय','योगफल २० सम्म आउने गरी बढीमा तीन सङ्ख्या जोड्ने','Add up to three numbers with a sum up to 20'],
    ['हाम्रो समुदाय','अमानक एकाइले वस्तु नापेर अग्लो–होचो र लामो–छोटो छुट्याउने','Measure with informal units to compare height and length'],
    ['हाम्रो विद्यालय','पहिलोदेखि दसौँसम्मको क्रम चिन्ने','Recognize positions from first to tenth'],
    ['हाम्रो विद्यालय','हात नलिई १०० सम्मको योगफल आउने गरी दुई सङ्ख्या जोड्ने','Add two numbers up to a total of 100 without regrouping'],
    ['हाम्रो विद्यालय','वस्तु प्रयोग गरेर १० सम्मको घटाउ देखाउने','Use objects to demonstrate subtraction within 10'],
    ['हाम्रो विद्यालय','वस्तु प्रयोग गरेर २० सम्मको घटाउ देखाउने','Use objects to demonstrate subtraction within 20'],
    ['हाम्रो विद्यालय','सापटी नलिई दुई अङ्कसम्मका सङ्ख्या घटाउने','Subtract numbers of up to two digits without borrowing'],
    ['मेरो सिर्जना','सिधा र बाङ्गा रेखा चिन्ने, उतार्ने र कोर्ने','Identify, trace and draw straight and curved lines'],
    ['मेरो सिर्जना','वरपरका त्रिभुज, चतुर्भुज र वृत्त छुट्याउने','Recognize triangles, quadrilaterals and circles around you'],
    ['सञ्चार प्रविधि र बजार','चल्तीका नेपाली सिक्का र रु. १०० सम्मका नोट चिन्ने','Identify circulating Nepali coins and notes up to Rs 100'],
    ['सञ्चार प्रविधि र बजार','चित्रग्राफ पढेर जानकारी बताउने','Read a pictograph and communicate its information']
  ],
  // Class 1 English assessment record, 2076 curriculum, Annex 3(a).
  '1:english': [
    ["वर्णमाला","सुनेका ध्वनि दोहोर्‍याउने, चिन्ने र छुट्याउने","Copy, recognize and distinguish sounds"],
    ["वर्णमाला","सुरु, बीच वा अन्त्यमा उस्तै ध्वनि भएका शब्द चिन्ने","Find words sharing a beginning, middle or ending sound"],
    ["वर्णमाला","छुट्टाछुट्टै ध्वनि जोडेर एक अक्षरखण्डको शब्द बनाउने","Combine separate sounds into a one-syllable word"],
    ["वर्णमाला","तुक मिल्ने शब्द चिन्ने र भन्ने","Spot and produce words that rhyme"],
    ["वर्णमाला","चित्रको वस्तुसँग त्यसको सुरुको ध्वनि मिलाउने","Match a picture to its object's first sound"],
    ["वर्णमाला","सुनेको ध्वनिसँग छापिएको अक्षर मिलाउने","Name the printed letter for a spoken sound"],
    ["वर्णमाला","सुनेको शब्दसँग छापिएको शब्द मिलाउने","Match a word heard aloud to its written form"],
    ["वर्णमाला","शब्द र सरल अभिव्यक्ति चिनेर बुझ्ने","Recognize and understand words and simple phrases"],
    ["वर्णमाला","सुनेको सामग्री वा शिक्षकलाई बोली वा इशाराले प्रतिक्रिया दिने","Respond to the recording or teacher with words or gestures"],
    ["वर्णमाला","ध्वनि र शब्दको नक्कल गरी उच्चारण गर्ने","Repeat and produce sounds and words aloud"],
    ["वर्णमाला","पहिलो ध्वनिमा शब्दको बाँकी ध्वनि जोड्ने","Join a word's starting sound to its remaining sound pattern"],
    ["वर्णमाला","कक्षाअनुसारका शब्द सही उच्चारण गर्ने","Say grade-level words with accurate pronunciation"],
    ["वर्णमाला","छोटा र सरल प्रश्न सोध्ने तथा जवाफ दिने","Pose and answer brief, simple questions"],
    ["वर्णमाला","शिक्षक वा रेकर्डिङ सुनेर गीत गाउने वा लयमा भन्ने","Sing or chant after hearing a teacher or recording"],
    ["वर्णमाला","साना र ठूला अङ्ग्रेजी अक्षर पढ्ने","Read lowercase and uppercase letters"],
    ["वर्णमाला","ध्वनि जोडेर शब्द र वाक्य पढ्ने","Combine sounds to read words and sentences"],
    ["वर्णमाला","चित्रको सहायताले परिचित शब्द पढ्ने","Identify and read familiar words with picture cues"],
    ["वर्णमाला","मिल्दो तुक र तालमा कविता वा लयात्मक पाठ भन्ने","Recite rhymes and chants with the right sound pattern and beat"],
    ["वर्णमाला","कक्षाअनुसारका शब्दको अर्थ बुझ्ने","Explain or recognize the meaning of grade-level vocabulary"],
    ["वर्णमाला","रेखा, वक्र र वृत्त कोर्न पेन्सिल ठीकसँग समात्ने","Grip a pencil properly to draw lines, curves and circles"],
    ["वर्णमाला","रेखा र ढाँचा कोर्दै आँखा र हातको तालमेल विकास गर्ने","Coordinate hand and eye movements by drawing lines and patterns"],
    ["वर्णमाला","अक्षरको खाका उतार्ने र आफैँ लेख्ने","Trace letters and then write them"],
    ["वर्णमाला","साना र ठूला अक्षर उचित आकारमा बनाउने","Form lowercase and uppercase letters with consistent shape and size"],
    ["वर्णमाला","सफा र बुझिने हस्तलेखन देखाउने","Write by hand clearly and legibly"],
    ["म र मेरो परिवार","सुनेका ध्वनि दोहोर्‍याउने, चिन्ने र छुट्याउने","Copy, recognize and distinguish sounds"],
    ["म र मेरो परिवार","छुट्टाछुट्टै ध्वनि जोडेर एक अक्षरखण्डको शब्द बनाउने","Combine separate sounds into a one-syllable word"],
    ["म र मेरो परिवार","सुनेको सामग्री वा शिक्षकलाई बोली वा इशाराले प्रतिक्रिया दिने","Respond to the recording or teacher with words or gestures"],
    ["म र मेरो परिवार","सुनेर चित्र बनाउने वा जोडा मिलाउने जस्ता काम गर्ने","Complete listening activities such as drawing and matching"],
    ["म र मेरो परिवार","ध्वनि र शब्दको नक्कल गरी उच्चारण गर्ने","Repeat and produce sounds and words aloud"],
    ["म र मेरो परिवार","कक्षाअनुसारका शब्द सही उच्चारण गर्ने","Say grade-level words with accurate pronunciation"],
    ["म र मेरो परिवार","छोटा शब्द वा पदावलीमा आफ्नो नाम, ठेगाना वा परिवारबारे बताउने","Use short phrases to give basic personal details"],
    ["म र मेरो परिवार","छोटा र सरल प्रश्न सोध्ने तथा जवाफ दिने","Pose and answer brief, simple questions"],
    ["म र मेरो परिवार","शिक्षक वा रेकर्डिङ सुनेर गीत गाउने वा लयमा भन्ने","Sing or chant after hearing a teacher or recording"],
    ["म र मेरो परिवार","ध्वनि जोडेर शब्द र वाक्य पढ्ने","Combine sounds to read words and sentences"],
    ["म र मेरो परिवार","चित्रको सहायताले परिचित शब्द पढ्ने","Identify and read familiar words with picture cues"],
    ["म र मेरो परिवार","मिल्दो तुक र तालमा कविता वा लयात्मक पाठ भन्ने","Recite rhymes and chants with the right sound pattern and beat"],
    ["म र मेरो परिवार","कक्षाअनुसारका शब्दको अर्थ बुझ्ने","Explain or recognize the meaning of grade-level vocabulary"],
    ["म र मेरो परिवार","शब्द, सरल वाक्य र छोटा अनुच्छेद सही पढ्ने","Read words, simple sentences and short passages accurately"],
    ["म र मेरो परिवार","रेखा, वक्र र वृत्त कोर्न पेन्सिल ठीकसँग समात्ने","Grip a pencil properly to draw lines, curves and circles"],
    ["म र मेरो परिवार","रेखा र ढाँचा कोर्दै आँखा र हातको तालमेल विकास गर्ने","Coordinate hand and eye movements by drawing lines and patterns"],
    ["म र मेरो परिवार","अक्षरको खाका उतार्ने र आफैँ लेख्ने","Trace letters and then write them"],
    ["म र मेरो परिवार","सफा र बुझिने हस्तलेखन देखाउने","Write by hand clearly and legibly"],
    ["मेरो दैनिक जीवन","तुक मिल्ने शब्द चिन्ने र भन्ने","Spot and produce words that rhyme"],
    ["मेरो दैनिक जीवन","सुनेको शब्दसँग छापिएको शब्द मिलाउने","Match a word heard aloud to its written form"],
    ["मेरो दैनिक जीवन","शब्द र सरल अभिव्यक्ति चिनेर बुझ्ने","Recognize and understand words and simple phrases"],
    ["मेरो दैनिक जीवन","सुनेको सामग्री वा शिक्षकलाई बोली वा इशाराले प्रतिक्रिया दिने","Respond to the recording or teacher with words or gestures"],
    ["मेरो दैनिक जीवन","सुनेर चित्र बनाउने वा जोडा मिलाउने जस्ता काम गर्ने","Complete listening activities such as drawing and matching"],
    ["मेरो दैनिक जीवन","ध्वनि र शब्दको नक्कल गरी उच्चारण गर्ने","Repeat and produce sounds and words aloud"],
    ["मेरो दैनिक जीवन","कक्षाअनुसारका शब्द सही उच्चारण गर्ने","Say grade-level words with accurate pronunciation"],
    ["मेरो दैनिक जीवन","छोटा र सरल प्रश्न सोध्ने तथा जवाफ दिने","Pose and answer brief, simple questions"],
    ["मेरो दैनिक जीवन","शिक्षक वा रेकर्डिङ सुनेर गीत गाउने वा लयमा भन्ने","Sing or chant after hearing a teacher or recording"],
    ["मेरो दैनिक जीवन","ध्वनि जोडेर शब्द र वाक्य पढ्ने","Combine sounds to read words and sentences"],
    ["मेरो दैनिक जीवन","चित्रको सहायताले परिचित शब्द पढ्ने","Identify and read familiar words with picture cues"],
    ["मेरो दैनिक जीवन","मिल्दो तुक र तालमा कविता वा लयात्मक पाठ भन्ने","Recite rhymes and chants with the right sound pattern and beat"],
    ["मेरो दैनिक जीवन","कक्षाअनुसारका शब्दको अर्थ बुझ्ने","Explain or recognize the meaning of grade-level vocabulary"],
    ["मेरो दैनिक जीवन","शब्द, सरल वाक्य र छोटा अनुच्छेद सही पढ्ने","Read words, simple sentences and short passages accurately"],
    ["मेरो दैनिक जीवन","शब्दको हिज्जे मिलाएर लेख्ने","Spell the words correctly in writing"],
    ["मेरो दैनिक जीवन","सरल पदावली र वाक्य आफैँ लेख्ने","Write simple phrases and sentences independently"],
    ["मेरो दैनिक जीवन","सफा र बुझिने हस्तलेखन देखाउने","Write by hand clearly and legibly"],
    ["हाम्रो विद्यालय","शब्द र सरल अभिव्यक्ति चिनेर बुझ्ने","Recognize and understand words and simple phrases"],
    ["हाम्रो विद्यालय","सुनेको सामग्री वा शिक्षकलाई बोली वा इशाराले प्रतिक्रिया दिने","Respond to the recording or teacher with words or gestures"],
    ["हाम्रो विद्यालय","सरल निर्देशन र प्रश्नमा प्रतिक्रिया दिने","Respond to straightforward instructions and questions"],
    ["हाम्रो विद्यालय","सुनेर चित्र बनाउने वा जोडा मिलाउने जस्ता काम गर्ने","Complete listening activities such as drawing and matching"],
    ["हाम्रो विद्यालय","ध्वनि र शब्दको नक्कल गरी उच्चारण गर्ने","Repeat and produce sounds and words aloud"],
    ["हाम्रो विद्यालय","कक्षाअनुसारका शब्द सही उच्चारण गर्ने","Say grade-level words with accurate pronunciation"],
    ["हाम्रो विद्यालय","छोटा र सरल प्रश्न सोध्ने तथा जवाफ दिने","Pose and answer brief, simple questions"],
    ["हाम्रो विद्यालय","शिक्षक वा रेकर्डिङ सुनेर गीत गाउने वा लयमा भन्ने","Sing or chant after hearing a teacher or recording"],
    ["हाम्रो विद्यालय","ध्वनि जोडेर शब्द र वाक्य पढ्ने","Combine sounds to read words and sentences"],
    ["हाम्रो विद्यालय","चित्रको सहायताले परिचित शब्द पढ्ने","Identify and read familiar words with picture cues"],
    ["हाम्रो विद्यालय","मिल्दो तुक र तालमा कविता वा लयात्मक पाठ भन्ने","Recite rhymes and chants with the right sound pattern and beat"],
    ["हाम्रो विद्यालय","कक्षाअनुसारका शब्दको अर्थ बुझ्ने","Explain or recognize the meaning of grade-level vocabulary"],
    ["हाम्रो विद्यालय","शब्द, सरल वाक्य र छोटा अनुच्छेद सही पढ्ने","Read words, simple sentences and short passages accurately"],
    ["हाम्रो विद्यालय","सरल वाक्यबाट चाहिएको जानकारी निकाल्ने","Find a requested detail in a simple sentence"],
    ["हाम्रो विद्यालय","बायाँबाट दायाँ सोझो लाइनमा शब्दबीच मिल्दो खाली ठाउँ राखेर लेख्ने","Write left to right on one line with even gaps between words"],
    ["हाम्रो विद्यालय","परिचित अक्षर, बारम्बार आउने शब्द र पदावली सही सार्ने र फेरि लेख्ने","Copy and reproduce letters and common familiar words and phrases accurately"],
    ["हाम्रो विद्यालय","अक्षर मिलाएर शब्द बनाउने र शब्द मिलाएर सरल वाक्य बनाउने","Arrange letters into words and order words to build a simple sentence"],
    ["हाम्रो विद्यालय","शब्दको हिज्जे मिलाएर लेख्ने","Spell the words correctly in writing"],
    ["हाम्रो विद्यालय","सरल पदावली र वाक्य आफैँ लेख्ने","Write simple phrases and sentences independently"],
    ["हाम्रो विद्यालय","आफ्नो नाम, ठेगाना, उमेरजस्ता आधारभूत जानकारी लेख्ने","Write basic personal details such as name, address and age"],
    ["हाम्रो विद्यालय","सफा र बुझिने हस्तलेखन देखाउने","Write by hand clearly and legibly"],
    ["हाम्रो वातावरण","सुनेको शब्दसँग छापिएको शब्द मिलाउने","Match a word heard aloud to its written form"],
    ["हाम्रो वातावरण","शब्द र सरल अभिव्यक्ति चिनेर बुझ्ने","Recognize and understand words and simple phrases"],
    ["हाम्रो वातावरण","सुनेको सामग्री वा शिक्षकलाई बोली वा इशाराले प्रतिक्रिया दिने","Respond to the recording or teacher with words or gestures"],
    ["हाम्रो वातावरण","सुनेर चित्र बनाउने वा जोडा मिलाउने जस्ता काम गर्ने","Complete listening activities such as drawing and matching"],
    ["हाम्रो वातावरण","कक्षाअनुसारका शब्द सही उच्चारण गर्ने","Say grade-level words with accurate pronunciation"],
    ["हाम्रो वातावरण","छोटा र सरल प्रश्न सोध्ने तथा जवाफ दिने","Pose and answer brief, simple questions"],
    ["हाम्रो वातावरण","शिक्षक वा रेकर्डिङ सुनेर गीत गाउने वा लयमा भन्ने","Sing or chant after hearing a teacher or recording"],
    ["हाम्रो वातावरण","मानिस, वस्तु र ठाउँको नाम भन्ने र विशेषणले वर्णन गर्ने","Name people, things and places and describe them using adjectives"],
    ["हाम्रो वातावरण","ध्वनि जोडेर शब्द र वाक्य पढ्ने","Combine sounds to read words and sentences"],
    ["हाम्रो वातावरण","चित्रको सहायताले परिचित शब्द पढ्ने","Identify and read familiar words with picture cues"],
    ["हाम्रो वातावरण","मिल्दो तुक र तालमा कविता वा लयात्मक पाठ भन्ने","Recite rhymes and chants with the right sound pattern and beat"],
    ["हाम्रो वातावरण","कक्षाअनुसारका शब्दको अर्थ बुझ्ने","Explain or recognize the meaning of grade-level vocabulary"],
    ["हाम्रो वातावरण","शब्द, सरल वाक्य र छोटा अनुच्छेद सही पढ्ने","Read words, simple sentences and short passages accurately"],
    ["हाम्रो वातावरण","सरल वाक्यबाट चाहिएको जानकारी निकाल्ने","Find a requested detail in a simple sentence"],
    ["हाम्रो वातावरण","बोलेर, जोडा मिलाएर वा काम गरेर बुझेको देखाउने","Show comprehension through spoken answers, matching or actions"],
    ["हाम्रो वातावरण","बायाँबाट दायाँ सोझो लाइनमा शब्दबीच मिल्दो खाली ठाउँ राखेर लेख्ने","Write left to right on one line with even gaps between words"],
    ["हाम्रो वातावरण","परिचित अक्षर, बारम्बार आउने शब्द र पदावली सही सार्ने र फेरि लेख्ने","Copy and reproduce letters and common familiar words and phrases accurately"],
    ["हाम्रो वातावरण","अक्षर मिलाएर शब्द बनाउने र शब्द मिलाएर सरल वाक्य बनाउने","Arrange letters into words and order words to build a simple sentence"],
    ["हाम्रो वातावरण","शब्दको हिज्जे मिलाएर लेख्ने","Spell the words correctly in writing"],
    ["हाम्रो वातावरण","सरल पदावली र वाक्य आफैँ लेख्ने","Write simple phrases and sentences independently"],
    ["हाम्रो वातावरण","सफा र बुझिने हस्तलेखन देखाउने","Write by hand clearly and legibly"],
    ["मेरा सरसामान","सुनेको शब्दसँग छापिएको शब्द मिलाउने","Match a word heard aloud to its written form"],
    ["मेरा सरसामान","शब्द र सरल अभिव्यक्ति चिनेर बुझ्ने","Recognize and understand words and simple phrases"],
    ["मेरा सरसामान","सुनेको सामग्री वा शिक्षकलाई बोली वा इशाराले प्रतिक्रिया दिने","Respond to the recording or teacher with words or gestures"],
    ["मेरा सरसामान","सरल निर्देशन र प्रश्नमा प्रतिक्रिया दिने","Respond to straightforward instructions and questions"],
    ["मेरा सरसामान","सुनेर चित्र बनाउने वा जोडा मिलाउने जस्ता काम गर्ने","Complete listening activities such as drawing and matching"],
    ["मेरा सरसामान","कक्षाअनुसारका शब्द सही उच्चारण गर्ने","Say grade-level words with accurate pronunciation"],
    ["मेरा सरसामान","छोटा र सरल प्रश्न सोध्ने तथा जवाफ दिने","Pose and answer brief, simple questions"],
    ["मेरा सरसामान","शिक्षक वा रेकर्डिङ सुनेर गीत गाउने वा लयमा भन्ने","Sing or chant after hearing a teacher or recording"],
    ["मेरा सरसामान","मानिस, वस्तु र ठाउँको नाम भन्ने र विशेषणले वर्णन गर्ने","Name people, things and places and describe them using adjectives"],
    ["मेरा सरसामान","चित्रको सहायताले परिचित शब्द पढ्ने","Identify and read familiar words with picture cues"],
    ["मेरा सरसामान","मिल्दो तुक र तालमा कविता वा लयात्मक पाठ भन्ने","Recite rhymes and chants with the right sound pattern and beat"],
    ["मेरा सरसामान","कक्षाअनुसारका शब्दको अर्थ बुझ्ने","Explain or recognize the meaning of grade-level vocabulary"],
    ["मेरा सरसामान","शब्द, सरल वाक्य र छोटा अनुच्छेद सही पढ्ने","Read words, simple sentences and short passages accurately"],
    ["मेरा सरसामान","सरल वाक्यबाट चाहिएको जानकारी निकाल्ने","Find a requested detail in a simple sentence"],
    ["मेरा सरसामान","बोलेर, जोडा मिलाएर वा काम गरेर बुझेको देखाउने","Show comprehension through spoken answers, matching or actions"],
    ["मेरा सरसामान","बायाँबाट दायाँ सोझो लाइनमा शब्दबीच मिल्दो खाली ठाउँ राखेर लेख्ने","Write left to right on one line with even gaps between words"],
    ["मेरा सरसामान","परिचित अक्षर, बारम्बार आउने शब्द र पदावली सही सार्ने र फेरि लेख्ने","Copy and reproduce letters and common familiar words and phrases accurately"],
    ["मेरा सरसामान","अक्षर मिलाएर शब्द बनाउने र शब्द मिलाएर सरल वाक्य बनाउने","Arrange letters into words and order words to build a simple sentence"],
    ["मेरा सरसामान","शब्दको हिज्जे मिलाएर लेख्ने","Spell the words correctly in writing"],
    ["मेरा सरसामान","सरल पदावली र वाक्य आफैँ लेख्ने","Write simple phrases and sentences independently"],
    ["मेरा सरसामान","सफा र बुझिने हस्तलेखन देखाउने","Write by hand clearly and legibly"],
    ["हाम्रो संस्कृति","सुनेको शब्दसँग छापिएको शब्द मिलाउने","Match a word heard aloud to its written form"],
    ["हाम्रो संस्कृति","शब्द र सरल अभिव्यक्ति चिनेर बुझ्ने","Recognize and understand words and simple phrases"],
    ["हाम्रो संस्कृति","सुनेको सामग्री वा शिक्षकलाई बोली वा इशाराले प्रतिक्रिया दिने","Respond to the recording or teacher with words or gestures"],
    ["हाम्रो संस्कृति","सरल निर्देशन र प्रश्नमा प्रतिक्रिया दिने","Respond to straightforward instructions and questions"],
    ["हाम्रो संस्कृति","सुनेर चित्र बनाउने वा जोडा मिलाउने जस्ता काम गर्ने","Complete listening activities such as drawing and matching"],
    ["हाम्रो संस्कृति","कक्षाअनुसारका शब्द सही उच्चारण गर्ने","Say grade-level words with accurate pronunciation"],
    ["हाम्रो संस्कृति","छोटा शब्द वा पदावलीमा आफ्नो नाम, ठेगाना वा परिवारबारे बताउने","Use short phrases to give basic personal details"],
    ["हाम्रो संस्कृति","छोटा र सरल प्रश्न सोध्ने तथा जवाफ दिने","Pose and answer brief, simple questions"],
    ["हाम्रो संस्कृति","शिक्षक वा रेकर्डिङ सुनेर गीत गाउने वा लयमा भन्ने","Sing or chant after hearing a teacher or recording"],
    ["हाम्रो संस्कृति","चित्रको सहायताले परिचित शब्द पढ्ने","Identify and read familiar words with picture cues"],
    ["हाम्रो संस्कृति","मिल्दो तुक र तालमा कविता वा लयात्मक पाठ भन्ने","Recite rhymes and chants with the right sound pattern and beat"],
    ["हाम्रो संस्कृति","कक्षाअनुसारका शब्दको अर्थ बुझ्ने","Explain or recognize the meaning of grade-level vocabulary"],
    ["हाम्रो संस्कृति","शब्द, सरल वाक्य र छोटा अनुच्छेद सही पढ्ने","Read words, simple sentences and short passages accurately"],
    ["हाम्रो संस्कृति","सरल वाक्यबाट चाहिएको जानकारी निकाल्ने","Find a requested detail in a simple sentence"],
    ["हाम्रो संस्कृति","बोलेर, जोडा मिलाएर वा काम गरेर बुझेको देखाउने","Show comprehension through spoken answers, matching or actions"],
    ["हाम्रो संस्कृति","बायाँबाट दायाँ सोझो लाइनमा शब्दबीच मिल्दो खाली ठाउँ राखेर लेख्ने","Write left to right on one line with even gaps between words"],
    ["हाम्रो संस्कृति","परिचित अक्षर, बारम्बार आउने शब्द र पदावली सही सार्ने र फेरि लेख्ने","Copy and reproduce letters and common familiar words and phrases accurately"],
    ["हाम्रो संस्कृति","अक्षर मिलाएर शब्द बनाउने र शब्द मिलाएर सरल वाक्य बनाउने","Arrange letters into words and order words to build a simple sentence"],
    ["हाम्रो संस्कृति","शब्दको हिज्जे मिलाएर लेख्ने","Spell the words correctly in writing"],
    ["हाम्रो संस्कृति","सरल पदावली र वाक्य आफैँ लेख्ने","Write simple phrases and sentences independently"],
    ["हाम्रो संस्कृति","आफ्नो नाम, ठेगाना, उमेरजस्ता आधारभूत जानकारी लेख्ने","Write basic personal details such as name, address and age"],
    ["हाम्रो संस्कृति","सफा र बुझिने हस्तलेखन देखाउने","Write by hand clearly and legibly"],
    ["सञ्चार प्रविधि र बजार","सुनेको शब्दसँग छापिएको शब्द मिलाउने","Match a word heard aloud to its written form"],
    ["सञ्चार प्रविधि र बजार","शब्द र सरल अभिव्यक्ति चिनेर बुझ्ने","Recognize and understand words and simple phrases"],
    ["सञ्चार प्रविधि र बजार","सुनेको सामग्री वा शिक्षकलाई बोली वा इशाराले प्रतिक्रिया दिने","Respond to the recording or teacher with words or gestures"],
    ["सञ्चार प्रविधि र बजार","सरल निर्देशन र प्रश्नमा प्रतिक्रिया दिने","Respond to straightforward instructions and questions"],
    ["सञ्चार प्रविधि र बजार","सुनेर चित्र बनाउने वा जोडा मिलाउने जस्ता काम गर्ने","Complete listening activities such as drawing and matching"],
    ["सञ्चार प्रविधि र बजार","कक्षाअनुसारका शब्द सही उच्चारण गर्ने","Say grade-level words with accurate pronunciation"],
    ["सञ्चार प्रविधि र बजार","छोटा शब्द वा पदावलीमा आफ्नो नाम, ठेगाना वा परिवारबारे बताउने","Use short phrases to give basic personal details"],
    ["सञ्चार प्रविधि र बजार","छोटा र सरल प्रश्न सोध्ने तथा जवाफ दिने","Pose and answer brief, simple questions"],
    ["सञ्चार प्रविधि र बजार","शिक्षक वा रेकर्डिङ सुनेर गीत गाउने वा लयमा भन्ने","Sing or chant after hearing a teacher or recording"],
    ["सञ्चार प्रविधि र बजार","चित्रको सहायताले परिचित शब्द पढ्ने","Identify and read familiar words with picture cues"],
    ["सञ्चार प्रविधि र बजार","मिल्दो तुक र तालमा कविता वा लयात्मक पाठ भन्ने","Recite rhymes and chants with the right sound pattern and beat"],
    ["सञ्चार प्रविधि र बजार","कक्षाअनुसारका शब्दको अर्थ बुझ्ने","Explain or recognize the meaning of grade-level vocabulary"],
    ["सञ्चार प्रविधि र बजार","शब्द, सरल वाक्य र छोटा अनुच्छेद सही पढ्ने","Read words, simple sentences and short passages accurately"],
    ["सञ्चार प्रविधि र बजार","सरल वाक्यबाट चाहिएको जानकारी निकाल्ने","Find a requested detail in a simple sentence"],
    ["सञ्चार प्रविधि र बजार","बोलेर, जोडा मिलाएर वा काम गरेर बुझेको देखाउने","Show comprehension through spoken answers, matching or actions"],
    ["सञ्चार प्रविधि र बजार","बायाँबाट दायाँ सोझो लाइनमा शब्दबीच मिल्दो खाली ठाउँ राखेर लेख्ने","Write left to right on one line with even gaps between words"],
    ["सञ्चार प्रविधि र बजार","परिचित अक्षर, बारम्बार आउने शब्द र पदावली सही सार्ने र फेरि लेख्ने","Copy and reproduce letters and common familiar words and phrases accurately"],
    ["सञ्चार प्रविधि र बजार","अक्षर मिलाएर शब्द बनाउने र शब्द मिलाएर सरल वाक्य बनाउने","Arrange letters into words and order words to build a simple sentence"],
    ["सञ्चार प्रविधि र बजार","शब्दको हिज्जे मिलाएर लेख्ने","Spell the words correctly in writing"],
    ["सञ्चार प्रविधि र बजार","सरल पदावली र वाक्य आफैँ लेख्ने","Write simple phrases and sentences independently"],
    ["सञ्चार प्रविधि र बजार","सफा र बुझिने हस्तलेखन देखाउने","Write by hand clearly and legibly"],
    ["फलफूल र तरकारी","सुनेको शब्दसँग छापिएको शब्द मिलाउने","Match a word heard aloud to its written form"],
    ["फलफूल र तरकारी","शब्द र सरल अभिव्यक्ति चिनेर बुझ्ने","Recognize and understand words and simple phrases"],
    ["फलफूल र तरकारी","सुनेको सामग्री वा शिक्षकलाई बोली वा इशाराले प्रतिक्रिया दिने","Respond to the recording or teacher with words or gestures"],
    ["फलफूल र तरकारी","सुनेर चित्र बनाउने वा जोडा मिलाउने जस्ता काम गर्ने","Complete listening activities such as drawing and matching"],
    ["फलफूल र तरकारी","कक्षाअनुसारका शब्द सही उच्चारण गर्ने","Say grade-level words with accurate pronunciation"],
    ["फलफूल र तरकारी","छोटा र सरल प्रश्न सोध्ने तथा जवाफ दिने","Pose and answer brief, simple questions"],
    ["फलफूल र तरकारी","शिक्षक वा रेकर्डिङ सुनेर गीत गाउने वा लयमा भन्ने","Sing or chant after hearing a teacher or recording"],
    ["फलफूल र तरकारी","मानिस, वस्तु र ठाउँको नाम भन्ने र विशेषणले वर्णन गर्ने","Name people, things and places and describe them using adjectives"],
    ["फलफूल र तरकारी","चित्रको सहायताले परिचित शब्द पढ्ने","Identify and read familiar words with picture cues"],
    ["फलफूल र तरकारी","मिल्दो तुक र तालमा कविता वा लयात्मक पाठ भन्ने","Recite rhymes and chants with the right sound pattern and beat"],
    ["फलफूल र तरकारी","कक्षाअनुसारका शब्दको अर्थ बुझ्ने","Explain or recognize the meaning of grade-level vocabulary"],
    ["फलफूल र तरकारी","शब्द, सरल वाक्य र छोटा अनुच्छेद सही पढ्ने","Read words, simple sentences and short passages accurately"],
    ["फलफूल र तरकारी","सरल वाक्यबाट चाहिएको जानकारी निकाल्ने","Find a requested detail in a simple sentence"],
    ["फलफूल र तरकारी","बोलेर, जोडा मिलाएर वा काम गरेर बुझेको देखाउने","Show comprehension through spoken answers, matching or actions"],
    ["फलफूल र तरकारी","बायाँबाट दायाँ सोझो लाइनमा शब्दबीच मिल्दो खाली ठाउँ राखेर लेख्ने","Write left to right on one line with even gaps between words"],
    ["फलफूल र तरकारी","परिचित अक्षर, बारम्बार आउने शब्द र पदावली सही सार्ने र फेरि लेख्ने","Copy and reproduce letters and common familiar words and phrases accurately"],
    ["फलफूल र तरकारी","अक्षर मिलाएर शब्द बनाउने र शब्द मिलाएर सरल वाक्य बनाउने","Arrange letters into words and order words to build a simple sentence"],
    ["फलफूल र तरकारी","शब्दको हिज्जे मिलाएर लेख्ने","Spell the words correctly in writing"],
    ["फलफूल र तरकारी","सरल पदावली र वाक्य आफैँ लेख्ने","Write simple phrases and sentences independently"],
    ["फलफूल र तरकारी","सफा र बुझिने हस्तलेखन देखाउने","Write by hand clearly and legibly"],
    ["रुचि र सोख","शब्द र सरल अभिव्यक्ति चिनेर बुझ्ने","Recognize and understand words and simple phrases"],
    ["रुचि र सोख","सुनेको सामग्री वा शिक्षकलाई बोली वा इशाराले प्रतिक्रिया दिने","Respond to the recording or teacher with words or gestures"],
    ["रुचि र सोख","सुनेर चित्र बनाउने वा जोडा मिलाउने जस्ता काम गर्ने","Complete listening activities such as drawing and matching"],
    ["रुचि र सोख","कक्षाअनुसारका शब्द सही उच्चारण गर्ने","Say grade-level words with accurate pronunciation"],
    ["रुचि र सोख","छोटा र सरल प्रश्न सोध्ने तथा जवाफ दिने","Pose and answer brief, simple questions"],
    ["रुचि र सोख","शिक्षक वा रेकर्डिङ सुनेर गीत गाउने वा लयमा भन्ने","Sing or chant after hearing a teacher or recording"],
    ["रुचि र सोख","चित्रको सहायताले परिचित शब्द पढ्ने","Identify and read familiar words with picture cues"],
    ["रुचि र सोख","मिल्दो तुक र तालमा कविता वा लयात्मक पाठ भन्ने","Recite rhymes and chants with the right sound pattern and beat"],
    ["रुचि र सोख","कक्षाअनुसारका शब्दको अर्थ बुझ्ने","Explain or recognize the meaning of grade-level vocabulary"],
    ["रुचि र सोख","शब्द, सरल वाक्य र छोटा अनुच्छेद सही पढ्ने","Read words, simple sentences and short passages accurately"],
    ["रुचि र सोख","सरल वाक्यबाट चाहिएको जानकारी निकाल्ने","Find a requested detail in a simple sentence"],
    ["रुचि र सोख","बोलेर, जोडा मिलाएर वा काम गरेर बुझेको देखाउने","Show comprehension through spoken answers, matching or actions"],
    ["रुचि र सोख","बायाँबाट दायाँ सोझो लाइनमा शब्दबीच मिल्दो खाली ठाउँ राखेर लेख्ने","Write left to right on one line with even gaps between words"],
    ["रुचि र सोख","परिचित अक्षर, बारम्बार आउने शब्द र पदावली सही सार्ने र फेरि लेख्ने","Copy and reproduce letters and common familiar words and phrases accurately"],
    ["रुचि र सोख","अक्षर मिलाएर शब्द बनाउने र शब्द मिलाएर सरल वाक्य बनाउने","Arrange letters into words and order words to build a simple sentence"],
    ["रुचि र सोख","शब्दको हिज्जे मिलाएर लेख्ने","Spell the words correctly in writing"],
    ["रुचि र सोख","सरल पदावली र वाक्य आफैँ लेख्ने","Write simple phrases and sentences independently"],
    ["रुचि र सोख","सफा र बुझिने हस्तलेखन देखाउने","Write by hand clearly and legibly"],
    ["चराचुरुङ्गी र जनावर","सुनेको शब्दसँग छापिएको शब्द मिलाउने","Match a word heard aloud to its written form"],
    ["चराचुरुङ्गी र जनावर","शब्द र सरल अभिव्यक्ति चिनेर बुझ्ने","Recognize and understand words and simple phrases"],
    ["चराचुरुङ्गी र जनावर","सुनेको सामग्री वा शिक्षकलाई बोली वा इशाराले प्रतिक्रिया दिने","Respond to the recording or teacher with words or gestures"],
    ["चराचुरुङ्गी र जनावर","सरल निर्देशन र प्रश्नमा प्रतिक्रिया दिने","Respond to straightforward instructions and questions"],
    ["चराचुरुङ्गी र जनावर","सुनेर चित्र बनाउने वा जोडा मिलाउने जस्ता काम गर्ने","Complete listening activities such as drawing and matching"],
    ["चराचुरुङ्गी र जनावर","कक्षाअनुसारका शब्द सही उच्चारण गर्ने","Say grade-level words with accurate pronunciation"],
    ["चराचुरुङ्गी र जनावर","छोटा शब्द वा पदावलीमा आफ्नो नाम, ठेगाना वा परिवारबारे बताउने","Use short phrases to give basic personal details"],
    ["चराचुरुङ्गी र जनावर","छोटा र सरल प्रश्न सोध्ने तथा जवाफ दिने","Pose and answer brief, simple questions"],
    ["चराचुरुङ्गी र जनावर","शिक्षक वा रेकर्डिङ सुनेर गीत गाउने वा लयमा भन्ने","Sing or chant after hearing a teacher or recording"],
    ["चराचुरुङ्गी र जनावर","मानिस, वस्तु र ठाउँको नाम भन्ने र विशेषणले वर्णन गर्ने","Name people, things and places and describe them using adjectives"],
    ["चराचुरुङ्गी र जनावर","चित्रको सहायताले परिचित शब्द पढ्ने","Identify and read familiar words with picture cues"],
    ["चराचुरुङ्गी र जनावर","मिल्दो तुक र तालमा कविता वा लयात्मक पाठ भन्ने","Recite rhymes and chants with the right sound pattern and beat"],
    ["चराचुरुङ्गी र जनावर","कक्षाअनुसारका शब्दको अर्थ बुझ्ने","Explain or recognize the meaning of grade-level vocabulary"],
    ["चराचुरुङ्गी र जनावर","शब्द, सरल वाक्य र छोटा अनुच्छेद सही पढ्ने","Read words, simple sentences and short passages accurately"],
    ["चराचुरुङ्गी र जनावर","सरल वाक्यबाट चाहिएको जानकारी निकाल्ने","Find a requested detail in a simple sentence"],
    ["चराचुरुङ्गी र जनावर","बोलेर, जोडा मिलाएर वा काम गरेर बुझेको देखाउने","Show comprehension through spoken answers, matching or actions"],
    ["चराचुरुङ्गी र जनावर","बायाँबाट दायाँ सोझो लाइनमा शब्दबीच मिल्दो खाली ठाउँ राखेर लेख्ने","Write left to right on one line with even gaps between words"],
    ["चराचुरुङ्गी र जनावर","परिचित अक्षर, बारम्बार आउने शब्द र पदावली सही सार्ने र फेरि लेख्ने","Copy and reproduce letters and common familiar words and phrases accurately"],
    ["चराचुरुङ्गी र जनावर","अक्षर मिलाएर शब्द बनाउने र शब्द मिलाएर सरल वाक्य बनाउने","Arrange letters into words and order words to build a simple sentence"],
    ["चराचुरुङ्गी र जनावर","शब्दको हिज्जे मिलाएर लेख्ने","Spell the words correctly in writing"],
    ["चराचुरुङ्गी र जनावर","सरल पदावली र वाक्य आफैँ लेख्ने","Write simple phrases and sentences independently"],
    ["चराचुरुङ्गी र जनावर","सफा र बुझिने हस्तलेखन देखाउने","Write by hand clearly and legibly"]
  ],
  // Class 1 Nepali assessment record, 2076 curriculum.
  '1:nepali': [
    ["म र मेरो परिवार","कुराकानी, संवाद र प्रश्नोत्तरमा प्रसङ्गअनुसार भाषा प्रयोग गर्ने"],
    ["म र मेरो परिवार","परिवारमा चल्ने शब्द चिन्ने र प्रयोग गर्ने"],
    ["म र मेरो परिवार","सङ्केत जोडेर आकृति र चित्र बनाउने"],
    ["म र मेरो परिवार","पाठका दैनिक प्रयोगका शब्द सुनेर दोहोर्‍याउने"],
    ["म र मेरो परिवार","चित्र, शीर्षक र पाठको सन्दर्भबाट छलफल तथा प्रश्नोत्तर गर्ने"],
    ["म र मेरो परिवार","पाठको परिवेश, पात्र र सन्दर्भ चिन्ने तथा तुलना गर्ने"],
    ["म र मेरो परिवार","चित्र र त्यससँग मिल्ने शब्द चिनेर प्रश्नोत्तर गर्ने"],
    ["म र मेरो परिवार","उचित पदसङ्गति र चिह्न प्रयोग गरी मौखिक तथा लिखित अभिव्यक्ति दिने"],
    ["हाम्रो वातावरण","कुराकानी, संवाद र प्रश्नोत्तरमा प्रसङ्गअनुसार भाषा प्रयोग गर्ने"],
    ["हाम्रो वातावरण","परिवारमा चल्ने शब्द चिन्ने र प्रयोग गर्ने"],
    ["हाम्रो वातावरण","सङ्केत जोडेर आकृति र चित्र बनाउने"],
    ["हाम्रो वातावरण","स्वर वर्ण चिन्ने र सही उच्चारण गर्ने"],
    ["हाम्रो वातावरण","पाठका दैनिक प्रयोगका शब्द सुनेर दोहोर्‍याउने"],
    ["हाम्रो वातावरण","पढेका वर्ण र मात्राको लेखन ढाँचा उतार्ने"],
    ["हाम्रो वातावरण","शब्दका अक्षर छुट्याउने र जोड्ने"],
    ["हाम्रो वातावरण","शब्दको सुरु र अन्त्यको ध्वनि चिन्ने र उच्चारण गर्ने"],
    ["हाम्रो वातावरण","चित्र, शीर्षक र पाठको सन्दर्भबाट छलफल तथा प्रश्नोत्तर गर्ने"],
    ["हाम्रो वातावरण","हर्ष, चिन्ता, घृणा, आश्चर्य र उत्सुकता बुझेर प्रतिक्रिया दिने"],
    ["हाम्रो वातावरण","पाठको परिवेश, पात्र र सन्दर्भ चिन्ने तथा तुलना गर्ने"],
    ["हाम्रो वातावरण","चित्र र त्यससँग मिल्ने शब्द चिनेर प्रश्नोत्तर गर्ने"],
    ["हाम्रो वातावरण","उचित पदसङ्गति र चिह्न प्रयोग गरी मौखिक तथा लिखित अभिव्यक्ति दिने"],
    ["हाम्रो वातावरण","क वर्ण र मात्रा चिनेपछि उच्चारण र वर्णविन्यास गर्ने"],
    ["मेरो सिर्जना","कुराकानी, संवाद र प्रश्नोत्तरमा प्रसङ्गअनुसार भाषा प्रयोग गर्ने"],
    ["मेरो सिर्जना","परिवारमा चल्ने शब्द चिन्ने र प्रयोग गर्ने"],
    ["मेरो सिर्जना","सङ्केत जोडेर आकृति र चित्र बनाउने"],
    ["मेरो सिर्जना","स्वर वर्ण चिन्ने र सही उच्चारण गर्ने"],
    ["मेरो सिर्जना","पाठका दैनिक प्रयोगका शब्द सुनेर दोहोर्‍याउने"],
    ["मेरो सिर्जना","पढेका वर्ण र मात्राको लेखन ढाँचा उतार्ने"],
    ["मेरो सिर्जना","शब्दका अक्षर छुट्याउने र जोड्ने"],
    ["मेरो सिर्जना","शब्दको सुरु र अन्त्यको ध्वनि चिन्ने र उच्चारण गर्ने"],
    ["मेरो सिर्जना","चित्र, शीर्षक र पाठको सन्दर्भबाट छलफल तथा प्रश्नोत्तर गर्ने"],
    ["मेरो सिर्जना","हर्ष, चिन्ता, घृणा, आश्चर्य र उत्सुकता बुझेर प्रतिक्रिया दिने"],
    ["मेरो सिर्जना","पाठको परिवेश, पात्र र सन्दर्भ चिन्ने तथा तुलना गर्ने"],
    ["मेरो सिर्जना","चित्र र त्यससँग मिल्ने शब्द चिनेर प्रश्नोत्तर गर्ने"],
    ["मेरो सिर्जना","उचित पदसङ्गति र चिह्न प्रयोग गरी मौखिक तथा लिखित अभिव्यक्ति दिने"],
    ["मेरो सिर्जना","पाठमा तोकिएका व्यञ्जन र मात्रा चिनेर उच्चारण तथा वर्ण विश्लेषण गर्ने"],
    ["मेरो दैनिक जीवन","कुराकानी, संवाद र प्रश्नोत्तरमा प्रसङ्गअनुसार भाषा प्रयोग गर्ने"],
    ["मेरो दैनिक जीवन","परिवारमा चल्ने शब्द चिन्ने र प्रयोग गर्ने"],
    ["मेरो दैनिक जीवन","सङ्केत जोडेर आकृति र चित्र बनाउने"],
    ["मेरो दैनिक जीवन","अ, आ, इ र ई स्वर वर्ण चिन्ने र उच्चारण गर्ने"],
    ["मेरो दैनिक जीवन","पाठका दैनिक प्रयोगका शब्द सुनेर दोहोर्‍याउने"],
    ["मेरो दैनिक जीवन","पढेका वर्ण र मात्राको लेखन ढाँचा उतार्ने"],
    ["मेरो दैनिक जीवन","शब्दका अक्षर छुट्याउने र जोड्ने"],
    ["मेरो दैनिक जीवन","शब्दको सुरु र अन्त्यको ध्वनि चिन्ने र उच्चारण गर्ने"],
    ["मेरो दैनिक जीवन","चित्र, शीर्षक र पाठको सन्दर्भबाट छलफल तथा प्रश्नोत्तर गर्ने"],
    ["मेरो दैनिक जीवन","पाठको परिवेश, पात्र र सन्दर्भ चिन्ने तथा तुलना गर्ने"],
    ["मेरो दैनिक जीवन","चित्र र त्यससँग मिल्ने शब्द चिनेर प्रश्नोत्तर गर्ने"],
    ["मेरो दैनिक जीवन","उचित पदसङ्गति र चिह्न प्रयोग गरी मौखिक तथा लिखित अभिव्यक्ति दिने"],
    ["हाम्रो समुदाय","कुराकानी, संवाद र प्रश्नोत्तरमा प्रसङ्गअनुसार भाषा प्रयोग गर्ने"],
    ["हाम्रो समुदाय","परिवारमा चल्ने शब्द चिन्ने र प्रयोग गर्ने"],
    ["हाम्रो समुदाय","सङ्केत जोडेर आकृति र चित्र बनाउने"],
    ["हाम्रो समुदाय","उ, ऊ, ऋ र ए स्वर वर्ण चिन्ने र उच्चारण गर्ने"],
    ["हाम्रो समुदाय","पाठका दैनिक प्रयोगका शब्द सुनेर दोहोर्‍याउने"],
    ["हाम्रो समुदाय","पढेका वर्ण र मात्राको लेखन ढाँचा उतार्ने"],
    ["हाम्रो समुदाय","शब्दका अक्षर छुट्याउने र जोड्ने"],
    ["हाम्रो समुदाय","शब्दको सुरु र अन्त्यको ध्वनि चिन्ने र उच्चारण गर्ने"],
    ["हाम्रो समुदाय","चित्र, शीर्षक र पाठको सन्दर्भबाट छलफल तथा प्रश्नोत्तर गर्ने"],
    ["हाम्रो समुदाय","हर्ष, चिन्ता, घृणा, आश्चर्य र उत्सुकता बुझेर प्रतिक्रिया दिने"],
    ["हाम्रो समुदाय","पाठको परिवेश, पात्र र सन्दर्भ चिन्ने तथा तुलना गर्ने"],
    ["हाम्रो समुदाय","चित्र र त्यससँग मिल्ने शब्द चिनेर प्रश्नोत्तर गर्ने"],
    ["हाम्रो समुदाय","उचित पदसङ्गति र चिह्न प्रयोग गरी मौखिक तथा लिखित अभिव्यक्ति दिने"],
    ["हाम्रो विद्यालय","कुराकानी, संवाद र प्रश्नोत्तरमा प्रसङ्गअनुसार भाषा प्रयोग गर्ने"],
    ["हाम्रो विद्यालय","परिवारमा चल्ने शब्द चिन्ने र प्रयोग गर्ने"],
    ["हाम्रो विद्यालय","सङ्केत जोडेर आकृति र चित्र बनाउने"],
    ["हाम्रो विद्यालय","ए, ओ, औ, अं र अः स्वर वर्ण चिन्ने र उच्चारण गर्ने"],
    ["हाम्रो विद्यालय","पाठका दैनिक प्रयोगका शब्द सुनेर दोहोर्‍याउने"],
    ["हाम्रो विद्यालय","पढेका वर्ण र मात्राको लेखन ढाँचा उतार्ने"],
    ["हाम्रो विद्यालय","शब्दका अक्षर छुट्याउने र जोड्ने"],
    ["हाम्रो विद्यालय","शब्दको सुरु र अन्त्यको ध्वनि चिन्ने र उच्चारण गर्ने"],
    ["हाम्रो विद्यालय","चित्र, शीर्षक र पाठको सन्दर्भबाट छलफल तथा प्रश्नोत्तर गर्ने"],
    ["हाम्रो विद्यालय","हर्ष, चिन्ता, घृणा, आश्चर्य र उत्सुकता बुझेर प्रतिक्रिया दिने"],
    ["हाम्रो विद्यालय","पाठको परिवेश, पात्र र सन्दर्भ चिन्ने तथा तुलना गर्ने"],
    ["हाम्रो विद्यालय","चित्र र त्यससँग मिल्ने शब्द चिनेर प्रश्नोत्तर गर्ने"],
    ["हाम्रो विद्यालय","उचित पदसङ्गति र चिह्न प्रयोग गरी मौखिक तथा लिखित अभिव्यक्ति दिने"],
    ["बोध र वाणी","कुराकानी, संवाद र प्रश्नोत्तरमा प्रसङ्गअनुसार भाषा प्रयोग गर्ने"],
    ["बोध र वाणी","परिवारमा चल्ने शब्द चिन्ने र प्रयोग गर्ने"],
    ["बोध र वाणी","सङ्केत जोडेर आकृति र चित्र बनाउने"],
    ["बोध र वाणी","स्वर वर्ण चिन्ने र सही उच्चारण गर्ने"],
    ["बोध र वाणी","पाठका दैनिक प्रयोगका शब्द सुनेर दोहोर्‍याउने"],
    ["बोध र वाणी","पढेका वर्ण र मात्राको लेखन ढाँचा उतार्ने"],
    ["बोध र वाणी","शब्दका अक्षर छुट्याउने र जोड्ने"],
    ["बोध र वाणी","शब्दको सुरु र अन्त्यको ध्वनि चिन्ने र उच्चारण गर्ने"],
    ["बोध र वाणी","चित्र, शीर्षक र पाठको सन्दर्भबाट छलफल तथा प्रश्नोत्तर गर्ने"],
    ["बोध र वाणी","हर्ष, चिन्ता, घृणा, आश्चर्य र उत्सुकता बुझेर प्रतिक्रिया दिने"],
    ["बोध र वाणी","पाठको परिवेश, पात्र र सन्दर्भ चिन्ने तथा तुलना गर्ने"],
    ["बोध र वाणी","चित्र र त्यससँग मिल्ने शब्द चिनेर प्रश्नोत्तर गर्ने"],
    ["बोध र वाणी","उचित पदसङ्गति र चिह्न प्रयोग गरी मौखिक तथा लिखित अभिव्यक्ति दिने"],
    ["बोध र वाणी","ङ, च, छ, ज, झ र ट व्यञ्जन र मात्रा चिन्ने, उच्चारण गर्ने र लेख्ने"],
    ["बोध र वाणी","पाठसामग्री पढेर नयाँ शब्द चिन्ने, अर्थ बुझ्ने र प्रयोग गर्ने"],
    ["हाम्रो संस्कृति","कुराकानी, संवाद र प्रश्नोत्तरमा प्रसङ्गअनुसार भाषा प्रयोग गर्ने"],
    ["हाम्रो संस्कृति","परिवारमा चल्ने शब्द चिन्ने र प्रयोग गर्ने"],
    ["हाम्रो संस्कृति","सङ्केत जोडेर आकृति र चित्र बनाउने"],
    ["हाम्रो संस्कृति","स्वर वर्ण चिन्ने र सही उच्चारण गर्ने"],
    ["हाम्रो संस्कृति","पाठका दैनिक प्रयोगका शब्द सुनेर दोहोर्‍याउने"],
    ["हाम्रो संस्कृति","पढेका वर्ण र मात्राको लेखन ढाँचा उतार्ने"],
    ["हाम्रो संस्कृति","शब्दका अक्षर छुट्याउने र जोड्ने"],
    ["हाम्रो संस्कृति","शब्दको सुरु र अन्त्यको ध्वनि चिन्ने र उच्चारण गर्ने"],
    ["हाम्रो संस्कृति","चित्र, शीर्षक र पाठको सन्दर्भबाट छलफल तथा प्रश्नोत्तर गर्ने"],
    ["हाम्रो संस्कृति","हर्ष, चिन्ता, घृणा, आश्चर्य र उत्सुकता बुझेर प्रतिक्रिया दिने"],
    ["हाम्रो संस्कृति","पाठको परिवेश, पात्र र सन्दर्भ चिन्ने तथा तुलना गर्ने"],
    ["हाम्रो संस्कृति","चित्र र त्यससँग मिल्ने शब्द चिनेर प्रश्नोत्तर गर्ने"],
    ["हाम्रो संस्कृति","उचित पदसङ्गति र चिह्न प्रयोग गरी मौखिक तथा लिखित अभिव्यक्ति दिने"],
    ["हाम्रो संस्कृति","ट, ठ, ड, ढ, ण, त र थ व्यञ्जन र मात्रा चिन्ने, उच्चारण गर्ने र लेख्ने"],
    ["हाम्रो संस्कृति","पाठसामग्री पढेर नयाँ शब्द चिन्ने, अर्थ बुझ्ने र प्रयोग गर्ने"],
    ["सूचना प्रविधि र बजार","कुराकानी, संवाद र प्रश्नोत्तरमा प्रसङ्गअनुसार भाषा प्रयोग गर्ने"],
    ["सूचना प्रविधि र बजार","परिवारमा चल्ने शब्द चिन्ने र प्रयोग गर्ने"],
    ["सूचना प्रविधि र बजार","सङ्केत जोडेर आकृति र चित्र बनाउने"],
    ["सूचना प्रविधि र बजार","स्वर वर्ण चिन्ने र सही उच्चारण गर्ने"],
    ["सूचना प्रविधि र बजार","पाठका दैनिक प्रयोगका शब्द सुनेर दोहोर्‍याउने"],
    ["सूचना प्रविधि र बजार","पढेका वर्ण र मात्राको लेखन ढाँचा उतार्ने"],
    ["सूचना प्रविधि र बजार","शब्दका अक्षर छुट्याउने र जोड्ने"],
    ["सूचना प्रविधि र बजार","शब्दको सुरु र अन्त्यको ध्वनि चिन्ने र उच्चारण गर्ने"],
    ["सूचना प्रविधि र बजार","चित्र, शीर्षक र पाठको सन्दर्भबाट छलफल तथा प्रश्नोत्तर गर्ने"],
    ["सूचना प्रविधि र बजार","हर्ष, चिन्ता, घृणा, आश्चर्य र उत्सुकता बुझेर प्रतिक्रिया दिने"],
    ["सूचना प्रविधि र बजार","पाठको परिवेश, पात्र र सन्दर्भ चिन्ने तथा तुलना गर्ने"],
    ["सूचना प्रविधि र बजार","चित्र र त्यससँग मिल्ने शब्द चिनेर प्रश्नोत्तर गर्ने"],
    ["सूचना प्रविधि र बजार","उचित पदसङ्गति र चिह्न प्रयोग गरी मौखिक तथा लिखित अभिव्यक्ति दिने"],
    ["सूचना प्रविधि र बजार","द, ध, न, प, फ, ब, भ, म, य र र व्यञ्जन र मात्रा चिन्ने, उच्चारण गर्ने र लेख्ने"],
    ["सूचना प्रविधि र बजार","पाठसामग्री पढेर नयाँ शब्द चिन्ने, अर्थ बुझ्ने र प्रयोग गर्ने"],
    ["हाम्रो क्रियाकलाप","कुराकानी, संवाद र प्रश्नोत्तरमा प्रसङ्गअनुसार भाषा प्रयोग गर्ने"],
    ["हाम्रो क्रियाकलाप","परिवारमा चल्ने शब्द चिन्ने र प्रयोग गर्ने"],
    ["हाम्रो क्रियाकलाप","सङ्केत जोडेर आकृति र चित्र बनाउने"],
    ["हाम्रो क्रियाकलाप","स्वर वर्ण चिन्ने र सही उच्चारण गर्ने"],
    ["हाम्रो क्रियाकलाप","पाठका दैनिक प्रयोगका शब्द सुनेर दोहोर्‍याउने"],
    ["हाम्रो क्रियाकलाप","पढेका वर्ण र मात्राको लेखन ढाँचा उतार्ने"],
    ["हाम्रो क्रियाकलाप","शब्दका अक्षर छुट्याउने र जोड्ने"],
    ["हाम्रो क्रियाकलाप","चित्र, शीर्षक र पाठको सन्दर्भबाट छलफल तथा प्रश्नोत्तर गर्ने"],
    ["हाम्रो क्रियाकलाप","हर्ष, चिन्ता, घृणा, आश्चर्य र उत्सुकता बुझेर प्रतिक्रिया दिने"],
    ["हाम्रो क्रियाकलाप","चित्र र त्यससँग मिल्ने शब्द चिनेर प्रश्नोत्तर गर्ने"],
    ["हाम्रो क्रियाकलाप","ल, व, श, स, ष, ह, क्ष, त्र र ज्ञ व्यञ्जन र मात्रा चिन्ने, उच्चारण गर्ने र लेख्ने"],
    ["हाम्रो क्रियाकलाप","पाठसामग्री पढेर नयाँ शब्द चिन्ने, अर्थ बुझ्ने र प्रयोग गर्ने"],
    ["हाम्रो वरपरको संसार","कुराकानी, संवाद र प्रश्नोत्तरमा प्रसङ्गअनुसार भाषा प्रयोग गर्ने"],
    ["हाम्रो वरपरको संसार","परिवारमा चल्ने शब्द चिन्ने र प्रयोग गर्ने"],
    ["हाम्रो वरपरको संसार","सङ्केत जोडेर आकृति र चित्र बनाउने"],
    ["हाम्रो वरपरको संसार","स्वर वर्ण चिन्ने र सही उच्चारण गर्ने"],
    ["हाम्रो वरपरको संसार","व्यञ्जन वर्ण चिन्ने, उच्चारण गर्ने र छुट्याउने"],
    ["हाम्रो वरपरको संसार","शब्दमा आएका संयुक्त व्यञ्जन चिन्ने र उच्चारण गर्ने"]
  ],
  // Class 2 Our Surroundings, 2076 curriculum, grade-specific outcomes and themes.
  '2:serophero': [
    ["म र मेरो परिवार","परिवारका सदस्यको काम बताउने"],
    ["म र मेरो परिवार","परिवारका सदस्यलाई घरको काममा सघाउने"],
    ["म र मेरो परिवार","दैनिक प्रयोगका घरायसी सामग्री जतन गर्ने"],
    ["म र मेरो परिवार","सफा र ताजा खानेकुरा खाने बानी देखाउने"],
    ["मेरो दैनिक जीवन","पद्मासन, वज्रासन र वृक्षासनको सामान्य अभ्यास गर्ने"],
    ["मेरो दैनिक जीवन","बल फरक दिशामा फाल्ने र समात्ने"],
    ["मेरो दैनिक जीवन","खोक्दा वा हाच्छिउँ गर्दा नाक र मुख छोप्ने"],
    ["मेरो दैनिक जीवन","पिउने पानी सुरक्षित राख्ने तरिका बताउने"],
    ["मेरो दैनिक जीवन","प्रकाश, ताप र ध्वनिका स्रोत चिन्ने"],
    ["हाम्रो समुदाय","छरछिमेकमा सहयोग गर्ने र आफ्नो पालो पर्खने"],
    ["हाम्रो समुदाय","सर्ने र नसर्ने रोगका उदाहरण दिने"],
    ["हाम्रो समुदाय","स्थानीय स्वास्थ्य संस्था र त्यहाँ पाइने सेवा चिन्ने"],
    ["हाम्रो समुदाय","घरपालुवा र जङ्गली जनावर छुट्याउने"],
    ["हाम्रो विद्यालय","कक्षाकोठा सफा राख्ने र विद्यालयका सामान जतन गर्ने"],
    ["हाम्रो विद्यालय","बगैँचा बनाउन सहयोग गर्ने"],
    ["हाम्रो विद्यालय","कागज वा चित्र काटेर टाँसी आकृति बनाउने"],
    ["हाम्रो विद्यालय","सामान्य प्राथमिक उपचार र व्यक्तिगत सुरक्षाका उपाय बताउने"],
    ["हाम्रा वरपरका जीवजन्तु","जनावरको चाल अवलोकन गर्ने र वरपरका जनावर तथा बिरुवाको चित्र बनाउने"],
    ["हाम्रा वरपरका जीवजन्तु","फलफूल, अन्न र तरकारीका बिरुवा छुट्याउने"],
    ["हाम्रा वरपरका जीवजन्तु","बिरुवाको जरा, डाँठ, पात, फूल र फलको काम बताउने"],
    ["हाम्रो वातावरण","घर र विद्यालय वरपर फोहोर हुने कारण बताउने"],
    ["हाम्रो वातावरण","सार्वजनिक सम्पत्ति र सम्पदा जोगाउने उपाय बताउने"],
    ["हाम्रो वातावरण","हावा, पानी र माटोको उपयोग बताउने"],
    ["हाम्रो वातावरण","वस्तु डुब्ने वा तैरिने, घुल्ने वा नघुल्ने गुण जाँच्ने"],
    ["मेरो सिर्जना","गीतको लयमा ताली बजाउने र स्थानीय गीतमा नाच्ने"],
    ["मेरो सिर्जना","स्थानीय बाजा बजाउने अभ्यास गर्ने"],
    ["मेरो सिर्जना","गाउँ वा टोलको सामान्य नक्सा बनाउने"],
    ["मेरो सिर्जना","माटो वा पिठोबाट फरक आकार बनाउने"],
    ["हाम्रो संस्कृति","छरछिमेकमा मनाइने चाडपर्वमा सहभागी हुने"],
    ["हाम्रो संस्कृति","पर्वमा लगाइने पहिरन चिन्ने"],
    ["हाम्रो संस्कृति","समुदायको चाडपर्व वा जात्रा हेरेर रेखाचित्र बनाउने"],
    ["हाम्रो संस्कृति","राष्ट्रिय चिह्नको परिचय दिने"],
    ["सञ्चार प्रविधि र बजार","सञ्चारका माध्यमबाट सूचना आदानप्रदान गर्ने र सुरक्षित प्रयोग बताउने"],
    ["सञ्चार प्रविधि र बजार","आफ्नो गाउँ वा नगरमा उत्पादन हुने वस्तु चिन्ने"],
    ["सञ्चार प्रविधि र बजार","परिवारका आर्थिक स्रोत चिन्ने"],
    ["हाम्रो वरपरको संसार","मौसमको विशेषता बताउने र मौसमअनुसार आफ्नो हेरचाह गर्ने"],
    ["हाम्रो वरपरको संसार","आफ्नो टोल र समुदायको भौगोलिक अवस्था वर्णन गर्ने"],
    ["हाम्रो वरपरको संसार","कागजबाट त्रिभुज, वर्ग र आयत बनाउने"],
    ["हाम्रो वरपरको संसार","हावा र पानीका गुण तथा तिनको दैनिक उपयोग बताउने"]
  ],
  // Class 3 Our Surroundings, 2076 curriculum, grade-specific themes.
  '3:serophero': [
    ["म र मेरो परिवार","नातेदार र पाहुनालाई सत्कार गर्ने"],
    ["म र मेरो परिवार","परिवारको नाता र पुस्ताबारे बताउने"],
    ["म र मेरो परिवार","परिवारको काममा आफूले सकेको सहयोग गर्ने"],
    ["म र मेरो परिवार","समुदायका व्यक्तिले गर्ने कामको सम्मान गर्ने"],
    ["म र मेरो परिवार","खानेकुराको स्रोत चिन्ने र शाकाहारी तथा मांसाहारी खाना छुट्याउने"],
    ["म र मेरो परिवार","कथामा आधारित सरल अभिनय गर्ने"],
    ["मेरो दैनिक जीवन","भुजङ्गासन, पद्मासन, ताडासन र अर्धचन्द्रासन अभ्यास गर्ने"],
    ["मेरो दैनिक जीवन","आराम, निद्रा र व्यायाम सन्तुलित राख्ने तरिका बताउने"],
    ["मेरो दैनिक जीवन","शरीर, चर्पी र धारावरपर सफा राख्ने"],
    ["मेरो दैनिक जीवन","पिउने पानी सुरक्षित राख्ने उपाय बताउने"],
    ["मेरो दैनिक जीवन","विद्युत्को उपयोग र प्रयोग गर्दा अपनाउने सावधानी बताउने"],
    ["मेरो दैनिक जीवन","चुम्बकले तान्ने र नतान्ने वस्तु छुट्याउने"],
    ["मेरो दैनिक जीवन","ध्वनि प्रदूषणले मानिसलाई पार्ने असर बताउने"],
    ["हाम्रो समुदाय","आफू बस्ने वडाको सामान्य परिचय दिने"],
    ["हाम्रो समुदाय","ज्येष्ठ नागरिक, असहाय तथा अपाङ्गता भएका व्यक्तिलाई सम्मान र सहयोग गर्ने"],
    ["हाम्रो समुदाय","बालअधिकारका उदाहरण दिने"],
    ["हाम्रो समुदाय","स्थानीय खेल चिनेर समूहमा खेल्ने"],
    ["हाम्रो समुदाय","सर्ने रोगका सामान्य कारण र खोपको महत्त्व बताउने"],
    ["हाम्रो समुदाय","धूमपान र मद्यपानका असर बताउने"],
    ["हाम्रो समुदाय","जमिन र पानीमा बस्ने जनावरका बाहिरी अङ्ग र तिनका काम चिन्ने"],
    ["हाम्रो विद्यालय","विद्यालयको हाता सफा राख्ने"],
    ["हाम्रो विद्यालय","खेल सामग्री र पुस्तकालयका पुस्तक जतन गरेर प्रयोग गर्ने"],
    ["हाम्रो विद्यालय","विद्यालयका नियमित कार्यक्रम चिन्ने"],
    ["हाम्रो विद्यालय","ताल मिलाएर कसरत गर्ने र ४० मिटरसम्म दौडने"],
    ["हाम्रो विद्यालय","काटेका कागज टाँसेर चित्र बनाउने"],
    ["हाम्रो विद्यालय","दुर्घटनाका कारण र बच्ने उपाय बताउने"],
    ["हाम्रो विद्यालय","सामान्य प्राथमिक उपचार र व्यक्तिगत सुरक्षाका उपाय चिन्ने"],
    ["हाम्रा वरपरका जीवजन्तु","चाल, शरीरका भाग र खाना पाउने तरिकाका आधारमा जनावर र वनस्पति तुलना गर्ने"],
    ["हाम्रा वरपरका जीवजन्तु","बिरुवा फूल फुल्ने वा नफुल्ने, जमिन वा पानीमा पाइने र एकवर्षे वा बहुवर्षे समूहमा छुट्याउने"],
    ["हाम्रा वरपरका जीवजन्तु","फरक मौसममा पाइने बिरुवा चिन्ने"],
    ["हाम्रा वरपरका जीवजन्तु","बिरुवाको हेरचाह गरेर वृद्धि अभिलेख राख्ने"],
    ["हाम्रा वरपरका जीवजन्तु","सरल खाद्य शृङ्खला देखाउने"],
    ["हाम्रो वातावरण","घर, विद्यालय र टोलको सरसफाइमा सहभागी हुने"],
    ["हाम्रो वातावरण","प्रदूषणका कारण बताउने"],
    ["हाम्रो वातावरण","प्राकृतिक र मानव निर्मित फोहोर छुट्याएर व्यवस्थापन गर्ने"],
    ["हाम्रो वातावरण","समुदायका प्राकृतिक सम्पदा जोगाउने उपाय बताउने"],
    ["हाम्रो वातावरण","वरपरका वस्तु वा घटनाबारे प्रश्न सोध्ने, अनुमान गर्ने र अवलोकन गर्ने"],
    ["हाम्रो वातावरण","ठोस, तरल र ग्यासका आधारभूत गुण जाँच्ने"],
    ["मेरो सिर्जना","राष्ट्रिय गान, बालगीत वा कविताका गीत गाउने"],
    ["मेरो सिर्जना","तालमा ताली बजाउने र स्थानीय गीतमा नाच्ने"],
    ["मेरो सिर्जना","स्थानीय बाजा बजाउने अभ्यास गर्ने"],
    ["मेरो सिर्जना","कागज र सिक्काबाट वस्तु बनाउने"],
    ["मेरो सिर्जना","माटोबाट आकृति र नमुना बनाउने"],
    ["मेरो सिर्जना","विभिन्न तरिकाले बुट्टा छाप्ने"],
    ["हाम्रो संस्कृति","गाउँ वा टोलका भाषा, पहिरन र चाडपर्व चिन्ने"],
    ["हाम्रो संस्कृति","स्थानीय चाडपर्वमा सहभागी हुने"],
    ["हाम्रो संस्कृति","घरमा चाडपर्वमा गरिने मुख्य काम बताउने"],
    ["हाम्रो संस्कृति","समुदायका संस्कार अवलोकन गरी चित्र बनाएर रङ भर्ने"],
    ["हाम्रो संस्कृति","राष्ट्रिय चिह्नको महत्त्व बताउने"],
    ["सञ्चार प्रविधि र बजार","सार्वजनिक सूचना, पर्चा, पोस्टर र ट्राफिक सङ्केत बुझ्ने"],
    ["सञ्चार प्रविधि र बजार","सिकाइ र सञ्चारमा कम्प्युटर तथा मोबाइलको सुरक्षित प्रयोग बताउने"],
    ["सञ्चार प्रविधि र बजार","स्थानीय उत्पादनको उपयोग बताउने"],
    ["सञ्चार प्रविधि र बजार","मितव्ययी खर्च र बचत गर्ने उदाहरण दिने"],
    ["हाम्रो वरपरको संसार","मौसमका विशेषता र मानिसको जीवनमा पर्ने असर बताउने"],
    ["हाम्रो वरपरको संसार","प्रतिकूल मौसममा अपनाउने सावधानी बताउने"],
    ["हाम्रो वरपरको संसार","दिन र रात किन हुन्छ बताउने"],
    ["हाम्रो वरपरको संसार","माटोमा हावा, पानी र जैविक पदार्थ चिन्ने"],
    ["हाम्रो वरपरको संसार","वडाको सामान्य नक्सामा महत्त्वपूर्ण स्थान देखाउने"],
    ["हाम्रो वरपरको संसार","वर्गाकार कागजबाट चरा वा सजावटको वस्तु बनाउने"],
    ["हाम्रो वरपरको संसार","बग्ने पानी र चल्ने हावाको शक्ति प्रयोग हुने उदाहरण दिने"],
    ["हाम्रो वरपरको संसार","पानी जोगाउने उपाय बताउने"]
  ],
  '2:mathematics': [
    ["ज्यामिति","वस्तु जोडेर त्रिभुज र चतुर्भुज बनाउने","Build triangles and quadrilaterals with objects"],
    ["ज्यामिति","त्रिभुज, चतुर्भुज र वृत्तको खाका उतार्ने","Trace triangles, quadrilaterals and circles"],
    ["ज्यामिति","भुजा र कुना हेरेर त्रिभुज र चतुर्भुज छुट्याउने","Distinguish triangles and quadrilaterals by their sides and corners"],
    ["सङ्ख्याको ज्ञान","तीन अङ्कसम्मका सङ्ख्याको स्थानमान देखाउने","Show place values in numbers of up to three digits"],
    ["सङ्ख्याको ज्ञान","१०० सम्मका सङ्ख्या देवनागरी र हिन्दु–अरबी पद्धतिमा अक्षरमा लेख्ने","Write numbers through 100 in words using both systems"],
    ["सङ्ख्याको ज्ञान","तीन अङ्कसम्मका जोर र बिजोर सङ्ख्या छुट्याउने","Identify even and odd numbers of up to three digits"],
    ["सङ्ख्याको ज्ञान","तीन अङ्कसम्मका सङ्ख्या तुलना गरी क्रममा मिलाउने","Compare and order numbers of up to three digits"],
    ["सङ्ख्याको ज्ञान","सिङ्गो, आधा र एक चौथाइको आधारमा वस्तु तुलना गर्ने","Compare objects as wholes, halves and quarters"],
    ["गणितका आधारभूत क्रिया","योगफल १,००० सम्म आउने गरी बढीमा तीन सङ्ख्या जोड्ने","Add up to three numbers with a total no greater than 1,000"],
    ["गणितका आधारभूत क्रिया","तीन अङ्कसम्मका सङ्ख्या घटाउने","Subtract numbers of up to three digits"],
    ["गणितका आधारभूत क्रिया","दोहोरिने जोड र गुणनको सम्बन्ध देखाउने","Relate repeated addition to multiplication"],
    ["गणितका आधारभूत क्रिया","१० सम्मका गुणन तालिका बनाउने","Build multiplication tables through 10"],
    ["गणितका आधारभूत क्रिया","गुणन तालिकाको सहायताले दुई अङ्कसम्मको सङ्ख्यालाई १० सम्मको सङ्ख्याले निःशेष भाग गर्ने","Use times tables to divide a number of up to two digits exactly by a divisor up to 10"],
    ["नाप","घडीमा घण्टा र मिनेट पढ्ने","Read hours and minutes on a clock"],
    ["नाप","पात्रोमा साल, महिना, गते र बार पढ्ने","Read the year, month, date and weekday on a calendar"],
    ["नाप","रु. १,००० सम्मका सिक्का र नोट चिन्ने","Identify coins and notes valued up to Rs 1,000"],
    ["नाप","एउटै मुद्रा एकाइमा साटफेर नगरी जोड र घटाउ गर्ने","Add and subtract money in one unit without regrouping"],
    ["नाप","वस्तुको लम्बाइ सेन्टिमिटरमा अनुमान गरी नाप्ने","Estimate and measure length in centimetres"],
    ["नाप","ग्राम र किलोग्रामको सम्बन्ध देखाएर ढकले तौलने","Relate grams to kilograms and weigh with standard weights"],
    ["नाप","भाँडाको क्षमता अनुमान र नाप गरी तुलना गर्ने","Estimate, measure and compare container capacity"],
    ["नाप","वर्गाकार वा आयताकार सतहको क्षेत्रफल हेरेर तुलना गर्ने","Compare the areas of square or rectangular surfaces by observation"],
    ["साधारण ग्राफ","तालिकाबाट जानकारी निकाल्ने","Read information from a table"],
    ["साधारण ग्राफ","चित्रग्राफबाट सङ्ख्या गनेर तालिकामा राख्ने","Count values in a pictograph and enter them in a table"]
  ],
  '3:mathematics': [
    ["ज्यामिति","किनारा वा रेखाखण्ड नाप्ने र दिइएको लम्बाइको रेखाखण्ड कोर्ने","Measure edges and draw a segment of a given length"],
    ["ज्यामिति","वस्तुमा कोण चिन्ने, बनाउने, नाम दिने र तुलना गर्ने","Find, construct, name and compare angles"],
    ["ज्यामिति","समकोण चिन्ने","Identify right angles"],
    ["ज्यामिति","त्रिभुज र चतुर्भुज बनाउने तथा वर्गाकार र आयताकार सतह चिन्ने","Construct triangles and quadrilaterals and identify square and rectangular faces"],
    ["सङ्ख्याको ज्ञान","पाँच अङ्कसम्मका सङ्ख्याको स्थानमान देखाउने","Identify place values in numbers of up to five digits"],
    ["सङ्ख्याको ज्ञान","चार अङ्कसम्मका सङ्ख्या बढ्दो वा घट्दो क्रममा मिलाउने","Arrange numbers of up to four digits in ascending or descending order"],
    ["सङ्ख्याको ज्ञान","स्थानीय सङ्ख्याङ्कमा २० सम्मका सङ्ख्या चिन्ने","Recognize numbers through 20 in local notation"],
    ["सङ्ख्याको ज्ञान","आधा, चौथाइ र तिहाइका भिन्न वस्तु वा चित्रबाट देखाउने","Model halves, quarters and thirds with objects or pictures"],
    ["सङ्ख्याको ज्ञान","चित्रबाट दुई भिन्न तुलना गर्ने","Compare two fractions using pictures"],
    ["सङ्ख्याको ज्ञान","सङ्ख्याको ढाँचा चिन्ने","Recognize number patterns"],
    ["गणितका आधारभूत क्रिया","योगफल १०,००० सम्म आउने गरी बढीमा तीन सङ्ख्या जोड्ने","Add up to three numbers with a total no greater than 10,000"],
    ["गणितका आधारभूत क्रिया","जोड र घटाउको सम्बन्ध देखाएर चार अङ्कसम्मका सङ्ख्या घटाउने","Use the relationship between addition and subtraction and subtract numbers of up to four digits"],
    ["गणितका आधारभूत क्रिया","तीन अङ्कसम्मको सङ्ख्यालाई दुई अङ्कसम्मको सङ्ख्याले गुणन गर्ने","Multiply a number of up to three digits by one of up to two digits"],
    ["गणितका आधारभूत क्रिया","तीन अङ्कसम्मको सङ्ख्यालाई १० सम्मको सङ्ख्याले भाग गर्ने","Divide a number of up to three digits by a divisor up to 10"],
    ["नाप","घडीमा घण्टा, मिनेट र सेकेन्ड पढ्ने","Read hours, minutes and seconds on a clock"],
    ["नाप","समयका एकाइको सम्बन्ध बताउने र काममा लागेको समय निकाल्ने","Relate units of time and work out elapsed time"],
    ["नाप","रुपैयाँ र पैसा रूपान्तरण गरी रकम जोड्ने वा घटाउने","Convert between rupees and paisa and add or subtract amounts"],
    ["नाप","मिटर, सेन्टिमिटर र मिलिमिटरबीच रूपान्तरण गर्ने","Convert between metres, centimetres and millimetres"],
    ["नाप","वस्तुको लम्बाइ अनुमान गरेर नापी जाँच्ने","Check an estimate of length by measuring"],
    ["नाप","तौल अनुमान र नाप गर्ने तथा किलोग्रामलाई ग्राममा बदल्ने","Estimate and measure mass and convert kilograms to grams"],
    ["नाप","लिटर र मिलिलिटरमा क्षमता नाप्ने र एउटै एकाइमा जोड वा घटाउ गर्ने","Measure capacity and add or subtract in a single unit"],
    ["नाप","वर्ग कोष गनेर वर्ग वा आयतको क्षेत्रफल निकाल्ने","Find the area of a square or rectangle by counting unit squares"],
    ["साधारण ग्राफ","सङ्केत प्रयोग भएको चित्रग्राफ पढ्ने र बनाउने","Read and make a pictograph using symbols"]
  ],
  // CDC 2076, Table 6. Outcomes grouped by skill for selection in the assessment form.
  '2:nepali': [
    ["सुनाइ र बोलाइ","कुराकानी, संवाद र प्रश्नोत्तरमा प्रसङ्ग सुहाउँदो भाषा प्रयोग गर्ने"],
    ["सुनाइ र बोलाइ","घर र विद्यालयमा चल्ने शब्द चिनेर प्रयोग गर्ने"],
    ["सुनाइ र बोलाइ","भाव व्यक्त गरिएको कुरा सुनेर उचित प्रतिक्रिया दिने"],
    ["शब्द र उच्चारण","उस्तै ध्वनि वा बनोट भएका शब्द भाषिक अभ्यासमा प्रयोग गर्ने"],
    ["शब्द र उच्चारण","वर्ण छुट्याउने, जोड्ने, हटाउने वा फेरेर नयाँ शब्द बनाउने"],
    ["शब्द र उच्चारण","शब्द जोडेर वा छुट्याएर बनेका शब्द चिन्ने र उच्चारण गर्ने"],
    ["शब्द र उच्चारण","सन्दर्भअनुसार शब्दको अर्थ बुझेर प्रयोग गर्ने"],
    ["शब्द र उच्चारण","हलन्त वा संयुक्त व्यञ्जन भएका शब्द उच्चारण गर्ने र अर्थ बुझ्ने"],
    ["शब्द र उच्चारण","शब्दको ढाँचा चिनेर शब्द बनाउने र उच्चारण गर्ने"],
    ["पठनबोध","पाठ पढेर छलफल गर्ने र त्यसको बनोट, घटनाक्रम र सार बताउने"],
    ["पठनबोध","सूचना र पाठबाट पात्र तथा घटना बुझेर प्रतिक्रिया दिने"],
    ["पठनबोध","चित्र, शीर्षक र परिवेशका आधारमा पाठबारे छलफल र तुलना गर्ने"],
    ["पठनबोध","पाठमा आएका परिचित र छोटा शब्द तथा शीर्षक पढ्ने"],
    ["पठनबोध","पाठबाट नयाँ शब्द चिन्ने, अर्थ बुझ्ने र प्रयोग गर्ने"],
    ["पठनबोध","चित्र र शब्द मिलाएर प्रश्नोत्तर गर्ने"],
    ["लेखन","विषयमाथि छलफल गरेर आफ्ना कुरा लेख्ने"],
    ["लेखन","काल र पदसङ्गति मिलाएर वाक्य र अनुच्छेद बनाउने"],
    ["लेखन","शब्द, वाक्य र अनुच्छेद सार्ने, सुनेर लेख्ने र निर्देशित तथा सिर्जनात्मक लेखन गर्ने"]
  ],
  '3:nepali': [
    ["सुनाइ र बोलाइ","कुराकानी, संवाद, छलफल र प्रश्नोत्तरमा उपयुक्त भाषा प्रयोग गर्ने"],
    ["सुनाइ र बोलाइ","घर, विद्यालय र समुदायमा चल्ने शब्द चिनेर प्रयोग गर्ने"],
    ["सुनाइ र बोलाइ","भावनात्मक अभिव्यक्ति बुझेर सुहाउँदो प्रतिक्रिया दिने"],
    ["सुनाइ र बोलाइ","तथ्य र सन्दर्भमा आधारित मौखिक तथा लिखित उत्तर दिने"],
    ["शब्द र उच्चारण","उस्तै ध्वनि वा बनोट भएका शब्द भाषिक अभ्यासमा प्रयोग गर्ने"],
    ["शब्द र उच्चारण","वर्ण छुट्याउने, जोड्ने, हटाउने वा फेरेर नयाँ शब्द बनाउने"],
    ["शब्द र उच्चारण","शब्द जोड्दा वा छुट्याउँदा बनेका शब्द चिनेर उच्चारण र प्रयोग गर्ने"],
    ["शब्द र उच्चारण","सन्दर्भमा शब्दको अर्थ बुझेर प्रयोग गर्ने"],
    ["शब्द र उच्चारण","हलन्त वा संयुक्त व्यञ्जन भएका शब्द उच्चारण गर्ने र अर्थ बुझ्ने"],
    ["शब्द र उच्चारण","सन्दर्भले दिएका शब्द चिन्ने, उच्चारण गर्ने र सूची बनाउने"],
    ["पठनबोध","पाठका घटनाको वर्णन र अनुमान गर्ने, बुँदा टिप्ने र तर्कसहित विश्लेषण गर्ने"],
    ["पठनबोध","प्राप्त सूचना वा पाठबाट विषय, पात्र र घटना बुझेर प्रतिक्रिया दिने"],
    ["पठनबोध","शीर्षक र पृष्ठका सङ्केतबाट अनुमान गरेर पाठ पढ्दै जाँच्ने"],
    ["पठनबोध","सन्दर्भ सामग्री पढेर बुझेको विषय लेख्ने"],
    ["पठनबोध","पाठका चित्र, परिवेश र घटना वर्णन गर्ने"],
    ["पठनबोध","पाठमा आएका परिचित र छोटा शब्द तथा शीर्षक पढ्ने"],
    ["पठनबोध","चित्र र शब्द मिलाएर प्रश्नोत्तर गर्ने"],
    ["लेखन","विषयमाथि छलफल गरी आफ्नो अभिव्यक्ति लेख्ने"],
    ["लेखन","काल र पदसङ्गति मिलाएर वाक्य र अनुच्छेद बनाउने"],
    ["लेखन","लिङ्ग, वचन, पुरुष र आदरअनुसार सरल वाक्य बदल्ने"],
    ["लेखन","स्थानीय विषय वा परिवेशमा केन्द्रित अनुच्छेद लेख्ने"],
    ["लेखन","शब्द, वाक्य र अनुच्छेद सार्ने, सुनेर लेख्ने र निर्देशित तथा सिर्जनात्मक लेखन गर्ने"]
  ],
  // CDC 2076, Table 10. Grade-specific English outcomes by skill.
  '2:english': [
    ["Listening","Distinguish sounds that you hear"],
    ["Listening","Find words with the same sound at the start, middle or end"],
    ["Listening","Recognize, name and say rhyming words"],
    ["Listening","Pick out separate sounds in a word"],
    ["Listening","Understand familiar words and simple expressions"],
    ["Listening","Respond to a recording or teacher with words or gestures"],
    ["Listening","Pick out key details in a brief talk or conversation"],
    ["Listening","Follow the message of a short, simple conversation"],
    ["Listening","Complete different listening activities"],
    ["Listening","Use pictures to show that you understood a simple story"],
    ["Speaking","Use letter sounds to read regular and irregular words aloud"],
    ["Speaking","Say words, phrases and short sentences clearly"],
    ["Speaking","Have a brief conversation in simple English with a teacher or friend"],
    ["Speaking","Describe familiar things, people and events with simple adjectives and adverbs"],
    ["Speaking","Ask and answer brief, simple questions"],
    ["Speaking","Sing or chant after listening to a model"],
    ["Speaking","Talk about what happens now and what happened before"],
    ["Reading","Blend sounds to read words and sentences"],
    ["Reading","Use pictures to help read words"],
    ["Reading","Read frequently used words, including compounds"],
    ["Reading","Understand vocabulary expected at this grade"],
    ["Reading","Say rhymes and chants with an appropriate beat"],
    ["Reading","Read sentences and short paragraphs accurately"],
    ["Reading","Understand plurals, verb tense, contractions and simple comparisons in print"],
    ["Reading","Show understanding of different texts such as stories and letters"],
    ["Reading","Find details such as names or numbers in a text"],
    ["Reading","Decode words with consonant or vowel digraphs and beginning or ending blends"],
    ["Writing","Put words in order to make a simple sentence"],
    ["Writing","Write words, phrases and sentences from dictation"],
    ["Writing","Use capital letters, full stops and question marks in the right places"],
    ["Writing","Write basic details about yourself and your family"],
    ["Writing","Express ideas in simple written sentences"],
    ["Writing","Spell words accurately"],
    ["Writing","Add s or es to make plural nouns"],
    ["Writing","Use present verb forms and regular past forms ending in ed"],
    ["Writing","Join sentences with simple linking words such as and or but"],
    ["Writing","Write neatly and legibly"]
  ],
  '3:english': [
    ["Listening","Recognize and produce rhyming words"],
    ["Listening","Understand everyday words and simple expressions"],
    ["Listening","Respond with words or gestures to spoken questions, sentences and directions"],
    ["Listening","Follow the message of a brief conversation"],
    ["Listening","Identify the main information in a short talk or conversation"],
    ["Listening","Listen for particular details such as names, dates and times"],
    ["Listening","Listen and take part in different short conversations"],
    ["Listening","Complete varied tasks that show what you understood"],
    ["Listening","Understand songs and stories with the help of pictures"],
    ["Speaking","Speak clearly when using words, phrases and simple sentences"],
    ["Speaking","Take part in brief conversations"],
    ["Speaking","Ask and answer several kinds of questions"],
    ["Speaking","Describe people, objects and events with adjectives, adverbs and prepositions"],
    ["Speaking","Talk about events in the present, past and future"],
    ["Speaking","Sing or chant after listening to a model"],
    ["Speaking","Hold a simple conversation on the telephone"],
    ["Reading","Decode two-syllable words using consonants, blends, digraphs and vowel sounds"],
    ["Reading","Identify silent letters in familiar words"],
    ["Reading","Read words containing initial blends, double consonants, common endings and diphthongs"],
    ["Reading","Read words of several syllables using their roots, prefixes and suffixes"],
    ["Reading","Read common abbreviations for titles and times"],
    ["Reading","Perform rhymes and chants with suitable rhythm"],
    ["Reading","Read a short text silently and locate particular details"],
    ["Reading","Read a short text silently and identify the main idea and details that support it"],
    ["Reading","Infer the meaning of a new word from its context"],
    ["Reading","Look up a word's meaning in a dictionary"],
    ["Reading","Find needed information in charts, tables, graphs and maps"],
    ["Reading","Read poems and short stories for enjoyment"],
    ["Writing","Punctuate sentences with capitals, full stops and question marks"],
    ["Writing","Join ideas using words such as and, but and because"],
    ["Writing","Write a simple paragraph about yourself, another person, a place or a thing"],
    ["Writing","Build a simple story by filling gaps, matching pictures or putting events in order"],
    ["Writing","Spell words accurately"],
    ["Writing","Use both regular and irregular plural nouns"],
    ["Writing","Use present verb forms and regular past forms ending in ed"],
    ["Writing","Put words in alphabetical order"],
    ["Writing","Use words in sentences that make sense"],
    ["Writing","Join words to form compound words"],
    ["Writing","Write a brief, simple message"],
    ["Writing","Write neatly and legibly"]
  ],
  // CDC 2083 Student Assessment Guide, Annex 3(c).
  // CDC 2083 Annex 3(d), Social Studies and Human Values Education.
  '4:socialstudies': [
    ["हामी र हाम्रो समुदाय","नजिकका छिमेकीसँगको सम्बन्ध चिन्ने र एकअर्कालाई सघाउने"],
    ["हामी र हाम्रो समुदाय","छिमेकीसँग उचित व्यवहार देखाउने"],
    ["हामी र हाम्रो समुदाय","छिमेकीका काम र पेसा बताई सम्मान गर्ने"],
    ["हामी र हाम्रो समुदाय","पेसा र व्यवसायमा चाहिने सामग्री चिन्ने, सुरक्षित चलाउने र जतन गर्ने"],
    ["हाम्रा मानवीय मूल्यमान्यता","मान्यजनको सम्मान गर्ने र उनीहरूबाट सिक्ने"],
    ["हाम्रा मानवीय मूल्यमान्यता","असल बानी दैनिक व्यवहारमा देखाउने"],
    ["हाम्रा मानवीय मूल्यमान्यता","समुदायका भाषा, पहिरन, जीवनशैली र पर्व चिन्ने र सम्मान गर्ने"],
    ["हाम्रा मानवीय मूल्यमान्यता","आफ्नो जन्मस्थानको महत्त्व बताई अपनत्व देखाउने"],
    ["हाम्रा मानवीय मूल्यमान्यता","राष्ट्रिय विभूतिको परिचय दिने र तिनबाट लिएको प्रेरणा बताउने"],
    ["नागरिक चेतना, कर्तव्य र अधिकार","आफू र परिवारको सुरक्षा किन चाहिन्छ भनी बताउने र सावधानी अपनाउने"],
    ["नागरिक चेतना, कर्तव्य र अधिकार","आफ्ना अधिकारबारे सचेत रहने र कर्तव्य निभाउने"],
    ["नागरिक चेतना, कर्तव्य र अधिकार","स्थानीय सार्वजनिक सम्पदा चिन्ने, सदुपयोग गर्ने र जोगाउन सघाउने"],
    ["नागरिक चेतना, कर्तव्य र अधिकार","समुदायका सबै व्यक्तिसँग समान व्यवहार गर्ने"],
    ["नागरिक चेतना, कर्तव्य र अधिकार","स्थानीय निकायका सेवा चिन्ने र उपयोग गर्ने"],
    ["सामाजिक समस्या र समाधान","असल समाजको अर्थ र विशेषता बताउने"],
    ["सामाजिक समस्या र समाधान","सामाजिक समस्या चिन्ने र समाधान सुझाउने"],
    ["सामाजिक समस्या र समाधान","टोलका संस्थाले सामाजिक समस्या समाधानमा गरेको काम बताउने"],
    ["हाम्रो विगत","परिवार र छिमेकीको विगतबारे बताउने"],
    ["हाम्रो विगत","आफ्नो गाउँठाउँको नाम र त्यसको कारण बताउने"],
    ["हाम्रो विगत","समुदायको विकासमा योगदान दिने व्यक्तिको भूमिका बताउने"],
    ["हाम्रो विगत","पुर्खाले गरेको योगदान चिन्ने र कदर गर्ने"],
    ["हाम्रा आर्थिक क्रियाकलाप","समुदायका मानिसका काम चिन्ने र कदर गर्ने"],
    ["हाम्रा आर्थिक क्रियाकलाप","स्थानीय उत्पादन चिन्ने र प्रयोग गर्ने"],
    ["हाम्रा आर्थिक क्रियाकलाप","समुदायका आर्थिक गतिविधि हेरेर विवरण प्रस्तुत गर्ने"],
    ["हाम्रा आर्थिक क्रियाकलाप","दैनिक प्रयोगका वस्तु किफायतसँग चलाउने"],
    ["हाम्रा आर्थिक क्रियाकलाप","स्थानीय बजारका कारोबार हेर्ने र महत्त्व बताउने"],
    ["हाम्रो पृथ्वी","पृथ्वीको छोटो परिचय दिने"],
    ["हाम्रो पृथ्वी","पृथ्वीबाट प्राप्त हुने स्रोत चिन्ने"],
    ["हाम्रो पृथ्वी","आफ्नो स्थानीय तहको भूगोल, जनसङ्ख्या र रहनसहन बताउने"],
    ["हाम्रो पृथ्वी","विपद्को अर्थ बताउने र सावधानी अपनाउने"],
    ["हाम्रो पृथ्वी","गाउँ वा टोल र विद्यालयको स्थान चिन्ने र नक्साका मुख्य कुरा बताउने"],
    ["हाम्रो पृथ्वी","स्थानीय तह र जिल्लाको नक्सा उतारी सङ्केत राख्ने"]
  ],
  '5:socialstudies': [
    ["हामी र हाम्रो समुदाय","समुदायको विकासका काम चिन्ने र तिनको महत्त्व बताउने"],
    ["हामी र हाम्रो समुदाय","सामुदायिक काममा सहभागी हुने र सघाउने"],
    ["हामी र हाम्रो समुदाय","सामाजिक सम्बन्ध किन चाहिन्छ भनी बताउने र राम्रो सम्बन्ध बनाउने उपाय अपनाउने"],
    ["हामी र हाम्रो समुदाय","स्थानीय पेसा र व्यवसाय चिन्ने, मुख्य काम बताउने र सम्मान गर्ने"],
    ["हाम्रा मानवीय मूल्यमान्यता","स्थानीय परम्परागत मान्यता र चलन चिन्ने"],
    ["हाम्रा मानवीय मूल्यमान्यता","स्थानीय भाषा, पहिरन, रहनसहन, मेला र जात्राको परिचय र महत्त्व बताउने"],
    ["हाम्रा मानवीय मूल्यमान्यता","समुदायका प्रेरणादायी व्यक्तिको पहिचान गरी योगदान खोज्ने"],
    ["हाम्रा मानवीय मूल्यमान्यता","अनुशासन र सदाचार व्यवहारमा देखाउने"],
    ["हाम्रा मानवीय मूल्यमान्यता","राष्ट्रिय विभूतिको परिचय दिई उनीहरूबाट प्रेरणा लिने"],
    ["नागरिक चेतना, कर्तव्य र अधिकार","प्राकृतिक र सांस्कृतिक सम्पदा जोगाउन र संवर्धन गर्न भएका स्थानीय काम खोज्ने"],
    ["नागरिक चेतना, कर्तव्य र अधिकार","परम्परादेखि चलिआएका असल सामाजिक नियम पालना गर्ने"],
    ["नागरिक चेतना, कर्तव्य र अधिकार","साथीबीचका साना विवाद मिलाई शान्त वातावरण बनाउन सघाउने"],
    ["नागरिक चेतना, कर्तव्य र अधिकार","सडक सुरक्षाका नियम पालना गर्ने र अरूलाई सचेत गराउने"],
    ["नागरिक चेतना, कर्तव्य र अधिकार","आफू र परिवारलाई सुरक्षा दिने निकाय चिन्ने"],
    ["सामाजिक समस्या र समाधान","असल समाज निर्माणमा आफ्नो तर्फबाट सघाउने"],
    ["सामाजिक समस्या र समाधान","मदिरा वा लागुपदार्थ सेवनका असर बताउने र सजग रहने"],
    ["सामाजिक समस्या र समाधान","चोरी र डकैतीबाट सुरक्षित रहने उपाय अपनाउने"],
    ["सामाजिक समस्या र समाधान","सामाजिक समस्या समाधान गर्ने संस्थाको योगदान बताउने"],
    ["हाम्रो विगत","आफ्नो समुदायको पहिले र अहिलेको अवस्था बताउने"],
    ["हाम्रो विगत","स्थानीय ऐतिहासिक वस्तु खोज्ने र संरक्षणमा भाग लिने"],
    ["हाम्रो विगत","नेपाल नामको उत्पत्तिसँग जोडिएका किंवदन्ती सुनाउने"],
    ["हाम्रा आर्थिक क्रियाकलाप","स्थानीय मानिसको श्रमको सम्मान गर्ने र काममा सघाउने"],
    ["हाम्रा आर्थिक क्रियाकलाप","स्थानीय तहका आर्थिक गतिविधि चिन्ने र महत्त्व बताउने"],
    ["हाम्रा आर्थिक क्रियाकलाप","स्थानीय उत्पादनको सूची बनाई बेचिने बजारको नाम बताउने"],
    ["हाम्रा आर्थिक क्रियाकलाप","नेपालका प्रमुख आर्थिक गतिविधि बताउने"],
    ["हाम्रा आर्थिक क्रियाकलाप","स्वदेशमा उत्पादित वस्तुको प्रयोगबारे सचेत रहने"],
    ["हाम्रो पृथ्वी","सौर्यमण्डल, ग्रह र उपग्रह चिनाउने"],
    ["हाम्रो पृथ्वी","पृथ्वीको बनोट बताउने"],
    ["हाम्रो पृथ्वी","नेपालको भूआकृति, हावापानी, वनस्पति, जनसङ्ख्या र सामाजिक जीवन बताउने"],
    ["हाम्रो पृथ्वी","स्थानीय विपद् चिन्ने र सावधानी अपनाउने"],
    ["हाम्रो पृथ्वी","आफ्नो प्रदेशको नक्सा उतारी जिल्ला र स्थानीय तह देखाउने"],
    ["हाम्रो पृथ्वी","नेपालको नक्सा पढ्ने र प्रयोग गर्ने"]
  ],
  // Health, physical education and creative arts, CDC 2083 Annex 3(f).
  '4:healthphysicalcreativeart': [
    ["व्यक्तिगत स्वच्छता","शरीर सफा राख्नुको कारण बताउने","Explain why the body needs care and cleaning"],
    ["व्यक्तिगत स्वच्छता","अनुहार, कपाल, हातखुट्टा र नङ सफा राख्ने","Keep the face, hair, limbs and nails clean"],
    ["व्यक्तिगत स्वच्छता","हात धोएर देखाउने","Demonstrate handwashing"],
    ["व्यक्तिगत स्वच्छता","समय र तरिका मिलाएर दाँत माझ्ने","Brush teeth correctly at appropriate times"],
    ["व्यक्तिगत स्वच्छता","महिनावारी के हो बताउने","Explain what menstruation is"],
    ["वातावरणीय सरसफाइ","वातावरणको सरसफाइ चिनाउने","Explain environmental sanitation"],
    ["वातावरणीय सरसफाइ","घर आसपास सफा राख्ने","Keep the area around home clean"],
    ["वातावरणीय सरसफाइ","कक्षा, विद्यालय र परिसर सफा गर्न सघाउने","Help clean the classroom, school and grounds"],
    ["वातावरणीय सरसफाइ","चर्पी प्रयोग किन आवश्यक छ बताउने","Explain why using a toilet matters"],
    ["वातावरणीय सरसफाइ","प्रदूषणको अर्थ र कारण खुलाउने","Describe pollution and its causes"],
    ["वातावरणीय सरसफाइ","फोहोर गलत ठाउँमा फाल्दाका समस्या चिन्ने","Identify problems caused by improper waste disposal"],
    ["खाना र पोषण","खाना के हो र के काम गर्छ बताउने","Describe food and its functions"],
    ["खाना र पोषण","स्रोतअनुसार खानेकुरा छुट्याउने","Group foods by source"],
    ["खाना र पोषण","सन्तुलित आहार चिनाउने","Explain what makes a diet balanced"],
    ["खाना र पोषण","स्वस्थकर खानेकुरा छान्ने र खाने","Choose and eat healthy foods"],
    ["खाना र पोषण","जङ्क फुड चिनाउने","Identify junk food"],
    ["खाना र पोषण","जङ्क फुड खाँदा सचेत रहने","Show awareness about consuming junk food"],
    ["रोग, धूमपान र मद्यपान","सरुवा रोगको अर्थ बताउने","Explain communicable disease"],
    ["रोग, धूमपान र मद्यपान","रोग सर्ने माध्यम चिन्ने","Identify routes of disease transmission"],
    ["रोग, धूमपान र मद्यपान","दूषित खाना वा पानीबाट सर्ने रोग चिन्ने","Identify diseases spread by contaminated food or water"],
    ["रोग, धूमपान र मद्यपान","खाना र पानीबाट सर्ने रोग रोक्ने बानी अपनाउने","Practise prevention of foodborne and waterborne diseases"],
    ["रोग, धूमपान र मद्यपान","हावाबाट सर्ने रोग चिन्ने","Identify airborne diseases"],
    ["रोग, धूमपान र मद्यपान","हावाबाट सर्ने रोग रोक्न सावधानी अपनाउने","Practise measures to prevent airborne disease"],
    ["रोग, धूमपान र मद्यपान","धूमपान भनेको के हो बताउने","Explain smoking"],
    ["रोग, धूमपान र मद्यपान","धूमपान सुरु गर्नुका कारण बताउने","Describe reasons people take up smoking"],
    ["रोग, धूमपान र मद्यपान","धूमपानका व्यक्तिगत, पारिवारिक र सामाजिक असर सूचीकृत गर्ने","List effects of smoking on individuals, families and communities"],
    ["रोग, धूमपान र मद्यपान","धूमपानबाट जोगिने उपाय बताउने","Describe ways to avoid smoking"],
    ["सुरक्षा र प्राथमिक उपचार","सुरक्षा र सुरक्षाबारे सिकाइको अर्थ बताउने","Explain safety and safety education"],
    ["सुरक्षा र प्राथमिक उपचार","सुरक्षाबारे सिक्नुको महत्त्व बताउने","Explain the value of learning about safety"],
    ["सुरक्षा र प्राथमिक उपचार","घर, विद्यालय र खेलमैदानमा दुर्घटना रोक्ने बानी अपनाउने","Practise accident prevention at home, school and on the playground"],
    ["सुरक्षा र प्राथमिक उपचार","घाउचोटबाट जोगिने सावधानी अपनाउने","Take precautions against injuries"],
    ["सुरक्षा र प्राथमिक उपचार","पोलाइबाट जोगिने सावधानी अपनाउने","Take precautions against burns"],
    ["कवाज र शारीरिक कसरत","कवाज र कसरत चिनाउने","Describe drill and exercise"],
    ["कवाज र शारीरिक कसरत","आदेशअनुसार गोडा फाट, गोडा चाल, अड र सतर्क देखाउने","Perform stand at ease, mark time, halt and attention on command"],
    ["कवाज र शारीरिक कसरत","दायाँ, बायाँ र पूरा फर्क गरेर देखाउने","Demonstrate right, left and about turns"],
    ["कवाज र शारीरिक कसरत","नियम पालना गरी कसरत गर्ने","Perform exercises according to the prescribed rules"],
    ["एथलेटिक्स र जिम्नास्टिक्स","५० र ७५ मिटर दौडेर देखाउने","Demonstrate the 50 and 75 metre runs"],
    ["एथलेटिक्स र जिम्नास्टिक्स","दिशा फेरेर हपिङ र जोडीमा स्किपिङ गर्ने","Practise hopping, changing direction in a hopping race and skipping in pairs"],
    ["एथलेटिक्स र जिम्नास्टिक्स","दुवै हातले बल फ्याँक्ने","Throw a ball with both hands"],
    ["एथलेटिक्स र जिम्नास्टिक्स","बलले तोकिएको लक्ष्य भेट्ने","Aim a ball at a designated target"],
    ["एथलेटिक्स र जिम्नास्टिक्स","झुल्ने र तन्किने अभ्यास गर्ने","Perform swinging and stretching exercises"],
    ["एथलेटिक्स र जिम्नास्टिक्स","तान्ने र लच्किने अभ्यास गर्ने","Perform pulling and flexing exercises"],
    ["एथलेटिक्स र जिम्नास्टिक्स","झुक्ने, चढ्ने र ओर्लने अभ्यास गर्ने","Practise bending, climbing and descending"],
    ["एथलेटिक्स र जिम्नास्टिक्स","अगाडि बिस्तारै पल्टने सीप देखाउने","Demonstrate a controlled forward roll"],
    ["एथलेटिक्स र जिम्नास्टिक्स","हात र टाउकोको आधारमा सन्तुलन देखाउने","Demonstrate a balance supported by the hands and head"],
    ["एथलेटिक्स र जिम्नास्टिक्स","पेटको आधारमा हातखुट्टा तन्काई सन्तुलन देखाउने","Demonstrate a prone balance with arms and legs extended"],
    ["साधारण स्थानीय र बल खेलहरू","साधारण खेल चिनाउने","Describe simple games"],
    ["साधारण स्थानीय र बल खेलहरू","स्थानीय खेल चिनाउने","Describe local games"],
    ["साधारण स्थानीय र बल खेलहरू","ठाउँअनुसारका साधारण खेल नियममा खेल्ने","Play local variants of simple games by their rules"],
    ["साधारण स्थानीय र बल खेलहरू","स्थानीय खेल खोजेर सीप देखाउने","Investigate local games and demonstrate their skills"],
    ["साधारण स्थानीय र बल खेलहरू","फुटबलमा ट्यापिङ गर्ने","Practise and demonstrate tapping a football"],
    ["साधारण स्थानीय र बल खेलहरू","फुटबलमा पास दिने","Practise and demonstrate football passes"],
    ["साधारण स्थानीय र बल खेलहरू","बास्केटबलमा पास दिने","Practise and demonstrate basketball passes"],
    ["साधारण स्थानीय र बल खेलहरू","बास्केटबल समात्ने सीप देखाउने","Catch a basketball"],
    ["साधारण स्थानीय र बल खेलहरू","रिले बल खेलेर देखाउने","Practise and demonstrate relay ball"],
    ["साधारण स्थानीय र बल खेलहरू","डजबलमा पास दिने","Pass in dodgeball"],
    ["साधारण स्थानीय र बल खेलहरू","डजबलमा बल समात्ने","Catch in dodgeball"],
    ["साधारण स्थानीय र बल खेलहरू","समूहमा फुटबल, बास्केटबल र डजबल खेल्ने","Play football, basketball and dodgeball in groups"],
    ["योग","योगको अर्थ बताउने","Describe yoga"],
    ["योग","प्राणायामको अर्थ बताउने","Describe pranayama"],
    ["योग","योगासनका सावधानी बताउने","Identify precautions for yoga practice"],
    ["योग","सुखासन चिनाउने र प्रदर्शन गर्ने","Describe and demonstrate Sukhasana"],
    ["योग","वज्रासन चिनाउने र प्रदर्शन गर्ने","Describe and demonstrate Vajrasana"],
    ["योग","अर्धहलासन चिनाउने र प्रदर्शन गर्ने","Describe and demonstrate Ardha Halasana"],
    ["रेखाचित्र र रङ","रङ के हो बताउने","Describe colour"],
    ["रेखाचित्र र रङ","प्राथमिक रङ मिसाएर दोस्रो रङ बनाउने","Mix primary colours to create secondary colours"],
    ["रेखाचित्र र रङ","फरक रेखाबाट चित्र बनाउने","Draw using different types of lines"],
    ["रेखाचित्र र रङ","ज्यामितीय आकारका वस्तु कोरेर छाया दिने","Draw and shade objects with geometric shapes"],
    ["रेखाचित्र र रङ","देखेको वस्तु कोरेर रङ भर्ने","Draw and colour an observed object"],
    ["रेखाचित्र र रङ","कल्पना वा कथाबाट चित्र कोरेर रङ भर्ने","Draw and colour pictures from imagination and stories"],
    ["रेखाचित्र र रङ","मुहार कोरेर रङ भर्ने","Practise drawing and colouring portraits"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","छपाइ चिनाउने र विभिन्न आकृति छाप्ने","Explain printmaking and print different shapes"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","आकृतिमूलक र निराकार छाप बनाई प्रयोग गर्ने","Make and use representational and abstract prints"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","स्टेन्सिलबाट छाप निकाल्ने","Make stencil prints"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","माटोको कुण्डली र पाता विधिबाट नमुना बनाई रङ लगाउने","Model and colour clay forms using coil and slab methods"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","तार मोडेर सरल आकृति बनाउने","Shape wire pieces into simple forms"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","कागज काटेर वा च्यातेर नमुना बनाउने","Make a model from cut or torn paper"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","खेर जाने सामग्री सङ्कलन र जडान गरी वस्तु बनाउने","Collect and join discarded materials to construct an object"],
    ["गायन र वादन","लय र तालमा समूहसँग राष्ट्रिय गान र कक्षागत गीत गाउने","Sing the national anthem and class song in rhythm with a group"],
    ["गायन र वादन","पाठ्यपुस्तकको एउटा बालगीत समूहमा भाका मिलाएर गाउने","Sing one textbook children's song in tune with a group"],
    ["गायन र वादन","हार्मोनियम वा किबोर्डको स्वर सुनेर स्वराभ्यास गर्ने","Practise matching notes from a harmonium or keyboard"],
    ["गायन र वादन","स्थानीय वाद्ययन्त्र चिन्ने","Identify local musical instruments"],
    ["गायन र वादन","कक्षाको गीतको एउटा ताल ताली वा तालवाद्यमा बजाउने","Clap or play a rhythm from a class song on percussion"],
    ["नृत्य र अभिनय","कक्षागत गीतमा हाउभाउसहित तालमा नाच्ने","Dance expressively in time to the class song"],
    ["नृत्य र अभिनय","सिकेको एउटा बालगीतमा लय र हाउभाउ मिलाई नाच्ने","Dance to one learned children's song with expression and rhythm"],
    ["नृत्य र अभिनय","पाठ्यपुस्तकको एउटा कथा एकल अभिनय गर्ने","Act out a textbook story individually"]
  ],
  '5:healthphysicalcreativeart': [
    ["व्यक्तिगत स्वच्छता","ज्ञानेन्द्रिय सफा राख्ने र हेरचाह गर्ने","Care for the sense organs and keep them clean"],
    ["व्यक्तिगत स्वच्छता","सफा लुगा लगाउने र त्यसको महत्त्व बताउने","Wear clean clothes and explain why it matters"],
    ["व्यक्तिगत स्वच्छता","आराम, निद्रा र व्यायाम किन चाहिन्छ बताउने","Explain the importance of rest, sleep and exercise"],
    ["व्यक्तिगत स्वच्छता","महिनावारीमा स्वस्थ र सुरक्षित बानी बताउने","Describe healthy and safe menstrual practices"],
    ["व्यक्तिगत स्वच्छता","महिनावारीको स्वच्छतामा साथी र परिवारको सहयोग बताउने","Explain how friends and family support menstrual hygiene"],
    ["वातावरणीय सरसफाइ","वरपर सफा राख्नुको महत्त्व बताउने","Explain the importance of environmental sanitation"],
    ["वातावरणीय सरसफाइ","पानी शुद्ध गर्ने विधि अपनाउने","Use methods of water purification"],
    ["वातावरणीय सरसफाइ","प्रदूषणबाट स्वास्थ्यमा पर्ने असर बताउने","Describe health effects of pollution"],
    ["वातावरणीय सरसफाइ","प्रदूषणबाट जोगिने उपाय बताउने","Describe ways to protect oneself from pollution"],
    ["वातावरणीय सरसफाइ","वातावरणको प्रदूषण घटाउने उपाय बताउने","Suggest ways to reduce environmental pollution"],
    ["वातावरणीय सरसफाइ","जैविक र अजैविक फोहोर व्यवस्थापन गर्ने","Manage organic and inorganic waste"],
    ["खाना र पोषण","पोषण र पोषक तत्त्व चिनाउने","Explain nutrition and nutrients"],
    ["खाना र पोषण","पोषक तत्त्वका काम बताउने","Describe nutrient functions"],
    ["खाना र पोषण","खानेकुरा जोगाएर राख्ने विधि बताउने","Describe food preservation methods"],
    ["खाना र पोषण","स्थानीय उत्पादनका खानेकुरा चिनाउने","Identify locally produced foods"],
    ["खाना र पोषण","स्थानीय खानाबाट सन्तुलित आहार छान्ने र खाने तरिका बताउने","Explain how to choose and use local foods for a balanced diet"],
    ["खाना र पोषण","जङ्क फुडका स्वास्थ्य असर बताई त्यसबाट टाढा रहने","Explain health effects of junk food and avoid it"],
    ["रोग, धूमपान र मद्यपान","प्रत्यक्ष सम्पर्कबाट सर्ने रोग चिन्ने","Identify diseases spread through direct contact"],
    ["रोग, धूमपान र मद्यपान","सम्पर्कबाट सर्ने रोग रोक्ने उपाय अपनाउने","Practise prevention of contact-transmitted diseases"],
    ["रोग, धूमपान र मद्यपान","कीराको टोकाइबाट सर्ने रोग चिन्ने","Identify diseases transmitted by insect bites"],
    ["रोग, धूमपान र मद्यपान","कीराको टोकाइबाट सर्ने रोग रोक्ने उपाय अपनाउने","Practise prevention of diseases spread by insect bites"],
    ["रोग, धूमपान र मद्यपान","जनावरको टोकाइबाट सर्ने रोग चिन्ने","Identify diseases transmitted by animal bites"],
    ["रोग, धूमपान र मद्यपान","जनावरको टोकाइबाट सर्ने रोग रोक्ने उपाय अपनाउने","Practise prevention of diseases spread by animal bites"],
    ["रोग, धूमपान र मद्यपान","नसर्ने रोगका जोखिम र रोकथाम बुझाउने","Describe noncommunicable diseases, risk factors and prevention"],
    ["रोग, धूमपान र मद्यपान","मद्यपानको अर्थ, कारण र परिणाम बताउने","Explain alcohol use, its causes and effects"],
    ["रोग, धूमपान र मद्यपान","मद्यपानका व्यक्तिगत, पारिवारिक र सामाजिक असर सूचीकृत गर्ने","List effects of alcohol use on individuals, families and communities"],
    ["रोग, धूमपान र मद्यपान","मद्यपानबाट जोगिने उपाय बताउने","Describe ways to avoid alcohol use"],
    ["सुरक्षा र प्राथमिक उपचार","सडक दुर्घटनाका जोखिमबाट जोगिने व्यवहार अपनाउने","Practise measures to avoid road accident hazards"],
    ["सुरक्षा र प्राथमिक उपचार","कुकुरको टोकाइबाट जोगिने सावधानी अपनाउने","Take precautions to avoid dog bites"],
    ["सुरक्षा र प्राथमिक उपचार","पानीमा डुब्नबाट जोगिने सावधानी अपनाउने","Take precautions to prevent drowning"],
    ["सुरक्षा र प्राथमिक उपचार","प्राथमिक उपचारको अर्थ बताउने","Explain what first aid is"],
    ["सुरक्षा र प्राथमिक उपचार","प्राथमिक उपचार बाकसका सामग्री र तिनको आवश्यकता बताउने","Identify first aid kit supplies and explain why each is needed"],
    ["कवाज र शारीरिक कसरत","कवाज र कसरतको महत्त्व बताउने","Explain the value of drill and exercise"],
    ["कवाज र शारीरिक कसरत","आदेशअनुसार छिटो हिँड, गोडा चाल र अड गर्ने","Perform quick march, mark time and halt on command"],
    ["कवाज र शारीरिक कसरत","आदेशअनुसार दायाँ नजर र सिधा नजर गर्ने","Perform eyes right and eyes front on command"],
    ["कवाज र शारीरिक कसरत","आदेश र नियमअनुसार कसरत देखाउने","Demonstrate exercises following commands and rules"],
    ["एथलेटिक्स र जिम्नास्टिक्स","उभिएर दौड सुरु गर्ने र समूह दौड अभ्यास गर्ने","Practise standing starts and simple group races"],
    ["एथलेटिक्स र जिम्नास्टिक्स","ट्र्याकमा क्राउच स्टार्ट देखाउने","Demonstrate a crouch start on a track"],
    ["एथलेटिक्स र जिम्नास्टिक्स","७५ र १०० मिटर दौडको सीप देखाउने","Demonstrate the 75 and 100 metre runs"],
    ["एथलेटिक्स र जिम्नास्टिक्स","कैंची शैलीमा हाइजम्प देखाउने","Demonstrate the scissors high jump"],
    ["एथलेटिक्स र जिम्नास्टिक्स","लामो उफ्राइको सीप देखाउने","Demonstrate long jump technique"],
    ["एथलेटिक्स र जिम्नास्टिक्स","क्रस स्किपिङ र लामो डोरीमा समूह स्किपिङ गर्ने","Practise cross skipping and group skipping with a turning long rope"],
    ["एथलेटिक्स र जिम्नास्टिक्स","पछाडि बिस्तारै पल्टने सीप देखाउने","Demonstrate a controlled backward roll"],
    ["एथलेटिक्स र जिम्नास्टिक्स","बार, पोल र डोरीमा झुन्डिने र ओर्लने सीप देखाउने","Demonstrate hanging and descending on bars, poles and ropes"],
    ["एथलेटिक्स र जिम्नास्टिक्स","छेउतिर मुढाजस्तै र काँधमा टेकेर पल्टने सीप देखाउने","Demonstrate a sideways log roll and a shoulder roll"],
    ["एथलेटिक्स र जिम्नास्टिक्स","फरक आकारमा शरीर सन्तुलित राख्ने","Balance the body in different shapes"],
    ["साधारण स्थानीय र बल खेलहरू","साधारण खेलको महत्त्व छलफल गर्ने","Discuss the value of simple games"],
    ["साधारण स्थानीय र बल खेलहरू","स्थानीय खेल किन महत्त्वपूर्ण छन् बताउने","Explain why local games matter"],
    ["साधारण स्थानीय र बल खेलहरू","मनोरञ्जनका लागि साधारण खेल खेल्ने","Play simple games for enjoyment"],
    ["साधारण स्थानीय र बल खेलहरू","आफ्नो ठाउँका खेल नियमअनुसार खेल्ने","Play local games according to their rules"],
    ["साधारण स्थानीय र बल खेलहरू","फुटबलमा ड्रिब्लिङ गर्ने","Dribble a football"],
    ["साधारण स्थानीय र बल खेलहरू","खुट्टाको भित्री भागले फुटबल हान्ने","Kick a football with the inside of the foot"],
    ["साधारण स्थानीय र बल खेलहरू","खुट्टाको बाहिरी भागले फुटबल हान्ने","Kick a football with the outside of the foot"],
    ["साधारण स्थानीय र बल खेलहरू","बास्केटबलमा ड्रिब्लिङ गर्ने","Dribble a basketball"],
    ["साधारण स्थानीय र बल खेलहरू","बास्केटबलमा पास गर्ने","Pass a basketball"],
    ["साधारण स्थानीय र बल खेलहरू","डजबलमा पास दिने र समात्ने","Pass and catch in dodgeball"],
    ["साधारण स्थानीय र बल खेलहरू","डजबलमा बल छल्ने सीप देखाउने","Demonstrate dodging in dodgeball"],
    ["साधारण स्थानीय र बल खेलहरू","समूहमा फुटबल, बास्केटबल र डजबल खेल्ने","Play football, basketball and dodgeball in groups"],
    ["योग","प्राणायामको महत्त्व बताउने","Explain the importance of pranayama"],
    ["योग","ध्यानको महत्त्व बताउने","Explain the importance of meditation"],
    ["योग","सामान्य प्राणायाम र ध्यान अभ्यास गर्ने","Practise basic pranayama and meditation"],
    ["योग","ताडासन चिनाउने र प्रदर्शन गर्ने","Describe and demonstrate Tadasana"],
    ["योग","पर्वतासन चिनाउने र प्रदर्शन गर्ने","Describe and demonstrate Parvatasana"],
    ["योग","त्रिकोणासन चिनाउने र प्रदर्शन गर्ने","Describe and demonstrate Trikonasana"],
    ["रेखाचित्र र रङ","रेखाचित्रका आधारभूत पक्ष बताउने","Describe the basics of line drawing"],
    ["रेखाचित्र र रङ","फरक आकृतिको बाहिरी रूपरेखा कोर्ने","Sketch the outlines of different forms"],
    ["रेखाचित्र र रङ","अनुभव र कल्पनाका चित्र कोर्ने","Draw from personal experience and imagination"],
    ["रेखाचित्र र रङ","दोहोरिने र नदोहोरिने बुट्टा बनाउने","Create repeating and nonrepeating patterns"],
    ["रेखाचित्र र रङ","रेखाङ्कनमा रङ भर्ने","Apply colour to outline sketches"],
    ["रेखाचित्र र रङ","वस्तु हेरेर चित्र बनाई सुहाउँदो रङ भर्ने","Draw objects from observation and choose suitable colours"],
    ["रेखाचित्र र रङ","विषय छानेर समूहमा भित्तेचित्र बनाउने","Create a group mural on a theme"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","काठका फरक बनावट चिन्ने","Identify different wood textures"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","काठका रेसाको छाप निकाल्ने","Print the grain of different woods"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","एउटा छापमाथि अर्को खप्टाएर छाप्ने","Layer one print over another"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","माटो थप्ने र हटाउने विधिबाट नमुना बनाउने","Build clay models using additive and subtractive methods"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","उपलब्ध र पुनःप्रयोगयोग्य वस्तुबाट कोलाज बनाउने","Create a collage from available and discarded materials"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","कागज, चोया वा स्थानीय सामग्री काटेर वा पट्टी बनाई वस्तु बनाउने","Construct an object from cut, torn or strip-shaped paper, bamboo or local materials"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","दुई रङका कागज वा चोयाले बुन्ने","Weave with paper or bamboo strips in two colours"],
    ["छपाइ, माटाको काम, कोलाज र निर्माण कार्य","लचिला सामग्रीबाट बुनाइ गर्ने","Weave with flexible materials"],
    ["गायन र वादन","राष्ट्रिय गान र कक्षागत गीत एकल र समूहमा गाई ताल गनेर ताली दिने","Sing the anthem and class song alone and together, counting and clapping the beat"],
    ["गायन र वादन","पाठ्यपुस्तकका दुई बालगीत भाका मिलाएर गाउने","Sing two textbook children's songs in tune"],
    ["गायन र वादन","हार्मोनियम वा किबोर्डको स्वरमा अलङ्कारसहित अभ्यास गर्ने","Practise notes with melodic patterns using a harmonium or keyboard"],
    ["गायन र वादन","स्थानीय वाद्ययन्त्रको परिचय दिने","Describe local musical instruments"],
    ["गायन र वादन","स्वर सुन्दै लय गनेर तालवाद्य वा ताली बजाउने","Listen to practised notes, count beats and clap or play percussion"],
    ["गायन र वादन","कहरवा र झ्याउरे ताल बजाउने वा सिकेका दुई गीतका ताल अभ्यास गर्ने","Play Kaharwa and Jhyāure rhythms or practise the rhythms of two class songs by clapping or playing percussion"],
    ["नृत्य र अभिनय","कक्षागत गीतमा हाउभाउसहित तालमा नाच्ने","Dance expressively in time to the class song"],
    ["नृत्य र अभिनय","सिकेका दुई गीतमा हाउभाउ र ताल मिलाई नाच्ने","Dance to two learned songs using expression and rhythm"],
    ["नृत्य र अभिनय","पाठ्यपुस्तकको कथा एकल र समूहमा अभिनय गर्ने","Act out a textbook story alone and in a group"]
  ],
  // Grade-specific science indicators from CDC 2083, Annex 3(e).
  '4:science': [
    ["वैज्ञानिक सिकाइ","अवलोकन, वर्गीकरण र परीक्षण गरेर तिनको महत्त्व बताउने","Observe, classify and test, then explain why each activity matters"],
    ["वैज्ञानिक सिकाइ","उपकरणको चित्र र रेखाचित्र कोर्ने","Draw scientific instruments and their schematic diagrams"],
    ["वैज्ञानिक सिकाइ","प्रयोगका सावधानी बताउने र पालना गर्ने","Explain and follow precautions during experiments"],
    ["वैज्ञानिक सिकाइ","नापको अर्थ र दैनिक उदाहरण दिने","Explain measurement using everyday examples"],
    ["वैज्ञानिक सिकाइ","प्रयोगमा नाप किन चाहिन्छ भन्ने बताउने","Explain why measurements matter in experiments"],
    ["सूचना तथा सञ्चार प्रविधि","पत्रपत्रिका, चिठी, सूचनापाटी र विद्युतीय सञ्चारमाध्यम चिन्ने","Identify newspapers, letters, noticeboards, television, radio and phones as information sources"],
    ["सूचना तथा सञ्चार प्रविधि","कम्प्युटर चिनाउने र प्रयोगका उदाहरण खोज्ने","Describe a computer and find examples of its use"],
    ["सूचना तथा सञ्चार प्रविधि","चित्र बनाउने र टाइप गर्ने सफ्टवेयर चलाउने","Use painting and typing programs"],
    ["सूचना तथा सञ्चार प्रविधि","फोन र कम्प्युटर चलाउँदा आफू र कम्प्युटर सुरक्षित राख्ने","Practise personal and computer safety when using phones and computers"],
    ["सूचना तथा सञ्चार प्रविधि","इन्टरनेटमा आवश्यक जानकारी खोज्ने","Find information on the internet"],
    ["जीव र वातावरण","जीवलाई असर गर्ने प्रकाश, ताप, हावा, पानी, माटो र अन्य जीव चिन्ने","Identify how light, heat, air, water, soil and other organisms affect living things"],
    ["जीव र वातावरण","जीव र वातावरणका तत्त्वबीचको सम्बन्ध खोल्ने","Describe relationships between organisms and environmental factors"],
    ["जीव र वातावरण","मानिस र अन्य जीवको सङ्ख्या बढ्दा वातावरणमा पर्ने असर बताउने","Explain environmental effects of growing human and other populations"],
    ["जीवहरूको वर्गीकरण","मेरुदण्ड हुने र नहुने जनावर छुट्याउने","Distinguish animals with backbones from those without"],
    ["जीवहरूको वर्गीकरण","अण्डा पार्ने र बच्चा जन्माउने जनावरका विशेषता तुलना गर्ने","Compare egg-laying animals with animals that give birth to live young"],
    ["जीवहरूको वर्गीकरण","स्थलचर र जलचर जनावर चिनेर विशेषता तुलना गर्ने","Identify land and aquatic animals and compare their features"],
    ["जीवहरूको वर्गीकरण","बिरुवाका भाग चिन्ने र चित्रमा नाम लेख्ने","Identify plant parts, draw them and label each part"],
    ["जीवहरूको वर्गीकरण","झारपात, बुट्यान र रूख छुट्याएर फरक बताउने","Classify plants as herbs, shrubs or trees and explain their differences"],
    ["जीवहरूको वर्गीकरण","स्थल र जलका बिरुवा चिनेर विशेषता तुलना गर्ने","Identify land and aquatic plants and compare their features"],
    ["जीवन प्रक्रिया","जनावर हुर्कने चरण वर्णन गर्ने","Describe stages of animal development"],
    ["जीवन प्रक्रिया","पुतलीको जीवनचक्र हेरेर हरेक अवस्था चिनाउने","Observe, identify and describe stages in a butterfly’s life cycle"],
    ["जीवन प्रक्रिया","बिउबाट बिरुवा हुर्काई देखिएका चरण वर्णन गर्ने","Grow a plant from seed and describe each observed stage"],
    ["पदार्थ","पानीका गुण चिन्ने","Identify properties of water"],
    ["पदार्थ","पानीका तीन अवस्था र तापको भूमिका बताउने","Identify the three states of water and explain how heat affects changes of state"],
    ["पदार्थ","बाफ बन्ने, पानी बन्ने, जम्ने र पग्लने परिवर्तन हेरेर बताउने","Observe and describe evaporation, condensation, freezing and melting"],
    ["पदार्थ","जलचक्रको नमुना बनाएर देखाउने","Make and demonstrate a water-cycle model"],
    ["पदार्थ","पानीका भौतिक गुणमा अवाञ्छित परिवर्तनलाई प्रदूषणसँग जोड्ने","Explain water pollution in terms of undesirable changes in physical properties"],
    ["पदार्थ","स्थानीय पानीका स्रोतमा प्रदूषणका कारण र घटाउने उपाय खोज्ने","Investigate pollution in local water sources and ways to reduce it"],
    ["पदार्थ","पानीघट्ट र जलविद्युत्‌मा पानीको उपयोग बताउने","Describe how water powers mills and generates electricity"],
    ["पदार्थ","पानीका स्रोत जोगाउने तरिका बताउने","Describe ways to conserve water sources"],
    ["पदार्थ","हावामा ग्यास, जलवाष्प र धुलो मिसिएको बताउने","Describe air as a mixture containing gases, water vapour and dust"],
    ["पदार्थ","हावाका भौतिक गुण र उपयोग उदाहरणसहित बताउने","Identify physical properties of air and illustrate its uses"],
    ["पदार्थ","हावाको गुण बिग्रनुलाई वायु प्रदूषणका रूपमा चिनाउने","Explain air pollution as an undesirable change in air quality"],
    ["पदार्थ","स्थानीय वायु प्रदूषणका कारण, असर र रोकथाम प्रस्तुत गर्ने","Present local causes, effects and ways to reduce air pollution"],
    ["पदार्थ","चट्टान चिन्ने र कडा वा नरम समूहमा राख्ने","Identify rocks and group them by hardness"],
    ["पदार्थ","चट्टानका भौतिक गुण र उपयोग बताउने","Describe physical properties and everyday uses of rocks"],
    ["दैनिक जीवनमा शक्ति","काम गर्ने क्षमताका रूपमा शक्तिको उदाहरण दिने","Use examples to explain energy as the capacity to do work"],
    ["दैनिक जीवनमा शक्ति","मानिस, जनावर र इन्जिनका शक्तिस्रोत छुट्याउने","Identify energy sources for people, animals and engines"],
    ["दैनिक जीवनमा शक्ति","दैनिक काममा बिजुलीका उपयोग देखाउने","Give examples of everyday electricity use"],
    ["दैनिक जीवनमा शक्ति","विद्युत् प्राप्त हुने स्रोत चिनाउने","Identify sources of electricity"],
    ["दैनिक जीवनमा शक्ति","विद्युत् चालक र कुचालक छुट्याउने","Distinguish electrical conductors from insulators"],
    ["दैनिक जीवनमा शक्ति","चुम्बकबाट आकर्षित हुने र नहुने वस्तु जाँच्ने","Use a magnet to sort magnetic and nonmagnetic materials"],
    ["दैनिक जीवनमा शक्ति","चुम्बकका गुण देखाउने र आकर्षण क्षमता तुलना गर्ने","Demonstrate magnetic properties and compare magnet strengths"],
    ["दैनिक जीवनमा शक्ति","दैनिक काममा चुम्बकको उपयोग बताउने","Describe everyday uses of magnets"],
    ["पृथ्वी र अन्तरिक्ष","पृथ्वीको आकार र स्वरूप वर्णन गर्ने","Describe Earth's shape and form"],
    ["पृथ्वी र अन्तरिक्ष","स्थलमण्डल, जलमण्डल र वायुमण्डल चिनाउने","Describe the lithosphere, hydrosphere and atmosphere"],
    ["पृथ्वी र अन्तरिक्ष","मौसमका प्रकार र तिनअनुसार मानिसका गतिविधि बताउने","Describe weather types and associated human activities"],
    ["पृथ्वी र अन्तरिक्ष","मौसम कस्तो होला भनी पूर्वानुमान गर्ने","Make a weather forecast"],
    ["पृथ्वी र अन्तरिक्ष","प्राकृतिक विपत्तिका असर बताउने र बच्ने उपाय अपनाउने","Identify natural disasters, describe their effects and practise protective measures"]
  ],
  '5:science': [
    ["वैज्ञानिक सिकाइ","वैज्ञानिक सिकाइको प्रक्रिया बताउने","Outline the process of scientific learning"],
    ["वैज्ञानिक सिकाइ","अवलोकन, प्रयोग र सोधखोजका सरल काम गर्ने","Carry out simple observations, experiments and inquiries"],
    ["वैज्ञानिक सिकाइ","वैज्ञानिक अध्ययनमा अवलोकन, प्रयोग र सोधखोजको उपयोग बताउने","Explain the value of observation, experimentation and inquiry"],
    ["वैज्ञानिक सिकाइ","उपकरणको रेखाचित्र बनाई काम बताउने","Draw schematic diagrams of scientific instruments and describe their uses"],
    ["वैज्ञानिक सिकाइ","मिटर स्केल, तराजु र स्टपवाचबाट लम्बाइ, पिण्ड र समय नाप्ने","Measure length, mass and time using a metre rule, balance and stopwatch"],
    ["वैज्ञानिक सिकाइ","मापक सिलिन्डरबाट ठोस र तरलको आयतन नाप्ने","Use a measuring cylinder to determine solid and liquid volumes"],
    ["सूचना तथा सञ्चार प्रविधि","सञ्चारका स्रोत चिनाउने र चाहिएको सूचना खोज्ने","Name communication sources and use them to locate information"],
    ["सूचना तथा सञ्चार प्रविधि","व्यक्तिगत, अन्तरव्यक्तिगत र आमसञ्चार चिनेर प्रयोग गर्ने","Identify and use personal, interpersonal and mass communication"],
    ["सूचना तथा सञ्चार प्रविधि","सिक्नका लागि मोबाइल फोन प्रयोग गर्ने","Use a mobile phone for learning"],
    ["सूचना तथा सञ्चार प्रविधि","मानिस र कम्प्युटरका समानता र भिन्नता बताउने","Compare humans and computers"],
    ["सूचना तथा सञ्चार प्रविधि","वर्ड प्रोसेसरमा सरल कागजात बनाउने","Create a simple document in a word processor"],
    ["सूचना तथा सञ्चार प्रविधि","चित्र बनाउने र टाइप गर्ने सफ्टवेयरमा अभ्यास गर्ने","Practise using painting and typing software"],
    ["जीव र वातावरण","जीवका लागि ताप र प्रकाश किन चाहिन्छ भनी तर्क दिने","Give reasons why organisms need heat and light"],
    ["जीव र वातावरण","आफ्नो वातावरणमा ऊर्जाका स्रोत खोज्ने","Identify energy sources in the environment"],
    ["जीव र वातावरण","अनावश्यक र अत्यधिक ऊर्जा खपतको वातावरणीय असर बताउने","Explain environmental effects of unnecessary or excessive energy use"],
    ["जीव र वातावरण","ऊर्जा खपतका असर घटाउने उपाय बताई अपनाउने","Explain and practise ways to reduce impacts of excessive energy use"],
    ["जीवहरूको वर्गीकरण","मेरुदण्ड हुने जनावरका साझा विशेषता बताउने","Describe common features of vertebrates"],
    ["जीवहरूको वर्गीकरण","बिउ, जरा, डाँठ र पात तुलना गरी एकदलीय र दुईदलीय छुट्याउने","Classify monocots and dicots by comparing seeds, roots, stems and leaves"],
    ["जीवहरूको वर्गीकरण","जरा, डाँठ, पात, फूल र फलको काम बताउने","Describe functions of roots, stems, leaves, flowers and fruits"],
    ["जीवन प्रक्रिया","जीवन प्रक्रियाको अर्थ बताउने","Explain what a life process is"],
    ["जीवन प्रक्रिया","पोषण, निष्कासन, श्वासप्रश्वास, परिवहन र प्रजननबारे व्याख्या गर्ने","Explain nutrition, excretion, respiration, transport and reproduction as life processes"],
    ["जीवन प्रक्रिया","जीवन प्रक्रियाका आधारमा बिरुवा र जनावर तुलना गर्ने","Compare plants and animals by their life processes"],
    ["पदार्थ","पिण्ड र ओगट्ने ठाउँका आधारमा पदार्थ चिनाउने","Define matter by its mass and the space it occupies"],
    ["पदार्थ","पदार्थका भौतिक गुण जाँच्ने","Test physical properties of materials"],
    ["पदार्थ","भौतिक गुणबाट ठोस, तरल र ग्यास छुट्याउने","Classify solids, liquids and gases by physical properties"],
    ["पदार्थ","तीन अवस्थाका भौतिक गुण तुलना गर्ने","Compare properties of the three states of matter"],
    ["पदार्थ","तापले पदार्थमा ल्याउने परिवर्तन बताउने","Explain how heat affects matter"],
    ["पदार्थ","दैनिक जीवनमा तापका फाइदा र बेफाइदा खोज्ने","Investigate beneficial and harmful effects of heat in daily life"],
    ["पदार्थ","पदार्थ मिसाएर मिश्रण बनाउने र अर्थ बताउने","Combine substances to make a mixture and explain what it is"],
    ["पदार्थ","ठोस–ठोस, ठोस–तरल, तरल–तरल, तरल–ग्यास र ग्यास–ग्यास मिश्रणका उदाहरण दिने","Give examples of solid–solid, solid–liquid, liquid–liquid, liquid–gas and gas–gas mixtures"],
    ["पदार्थ","समाङ्ग र विषमाङ्ग मिश्रण चिनेर तुलना गर्ने","Identify and compare homogeneous and heterogeneous mixtures"],
    ["पदार्थ","हातले टिपेर, थिग्र्याएर र निथारेर, निफनेर, चालेर वा छानेर मिश्रण छुट्याउने र विधि बुझाउने","Separate mixtures and explain hand sorting, settling and decanting, winnowing, sieving and filtration"],
    ["दैनिक जीवनमा शक्ति","प्रकाशका स्रोत चिन्ने","Identify light sources"],
    ["दैनिक जीवनमा शक्ति","दृश्य र अदृश्य वस्तुको अर्थ बताई उदाहरण चिन्ने","Define and identify visible and invisible objects"],
    ["दैनिक जीवनमा शक्ति","पारदर्शी, अर्धपारदर्शी र अपारदर्शी वस्तु चिन्ने र उपयोग बताउने","Identify transparent, translucent and opaque materials and explain their uses"],
    ["दैनिक जीवनमा शक्ति","प्रकाशका सात रङ देखाउने","Demonstrate the seven colours of light"],
    ["दैनिक जीवनमा शक्ति","कम्पनबाट निस्कने ऊर्जाका रूपमा ध्वनि उदाहरणसहित बुझाउने","Use examples to explain sound as energy produced by vibration"],
    ["दैनिक जीवनमा शक्ति","ध्वनिका स्रोत पत्ता लगाउने","Identify sources of sound"],
    ["दैनिक जीवनमा शक्ति","ध्वनिलाई चर्कोपन र तीखोपनअनुसार छुट्याउने","Group sounds by loudness and pitch"],
    ["दैनिक जीवनमा शक्ति","प्रयोग गरेर ध्वनिको भिन्नता र त्यसको कारण चिन्ने","Investigate how different sounds are produced and identify the conditions that change them"],
    ["दैनिक जीवनमा शक्ति","चर्को आवाजले पार्ने खराब असर बताउने","Describe harmful effects of loud noise"],
    ["दैनिक जीवनमा शक्ति","आवाज प्रयोग गर्दा उचित व्यवहार अपनाउने","Practise considerate use of sound"],
    ["दैनिक जीवनमा शक्ति","सेल, स्विच, तार र चिम वा एलईडीबाट बत्ती बाली खुला र बन्द परिपथ बुझाउने","Light a bulb or LED with a dry cell, switch and wire and explain open and closed circuits"],
    ["दैनिक जीवनमा शक्ति","परिपथका तार, सेल, चिम र स्विचको काम बताउने","Describe what the wire, cell, lamp and switch do in a circuit"],
    ["दैनिक जीवनमा शक्ति","विद्युत् चलाउँदा सुरक्षित तरिका अपनाउने","Practise electrical safety"],
    ["पृथ्वी र अन्तरिक्ष","सूर्य, पृथ्वी, चन्द्रमा र अन्य आकाशीय पिण्ड चिनाउने","Identify the Sun, Earth, Moon and other celestial bodies"],
    ["पृथ्वी र अन्तरिक्ष","पृथ्वीको अक्षीय घुमाइ देखाई दिन र रात बुझाउने","Demonstrate Earth's rotation and explain day and night"],
    ["पृथ्वी र अन्तरिक्ष","पृथ्वी र चन्द्रमाको परिक्रमा नमुनाबाट देखाउने","Model Earth orbiting the Sun and the Moon orbiting Earth"],
    ["पृथ्वी र अन्तरिक्ष","चन्द्रमाको देखिने आकार हेरेर कलाहरू चित्रमा बुझाउने","Observe changes in the Moon's appearance and illustrate its phases"]
  ],
  // CDC assessment guide 2083, Annex 3(a). Keep the numbered areas separate when genres recur.
  '4:nepali': [
    ["क्षेत्र १ — कविता (नीतिपरक)","सुनाइ — सुनेको कविता साथीहरूसँग छलफल गर्ने"],
    ["क्षेत्र १ — कविता (नीतिपरक)","बोलाइ — अवसरअनुसार आफ्नो परिचय दिने"],
    ["क्षेत्र १ — कविता (नीतिपरक)","पढाइ — उचित गति, विराम र लयमा कविता पढेर त्यसको भाव बताउने"],
    ["क्षेत्र १ — कविता (नीतिपरक)","लेखाइ — दिइएको अनुच्छेद हेरेर सार्ने"],
    ["क्षेत्र १ — कविता (नीतिपरक)","शब्दभण्डार — उस्तै लय भएका शब्द खोजेर सुनाउने"],
    ["क्षेत्र १ — कविता (नीतिपरक)","भाषिक संरचना — नाम र सर्वनाम छुट्याएर वाक्यमा प्रयोग गर्ने"],
    ["क्षेत्र २ — कथा (लोक)","सुनाइ — लोककथा सुनेर आफ्नो प्रतिक्रिया दिने"],
    ["क्षेत्र २ — कथा (लोक)","बोलाइ — आदर देखाउने भाषा प्रयोग गरी संवाद गर्ने"],
    ["क्षेत्र २ — कथा (लोक)","पढाइ — कथा पढेर मुख्य कुरा बताउने"],
    ["क्षेत्र २ — कथा (लोक)","लेखाइ — सुनाइएको अनुच्छेद सुनेर लेख्ने"],
    ["क्षेत्र २ — कथा (लोक)","शब्दभण्डार — उस्तै र उल्टो अर्थ दिने शब्द चिनेर प्रयोग गर्ने"],
    ["क्षेत्र २ — कथा (लोक)","भाषिक संरचना — विशेषण चिनेर वाक्यमा राख्ने"],
    ["क्षेत्र ३ — निबन्ध (शिक्षा)","सुनाइ — सुनेको निबन्धबारे छलफल गरेर आफ्नो धारणा दिने"],
    ["क्षेत्र ३ — निबन्ध (शिक्षा)","बोलाइ — प्रसङ्ग मिलाएर स्वाभाविक रूपमा बोल्ने"],
    ["क्षेत्र ३ — निबन्ध (शिक्षा)","पढाइ — निबन्ध पढेर त्यसको आशय बताउने"],
    ["क्षेत्र ३ — निबन्ध (शिक्षा)","लेखाइ — दिइएको निर्देशनअनुसार अनुच्छेद तयार गर्ने"],
    ["क्षेत्र ३ — निबन्ध (शिक्षा)","शब्दभण्डार — एउटै शब्दका फरक अर्थ चिनेर प्रयोग गर्ने"],
    ["क्षेत्र ३ — निबन्ध (शिक्षा)","भाषिक संरचना — क्रियापद चिनेर वाक्यमा प्रयोग गर्ने"],
    ["क्षेत्र ४ — चिठी (घरायसी)","सुनाइ — सुनेको कुराबाट अनुमान गरी बताउने"],
    ["क्षेत्र ४ — चिठी (घरायसी)","बोलाइ — शिष्ट भाषा प्रयोग गरी शुभकामना साटासाट गर्ने"],
    ["क्षेत्र ४ — चिठी (घरायसी)","पढाइ — चिठी पढेर त्यसको ढाँचा र आशय बताउने"],
    ["क्षेत्र ४ — चिठी (घरायसी)","लेखाइ — घरायसी चिठीको जवाफ लेख्ने"],
    ["क्षेत्र ४ — चिठी (घरायसी)","शब्दभण्डार — सम्बोधन र शिष्टाचार जनाउने शब्द छानेर प्रयोग गर्ने"],
    ["क्षेत्र ४ — चिठी (घरायसी)","भाषिक संरचना — अव्यय छुट्याएर वाक्यमा प्रयोग गर्ने"],
    ["क्षेत्र ५ — संवाद (खेलकुद)","सुनाइ — सुनेको संवादमा प्रतिक्रिया दिने"],
    ["क्षेत्र ५ — संवाद (खेलकुद)","बोलाइ — परिस्थितिअनुसार भूमिका लिएर बोल्ने"],
    ["क्षेत्र ५ — संवाद (खेलकुद)","पढाइ — संवाद पढेर के कुरा भएको हो वर्णन गर्ने"],
    ["क्षेत्र ५ — संवाद (खेलकुद)","लेखाइ — विषय मिलाएर अधुरो संवाद पूरा गर्ने"],
    ["क्षेत्र ५ — संवाद (खेलकुद)","शब्दभण्डार — उस्तै सुनिने तर फरक अर्थ लाग्ने शब्द चिनेर प्रयोग गर्ने"],
    ["क्षेत्र ५ — संवाद (खेलकुद)","भाषिक संरचना — नाम, सर्वनाम, विशेषण र क्रियापद छुट्याएर प्रयोग गर्ने"],
    ["क्षेत्र ६ — कथा (सामाजिक)","सुनाइ — कथा सुनेर प्रश्न सोध्ने र उत्तर दिने"],
    ["क्षेत्र ६ — कथा (सामाजिक)","बोलाइ — परिस्थिति सुहाउँदो कुराकानी गर्ने"],
    ["क्षेत्र ६ — कथा (सामाजिक)","पढाइ — कथा पढेर त्यसको बनोट, पात्र र घटना छुट्याउने"],
    ["क्षेत्र ६ — कथा (सामाजिक)","लेखाइ — निर्देशनअनुसार आफ्नो संस्कृतिबारे लेख्ने"],
    ["क्षेत्र ६ — कथा (सामाजिक)","शब्दभण्डार — सामाजिक जीवनसँग सम्बन्धित शब्द चिनेर प्रयोग गर्ने"],
    ["क्षेत्र ६ — कथा (सामाजिक)","भाषिक संरचना — लेख्यचिह्न चिनेर उचित ठाउँमा राख्ने"],
    ["क्षेत्र ७ — जीवनी (राष्ट्रिय)","सुनाइ — सुनेको कुरा आधार मानी अनुमान र कल्पना गरेर वर्णन गर्ने"],
    ["क्षेत्र ७ — जीवनी (राष्ट्रिय)","बोलाइ — अवस्थाअनुसार अनुमति र निर्देशनको भाषा प्रयोग गर्ने"],
    ["क्षेत्र ७ — जीवनी (राष्ट्रिय)","पढाइ — जीवनी पढेर प्रमुख घटना क्रमसँग बताउने"],
    ["क्षेत्र ७ — जीवनी (राष्ट्रिय)","लेखाइ — प्राप्त विवरण मिलाएर जीवनी लेख्ने"],
    ["क्षेत्र ७ — जीवनी (राष्ट्रिय)","शब्दभण्डार — शब्दका सङ्क्षिप्त रूप चिनेर प्रयोग गर्ने"],
    ["क्षेत्र ७ — जीवनी (राष्ट्रिय)","भाषिक संरचना — भूतकाल चिनेर वाक्यमा प्रयोग गर्ने"],
    ["क्षेत्र ८ — निबन्ध (कृषि)","सुनाइ — सुनेको निबन्धका मुख्य बुँदा टिप्ने"],
    ["क्षेत्र ८ — निबन्ध (कृषि)","बोलाइ — खेतीपातीको काममा चाहिने कुरा प्रसङ्गअनुसार बताउने"],
    ["क्षेत्र ८ — निबन्ध (कृषि)","पढाइ — पढेको निबन्धका मुख्य कुरा प्रस्तुत गर्ने"],
    ["क्षेत्र ८ — निबन्ध (कृषि)","लेखाइ — दिइएका सूचनालाई अनुच्छेदमा मिलाउने"],
    ["क्षेत्र ८ — निबन्ध (कृषि)","शब्दभण्डार — स्थानीय औजार र प्रविधिका शब्द चिनेर प्रयोग गर्ने"],
    ["क्षेत्र ८ — निबन्ध (कृषि)","भाषिक संरचना — वर्तमानकाल चिनेर वाक्यमा प्रयोग गर्ने"],
    ["क्षेत्र ९ — कथा (पौराणिक)","सुनाइ — सुनेको पौराणिक कथामा आफ्नो प्रतिक्रिया दिने"],
    ["क्षेत्र ९ — कथा (पौराणिक)","बोलाइ — प्रसङ्गका आधारमा विषय अनुमान गरेर बोल्ने"],
    ["क्षेत्र ९ — कथा (पौराणिक)","पढाइ — कथा पढेर प्रश्न सोध्ने र उत्तर दिने"],
    ["क्षेत्र ९ — कथा (पौराणिक)","लेखाइ — दिइएका निर्देशन पछ्याएर कथा रच्ने"],
    ["क्षेत्र ९ — कथा (पौराणिक)","शब्दभण्डार — समूह जनाउने र त्यसमा समेटिने शब्द चिनेर प्रयोग गर्ने"],
    ["क्षेत्र ९ — कथा (पौराणिक)","भाषिक संरचना — भविष्यत् काल चिनेर वाक्यमा प्रयोग गर्ने"],
    ["क्षेत्र १० — कविता (गीत)","सुनाइ — गीत सुनेर कुराकानी र प्रश्नोत्तर गर्ने"],
    ["क्षेत्र १० — कविता (गीत)","बोलाइ — परिस्थितिअनुसार अनुरोध गर्ने"],
    ["क्षेत्र १० — कविता (गीत)","पढाइ — गीत पढेर भाव बताउने"],
    ["क्षेत्र १० — कविता (गीत)","लेखाइ — आफ्नो ठाउँका लोकगीत सङ्कलन गरी लेख्ने"],
    ["क्षेत्र १० — कविता (गीत)","शब्दभण्डार — लयात्मक शब्दको ध्वनि फेरेर नयाँ शब्द बनाउने"],
    ["क्षेत्र १० — कविता (गीत)","भाषिक संरचना — कालका पूर्ण र अपूर्ण पक्ष छुट्याएर प्रयोग गर्ने"],
    ["क्षेत्र ११ — निबन्ध (ऐतिहासिक/सांस्कृतिक)","सुनाइ — सुनेको निबन्धको सार सुनाउने"],
    ["क्षेत्र ११ — निबन्ध (ऐतिहासिक/सांस्कृतिक)","बोलाइ — प्रसङ्ग मिलाएर आफ्नो जिज्ञासा राख्ने"],
    ["क्षेत्र ११ — निबन्ध (ऐतिहासिक/सांस्कृतिक)","पढाइ — मनमनै निबन्ध पढेर आशय बताउने"],
    ["क्षेत्र ११ — निबन्ध (ऐतिहासिक/सांस्कृतिक)","लेखाइ — तोकिएको अनुच्छेद छोट्याएर सार लेख्ने"],
    ["क्षेत्र ११ — निबन्ध (ऐतिहासिक/सांस्कृतिक)","शब्दभण्डार — प्राविधिक र पारिभाषिक शब्द चिनेर प्रयोग गर्ने"],
    ["क्षेत्र ११ — निबन्ध (ऐतिहासिक/सांस्कृतिक)","भाषिक संरचना — विभक्तियुक्त शब्द चिनेर प्रयोग गर्ने"],
    ["क्षेत्र १२ — कथा (सामाजिक)","सुनाइ — कथा सुनेर अब के होला भनी तर्कसहित बताउने"],
    ["क्षेत्र १२ — कथा (सामाजिक)","बोलाइ — सन्दर्भ र अवस्थाअनुसार आफैँ वाचन गरी प्रस्तुत गर्ने"],
    ["क्षेत्र १२ — कथा (सामाजिक)","पढाइ — स्वर निकालेर कथा पढ्ने र घटना क्रम मिलाउने"],
    ["क्षेत्र १२ — कथा (सामाजिक)","लेखाइ — दिइएको विषयलाई कथा बनाएर लेख्ने"],
    ["क्षेत्र १२ — कथा (सामाजिक)","शब्दभण्डार — समूहवाचक शब्द छुट्याएर प्रयोग गर्ने"],
    ["क्षेत्र १२ — कथा (सामाजिक)","भाषिक संरचना — वाक्यमा लिङ्गअनुसार मेल मिलाउने"],
    ["क्षेत्र १३ — नियात्रा","सुनाइ — सुनेको यात्रावर्णनबाट अनुमान, कल्पना र आफ्ना विचार राख्ने"],
    ["क्षेत्र १३ — नियात्रा","बोलाइ — प्रसङ्ग मिलाएर यात्राको वर्णन गर्ने"],
    ["क्षेत्र १३ — नियात्रा","पढाइ — मनमनै नियात्रा पढेर बुझेको कुरा बताउने"],
    ["क्षेत्र १३ — नियात्रा","लेखाइ — आफ्नो अनुभव जोडेर स्वतन्त्र रचना लेख्ने"],
    ["क्षेत्र १३ — नियात्रा","शब्दभण्डार — परम्परागत नाप, तौल र मुद्राका शब्द चिनेर प्रयोग गर्ने"],
    ["क्षेत्र १३ — नियात्रा","भाषिक संरचना — एकवचन र बहुवचनअनुसार वाक्य मिलाउने"],
    ["क्षेत्र १४ — कविता (प्रकृतिपरक)","सुनाइ — सुनेको कविताको विषय आफ्नै शब्दमा सुनाउने"],
    ["क्षेत्र १४ — कविता (प्रकृतिपरक)","बोलाइ — आफ्नो लक्ष्यबारे वर्णन गर्ने"],
    ["क्षेत्र १४ — कविता (प्रकृतिपरक)","पढाइ — लय मिलाएर पढ्ने र कविताको सन्दर्भ बताउने"],
    ["क्षेत्र १४ — कविता (प्रकृतिपरक)","लेखाइ — दिइएको विषय र निर्देशनमा आधारित लेख तयार गर्ने"],
    ["क्षेत्र १४ — कविता (प्रकृतिपरक)","शब्दभण्डार — लय मिल्ने शब्द छानेर प्रयोग गर्ने"],
    ["क्षेत्र १४ — कविता (प्रकृतिपरक)","भाषिक संरचना — व्याकरणिक पुरुषअनुसार वाक्य मिलाउने"],
    ["क्षेत्र १५ — कथा (बालमनोविज्ञान)","सुनाइ — कथा सुनेर प्रश्नोत्तर र छलफल गर्ने"],
    ["क्षेत्र १५ — कथा (बालमनोविज्ञान)","बोलाइ — प्रसङ्ग सुहाउँदो भाव र संवेदना व्यक्त गर्ने"],
    ["क्षेत्र १५ — कथा (बालमनोविज्ञान)","पढाइ — कथा पढेर घटनाको क्रम बताउने"],
    ["क्षेत्र १५ — कथा (बालमनोविज्ञान)","लेखाइ — विषय र निर्देशनअनुसार लेख्ने"],
    ["क्षेत्र १५ — कथा (बालमनोविज्ञान)","शब्दभण्डार — पेसा, नाता, गहना र बाजाका शब्द चिनेर प्रयोग गर्ने"],
    ["क्षेत्र १५ — कथा (बालमनोविज्ञान)","भाषिक संरचना — आदर जनाउने रूप छुट्याएर प्रयोग गर्ने"]
  ],
  '5:nepali': [
    ["क्षेत्र १ — कविता (गीत/देशप्रेम)","सुनाइ — गीत सुनेर प्रतिक्रिया दिने"],
    ["क्षेत्र १ — कविता (गीत/देशप्रेम)","बोलाइ — पाठको विषयमा खोजी गरी भेटेको कुरा प्रस्तुत गर्ने"],
    ["क्षेत्र १ — कविता (गीत/देशप्रेम)","पढाइ — कविता पढेर त्यसको भाव बताउने"],
    ["क्षेत्र १ — कविता (गीत/देशप्रेम)","लेखाइ — पाठको अंश हेरेर सार्ने"],
    ["क्षेत्र १ — कविता (गीत/देशप्रेम)","शब्दभण्डार — लय मिल्ने शब्द छानेर प्रयोग गर्ने"],
    ["क्षेत्र १ — कविता (गीत/देशप्रेम)","भाषिक संरचना — नाम र सर्वनाम छुट्याएर वाक्यमा राख्ने"],
    ["क्षेत्र २ — कथा (सामाजिक)","सुनाइ — सुनेको कथाबारे छलफल गर्ने"],
    ["क्षेत्र २ — कथा (सामाजिक)","बोलाइ — प्रसङ्गअनुसार समयपालनबारे बोल्ने"],
    ["क्षेत्र २ — कथा (सामाजिक)","पढाइ — कथाको बनोट चिन्ने र त्यसको आशय बताउने"],
    ["क्षेत्र २ — कथा (सामाजिक)","लेखाइ — पढेको कथाको ढाँचामा अर्को कथा लेख्ने"],
    ["क्षेत्र २ — कथा (सामाजिक)","शब्दभण्डार — आवाजको अनुकरण गर्ने शब्द चिनेर प्रयोग गर्ने"],
    ["क्षेत्र २ — कथा (सामाजिक)","भाषिक संरचना — विशेषण छुट्याएर वाक्यमा प्रयोग गर्ने"],
    ["क्षेत्र ३ — निबन्ध (सञ्चार)","सुनाइ — निबन्ध सुनेर छलफल र प्रश्नोत्तर गर्ने"],
    ["क्षेत्र ३ — निबन्ध (सञ्चार)","बोलाइ — परिस्थितिअनुसार उत्साह र कृतज्ञता व्यक्त गर्ने"],
    ["क्षेत्र ३ — निबन्ध (सञ्चार)","पढाइ — निबन्ध पढेर बनोट र आशय बताउने"],
    ["क्षेत्र ३ — निबन्ध (सञ्चार)","लेखाइ — दिइएको विषयमा अनुच्छेद तयार गर्ने"],
    ["क्षेत्र ३ — निबन्ध (सञ्चार)","शब्दभण्डार — प्राविधिक र पारिभाषिक शब्दको अर्थ खुलाएर प्रयोग गर्ने"],
    ["क्षेत्र ३ — निबन्ध (सञ्चार)","भाषिक संरचना — क्रिया चिनेर वाक्यमा प्रयोग गर्ने"],
    ["क्षेत्र ४ — व्यावहारिक लेखन (निवेदन)","सुनाइ — सुनेको पाठबाट प्रश्न सोध्ने र जवाफ दिने"],
    ["क्षेत्र ४ — व्यावहारिक लेखन (निवेदन)","बोलाइ — प्रसङ्गअनुसार आभार व्यक्त गर्ने"],
    ["क्षेत्र ४ — व्यावहारिक लेखन (निवेदन)","पढाइ — निवेदन पढेर यसको ढाँचा र विषय बताउने"],
    ["क्षेत्र ४ — व्यावहारिक लेखन (निवेदन)","लेखाइ — नमुना हेरेर उचित ढाँचा र शैलीमा निवेदन लेख्ने"],
    ["क्षेत्र ४ — व्यावहारिक लेखन (निवेदन)","शब्दभण्डार — मौलिक र आगन्तुक शब्द छुट्याई अर्थ बुझेर प्रयोग गर्ने"],
    ["क्षेत्र ४ — व्यावहारिक लेखन (निवेदन)","भाषिक संरचना — नामयोगी र क्रियाविशेषण छुट्याएर प्रयोग गर्ने"],
    ["क्षेत्र ५ — जीवनी (राष्ट्रिय)","सुनाइ — सुनेको जीवनीमा आफ्नो प्रतिक्रिया दिने"],
    ["क्षेत्र ५ — जीवनी (राष्ट्रिय)","बोलाइ — प्रसङ्गअनुसार आदर्श व्यवहार अनुकरण गरी प्रस्तुत गर्ने"],
    ["क्षेत्र ५ — जीवनी (राष्ट्रिय)","पढाइ — जीवनी पढेर त्यसको आशय बताउने"],
    ["क्षेत्र ५ — जीवनी (राष्ट्रिय)","लेखाइ — आफूले चिनेको व्यक्तिको जीवनी लेख्ने"],
    ["क्षेत्र ५ — जीवनी (राष्ट्रिय)","शब्दभण्डार — उस्तै सुनिने तर फरक अर्थ लाग्ने शब्द प्रयोग गर्ने"],
    ["क्षेत्र ५ — जीवनी (राष्ट्रिय)","भाषिक संरचना — निपात, संयोजक र विस्मयादिबोधक शब्द छुट्याएर प्रयोग गर्ने"],
    ["क्षेत्र ६ — कथा (ऐतिहासिक)","सुनाइ — कथा सुनेर प्रतिक्रिया दिने र सार सुनाउने"],
    ["क्षेत्र ६ — कथा (ऐतिहासिक)","बोलाइ — प्रसङ्गअनुसार आत्मअनुशासनबारे बोल्ने"],
    ["क्षेत्र ६ — कथा (ऐतिहासिक)","पढाइ — तोकिएको समयमा कथा पढेर आशय र सांस्कृतिक मूल्य बताउने"],
    ["क्षेत्र ६ — कथा (ऐतिहासिक)","लेखाइ — दिइएको विषयका आधारमा कथाको वर्णन लेख्ने"],
    ["क्षेत्र ६ — कथा (ऐतिहासिक)","शब्दभण्डार — समूह जनाउने शब्द चिनेर प्रयोग गर्ने"],
    ["क्षेत्र ६ — कथा (ऐतिहासिक)","भाषिक संरचना — उपसर्ग र प्रत्यय जोडेर नयाँ शब्द बनाउने"],
    ["क्षेत्र ७ — संवाद (कला/संस्कृति)","सुनाइ — संवाद सुनेर विषय बुझ्ने र अनुमान गर्ने"],
    ["क्षेत्र ७ — संवाद (कला/संस्कृति)","बोलाइ — प्रसङ्ग मिलाएर आफ्नो संस्कृतिको वर्णन गर्ने"],
    ["क्षेत्र ७ — संवाद (कला/संस्कृति)","पढाइ — संवाद पढेर त्यसको सन्दर्भ, आशय र विषय बताउने"],
    ["क्षेत्र ७ — संवाद (कला/संस्कृति)","लेखाइ — दिइएको विषयमा संवाद रच्ने"],
    ["क्षेत्र ७ — संवाद (कला/संस्कृति)","शब्दभण्डार — परिमाण जनाउने शब्द चिनेर प्रयोग गर्ने"],
    ["क्षेत्र ७ — संवाद (कला/संस्कृति)","भाषिक संरचना — लेख्यचिह्न चिनेर उचित ठाउँमा राख्ने"],
    ["क्षेत्र ८ — कविता (सामाजिक)","सुनाइ — कविता सुनेर प्रश्न सोध्ने र उत्तर दिने"],
    ["क्षेत्र ८ — कविता (सामाजिक)","बोलाइ — प्रसङ्ग मिलाएर नेतृत्वका गुण व्यक्त गर्ने"],
    ["क्षेत्र ८ — कविता (सामाजिक)","पढाइ — कविता पढेर त्यसको सन्देश बताउने"],
    ["क्षेत्र ८ — कविता (सामाजिक)","लेखाइ — आफ्नै कल्पनामा पद्य रचना गर्ने"],
    ["क्षेत्र ८ — कविता (सामाजिक)","शब्दभण्डार — एकभन्दा बढी अर्थ लाग्ने शब्द चिनेर प्रयोग गर्ने"],
    ["क्षेत्र ८ — कविता (सामाजिक)","भाषिक संरचना — वाक्यमा पदहरूको क्रम चिनेर मिलाउने"],
    ["क्षेत्र ९ — निबन्ध (स्वास्थ्य)","सुनाइ — सुनेका मुख्य कुरा टिप्ने र सार सुनाउने"],
    ["क्षेत्र ९ — निबन्ध (स्वास्थ्य)","बोलाइ — आफ्ना रुचि र बानीबारे बोल्ने"],
    ["क्षेत्र ९ — निबन्ध (स्वास्थ्य)","पढाइ — तोकिएको समयमा पढेर निबन्धको ढाँचा र विषय बताउने"],
    ["क्षेत्र ९ — निबन्ध (स्वास्थ्य)","लेखाइ — दिइएका बुँदा जोडेर निबन्ध रच्ने"],
    ["क्षेत्र ९ — निबन्ध (स्वास्थ्य)","शब्दभण्डार — समूहवाचक शब्द छुट्याएर प्रयोग गर्ने"],
    ["क्षेत्र ९ — निबन्ध (स्वास्थ्य)","भाषिक संरचना — वर्तमानकालका क्रिया र वाक्य चिनेर प्रयोग गर्ने"],
    ["क्षेत्र १० — कथा (बालमनोविज्ञान)","सुनाइ — कथा सुनेर त्यसको विषय वर्णन गर्ने"],
    ["क्षेत्र १० — कथा (बालमनोविज्ञान)","बोलाइ — सँगै काम गर्दा चाहिने भाषा प्रयोग गर्ने"],
    ["क्षेत्र १० — कथा (बालमनोविज्ञान)","पढाइ — कथा पढेर पात्र, घटना र आशय बताउने"],
    ["क्षेत्र १० — कथा (बालमनोविज्ञान)","लेखाइ — निर्देशन पछ्याएर कथा लेख्ने"],
    ["क्षेत्र १० — कथा (बालमनोविज्ञान)","शब्दभण्डार — सानोपन जनाउने शब्द चिनेर प्रयोग गर्ने"],
    ["क्षेत्र १० — कथा (बालमनोविज्ञान)","भाषिक संरचना — भूतकालका क्रिया र वाक्य चिनेर प्रयोग गर्ने"],
    ["क्षेत्र ११ — चिठी (घरायसी)","सुनाइ — चिठी सुनेर आशय बुझ्ने र प्रतिक्रिया दिने"],
    ["क्षेत्र ११ — चिठी (घरायसी)","बोलाइ — समस्या समाधान गर्ने तरिका प्रसङ्गअनुसार बताउने"],
    ["क्षेत्र ११ — चिठी (घरायसी)","पढाइ — चिठीको ढाँचा चिन्ने र सन्देश बताउने"],
    ["क्षेत्र ११ — चिठी (घरायसी)","लेखाइ — चिठीको विषय मिलाएर जवाफ लेख्ने"],
    ["क्षेत्र ११ — चिठी (घरायसी)","शब्दभण्डार — शिष्टाचार जनाउने शब्द छानेर प्रयोग गर्ने"],
    ["क्षेत्र ११ — चिठी (घरायसी)","भाषिक संरचना — भविष्यत् कालका क्रिया र वाक्य चिनेर प्रयोग गर्ने"],
    ["क्षेत्र १२ — संस्मरण","सुनाइ — सुनेको संस्मरणको विषय वर्णन गर्ने"],
    ["क्षेत्र १२ — संस्मरण","बोलाइ — परिस्थितिअनुसार अरूलाई हौसला दिने भाषा प्रयोग गर्ने"],
    ["क्षेत्र १२ — संस्मरण","पढाइ — तोकिएको समयमा पढेर संस्मरणको बनोट र सूचना बताउने"],
    ["क्षेत्र १२ — संस्मरण","लेखाइ — विषय मिलाएर अनुच्छेद तयार गर्ने"],
    ["क्षेत्र १२ — संस्मरण","शब्दभण्डार — खेलकुद, फर्निचर र सवारीका शब्द छुट्याई वर्गीकरण र प्रयोग गर्ने"],
    ["क्षेत्र १२ — संस्मरण","भाषिक संरचना — पूर्ण र अपूर्ण पक्षका क्रियापद छुट्याएर प्रयोग गर्ने"],
    ["क्षेत्र १३ — दैनिकी","सुनाइ — दैनिकी सुनेर प्रश्न सोध्ने र उत्तर दिने"],
    ["क्षेत्र १३ — दैनिकी","बोलाइ — प्रसङ्ग मिलाएर आफ्नो अनुभव सुनाउने"],
    ["क्षेत्र १३ — दैनिकी","पढाइ — दैनिकी पढेर बुझेको कुरा बताउने"],
    ["क्षेत्र १३ — दैनिकी","लेखाइ — दिइएको शीर्षकमा अनुच्छेद तयार गर्ने"],
    ["क्षेत्र १३ — दैनिकी","शब्दभण्डार — शब्दसमूहका सट्टा आउने सिङ्गो शब्द चिनेर प्रयोग गर्ने"],
    ["क्षेत्र १३ — दैनिकी","भाषिक संरचना — विभक्ति छुट्याएर प्रयोग गर्ने"],
    ["क्षेत्र १४ — कविता (प्रकृतिपरक)","सुनाइ — कविता सुनेर त्यसको विषय बुझ्ने"],
    ["क्षेत्र १४ — कविता (प्रकृतिपरक)","बोलाइ — प्रसङ्गअनुसार आफ्नो ज्ञान कसरी प्रयोग गर्ने भन्ने बताउने"],
    ["क्षेत्र १४ — कविता (प्रकृतिपरक)","पढाइ — कविताको ढाँचा र शैली चिनेर लय बुझ्ने"],
    ["क्षेत्र १४ — कविता (प्रकृतिपरक)","लेखाइ — तोकिएको विषयमा पद्य कविता लेख्ने"],
    ["क्षेत्र १४ — कविता (प्रकृतिपरक)","शब्दभण्डार — लय मिल्ने शब्द छानेर प्रयोग गर्ने"],
    ["क्षेत्र १४ — कविता (प्रकृतिपरक)","भाषिक संरचना — लिङ्ग र वचनअनुसार मेल खाने वाक्य चिनेर प्रयोग गर्ने"],
    ["क्षेत्र १५ — कथा (सामाजिक)","सुनाइ — कथा सुनेर तथ्य छुट्याउने र प्रतिक्रिया दिने"],
    ["क्षेत्र १५ — कथा (सामाजिक)","बोलाइ — सँगै काम गर्दा चाहिने भाषा प्रसङ्गअनुसार प्रयोग गर्ने"],
    ["क्षेत्र १५ — कथा (सामाजिक)","पढाइ — कथा पढेर पात्र, घटना, परिवेश र कारण बताउने"],
    ["क्षेत्र १५ — कथा (सामाजिक)","लेखाइ — निर्देशनका आधारमा र स्वतन्त्र रूपमा कथा लेख्ने"],
    ["क्षेत्र १५ — कथा (सामाजिक)","शब्दभण्डार — समावेशक र समावेश्य शब्द छुट्याएर प्रयोग गर्ने"],
    ["क्षेत्र १५ — कथा (सामाजिक)","भाषिक संरचना — पुरुष र आदरअनुसार मेल खाने वाक्य चिनेर प्रयोग गर्ने"]
  ],
  // CDC assessment guide 2083, Annex 3(b). Indicators follow the unit and language skill in each record sheet.
  '4:english': [
    ["Unit 1: Greetings, introductions and goodbyes","Listening — Recognize words and phrases about yourself when you hear them"],
    ["Unit 1: Greetings, introductions and goodbyes","Speaking — Introduce yourself using suitable phrases and sentences"],
    ["Unit 1: Greetings, introductions and goodbyes","Reading — Read expressions for greetings, introductions and goodbyes"],
    ["Unit 1: Greetings, introductions and goodbyes","Reading — Find a requested detail in a personal profile"],
    ["Unit 1: Greetings, introductions and goodbyes","Writing — Complete a registration form with the date and your personal details, including nationality, address, age and birth date"],
    ["Unit 1: Greetings, introductions and goodbyes","Writing — Copy a printed passage with its capitals and punctuation"],
    ["Unit 1: Greetings, introductions and goodbyes","Writing — Describe a friend in a few sentences"],
    ["Unit 2: Possessions","Listening — Respond to the rhythm and rhymes in a simple song or verse"],
    ["Unit 2: Possessions","Speaking — Talk with a partner about who owns something"],
    ["Unit 2: Possessions","Reading — Identify owners and their belongings in a passage"],
    ["Unit 2: Possessions","Reading — Recite a poem and infer what unfamiliar words mean"],
    ["Unit 2: Possessions","Writing — Send a friend a short thank-you note"],
    ["Unit 3: Asking for information","Listening — Listen to a conversation and pick out a requested detail"],
    ["Unit 3: Asking for information","Speaking — Exchange questions about something you need now"],
    ["Unit 3: Asking for information","Reading — Use illustrations to understand a passage"],
    ["Unit 3: Asking for information","Writing — Write rules for your classroom"],
    ["Unit 4: Requests and responses","Listening — Recognize a request and the reply to it"],
    ["Unit 4: Requests and responses","Speaking — Make a request and respond to someone else's"],
    ["Unit 4: Requests and responses","Reading — Find who, when and where in a personal letter, including its date"],
    ["Unit 4: Requests and responses","Reading — Show that you understand a brief story"],
    ["Unit 4: Requests and responses","Writing — Write a personal letter to a friend"],
    ["Unit 5: Quantities","Listening — Listen for details in a slowly spoken exchange"],
    ["Unit 5: Quantities","Speaking — Talk about amounts, numbers, prices and times"],
    ["Unit 5: Quantities","Reading — Find numbers, amounts, prices and times in writing"],
    ["Unit 5: Quantities","Reading — Show that you understand a brief story"],
    ["Unit 5: Quantities","Writing — List the items you need to buy"],
    ["Unit 6: Comparisons","Listening — Respond to a comparison that you hear spoken slowly"],
    ["Unit 6: Comparisons","Speaking — Compare amounts, counts, prices and times aloud"],
    ["Unit 6: Comparisons","Reading — Locate a requested fact in a passage"],
    ["Unit 6: Comparisons","Writing — Compare people, places and things in a paragraph"],
    ["Unit 7: Locations","Listening — Work out where places or objects are from what someone says"],
    ["Unit 7: Locations","Speaking — Use a picture to explain where something is"],
    ["Unit 7: Locations","Reading — Use clues in a story to work out a new word"],
    ["Unit 7: Locations","Reading — Find where something is from a written description"],
    ["Unit 7: Locations","Writing — Describe in a paragraph where someone or something is"],
    ["Unit 8: Facts and truths","Listening — Listen for who, where and when in an everyday account"],
    ["Unit 8: Facts and truths","Speaking — Start and respond to an exchange of facts"],
    ["Unit 8: Facts and truths","Reading — Find information in a factual passage"],
    ["Unit 8: Facts and truths","Writing — Give facts about a familiar subject in a paragraph"],
    ["Unit 9: Directions","Listening — Carry out spoken directions"],
    ["Unit 9: Directions","Speaking — Ask and answer questions about an immediate need"],
    ["Unit 9: Directions","Reading — Use written directions to reach a destination"],
    ["Unit 9: Directions","Writing — Explain a route in a letter or email"],
    ["Unit 10: Past events","Listening — Respond to a description you hear"],
    ["Unit 10: Past events","Speaking — Tell a brief story aloud"],
    ["Unit 10: Past events","Reading — Look up word meanings in a dictionary"],
    ["Unit 10: Past events","Reading — Show understanding of a story and a biography"],
    ["Unit 10: Past events","Writing — Tell a story in writing with correct basic punctuation"],
    ["Unit 11: Giving reasons","Listening — Pick out people, places, times and dates in an everyday account"],
    ["Unit 11: Giving reasons","Speaking — Repeat or rephrase a point to make yourself understood"],
    ["Unit 11: Giving reasons","Reading — Use clues in a passage to draw a conclusion"],
    ["Unit 11: Giving reasons","Writing — Link ideas in a paragraph about a familiar subject using and, but or because"],
    ["Unit 12: Describing people and places","Listening — Listen for details in a description of a person, place or object"],
    ["Unit 12: Describing people and places","Speaking — Describe a person, place, object or picture aloud"],
    ["Unit 12: Describing people and places","Reading — Locate facts in a short passage"],
    ["Unit 12: Describing people and places","Writing — Use adjectives to describe someone, somewhere or something in sentences"],
    ["Unit 13: Likes and dislikes","Listening — Recognize spoken expressions of preference"],
    ["Unit 13: Likes and dislikes","Speaking — Talk with someone about what you like and dislike"],
    ["Unit 13: Likes and dislikes","Reading — Find details about hobbies and interests in a factual passage"],
    ["Unit 13: Likes and dislikes","Writing — Describe your preferences in a paragraph"],
    ["Unit 14: Ability","Listening — Listen for details about what someone can do"],
    ["Unit 14: Ability","Speaking — Exchange questions about what people can do"],
    ["Unit 14: Ability","Reading — Find a requested detail in a short passage"],
    ["Unit 14: Ability","Writing — Use modal verbs in a paragraph about ability"],
    ["Unit 15: Agreement and disagreement","Listening — Recognize when speakers agree or disagree"],
    ["Unit 15: Agreement and disagreement","Speaking — Say whether you agree using brief expressions"],
    ["Unit 15: Agreement and disagreement","Reading — Show that you understand a poem"],
    ["Unit 15: Agreement and disagreement","Reading — Use clues in a story to draw a conclusion"],
    ["Unit 15: Agreement and disagreement","Writing — State agreement and disagreement in a paragraph"],
    ["Unit 16: Future plans","Listening — Respond to a slowly and clearly spoken passage"],
    ["Unit 16: Future plans","Speaking — Discuss what you plan to do"],
    ["Unit 16: Future plans","Reading — Identify ideas in an informational passage"],
    ["Unit 16: Future plans","Writing — Write to a friend listing your plans for the next holiday"]
  ],
  '5:english': [
    ["Unit 1: Introductions and goodbyes","Listening — Respond to questions about a familiar subject or immediate need"],
    ["Unit 1: Introductions and goodbyes","Speaking — Use questions and answers to introduce yourself and others"],
    ["Unit 1: Introductions and goodbyes","Reading — Use illustrations to understand an informational passage"],
    ["Unit 1: Introductions and goodbyes","Reading — Recite a brief poem"],
    ["Unit 1: Introductions and goodbyes","Writing — Copy a passage accurately, including capitals and punctuation"],
    ["Unit 1: Introductions and goodbyes","Writing — Introduce yourself in a paragraph"],
    ["Unit 1: Introductions and goodbyes","Writing — Introduce yourself by email"],
    ["Unit 2: Possessions","Listening — Listen for a requested detail in a conversation"],
    ["Unit 2: Possessions","Speaking — Exchange questions about your belongings and your partner's"],
    ["Unit 2: Possessions","Reading — Work out who owns what from a passage"],
    ["Unit 2: Possessions","Reading — Recite a brief poem"],
    ["Unit 2: Possessions","Reading — Use the surrounding words to infer a new word's meaning"],
    ["Unit 2: Possessions","Writing — Write a message saying who owns something"],
    ["Unit 3: Asking for information","Listening — Pick out details from slowly spoken English"],
    ["Unit 3: Asking for information","Speaking — Ask for information about numbers, amounts, prices and times"],
    ["Unit 3: Asking for information","Reading — Use pictures to locate details in a passage"],
    ["Unit 3: Asking for information","Reading — Identify ideas in an informational passage"],
    ["Unit 3: Asking for information","Writing — Compose a brief letter"],
    ["Unit 4: Requests and apologies","Listening — Pick out details from slowly spoken English"],
    ["Unit 4: Requests and apologies","Speaking — Repeat, rephrase or correct yourself to keep a conversation going"],
    ["Unit 4: Requests and apologies","Reading — Read aloud with suitable pace, pauses, intonation, pronunciation and expression"],
    ["Unit 4: Requests and apologies","Reading — Find information in a story and a letter"],
    ["Unit 4: Requests and apologies","Writing — Write to a friend to make a request and to apologize"],
    ["Unit 4: Requests and apologies","Writing — Rewrite statements in the negative"],
    ["Unit 5: Thanks and congratulations","Listening — Respond to questions about a familiar subject"],
    ["Unit 5: Thanks and congratulations","Speaking — Thank and congratulate someone in conversation"],
    ["Unit 5: Thanks and congratulations","Reading — Locate a requested detail in a passage"],
    ["Unit 5: Thanks and congratulations","Writing — Punctuate a congratulatory message using full stops, question marks or exclamation marks as needed"],
    ["Unit 6: Quantities","Listening — Listen for counts, amounts, prices and times"],
    ["Unit 6: Quantities","Speaking — Use quantifiers when asking and answering questions"],
    ["Unit 6: Quantities","Reading — Locate counts, prices and amounts in a passage"],
    ["Unit 6: Quantities","Reading — Show that you understand a poem"],
    ["Unit 6: Quantities","Writing — Describe how many or how much in a paragraph about objects"],
    ["Unit 7: Comparisons","Listening — Listen for details of a comparison"],
    ["Unit 7: Comparisons","Speaking — Ask and answer questions that compare things"],
    ["Unit 7: Comparisons","Reading — Locate information in a factual passage"],
    ["Unit 7: Comparisons","Writing — Compare things in a paragraph using comparative adjectives"],
    ["Unit 8: Locations","Listening — Respond to spoken descriptions of people, places and objects"],
    ["Unit 8: Locations","Speaking — Describe people, places, objects, pictures and actions aloud"],
    ["Unit 8: Locations","Reading — Find details such as location, size or status in a passage"],
    ["Unit 8: Locations","Writing — Use prepositions in a paragraph to tell where people, places or things are"],
    ["Unit 9: Facts and truths","Listening — Pick out facts from a recording"],
    ["Unit 9: Facts and truths","Speaking — State facts aloud in the simple present"],
    ["Unit 9: Facts and truths","Reading — Find a requested fact in a passage"],
    ["Unit 9: Facts and truths","Reading — Show that you understand a poem"],
    ["Unit 9: Facts and truths","Writing — Punctuate a factual paragraph about people, places or animals"],
    ["Unit 10: Instructions and directions","Listening — Carry out spoken instructions and directions"],
    ["Unit 10: Instructions and directions","Speaking — Give and follow instructions and directions in conversation"],
    ["Unit 10: Instructions and directions","Reading — Use illustrations to understand the ideas in a passage"],
    ["Unit 10: Instructions and directions","Writing — Write instructions and directions in sequence"],
    ["Unit 11: Past events","Listening — Respond to a spoken account of an event"],
    ["Unit 11: Past events","Speaking — Retell a story and recount an event aloud"],
    ["Unit 11: Past events","Reading — Show that you understand a brief story"],
    ["Unit 11: Past events","Reading — Infer meaning from clues in stories and poems"],
    ["Unit 11: Past events","Writing — Arrange and complete details to write your own story"],
    ["Unit 12: Asking for and giving reasons","Listening — Respond to reasons given in a spoken description"],
    ["Unit 12: Asking for and giving reasons","Speaking — Explain why in a given situation"],
    ["Unit 12: Asking for and giving reasons","Reading — Locate details in a story or email"],
    ["Unit 12: Asking for and giving reasons","Writing — Connect ideas in an email using words such as and, but, because or so"],
    ["Unit 13: Describing people, places and things","Listening — Pick out details about people, places and objects from a spoken description"],
    ["Unit 13: Describing people, places and things","Speaking — Describe people, places, objects, pictures and actions aloud"],
    ["Unit 13: Describing people, places and things","Reading — Locate details in a descriptive passage"],
    ["Unit 13: Describing people, places and things","Reading — Draw conclusions from clues in a passage"],
    ["Unit 13: Describing people, places and things","Writing — Describe a person, place or thing in writing"],
    ["Unit 14: Likes and dislikes","Listening — Recognize spoken expressions of preference"],
    ["Unit 14: Likes and dislikes","Speaking — Discuss likes and dislikes with a partner"],
    ["Unit 14: Likes and dislikes","Reading — Locate details in a passage and draw conclusions from them"],
    ["Unit 14: Likes and dislikes","Writing — State your preferences in sentences"],
    ["Unit 14: Likes and dislikes","Writing — Write a poem of your own"],
    ["Unit 15: Ability","Listening — Listen for details about what someone can do"],
    ["Unit 15: Ability","Speaking — Exchange questions about what people can do"],
    ["Unit 15: Ability","Reading — Locate requested information in a factual passage"],
    ["Unit 15: Ability","Reading — Read and recite a poem and show you understand it"],
    ["Unit 15: Ability","Writing — Describe what someone can do in a paragraph"],
    ["Unit 16: Agreement and disagreement","Listening — Respond to a slowly and clearly spoken passage"],
    ["Unit 16: Agreement and disagreement","Speaking — Exchange questions that express agreement or disagreement"],
    ["Unit 16: Agreement and disagreement","Reading — Read a passage and respond to its meaning"],
    ["Unit 16: Agreement and disagreement","Writing — Make an argument in a paragraph"],
    ["Unit 17: Future plans","Listening — Respond to simple rhymes and songs with rhyming patterns"],
    ["Unit 17: Future plans","Speaking — Exchange questions about what you plan to do"],
    ["Unit 17: Future plans","Reading — Read aloud at a suitable pace with clear pronunciation"],
    ["Unit 17: Future plans","Reading — Complete comprehension activities on a passage"],
    ["Unit 17: Future plans","Writing — Tell a friend about your plans in a letter or message"]
  ],
  '4:mathematics': [
    ["ज्यामिति","चाँदले ०° देखि १८०° सम्मका १०° का गुणज कोण नाप्ने र कोर्ने","Measure and draw angles from 0° to 180° in steps of 10° with a protractor"],
    ["ज्यामिति","त्रिभुज र चतुर्भुजका शीर्षबिन्दु, भुजा र कोण चिन्ने","Identify vertices, sides and angles in triangles and quadrilaterals"],
    ["ज्यामिति","त्रिभुज र चतुर्भुजका भुजाको लम्बाइ नाप्ने","Measure the sides of triangles and quadrilaterals"],
    ["ज्यामिति","घन र पञ्चमुखाका शीर्षबिन्दु, किनारा र सतह छुट्याउने","Distinguish vertices, edges and faces of a cube and a five-faced solid"],
    ["अङ्कगणित","राष्ट्रिय स्थानमान तालिकामा सात अङ्कसम्मका सङ्ख्या देवनागरी र हिन्दु–अरबी अङ्कमा पढ्ने र लेख्ने","Read and write up to seven digits in both numeral scripts using the national place-value system"],
    ["अङ्कगणित","चार अङ्कसम्मका सङ्ख्यालाई नजिकको दश र सयमा गोलाइ गर्ने","Round numbers of up to four digits to the nearest ten and hundred"],
    ["अङ्कगणित","पाँच अङ्कसम्मका सङ्ख्या जोड्ने","Add numbers of up to five digits"],
    ["अङ्कगणित","पाँच अङ्कसम्मका सङ्ख्या घटाउने","Subtract numbers of up to five digits"],
    ["अङ्कगणित","तीन अङ्कसम्मका दुई सङ्ख्या गुणन गर्ने","Multiply two numbers of up to three digits each"],
    ["अङ्कगणित","तीन अङ्कसम्मको सङ्ख्यालाई दुई अङ्कसम्मको सङ्ख्याले भाग गर्ने","Divide a number of up to three digits by one of up to two digits"],
    ["अङ्कगणित","जोड र घटाउ भएका समस्या हल गर्ने","Solve problems involving addition and subtraction"],
    ["अङ्कगणित","समान हर भएका भिन्न तुलना गर्ने","Compare fractions with the same denominator"],
    ["अङ्कगणित","उचित भिन्न, अनुचित भिन्न र मिश्रित सङ्ख्या छुट्याउने","Distinguish proper fractions, improper fractions and mixed numbers"],
    ["अङ्कगणित","दशांश र शतांशलाई चित्र, भिन्न र दशमलवमा देखाउने","Represent tenths and hundredths with drawings, fractions and decimals"],
    ["अङ्कगणित","चित्रबाट भिन्न, दशमलव र प्रतिशतको सम्बन्ध देखाउने","Use diagrams to connect fractions, decimals and percentages"],
    ["नाप","समयका एकाइ रूपान्तरण गर्ने","Convert between units of time"],
    ["नाप","फरक एकाइमा दिइएको समय जोड्ने र घटाउने","Add and subtract time expressed in mixed units"],
    ["नाप","रुपैयाँ र पैसामा गुणन र भाग गर्ने","Multiply and divide amounts in rupees and paisa"],
    ["नाप","मिलिमिटर, सेन्टिमिटर, मिटर र किलोमिटरका जोडीबीच रूपान्तरण गर्ने","Convert between millimetres and centimetres, centimetres and metres, and metres and kilometres"],
    ["नाप","लम्बाइ वा दूरीका मापन जोड्ने र घटाउने","Add and subtract lengths or distances"],
    ["नाप","लिटर र मिलिलिटर रूपान्तरण गर्ने","Convert litres and millilitres"],
    ["नाप","लिटर र मिलिलिटरमा क्षमता जोड्ने र घटाउने","Add and subtract capacities in litres and millilitres"],
    ["नाप","ग्राम, किलोग्राम र क्विन्टलका सम्बन्धित एकाइ रूपान्तरण गर्ने","Convert between grams and kilograms and between kilograms and quintals"],
    ["नाप","ग्राम, किलोग्राम र क्विन्टलमा तौल जोड्ने र घटाउने","Add and subtract weights in grams, kilograms and quintals"],
    ["नाप","वर्ग कोष प्रयोग गरेर आयत र वर्गको क्षेत्रफल र परिमिति निकाल्ने","Find the area and perimeter of rectangles and squares using a square grid"],
    ["तथ्याङ्कशास्त्र","बिल पढेर जानकारी लिने र बताउने","Read a bill and explain its information"],
    ["तथ्याङ्कशास्त्र","साधारण बजेट पढेर जानकारी लिने र बताउने","Read and explain a simple budget"],
    ["तथ्याङ्कशास्त्र","स्तम्भचित्र पढेर जानकारी लिने र बताउने","Interpret and explain a bar chart"],
    ["बीजगणित","खाली कोठाको सङ्केत प्रयोग गरी जोड, घटाउ, गुणन र भाग गर्ने","Use a box for an unknown in addition, subtraction, multiplication and division"],
    ["बीजगणित","चल र अचल राशि चिन्ने","Recognize variables and constants"]
  ],
  '5:mathematics': [
    ["ज्यामिति","चाँदले ०° देखि १८०° सम्मका कोण नाप्ने र कोर्ने","Use a protractor to measure and draw angles from 0° to 180°"],
    ["ज्यामिति","त्रिभुज र चतुर्भुजका भित्री कोण नाप्ने","Measure interior angles of triangles and quadrilaterals"],
    ["ज्यामिति","न्यूनकोण, समकोण र अधिक कोण छुट्याउने","Distinguish acute, right and obtuse angles"],
    ['ज्यामिति','वर्गजालमा लम्ब र समानान्तर रेखा','Draw perpendicular and parallel lines on a square grid'],
    ["ज्यामिति","घन र बहुमुखाका शीर्षबिन्दु, किनारा र सतह गन्ने","Count vertices, edges and faces of cubes and polyhedra"],
    ["अङ्कगणित","राष्ट्रिय र अन्तर्राष्ट्रिय स्थानमान पद्धतिमा नौ अङ्कसम्मका सङ्ख्या देवनागरी र हिन्दु–अरबी अङ्कमा पढ्ने र लेख्ने","Read and write up to nine digits in both numeral scripts using national and international place-value systems"],
    ["अङ्कगणित","पाँच अङ्कसम्मका सङ्ख्यालाई नजिकको सय र हजारमा गोलाइ गर्ने","Round numbers of up to five digits to the nearest hundred and thousand"],
    ["अङ्कगणित","१ देखि १०० सम्मका रूढ र संयुक्त सङ्ख्या छुट्याउने","Identify prime and composite numbers between 1 and 100"],
    ["अङ्कगणित","चार आधारभूत क्रियामध्ये तीन प्रयोग हुने व्यावहारिक समस्या हल गर्ने","Solve practical problems that use three of the four basic operations"],
    ["अङ्कगणित","अनुचित भिन्न र मिश्रित सङ्ख्या रूपान्तरण गर्ने","Convert between improper fractions and mixed numbers"],
    ["अङ्कगणित","समान हर भएका बढीमा तीन भिन्न जोड्ने वा घटाउने","Add or subtract up to three fractions with a common denominator"],
    ["अङ्कगणित","भिन्न र दशमलव एकअर्कामा रूपान्तरण गर्ने","Convert between fractions and decimals"],
    ["अङ्कगणित","दशमलव सङ्ख्या जोड्ने र घटाउने","Add and subtract decimals"],
    ["अङ्कगणित","भिन्न र प्रतिशतलाई एकआपसमा रूपान्तरण गर्न","Convert between fractions and percentages"],
    ["अङ्कगणित","दशमलव र प्रतिशतलाई एकआपसमा रूपान्तरण गर्न","Convert between decimals and percentages"],
    ["नाप","समय १२ घण्टे र २४ घण्टे ढाँचामा बताउने","Tell time in 12-hour and 24-hour notation"],
    ["नाप","समयसम्बन्धी गुणन र भाग गर्ने","Multiply and divide durations"],
    ["नाप","मिलिमिटरदेखि किलोमिटरसम्मका सम्बन्धित एकाइमा दूरीको गुणन र भाग गर्ने","Multiply and divide lengths expressed in metric units from millimetres to kilometres"],
    ["नाप","लिटर र मिलिलिटरमा क्षमता गुणन र भाग गर्ने","Multiply and divide capacities in litres and millilitres"],
    ["नाप","ग्राम, किलोग्राम र क्विन्टलमा तौल गुणन र भाग गर्ने","Multiply and divide weights in grams, kilograms and quintals"],
    ["नाप","लम्बाइ र चौडाइबाट आयत वा वर्गको क्षेत्रफल र परिमिति निकाल्ने","Calculate the area and perimeter of rectangles and squares from their dimensions"],
    ["नाप","एकाइ घन गनेर घन र घनाभको आयतन निकाल्ने","Find the volume of a cube or cuboid by counting unit cubes"],
    ["तथ्याङ्कशास्त्र","मूल्यसूचीबाट बिल बनाउने","Prepare a bill from a price list"],
    ["तथ्याङ्कशास्त्र","घरायसी बजेट बनाउने","Prepare a household budget"],
    ["तथ्याङ्कशास्त्र","दिइएको वा सङ्कलन गरेको तथ्याङ्क तालिकामा देखाउने","Tabulate given or collected data"],
    ["तथ्याङ्कशास्त्र","वर्ग कोष भएको कागजमा स्तम्भचित्र बनाउने","Draw a bar chart on squared paper"],
    ["बीजगणित","बीजीय पद र अभिव्यञ्जक चिनाउने","Explain algebraic terms and expressions"],
    ["बीजगणित","सजातीय र विजातीय पद छुट्याउने","Distinguish like and unlike terms"],
    ["बीजगणित","सजातीय पद जोड्ने र घटाउने","Add and subtract like terms"],
    ["बीजगणित","बराबरीको गुण प्रयोग गरी एक चलको समीकरण हल गर्ने","Solve a one-variable equation using the properties of equality"]
  ]
};
// Grade 5 Mathematics, original guide 2083 PDF pp. 86–91.
// Only display text is refined for existing keys. The erroneous 150-degree
// outcome is deliberately a new 180-degree key: no old scores are migrated.
const cdcGrade5MathSource = {
 'ज्यामिति':[
 ['कोणहरूको नाप र रचना','Measuring and constructing angles','चाँदको प्रयोग गरी ०° देखि १८०° सम्मका कोणहरू नाप्न र खिच्न'],
 ['त्रिभुज र चतुर्भुजका भित्री कोणको नाप','Interior angles of triangles and quadrilaterals','दिइएका त्रिभुज र चतुर्भुजका भित्री कोणहरू नाप्न'],
 ['कोणका प्रकार','Types of angles','समकोण, अधिक कोण र न्यूनकोण छुट्याउन'],
 ['समानान्तर र लम्ब रेखाहरू','Parallel and perpendicular lines','वर्गाङ्कित कागज (Square Grid) मा लम्ब रेखा र समानान्तर रेखा खिच्न'],
 ['ठोस वस्तुहरू','Solid objects','घन तथा बहुमुखाको शीर्षबिन्दु, किनारा र सतहको गणना गर्न']
 ],
 'अङ्कगणित':[
 ['सङ्ख्याको ज्ञान','Number concepts','देवनागरी र हिन्दु अरेबिक अङ्क प्रयोग गरी राष्ट्रिय पद्धति र अन्तर्राष्ट्रिय पद्धतिअनुसार नौ अङ्कसम्मका सङ्ख्यालाई स्थानमान तालिकामा प्रस्तुत गर्न, पढ्न र लेख्न'],
 ['सङ्ख्याको शून्यान्त','Rounding numbers','पाँच अङ्कसम्मले बनेका सङ्ख्यालाई नजिकको सय र हजारमा शून्यान्त गर्न'],
 ['रूढ र संयुक्त सङ्ख्या','Prime and composite numbers','१ देखि १०० सम्मका रूढ (Prime) र संयुक्त (Composite) सङ्ख्या छुट्याउन'],
 ['सरलीकरण','Simplification','जोड, घटाउ, गुणन र भाग क्रिया मध्ये कुनै तीन क्रिया समावेश भएका व्यावहारिक समस्या हल गर्न'],
 ['अनुपयुक्त भिन्न र मिश्रित सङ्ख्याको रूपान्तरण','Improper fractions and mixed numbers','अनुपयुक्त भिन्न र मिश्रित सङ्ख्या एकआपसमा रूपान्तरण गर्न'],
 ['भिन्नको जोड र घटाउ','Addition and subtraction of fractions','समान हर भएका तीनओटासम्मको भिन्नको जोड र घटाउ गर्न'],
 ['दशमलव र भिन्नको रूपान्तर','Decimal and fraction conversion','दशमलव र भिन्नलाई एकआपसमा रूपान्तर गर्न'],
 ['दशमलव सङ्ख्याको जोड र घटाउ','Addition and subtraction of decimals','दशमलव सङ्ख्याको जोड र घटाउ गर्न'],
 ['भिन्न र प्रतिशतको रूपान्तरण','Fraction and percentage conversion','भिन्न र प्रतिशतलाई एकआपसमा रूपान्तरण गर्न'],
 ['दशमलव र प्रतिशतको रूपान्तरण','Decimal and percentage conversion','दशमलव र प्रतिशतलाई एकआपसमा रूपान्तरण गर्न']
 ],
 'नाप':[
 ['१२ घन्टे र २४ घन्टे पद्धतिमा समय','12-hour and 24-hour time','१२ घन्टे र २४ घन्टे पद्धतिमा समयलाई बताउन'],
 ['समयसम्बन्धी गुणन र भाग','Multiplication and division of time','समयसम्बन्धी गुणन र भाग गर्न'],
 ['दूरीका एकाइको गुणन र भाग','Multiplication and division of distance units','मिलिमिटर र सेन्टिमिटर, सेन्टिमिटर र मिटर, मिटर र किलोमिटरसम्बन्धी गुणन र भाग गर्न'],
 ['क्षमताका एकाइको गुणन र भाग','Multiplication and division of capacity units','मिलिलिटर र लिटरको गुणन र भाग गर्न'],
 ['तौलका एकाइको गुणन र भाग','Multiplication and division of weight units','ग्राम, किलोग्राम र क्विन्टलसम्बन्धी गुणन र भाग गर्न'],
 ['आयताकार र वर्गाकार सतहको क्षेत्रफल र परिमिति','Area and perimeter of rectangles and squares','लम्बाइ र चौडाइको आधारमा आयताकार र वर्गाकार सतहको क्षेत्रफल र परिमिति पत्ता लगाउन'],
 ['घन र षड्मुखाको आयतन','Volume of cubes and cuboids','एकाइ घन गनेर घन र षड्मुखाको आयतन पत्ता लगाउन']
 ],
 'तथ्याङ्कशास्त्र':[
 ['बिल','Bill','मूल्यसूचीका आधारमा बिल तयार गर्न'],
 ['बजेट','Budget','पारिवारिक/घरायसी बजेट तयार गर्न'],
 ['तालिका','Table','दिइएको वा सङ्कलन गरिएको तथ्याङ्कलाई तालिकामा प्रस्तुत गर्न'],
 ['स्तम्भचित्र','Bar chart','वर्गाङ्कित कागज (Square Grid) को प्रयोग गरी स्तम्भचित्र बनाउन']
 ],
 'बीजगणित':[
 ['बीजीय पद र अभिव्यञ्जक','Algebraic terms and expressions','बीजीय पद र अभिव्यञ्जकको परिचय दिन'],
 ['सजातीय तथा विजातीय पदहरू','Like and unlike terms','सजातीय तथा विजातीय पदहरू छुट्याउन'],
 ['सजातीय पदहरूको जोड र घटाउ','Addition and subtraction of like terms','सजातीय पदहरूको जोड र घटाउ गर्न'],
 ['समीकरण','Equation','बराबरी तथ्य प्रयोग गरी एक चलयुक्त समीकरण हल गर्न']
 ]
};
// Grade 4 Mathematics, user-supplied 2083 guide PDF pp. 81–85.
// Source display wording and content labels are separate from stored keys.
const cdcGrade4MathSource={
 'ज्यामिति':[
 ['कोणहरूको नाप र रचना','Measuring and constructing angles','चाँदको प्रयोग गरी १० ले निःशेष भाग जाने ०° देखि १८०° सम्मका कोणहरू नाप्न र खिच्न'],
 ['त्रिभुज र चतुर्भुजका भागहरू','Parts of triangles and quadrilaterals','त्रिभुज र चतुर्भुजका शीर्षबिन्दु, भुजा र कोणहरू पहिचान गर्न'],
 ['त्रिभुज र चतुर्भुजका भुजाको नाप','Measuring sides of triangles and quadrilaterals','त्रिभुज र चतुर्भुजका भुजाहरूको लम्बाइ नाप्न'],
 ['ठोस वस्तुहरू','Solid objects','घन र पञ्चमुखाका शीर्षबिन्दु, किनारा र सतह छुट्याउन']
 ],
 'अङ्कगणित':[
 ['सङ्ख्याको ज्ञान','Number concepts','देवनागरी र हिन्दु अरेबिक अङ्क प्रयोग गरी राष्ट्रिय पद्धतिअनुसार सात अङ्कसम्मका सङ्ख्यालाई स्थानमान तालिकामा प्रस्तुत गर्न, पढ्न र लेख्न'],
 ['सङ्ख्याको शून्यान्त','Rounding numbers','चार अङ्कसम्मले बनेका सङ्ख्यालाई नजिकको दश र सयमा शून्यान्त गर्न'],
 ['जोड','Addition','पाँच अङ्कसम्मले बनेका सङ्ख्याको जोड गर्न'],
 ['घटाउ','Subtraction','पाँच अङ्कसम्मले बनेका सङ्ख्याको घटाउ गर्न'],
 ['गुणन','Multiplication','तीन अङ्कसम्मको सङ्ख्यालाई तीन अङ्कसम्मको सङ्ख्याले गुणन गर्न'],
 ['भाग','Division','तीन अङ्कसम्मको सङ्ख्यालाई दुई अङ्कसम्मको सङ्ख्याले भाग गर्न'],
 ['सरलीकरण','Simplification','जोड र घटाउ क्रिया प्रयोग भएका समस्याहरू हल गर्न'],
 ['भिन्नको तुलना','Comparing fractions','समान हर भएका भिन्नहरूको तुलना गर्न'],
 ['उपयुक्त भिन्न, अनुपयुक्त भिन्न र मिश्रित सङ्ख्या','Proper fractions, improper fractions and mixed numbers','उपयुक्त भिन्न, अनुपयुक्त भिन्न र मिश्रित सङ्ख्या छुट्याउन'],
 ['दशमलव','Decimals','दशांश र शतांशलाई चित्र, भिन्न र दशमलवमा प्रस्तुत गर्न'],
 ['भिन्न, दशमलव र प्रतिशतको सम्बन्ध','Relationship between fractions, decimals and percentages','भिन्न, दशमलव र प्रतिशतको सम्बन्ध चित्रका माध्यमबाट स्थापित गर्न']
 ],
 'नाप':[
 ['समयका एकाइको रूपान्तर','Conversion of time units','समयका एकाइहरू एक अर्कामा रूपान्तर गर्न'],
 ['समयका एकाइको जोड र घटाउ','Addition and subtraction of time units','समयका एकाइको जोड र घटाउ गर्न (वर्ष र महिना, दिन र घण्टा, घण्टा र मिनेट, हप्ता र दिन)'],
 ['मुद्राका एकाइको गुणन र भाग','Multiplication and division of currency units','रुपियाँ तथा पैसासम्बन्धी गुणन र भाग गर्न'],
 ['दूरीका एकाइको रूपान्तर','Conversion of distance units','दूरीका एकाइहरूलाई एकअर्कामा रूपान्तर गर्न (सेन्टिमिटर र मिलिमिटर, मिटर र सेन्टिमिटर, किलोमिटर र मिटर)'],
 ['दूरीका एकाइको जोड र घटाउ','Addition and subtraction of distance units','सेन्टिमिटर र मिटर, मिटर र किलोमिटरसम्बन्धी जोड र घटाउ गर्न'],
 ['क्षमताका एकाइको रूपान्तर','Conversion of capacity units','लिटर र मिलिलिटरलाई एकआपसमा रूपान्तर गर्न'],
 ['क्षमताका एकाइको जोड र घटाउ','Addition and subtraction of capacity units','लिटर र मिलिलिटरको जोड र घटाउ गर्न'],
 ['तौलका एकाइको रूपान्तर','Conversion of weight units','तौलका एकाइहरूलाई एकआपसमा रूपान्तर गर्न (किलोग्राम र ग्राम, किलोग्राम र क्विन्टल)'],
 ['तौलका एकाइको जोड र घटाउ','Addition and subtraction of weight units','ग्राम, किलोग्राम र क्विन्टलसम्बन्धी जोड तथा घटाउ गर्न'],
 ['आयताकार र वर्गाकार सतहको क्षेत्रफल र परिमिति','Area and perimeter of rectangular and square surfaces','वर्गाकार कोठाहरू प्रयोग गरेर आयताकार र वर्गाकार सतहको क्षेत्रफल र परिमिति पत्ता लगाउन']
 ],
 'तथ्याङ्कशास्त्र':[
 ['बिल','Bill','बिल हेरी सूचना लिन र दिन'],
 ['बजेट','Budget','साधारण बजेट हेरी जानकारी लिन र दिन'],
 ['स्तम्भचित्र','Bar chart','दिइएको स्तम्भचित्रबाट जानकारी लिन र दिन']
 ],
 'बीजगणित':[
 ['कोठा सङ्केत प्रयोग गरी जोड, घटाउ, गुणन र भाग','Operations using a box symbol','कोठा सङ्केत प्रयोग गरी जोड, घटाउ, गुणन र भाग गर्न'],
 ['चल र अचल राशि','Variables and constants','चल र अचल राशि पहिचान गर्न']
 ]
};
// Bind source labels to canonical catalogue titles; include the grade in the key.
// User-supplied CDC 2083 Annex 3(e), PDF pp. 106–122: reviewed source display wording.
// Preserve the original canonical title for every observation and annual calculation.
const cdcUpperScienceSource={
  "4": [
    [
      "वैज्ञानिक अध्ययनमा अवलोकन (observation), वर्गीकरण (classification) र परीक्षण (testing) सम्बन्धी सामान्य क्रियाकलापहरू गर्न र तिनको महत्त्व पत्ता लगाउन",
      "वैज्ञानिक उपकरणहरू चिन्न र तिनीहरूको स्केमाटिक (Schematic) चित्र बनाउन",
      "वैज्ञानिक प्रयोग (scientific experiment) गर्दा अपनाउनुपर्ने सावधानी बताउन र पालना गर्न",
      "नापको परिचय दिन र दैनिक जीवनमा नापका उदाहरणहरू खोजी गर्न",
      "वैज्ञानिक प्रयोगमा नापको महत्त्व बताउन"
    ],
    [
      "पत्रपत्रिका, चिठी, सूचनापाटी, टिभी, रेडियो, टेलिफोन, मोबाइल फोनलाई सूचना तथा सञ्चारका स्रोतका रूपमा पहिचान गर्न",
      "कम्प्युटरको सामान्य परिचयसहित यसको प्रयोगका उदाहरणहरू खोजी गर्न",
      "Paint software र typing software चलाउन",
      "कम्प्युटर तथा मोबाइल फोन प्रयोग गर्दा व्यक्तिगत सुरक्षाका उपायहरू अपनाउन तथा कम्प्युटर सुरक्षाका उपायहरू अवलम्बन गर्न",
      "इन्टरनेटबाट सूचना तथा जानकारीहरू खोज्न"
    ],
    [
      "जीवहरूलाई असर पार्ने वातावरणीय तत्त्वहरू (प्रकाश, ताप, हावा, पानी, माटो र अन्य जीवहरू) पहिचान गर्न",
      "जीव र वातावरणीय तत्त्वहरूबिचको अन्तरसम्बन्ध वर्णन गर्न",
      "मानिस र अन्य जीवहरूको सङ्ख्यावृद्धिले वातावरणमा पार्ने असर बताउन"
    ],
    [
      "मेरुदण्ड भएका र नभएका जनावरहरूको पहिचान गर्न",
      "फुल पार्ने र बच्चा जन्माउने जनावरहरू पहिचान गर्न र विशेषताका आधारमा तिनीहरूबिच भिन्नता छुट्याउन",
      "जमिनमा बस्ने र पानीमा बस्ने जनावरहरू चिन्न र तिनीहरूका विशेषता पहिचान गरी तुलना गर्न",
      "विभिन्न किसिमका बिरुवाका भागहरू चिन्न तथा तिनीहरूको चित्र कोरी विभिन्न भागको नामाङ्कन गर्न",
      "बिरुवाहरूलाई झारपात, बुट्यान र रुखमा वर्गीकरण गर्न र तिनीहरूबिच भिन्नता छुट्याउन",
      "जमिनमा पाइने र पानीमा पाइने बिरुवाहरू चिन्न र तिनीहरूको विशेषता पहिचान गरी तुलना गर्न"
    ],
    [
      "जनावरका विकासका चरणहरू वर्णन गर्न",
      "पुतलीको जीवनचक्रको विभिन्न अवस्था अवलोकन गरी पहिचान गर्न र ती अवस्थाहरूको वर्णन गर्न",
      "बिउबाट बिरुवा हुर्काउन र विभिन्न चरणहरू अवलोकन गरी वर्णन गर्न"
    ],
    [
      "पानीका गुणहरू पहिचान गर्न",
      "पानीको तीन अवस्था चिन्न र पानीको अवस्था परिवर्तन प्रक्रियामा तापको भूमिका उल्लेख गर्न",
      "वाष्पीकरण, द्रवीकरण, जम्ने र पग्लने प्रक्रियाको अवलोकन गरी वर्णन गर्न",
      "जलचक्र प्रक्रियाको नमुना तयार गरी प्रदर्शन गर्न",
      "पानीको भौतिक गुणमा हुने अनिच्छित (undesirable) परिवर्तनलाई जल प्रदूषणका रूपमा व्याख्या गर्न",
      "आफ्नो क्षेत्र वरपर रहेका पानीका स्रोतहरू प्रदूषित हुनुका कारणहरू र प्रदूषण कम गर्न अपनाइएका वा अपनाउन सकिने उपायहरू खोजी गर्न",
      "पानीघट्ट र जलविद्युत् जस्ता प्रविधिमा पानीको प्रयोग बताउन",
      "पानीको स्रोतको संरक्षण गर्ने उपाय बताउन",
      "हावालाई विभिन्न ग्यासहरू, पानीको वाष्प तथा धूलाका कणहरूसहितको मिश्रणका रूपमा परिभाषित गर्न",
      "हावाका भौतिक गुणहरू पहिचान र हावाको उपयोगिता उदाहरणसहित व्याख्या गर्न",
      "वरपरको हावाको गुणमा हुने अनिच्छित (undesirable) परिवर्तनलाई वायु प्रदूषणका रूपमा परिभाषित गर्न",
      "स्थानीय स्तरमा वायु प्रदूषणका कारण, असर र न्यूनीकरण गर्ने उपायहरू प्रस्तुत गर्न",
      "चट्टान पहिचान गर्न तथा कडा र नरम चट्टानमा वर्गीकरण गर्न",
      "चट्टानका भौतिक गुणहरू र साधारण उपयोग बताउन"
    ],
    [
      "शक्तिलाई काम गर्न सक्ने क्षमताका रूपमा उदाहरणसहित परिभाषित गर्न",
      "मानिस, जनावर तथा इन्जिनलाई आवश्यक पर्ने शक्तिका स्रोतहरू पहिचान गर्न",
      "दैनिक जीवनमा विद्युतको प्रयोगका उदाहरणहरू दिन",
      "विद्युतका स्रोतहरू चिन्न र बताउन",
      "चालक (conductor) र अवरोधक (insulator) वस्तु छुट्याउन",
      "चुम्बकको सहायताले चुम्बकीय र अचुम्बकीय वस्तु छुट्याउन",
      "चुम्बकका गुणहरू प्रदर्शन गर्न र विभिन्न चुम्बकको चुम्बकीय क्षमता तुलना गर्न",
      "दैनिक जीवनमा चुम्बकको प्रयोग बताउन"
    ],
    [
      "पृथ्वीको स्वरूप र आकारको वर्णन गर्न",
      "स्थलमण्डल, जलमण्डल र वायुमण्डलको परिचय दिन",
      "विभिन्न प्रकारका मौसमको परिचय दिन तथा उक्त मौसममा मानिसका गतिविधिको वर्णन गर्न",
      "मौसमको पूर्वानुमान गर्न",
      "प्राकृतिक विपतको परिचय र असर बताउन तथा तिनीहरूबाट बच्ने उपायहरू अवलम्बन गर्न"
    ]
  ],
  "5": [
    [
      "वैज्ञानिक सिकाइ प्रक्रियाको परिचय दिन",
      "अवलोकन (observation), प्रयोग (experiment) र सोधखोज (inquiry) सम्बन्धी सामान्य क्रियाकलापहरू गर्न",
      "वैज्ञानिक अध्ययनमा अवलोकन, प्रयोग र सोधखोजको महत्त्व पत्ता लगाउन",
      "वैज्ञानिक उपकरणहरूको स्केमाटिक (Schematic) चित्र बनाउन र प्रयोग उल्लेख गर्न",
      "लम्बाइ, पिण्ड र समयलाई क्रमशः मिटर स्केल, तराजु र स्टपवाचले मापन गर्न",
      "मेजरिङ सिलिन्डरको सहयोगले तरल र ठोस वस्तुको आयतन नाप्न"
    ],
    [
      "सञ्चारका विभिन्न स्रोतहरूको उदाहरण दिन र ती स्रोतहरूबाट आवश्यक सूचनाहरू खोजी गर्न",
      "सञ्चारका प्रकारहरू (व्यक्तिगत सञ्चार, अन्तरव्यक्तिगत सञ्चार, आम सञ्चार) को परिचय दिन र प्रयोग गर्न",
      "सिकाइका लागि मोबाइल फोनको प्रयोग गर्न",
      "कम्प्युटर र मानवबिच समानता र भिन्नता छुट्याउन",
      "वर्ड प्रोसेसर (word processor) को प्रयोग गरी सरल डकुमेन्ट तयार गर्न",
      "Paint software अभ्यास गर्न र typing software चलाउन"
    ],
    [
      "जीवहरूलाई ताप र प्रकाश शक्ति आवश्यक पर्छ भन्ने तथ्यलाई तर्कसहित प्रस्तुत गर्न",
      "वातावरणमा उपलब्ध ऊर्जाका स्रोतहरू पहिचान गर्न",
      "ऊर्जाको अत्यधिक र अनावश्यक प्रयोगले वातावरणमा पार्ने असरहरू बताउन",
      "ऊर्जाको अधिक प्रयोगले वातावरणमा पर्ने असर घटाउने उपायहरू बताउन र व्यवहारमा उतार्न"
    ],
    [
      "मेरुदण्ड भएका जनावरहरूका सामान्य विशेषताहरू वर्णन गर्न",
      "बिरुवाका बिउ, जरा, डाँठ, पातका लक्षणहरू तुलना गरी तिनीहरूलाई एकदलीय र दुईदलीय समूहमा वर्गीकरण गर्न",
      "बिरुवाका विभिन्न भाग (जरा, डाँठ, पात, फूल, फल) का कार्यहरू वर्णन गर्न"
    ],
    [
      "जीवन प्रक्रियाको सामान्य परिचय दिन",
      "पोषण, निष्कासन, श्वासप्रश्वास, परिवहन र प्रजनन क्रियालाई जीवन प्रक्रियाका रूपमा व्याख्या गर्न",
      "जीवन प्रक्रियाका आधारमा जनावर र बिरुवाहरूबीच भिन्नता छुट्याउन"
    ],
    [
      "पिण्ड हुने र ठाउँ ओगट्ने वस्तुलाई पदार्थका रूपमा परिभाषित गर्न",
      "पदार्थको भौतिक गुणहरूको परीक्षण गर्न",
      "भौतिक गुणका आधारमा पदार्थहरूलाई ठोस, तरल र ग्यासमा वर्गीकरण गर्न",
      "ठोस, तरल र ग्यासका भौतिक गुणहरूको तुलनात्मक अध्ययन गर्न",
      "तापले पदार्थमा पार्ने असरहरूको व्याख्या गर्न",
      "दैनिक जीवनमा तापका असरको फाइदा र बेफाइदाहरू खोजी गर्न",
      "विभिन्न पदार्थहरू मिसाई मिश्रण बनाउने र मिश्रणको परिचय दिन",
      "विभिन्न स्वरूपका मिश्रणहरू (ठोस र ठोस, ठोस र तरल, तरल र तरल, तरल र ग्यास, ग्यास र ग्यास) का उदाहरण दिन",
      "समान र असमान मिश्रण चिन्ने र तिनीहरूबिच भिन्नता छुट्याउन",
      "मिश्रण छुट्याउने सामान्य विधिहरू (हातले टिप्ने, थिग्र्याउने र निथार्ने (sedimentation and decantation), निफन्ने, चाल्ने, छान्ने) को प्रयोग गरी मिश्रण छुट्याउन र व्याख्या गर्न"
    ],
    [
      "प्रकाशका विभिन्न स्रोतहरू पहिचान गर्न",
      "दृश्य र अदृश्य वस्तुको परिभाषा दिन र त्यस्ता वस्तुहरू चिन्न",
      "पारदर्शी, अर्धपारदर्शी र अपारदर्शी वस्तु चिन्ने र उपयोगिता बताउन",
      "प्रकाशमा सात रङहरू हुन्छन् भन्ने तथ्य प्रदर्शन गर्न",
      "ध्वनिलाई वस्तुको कम्पनबाट उत्पन्न हुने शक्तिका रूपमा उदाहरणसहित परिभाषित गर्न",
      "ध्वनिका विभिन्न स्रोतहरू पहिचान गर्न",
      "ध्वनिलाई सानो र ठूलो तथा मधुरो र तीव्र ध्वनिका रूपमा वर्गीकरण गर्न",
      "प्रयोगद्वारा धोरो र तीक्ष्ण ध्वनि तथा धोरो र तीक्ष्ण ध्वनि उत्पन्न हुने अवस्था पहिचान गर्न",
      "चर्को आवाजका नकारात्मक असरहरू बताउन",
      "ध्वनि प्रयोगसम्बन्धी असल आचरण अवलम्बन गर्न",
      "ड्राइ सेल, स्विच, सुचालक तार र टर्चको चिम वा LED प्रयोग गरी बत्ती बाल्न र यसका आधारमा बन्द र खुला परिपथ वर्णन गर्न",
      "परिपथमा तार, सेल, चिम र स्विचको कार्य बताउन",
      "विद्युतको प्रयोग गर्दा अपनाउनुपर्ने सुरक्षाका उपायहरू अवलम्बन गर्न"
    ],
    [
      "आकाशमा सूर्य, पृथ्वी, चन्द्रमा र अन्य आकाशीय पिण्डहरू रहेको तथ्य बताउन",
      "पृथ्वीले आफ्नो अक्षमा निरन्तर घुमिरहने प्रक्रिया प्रदर्शन गरी दिन र रात हुने कारण व्याख्या गर्न",
      "पृथ्वीले सूर्यको वरिपरि र चन्द्रमाले पृथ्वीको वरिपरि परिक्रमा गर्ने प्रक्रिया उपयुक्त मोडेलद्वारा प्रदर्शन गर्न",
      "चन्द्रमाको आकारमा आउने परिवर्तनहरूको अवलोकन गरी चन्द्रमाको कला सचित्र वर्णन गर्न"
    ]
  ]
};
const cdcUpperScienceByTitle=new Map();
for(const [grade,forms] of Object.entries(cdcUpperScienceSource)){
 // Derive the ordered theme keys from the same canonical catalogue used by saves.
 const catalogue=cdcVerifiedOutcomes[grade+':science'];
 const themes=[...new Set(catalogue.map(row=>row[0]))];
 forms.forEach((items,themeIndex)=>{
  const unit=themes[themeIndex],rows=catalogue.filter(row=>row[0]===unit);
  if(rows.length===items.length)rows.forEach((row,i)=>cdcUpperScienceByTitle.set(JSON.stringify([grade,unit,row[1]]),{number:(themeIndex+1)+'.'+(i+1),ne:items[i]}));
 });
}
const cdcUpperMathSourceByTitle=new Map();
for(const [grade,forms] of [['4',cdcGrade4MathSource],['5',cdcGrade5MathSource]]){
 for(const [unit,items] of Object.entries(forms)){
  const rows=cdcVerifiedOutcomes[grade+':mathematics'].filter(row=>row[0]===unit);
  if(rows.length===items.length)rows.forEach((row,i)=>cdcUpperMathSourceByTitle.set(JSON.stringify([grade,unit,row[1]]),items[i]));
 }
}
const cdcNormalizeTitle = value => String(value || '').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
function cdcStoredObservation(storage, prefix, scope, title, unit) {
  const legacyKey=prefix+JSON.stringify([...scope,title]);
  const exact=storage.getItem(prefix+JSON.stringify([...scope,title,cdcNormalizeTitle(unit)]));
  if(exact!==null) return JSON.parse(exact);
  const legacy=JSON.parse(storage.getItem(legacyKey)||'{}');
  return cdcNormalizeTitle(legacy.unit)===cdcNormalizeTitle(unit) ? legacy : {};
}

function parseCdcBilingualCatalog(text) {
  const lines = text.trim().split(/\r?\n/).filter(line=>line.trim());
  if (!text.trim() || lines.length>1500) throw Error('१ देखि १५०० पङ्क्तिसम्म राख्नुहोस्।');
  const seen = new Map();
  return lines.map((line,index)=>{
    const cells = line.split('\t').map(cell=>cell.normalize('NFC').trim());
    if(cells.length!==4 || cells.some(cell=>!cell||cell.length>180)) throw Error(`पङ्क्ति ${index+1} मा चारवटा शीर्षक चाहिन्छ।`);
    const [unit,unitEn,ne,en] = cells;
    if(!/[\u0900-\u097f]/.test(unit)||!/[\u0900-\u097f]/.test(ne)||!/[a-z]/i.test(unitEn)||!/[a-z]/i.test(en))
      throw Error(`पङ्क्ति ${index+1} मा नेपाली र English स्तम्भको क्रम जाँच्नुहोस्।`);
    for(const title of [ne,en]){
      const normalized=JSON.stringify([unit,title].map(cdcNormalizeTitle));
      if(seen.has(normalized)) throw Error(`पङ्क्ति ${index+1} को उपलब्धि दोहोरिएको छ।`);
      seen.set(normalized,index);
    }
    return {unit,unitEn,ne,en};
  });
}

// CDC observations use a separate Firestore collection and browser drafts.
// CDC 2083 guide, printed pp.14–15: percentage of assessed outcomes,
 // not average of unit percentages; never count multiple observations twice.
 function cdcAnnualSubjectAchievement(records,catalogue){
   const key=(unit,title)=>JSON.stringify([cdcNormalizeTitle(unit),cdcNormalizeTitle(title)]);
   const known=new Set(catalogue.map(([unit,title])=>key(unit,title)));
   const latest=new Map();
   const chronological=(a,b)=>String(b.date||'').localeCompare(String(a.date||''))||
      (b.createdAt?.toMillis?.()??0)-(a.createdAt?.toMillis?.()??0);
   for(const record of [...records].sort(chronological)){
     if(!Number.isInteger(record.level)||record.level<1||record.level>4||!record.unit||!record.topic)continue;
     const k=key(record.unit,record.topic);
     if(known.size&&!known.has(k))continue;
     if(!latest.has(k))latest.set(k,record.level);
   }
   const assessed=latest.size,total=[...latest.values()].reduce((a,b)=>a+b,0);
   const percentage=assessed?100*total/(4*assessed):null;
   const bands=[[90,'A+',4.0],[80,'A',3.6],[70,'B+',3.2],[60,'B',2.8],[50,'C+',2.4],[40,'C',2.0],[35,'D',1.6],[0,'NG',null]];
   const band=percentage===null?null:bands.find(([min])=>percentage>=min);
   return {assessed,total,expected:known.size,percentage,grade:band?.[1]??null,point:band?.[2]??null,complete:known.size>0&&assessed===known.size};
 }
 // Attendance records are evidence of recorded class days, not proof of
 // the complete school operating calendar. Conflicting dates remain unresolved.
 function cdcAttendanceSummary(records,selection){
   const dates=new Map();
   for(const row of records){
     if(row.academicYear!==selection.academicYear||row.className!==selection.className||row.attendanceType!=='daily'||!/^\d{4}-\d{2}-\d{2}$/.test(row.date||''))continue;
     if(!dates.has(row.date))dates.set(row.date,new Set());
     for(const st of Array.isArray(row.students)?row.students:[]){
       if(st.studentId===selection.studentId&&['present','absent','leave'].includes(st.status))dates.get(row.date).add(st.status);
     }
   }
   const present=[...dates.values()].filter(s=>s.size===1&&s.has('present')).length;
   const assessed=[...dates.values()].filter(s=>s.size===1).length;
   return {recordedDays:dates.size,present,assessed,unresolved:dates.size-assessed,percentage:assessed?100*present/assessed:null};
 }
 // Read-only catalogue totals. Count scored outcomes, not individual rubric indicators.
// Raw assessment maximum is not the term exam full mark or final weighted grade.
// Counts from visually inspected CDC 2076 curriculum Annex 3(d) sample forms.
// Distinct from the student assessment guide; do not enable entry from these counts.
// PDF viewer pages 145, 148, 150, 151 (printed 138, 141, 143, 144).
const cdcSeroferoCurriculumCounts={
  'हाम्रो विद्यालय':{groups:2,indicators:12,page:145},
  'मेरो सिर्जना':{groups:2,indicators:12,page:148},
  'सञ्चार प्रविधि र बजार':{groups:2,indicators:8,page:150},
  'हाम्रो वरपरको संसार':{groups:3,indicators:8,page:151}
};
// CDC Student Assessment Guide 2076, PDF pages 135–149 (one-based).
// Counts only: do not use this catalogue to enable assessment entry.
const cdcSeroferoGuideCounts={
  "1": {
  "म र मेरो परिवार": {
    "groups": [
      4,
      4,
      4,
      4,
      4
    ],
    "page": 128
  },
  "मेरो दैनिक जीवन": {
    "groups": [
      4,
      4,
      4,
      4
    ],
    "page": 129
  },
  "हाम्रो समुदाय": {
    "groups": [
      4,
      4,
      4
    ],
    "page": 130
  },
  "हाम्रो विद्यालय": {
    "groups": [
      8,
      4
    ],
    "page": 131
  },
  "हाम्रा वरपरका जीवजन्तु": {
    "groups": [
      4,
      4
    ],
    "page": 132
  },
  "हाम्रो वातावरण": {
    "groups": [
      4,
      4
    ],
    "page": 132
  },
  "मेरो सिर्जना": {
    "groups": [
      8,
      4
    ],
    "page": 133
  },
  "हाम्रो संस्कृति": {
    "groups": [
      4
    ],
    "page": 133
  },
  "सञ्चार प्रविधि र बजार": {
    "groups": [
      4,
      4
    ],
    "page": 134
  },
  "हाम्रो वरपरको संसार": {
    "groups": [
      4,
      4
    ],
    "page": 134
  }
},
  "2": {
    "म र मेरो परिवार": {
      "groups": [
        4,
        4,
        4,
        4,
        4,
        4
      ],
      "page": 135
    },
    "मेरो दैनिक जीवन": {
      "groups": [
        4,
        8,
        8,
        4
      ],
      "page": 136
    },
    "हाम्रो समुदाय": {
      "groups": [
        8,
        8,
        8
      ],
      "page": 137
    },
    "हाम्रो विद्यालय": {
      "groups": [
        8,
        4,
        4
      ],
      "page": 138
    },
    "हाम्रा वरपरका जीवजन्तु": {
      "groups": [
        4,
        4
      ],
      "page": 139
    },
    "हाम्रो वातावरण": {
      "groups": [
        4,
        8
      ],
      "page": 139
    },
    "मेरो सिर्जना": {
      "groups": [
        8,
        4
      ],
      "page": 140
    },
    "हाम्रो संस्कृति": {
      "groups": [
        4
      ],
      "page": 140
    },
    "सञ्चार प्रविधि र बजार": {
      "groups": [
        4,
        4
      ],
      "page": 141
    },
    "हाम्रो वरपरको संसार": {
      "groups": [
        4,
        4,
        4
      ],
      "page": 141
    }
  },
  "3": {
    "म र मेरो परिवार": {
      "groups": [
        4,
        4,
        12,
        4
      ],
      "page": 142
    },
    "मेरो दैनिक जीवन": {
      "groups": [
        4,
        8,
        4
      ],
      "page": 143
    },
    "हाम्रो समुदाय": {
      "groups": [
        8,
        8,
        8
      ],
      "page": 144
    },
    "हाम्रो विद्यालय": {
      "groups": [
        4,
        4,
        8
      ],
      "page": 145
    },
    "हाम्रा वरपरका जीवजन्तु": {
      "groups": [
        8
      ],
      "page": 146
    },
    "हाम्रो वातावरण": {
      "groups": [
        4,
        4
      ],
      "page": 146
    },
    "मेरो सिर्जना": {
      "groups": [
        4,
        8
      ],
      "page": 147
    },
    "हाम्रो संस्कृति": {
      "groups": [
        8
      ],
      "page": 148
    },
    "सञ्चार प्रविधि र बजार": {
      "groups": [
        4,
        4
      ],
      "page": 148
    },
    "हाम्रो वरपरको संसार": {
      "groups": [
        4,
        8,
        4
      ],
      "page": 149
    }
  }
};
// Source-based working wording, not verbatim transcription. Original guide pp.135–149. Class 3 daily-life tool cells are blank in the source.
const cdcSeroGuideWorkingText={1:{
  "हाम्रो विद्यालय": [
    [
      "विद्यालय गतिविधिमा सहभागिता",
      [
        "विद्यालयको नाम र ठेगाना बताउने",
        "सहपाठी र कक्षा शिक्षकको नाम बताउने",
        "विद्यालयका सामग्रीको नाम बताउने",
        "विविध दिशामा मुढ्की पल्टने अभ्यास गर्ने",
        "निर्देशनमा अग्लो र लामो उफ्राइ",
        "शरीर तताउन साधारण कसरत गर्ने",
        "पीटी १–३ तालमा गर्ने",
        "प्राकृतिक वस्तु जोडेर सरल आकृति बनाउने"
      ],
      [
        "प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "परियोजना कार्य र अवलोकन"
      ]
    ],
    [
      "दुर्घटना र प्रकोप सचेतना",
      [
        "बगैँचा र बिरुवाको स्याहार",
        "घर, विद्यालय, बाटो र समुदायका दुर्घटनाबाट भएका चोट बताउने",
        "दुर्घटना र अपरिचित बेवारिसे वस्तुप्रति सतर्कता",
        "स्थानीय प्रकोपप्रति सतर्कता"
      ],
      [
        "अवलोकन",
        "प्रश्नोत्तर",
        "प्रश्नोत्तर र अवलोकन तथा मौखिक प्रतिक्रिया",
        "प्रश्नोत्तर र अवलोकन तथा मौखिक प्रतिक्रिया"
      ]
    ]
  ],
  "हाम्रा वरपरका जीवजन्तु": [
    [
      "सजीव–निर्जीव वर्गीकरण",
      [
        "सजीव र निर्जीव चिन्ने",
        "सजीवको विशेषता",
        "निर्जीवको विशेषता",
        "दुवैबीचको भिन्नता"
      ],
      [
        "प्रश्नोत्तर र अवलोकन",
        "प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "प्रश्नोत्तर"
      ]
    ],
    [
      "स्थानीय वनस्पतिको पहिचान",
      [
        "वरपरका बिरुवा चिन्ने",
        "आकारका आधारमा रुख, बुट्यान र झार वर्गीकरण",
        "तीन प्रकार छुट्याउने",
        "जरा, डाँठ, पात, फूल र फल चिन्न सक्ने"
      ],
      [
        "प्रश्नोत्तर र परियोजना कार्य",
        "परियोजना कार्य र अवलोकन",
        "परियोजना कार्य र प्रश्नोत्तर",
        "परियोजना कार्य र प्रश्नोत्तर तथा अवलोकन"
      ]
    ]
  ],
  "हाम्रो वातावरण": [
    [
      "स्वच्छता व्यवहार",
      [
        "घरको कोठा सफा राख्ने",
        "कक्षाकोठा सफा गर्ने",
        "वरपरको सफाइमा सहयोग",
        "फोहोर उचित स्थानमा राख्ने"
      ],
      [
        "अभिभावक प्रतिक्रिया र प्रश्नोत्तर",
        "अवलोकन",
        "परियोजना कार्य र अवलोकन",
        "अभिभावक प्रतिक्रिया र अवलोकन"
      ]
    ],
    [
      "वस्तु र घटना पहिचान",
      [
        "वरपरका घटनाबारे खोजमूलक प्रश्न",
        "प्राकृतिक र मानव निर्मित वस्तु छुट्याउने",
        "आकार तथा साइजअनुसार वर्गीकरण",
        "गन्ध, चिसोपन, तातोपन र कडा–नरम गुण छुट्याउने"
      ],
      [
        "प्रश्नोत्तर",
        "परियोजना कार्य",
        "परियोजना कार्य र प्रश्नोत्तर",
        "मौखिक अभिव्यक्ति तथा लिखित अभिव्यक्ति र अवलोकन"
      ]
    ]
  ],
  "मेरो सिर्जना": [
    [
      "गायन र नृत्यबाट सिर्जना",
      [
        "स्थानीय गीत एकल र समूहमा गाउने",
        "राष्ट्रिय गान समूहमा प्रस्तुत गर्ने",
        "देशभक्तिका गीत समूहमा गाउने",
        "एकल वा सामूहिक ताली",
        "बालगीत र कक्षागत गीत तालीसँगै गाउने",
        "ताल र भावअनुसार एकल नृत्य",
        "ताल र भावअनुसार सामूहिक नृत्य",
        "स्थानीय बाजाको नाम बताउने"
      ],
      [
        "रेटिङ स्केल",
        "रेटिङ स्केल",
        "रेटिङ स्केल",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "प्रश्नोत्तर"
      ]
    ],
    [
      "चित्र, रङ र नमुना",
      [
        "आकृतिविहीन छपाइ",
        "माटो वा पिठोमा वस्तु थिचेर आकार",
        "माटो वा पिठोबाट वस्तु बनाउने",
        "वस्तुका आकृतिमा रङ"
      ],
      [
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन"
      ]
    ]
  ],
  "हाम्रो संस्कृति": [
    [
      "सांस्कृतिक परिचय",
      [
        "परिवारका चाडपर्व र परिकारको सूची",
        "पारिवारिक संस्कारका गतिविधि बताउने",
        "समुदायका पर्व र संस्कारका चित्रमा रङ",
        "राष्ट्रिय चिह्न चिन्ने"
      ],
      [
        "लिखित तथा मौखिक प्रश्नोत्तर",
        "मौखिक अभिव्यक्ति",
        "अवलोकन",
        "मौखिक अभिव्यक्ति"
      ]
    ]
  ],
  "सञ्चार प्रविधि र बजार": [
    [
      "सञ्चारका साधन र सुरक्षित प्रयोग",
      [
        "दैनिक सञ्चार माध्यमको नाम बताउने",
        "परिवारसँग मौखिक सञ्चार",
        "साथीसँग मौखिक सञ्चार",
        "सञ्चार साधनको सुरक्षित प्रयोग"
      ],
      [
        "प्रश्नोत्तर",
        "अवलोकन र अभिभावक प्रतिक्रिया",
        "अवलोकन",
        "प्रश्नोत्तर र अभिभावक प्रतिक्रिया"
      ]
    ],
    [
      "यातायात र बजारको परिचय",
      [
        "मुख्य यातायात साधनको नाम",
        "आफूले प्रयोग गर्ने साधन",
        "परिवारले प्रयोग गर्ने साधन",
        "बजारमा परिवारले किनबेच गर्ने सामग्री"
      ],
      [
        "प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "प्रश्नोत्तर र अभिभावक प्रतिक्रिया"
      ]
    ]
  ],
  "हाम्रो वरपरको संसार": [
    [
      "मौसम र वरपरको भूगोल",
      [
        "विभिन्न मौसम चिनेर सामान्य वर्णन गर्ने",
        "मौसमअनुसार लुगा रोज्ने",
        "घर वरिपरिको जमिनको स्वरूप",
        "विद्यालय वरिपरिको जमिनको स्वरूप"
      ],
      [
        "प्रश्नोत्तर र मौखिक वर्णन",
        "अवलोकन र प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "प्रश्नोत्तर"
      ]
    ],
    [
      "हावा, पानी र सिर्जना",
      [
        "पानीका स्रोत र दैनिक उपयोग",
        "कागज काटेर नयाँ आकृति",
        "हावाका कामसम्बन्धी क्रियाकलाप",
        "आकार, बनोट र बुट्टामा रङ"
      ],
      [
        "प्रश्नोत्तर",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन"
      ]
    ]
  ]
},2:{
  "म र मेरो परिवार": [
    [
      "परिवारसँग सकारात्मक व्यवहार",
      [
        "कक्षाका साथी बस्ने ठाउँ बताउने",
        "छिमेकीलाई सम्मान गर्ने",
        "परिवारले लगाउने पोसाक चिन्न सक्ने",
        "घरका सदस्यबीच सहयोग आदानप्रदान गर्ने"
      ],
      [
        "प्रश्नोत्तर र मौखिक प्रतिक्रिया",
        "अभिभावक तथा साथीको प्रतिक्रिया",
        "प्रश्नोत्तर",
        "अभिभावकको प्रतिक्रिया"
      ]
    ],
    [
      "परिवारका सदस्यको पेसा र जिम्मेवारी",
      [
        "आफ्नो तथा घरका सदस्यको पेसा चिनाउने",
        "आफ्नो र परिवारका सदस्यको उमेर बताउने",
        "बिरामी अवस्थामा स्वास्थ्य सेवा लिने",
        "बिरामी परिवारजनलाई मद्दत गर्ने"
      ],
      [
        "प्रश्नोत्तर",
        "प्रश्नोत्तर र मौखिक प्रतिक्रिया",
        "अभिभावकको प्रतिक्रिया र आत्ममूल्याङ्कन",
        "अभिभावकको प्रतिक्रिया र आत्ममूल्याङ्कन"
      ]
    ],
    [
      "स्वच्छ र ताजा भोजनको अभ्यास",
      [
        "घर नजिक उपलब्ध खाद्यवस्तु चिन्न सक्ने",
        "स्थानीय खानाको उपयोग गर्ने",
        "रैथाने खाद्यवस्तुको सूची बनाउने",
        "स्थानीय हरिया साग र पहेँला फल खाने अभ्यास गर्ने"
      ],
      [
        "प्रश्नोत्तर",
        "अभिभावकको प्रतिक्रिया",
        "परियोजना कार्य",
        "अवलोकन र आत्ममूल्याङ्कन"
      ]
    ],
    [
      "खेल सामग्रीसहित वा बिना सामग्री खेल्ने अभ्यास",
      [
        "परिवारसँग खेलौना वा स्थानीय सामग्रीले खेल्ने",
        "जोडी बनाएर चारैतिर हिँड्ने र हल्का वार्मअप गर्ने",
        "तोकिएको दिशामा हपिङ गर्ने र रबरको रिङ फाल्ने",
        "शिक्षक वा समूह प्रमुखको निर्देशनमा कथामा आधारित खेल खेल्ने"
      ],
      [
        "अभिभावकको प्रतिक्रिया र मौखिक प्रतिक्रिया",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन"
      ]
    ],
    [
      "सिकाइ र सफाइका घरेलु सामग्रीको उपयोग",
      [
        "घरमा दैनिक चल्ने सामग्रीको नाम चिनाउने",
        "ती सामग्री मितव्ययी रूपमा चलाउने",
        "व्यक्तिगत स्वच्छताका सामग्री चिनेर प्रयोग गर्ने",
        "साधारण उपकरण हेर्ने, आवश्यक मापन र तुलना गर्ने"
      ],
      [
        "प्रश्नोत्तर र मौखिक प्रतिक्रिया",
        "अभिभावकको प्रतिक्रिया र प्रश्नोत्तर",
        "अवलोकन",
        "अवलोकन"
      ]
    ],
    [
      "नृत्यका हाउभाउ र ज्यामितीय आकृति",
      [
        "जानेको गीतमा सरल नृत्य गर्ने",
        "गीतसँग हातखुट्टाको चाल र हाउभाउ मिलाउने",
        "ज्यामितीय आकारबाट विभिन्न आकृति बनाउने",
        "दैनिक उपयोगका वस्तुको सरल रेखाचित्र कोर्ने"
      ],
      [
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन"
      ]
    ]
  ],
  "मेरो दैनिक जीवन": [
    [
      "आधारभूत शारीरिक अभ्यास",
      [
        "निर्देशनअनुसार पुतली, वज्र र वृक्ष आसनको अभ्यास गर्ने",
        "विभिन्न दिशामा बल फाल्ने र समात्ने",
        "सरल लामो जम्प गर्ने",
        "सरल अग्लो जम्प गर्ने"
      ],
      [
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन"
      ]
    ],
    [
      "स्वस्थ र सुरक्षित व्यवहार",
      [
        "खोक्दा वा हाच्छिउँ गर्दा नाकमुख छोप्ने र जथाभावी नथुक्ने",
        "शरीरका अङ्ग सफा राख्ने",
        "नियमित अन्तरालमा पानी पिउने",
        "पिउने पानी सुरक्षित राख्ने उपाय चिन्ने",
        "सही चालमा हिँड्ने",
        "उपयुक्त मुद्रामा उभिने",
        "सही मुद्रामा बस्ने",
        "सही तरिकाले सुत्ने"
      ],
      [
        "अवलोकन",
        "मौखिक प्रश्नोत्तर",
        "आत्ममूल्याङ्कन र अभिभावकको प्रतिक्रिया",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन"
      ]
    ],
    [
      "ऊर्जाका स्रोत र दैनिक उपयोग",
      [
        "दैनिक प्रयोग हुने उज्यालोका स्रोत चिन्ने",
        "दैनिक तापका स्रोत चिन्न सक्ने",
        "बिजुलीका मुख्य स्रोत चिनाउने",
        "घरमा बिजुलीको उपयोग बताउने",
        "चुम्बकबाट आकर्षित वस्तु छुट्याउने",
        "चुम्बकमा हुने शक्ति पहिचान गर्ने",
        "फरक प्रकारका आवाज चिन्ने",
        "वरपर सुनिने आवाजका स्रोत खोजेर सूची बनाउने"
      ],
      [
        "प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "अवलोकन",
        "प्रश्नोत्तर",
        "अवलोकन",
        "परियोजना कार्य"
      ]
    ],
    [
      "सङ्गीतसँग शारीरिक चाल र रङको प्रयोग",
      [
        "शिक्षकको निर्देशनमा तालसँगै शरीर विभिन्न दिशामा घुमाउने र बटार्ने",
        "निर्देशनबिना सङ्गीतको तालमा शरीर घुमाउने र बटार्ने",
        "विभिन्न रङ चिन्न सक्ने",
        "रङ मिसाउने"
      ],
      [
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन"
      ]
    ]
  ],
  "हाम्रो समुदाय": [
    [
      "सहयोग र सम्मान",
      [
        "सामाजिक कार्यकर्ता चिन्ने",
        "छरछिमेकमा पारस्परिक सहयोग",
        "सार्वजनिक स्थल र स्रोत प्रयोग गर्दा आफूले पालो पर्खने र अरूलाई पनि अवसर दिने",
        "लखेटाइ खेल",
        "कुकुर फुस्क्यो खेल",
        "स्थानीय खेल",
        "साथीसँग स्किपिङ",
        "तेल र कार्बनबाट आकार छाप्ने"
      ],
      [
        "प्रश्नोत्तर",
        "अभिभावकको प्रतिक्रिया र सहपाठी प्रतिक्रिया",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन"
      ]
    ],
    [
      "स्वास्थ्य सचेतना",
      [
        "पाँच सरुवा रोग चिन्ने",
        "तीन नसर्ने रोग चिन्ने",
        "रोग सर्ने माध्यम बताउने",
        "स्थानीय स्वास्थ्य संस्थाको परिचय",
        "बिरामीमा स्वास्थ्य सेवा लिने",
        "असहायलाई स्वास्थ्य सेवामा सहयोग",
        "अगाडि पल्टने अभ्यास",
        "पछाडि पल्टने अभ्यास"
      ],
      [
        "मौखिक अभिव्यक्ति",
        "प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "मौखिक प्रस्तुति",
        "आत्ममूल्याङ्कन",
        "प्रश्नोत्तर र आत्ममूल्याङ्कन",
        "अवलोकन",
        "अवलोकन"
      ]
    ],
    [
      "जनावर र परस्पर निर्भरता",
      [
        "स्थलचर जनावर चिन्ने",
        "जलचर जनावर चिन्ने",
        "घरपालुवा र जङ्गली वर्गीकरण",
        "जनावरको खाना चिन्ने",
        "जनावरको खाने तरिका",
        "जनावरबाट प्राप्त खाना",
        "बिरुवाबाट प्राप्त खाना",
        "स्थानीय पशुपन्छीको हिँडाइ, उफ्राइ र आवाजको अनुकरण"
      ],
      [
        "अवलोकन र प्रश्नोत्तर",
        "अवलोकन र प्रश्नोत्तर",
        "परियोजना कार्य",
        "प्रश्नोत्तर",
        "मौखिक अभिव्यक्ति",
        "मौखिक अभिव्यक्ति",
        "प्रश्नोत्तर",
        "अवलोकन"
      ]
    ]
  ],
  "हाम्रो विद्यालय": [
    [
      "शारीरिक अभ्यास र विद्यालय सरसफाइ",
      [
        "कक्षाकोठा सफा गर्ने",
        "विद्यालयका सामान जोगाउने",
        "बगैँचा बनाउन सहयोग",
        "सतर्क, गोडाफाट र विश्राम",
        "पङ्क्तिमा अगाडि हिँड्ने",
        "पीटी तालिका १–५ अभ्यास",
        "२५ मिटर दौड",
        "एक खुट्टामा सन्तुलन र जोडी अभ्यास"
      ],
      [
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन"
      ]
    ],
    [
      "दुर्घटना र प्रकोप सचेतना",
      [
        "चोटपटकमा प्राथमिक उपचारको आवश्यकता",
        "दुर्घटनाका कारण र सावधानी",
        "व्यक्तिगत सुरक्षा उपाय अपनाउने",
        "स्थानीय प्रकोपबाट जोगिने"
      ],
      [
        "आत्ममूल्याङ्कन",
        "आत्ममूल्याङ्कन",
        "अवलोकन",
        "प्रश्नोत्तर र अभिभावकको प्रतिक्रिया"
      ]
    ],
    [
      "कागजी कलाकृति",
      [
        "छापिएको चित्र काट्ने",
        "छापिएका चित्र काटेर टाँसी मनपर्ने आकृति बनाउने",
        "कागजका टुक्राबाट कोलाज",
        "कागज खप्ट्याएर चित्र संयोजन"
      ],
      [
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन र सहपाठी प्रतिक्रिया"
      ]
    ]
  ],
  "हाम्रा वरपरका जीवजन्तु": [
    [
      "सजीव र निर्जीवको भिन्नता",
      [
        "जनावरको चाल बताउने",
        "जनावरको चाल अभिनय",
        "जनावर र वनस्पतिको रेखाचित्र",
        "सजीव–निर्जीव छुट्याउने"
      ],
      [
        "मौखिक अभिव्यक्ति",
        "अवलोकन",
        "अवलोकन",
        "प्रश्नोत्तर"
      ]
    ],
    [
      "बिरुवाको वर्गीकरण",
      [
        "फलफूल, अन्न र तरकारी वर्गीकरण",
        "रुख, बुट्यान र झारको वर्णन",
        "जरा, डाँठ, पात, फूल र फल चिन्ने",
        "बिरुवाका अङ्गको कार्य"
      ],
      [
        "परियोजना कार्य",
        "मौखिक अभिव्यक्ति",
        "अवलोकन",
        "प्रश्नोत्तर"
      ]
    ]
  ],
  "हाम्रो वातावरण": [
    [
      "सरसफाइको व्यवहार",
      [
        "घर र विद्यालयको सफाइमा सहभागिता",
        "फोहोरका कारण बताउने",
        "सफा राख्ने उपाय",
        "स्थानीय सरसफाइमा सहभागिता"
      ],
      [
        "अवलोकन",
        "प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "अवलोकन"
      ]
    ],
    [
      "स्थानीय वस्तु र घटनाबारे जिज्ञासा",
      [
        "सार्वजनिक सम्पदाको सूची",
        "सार्वजनिक सम्पदा संरक्षण",
        "वस्तु र घटनाबारे खोजमूलक प्रश्न",
        "हावाको दैनिक उपयोग",
        "पानीको दैनिक उपयोग",
        "माटोको दैनिक उपयोग",
        "पारदर्शी वा अपारदर्शी, डुब्ने वा तैरिने र घुल्ने वा नघुल्ने वस्तु वर्गीकरण",
        "फालिएका वा स्थानीय सामग्रीबाट नमुना निर्माण"
      ],
      [
        "अवलोकन",
        "आत्ममूल्याङ्कन",
        "अवलोकन",
        "प्रश्नोत्तर",
        "मौखिक अभिव्यक्ति",
        "प्रश्नोत्तर",
        "परियोजना कार्य",
        "अवलोकन"
      ]
    ]
  ],
  "मेरो सिर्जना": [
    [
      "गायन, वादन र नृत्य",
      [
        "राष्ट्रिय गान र कक्षागत गीत तालसँग गाउने",
        "पाठ्यपुस्तकका बालगीत लय मिलाएर गाउने",
        "आफूले जानेका स्थानीय गीत लयमा गाउने",
        "तालमा ताली",
        "स्थानीय गीतमा नृत्य",
        "सिकेका गीतमा लय, ताल, भाव र चाल मिलाएर एकल नृत्य",
        "सिकेका गीतमा लय, ताल, भाव र चाल मिलाएर सामूहिक नृत्य",
        "स्थानीय बाजाको अभ्यास"
      ],
      [
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन"
      ]
    ],
    [
      "चित्र र नमुना निर्माण",
      [
        "स्थानीय नक्सा कोरेर खोला, नदी र पोखरी देखाउने",
        "आकार र रङ दोहोर्‍याएर बुट्टा",
        "माटो वा पिठोबाट विविध आकार",
        "रिलिफ प्रिन्टबाट रङ्गीन छपाइ"
      ],
      [
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन"
      ]
    ]
  ],
  "हाम्रो संस्कृति": [
    [
      "सांस्कृतिक सहभागिता",
      [
        "चाडपर्वका पोसाक र सहभागिता",
        "परिचित व्यक्तिसँग सहयोग",
        "सामुदायिक पर्वको रेखाचित्र",
        "राष्ट्रिय चिह्नको वर्णन"
      ],
      [
        "अभिभावकको प्रतिक्रिया",
        "आत्ममूल्याङ्कन",
        "अवलोकन",
        "लिखित र मौखिक अभिव्यक्ति"
      ]
    ]
  ],
  "सञ्चार प्रविधि र बजार": [
    [
      "सञ्चारमा सुरक्षित व्यवहार",
      [
        "सञ्चार माध्यमबाट सूचना पाउने",
        "सूचना साटासाट",
        "सञ्चार सुरक्षाका उपाय",
        "सञ्चार सुरक्षाप्रति सचेतना"
      ],
      [
        "मौखिक अभिव्यक्ति",
        "अवलोकन",
        "प्रश्नोत्तर",
        "मौखिक अभिव्यक्ति"
      ]
    ],
    [
      "स्थानीय उत्पादन र मितव्ययिता",
      [
        "गाउँ वा नगरमा उत्पादन तथा निर्माण भएका वस्तु चिन्ने",
        "परिवारको आम्दानीका स्रोत",
        "घर र विद्यालयका सामग्रीको उपयोग",
        "सामग्री प्रयोगमा मितव्ययिता"
      ],
      [
        "प्रश्नोत्तर",
        "मौखिक अभिव्यक्ति",
        "मौखिक अभिव्यक्ति",
        "अवलोकन र प्रश्नोत्तर"
      ]
    ]
  ],
  "हाम्रो वरपरको संसार": [
    [
      "मौसम र स्थानीय भूगोल",
      [
        "मौसमका विशेषता चिन्ने",
        "मौसमअनुकूल हेरचाह",
        "चित्रबाट भूगोल चिन्ने",
        "समुदायको भौगोलिक स्वरूप वर्णन"
      ],
      [
        "अवलोकन",
        "आत्ममूल्याङ्कन",
        "अवलोकन र मौखिक अभिव्यक्ति",
        "परियोजना कार्य"
      ]
    ],
    [
      "हावा र पानी",
      [
        "हावा–पानीका भौतिक गुण",
        "पानीका स्रोत",
        "पानीको दैनिक महत्त्व",
        "हावाको दैनिक प्रयोग"
      ],
      [
        "प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "प्रश्नोत्तर"
      ]
    ],
    [
      "कागज र स्थानीय रङ",
      [
        "त्रिभुज, चतुर्भुज, वर्ग र आयतमा कागज पट्याउने",
        "कागजबाट आकृति",
        "स्थानीय सामग्रीबाट रङ",
        "स्थानीय रङबाट चित्र"
      ],
      [
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन"
      ]
    ]
  ]
},3:{
  "म र मेरो परिवार": [
    [
      "पारिवारिक सम्बन्ध",
      [
        "आफ्नो वडाको परिचय",
        "नातेदार र पाहुनाको सत्कार",
        "पारिवारिक नाता",
        "पुर्खादेखि विभिन्न पुस्तासम्मको पारिवारिक पृष्ठभूमि"
      ],
      [
        "मौखिक अभिव्यक्ति",
        "अभिभावक प्रतिक्रिया",
        "अभिभावक प्रतिक्रिया र परियोजना",
        "परियोजना"
      ]
    ],
    [
      "श्रमको सम्मान",
      [
        "पारिवारिक काममा सहयोग",
        "सामुदायिक श्रमको सम्मान",
        "खाद्य स्रोत पहिचान",
        "खाद्य स्रोत वर्गीकरण र उपयोग"
      ],
      [
        "अभिभावक प्रतिक्रिया",
        "सहपाठी तथा अभिभावक प्रतिक्रिया",
        "लिखित तथा मौखिक अभिव्यक्ति",
        "प्रश्नोत्तर"
      ]
    ],
    [
      "स्वस्थ खाना र खेल",
      [
        "शारीरिक स्वास्थ्य सचेतना",
        "शाकाहारी र मांसाहारी पौष्टिक खाना",
        "हात समातेर लखेटाइ",
        "छोटो दूरी हिँडाइ",
        "सानो उचाइ नाघ्ने",
        "विविध हपिङ",
        "साइड र घुम्ने डोरी स्किपिङ",
        "सानो बल दिशामा फाल्ने",
        "ताँती र पङ्क्ति मिलाएर उभिने",
        "सामूहिक कदम मिलाउने",
        "पाठ्यकथा अभिनय",
        "आफू, समूह वा शिक्षकले बनाएको कथामा आधारित खेल"
      ],
      [
        "रुजु सूची",
        "रेटिङ स्केल र रुजु सूची",
        "रेटिङ स्केल",
        "अवलोकन",
        "रेटिङ स्केल",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन",
        "रेटिङ स्केल",
        "रेटिङ स्केल र अवलोकन",
        "रेटिङ स्केल र अवलोकन"
      ]
    ],
    [
      "सिकाइ सामग्री, नृत्य र आकृति",
      [
        "मापन, परीक्षण र निष्कर्ष",
        "तालभावमा समूह नृत्य",
        "गोलो, च्याप्टो, बाटुलो र लाम्चो आकार संयोजन",
        "दैनिक सामग्री रेखाचित्र"
      ],
      [
        "रुजु सूची र अवलोकन",
        "रेटिङ स्केल",
        "रेटिङ स्केल",
        "रेटिङ स्केल"
      ]
    ]
  ],
  "मेरो दैनिक जीवन": [
    [
      "शारीरिक अभ्यास",
      [
        "शिक्षक वा समूह नेताको निर्देशनमा भुजङ्गासन, पद्मासन, ताडासन र अर्धचन्द्रासन",
        "बल उफार्ने, फाल्ने र समात्ने",
        "कुर्कुच्चा र पञ्जामा हिँड्ने",
        "चढ्ने, झर्ने र बारमा झुन्डिने"
      ],
      [
        "मूल फाराममा खाली",
        "मूल फाराममा खाली",
        "मूल फाराममा खाली",
        "मूल फाराममा खाली"
      ]
    ],
    [
      "स्वस्थ र सुरक्षित बानी",
      [
        "अङ्ग सफा गर्ने तरिका",
        "अङ्ग सफा राख्ने अभ्यास",
        "शौचालय र धाराको सफाइ",
        "पानी सुरक्षित राख्ने तरिका",
        "पानी सुरक्षित राख्ने व्यवहार",
        "रोग रोकथामका बानी",
        "आराम, निद्रा र व्यायाम सन्तुलन",
        "रुचिको चित्र"
      ],
      [
        "मूल फाराममा खाली",
        "मूल फाराममा खाली",
        "मूल फाराममा खाली",
        "मूल फाराममा खाली",
        "मूल फाराममा खाली",
        "मूल फाराममा खाली",
        "मूल फाराममा खाली",
        "मूल फाराममा खाली"
      ]
    ],
    [
      "ऊर्जा संरक्षण",
      [
        "विद्युत्को उपयोग",
        "विद्युत् सुरक्षा",
        "चुम्बक प्रयोग गरेर चुम्बकीय र अचुम्बकीय वस्तु छुट्याउने",
        "ध्वनि प्रदूषणको असर"
      ],
      [
        "मूल फाराममा खाली",
        "मूल फाराममा खाली",
        "मूल फाराममा खाली",
        "मूल फाराममा खाली"
      ]
    ]
  ],
  "हाम्रो समुदाय": [
    [
      "सहयोग र सम्मान",
      [
        "छिमेकको काममा सहयोग",
        "वडाका सामाजिक काममा सहभागिता",
        "समाजसेवीको सम्मान",
        "ज्येष्ठ, असहाय र अपाङ्गता भएका व्यक्तिको सम्मान",
        "ज्येष्ठ, असहाय र अपाङ्गता भएका व्यक्तिलाई सहयोग",
        "घर र साथीबीच समझदारी",
        "बालअधिकार सचेतना",
        "स्थानीय खेलको सामूहिक प्रतिस्पर्धा"
      ],
      [
        "सहपाठी तथा अभिभावक प्रतिक्रिया",
        "सहपाठी तथा अभिभावक प्रतिक्रिया",
        "सहपाठी तथा अभिभावक प्रतिक्रिया",
        "सहपाठी तथा अभिभावक प्रतिक्रिया",
        "सहपाठी तथा अभिभावक प्रतिक्रिया",
        "रुजु सूची",
        "रुजु सूची",
        "रेटिङ स्केल"
      ]
    ],
    [
      "स्वास्थ्य सचेतना",
      [
        "नसर्ने रोगका कारक",
        "बिरामीमा स्वास्थ्य सेवा",
        "अरूलाई स्वास्थ्य सेवामा प्रेरणा",
        "खोपको महत्त्व",
        "धूमपान र मद्यपानको पारिवारिक असर",
        "धूमपान र मद्यपानको सामुदायिक असर",
        "धूमपान र मद्यपानबाट टाढा रहने",
        "निर्दिष्ट दिशामा खेलौना भाला फाल्ने"
      ],
      [
        "प्रश्नोत्तर",
        "अभिभावक प्रतिक्रिया",
        "व्यवहार अवलोकन",
        "प्रश्नोत्तर",
        "मौखिक अभिव्यक्ति",
        "लिखित तथा मौखिक अभिव्यक्ति",
        "सहपाठी प्रतिक्रिया",
        "रेटिङ स्केल"
      ]
    ],
    [
      "जीवको निर्भरता र अनुकूलन",
      [
        "स्थलचरका बाहिरी अङ्ग",
        "स्थलचरका अङ्गको उपयोग",
        "जलचरका बाहिरी अङ्ग",
        "जलचरका अङ्गको उपयोग",
        "खाना खान सहयोगी अङ्ग",
        "मौसमी जनावरको सूची",
        "जनावर र बिरुवाबाट खाना र लुगा",
        "स्थानीय पशुपन्छीको हिँडाइ, उफ्राइ र आवाज अनुकरण"
      ],
      [
        "चित्रसहित प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "चित्रसहित प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "चित्रसहित प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "रेटिङ स्केल"
      ]
    ]
  ],
  "हाम्रो विद्यालय": [
    [
      "विद्यालय सरसफाइ र व्यायाम",
      [
        "विद्यालय परिसर सफाइ",
        "खेल सामग्री, पुस्तकालय र बुक कर्नरका सामग्रीको जतनपूर्वक प्रयोग",
        "विद्यालयका आवधिक गतिविधि",
        "पीटी १–७ र ५० मिटर दौड"
      ],
      [
        "स्व तथा सहपाठी प्रतिक्रिया",
        "अवलोकन",
        "प्रश्नोत्तर",
        "रेटिङ स्केल"
      ]
    ],
    [
      "कागजी आकृति",
      [
        "विविध कागज काट्ने",
        "निश्चित आकारमा काट्ने",
        "काटेर वा च्यातेर आकृति",
        "टुक्रा खप्ट्याएर चित्र"
      ],
      [
        "काम अवलोकन",
        "काम अवलोकन",
        "रेटिङ स्केल",
        "रेटिङ स्केल"
      ]
    ],
    [
      "दुर्घटना र प्रकोप",
      [
        "प्राथमिक उपचारको अवधारणा",
        "दुर्घटनामा प्राथमिक उपचार सेवा",
        "दुर्घटनाका कारण",
        "दुर्घटना रोकथाम",
        "व्यक्तिगत सुरक्षा",
        "स्थानीय प्रकोपबाट सुरक्षा",
        "फलेक वा बेन्चमा हिँडाइ",
        "हात टेकेर छेउतिर पल्टने"
      ],
      [
        "प्रश्नोत्तर",
        "सहपाठी तथा अभिभावक प्रतिक्रिया",
        "प्रश्नोत्तर",
        "सहपाठी तथा अभिभावक प्रतिक्रिया",
        "सहपाठी तथा अभिभावक प्रतिक्रिया",
        "सहपाठी तथा अभिभावक प्रतिक्रिया",
        "काम अवलोकन",
        "काम अवलोकन"
      ]
    ]
  ],
  "हाम्रा वरपरका जीवजन्तु": [
    [
      "जनावर र बिरुवाको वर्गीकरण",
      [
        "चाल, शरीरका अङ्ग र खाना प्राप्त गर्ने तरिकाबाट वनस्पति र जनावर छुट्याउने",
        "फूल फुल्ने/नफुल्ने, जमिन/पानी र एकवर्षे/बहुवर्षेका आधारमा बिरुवा वर्गीकरण",
        "मौसमी बिरुवा चिन्ने",
        "मौसमी बिरुवाको सूची",
        "बिरुवा रोप्ने",
        "रोपेको बिरुवाको हेरचाह",
        "बिरुवाको परिवर्तन अभिलेख",
        "खाद्य शृङ्खलाको उदाहरण"
      ],
      [
        "कक्षा परीक्षा",
        "परियोजना",
        "प्रश्नोत्तर",
        "प्रश्नोत्तर",
        "काम अवलोकन",
        "काम अवलोकन",
        "परियोजना",
        "प्रश्नोत्तर"
      ]
    ]
  ],
  "हाम्रो वातावरण": [
    [
      "वातावरणीय स्वच्छता",
      [
        "घर, विद्यालय र टोल सफाइ",
        "प्रदूषणका कारण",
        "प्रदूषण रोक्न सहयोग",
        "कुहिने र नकुहिने फोहोर छुट्याएर उचित विसर्जन"
      ],
      [
        "सहपाठी तथा अभिभावक प्रतिक्रिया",
        "परियोजना",
        "व्यवहार अवलोकन",
        "अभिभावक प्रतिक्रिया"
      ]
    ],
    [
      "वस्तु र घटनाको परीक्षण",
      [
        "स्थानीय प्राकृतिक सम्पदाको संरक्षण र उपयोग",
        "वस्तु र घटनाबारे खोजमूलक प्रश्न, अनुमान, अवलोकन र तर्क",
        "ठोस, तरल र ग्यासका गुण परीक्षण",
        "झुन्ड्याउने सजावट निर्माण"
      ],
      [
        "सहपाठी तथा अभिभावक प्रतिक्रिया",
        "खोजमूलक प्रश्नोत्तर",
        "अभिव्यक्ति र अवलोकन",
        "रेटिङ स्केल"
      ]
    ]
  ],
  "मेरो सिर्जना": [
    [
      "साङ्गीतिक प्रतिभा",
      [
        "राष्ट्रिय, कक्षागत र बालगीत",
        "तालमा ताली",
        "स्थानीय गीतमा नृत्य",
        "स्थानीय बाजा अभ्यास"
      ],
      [
        "रेटिङ स्केल",
        "अवलोकन",
        "रेटिङ स्केल",
        "अवलोकन"
      ]
    ],
    [
      "चित्र र माटोको नमुना",
      [
        "कागज र सिन्काबाट वस्तु",
        "स्ल्याबमा बुट्टा र रङ",
        "माटोमा रेखा र आकार",
        "माटोमा बनावट र बुट्टा",
        "घन वा आयताकार माटाका टुक्राबाट घर, बस वा जनावरजस्ता ठोस मोडेल",
        "माटोका बेराइ र गोलाबाट सजावट",
        "विषयवस्तुमा आधारित छपाइ",
        "आकृतिविहीन छपाइ"
      ],
      [
        "अवलोकन",
        "रेटिङ स्केल",
        "अवलोकन",
        "रेटिङ स्केल",
        "रेटिङ स्केल",
        "अवलोकन",
        "अवलोकन",
        "अवलोकन"
      ]
    ]
  ],
  "हाम्रो संस्कृति": [
    [
      "सांस्कृतिक परिचय र सहभागिता",
      [
        "स्थानीय भाषा",
        "स्थानीय पोसाक",
        "स्थानीय चाडपर्व",
        "चाडपर्वमा सहभागिता",
        "पारिवारिक पर्व गतिविधिको सूची",
        "सामुदायिक पर्वको रेखाचित्र",
        "पर्वको चित्रमा रङ",
        "राष्ट्रिय चिह्नको महत्त्व"
      ],
      [
        "स्व तथा सहपाठी प्रतिक्रिया",
        "अभिव्यक्ति",
        "लिखित तथा मौखिक अभिव्यक्ति",
        "अभिभावक प्रतिक्रिया",
        "परियोजना",
        "रेटिङ स्केल",
        "रेटिङ स्केल",
        "लिखित तथा मौखिक अभिव्यक्ति"
      ]
    ]
  ],
  "सञ्चार प्रविधि र बजार": [
    [
      "सञ्चारको सुरक्षित प्रयोग",
      [
        "सार्वजनिक सूचना र सङ्केत पढ्ने",
        "सार्वजनिक सङ्केत पालना",
        "सिकाइ र सञ्चारमा कम्प्युटर तथा मोबाइलको प्रयोग",
        "डिजिटल दुरुपयोगका हानि"
      ],
      [
        "रुजु सूची",
        "स्व तथा सहपाठी प्रतिक्रिया",
        "रुजु सूची",
        "अभिभावक प्रतिक्रिया"
      ]
    ],
    [
      "स्थानीय उत्पादन र बचत",
      [
        "पालिकाका उत्पादन चिन्ने",
        "स्थानीय उत्पादन उपयोग",
        "मितव्ययी खर्च",
        "पैसा बचत"
      ],
      [
        "प्रश्नोत्तर",
        "स्व तथा सहपाठी प्रतिक्रिया",
        "अभिभावक प्रतिक्रिया",
        "स्व प्रतिक्रिया"
      ]
    ]
  ],
  "हाम्रो वरपरको संसार": [
    [
      "मौसम सचेतना",
      [
        "मौसमका विशेषता",
        "मानव जीवनमा मौसमको असर",
        "प्रतिकूल मौसमको सावधानी",
        "दिन र रातको कारण"
      ],
      [
        "परियोजना",
        "प्रश्नोत्तर",
        "स्व प्रतिक्रिया",
        "अभिव्यक्ति"
      ]
    ],
    [
      "स्थानीय भूगोल",
      [
        "माटोमा हावा, जैविक पदार्थ र पानी",
        "वडाको प्राकृतिक स्वरूप",
        "वडाको सामाजिक रहनसहन",
        "वडाको नक्सा",
        "नक्सामा महत्त्वपूर्ण स्थल",
        "पृथ्वीको आकार र भित्री तह",
        "वर्गाकार कागजबाट चराको ओरिगामी बनाउने",
        "वर्गाकार कागजबाट सजावटका वस्तु बनाउने"
      ],
      [
        "रुजु सूची",
        "परियोजना",
        "प्रश्नोत्तर",
        "काम अवलोकन",
        "काम अवलोकन",
        "प्रश्नोत्तर",
        "सामग्री अवलोकन",
        "सामग्री अवलोकन"
      ]
    ],
    [
      "गतिशील हावा र पानी",
      [
        "दैनिक जीवनमा गतिशील पानीको शक्ति प्रयोगको व्याख्या र प्रदर्शन",
        "दैनिक जीवनमा गतिशील हावाको शक्ति प्रयोगको व्याख्या र प्रदर्शन",
        "पानी संरक्षण",
        "स्वतन्त्र चित्र र रङ"
      ],
      [
        "प्रश्नोत्तर र अवलोकन",
        "प्रश्नोत्तर र अवलोकन",
        "अभिभावक प्रतिक्रिया र अवलोकन",
        "अवलोकन"
      ]
    ]
  ]
}};
// All 27 remaining source forms reviewed against the original 2076 guide PDF
// pp.131–149 on 2026-11-27. Approved for entry using source-aligned working
// Nepali wording, not a verbatim transcription or official CDC certification.
// The original PDF remains the authority. Existing 3 Class 1 IDs unchanged.
const cdcSeroGuideApproved=new Set(["1:हाम्रो विद्यालय","1:हाम्रा वरपरका जीवजन्तु","1:हाम्रो वातावरण","1:मेरो सिर्जना","1:हाम्रो संस्कृति","1:सञ्चार प्रविधि र बजार","1:हाम्रो वरपरको संसार","2:म र मेरो परिवार","2:मेरो दैनिक जीवन","2:हाम्रो समुदाय","2:हाम्रो विद्यालय","2:हाम्रा वरपरका जीवजन्तु","2:हाम्रो वातावरण","2:मेरो सिर्जना","2:हाम्रो संस्कृति","2:सञ्चार प्रविधि र बजार","2:हाम्रो वरपरको संसार","3:म र मेरो परिवार","3:मेरो दैनिक जीवन","3:हाम्रो समुदाय","3:हाम्रो विद्यालय","3:हाम्रा वरपरका जीवजन्तु","3:हाम्रो वातावरण","3:मेरो सिर्जना","3:हाम्रो संस्कृति","3:सञ्चार प्रविधि र बजार","3:हाम्रो वरपरको संसार"]);
// Class 1 seven remaining themes (pp. 131–134), all Class 2 themes
// (pp. 135–141), and all Class 3 themes (pp. 142–149): visually checked
// 2026-11-25 for indicator order, tools and block layout. Working text is
// still paraphrased. This is NOT exact wording approval.
const cdcSeroGuideStructureChecked=new Set(["1:हाम्रो विद्यालय","1:हाम्रा वरपरका जीवजन्तु","1:हाम्रो वातावरण","1:मेरो सिर्जना","1:हाम्रो संस्कृति","1:सञ्चार प्रविधि र बजार","1:हाम्रो वरपरको संसार","2:म र मेरो परिवार","2:मेरो दैनिक जीवन","2:हाम्रो समुदाय","2:हाम्रो विद्यालय","2:हाम्रा वरपरका जीवजन्तु","2:हाम्रो वातावरण","2:मेरो सिर्जना","2:हाम्रो संस्कृति","2:सञ्चार प्रविधि र बजार","2:हाम्रो वरपरको संसार","3:म र मेरो परिवार","3:मेरो दैनिक जीवन","3:हाम्रो समुदाय","3:हाम्रो विद्यालय","3:हाम्रा वरपरका जीवजन्तु","3:हाम्रो वातावरण","3:मेरो सिर्जना","3:हाम्रो संस्कृति","3:सञ्चार प्रविधि र बजार","3:हाम्रो वरपरको संसार"]);
// Printed main-outcome numbers, not database IDs. PDF pp.135–149.
// Class 2 has a duplicated printed 5 and no printed 6.
const cdcSeroGuidePrintedNumbers={
 '1':[[1,2,3,4,5],[6,7,8,9],[10,11,12],[13,14],[15,16],[17,18],[19,20],[21],[22,23],[24,25]],
 '2':[[1,2,3,4,5,5],[7,8,9,10],[11,12,13],[14,15,16],[17,18],[19,20],[21,22],[23],[24,25],[26,27,28]],
 '3':[[1,2,3,4],[5,6,7],[8,9,10],[11,12,13],[14],[15,16],[17,18],[19],[20,21],[22,23,24]]
};
function cdcSeroGuidePrintedNumber(grade,unit,i){
 const themeIndex=cdcSeroferoUnits.findIndex(([name])=>name===unit);
 return cdcSeroGuidePrintedNumbers[grade]?.[themeIndex]?.[i]??i+1;
}
function cdcSeroGuideEntryForm(grade,unit,year){
  if(year!=='2083'||!cdcSeroGuideApproved.has(grade+':'+unit))return null;
  const catalogue=cdcSeroferoGuideCounts[grade],source=catalogue?.[unit],wording=cdcSeroGuideWorkingText[grade]?.[unit];
  if(!source||!Array.isArray(wording)||wording.length!==source.groups.length)return null;
  let start=1;
  for(const [name] of cdcSeroferoUnits){
    if(name===unit)break;
    const prior=catalogue[name];if(!prior)return null;
    start+=prior.groups.reduce((n,v)=>n+v/4,0);
  }
  const groups=[],mainRows=[];
  for(const [i,count] of source.groups.entries()){
    const g=wording[i];
    if(!Number.isInteger(count)||count<=0||count%4||!g||g[1].length!==count||g[2].length!==count)return null;
    for(let j=0;j<count;j+=4){
      groups.push([g[0],g[1].slice(j,j+4),g[2].slice(j,j+4)]);
      mainRows.push({first:j===0,index:cdcSeroGuidePrintedNumber(grade,unit,i),span:count,offset:j});
    }
  }
  return {page:source.page,start,groups,mainRows,guideEntry:true};
}
// Existing Grade 1 source forms (2076 guide PDF pp.128–130) already
// accept saved evidence. Report calculations must use their unchanged IDs.
// Additional source-reviewed themes use stable four-indicator block IDs.
function cdcSeroSavedReportForm(grade,unit,year){
  if(String(year)!=='2083')return null;
  const approved=cdcSeroGuideEntryForm(grade,unit,year);
  if(approved)return approved;
  if(String(grade)!=='1')return null;
  const existing=cdcSeroferoReferenceForms[grade]?.[unit],source=cdcSeroferoGuideCounts[grade]?.[unit];
  if(!existing||existing.referenceOnly||!source||existing.page!==source.page)return null;
  const expected=source.groups.reduce((sum,n)=>sum+n,0);
  if(existing.groups.length*4!==expected||existing.groups.some(g=>g[1].length!==4))return null;
  return existing;
}
// User-supplied CDC 2083 guide, Annex 3(a–f), PDF pages 18–148.
// Counts from printed 4 × N denominators; pages are 1-based PDF pages.
// Multi-page forms link to their first page (Class 5 arithmetic 87–88,
// Class 4 matter 111–112). Count checks are not wording certification.
const cdcUpperGuideSource={
 '4:nepali':{pages:Array.from({length:15},(_,i)=>18+i),counts:Array(15).fill(6)},
 '5:nepali':{pages:Array.from({length:15},(_,i)=>33+i),counts:Array(15).fill(6)},
 '4:english':{pages:Array.from({length:16},(_,i)=>48+i),counts:[7,5,4,5,5,4,5,4,4,5,4,4,4,4,5,4]},
 '5:english':{pages:Array.from({length:17},(_,i)=>64+i),counts:[7,6,5,6,4,5,4,4,5,4,5,4,5,5,5,4,5]},
 '4:mathematics':{pages:[81,82,83,84,85],counts:[4,11,10,3,2]},
 '5:mathematics':{pages:[86,87,89,90,91],counts:[5,10,7,4,4]},
 '4:socialstudies':{pages:[92,93,94,95,96,97,98],counts:[4,5,5,3,4,5,6]},
 '5:socialstudies':{pages:[99,100,101,102,103,104,105],counts:[4,5,5,4,3,5,6]},
 '4:science':{pages:[106,107,108,109,110,111,113,114],counts:[5,5,3,6,3,14,8,5]},
 '5:science':{pages:[115,116,117,118,119,120,121,122],counts:[6,6,4,3,3,10,13,4]},
 '4:healthphysicalcreativeart':{pages:Array.from({length:13},(_,i)=>123+i),counts:[5,6,6,10,5,4,10,12,6,7,7,5,3]},
 '5:healthphysicalcreativeart':{pages:Array.from({length:13},(_,i)=>136+i),counts:[5,6,6,10,5,4,10,12,6,7,8,6,3]}
};
function cdcUpperGuidePage(grade,subject,unit,year){
  if(String(year)!=='2083')return null;
  const key=cdcAssessmentSubjectKey(subject),source=cdcUpperGuideSource[grade+':'+key];
  if(!source)return null;
  const i=cdcVerifiedUnits(grade,key).findIndex(([name])=>name===unit);
  return i>=0&&i<source.counts.length?{page:source.pages[i],count:source.counts[i],guide:'45'}:null;
}
// The assessment picker must use the exact form keys, not just curriculum skill labels.
// Keep older catalogue units separately available without changing saved identifiers.
function cdcEntryThemeOptions(grade,subject,year){
  grade=String(grade);
  const key=cdcAssessmentSubjectKey(subject),lower=Number(grade)<=3,revised=Number(year)>=2084;
  const curriculum=new Map(cdcVerifiedUnits(grade,key)),forms=new Map();
  if(lower&&!revised&&key==='mathematics'){
    for(const [id,form] of Object.entries(cdcLegacyMathRubrics).filter(([id])=>id.startsWith(grade+':')).sort((a,b)=>a[1].page-b[1].page))
      forms.set(id.slice(grade.length+1),form.en);
  }else if(lower&&!revised&&key==='nepali'){
    for(const unit of Object.keys(grade==='1'?cdcPrimaryNepaliForms:cdcNepaliThemeForms[grade]||{}))forms.set(unit,'');
  }else if(lower&&!revised&&key==='english'){
    for(const [unit,form] of Object.entries(cdcPrimaryEnglishForms[grade]||{}))forms.set(unit,form.name);
  }else if(lower&&revised&&key==='mathematics'){
    const aliases=new Map([['म र मेरो परिवार','Me and my family'],['मेरो दैनिक जीवन','My daily life'],...revisedMathThemes.filter(([g])=>g===grade).map(([,ne,en])=>[ne,en])]);
    for(const id of Object.keys(cdcRevisedMathForms).filter(k=>k.startsWith(grade+':')))forms.set(id.slice(grade.length+1),aliases.get(id.slice(grade.length+1))||id.slice(grade.length+1));
    return [...forms].map(([unit,en])=>({unit,en,kind:'form'}));
  }else if(lower&&!revised&&key==='serophero'){
    return [...curriculum].map(([unit,en])=>({unit,en,kind:cdcSeroSavedReportForm(grade,unit,year)?'form':cdcSeroferoGuideCounts[grade]?.[unit]||cdcSeroferoReferenceForms[grade]?.[unit]?'review':'manual'}));
  }else if(!lower){
    const catalogue=cdcVerifiedOutcomes[grade+':'+key]||[];
    for(const [unit] of catalogue)if(!forms.has(unit))forms.set(unit,curriculum.get(unit)||(key==='english'?unit:''));
  }
  return [...[...forms].map(([unit,en])=>({unit,en:en||curriculum.get(unit)||'',kind:'form'})),...[...curriculum].filter(([unit])=>!forms.has(unit)).map(([unit,en])=>({unit,en,kind:'manual'}))];
}
function cdcThemeMarkRows(grade,subject,year){
  grade=String(grade);
  const key=cdcAssessmentSubjectKey(subject),lower=Number(grade)<=3,revised=Number(year)>=2084;
  const rows=[],seen=new Set();
  const add=(unit,en,count,status,indicators=null,rawMax=null)=>{
    if(seen.has(unit))return;
    seen.add(unit);
    rows.push({unit,en,count:Number.isInteger(count)&&count>0?count:null,
      fullMark:Number.isInteger(rawMax)&&rawMax>0?rawMax:Number.isInteger(count)&&count>0?count*4:null,indicators,status});
  };
  if(lower&&revised){
    if(key==='mathematics'){
      for(const [id,form] of Object.entries(cdcRevisedMathForms))if(id.startsWith(grade+':')){
        const unit=id.slice(grade.length+1),en=revisedMathThemes.find(([g,n])=>g===grade&&n===unit)?.[2]||'';
        add(unit,en,form.rows.length,'revised');
      }
    }else for(const [unit,en] of cdcVerifiedUnits(grade,key))add(unit,en,null,'pending');
    return rows;
  }
  if(lower&&key==='nepali'){
    const forms=grade==='1'?cdcPrimaryNepaliForms:cdcNepaliThemeForms[grade]||{};
    for(const [unit,form] of Object.entries(forms))add(form.displayTitle||unit,'',form.indices.length,'mapped');
  }else if(lower&&key==='english'){
    for(const [unit,form] of Object.entries(cdcPrimaryEnglishForms[grade]||{}))add(form.name,form.name,form.groups.reduce((a,b)=>a+b,0),'mapped');
  }else if(lower&&key==='mathematics'){
    for(const [id,form] of Object.entries(cdcLegacyMathRubrics))if(id.startsWith(grade+':'))add(id.slice(grade.length+1),form.en,form.rows.length,'mapped');
  }else if(lower&&key==='serophero'){
    for(const [unit,en] of cdcVerifiedUnits(grade,key)){
      const form=cdcSeroferoReferenceForms[grade]?.[unit];
      const sample=grade==='1'?cdcSeroferoCurriculumCounts[unit]:null;
      const guide=cdcSeroferoGuideCounts[grade]?.[unit];
      if(guide){
        const indicators=guide.groups.reduce((sum,n)=>sum+n,0);
        add(unit,'',guide.groups.length,cdcSeroGuideEntryForm(grade,unit,year)?'guideMatched':form&&!form.referenceOnly?'mapped':'guideCounts',indicators,indicators);
      }else if(form)add(unit,'',form.groups.length,form.referenceOnly?'review':'mapped',form.groups.reduce((n,g)=>n+g[1].length,0));
      else if(sample)add(unit,'',sample.groups,'curriculum',sample.indicators);
      else add(unit,'',null,'pending',null);
    }
  }else if(!lower){
    const catalogue=cdcVerifiedOutcomes[grade+':'+key]||[];
    const themes=new Map(cdcVerifiedUnits(grade,key));
    for(const [unit] of catalogue)if(!themes.has(unit))themes.set(unit,key==='english'?unit:'');
    for(const [unit,en] of themes){
      const count=catalogue.filter(([u])=>u===unit).length;
      const guideSource=cdcUpperGuidePage(grade,key,unit,year);
      add(unit,en,count,guideSource&&count===guideSource.count?'guideMatched':count?'mapped':'pending');
    }
  }
  return rows;
}

// Native Office Open XML export. No CDN, external service, macros or formulas.
// The input is the saved-only print DOM, preserving its row/column spans and wording.
function cdcLower2076Grade(percent){
  if(!Number.isFinite(percent)||percent<0||percent>100)return null;
  return percent>=90?'A*':percent>=75?'A':percent>=60?'B':percent>=45?'C':percent>=30?'D':'E';
}
function cdcOfficeExport(doc,format){
  const pages=[...doc.body.querySelectorAll(':scope > .cdc-pupil')];
  if(!pages.length)pages.push(doc.body);
  const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  const declaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
  const types='http://schemas.openxmlformats.org/package/2006/content-types';
  const word='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const sheet='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  function grid(table){
    const occupied=[],rows=[];let width=0;
    for(const [r,tr] of [...table.rows].entries()){
      occupied[r] ||= [];const cells=[];let c=0;
      for(const td of tr.cells){
        while(occupied[r][c])c++;
        const h=Math.min(Math.max(td.rowSpan,1),table.rows.length-r),w=Math.max(td.colSpan,1);
        const item={r,c,h,w,text:td.textContent.trim(),header:td.tagName==='TH'};
        cells.push(item);
        for(let i=r;i<r+h;i++){occupied[i] ||= [];for(let j=c;j<c+w;j++){if(occupied[i][j])throw Error('Overlapping form cells');occupied[i][j]=item;}}
        c+=w;
      }
      width=Math.max(width,occupied[r].length);
      rows.push({cells,header:tr.parentElement.tagName==='THEAD'});
    }
    return {occupied,rows,width};
  }
  const models=pages.map(page=>{
    const table=page.querySelector('table');if(!table||page.querySelector('input,select,button'))throw Error('Saved form required');
    return {table,orientation:page.dataset.pageOrientation||(/@page\s*\{\s*size:A4 portrait/.test(doc.head.textContent)?'portrait':'landscape'),sheetName:page.dataset.sheetName||'',layout:grid(table),before:[...page.children].slice(0,[...page.children].indexOf(table)),after:[...page.children].slice([...page.children].indexOf(table)+1)};
  });
  function weights(m){
    const n=m.layout.width;
    const source=[...m.table.querySelectorAll('colgroup col')].map(c=>parseFloat(c.style.width));
    if(source.length===n&&source.every(v=>v>0))return source;
    if(n===7)return [5,39,12,9,12,9,14];
    if(n===8)return [5,30,12,9,12,9,12,11];
    return Array(n).fill(1);
  }
  function widths(m,total){const w=weights(m),sum=w.reduce((a,b)=>a+b,0);const a=w.map(v=>Math.floor(v/sum*total));a[a.length-1]+=total-a.reduce((x,y)=>x+y,0);return a;}
  const contentTypes=overrides=>declaration+'<Types xmlns="'+types+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+overrides.map(([path,type])=>'<Override PartName="/'+path+'" ContentType="'+type+'"/>').join('')+'</Types>';
  const relationships=items=>declaration+'<Relationships xmlns="'+pkg+'">'+items.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
  const files={};
  if(format==='docx'){
    const nodeText=n=>n.querySelector('p')?[...n.querySelectorAll('p')].map(p=>p.textContent).join(' | '):n.textContent;
    function para(text,heading=false){return '<w:p><w:pPr><w:spacing w:after="40"/>'+(heading?'<w:jc w:val="center"/>':'')+'</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Noto Sans Devanagari"/><w:sz w:val="'+(heading?24:18)+'"/><w:szCs w:val="'+(heading?24:18)+'"/>'+(heading?'<w:b/><w:bCs/>':'')+'</w:rPr><w:t xml:space="preserve">'+xml(text)+'</w:t></w:r></w:p>';}
    const border=['top','left','bottom','right','insideH','insideV'].map(s=>'<w:'+s+' w:val="single" w:sz="4" w:color="222222"/>').join('');
    const section=orientation=>'<w:sectPr><w:type w:val="nextPage"/><w:pgSz w:w="'+(orientation==='portrait'?11906:16838)+'" w:h="'+(orientation==='portrait'?16838:11906)+'" w:orient="'+orientation+'"/><w:pgMar w:top="567" w:right="567" w:bottom="567" w:left="567" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>';
    const body=models.map((m,i)=>{
      const totalWidth=m.orientation==='portrait'?10772:15704,ws=widths(m,totalWidth),g=m.layout;
      let out=i?(models[i-1].orientation===m.orientation?'<w:p><w:r><w:br w:type="page"/></w:r></w:p>':'<w:p><w:pPr>'+section(models[i-1].orientation)+'</w:pPr></w:p>'):'';
      out+=m.before.map(n=>para(nodeText(n),/^H[123]$/.test(n.tagName))).join('');
      out+='<w:tbl><w:tblPr><w:tblW w:w="'+totalWidth+'" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>'+border+'</w:tblBorders><w:tblCellMar><w:top w:w="45" w:type="dxa"/><w:bottom w:w="45" w:type="dxa"/><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+ws.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>';
      for(let r=0;r<g.rows.length;r++){
        out+='<w:tr><w:trPr><w:cantSplit/>'+(g.rows[r].header?'<w:tblHeader/>':'')+'</w:trPr>';
        for(let c=0;c<g.width;){
          const x=g.occupied[r][c],span=x?.w||1;
          const size=ws.slice(c,c+span).reduce((a,b)=>a+b,0);
          out+='<w:tc><w:tcPr><w:tcW w:w="'+size+'" w:type="dxa"/>'+(span>1?'<w:gridSpan w:val="'+span+'"/>':'')+(x?.h>1?(x.r===r?'<w:vMerge w:val="restart"/>':'<w:vMerge/>'):'')+'<w:vAlign w:val="center"/></w:tcPr>'+para(x&&x.r===r?x.text:'',!!x?.header)+'</w:tc>';
          c+=span;
        }
        out+='</w:tr>';
      }
      return out+'</w:tbl>'+m.after.map(n=>para(nodeText(n))).join('');
    }).join('');
    files['word/document.xml']=declaration+'<w:document xmlns:w="'+word+'"><w:body>'+body+section(models.at(-1).orientation)+'</w:body></w:document>';
    files['[Content_Types].xml']=contentTypes([['word/document.xml','application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml']]);
    files['_rels/.rels']=relationships([['rId1','officeDocument','word/document.xml']]);
  }else if(format==='xlsx'){
    const col=n=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
    const names=models.map((m,i)=>m.sheetName?'Report '+(i+1):'Student '+(i+1));
    const overrides=[['xl/workbook.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'],['xl/styles.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml']];
    const links=[['rIdStyles','styles','styles.xml']];
    for(const [i,m] of models.entries()){
      const g=m.layout,ws=widths(m,m.orientation==='portrait'?100:150),merges=[],rows=[];let row=0;
      const cell=(r,c,value,style)=>'<c r="'+col(c)+r+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>';
      function paragraph(n){const value=n.querySelector('p')?[...n.querySelectorAll('p')].map(p=>p.textContent).join(' | '):n.textContent,heading=/^H[123]$/.test(n.tagName);row++;rows.push('<row r="'+row+'" ht="'+Math.min(180,Math.max(heading?30:24,16*Math.ceil(value.length/(m.orientation==='portrait'?85:125))))+'" customHeight="1">'+cell(row,0,value,heading?3:0)+'</row>');if(g.width>1)merges.push('A'+row+':'+col(g.width-1)+row);}
      m.before.forEach(paragraph);const start=row+1;
      for(let r=0;r<g.rows.length;r++){
        row++;let line='',height=20;
        for(let c=0;c<g.width;c++){
          const x=g.occupied[r][c];if(!x){line+=cell(row,c,'',1);continue;}
          const top=x.r===r&&x.c===c;
          line+=cell(row,c,top?x.text:'',x.header?2:1);
          if(top){
            if(x.w>1||x.h>1)merges.push(col(c)+row+':'+col(c+x.w-1)+(row+x.h-1));
            const wide=ws.slice(c,c+x.w).reduce((a,b)=>a+b,0);
            if(x.h===1)height=Math.max(height,Math.min(180,16*Math.ceil(Math.max(1,x.text.length)/(Math.max(wide,5)*0.85))));
          }
        }
        rows.push('<row r="'+row+'" ht="'+height+'" customHeight="1">'+line+'</row>');
      }
      m.after.forEach(paragraph);
      const path='xl/worksheets/sheet'+(i+1)+'.xml';
      files[path]=declaration+'<worksheet xmlns="'+sheet+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews><sheetFormatPr defaultRowHeight="20"/><cols>'+ws.map((w,c)=>'<col min="'+(c+1)+'" max="'+(c+1)+'" width="'+Math.max(5,w)+'" customWidth="1"/>').join('')+'</cols><sheetData>'+rows.join('')+'</sheetData>'+(merges.length?'<mergeCells count="'+merges.length+'">'+merges.map(ref=>'<mergeCell ref="'+ref+'"/>').join('')+'</mergeCells>':'')+'<pageMargins left="0.39" right="0.39" top="0.39" bottom="0.39" header="0" footer="0"/><pageSetup paperSize="9" orientation="'+m.orientation+'" fitToWidth="1" fitToHeight="0"/></worksheet>';
      overrides.push([path,'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml']);links.push(['rId'+(i+1),'worksheet','worksheets/sheet'+(i+1)+'.xml']);
    }
    files['xl/workbook.xml']=declaration+'<workbook xmlns="'+sheet+'" xmlns:r="'+rel+'"><sheets>'+names.map((n,i)=>'<sheet name="'+n+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>';
    const bdr=['left','right','top','bottom'].map(n=>'<'+n+' style="thin"><color rgb="FF222222"/></'+n+'>').join('');
    files['xl/styles.xml']=declaration+'<styleSheet xmlns="'+sheet+'"><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>'+bdr+'<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4">'+[[0,0,'left'],[0,1,'left'],[1,1,'center'],[1,0,'center']].map(([f,b,a])=>'<xf numFmtId="0" fontId="'+f+'" fillId="0" borderId="'+b+'" xfId="0" applyAlignment="1" applyBorder="1" applyFont="1"><alignment horizontal="'+a+'" vertical="center" wrapText="1"/></xf>').join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    files['xl/_rels/workbook.xml.rels']=relationships(links);
    files['_rels/.rels']=relationships([['rId1','officeDocument','xl/workbook.xml']]);
    files['[Content_Types].xml']=contentTypes(overrides);
  }else throw Error('Unsupported format');
  // ZIP stored entries with CRC-32, local/central directories and UTF-8 names.
  const encoder=new TextEncoder(),local=[],central=[];let offset=0,total=0;
  const crc=bytes=>{let c=0xffffffff;for(const b of bytes){c^=b;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
  for(const [name,content] of Object.entries(files)){
    const n=encoder.encode(name),data=encoder.encode(content),check=crc(data);
    const lh=new Uint8Array(30+n.length),l=new DataView(lh.buffer);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(12,33,true);l.setUint32(14,check,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,n.length,true);lh.set(n,30);
    const ch=new Uint8Array(46+n.length),c=new DataView(ch.buffer);
    c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);c.setUint16(14,33,true);c.setUint32(16,check,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,n.length,true);c.setUint32(42,offset,true);ch.set(n,46);
    local.push(lh,data);central.push(ch);offset+=lh.length+data.length;total+=ch.length;
  }
  if(central.length>65535||offset+total>0xffffffff)throw Error('Export size exceeds ZIP limit');
  const end=new Uint8Array(22),e=new DataView(end.buffer);
  e.setUint32(0,0x06054b50,true);e.setUint16(8,central.length,true);e.setUint16(10,central.length,true);e.setUint32(12,total,true);e.setUint32(16,offset,true);
  const result=new Uint8Array(offset+total+22);let pos=0;
  for(const bytes of [...local,...central,end]){result.set(bytes,pos);pos+=bytes.length;}
  return result;
}
function cdcDownloadOffice(doc,format,filename){
  const data=cdcOfficeExport(doc,format),mime=format==='docx'?'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const url=URL.createObjectURL(new Blob([data],{type:mime})),a=document.createElement('a');
  a.href=url;a.download=filename+'.'+format;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}

let cdcEmbeddedSequence=0;
function openCdcAssessment(context = null) {
  if (!auth.currentUser) return;
  const embedded=!!context?.embedded;
  if(!embedded)getById('cdcAssessmentDialog')?.remove();
  const dialog = document.createElement(context ? 'section' : 'dialog');
  dialog.id = embedded?'cdcAssessmentEmbedded'+(++cdcEmbeddedSequence):'cdcAssessmentDialog';
  dialog.style.cssText = context ? 'width:100%;min-width:0' : 'width:min(720px,94vw);max-height:90vh;border:1px solid #ccd9ea;border-radius:16px;padding:24px';
  const assessmentStudents = context ? context.students : marksStudents;
  dialog.innerHTML = `<h2 data-cdc="workspaceTitle">मूल्याङ्कन १–५</h2>
    <style>#cdcAssessmentDialog [hidden]{display:none!important}#cdcAssessmentDialog .cdc-more{border:1px solid #ccd9ea;border-radius:8px;margin:8px 0;padding:8px}#cdcAssessmentDialog details>summary{cursor:pointer;font-weight:600}#cdcAssessmentDialog [data-cdc="annexTable"] th,#cdcAssessmentDialog [data-cdc="annexTable"] td{border:1px solid #94a3b8;padding:6px;vertical-align:middle}#cdcAssessmentDialog [data-cdc="annexTable"] th{background:#eef4fa;color:#172b43}#cdcAssessmentDialog [data-cdc="annexTable"] td>.btn.alt:not([data-cdc-grid-edit]):not([data-cdc-grid-cancel]){background:transparent;border:0;color:inherit;text-align:left;white-space:normal;padding:2px}#cdcAssessmentDialog [data-cdc="annexTitle"]{background:#17466e;color:white;padding:10px;text-align:center;border-radius:4px}#cdcAssessmentDialog [data-cdc="annexTable"] input,#cdcAssessmentDialog [data-cdc="annexTable"] select{max-width:100%;box-sizing:border-box}
@media screen {
#cdcAssessmentDialog{max-width:100%;box-sizing:border-box;overflow-wrap:break-word}
#cdcAssessmentDialog .fields,#cdcAssessmentDialog section,#cdcAssessmentDialog details,#cdcAssessmentDialog label{min-width:0;max-width:100%;box-sizing:border-box}
#cdcAssessmentDialog .tablewrap{width:100%;max-width:100%;min-width:0;overflow-x:auto;overscroll-behavior-x:contain}
#cdcAssessmentDialog [data-cdc="annexTable"] th,#cdcAssessmentDialog [data-cdc="annexTable"] td{word-break:normal;overflow-wrap:break-word;line-height:1.5}
#cdcAssessmentDialog [data-cdc="annexTable"] button{white-space:normal;overflow-wrap:break-word}
#cdcAssessmentDialog [data-cdc="annexTable"] [data-cdc-grid-date],#cdcAssessmentDialog [data-cdc="annexTable"] [data-cdc-grid-editor="date"]{min-width:110px}
#cdcAssessmentDialog [data-cdc="localSubjectHelp"]{background:#eef4fa;border:1px solid #b9d5e7;border-radius:8px;padding:10px;margin:10px 0}
}
@media screen and (max-width:700px){
#cdcAssessmentDialog{padding:0}
#cdcAssessmentDialog label{display:block;margin:8px 0}
#cdcAssessmentDialog label>input,#cdcAssessmentDialog label>select,#cdcAssessmentDialog label>textarea{display:block;width:100%;min-width:0;max-width:100%;font-size:16px;min-height:44px;box-sizing:border-box}
#cdcAssessmentDialog [data-cdc="annexTitle"]{font-size:16px;line-height:1.5}
#cdcAssessmentDialog [data-cdc="annexIdentity"]{line-height:1.65;overflow-wrap:anywhere}
#cdcAssessmentDialog [data-cdc="annexTable"]{table-layout:auto}
#cdcAssessmentDialog[data-cdc-subject-key="mathematics"] [data-cdc="annexTable"]{min-width:1000px!important}
#cdcAssessmentDialog [data-cdc="annexTable"] th,#cdcAssessmentDialog [data-cdc="annexTable"] td{padding:8px 6px;font-size:14px}
#cdcAssessmentDialog [data-cdc="annexTable"] input,#cdcAssessmentDialog [data-cdc="annexTable"] select,#cdcAssessmentDialog [data-cdc="annexTable"] textarea{font-size:16px;min-height:44px!important}
#cdcAssessmentDialog button.btn{min-height:44px;max-width:100%;white-space:normal}
#cdcAssessmentDialog [data-cdc="exportFormat"]{width:100%}
#cdcAssessmentDialog [data-cdc="printForm"],#cdcAssessmentDialog [data-cdc="printAll"]{width:100%;margin:4px 0}
}
</style>
    <div class="fields">
      <label>कक्षा <select data-cdc="class"></select></label>
      <label>विषय <select data-cdc="subject"></select></label>
      <label>विद्यार्थी <select data-cdc="student"></select></label>
      <label data-cdc="legacyPeriod">अवधि <select data-cdc="period"><option>First Term</option><option>Second Term</option><option>Final Term</option></select></label><label data-cdc="academicSession" hidden>शैक्षिक सत्र <output data-cdc="sessionYear"></output></label>
    </div>
    <label>विषयक्षेत्र / Theme <select data-cdc="themePick"><option value="">छान्नुहोस्</option></select></label>
    <p data-cdc="accessNotice" role="status" style="font-weight:600;margin:8px 0;padding:10px 12px;border-left:3px solid #17466e;background:#eef4fa;color:#172b43" hidden></p>
    <p data-cdc="workspaceHint" class="hint">विषयक्षेत्र छान्नुहोस्, मिति र अङ्कन भरेर Save गर्नुहोस्।</p>
    <div data-cdc="multiActions" class="toolbar" hidden><button type="button" class="btn" data-cdc="showClassForms">Class Entry</button><button type="button" class="btn alt" data-cdc="showStudentThemes">Student Report</button><button type="button" class="btn alt" data-cdc="showSingleForm">Individual CDC Form</button></div>
    <section data-cdc="themeEntryHelp" class="notice" hidden><p data-cdc="themeEntryMessage" role="status"></p><button type="button" class="btn alt" data-cdc="themeManualOpen">Open Learning Outcomes / Records</button></section>
    <section data-cdc="localSubjectHelp" hidden><strong>Local Subject Assessment</strong><p class="hint" data-cdc="localSubjectMessage"></p><button type="button" class="btn alt" data-cdc="localSubjectOpen">Open Local Assessment</button></section>
    <section data-cdc="annex3" hidden><div class="toolbar"><button type="button" class="btn alt" data-cdc="gridRead" id="cdcGridRead">अभिलेख पढ्नुहोस् / Entry खोल्नुहोस्</button></div><p data-cdc="gridStatus" role="status" aria-live="polite" style="font-weight:600;color:#17466e;overflow-wrap:anywhere"></p><p data-cdc="entryNotice" class="hint" role="status"></p><p class="hint" style="font-size:12px">पूरा तालिका हेर्न दायाँ–बायाँ सार्नुहोस्।</p><h3 data-cdc="annexTitle"></h3><p data-cdc="annexIdentity"></p><p data-cdc="annexUnit"></p><details data-cdc="seroSourcePreview" hidden style="margin:8px 0"><summary style="cursor:pointer;font-weight:600">मूल CDC PDF सँग तुलना गर्नुहोस्</summary><p class="hint">मूल पृष्ठ र तलको डिजिटल फाराम तुलना गर्नुहोस्। PDF नदेखिए नयाँ ट्याबमा खोल्नुहोस्। विद्यार्थीको विवरण PDF सेवामा पठाइँदैन।</p><a data-cdc="seroSourceOpen" target="_blank" rel="noopener noreferrer">मूल पृष्ठ खोल्नुहोस्</a><div data-cdc="seroSourceFrame"></div></details><div class="tablewrap" data-cdc="annexScroll" role="region" aria-label="Assessment table — scroll horizontally" tabindex="0"><table style="border-collapse:collapse;width:100%;min-width:760px" data-cdc="annexTable"><thead data-cdc="annexHead"></thead><tbody data-cdc="annexRows"></tbody><tfoot data-cdc="annexFoot"></tfoot></table></div><p data-cdc="annexStatus" class="hint"></p><p data-cdc="annexSign"></p><label>Export Format <select data-cdc="exportFormat"><option value="pdf">PDF / Print</option><option value="docx">Word (.docx)</option><option value="xlsx">Excel (.xlsx)</option></select></label> <button class="btn alt" id="cdcPrintForm" data-cdc="printForm" type="button" disabled>Export Selected Student</button><button class="btn alt" data-cdc="printAll" type="button" disabled>Export All Students</button><p data-cdc="printStatus" role="status" class="hint"></p><p data-cdc="batchPrintStatus" role="status" aria-live="polite" class="hint"></p></section>
    <details class="cdc-more" data-cdc="extraReference"><summary>CDC निर्देशिका र विषयक्षेत्र विवरण</summary>
    <details data-cdc="themeSummary" style="border:1px solid #b9d5e7;border-radius:8px;padding:12px;margin:10px 0">
      <summary style="cursor:pointer;font-weight:700">Theme, Learning Achievement &amp; Full Marks — Classes 1–5</summary>
      <p>कक्षा र विषय छानेर प्रत्येक थिमका मुख्य सिकाइ उपलब्धि र कच्चा पूर्णाङ्क हेर्नुहोस्। यो विद्यार्थीको प्राप्ताङ्क होइन।</p>
      <div class="fields">
        <label>Class <select data-cdc="summaryClass"></select></label>
        <label>Subject <select data-cdc="summarySubject"></select></label>
      </div>
      <p data-cdc="themeSummaryInfo" role="status"></p>
      <aside data-cdc="seroCurriculumReference" hidden style="padding:8px;border:1px solid #cbd5e1;border-radius:6px">
        <strong>कक्षागत पाठ्यक्रमको छुट्टै सन्दर्भ — हाम्रो सेरोफेरो</strong>
        <p data-cdc="seroCurriculumTotal"></p>
        <a href="https://www.collegenp.com/uploads/pdf/2020/03/syllabus-for-compulsory-subjects-from-grade-one-to-three-2076.pdf#page=34" target="_blank" rel="noopener noreferrer">तालिका १४ — मुद्रित पृष्ठ २७–२८</a>
        <small>यो कक्षागत पाठ्यक्रमको सङ्ख्या हो, थिमगत मूल्याङ्कन फारामको पूर्णाङ्क होइन।</small>
      </aside>
      <div class="tablewrap"><table data-cdc="themeSummaryTable"><thead data-cdc="themeSummaryHead"></thead><tbody data-cdc="themeSummaryRows"></tbody><tfoot data-cdc="themeSummaryFoot"></tfoot></table></div>
      <small>सामान्य फाराममा पूर्णाङ्क = सिकाइ उपलब्धि × ४। हाम्रो सेरोफेरो कक्षा १–३ मा प्रत्येक चार सूचकको छुट्टै अङ्कन हुने भएकाले कच्चा पूर्णाङ्क = सूचक सङ्ख्या। — ले स्रोत पुष्टि वा सूची बाँकी जनाउँछ। थिमगत कच्चा पूर्णाङ्कलाई परीक्षा पूर्णाङ्क नमान्नुहोस्।</small>
      <details data-cdc="themeCoverage" style="margin-top:10px">
        <summary style="cursor:pointer;font-weight:600">All Classes — Theme Coverage</summary>
        <p class="hint">कक्षा १–५ का विषयगत सूची एकै ठाउँमा। उपलब्ध गणना भएका थिम मात्र जोडिएका छन्; यसलाई अन्तिम आधिकारिक पूर्णाङ्क नमान्नुहोस्।</p>
        <div class="tablewrap"><table><thead><tr><th>Class</th><th>Subject</th><th>Themes with counts / Listed themes</th><th>Number of Learning Achievements</th><th>Full Marks</th><th>Source Status</th></tr></thead><tbody data-cdc="themeCoverageRows"></tbody></table></div>
        <p data-cdc="themeCoverageInfo" role="status" class="hint"></p>
      </details>
    </details>
    <section data-cdc="referenceLibrary" aria-label="CDC Assessment Reference PDFs" style="border:1px solid #b9d5e7;border-radius:8px;padding:12px;margin:10px 0">
      <strong>CDC Assessment Reference PDFs</strong>
      <p style="margin:6px 0">मूल फाराम, सिकाइ उपलब्धि र अङ्कन विधि तुलना गर्न दुवै मार्गदर्शन यहाँबाट खोल्नुहोस्।</p>
      <div style="display:flex;flex-wrap:wrap;gap:12px">
        <div style="flex:1 1 230px">
          <strong>Classes 1–3 · 2076</strong>
          <p style="margin:4px 0">विद्यार्थी मूल्याङ्कन मार्गदर्शन २०७६</p>
          <a data-cdc="guidePdf13" class="btn alt" href="https://hemantaparajuli.com.np/wp-content/uploads/2025/08/%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%A5%E0%A5%80-%E0%A4%AE%E0%A5%82%E0%A4%B2%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%99%E0%A5%8D%E2%80%8D%E0%A4%95%E0%A4%A8-%E0%A4%AE%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%97%E0%A4%A6%E0%A4%B0%E0%A5%8D%E0%A4%B6%E0%A4%A8-%E0%A5%A7-%E0%A5%A9.pdf" target="_blank" rel="noopener noreferrer">Open PDF</a>
          <a data-cdc="guideOfficial13" href="https://moecdc.gov.np/content/644/student-assessment-guide-for-basic-level-class/" target="_blank" rel="noopener noreferrer">CDC source</a>
          <a data-cdc="guideCurriculumMirror13" href="https://www.collegenp.com/uploads/pdf/2020/03/syllabus-for-compulsory-subjects-from-grade-one-to-three-2076.pdf#page=145" target="_blank" rel="noopener noreferrer">Curriculum Annex 3(d) — alternate copy</a>
          <a data-cdc="guideCurriculum13" href="https://giwmscdnone.gov.np/media/pdf_upload/Basic%20Level%20%28Grade%201-%203%29%20Curriculum_vtgf727.pdf" target="_blank" rel="noopener noreferrer">Curriculum PDF</a>
        </div>
        <div style="flex:1 1 230px">
          <strong>Classes 4–5 · 2083</strong>
          <p style="margin:4px 0">विद्यार्थी मूल्याङ्कन मार्गदर्शन २०८३</p>
          <a data-cdc="guidePdf45" class="btn alt" href="https://learning.cehrd.gov.np/pluginfile.php/106343/mod_resource/content/1/%E0%A4%86%E0%A4%A7%E0%A4%BE%E0%A4%B0%E0%A4%AD%E0%A5%82%E0%A4%A4%20%E0%A4%A4%E0%A4%B9%20%E0%A4%95%E0%A4%95%E0%A5%8D%E0%A4%B7%E0%A4%BE%20%E0%A5%AA-%E0%A5%AB%20%20%E0%A4%AE%E0%A4%BE%20%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%A5%E0%A5%80%20%E0%A4%AE%E0%A5%82%E0%A4%B2%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%99%E0%A5%8D%E0%A4%95%E0%A4%A8%20%E0%A4%AE%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%97%E0%A4%A6%E0%A4%B0%E0%A5%8D%E0%A4%B6%E0%A4%A8%20%E0%A5%A8%E0%A5%A6%E0%A5%AE%E0%A5%A9.pdf" target="_blank" rel="noopener noreferrer">Open PDF</a>
          <a data-cdc="guideOfficial45" href="https://moecdc.gov.np/content/646/guide-to-student-assessment-in-basic-level/" target="_blank" rel="noopener noreferrer">CDC source</a>
          <a data-cdc="guideMirror45" href="https://nilaram.com.np/site-assets/uploads/2026/07/Students-Evaluation-2083.pdf" target="_blank" rel="noopener noreferrer">Alternate PDF</a>
          <a data-cdc="guideCehrd45" href="https://learning.cehrd.gov.np/mod/resource/view.php?id=1032" target="_blank" rel="noopener noreferrer">Government PDF (149 pages)</a>
          <details><summary>Find source forms</summary><p>स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला — अनुसूची ३ (च)</p>
            <a data-cdc="guideHealth4" href="https://learning.cehrd.gov.np/pluginfile.php/106343/mod_resource/content/1/%E0%A4%86%E0%A4%A7%E0%A4%BE%E0%A4%B0%E0%A4%AD%E0%A5%82%E0%A4%A4%20%E0%A4%A4%E0%A4%B9%20%E0%A4%95%E0%A4%95%E0%A5%8D%E0%A4%B7%E0%A4%BE%20%E0%A5%AA-%E0%A5%AB%20%20%E0%A4%AE%E0%A4%BE%20%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%A5%E0%A5%80%20%E0%A4%AE%E0%A5%82%E0%A4%B2%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%99%E0%A5%8D%E0%A4%95%E0%A4%A8%20%E0%A4%AE%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%97%E0%A4%A6%E0%A4%B0%E0%A5%8D%E0%A4%B6%E0%A4%A8%20%E0%A5%A8%E0%A5%A6%E0%A5%AE%E0%A5%A9.pdf#page=123" target="_blank" rel="noopener noreferrer">Class 4 · PDF page 123</a> ·
            <a data-cdc="guideHealth5" href="https://learning.cehrd.gov.np/pluginfile.php/106343/mod_resource/content/1/%E0%A4%86%E0%A4%A7%E0%A4%BE%E0%A4%B0%E0%A4%AD%E0%A5%82%E0%A4%A4%20%E0%A4%A4%E0%A4%B9%20%E0%A4%95%E0%A4%95%E0%A5%8D%E0%A4%B7%E0%A4%BE%20%E0%A5%AA-%E0%A5%AB%20%20%E0%A4%AE%E0%A4%BE%20%E0%A4%B5%E0%A4%BF%E0%A4%A6%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%A5%E0%A5%80%20%E0%A4%AE%E0%A5%82%E0%A4%B2%E0%A5%8D%E0%A4%AF%E0%A4%BE%E0%A4%99%E0%A5%8D%E0%A4%95%E0%A4%A8%20%E0%A4%AE%E0%A4%BE%E0%A4%B0%E0%A5%8D%E0%A4%97%E0%A4%A6%E0%A4%B0%E0%A5%8D%E0%A4%B6%E0%A4%A8%20%E0%A5%A8%E0%A5%A6%E0%A5%AE%E0%A5%A9.pdf#page=136" target="_blank" rel="noopener noreferrer">Class 5 · PDF page 136</a>
          </details>
        </div>
      </div>
      <small>इन्टरनेट आवश्यक छ। PDF नयाँ ट्याबमा खुल्छ; मूल्याङ्कन फाराम यथावत् रहन्छ।</small>
    </section>
    <p><a data-cdc="guide" target="_blank" rel="noopener">CDC मूल्याङ्कन मार्गदर्शन</a> · <a data-cdc="revisedCurriculumSource" href="https://learning.cehrd.gov.np/mod/resource/view.php?id=1259" target="_blank" rel="noopener" hidden>कक्षा १–३ परिमार्जित पाठ्यक्रम २०८२</a> <a data-cdc="curriculumSource" target="_blank" rel="noopener">एकाइ र सिकाइ उपलब्धिको स्रोत</a></p>
    </details>
    <details class="cdc-more" data-cdc="extraObservations"><summary>व्यक्तिगत अवलोकन र पुराना अभिलेख</summary><details data-cdc="oldDrafts" hidden><summary>पुराना Term का स्थानीय मस्यौदा</summary><p class="hint">यी मस्यौदा यही ब्राउजरमा सुरक्षित छन्। आवश्यक विवरण नयाँ वार्षिक फाराममा मिलाएर भर्नुहोस्। पुराना मस्यौदा स्वतः मेटाइएका वा पुनः सुरक्षित गरिएका छैनन्।</p><div data-cdc="oldDraftRows"></div></details>
    <label>सुरक्षित मूल्याङ्कन <select data-cdc="records"></select></label>
    <p data-cdc="summary" class="hint"></p>
    <details><summary>यस उपलब्धिको विद्यार्थीगत प्रगति</summary>
      <p data-cdc="classProgress" role="status"></p>
      <div class="tablewrap"><table><thead><tr><th>विद्यार्थी</th><th>मस्यौदा</th><th>पछिल्लो मिति</th><th>सिकाइ स्तर</th></tr></thead><tbody data-cdc="progressRows"></tbody></table></div>
    </details>
    <label>विषयक्षेत्र वा एकाइ (नेपाली) <input list="cdcUnitSuggestions" data-cdc="unit" maxlength="180"></label>
    <label data-cdc="outcomePickerLabel">पाठ्यक्रमबाट उपलब्धि छान्नुहोस् <select data-cdc="outcomePicker"></select></label>
    <label>सिकाइ उपलब्धि / Learning outcome <input list="cdcTopicSuggestions" data-cdc="topic" maxlength="180" placeholder="मार्गदर्शनबाट मूल्याङ्कन गर्ने उपलब्धि लेख्नुहोस्"></label>
    <label>एकाइको अंग्रेजी नाम / Unit in English <input list="cdcUnitSuggestions" data-cdc="unitEn" maxlength="180"></label>
    <label>सिकाइ उपलब्धिको अर्को भाषा / Alternate language <input data-cdc="topicAlt" maxlength="180" placeholder="नेपाली वा English शीर्षक"></label>
    <datalist id="cdcTopicSuggestions"></datalist>
    <datalist id="cdcUnitSuggestions"></datalist>
    <p data-cdc="unitCoverage" class="hint"></p>
    </details>
    <details class="cdc-more" data-cdc="subjectSummaryPanel" hidden><summary>समष्टिगत सिकाइ उपलब्धि मूल्याङ्कन अभिलेख / Subject Summary</summary>
      <h3 data-cdc="subjectSummaryTitle"></h3><p data-cdc="subjectSummaryIdentity"></p>
      <button type="button" class="btn alt" data-cdc="readSubjectSummary">अभिलेख पढ्नुहोस्</button>
      <label>Export Format <select data-cdc="reportFormat"><option value="pdf">PDF / Print</option><option value="docx">Word (.docx)</option><option value="xlsx">Excel (.xlsx)</option></select></label> <button type="button" class="btn alt" data-cdc="printSubjectSummary" disabled>Export Report</button>
      <p data-cdc="subjectSummaryStatus" role="status" class="hint"></p>
      <div class="tablewrap"><table data-cdc="subjectSummaryTable" style="border-collapse:collapse;width:100%;min-width:720px"><thead data-cdc="subjectSummaryHead"></thead><tbody data-cdc="subjectSummaryRows"></tbody><tfoot data-cdc="subjectSummaryFoot"></tfoot></table></div>
      <p data-cdc="subjectSummarySign"></p>
    </details>
    <details class="cdc-more" data-cdc="portfolioPanel" hidden><summary>Student Portfolio / विद्यार्थी पोर्टफोलियो</summary><p class="hint">छानिएको विद्यार्थीको अनुमति प्राप्त विषयगत समष्टिगत अभिलेख र उपलब्ध वार्षिक प्रतिवेदन। प्रत्येक विषयको मूल फाराम मुख्य मूल्याङ्कनमा हेर्न सकिन्छ।</p><div class="toolbar"><button type="button" class="btn alt" data-cdc="portfolioRead">View Portfolio</button><label>Export Format <select data-cdc="portfolioFormat"><option value="pdf">PDF / Print</option><option value="docx">Word (.docx)</option><option value="xlsx">Excel (.xlsx)</option></select></label><button type="button" class="btn alt" data-cdc="portfolioExport" disabled>Download Portfolio</button></div><p data-cdc="portfolioStatus" role="status" aria-live="polite" class="hint"></p><div data-cdc="portfolioPreview" class="tablewrap"></div></details>
    <details class="cdc-more" data-cdc="extraReports"><summary>वार्षिक प्रगति प्रतिवेदन</summary>
    <section data-cdc="annualProgress" hidden class="panel"><h3 data-cdc="annualTitle">प्रगति प्रतिवेदन / Annual Progress</h3><p data-cdc="progressIdentity"></p><button type="button" class="btn alt" id="cdcReadProgress" data-cdc="readProgress">View Annual Progress</button> <label>Export Format <select data-cdc="annualFormat"><option value="pdf">PDF / Print</option><option value="docx">Word (.docx)</option><option value="xlsx">Excel (.xlsx)</option></select></label> <button type="button" class="btn alt" id="cdcPrintProgress" data-cdc="printProgress" disabled>Export Report</button><p data-cdc="annualStatus" role="status" class="hint"></p><div class="tablewrap"><table><thead><tr data-cdc="annualHead"><th>क्र. सं.</th><th>विषय</th><th>पाठ्यघण्टा</th><th>सिकाइ उपलब्धि सङ्ख्या</th><th>समग्र उपलब्धिस्तर</th><th>कैफियत</th></tr></thead><tbody data-cdc="annualRows"></tbody></table></div><p data-cdc="annualAttendance" class="hint">उपस्थिति: अभिलेख लोड गर्नुहोस्।</p><p class="hint">विद्यालय सञ्चालन दिन विद्यालयको प्रमाणित पात्रोबाट पुष्टि गर्नुपर्छ। यो समीक्षा प्रति हो।</p><p>कक्षा शिक्षक __________　 प्रधानाध्यापक __________　 मिति __________</p></section>
    </details>
    <details class="cdc-more" data-cdc="extraManual"><summary>थप अवलोकन / मस्यौदा</summary>
    <details data-cdc="catalogPanel"><summary>द्विभाषिक उपलब्धि सूची थप्नुहोस्</summary>
      <p class="hint">स्रोतबाट पुष्टि गरेका चार स्तम्भ Excel बाट प्रतिलिपि गर्नुहोस्। क्रम: नेपाली एकाइ, English unit, नेपाली उपलब्धि, English outcome। शीर्षक पङ्क्ति छोड्नुहोस्।</p>
      <textarea data-cdc="catalogText" aria-label="द्विभाषिक उपलब्धि सूची" rows="4" maxlength="1100000" style="width:100%"></textarea>
      <label>स्रोत शीर्षक वा URL <input data-cdc="catalogSource" maxlength="600"></label>
      <button type="button" class="btn alt" data-cdc="catalogSave">जाँचेर सूची जोड्नुहोस्</button>
      <p data-cdc="catalogStatus" role="status"></p>
    </details>
    <label>मूल्याङ्कन मिति (वि.सं.) <input data-cdc="date" inputmode="numeric" maxlength="10" placeholder="YYYY-MM-DD"></label>
    <button class="btn alt" data-cdc="today" type="button">आजको मिति</button>
    <details><summary>यस उपलब्धिका पहिलेका अवलोकन</summary><div class="tablewrap"><table><thead><tr><th>मिति (वि.सं.)</th><th>मूल्याङ्कन साधन</th><th>उपलब्धिस्तर</th><th>सिकाइ प्रमाण</th><th>सुधारात्मक सहयोग</th></tr></thead><tbody data-cdc="history"></tbody></table></div></details>
    <label data-cdc="stageRow" hidden>मूल्याङ्कन चरण / Assessment stage <select data-cdc="stage"><option value="">छान्नुहोस् / Select</option><option value="regular">नियमित / Regular</option><option value="support">थप सहयोगपछि / After support</option></select></label>
    <label data-cdc="levelRow">सिकाइ स्तर <select data-cdc="level"><option value="">छान्नुहोस्</option><option>1</option><option>2</option><option>3</option><option>4</option></select></label>
    <label>मूल्याङ्कन साधन <input data-cdc="method" list="cdcMethodSuggestions" maxlength="180" placeholder="प्रयोग गरेको साधन लेख्नुहोस्"></label>
    <datalist id="cdcMethodSuggestions"><option>रुजुसूची</option><option>रुब्रिक्स</option><option>श्रेणीमापन</option><option>मौखिक प्रश्न</option><option>अवलोकन फाराम</option></datalist>
    <label>देखिएको सिकाइ र प्रमाण <textarea data-cdc="evidence" rows="3" maxlength="500" style="width:100%"></textarea></label>
    <label>पृष्ठपोषण र थप सहयोग <textarea data-cdc="feedback" rows="3" maxlength="500" style="width:100%"></textarea></label>
    </details>
    <details class="cdc-more" data-cdc="extraRecords"><summary>विद्यालयको मूल्याङ्कन अभिलेख</summary>
    <section>
      <h3>विद्यालयको मूल्याङ्कन अभिलेख</h3>
      <button class="btn alt" data-cdc="readSchool" id="cdcReadSchool" type="button">अभिलेख हेर्नुहोस्</button>
      <p data-cdc="schoolStatus" role="status"></p>
      <div class="tablewrap"><table><thead><tr><th>एकाइ / Unit</th><th>सिकाइ उपलब्धि / Learning outcome</th><th>मिति (वि.सं.)</th><th>मूल्याङ्कन साधन</th><th>सिकाइ स्तर</th><th>सिकाइ प्रमाण</th><th>सुधारात्मक सहयोग</th></tr></thead><tbody data-cdc="schoolRows"></tbody></table></div>
    </section>
    </details>
    <p data-cdc="status" role="status"></p>
    <details class="cdc-more" data-cdc="extraActions"><summary>मस्यौदा सुरक्षित गर्ने / थप अवलोकन</summary>
    <div class="toolbar"><button class="btn" data-cdc="save" type="button">मस्यौदा राख्नुहोस्</button><button class="btn" data-cdc="saveSchool" type="button">मस्यौदा विद्यालयमा सुरक्षित गर्नुहोस्</button><button class="btn alt" data-cdc="new" type="button">थप अवलोकन</button></div></details><div class="toolbar"><button class="btn alt" data-cdc="next" id="cdcNextStudent" type="button">अर्को विद्यार्थी</button><button class="btn alt" data-cdc="close" type="button">बन्द गर्नुहोस्</button></div>`;
  // Each embedded form has its own original renderer, state and event handlers.
  // Namespace DOM IDs and list references; never clone live input handlers.
  const ownId=id=>embedded?dialog.id+'-'+id:id;
  if(embedded){
    for(const node of dialog.querySelectorAll('[id]'))node.id=ownId(node.id);
    for(const node of dialog.querySelectorAll('[list]'))node.setAttribute('list',ownId(node.getAttribute('list')));
    for(const style of dialog.querySelectorAll('style'))style.textContent=style.textContent.replaceAll('#cdcAssessmentDialog','#'+dialog.id);
  }
  const field = name => dialog.querySelector('[data-cdc="'+name+'"]');
  const owner = auth.currentUser.uid;
  const year = String(currentSchoolSettings.academicYear || '2083');
  // Standalone primary assessment follows the academic year, not examination terms.
  if(context){
    field('legacyPeriod').hidden=true;field('legacyPeriod').style.setProperty('display','none','important');
    field('period').replaceChildren(new Option('Annual','Annual'));
    field('academicSession').hidden=false;field('sessionYear').textContent=year;
  }
  // Keep a compatibility field on new records. Annual reads include prior term evidence.
  const assessmentReadScope=selection=>{
    const {period,...annual}=selection;
    return context?annual:selection;
  };
  const readOnly = !!context?.reportOnly || !!context?.embeddedReadOnly || roleHas('viewer') || (!isAdmin() && !roleHas('subject_teacher'));
  const assessmentRole = async () => isAdmin() ? {active:true,roles:['admin']} : (await getDocFromServer(doc(db,'user_roles',owner))).data();
  if(context){
    field('workspaceTitle').hidden=true;
    const notice=field('accessNotice');
    notice.hidden=!readOnly;
    notice.textContent=context.reportOnly?'यो रिपोर्ट हेर्न र Export गर्न मात्र हो। मिति वा अङ्कन प्रविष्टि Manage Exam → Assessment (Class 1–5) बाट गर्नुहोस्।':'यो खाता हेर्न मात्र मिल्छ। मूल्याङ्कन भर्न Admin वा सम्बन्धित विषय शिक्षकको खाताबाट प्रवेश गर्नुहोस्।';
    if(readOnly)field('workspaceHint').textContent='विद्यार्थी र विषयक्षेत्र छान्नुहोस्। सुरक्षित अभिलेख हेर्न सकिन्छ।';
    const extra=document.createElement('details');extra.className='cdc-more';extra.dataset.cdc='moreOptions';
    const heading=document.createElement('summary');heading.textContent='थप विकल्प / More';extra.append(heading);
    const summary=field('subjectSummaryPanel'),report=field('extraReports'),annex=field('annex3');
    summary.querySelector('summary').textContent='समष्टिगत अभिलेख / Subject Summary';
    report.querySelector('summary').textContent='वार्षिक प्रगति प्रतिवेदन';
    const portfolio=field('portfolioPanel');portfolio.hidden=false;
    annex.after(summary,report,portfolio,extra);
    for(const name of ['extraReference','extraObservations','extraManual','extraRecords','extraActions'])extra.append(field(name));
    if(readOnly)for(const name of ['extraManual','extraActions'])field(name).hidden=true;
    field('next').textContent='अर्को विद्यार्थी →';
    field('student').parentElement.append(field('next'));
    field('next').style.cssText='margin-left:8px;padding:5px 10px;min-height:32px';
  }
  const openManualAssessment=()=>{
    if(context)field('moreOptions').open=true;
    field('extraObservations').open=true;
    if(!readOnly){field('extraManual').open=true;field('extraActions').open=true;}
    field('extraRecords').open=true;
  };
  field('localSubjectOpen').onclick=()=>{if(!field('localSubjectHelp').hidden)openManualAssessment();};
  field('themeManualOpen').onclick=()=>{if(!field('themeEntryHelp').hidden)openManualAssessment();};
  const options = (name, values) => field(name).replaceChildren(...values.map(([value,label])=>new Option(label,value)));
  const storagePrefix = 'smss-cdc-draft:';
  const scope = () => [owner,year,...['class','subject','student','period'].map(name=>field(name).value.trim())];
  const catalogKey = () => 'smss-cdc-catalog:' + JSON.stringify([owner,year,field('class').value,cdcAssessmentSubjectKey(field('subject').value)]);
  const getCatalog = () => {
    try { return JSON.parse(localStorage.getItem(catalogKey()) || '{}').rows || []; }
    catch { return []; }
  };
  const studentScope = (studentId=field('student').value) => {
    const parts=scope();
    parts[4]=studentId;
    return parts;
  };
  const normalizeTitle = cdcNormalizeTitle;
  const subjectLanguage = subject => {
    const key = cdcAssessmentSubjectKey(subject);
    if(key==='english') return 'en';
    return ['nepali','serophero','socialstudies'].includes(key) ? 'ne' : 'both';
  };
  const language = () => subjectLanguage(field('subject').value);
  const localized = (ne,en) => language()==='both' ? [...new Set([ne,en].filter(Boolean))].join(' / ')
    : language()==='en' ? en||ne : ne||en;
  // The language-subject Annex 3 grid uses explicit assessment stages.
  // Older observations lack a stage and must not be silently classified.
  let annexObservations=[];
  let annexReadSelection=null;
  let seroRecords=[],seroReadKey=null,seroReadSequence=0;
  const seroRetry=new Map();
  const seroScopeKey=()=>JSON.stringify([schoolSelection(),field('unit').value]);
  const seroLatest=(outcomeId,stage)=>seroRecords.find(o=>o.outcomeId===outcomeId&&o.stage===stage);
  let inlinePending=false;
  const inlineRetry=new Map();
  // Revised curriculum (2082), printed p.3: implementation starts academic year 2084.
  const revisedPrimaryYear=/^\d{4}$/.test(year)&&Number(year)>=2084;
  const primaryRevisedForm=()=>revisedPrimaryYear&&cdcAssessmentSubjectKey(field('subject').value)==='mathematics'?cdcRevisedMathForms[field('class').value+':'+field('unit').value]:null;
  const primaryLegacyForm=()=>context&&!revisedPrimaryYear&&cdcAssessmentSubjectKey(field('subject').value)==='mathematics'?cdcLegacyMathRubrics[field('class').value+':'+field('unit').value]:null;
  const primaryNepaliForm=()=>context&&!revisedPrimaryYear&&cdcAssessmentSubjectKey(field('subject').value)==='nepali'?(field('class').value==='1'?cdcPrimaryNepaliForms[field('unit').value]:cdcNepaliThemeForms[field('class').value]?.[field('unit').value]||null):null;
  const primaryEnglishForm=()=>context&&!revisedPrimaryYear&&cdcAssessmentSubjectKey(field('subject').value)==='english'?(cdcPrimaryEnglishForms[field('class').value]?.[field('unit').value]||null):null;
  const primarySeroferoReference=()=>{
    if(!context||revisedPrimaryYear||cdcAssessmentSubjectKey(field('subject').value)!=='serophero')return null;
    const grade=field('class').value,unit=field('unit').value;
    const existing=cdcSeroferoReferenceForms[grade]?.[unit];
    // Preserve previously enabled Class 1 IDs; replace curriculum-only preview
    // with the original assessment guide without migrating any records.
    return cdcSeroGuideEntryForm(grade,unit,year)||(existing?.referenceOnly&&cdcSeroferoGuideCounts[grade]?.[unit]?null:existing);
  };
  const primarySeroGuideReview=()=>context&&!revisedPrimaryYear&&cdcAssessmentSubjectKey(field('subject').value)==='serophero'&&!primarySeroferoReference()?cdcSeroferoGuideCounts[field('class').value]?.[field('unit').value]:null;
  const isPrimaryRubric=()=>!!primaryRevisedForm()||!!primaryLegacyForm();
  const hasAnnexGrid=()=>!!context&&(!!primaryEnglishForm()||!!primaryNepaliForm()?.editable||isPrimaryRubric()||(Number(field('class').value)>=4&&['nepali','english','mathematics','socialstudies','science','healthphysicalcreativeart'].includes(cdcAssessmentSubjectKey(field('subject').value))));
  // Enter a single stage in the official date/rating columns. Never overwrite a
  // previous observation. Require an authoritative read before enabling entry.
  const appendAnnexCells=(row,unit,title,alt,regular,support,toolsMode=false)=>{
    const effective=support||regular;
    const selection=schoolSelection(),selectionKey=JSON.stringify(selection);
    const editable=!readOnly&&selection&&annexReadSelection===selectionKey;
    const stages=[];
    for(const [stage,previous] of [['regular',regular],['support',support]]){
      const dateCell=row.insertCell(),ratingCell=row.insertCell();
      dateCell.textContent=previous?.date??'';ratingCell.textContent=previous?.level??'';
      // Always expose the actual date and rating fields to teachers, even if
      // the server read is pending. A failed read never enables a write.
      if(readOnly)continue;
      const datePreview=document.createElement('input');datePreview.type='text';datePreview.inputMode='numeric';datePreview.maxLength=10;datePreview.placeholder=language()==='en'?'YYYY-MM-DD':'मिति (साल-महिना-दिन)';
      datePreview.value=previous?.date||'';datePreview.dataset.cdcGridDate=stage;datePreview.disabled=!editable;datePreview.setAttribute('aria-label',(stage==='regular'?'Regular':'After support')+' date (B.S.)');datePreview.style.cssText='display:block;width:118px;min-height:38px;padding:5px;border:1px solid #64748b;border-radius:5px;background:#fff;color:#172b43';
      const ratingPreview=document.createElement('select');ratingPreview.dataset.cdcGridRating=stage;ratingPreview.disabled=!editable;ratingPreview.setAttribute('aria-label',(stage==='regular'?'Regular':'After support')+' rating');ratingPreview.style.cssText='display:block;min-width:82px;min-height:38px;padding:5px;border:1px solid #64748b;border-radius:5px;background:#fff;color:#172b43';
      ratingPreview.append(new Option(language()==='en'?'Rating':'अङ्कन',''),...[1,2,3,4].map(n=>new Option(String(n),String(n))));ratingPreview.value=previous?String(previous.level):'';
      dateCell.append(datePreview);ratingCell.append(ratingPreview);
      if(!editable)continue;
      const button=document.createElement('button');button.type='button';button.className='btn alt';button.dataset.cdcGridEdit=stage;
      button.style.cssText='display:block;margin:3px auto;padding:6px 8px;white-space:normal;min-height:34px';button.textContent=language()==='en'?(previous?'Reassess':'Date / Rating'):(previous?'पुनः अङ्कन':'मिति / अङ्कन');
      button.setAttribute('aria-label',(stage==='regular'?'Regular: ':'After support: ')+button.textContent);
      dateCell.tabIndex=0;dateCell.setAttribute('role','button');dateCell.setAttribute('aria-label',language()==='en'?'Enter date':'मिति भर्नुहोस्');
      dateCell.style.cursor='pointer';dateCell.style.background='#f0f6ff';
      dateCell.title=language()==='en'?'Enter date':'मिति भर्नुहोस्';
      ratingCell.append(button);stages.push({stage,previous,dateCell,ratingCell,button,datePreview,ratingPreview});
    }
    const remarksCell=row.insertCell();remarksCell.textContent=toolsMode?[...new Set([regular?.method,support?.method].filter(Boolean))].join(' / '):(effective?.feedback??'');
    for(const {stage,previous,dateCell,ratingCell,button,datePreview,ratingPreview} of stages){
      button.onclick=()=>{
        if(inlinePending||!canShow()||selectionKey!==JSON.stringify(schoolSelection()))return;
        // Single active editor: preserve the rest of the saved table.
        const active=dialog.querySelector('[data-cdc-grid-editor]');
        if(active){field('gridStatus').textContent='पहिले खुला मूल्याङ्कन Save वा Cancel गर्नुहोस्।';return;}
        field('printForm').disabled=true;
        const date=document.createElement('input');date.type='text';date.inputMode='numeric';date.maxLength=10;date.value=today();date.placeholder='YYYY-MM-DD';date.setAttribute('aria-label','Assessment date (B.S.)');date.style.width='110px';date.dataset.cdcGridEditor='date';
        const level=document.createElement('select');level.setAttribute('aria-label','Achievement rating');level.style.minWidth='60px';level.dataset.cdcGridEditor='level';level.append(new Option('—',''),...[1,2,3,4].map(n=>new Option(String(n),String(n))));
        const remarks=document.createElement('textarea');remarks.rows=2;remarks.maxLength=toolsMode?180:500;remarks.placeholder=toolsMode?'साधन / Tools':'कैफियत / Remarks';remarks.value=(toolsMode?previous?.method:previous?.feedback)||'';remarks.dataset.cdcGridEditor='remarks';remarks.style.width='100%';
        const save=document.createElement('button');save.type='button';save.className='btn';save.textContent='Save';save.dataset.cdcGridSave=stage;
        const cancel=document.createElement('button');cancel.type='button';cancel.className='btn alt';cancel.textContent='Cancel';cancel.dataset.cdcGridCancel='true';
        dateCell.replaceChildren(date);ratingCell.replaceChildren(level,save,cancel);remarksCell.replaceChildren(remarks);
        const stillHere=()=>canShow()&&selectionKey===JSON.stringify(schoolSelection())&&row.isConnected;
        cancel.onclick=()=>{if(!inlinePending){renderAnnex();field('gridStatus').textContent='';}};
        save.onclick=async()=>{
          if(inlinePending||!stillHere())return;
          const raw=attendanceDigitsToEnglish(date.value).trim();
          const normalized=raw.split('-').map((p,i)=>i?attendancePad(p):p).join('-');
          let valid=false;try{valid=/^\d{4}-\d{1,2}-\d{1,2}$/.test(raw)&&attendanceAdToBs(attendanceBsToAd(normalized))===normalized;}catch{}
          if(!valid||!['1','2','3','4'].includes(level.value)){field('gridStatus').textContent='मान्य मिति र १–४ अङ्क छान्नुहोस्।';return;}
          const payload={...selection,unit,unitEn:field('unitEn').value.trim(),topic:title,topicAlt:alt||'',date:normalized,level:Number(level.value),method:toolsMode?remarks.value.trim():'',evidence:'',feedback:toolsMode?(previous?.feedback||''):remarks.value.trim(),stage,createdBy:owner};
          const retryKey=JSON.stringify(payload);
          const ref=inlineRetry.get(retryKey)||doc(collection(db,'cdc_observations'));
          inlineRetry.set(retryKey,ref);
          inlinePending=true;save.disabled=true;cancel.disabled=true;field('gridStatus').textContent='सुरक्षित गर्दै…';
          try{
            const role=await assessmentRole();
            const student=assessmentStudents.find(s=>s.id===selection.studentId);
            if(!stillHere()||!student||!cdcTeacherAssignment(role,field('class').value,selection.subject,student))throw Error('Assignment unavailable');
            try{await setDoc(ref,{...payload,createdAt:serverTimestamp()});}
            catch(error){const existing=(await getDocFromServer(ref)).data();if(!existing||!Object.entries(payload).every(([k,v])=>existing[k]===v))throw error;}
            inlineRetry.delete(retryKey);
            if(stillHere()){await field('readSchool').onclick();field('gridStatus').textContent=annexReadSelection===selectionKey?'मूल्याङ्कन सुरक्षित भयो।':'सुरक्षित भयो; अभिलेख फेरि Load गर्नुहोस्।';}
          }catch{if(stillHere())field('gridStatus').textContent='सुरक्षित भएको पुष्टि भएन। फेरि प्रयास गर्नुहोस्।';}
          finally{inlinePending=false;if(stillHere()){save.disabled=false;cancel.disabled=false;}}
        };
        date.focus();
        dateCell.removeAttribute('role');dateCell.removeAttribute('tabindex');dateCell.onclick=null;dateCell.onkeydown=null;
        field('gridStatus').textContent=language()==='en'?'Enter the date, choose a rating from 1 to 4, then Save.':'मिति भर्नुहोस्, १–४ अङ्कन छान्नुहोस् र Save थिच्नुहोस्।';
      };
      // Directly focusing a date opens the editable date; choosing a rating
      // transfers that selection to the active editor without a second click.
      datePreview.onfocus=()=>button.click();
      datePreview.onclick=event=>event.stopPropagation();
      ratingPreview.onchange=()=>{const chosen=ratingPreview.value;button.click();const input=ratingCell.querySelector('[data-cdc-grid-editor="level"]');if(input){input.value=chosen;input.focus();}else ratingPreview.value=previous?String(previous.level):'';};
      dateCell.onclick=()=>button.click();
      dateCell.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();button.click();}};
    }
  };
  async function readSeroferoRecords(){
    const selection=schoolSelection(),form=primarySeroferoReference(),unit=field('unit').value;
    if(!selection||!form||form.referenceOnly||year!=='2083'||!canShow()||inlinePending)return;
    const scopeKey=seroScopeKey(),sequence=++seroReadSequence;
    const current=()=>canShow()&&sequence===seroReadSequence&&scopeKey===seroScopeKey();
    seroRecords=[];seroReadKey=null;renderAnnex();
    field('gridRead').disabled=true;
    field('gridStatus').textContent='सूचक अभिलेख पढ्दै…';
    try{
      const result=await getDocsFromServer(query(collection(db,'cdc_serofero_indicators'),...Object.entries({...assessmentReadScope(selection),unit}).map(([k,v])=>where(k,'==',v))));
      if(!current())return;
      seroRecords=result.docs.map(d=>d.data()).filter(o=>Object.entries({...assessmentReadScope(selection),unit}).every(([k,v])=>o[k]===v)&&
        ['regular','support'].includes(o.stage)&&Array.isArray(o.indicators)&&o.indicators.length===4&&o.indicators.every(v=>typeof v==='boolean')&&typeof o.date==='string')
        .sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt?.toMillis()??0)-(a.createdAt?.toMillis()??0));
      seroReadKey=scopeKey;renderAnnex();
      if(field('subjectSummaryPanel').open)await readSubjectSummary();
      field('gridStatus').textContent=seroRecords.length?'सूचक अभिलेख पढियो।':'यस थिममा सूचक अभिलेख छैन।';
    }catch{
      if(current())field('gridStatus').textContent='सूचक अभिलेख पढ्न सकिएन। अनुमति र जडान जाँच्नुहोस्।';
    }finally{if(current())field('gridRead').disabled=false;}
  }
  field('gridRead').onclick=()=>primarySeroGuideReview()?undefined:primarySeroferoReference()?readSeroferoRecords():field('readSchool').onclick();
  // Load a public source page only on explicit user request; never pass
  // student, class roster, marks or other school data in the URL.
  const sourcePreview=field('seroSourcePreview'),sourceFrame=field('seroSourceFrame');
  const syncSeroSourcePreview=form=>{
    const page=form&&!form.referenceOnly?form.page:null;
    const href=page?field(form.guide==='45'?'guidePdf45':'guidePdf13').href.split('#')[0]+'#page='+page:'';
    if(sourcePreview.dataset.sourceUrl!==href){
      sourcePreview.open=false;
      sourceFrame.replaceChildren();
      sourcePreview.dataset.sourceUrl=href;
    }
    sourcePreview.hidden=!href;
    if(href)field('seroSourceOpen').href=href;
    else field('seroSourceOpen').removeAttribute('href');
  };
  sourcePreview.addEventListener('toggle',()=>{
    const href=sourcePreview.dataset.sourceUrl;
    if(sourcePreview.hidden||!sourcePreview.open||!href){sourceFrame.replaceChildren();return;}
    if(sourceFrame.firstChild)return;
    const frame=document.createElement('iframe');
    frame.title='CDC मूल मूल्याङ्कन मार्गदर्शन';
    frame.referrerPolicy='no-referrer';
    frame.style.cssText='display:block;width:100%;height:55vh;border:1px solid #aaa;margin:8px 0';
    frame.src=href;
    sourceFrame.append(frame);
  });
  let batchPrinting=false;
  const renderAnnex=()=>{
    const panel=field('annex3'),enabled=hasAnnexGrid(),en=language()==='en';
    const nepaliForm=primaryNepaliForm(),seroReference=primarySeroferoReference(),seroGuide=primarySeroGuideReview();
    syncSeroSourcePreview(seroReference||seroGuide||cdcUpperGuidePage(field('class').value,field('subject').value,field('unit').value,year));
    field('printAll').hidden=!context||embedded;
    field('printAll').disabled=batchPrinting||!context||!schoolSelection()||!field('unit').value.trim()||!!seroGuide||(!enabled&&(!seroReference||seroReference.referenceOnly))||!!seroReference&&(seroReference.referenceOnly||year!=='2083');
    const pickedUnit=field('unit').value.trim(),entryKind=cdcEntryThemeOptions(field('class').value,field('subject').value,year).find(x=>x.unit===pickedUnit)?.kind;
    const manualOnly=!!pickedUnit&&!enabled&&!nepaliForm&&!seroReference&&!seroGuide;
    const reviewOnly=!!pickedUnit&&(!!seroGuide||!!seroReference?.referenceOnly||!!nepaliForm&&!nepaliForm.editable);
    field('themeEntryHelp').hidden=!context||(!manualOnly&&!reviewOnly)||cdcAssessmentSubjectKey(field('subject').value)===cdcLocalSubject[0];
    field('themeEntryMessage').textContent=reviewOnly?'यस थिमको मूल फाराम समीक्षा गर्न खुल्छ। स्रोत प्रमाणीकरण नभएकाले अङ्कन तथा सुरक्षित गर्ने सुविधा निष्क्रिय छ।':manualOnly?(entryKind==='manual'?'यो पाठ्यक्रमको सामान्य एकाइ हो; यसको छुट्टै CDC मूल्याङ्कन फाराम उपलब्ध छैन। पुराना अभिलेख र सिकाइ उपलब्धि तल हेर्न सकिन्छ।':'यस एकाइको प्रमाणित मूल्याङ्कन फाराम उपलब्ध छैन। तलको बटनबाट सिकाइ उपलब्धि र अभिलेख हेर्न सकिन्छ।'):'';
    field('themeManualOpen').hidden=reviewOnly;
    panel.hidden=!enabled&&!nepaliForm&&!seroReference&&!seroGuide;field('stageRow').hidden=!enabled;field('gridRead').hidden=!!nepaliForm&&!nepaliForm.editable;
    field('printForm').disabled=!enabled||!annexReadSelection||annexReadSelection!==JSON.stringify(schoolSelection())||!field('unit').value.trim();
    field('gridRead').textContent=seroReference?'सूचक अभिलेख पढ्नुहोस् / पुनः पढ्नुहोस्':'अभिलेख पढ्नुहोस् / Entry खोल्नुहोस्';
    field('gridRead').disabled=false;
    field('entryNotice').textContent=readOnly?'यो खाता हेर्न मात्र हो। मिति र अङ्कन भर्न Admin वा तोकिएको विषय शिक्षकको खाताबाट प्रवेश गर्नुहोस्।':!schoolSelection()||!field('unit').value.trim()?'कक्षा, विषय, विद्यार्थी र विषयक्षेत्र छान्नुहोस्।':annexReadSelection===JSON.stringify(schoolSelection())?'तालिकामा मिति वा मिति / अङ्कन बटन थिचेर भर्नुहोस्।':'Entry खोल्नुहोस् थिचेर विद्यालयको अभिलेख पढ्नुहोस्।';
    if(seroGuide){field('gridRead').hidden=true;field('printForm').disabled=true;renderSeroGuideReview(seroGuide);return;}
    if(seroReference){field('gridRead').hidden=!!seroReference.referenceOnly||year!=='2083';field('printForm').disabled=!!seroReference.referenceOnly||year!=='2083'||!schoolSelection()||seroReadKey!==seroScopeKey()||inlinePending;renderSeroferoReference(seroReference);return;}
    if(nepaliForm){renderPrimaryNepaliForm(nepaliForm);return;}
    if(!enabled)return;
    if(primaryEnglishForm()){renderPrimaryEnglish(primaryEnglishForm());return;}
    if(primaryLegacyForm()){renderPrimaryLegacy();return;}
    if(primaryRevisedForm()){renderPrimaryRevised();return;}
    const selection=field('student').selectedOptions[0];
    const st=assessmentStudents.find(s=>s.id===selection?.value);
    const subject=field('subject').selectedOptions[0]?.text||'';
    const subjectKey=cdcAssessmentSubjectKey(field('subject').value);
    // CDC 2083 PDF pp. 80, 100, 120, 140: science omits serial/content;
    // health includes serial but no separate content column.
    const serial=subjectKey!=='science';
    const contentColumn=['nepali','english','mathematics','socialstudies'].includes(subjectKey);
    const leading=1+Number(serial)+Number(contentColumn),columnCount=leading+5;
    field('annexTitle').textContent=en?'Annex 3 — Learning achievement record':'अनुसूची ३ : '+subject+' — सिकाइ उपलब्धि मूल्याङ्कन अभिलेख';
    field('annexIdentity').textContent=(en?'Grade: ':'कक्षा: ')+field('class').value+'    '+(en?'Subject: ':'विषय: ')+subject+'    '+(en?'Student: ':'विद्यार्थी: ')+(selection?.text||'')+'    '+(en?'Roll No.: ':'रोल नम्बर: ')+(st?.rollNo??'');
    field('annexUnit').textContent=(en?'Unit: ':'विषयक्षेत्र: ')+localized(field('unit').value,field('unitEn').value);
    const header=(ne,eng)=>en?eng:ne;
    field('annexHead').innerHTML='<tr>'+
      (serial?'<th rowspan="2">'+header('क्र.स.','S.N.')+'</th>':'')+
      (contentColumn?'<th rowspan="2">'+header('विषयवस्तु',subjectKey==='mathematics'?'Content':'Language skills')+'</th>':'')+
      '<th rowspan="2">'+header('सिकाइ उपलब्धि'+(subjectKey==='nepali'?' सूचक':''),'Learning outcome indicators')+'</th>'+
      '<th colspan="2">'+header(subjectKey==='science'?'नियमित सिकाइको मूल्याङ्कन':'नियमित पठनपाठनपछिको मूल्याङ्कन','Regular class assessment')+'</th>'+
      '<th colspan="2">'+header('थप सहायतापछिको मूल्याङ्कन','Assessment after additional support')+'</th>'+
      '<th rowspan="2">'+header('कैफियत','Remarks')+'</th></tr><tr><th>'+header('मिति','Date')+'</th><th>'+header('अङ्कन','Rating')+'</th><th>'+header('मिति','Date')+'</th><th>'+header('अङ्कन','Rating')+'</th></tr>';
    const rows=(cdcVerifiedOutcomes[field('class').value+':'+cdcAssessmentSubjectKey(field('subject').value)]||[]).filter(([unit])=>normalizeTitle(unit)===normalizeTitle(field('unit').value));
    const upperMath=year==='2083'&&['4','5'].includes(field('class').value)&&subjectKey==='mathematics';
    const upperScience=year==='2083'&&['4','5'].includes(field('class').value)&&subjectKey==='science';
    const body=field('annexRows');body.replaceChildren();
    let total=0,filled=0;
    for(const [i,[unit,title,alt]] of rows.entries()){
      const row=body.insertRow(),sourceKey=JSON.stringify([field('class').value,unit,title]),source=upperMath?cdcUpperMathSourceByTitle.get(sourceKey):null,science=upperScience?cdcUpperScienceByTitle.get(sourceKey):null;
      const parts=localized(science?.ne||source?.[2]||title,alt).split(' — ');
      if(science)parts[0]=science.number.replace(/[0-9]/g,d=>'०१२३४५६७८९'[Number(d)])+' '+parts[0];
      if(serial)row.insertCell().textContent=String(i+1);
      if(contentColumn){
        // Do not invent missing topic labels. The existing outcome catalogue is
        // preserved; exact content-label transcription remains a separate audit.
        row.insertCell().textContent=source?localized(source[0],source[1]):parts.length>1?parts.shift():'';
      }
      const button=document.createElement('button');button.type='button';button.className='btn alt';button.textContent=parts.join(' — ');
      button.onclick=()=>{field('topic').value=title;load();};
      row.insertCell().append(button);
      const items=annexObservations.filter(item=>normalizeTitle(item.unit)===normalizeTitle(unit)&&item.topic===title);
      const regular=items.find(item=>item.stage==='regular'),support=items.find(item=>item.stage==='support');
      const effective=support||regular;
      appendAnnexCells(row,unit,title,alt,regular,support);
      if(effective){total+=effective.level;filled++;}
    }
    const foot=field('annexFoot');foot.replaceChildren();
    for(const [label,value] of [[en?'Unit-wise total':'विषयक्षेत्रगत अङ्कको जोड',filled===rows.length&&rows.length?String(total):'—'],[en?'Achieved percentage':'उपलब्धि प्रतिशत',filled===rows.length&&rows.length?(100*total/(4*rows.length)).toFixed(2)+'%':'—']]){
      const row=foot.insertRow();const a=row.insertCell();a.colSpan=leading;a.textContent=label;const b=row.insertCell();b.colSpan=columnCount-leading;b.textContent=value;
    }
    field('annexStatus').textContent=en?'Draft layout using existing outcome catalogue. Select a row to enter the observation; read school records to populate ratings. Unclassified legacy records are not assigned to either stage.':'हालको उपलब्धि सूचीमा आधारित प्रारम्भिक ढाँचा। उपलब्धि छानेर मूल्याङ्कन गर्नुहोस्; विद्यालयको अभिलेख पढेपछि अङ्क देखिन्छ। चरण नखुलेका पुराना अभिलेख छुट्टै रहन्छन्।';
    if(upperScience)field('annexStatus').textContent='CDC २०८३ विज्ञान तथा प्रविधि — मूल उपलब्धि क्रमाङ्क र स्रोतमा आधारित विवरण। पुरानो अभिलेखको पहिचान यथावत्।';
    if(upperMath)field('annexStatus').textContent='CDC २०८३ गणित — मूल विषयवस्तु र सिकाइ उपलब्धि।'+(field('class').value==='5'?' पहिलेको १५०° शीर्षकको अङ्क नयाँ १८०° उपलब्धिमा स्वतः सारिँदैन।':'');
    field('annexSign').textContent=en?'Teacher signature __________  Date __________  Parent signature __________  Date __________':'शिक्षकको दस्तखत __________  मिति __________  अभिभावकको दस्तखत __________  मिति __________';
  };
  function primaryEnglishRows(form,unit){
    if(form.grade>=2)return form.indices.map(i=>[unit,cdcVerifiedOutcomes[form.grade+':english'][i][1],cdcVerifiedOutcomes[form.grade+':english'][i][1]]);
    return cdcVerifiedOutcomes['1:english'].filter(([u])=>u===unit);
  }
  function renderPrimaryEnglish(form){
    const unit=field('unit').value;
    const rows=primaryEnglishRows(form,unit);
    const body=field('annexRows');body.replaceChildren();
    field('annexFoot').replaceChildren();
    field('annexTitle').textContent='English — Learning achievement record';
    field('annexIdentity').textContent='Grade: '+(form.grade||1)+'   Name of the student: '+(field('student').selectedOptions[0]?.text||'');
    field('annexUnit').textContent='Theme: '+form.name;
    field('annexHead').innerHTML='<tr><th rowspan="2">SN</th><th rowspan="2">Areas / Skills</th><th rowspan="2">Learning outcomes</th><th colspan="2">Regular Assessment</th><th colspan="2">Assessment after Remedial Class</th><th rowspan="2">Remarks</th></tr><tr><th>Date</th><th>Achievement</th><th>Date</th><th>Achievement</th></tr>';
    field('annexSign').textContent="Teacher's Signature __________   Guardian's Signature and date __________";
    if(rows.length!==form.groups.reduce((a,b)=>a+b,0)){field('printForm').disabled=true;field('annexStatus').textContent='Source catalogue requires review.';return;}
    let offset=0,total=0,filled=0;
    for(const [i,skill] of ['Listening','Speaking','Reading','Writing'].entries()){
      for(let j=0;j<form.groups[i];j++){
        const [,title,english]=rows[offset++],row=body.insertRow();
        if(j===0){const sn=row.insertCell(),area=row.insertCell();sn.rowSpan=area.rowSpan=form.groups[i];sn.textContent=String(i+1);area.textContent=skill;}
        const cell=row.insertCell();cell.textContent=(j+1)+'. '+english;
        const records=annexObservations.filter(o=>o.unit===unit&&o.topic===title&&Number.isInteger(o.level)&&o.level>=1&&o.level<=4);
        const regular=records.find(o=>o.stage==='regular'),support=records.find(o=>o.stage==='support'),effective=support||regular;
        if(effective){total+=effective.level;filled++;}
        appendAnnexCells(row,unit,title,english,regular,support);
      }
    }
    for(const [label,value] of [['Total obtained mark',filled===rows.length?total:'—'],['Achieved percentage',filled===rows.length?(100*total/(4*rows.length)).toFixed(2)+'%':'—'],['Outcomes assessed',filled+' / '+rows.length]]){
      const row=field('annexFoot').insertRow(),a=row.insertCell(),b=row.insertCell();a.colSpan=3;b.colSpan=5;a.textContent=label;b.textContent=value;
    }
    field('annexStatus').textContent='CDC 2076 — '+rows.length+' outcomes. Working catalogue; final wording and print verification pending. Unclassified records remain in the school record list.'+(form.note?' '+form.note:'');
  }
  // A corrected or previously missing outcome has its own key. Do not relabel
  // observations recorded under a different alphabet/competency.
  function primaryNepaliRows(form,unit){
    if(cdcNepaliThemeRows[form.grade])return form.indices.map(index=>[unit,cdcNepaliThemeRows[form.grade][index][0]]);
    const catalogue=cdcVerifiedOutcomes['1:nepali'].filter(([u])=>u===unit);
    const rows=form.order?form.order.map(ref=>typeof ref==='number'?catalogue[ref]:[unit,ref]):catalogue;
    if(rows.length!==form.indices.length||rows.some(row=>!row))return [];
    const mapped=rows.map(([,title],i)=>{
      const kind=form.indices[i];
      const corrected=(kind===3&&form.replaceVowels&&form.vowels)||(kind===13&&form.consonants)||title;
      return [unit,corrected];
    });
    return new Set(mapped.map(([,title])=>cdcNormalizeTitle(title))).size===mapped.length?mapped:[];
  }
  function renderPrimaryNepaliForm(form){
    const unit=field('unit').value,st=assessmentStudents.find(s=>s.id===field('student').value);
    field('annexTitle').textContent='मूल्याङ्कन अभिलेखीकरण — नेपाली';
    field('annexIdentity').textContent='कक्षा: '+(form.grade===3?'३':form.grade===2?'२':'१')+'   विद्यार्थी: '+(field('student').selectedOptions[0]?.text||'')+'   रोल नम्बर: '+(st?.rollNo??'');
    field('annexUnit').textContent=form.displayTitle||unit;
    field('annexHead').innerHTML='<tr><th rowspan="2">सिकाइ उपलब्धि</th><th rowspan="2">परीक्षण गर्ने पक्ष</th><th rowspan="2">साधन</th><th colspan="2">नियमित पढाइपछिको मूल्याङ्कन</th><th colspan="2">थप सहायतापछिको मूल्याङ्कन</th><th rowspan="2">कैफियत</th></tr><tr><th>मिति</th><th>अङ्कन</th><th>मिति</th><th>अङ्कन</th></tr>';
    const body=field('annexRows');body.replaceChildren();
    const rows=primaryNepaliRows(form,unit);
    let sum=0,count=0;
    if(rows.length!==form.indices.length||rows.some(row=>!row)){field('printForm').disabled=true;field('annexStatus').textContent='स्रोत सूची मिलान आवश्यक छ।';return;}
    rows.forEach(([,title],i)=>{
      const index=form.indices[i],row=body.insertRow(),[aspect,tool]=cdcNepaliThemeRows[form.grade]?cdcNepaliThemeRows[form.grade][index].slice(1):cdcPrimaryNepaliTools[index];
      row.insertCell().textContent=(index===3&&form.vowels)||(index===13&&form.consonants)||title;
      row.insertCell().textContent=form.grade>=2?aspect:index===0&&form.page===103?'श्रुतिकथन':index===3&&form.page>=105?'सङ्केतन, विसङ्केतन र पठन अभ्यास':aspect;
      row.insertCell().textContent=form.grade>=2?tool:index===7&&form.page===104?'उच्चारण':index===3&&form.page>=105?'श्रवण, उच्चारण र सस्वरवाचन':index===11&&form.page>=105?tool+' र स्थलगत भ्रमण':index===12&&form.page>=108?'मौखिक तथा लिखित प्रयोग':tool;
      if(!form.editable){for(let j=0;j<5;j++)row.insertCell();return;}
      const records=annexObservations.filter(o=>o.unit===unit&&o.topic===title&&Number.isInteger(o.level)&&o.level>=1&&o.level<=4);
      const regular=records.find(o=>o.stage==='regular'),support=records.find(o=>o.stage==='support'),effective=support||regular;
      if(effective){sum+=effective.level;count++;}
      appendAnnexCells(row,unit,title,'',regular,support);
    });
    const foot=field('annexFoot');foot.replaceChildren();
    for(const [label,value] of [['सिकाइ उपलब्धिको अङ्कको जोड',count?sum:'—'],['सिकाइ उपलब्धि प्रतिशत',count?(100*sum/(4*count)).toFixed(2)+'%':'—'],['मूल्याङ्कन भएका उपलब्धि',count+' / '+rows.length]]){
      const row=foot.insertRow(),a=row.insertCell(),b=row.insertCell();a.colSpan=3;b.colSpan=5;a.textContent=label;b.textContent=value;
    }
    field('annexSign').textContent='अभिभावकको दस्तखत __________   शिक्षकको दस्तखत र मिति __________';
    const priorCount=annexObservations.filter(o=>o.unit===unit&&!rows.some(([,title])=>title===o.topic)).length;
    field('annexStatus').textContent='CDC २०७६, मुद्रित पृष्ठ '+form.page+' — '+rows.length+' उपलब्धि। कार्यगत शब्दावली; अन्तिम मुद्रण मिलान बाँकी। '+(priorCount?'फरक पुरानो शीर्षकका '+priorCount+' अभिलेख विद्यालयको अभिलेख सूचीमा सुरक्षित छन्; नयाँ उपलब्धिमा स्वतः सारिएका छैनन्।':'प्रत्येक उपलब्धिको चरणगत अङ्कन।');
  }
  // Read-only layout review until exact indicator wording and persistence are verified.
  // Each main outcome can span several independent four-indicator scoring blocks.
  function renderSeroGuideReview(form){
    const digits=n=>String(n).replace(/[0-9]/g,d=>'०१२३४५६७८९'[Number(d)]);
    const unit=field('unit').value,st=assessmentStudents.find(s=>s.id===field('student').value);
    const total=form.groups.reduce((a,b)=>a+b,0);
    field('annexTitle').textContent='हाम्रो सेरोफेरो — मूल फारामको संरचना समीक्षा';
    field('annexIdentity').textContent='कक्षा: '+digits(field('class').value)+'   विद्यार्थी: '+(field('student').selectedOptions[0]?.text||'')+'   परिचय नम्बर: '+(st?.iemisId||st?.studentIemisNo||st?.admissionNo||'');
    field('annexUnit').textContent='थिम: '+unit;
    field('annexHead').innerHTML='<tr><th rowspan="2">थिम</th><th rowspan="2">मुख्य सिकाइ उपलब्धि</th><th rowspan="2">उपलब्धि सूचक</th><th colspan="3">नियमित मूल्याङ्कन</th><th colspan="3">थप सहायतापछिको मूल्याङ्कन</th><th rowspan="2">मूल्याङ्कन साधन</th></tr><tr><th>सकेको / नसकेको</th><th>मिति</th><th>अङ्कन</th><th>सकेको / नसकेको</th><th>मिति</th><th>अङ्कन</th></tr>';
    const body=field('annexRows'),foot=field('annexFoot');body.replaceChildren();foot.replaceChildren();
    const candidate=cdcSeroGuideWorkingText[field('class').value]?.[unit];
    const wording=Array.isArray(candidate)&&candidate.length===form.groups.length&&candidate.every((g,i)=>g[1].length===form.groups[i]&&g[2].length===form.groups[i])?candidate:null;
    let block=0;
    for(const [i,count] of form.groups.entries()){
      for(let j=0;j<count;j++){
        const row=body.insertRow();
        if(i===0&&j===0){const c=row.insertCell();c.rowSpan=total;c.textContent=unit;}
        if(j===0){const c=row.insertCell();c.rowSpan=count;c.dataset.cdcGuideOutcome=String(i);c.textContent='उपलब्धि '+digits(cdcSeroGuidePrintedNumber(field('class').value,unit,i))+(wording?' — '+wording[i][0]:'');}
        row.insertCell().textContent=digits(j+1)+'. '+(wording?wording[i][1][j]:'सूचक — मूल PDF हेर्नुहोस्');
        if(j%4===0)block++;
        for(let stage=0;stage<2;stage++){
          row.insertCell().textContent='—';
          if(j%4===0){
            const date=row.insertCell();date.rowSpan=4;date.textContent='—';
            const score=row.insertCell();score.rowSpan=4;score.dataset.cdcGuideBlock=String(stage);score.textContent='— / ४';
          }
        }
        const toolCell=row.insertCell(),tool=wording?wording[i][2][j]:'मूल PDF हेर्नुहोस्';
        if(tool==='मूल फाराममा खाली'){toolCell.textContent='';toolCell.setAttribute('aria-label','मूल फाराममा खाली');}else toolCell.textContent=tool;
      }
    }
    const tr=foot.insertRow(),cell=tr.insertCell();cell.colSpan=10;
    cell.textContent='मुख्य उपलब्धि: '+digits(form.groups.length)+' | सूचक: '+digits(total)+' | अङ्कन खण्ड: '+digits(block)+' | कच्चा पूर्णाङ्क: '+digits(total);
    appendSeroStageAverages(foot);
    field('annexSign').textContent='संरचना समीक्षा मात्र — विद्यार्थीको अङ्कन अभिलेख होइन।';
    const status=field('annexStatus');status.textContent=(cdcSeroGuideStructureChecked.has(field('class').value+':'+unit)?'सूचक क्रम, साधन र अङ्कन खण्ड मूल PDF सँग जाँचिएको। ':'')+(wording?'मूल मार्गदर्शनमा आधारित कार्यगत शब्दावली र साधन — हुबहु मिलान तथा सुरक्षित प्रविष्टि बाँकी। ':'मूल सूचकको शब्दावली, साधन र सुरक्षित प्रविष्टि मिलान बाँकी छ। ');
    const link=document.createElement('a');link.href=field('guidePdf13').href+'#page='+form.page;link.target='_blank';link.rel='noopener noreferrer';link.textContent='मूल CDC PDF — पृष्ठ '+digits(form.page);status.append(link);
  }
  // Two stage-specific averages mirror the source footer. A partially
  // evaluated stage does not produce a complete average.
  function appendSeroStageAverages(foot){
    // Source grid: columns 1–3 contain signatures, column 4 identifies
    // the average, and columns 6 and 9 contain the stage-specific values.
    const row=foot.insertRow(),sign=row.insertCell();sign.colSpan=3;
    sign.textContent='शिक्षकको सही __________    अभिभावकको सही __________';
    const cells=[];
    for(const stage of [0,1]){
      const label=row.insertCell();label.textContent=stage===0?'औसत अङ्क':'';
      row.insertCell();
      const score=row.insertCell();score.dataset.cdcSeroStageAverage=String(stage);score.textContent='—';cells.push(score);
    }
    row.insertCell();return cells;
  }
  function renderSeroferoReference(form){
    const unit=field('unit').value,st=assessmentStudents.find(s=>s.id===field('student').value);
    const digits=n=>String(n).replace(/[0-9]/g,d=>'०१२३४५६७८९'[Number(d)]);
    field('annexTitle').textContent='विद्यार्थी मूल्याङ्कन अभिलेख फाराम — हाम्रो सेरोफेरो';
    field('annexIdentity').textContent='कक्षा: '+digits(field('class').value)+'   विद्यार्थीको नाम: '+(field('student').selectedOptions[0]?.text||'')+'   परिचय नम्बर: '+(st?.iemisId||st?.studentIemisNo||st?.admissionNo||'');
    field('annexUnit').textContent='थिम: '+unit;
    field('annexHead').innerHTML='<tr><th rowspan="2">थिम</th><th rowspan="2">मुख्य सिकाइ उपलब्धि</th><th rowspan="2">उपलब्धि सूचक</th><th colspan="3">नियमित पढाइपछिको मूल्याङ्कन</th><th colspan="3">थप सहायतापछिको मूल्याङ्कन</th><th rowspan="2">मूल्याङ्कनका साधन</th></tr><tr><th>सकेको / नसकेको</th><th>मिति</th><th>अङ्कन</th><th>सकेको / नसकेको</th><th>मिति</th><th>अङ्कन</th></tr>';
    const body=field('annexRows'),foot=field('annexFoot');body.replaceChildren();foot.replaceChildren();
    const groupStates=form.groups.map(()=>[[],[]]), scoreCells=form.groups.map(()=>[null,null]);
    const dates=form.groups.map(()=>[null,null]),buttons=form.groups.map(()=>[null,null]),usedTools=form.groups.map(()=>[[],[]]);
    const selection=schoolSelection(),scopeKey=seroScopeKey(),loaded=!!selection&&seroReadKey===scopeKey;
    const editable=loaded&&!readOnly&&!form.referenceOnly&&year==='2083';
    const idFor=i=>'cdc2076-g'+field('class').value+'-'+(form.start+i);
    const applyRecord=(i,j,record)=>{
      groupStates[i][j].forEach((input,k)=>{input.value=record?(record.indicators[k]?'yes':'no'):'';});
      dates[i][j].value=record?.date||'';
      usedTools[i][j].forEach((input,k)=>{input.value=Array.isArray(record?.usedTools)&&typeof record.usedTools[k]==='string'?record.usedTools[k]:'';});
    };
    async function saveGroup(i,j){
      const button=buttons[i][j],stage=j?'support':'regular',outcomeId=idFor(i);
      const stillHere=()=>canShow()&&scopeKey===seroScopeKey()&&seroReadKey===scopeKey&&button?.isConnected;
      if(!editable||inlinePending||!stillHere())return;
      const values=groupStates[i][j].map(input=>input.value);
      const raw=attendanceDigitsToEnglish(dates[i][j].value).trim(),date=raw.split('-').map((p,k)=>k?attendancePad(p):p).join('-');
      let valid=false;try{valid=/^\d{4}-\d{1,2}-\d{1,2}$/.test(raw)&&attendanceAdToBs(attendanceBsToAd(date))===date;}catch{}
      if(cdcSeroferoIndicatorCount(values)===null||!valid){field('gridStatus').textContent='चारै सूचक र मान्य मूल्याङ्कन मिति भर्नुहोस्।';return;}
      const methods=usedTools[i][j].map(input=>input.value.trim());
      if(methods.length!==4||methods.some(v=>v.length>200)){field('gridStatus').textContent='प्रयोग गरिएको साधन प्रत्येक सूचकमा २०० अक्षरभित्र लेख्नुहोस्।';return;}
      const payload={...selection,unit,outcomeId,stage,date,indicators:values.map(v=>v==='yes'),createdBy:owner};
      if(methods.some(Boolean))payload.usedTools=methods;
      const previous=seroLatest(outcomeId,stage);
      if(previous&&previous.date===date&&JSON.stringify(previous.indicators)===JSON.stringify(payload.indicators)&&JSON.stringify(previous.usedTools||[])===JSON.stringify(payload.usedTools||[])){field('gridStatus').textContent='यो मूल्याङ्कन पहिले नै सुरक्षित छ।';return;}
      const retryKey=JSON.stringify(payload),ref=seroRetry.get(retryKey)||doc(collection(db,'cdc_serofero_indicators'));
      seroRetry.set(retryKey,ref);inlinePending=true;button.disabled=true;
      field('gridStatus').textContent='सूचक अभिलेख सुरक्षित गर्दै…';
      try{
        const role=await assessmentRole();
        const student=assessmentStudents.find(s=>s.id===selection.studentId);
        if(!stillHere()||!student||!cdcTeacherAssignment(role,field('class').value,selection.subject,student))throw Error('Assignment unavailable');
        try{await setDoc(ref,{...payload,createdAt:serverTimestamp()});}
        catch(error){
          const existing=(await getDocFromServer(ref)).data();
          if(!existing||!Object.entries(payload).every(([k,v])=>JSON.stringify(existing[k])===JSON.stringify(v)))throw error;
        }
        seroRetry.delete(retryKey);
        if(stillHere()){
          seroRecords=[payload,...seroRecords].sort((a,b)=>b.date.localeCompare(a.date));
          applyRecord(i,j,seroLatest(outcomeId,stage));updatePreview();
          field('gridStatus').textContent='सूचक अभिलेख सुरक्षित भयो।';
        }
      }catch{if(stillHere())field('gridStatus').textContent='सुरक्षित भएको पुष्टि भएन। अनुमति जाँचेर पुनः प्रयास गर्नुहोस्।';}
      finally{inlinePending=false;if(stillHere())button.disabled=false;}
    }
    const row=foot.insertRow(),label=row.insertCell(),value=row.insertCell();label.colSpan=3;label.textContent='पूर्वावलोकन — औसत अङ्क';value.colSpan=7;value.textContent='—';
    const stageAverages=appendSeroStageAverages(foot);
    const updatePreview=()=>{
      const completed=[],stageScores=[[],[]];
      for(const [i,stages] of groupStates.entries()){
        const scores=stages.map(inputs=>cdcSeroferoIndicatorCount(inputs.map(input=>input.value)));
        scores.forEach((score,j)=>{scoreCells[i][j].textContent=score===null?'—':digits(score);if(score!==null)stageScores[j].push(score);});
        // A partially entered remedial stage must not silently replace a complete regular stage.
        const remedialStarted=stages[1].some(input=>input.value!=='');
        const effective=remedialStarted?scores[1]:scores[0];
        if(effective!==null)completed.push(effective);
      }
      if(stageAverages)stageScores.forEach((scores,j)=>{stageAverages[j].textContent=scores.length===form.groups.length?digits((scores.reduce((a,b)=>a+b,0)/scores.length).toFixed(2)):'—';});
      const count=completed.length,total=completed.reduce((a,b)=>a+b,0);
      value.textContent=(count===form.groups.length?digits((total/count).toFixed(2)):'—')+' | पूरा: '+digits(count)+' / '+digits(form.groups.length);
    };
    for(const [i,[title,indicators,tools]] of form.groups.entries()){
      for(const [j,indicator] of indicators.entries()){
        const row=body.insertRow();
        if(i===0&&j===0){const c=row.insertCell();c.rowSpan=form.groups.length*4;c.textContent=unit;}
        const main=form.mainRows?.[i];
        if(j===0&&(!main||main.first)){const c=row.insertCell();c.rowSpan=main?.span||4;c.textContent=digits(main?.index??form.start+i)+'. '+title;}
        row.insertCell().textContent=digits((main?.offset||0)+j+1)+'. '+indicator;
        for(let stage=0;stage<2;stage++){
          const cell=row.insertCell(),select=document.createElement('select');
          select.dataset.cdcSeroIndicator=String(stage);select.setAttribute('aria-label',(stage?'थप सहायता: ':'नियमित: ')+indicator);
          select.append(new Option('—',''),new Option('✓ सकेको','yes'),new Option('× नसकेको','no'));
          select.disabled=readOnly||!!form.referenceOnly;select.onchange=updatePreview;groupStates[i][stage].push(select);cell.append(select);
          if(j===0){
            const dateCell=row.insertCell();dateCell.rowSpan=4;
            const date=document.createElement('input');date.type='text';date.inputMode='numeric';date.maxLength=10;date.placeholder='मिति';date.setAttribute('aria-label',(stage?'थप सहायता':'नियमित')+' मूल्याङ्कन मिति');date.disabled=readOnly||!!form.referenceOnly;date.style.width='95px';date.dataset.cdcSeroDate=String(stage);dateCell.append(date);dates[i][stage]=date;
            if(editable){
              const button=document.createElement('button');button.type='button';button.className='btn alt';button.textContent='सुरक्षित गर्नुहोस्';button.dataset.cdcSeroSave=String(stage);button.onclick=()=>saveGroup(i,stage);buttons[i][stage]=button;dateCell.append(button);
            }
            const score=row.insertCell();score.rowSpan=4;score.dataset.cdcSeroScore=String(stage);scoreCells[i][stage]=score;
          }
        }
        const toolCell=row.insertCell();
        if(tools[j]==='मूल फाराममा खाली'){toolCell.setAttribute('aria-label','मूल फाराममा खाली');}else toolCell.textContent=tools[j];
        if(!form.referenceOnly)for(let stage=0;stage<2;stage++){
          const wrapper=document.createElement('div'),input=document.createElement('input');
          input.type='text';input.maxLength=200;input.style.width='100%';
          input.dataset.cdcSeroUsedTool=String(stage);
          input.setAttribute('aria-label',(stage?'थप सहायता':'नियमित')+' — प्रयोग गरेको साधन: '+indicator);
          input.placeholder=stage?'थप सहायता — प्रयोग गरेको साधन':'नियमित — प्रयोग गरेको साधन';
          input.disabled=!editable;usedTools[i][stage].push(input);wrapper.append(input);
          const suggested=tools[j]==='मूल फाराममा खाली'?'':tools[j];
          if(suggested){
            const use=document.createElement('button');use.type='button';use.className='btn alt';
            use.textContent=(stage?'थप सहायता':'नियमित')+' — सुझाइएको साधन प्रयोग';
            use.dataset.cdcSeroUseSuggested=String(stage);use.disabled=!editable;
            use.setAttribute('aria-label',use.textContent+': '+indicator);
            use.onclick=()=>{if(!editable||inlinePending||!use.isConnected||scopeKey!==seroScopeKey())return;input.value=suggested;};
            wrapper.append(use);
          }
          toolCell.append(wrapper);
        }
      }
    }
    if(loaded)for(let i=0;i<form.groups.length;i++)for(let j=0;j<2;j++)applyRecord(i,j,seroLatest(idFor(i),j?'support':'regular'));
    updatePreview();
    field('annexSign').textContent='शिक्षकको सही __________   अभिभावकको सही __________';
    if(form.referenceOnly){field('annexStatus').textContent='एकीकृत पाठ्यक्रम २०७६, अनुसूची ३(घ), मुद्रित पृष्ठ '+digits(form.page)+' — '+digits(form.groups.length*4)+' सूचक। पाठ्य अंशमा आधारित समीक्षा फाराम; मूल मार्गदर्शन र दृश्य पृष्ठ प्रमाणीकरण नभएसम्म सूचक प्रविष्टि, सुरक्षित गर्ने र छपाइ निष्क्रिय छन्।';return;}
    const status=field('annexStatus');
    status.textContent='पाठ्यक्रम विकास केन्द्र २०७६, पीडीएफ पृष्ठ '+digits(form.page)+' — '+digits(form.groups.length*4)+' सूचक। स्रोतसँग अङ्कन संरचना मिलाइएको; डिजिटल शब्दावली कार्यगत रूपान्तरण हो। '+(loaded?(readOnly?'सुरक्षित अभिलेख मात्र हेर्न सकिन्छ।':'चारै सूचक र मिति भरेर प्रत्येक चरण छुट्टै सुरक्षित गर्नुहोस्। नसुरक्षित छनोट पुनः पढ्दा हट्छ।'):'सुरक्षित गर्न पहिले सूचक अभिलेख पढ्नुहोस्। हालको छनोट अस्थायी हो।')+' प्रयोग गरेको साधन सम्बन्धित चरणको कोठामा लेख्नुहोस् वा प्रयोग गरेको सुझाइएको साधन छान्नुहोस्। सुरक्षित गर्नुहोस् नथिचेसम्म अभिलेख बदलिँदैन। छपाइको प्रमाणीकरण बाँकी छ। पुराना अभिलेख सुरक्षित छन्। ';
    const link=document.createElement('a');link.href=field('guidePdf13').href+'#page='+form.page;link.target='_blank';link.rel='noopener noreferrer';link.textContent='मूल CDC PDF — पृष्ठ '+digits(form.page);status.append(link);
  }
  function renderPrimaryLegacy(){
    const form=primaryLegacyForm(),grade=field('class').value,unit=field('unit').value;
    const st=assessmentStudents.find(s=>s.id===field('student').value);
    field('annexTitle').textContent='विद्यार्थी सिकाइ उपलब्धि मूल्याङ्कन अभिलेख — गणित / Mathematics';
    field('annexIdentity').textContent='कक्षा: '+grade+'   विद्यार्थीको नाम: '+(field('student').selectedOptions[0]?.text||'')+'   परिचय नम्बर: '+(st?.iemisId||st?.studentIemisNo||st?.admissionNo||'');
    field('annexUnit').textContent='थिम: '+localized(unit,form.en);
    field('annexHead').innerHTML='<tr><th rowspan="2">थिम</th><th rowspan="2">मुख्य सिकाइ उपलब्धि</th><th rowspan="2">सूचक</th><th colspan="2">नियमित पढाइपछिको मूल्याङ्कन</th><th colspan="2">थप सहायतापछिको मूल्याङ्कन</th><th rowspan="2">'+(grade==='1'?'कैफियत':'प्रयोग गरिएका मूल्याङ्कनका साधन')+'</th></tr><tr><th>मिति</th><th>उपलब्धि</th><th>मिति</th><th>उपलब्धि</th></tr>';
    const body=field('annexRows');body.replaceChildren();let sum=0,count=0;
    for(const [i,item] of form.rows.entries()){
      const records=annexObservations.filter(o=>normalizeTitle(o.unit)===normalizeTitle(unit)&&o.topic===item.ne&&Number.isInteger(o.level)&&o.level>=1&&o.level<=4);
      const regular=records.find(o=>o.stage==='regular'),support=records.find(o=>o.stage==='support'),current=support||regular;
      if(current){sum+=current.level;count++;}
      for(const [j,[ne,en]] of item.criteria.entries()){
        const row=body.insertRow();
        if(i===0&&j===0){const cell=row.insertCell();cell.rowSpan=form.rows.length*4;cell.textContent=localized(unit,form.en);}
        if(j===0){const cell=row.insertCell();cell.rowSpan=4;const button=document.createElement('button');button.type='button';button.className='btn alt';button.textContent=localized(item.ne,item.en);button.onclick=()=>{field('topic').value=item.ne;load();};cell.append(button);}
        row.insertCell().textContent=localized(ne,en)+' ('+(4-j)+')';
        if(j===0){appendAnnexCells(row,unit,item.ne,item.en,regular,support,grade!=='1');for(const cell of [...row.cells].slice(-5))cell.rowSpan=4;}
      }
    }
    const foot=field('annexFoot');foot.replaceChildren();
    for(const [label,value] of [['सिकाइ उपलब्धिको अङ्कको जोड',count?sum:'—'],['सिकाइ उपलब्धि प्रतिशत',count?(100*sum/(4*count)).toFixed(2)+'%':'—'],['मूल्याङ्कन भएका उपलब्धि',count+' / '+form.rows.length]]){
      const row=foot.insertRow();const a=row.insertCell();a.colSpan=3;a.textContent=label;const b=row.insertCell();b.colSpan=5;b.textContent=value;
    }
    field('annexStatus').textContent='CDC २०७६, मुद्रित पृष्ठ '+form.page+' — सूचकको कार्यगत द्विभाषिक रूपान्तरण, समीक्षा प्रति। पुराना अभिलेख स्वतः सारिएका छैनन्।';
    field('annexSign').textContent='अभिभावकको दस्तखत __________   शिक्षकको दस्तखत र मिति __________';
  }
  function renderPrimaryRevised(){
    const form=primaryRevisedForm(),grade=field('class').value,unit=field('unit').value;
    const st=assessmentStudents.find(s=>s.id===field('student').value);
    field('annexTitle').textContent='अनुसूची ३ (ग) — गणित / Mathematics';
    field('annexIdentity').textContent='कक्षा / Class: '+grade+'   विद्यार्थी / Student: '+(field('student').selectedOptions[0]?.text||'')+'   रोल नम्बर / Roll No.: '+(st?.rollNo??'');
    field('annexUnit').textContent='विषयक्षेत्र / Theme: '+localized(unit,field('unitEn').value);
    field('annexHead').innerHTML='<tr><th rowspan="2">क्र.स.</th><th rowspan="2">विषयवस्तु / Content</th><th rowspan="2">सिकाइ उपलब्धि / Learning outcome</th><th colspan="2">नियमित पठनपाठनपछिको मूल्याङ्कन</th><th colspan="2">थप सहायतापछिको मूल्याङ्कन</th><th rowspan="2">कैफियत</th></tr><tr><th>मिति</th><th>अङ्कन</th><th>मिति</th><th>अङ्कन</th></tr>';
    const body=field('annexRows');body.replaceChildren();
    let sum=0,count=0;
    for(const [i,[content,ne,en]] of form.rows.entries()){
      const items=annexObservations.filter(o=>normalizeTitle(o.unit)===normalizeTitle(unit)&&o.topic===ne&&Number.isInteger(o.level)&&o.level>=1&&o.level<=4);
      const regular=items.find(o=>o.stage==='regular'),support=items.find(o=>o.stage==='support'),current=support||regular;
      if(current){sum+=current.level;count++;}
      const row=body.insertRow();row.insertCell().textContent=String(i+1);row.insertCell().textContent=content;
      const button=document.createElement('button');button.type='button';button.className='btn alt';button.textContent=localized(ne,en);button.onclick=()=>{field('topic').value=ne;load();};
      row.insertCell().append(button);
      appendAnnexCells(row,unit,ne,en,regular,support);
    }
    const foot=field('annexFoot');foot.replaceChildren();const max=4*form.rows.length;
    const complete=count===form.rows.length;
    const first=foot.insertRow(),label=first.insertCell();label.rowSpan=2;label.textContent='विषयक्षेत्रगत उपलब्धि';
    const sumCell=first.insertCell();sumCell.colSpan=7;sumCell.textContent='सिकाइ उपलब्धिको अङ्कको जोड: '+(complete?sum:'—');
    const second=foot.insertRow(),percent=second.insertCell();percent.colSpan=7;percent.textContent='उपलब्धि प्रतिशत = '+(complete?sum:'—')+' / ('+form.rows.length+' × 4) × 100 = '+(complete?(100*sum/max).toFixed(2)+'%':'—');
    const coverage=foot.insertRow(),coverageCell=coverage.insertCell();coverageCell.colSpan=8;coverageCell.textContent='मूल्याङ्कन भएका उपलब्धि / Assessed outcomes: '+count+' / '+form.rows.length;
    field('annexStatus').textContent='CDC २०८२ परिमार्जित, मुद्रित पृष्ठ '+form.page+'; संरचना र उपलब्धि सङ्ख्या मिलाइएको समीक्षा प्रति। शब्दावलीको अन्तिम मिलान बाँकी। पुराना अभिलेख नसारिएका छन्।';
    field('annexSign').textContent='शिक्षकको हस्ताक्षर __________   मिति __________   अभिभावकको दस्तखत __________   मिति __________';
  }
  const titleValue = () => {
    const title = field('topic').value.trim();
    const matches = topicAliases.get(normalizeTitle(title));
    return matches?.size===1 ? [...matches][0] : title;
  };
  const unitValue = () => field('unit').value.trim();
  const key = () => storagePrefix + JSON.stringify([...studentScope(),titleValue(),normalizeTitle(unitValue())]);
  const readRecord = studentId => cdcStoredObservation(localStorage,storagePrefix,studentScope(studentId),titleValue(),unitValue());
  let topicAliases = new Map();
  let topicTranslations = new Map();
  const refreshRecords = () => {
    topicAliases = new Map();
    const prefix = storagePrefix + JSON.stringify(scope()).slice(0,-1) + ',';
    const topics = new Map(), sharedTopics = new Map();
    const oldDraftRows=field('oldDraftRows');oldDraftRows.replaceChildren();field('oldDrafts').hidden=!context;
    const sourceUnit = normalizeTitle(field('unit').value);
    const [uid,academicYear,cl,subject,,period] = scope();
    try {
      for (let i=0;i<localStorage.length;i++) {
        const stored = localStorage.key(i);
        if(!stored?.startsWith(storagePrefix)) continue;
        const parts = JSON.parse(stored.slice(storagePrefix.length));
        if(!Array.isArray(parts)||![7,8].includes(parts.length)||typeof parts[6]!=='string') continue;
        const record = JSON.parse(localStorage.getItem(stored) || '{}');
        const unit = record.unit || '';
        if(context&&parts[0]===uid&&parts[1]===academicYear&&parts[2]===cl&&parts[3]===subject&&parts[4]===field('student').value&&['First Term','Second Term','Final Term'].includes(parts[5])){
          const p=document.createElement('p');p.textContent=[parts[5],unit,parts[6],record.date,record.level,record.method,record.evidence,record.feedback].filter(Boolean).join(' | ');oldDraftRows.append(p);
        }
        if (stored.startsWith(prefix)) topics.set(JSON.stringify([parts[6],normalizeTitle(unit)]),[parts[6],unit,record.topicAlt || '']);
        if(parts[0]===uid&&parts[1]===academicYear&&parts[2]===cl&&parts[3]===subject&&parts[5]===period) {
          if(normalizeTitle(unit)!==sourceUnit) continue;
          if(!sharedTopics.has(parts[6])||record.topicAlt) sharedTopics.set(parts[6],record.topicAlt || '');
        }
      }
    } catch { field('status').textContent = 'मस्यौदा सूची पढ्न सकिएन।'; }
    const revised=primaryRevisedForm(),legacy=primaryLegacyForm(),nepaliForm=primaryNepaliForm();
    const official = primaryEnglishForm() ? primaryEnglishRows(primaryEnglishForm(),field('unit').value) : nepaliForm ? primaryNepaliRows(nepaliForm,field('unit').value) : legacy ? legacy.rows.map(({ne,en})=>[field('unit').value,ne,en]) : revised ? revised.rows.map(([,ne,en])=>[field('unit').value,ne,en]) : (revisedPrimaryYear&&Number(cl)<=3&&cdcAssessmentSubjectKey(subject)==='mathematics'?[]:cdcVerifiedOutcomes[cl+':'+cdcAssessmentSubjectKey(subject)] || [])
      .filter(([unit])=>normalizeTitle(unit)===sourceUnit);
    const english = language()==='en';
    const pickerRows=[...official];
    const pickerKeys=new Set(pickerRows.map(([,ne])=>normalizeTitle(ne)));
    for(const {unit,ne,en} of getCatalog())if(normalizeTitle(unit)===sourceUnit&&!pickerKeys.has(normalizeTitle(ne))){pickerRows.push([unit,ne,en]);pickerKeys.add(normalizeTitle(ne));}
    field('outcomePickerLabel').hidden=!pickerRows.length;
    field('outcomePickerLabel').firstChild.textContent=english ? 'Curriculum learning outcomes ' : 'पाठ्यक्रमका सिकाइ उपलब्धि ';
    options('outcomePicker',[['',english ? 'Select a learning outcome' : 'उपलब्धि छान्नुहोस्'],
      ...pickerRows.map(([,ne,en])=>[ne,localized(ne,en)])]);
    for(const [,ne,en] of official) {
      if(!sharedTopics.has(ne)) sharedTopics.set(ne,en);
    }
    for(const {unit,ne,en} of getCatalog()) {
      if(normalizeTitle(unit)===sourceUnit && !sharedTopics.has(ne)) sharedTopics.set(ne,en);
    }
    topicTranslations = sharedTopics;
    const suggestions = [];
    for(const [title,alternate] of sharedTopics) {
      for(const alias of [title,alternate].filter(Boolean)) {
        const normalized = normalizeTitle(alias);
        if(!topicAliases.has(normalized)) topicAliases.set(normalized,new Set());
        topicAliases.get(normalized).add(title);
        if(language()==='both') suggestions.push(new Option(localized(title,alternate),alias));
      }
    }
    if(language()!=='both') for(const [title,alternate] of sharedTopics) {
      const display=localized(title,alternate);
      suggestions.push(new Option(display,display));
    }
    dialog.querySelector('#'+ownId('cdcTopicSuggestions')).replaceChildren(...suggestions);
    field('outcomePicker').value=official.some(([,title])=>title===titleValue()) ? titleValue() : '';
    const savedOptions=[...topics].sort((a,b)=>a[1][0].localeCompare(b[1][0],'ne')).map(([value,[title,unit,alt]])=>[
      value,[localized(unit,units().find(([ne])=>normalizeTitle(ne)===normalizeTitle(unit))?.[1]),localized(title,alt)].filter(Boolean).join(' · ')
    ]);
    options('records',[['','नयाँ सिकाइ उपलब्धि'],...savedOptions]);
    field('records').value = topics.has(JSON.stringify([titleValue(),sourceUnit])) ? JSON.stringify([titleValue(),sourceUnit]) : '';
    field('summary').textContent = topics.size ? `यस विद्यार्थी र विषयको छनोटमा ${topics.size} मूल्याङ्कन मस्यौदा छन्।` : 'यस छनोटमा मूल्याङ्कन मस्यौदा छैन।';
  };
  const refreshClassProgress = () => {
    const body=field('progressRows');
    body.replaceChildren();
    if(!field('topic').value.trim()){
      field('classProgress').textContent='प्रगति हेर्न सिकाइ उपलब्धि छान्नुहोस्।';
      return;
    }
    let recorded=0;
    const roster=[...field('student').options];
    for(const student of roster){
      let observation={};
      try { observation=readRecord(student.value); } catch {}
      const entered=Boolean(observation.evidence);
      if(entered) recorded++;
      const row=body.insertRow();
      const open=document.createElement('button');
      open.type='button';
      open.className='btn alt';
      open.textContent=student.text;
      open.onclick=()=>{field('student').value=student.value;load();};
      row.insertCell().append(open);
      for(const value of [entered?'राखिएको':'बाँकी',observation.date,observation.level]) row.insertCell().textContent=value||'—';
    }
    field('classProgress').textContent=`${recorded}/${roster.length} विद्यार्थीको मस्यौदा राखिएको छ।`;
  };
  const today = () => attendanceAdToBs(attendanceNepalTodayAD());
  let appendObservation = false;
  const showHistory = record => {
    const history = field('history');
    history.replaceChildren();
    for (const item of [...(record.history || []), ...(record.evidence ? [record] : [])].reverse()) {
      const row = history.insertRow();
      for (const value of [item.date, item.method, item.level, item.evidence, item.feedback]) row.insertCell().textContent = value || '—';
    }
  };
  let schoolReadSequence = 0;
  let annualReadSequence=0;
  let annualPrintSnapshot=null;
  let schoolSavePending = false;
  const canShow = () => dialog.isConnected && (context ? context.host.isConnected : dialog.open) && auth.currentUser?.uid===owner && (!context?.reportOnly || cdcSchoolReportAccess()) && (!embedded||context.parentCurrent());
  const schoolSelection = () => {
    const [,,cl,subject,studentId,period] = scope();
    const student = assessmentStudents.find(st=>st.id===studentId);
    if(!student || !cl || !subject || classNoFromName(student.class??student.className)!==cl) return null;
    return {studentId,className:String(student.class??student.className),subject,
      section:String(student.section??''),academicYear:year,period};
  };
  // The subject summary uses exactly the outcome keys of the corresponding
  // entry form. No assessment is invented from missing or unclassified data.
  let summarySequence=0,summarySnapshot=null;
  const summaryGrade=percent=>Number(field('class').value)<=3&&Number(year)<2084?cdcLower2076Grade(percent):[[90,'A+'],[80,'A'],[70,'B+'],[60,'B'],[50,'C+'],[40,'C'],[35,'D'],[0,'NG']].find(([min])=>percent>=min)?.[1]||'—';
  function summaryCatalogue(grade,subjectKey,theme){
    const unit=theme.unit,lower=Number(grade)<=3;
    if(!lower)return {unit,titles:(cdcVerifiedOutcomes[grade+':'+subjectKey]||[]).filter(([u])=>normalizeTitle(u)===normalizeTitle(unit)).map(([,title])=>title)};
    if(revisedPrimaryYear){
      const form=subjectKey==='mathematics'?cdcRevisedMathForms[grade+':'+unit]:null;
      return {unit,titles:form?form.rows.map(([,ne])=>ne):[]};
    }
    if(subjectKey==='nepali'){
      const forms=grade==='1'?cdcPrimaryNepaliForms:cdcNepaliThemeForms[grade]||{};
      const match=Object.entries(forms).find(([key,form])=>(form.displayTitle||key)===unit);
      return match?{unit:match[0],titles:primaryNepaliRows(match[1],match[0]).map(([,title])=>title)}:{unit,titles:[]};
    }
    if(subjectKey==='english'){
      const match=Object.entries(cdcPrimaryEnglishForms[grade]||{}).find(([key,form])=>form.name===unit);
      return match?{unit:match[0],titles:primaryEnglishRows(match[1],match[0]).map(([,title])=>title)}:{unit,titles:[]};
    }
    if(subjectKey==='mathematics'){
      const form=cdcLegacyMathRubrics[grade+':'+unit];
      return {unit,titles:form?form.rows.map(row=>row.ne):[]};
    }
    return {unit,titles:[]};
  }
  function clearSubjectSummary(){
    summarySequence++;summarySnapshot=null;
    field('subjectSummaryPanel').hidden=!context||embedded;
    field('printSubjectSummary').disabled=true;
    for(const name of ['subjectSummaryHead','subjectSummaryRows','subjectSummaryFoot'])field(name).replaceChildren();
    field('subjectSummaryStatus').textContent='';field('readSubjectSummary').disabled=!schoolSelection();
  }
  function renderSubjectSummary(records,binaryRecords=[]){
    if(!context||!schoolSelection()||!canShow())return;
    const grade=field('class').value,subject=field('subject').value,key=cdcAssessmentSubjectKey(subject),en=language()==='en';
    const label=(ne,eng)=>en?eng:ne;
    const subjectLabel=field('subject').selectedOptions[0]?.text||subject;
    field('subjectSummaryTitle').textContent=en?'Grade '+grade+': '+subjectLabel+' — Summative Learning Achievement Assessment Record':'कक्षा '+grade+' : '+subjectLabel+' विषयको समष्टिगत सिकाइ उपलब्धि मूल्याङ्कन अभिलेख';
    field('subjectSummaryIdentity').textContent=label('विद्यार्थी: ','Student: ')+(field('student').selectedOptions[0]?.text||'')+' | '+label('शैक्षिक सत्र: ','Academic year: ')+year;
    field('subjectSummarySign').textContent=label('शिक्षकको दस्तखत __________  मिति __________  अभिभावकको दस्तखत __________  मिति __________',"Teacher's Signature __________  Date __________  Parent's Signature __________  Date __________");
    const head=field('subjectSummaryHead'),body=field('subjectSummaryRows'),foot=field('subjectSummaryFoot');
    head.replaceChildren();body.replaceChildren();foot.replaceChildren();
    const headings=en?['S.N.','Name of the Unit / Lesson','Number of Learning Achievements (NLA)','Full Marks / Maximum Marks (NLA × 4)','Obtained Marks','Percentage','Grade']:['क्र.सं. / S.N.','पाठ/विषयक्षेत्र / Lesson or Unit','सिकाइ उपलब्धि सङ्ख्या / NLA','पूर्णाङ्क / Full Marks','प्राप्ताङ्क / Obtained Marks','प्रतिशत / Percentage','ग्रेड / Grade'];
    if(language()==='ne')headings.splice(0,7,'क्र.सं.','पाठ/विषयक्षेत्र','सिकाइ उपलब्धि सङ्ख्या','पूर्णाङ्क','प्राप्ताङ्क','प्रतिशत','ग्रेड');
    const header=head.insertRow();for(const name of headings){const th=document.createElement('th');th.textContent=name;header.append(th);}
    const ordered=items=>[...items].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||(b.createdAt?.toMillis?.()??0)-(a.createdAt?.toMillis?.()??0));
    const regular=ordered(records),binary=ordered(binaryRecords);
    const themes=cdcThemeMarkRows(grade,key,year),calculated=[];
    const digits=value=>language()==='ne'?String(value).replace(/[0-9]/g,d=>'०१२३४५६७८९'[Number(d)]):String(value);
    const put=(parent,values)=>{const row=parent.insertRow();for(const value of values)row.insertCell().textContent=value===null?'—':digits(value);return row;};
    for(const [i,theme] of themes.entries()){
      let scores=[],expected=theme.count,full=theme.fullMark;
      if(key==='serophero'){
        const form=cdcSeroSavedReportForm(grade,theme.unit,year);
        if(form&&!form.referenceOnly&&form.groups.length*4===full){
          scores=form.groups.map((_,j)=>{
            const id='cdc2076-g'+grade+'-'+(form.start+j);
            const items=binary.filter(o=>o.unit===theme.unit&&o.outcomeId===id&&Array.isArray(o.indicators)&&o.indicators.length===4&&o.indicators.every(v=>typeof v==='boolean'));
            const record=items.find(o=>o.stage==='support')||items.find(o=>o.stage==='regular');
            return record?record.indicators.filter(Boolean).length:null;
          });
          expected=form.groups.length;
        }
      }else{
        const cat=summaryCatalogue(grade,key,theme),titles=[...new Set(cat.titles)];
        if(titles.length===theme.count&&theme.fullMark===titles.length*4){
          scores=titles.map(title=>{
            const items=regular.filter(o=>normalizeTitle(o.unit)===normalizeTitle(cat.unit)&&o.topic===title&&Number.isInteger(o.level)&&o.level>=1&&o.level<=4);
            const record=items.find(o=>o.stage==='support')||items.find(o=>o.stage==='regular');
            return record?.level??null;
          });
        }
      }
      const assessed=scores.filter(v=>v!==null).length,complete=Number.isInteger(expected)&&expected>0&&scores.length===expected&&assessed===expected;
      const obtained=complete?scores.reduce((a,b)=>a+b,0):null,percent=complete&&full?100*obtained/full:null;
      // For lower-primary formats, the grade conversion is a review aid, not
      // a certified official equivalence. Unapproved forms remain blank.
      const gradeValue=percent===null?null:summaryGrade(percent);
      const row=put(body,[i+1,localized(theme.unit,theme.en),theme.count,full,obtained,percent===null?null:percent.toFixed(2)+'%',gradeValue]);
      row.title=label('मूल्याङ्कन भएका: ','Assessed: ')+assessed+' / '+(expected??'—');
      row.dataset.cdcSummaryAssessed=String(assessed);
      calculated.push({count:theme.count,full,obtained,complete});
    }
    const allCounts=calculated.length>0&&calculated.every(r=>Number.isInteger(r.count)&&Number.isInteger(r.full));
    const count=allCounts?calculated.reduce((n,r)=>n+r.count,0):null,full=allCounts?calculated.reduce((n,r)=>n+r.full,0):null;
    const allComplete=allCounts&&calculated.every(r=>r.complete);
    const obtained=allComplete?calculated.reduce((n,r)=>n+r.obtained,0):null,pct=allComplete&&full?100*obtained/full:null;
    put(foot,['',label('जम्मा / Total','Total'),count,full,obtained,pct===null?null:pct.toFixed(2)+'%',pct===null?null:summaryGrade(pct)]);
    field('subjectSummaryStatus').textContent=label('सुरक्षित नियमित वा थप सहायतापछिको अङ्कनबाट गणना। अपूर्ण वा स्रोत पुष्टि बाँकी भएका एकाइमा प्राप्ताङ्क/ग्रेड खाली राखिन्छ। समग्र प्रतिशत = कुल प्राप्ताङ्क ÷ कुल पूर्णाङ्क × १००। ग्रेड रूपान्तरण समीक्षा प्रति हो।','Calculated from saved regular or remedial ratings. Incomplete or unmapped units remain blank. Overall percentage uses total obtained marks divided by total maximum marks. Grade conversion is a review copy.');
    summarySnapshot={key:JSON.stringify(schoolSelection())};
    field('printSubjectSummary').disabled=!themes.length;
  }
  async function readSubjectSummary(){
    const selection=schoolSelection();if(!context||!selection||!canShow())return;
    if(cdcAssessmentSubjectKey(selection.subject)!=='serophero'){await field('readSchool').onclick();return;}
    const sequence=++summarySequence,current=()=>canShow()&&sequence===summarySequence&&JSON.stringify(selection)===JSON.stringify(schoolSelection());
    field('printSubjectSummary').disabled=true;field('readSubjectSummary').disabled=true;
    field('subjectSummaryStatus').textContent='अभिलेख पढ्दै…';
    try{
      const filters=Object.entries(assessmentReadScope(selection)).map(([k,v])=>where(k,'==',v));
      const snapshot=await getDocsFromServer(query(collection(db,'cdc_serofero_indicators'),...filters));
      if(current())renderSubjectSummary([],snapshot.docs.map(d=>d.data()));
    }catch{if(current())field('subjectSummaryStatus').textContent='समष्टिगत अभिलेख पढ्न सकिएन। अनुमति र जडान जाँच्नुहोस्।';}
    finally{if(current())field('readSubjectSummary').disabled=false;}
  }
  field('readSubjectSummary').onclick=readSubjectSummary;
  field('subjectSummaryPanel').addEventListener('toggle',()=>{if(field('subjectSummaryPanel').open&&!summarySnapshot)void readSubjectSummary();});
  const buildSubjectSummaryReport=()=>{
    if(!canShow()||!summarySnapshot||summarySnapshot.key!==JSON.stringify(schoolSelection())||inlinePending||field('printSubjectSummary').disabled)return null;
    const report=document.implementation.createHTMLDocument('CDC Subject Summary — Review copy');
    const style=report.createElement('style');style.textContent='@page{size:A4 landscape;margin:10mm}body{font:12px Arial,sans-serif;color:#111}h2{text-align:center;font-size:15px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #555;padding:5px;text-align:center}th:nth-child(2),td:nth-child(2){text-align:left}thead{display:table-header-group}tr{break-inside:avoid}tfoot{font-weight:bold}';report.head.append(style);
    for(const name of ['subjectSummaryTitle','subjectSummaryIdentity']){const p=report.createElement(name==='subjectSummaryTitle'?'h2':'p');p.textContent=field(name).textContent;report.body.append(p);}
    const table=report.importNode(field('subjectSummaryTable'),true);table.removeAttribute('style');report.body.append(table);
    for(const name of ['subjectSummarySign','subjectSummaryStatus']){const p=report.createElement('p');p.textContent=field(name).textContent;report.body.append(p);}
    return report;
  };
  field('printSubjectSummary').onclick=()=>exportCdcReport(buildSubjectSummaryReport(),field('reportFormat').value,'CDC-Subject-Summary-'+year,field('subjectSummaryStatus'));
  const lowerAnnual=grade=>['1','2','3'].includes(String(grade))&&Number(year)<2084;
  const annualAvailable=grade=>lowerAnnual(grade)||['4','5'].includes(String(grade));
  const annualColumns=grade=>lowerAnnual(grade)?['क्र. सं.','विषयक्षेत्र','पाठ्यघण्टा','समग्र उपलब्धि स्तर']:['क्र. सं.','विषय','पाठ्यघण्टा','सिकाइ उपलब्धि सङ्ख्या','समग्र उपलब्धिस्तर','कैफियत'];
  // Lower-primary assessment guide 2076, PDF pages 10, 13–14:
  // preserve the five subject rows and annual hours. Missing/ambiguous source
  // mappings or incomplete assessment must not produce a final achievement level.
  const lowerSubjects=[
    ['nepali','नेपाली भाषा',160],['mathematics','गणित',128],
    ['english','अङ्ग्रेजी भाषा',128],['serophero','हाम्रो सेरोफेरो',256],
    ['hamrodhunibeshi','मातृभाषा/स्थानीय विषय',160]
  ];
  function lowerAnnualAchievement(grade,key,records){
    const themes=cdcThemeMarkRows(grade,key,year);
    if(!themes.length)return {grade:null,reason:'स्रोत सूची बाँकी'};
    const latest=[...records].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||(b.createdAt?.toMillis?.()??0)-(a.createdAt?.toMillis?.()??0));
    let sum=0,assessed=0,expected=0,unmapped=false;
    for(const theme of themes){
      if(key==='serophero'){
        const form=cdcSeroSavedReportForm(grade,theme.unit,year);
        if(!form||form.referenceOnly||form.groups.length*4!==theme.fullMark){unmapped=true;continue;}
        for(let i=0;i<form.groups.length;i++){
          expected++;
          const id='cdc2076-g'+grade+'-'+(form.start+i);
          const items=latest.filter(o=>o.unit===theme.unit&&o.outcomeId===id&&Array.isArray(o.indicators)&&o.indicators.length===4&&o.indicators.every(v=>typeof v==='boolean'));
          const record=items.find(o=>o.stage==='support')||items.find(o=>o.stage==='regular');
          if(record){assessed++;sum+=record.indicators.filter(Boolean).length;}
        }
      }else{
        const cat=summaryCatalogue(grade,key,theme),titles=[...new Set(cat.titles)];
        if(!titles.length||titles.length!==theme.count||theme.fullMark!==titles.length*4){unmapped=true;continue;}
        for(const title of titles){
          expected++;
          const items=latest.filter(o=>normalizeTitle(o.unit)===normalizeTitle(cat.unit)&&o.topic===title&&Number.isInteger(o.level)&&o.level>=1&&o.level<=4);
          const record=items.find(o=>o.stage==='support')||items.find(o=>o.stage==='regular')||items.find(o=>!o.stage);
          if(record){assessed++;sum+=record.level;}
        }
      }
    }
    const percent=assessed?100*sum/(4*assessed):null;
    return {grade:!unmapped&&expected>0&&assessed===expected?cdcLower2076Grade(percent):null,reason:unmapped?'स्रोत सूची अपूर्ण':assessed!==expected?'अपूर्ण मूल्याङ्कन '+assessed+'/'+expected:'',percent};
  }
  function clearAnnualProgress(){
    annualReadSequence++;
    annualPrintSnapshot=null;
    field('printProgress').disabled=true;
    field('annualRows').replaceChildren();
    field('annualStatus').textContent='';
    field('annualAttendance').textContent='उपस्थिति: अभिलेख लोड गर्नुहोस्।';
    const selection=schoolSelection();
    const visible=!!context&&annualAvailable(field('class').value);
    field('annualTitle').textContent=lowerAnnual(field('class').value)?'प्रगति प्रतिवेदन — अनुसूची २ / Annual Progress':'प्रगति प्रतिवेदन — अनुसूची ४ / Annual Progress';
    field('annualHead').replaceChildren(...annualColumns(field('class').value).map(label=>{const th=document.createElement('th');th.textContent=label;return th;}));
    field('annualProgress').hidden=!visible;
    if(context)field('extraReports').hidden=!visible;
    field('readProgress').disabled=!selection||!visible;
    const st=assessmentStudents.find(s=>s.id===selection?.studentId);
    field('progressIdentity').textContent='विद्यार्थी: '+(field('student').selectedOptions[0]?.text||'')+'  |  कक्षा: '+field('class').value+'  |  रोल नं.: '+(st?.rollNo??'')+'  |  विद्यालय: '+(currentSchoolSettings.schoolNameNe||currentSchoolSettings.schoolName||'')+'  |  सङ्केत नं.: '+(currentSchoolSettings.iemisCode||'')+'  |  शैक्षिक सत्र: '+year;
  }
  field('readProgress').onclick=async()=>{
    const selection=schoolSelection(),grade=field('class').value;
    if(!context||!selection||!canShow()||!annualAvailable(grade))return;
    clearAnnualProgress();
    const sequence=annualReadSequence;
    const isCurrent=()=>canShow()&&sequence===annualReadSequence;
    field('readProgress').disabled=true;
    field('annualStatus').textContent='वार्षिक अभिलेख पढ्दै…';
    const st=assessmentStudents.find(s=>s.id===selection.studentId);
    const registry=context.subjectsFor(grade);
    try{
      let attendanceSummary=null;
      const attendancePromise=(async()=>{
        if(!readOnly&&!isAdmin()&&(!roleHas('class_teacher')||typeof classTeacherNames!=='function'||!classTeacherNames().includes(selection.className)))return 'उपस्थिति: हाजिरी हेर्ने अनुमति छैन।';
        try{
          const snapshot=await getDocsFromServer(query(collection(db,'attendance'),where('className','==',selection.className),where('attendanceType','==','daily'),where('academicYear','==',year)));
          const result=cdcAttendanceSummary(snapshot.docs.map(d=>d.data()),selection);
          attendanceSummary=result;
          if(!result.recordedDays)return 'उपस्थिति: दैनिक हाजिरी अभिलेख छैन।';
          return 'उपस्थिति: अभिलेख भएका कक्षा दिन '+result.recordedDays+' | विद्यार्थीको पुष्टि भएको हाजिरी दिन '+result.assessed+' | उपस्थित दिन '+result.present+' | अभिलेखअनुसार प्रतिशत '+(result.percentage===null?'—':result.percentage.toFixed(2)+'%')+(result.unresolved?' | अपूर्ण वा विवादित दिन '+result.unresolved:'');
        }catch{return 'उपस्थिति: हाजिरी अभिलेख पढ्न सकिएन।';}
      })();
      const lower=lowerAnnual(grade),lowerNotes=[];
      const rows=lower?await Promise.all(lowerSubjects.map(async ([key,label,hours],i)=>{
        const blank=reason=>{lowerNotes[i]=label+': '+reason;return [i+1,label,hours,'—'];};
        const matches=[...new Set(registry.filter(s=>cdcAssessmentSubjectKey(s)===key))];
        if(matches.length!==1)return blank(matches.length?'विषय दर्ता अस्पष्ट':'विषय दर्ता बाँकी');
        const subject=matches[0];
        if(!readOnly&&!cdcTeacherAssignment(currentUserRole,grade,subject,st))return blank('हेर्ने अनुमति छैन');
        try{
          const filters=Object.entries({...assessmentReadScope(selection),subject}).map(([k,v])=>where(k,'==',v));
          const snapshot=await getDocsFromServer(query(collection(db,key==='serophero'?'cdc_serofero_indicators':'cdc_observations'),...filters));
          const records=snapshot.docs.map(d=>d.data()).filter(o=>Object.entries({...assessmentReadScope(selection),subject}).every(([k,v])=>o[k]===v));
          const result=lowerAnnualAchievement(grade,key,records);
          if(!result.grade)return blank(result.reason||'मूल्याङ्कन बाँकी');
          return [i+1,label,hours,result.grade];
        }catch{return blank('अभिलेख पढ्न सकिएन');}
      })):await Promise.all(cdcUpperPrimarySubjects.map(async ([key,ne,en],i)=>{
        const label=key==='english'?en:ne;
        const hours=[5,5,5,5,5,3,4][i];
        const matches=[...new Set(registry.filter(s=>cdcAssessmentSubjectKey(s)===key))];
        if(matches.length!==1)return [i+1,label,hours,'—','—',matches.length?'विषय दर्ता अस्पष्ट':'विषय दर्ता बाँकी'];
        const subject=matches[0];
        if(!readOnly&&!cdcTeacherAssignment(currentUserRole,grade,subject,st))return [i+1,label,hours,'—','—','हेर्ने अनुमति छैन'];
        try{
          const {period,...annualScope}=selection;
          const filters=Object.entries({...annualScope,subject}).map(([k,v])=>where(k,'==',v));
          const snapshot=await getDocsFromServer(query(collection(db,'cdc_observations'),...filters));
          const result=cdcAnnualSubjectAchievement(snapshot.docs.map(d=>d.data()),cdcVerifiedOutcomes[grade+':'+key]||[]);
          const gradeText=result.grade===null?'—':result.grade+' ('+(result.point===null?'—':result.point.toFixed(1))+')';
          return [i+1,label,hours,result.assessed,gradeText,result.percentage===null?'अभिलेख छैन':result.percentage.toFixed(2)+'% · '+(result.complete?'सूचीअनुसार पूर्ण':result.expected?('प्रारम्भिक '+result.assessed+'/'+result.expected):'स्थानीय सूची पुष्टि बाँकी')];
        }catch{return [i+1,label,hours,'—','—','अभिलेख पढ्न सकिएन'];}
      }));
      const attendance=await attendancePromise;
      if(!isCurrent())return;
      field('annualAttendance').textContent=attendance;
      for(const values of rows){const row=field('annualRows').insertRow();for(const value of values)row.insertCell().textContent=String(value);}
      field('annualStatus').textContent=lower?'२०७६ मार्गदर्शन: अपूर्ण वा स्रोत पुष्टि बाँकीको अन्तिम स्तर खाली। '+lowerNotes.filter(Boolean).join(' | '):'सबै अवधिको पछिल्लो वैध अङ्कनबाट प्रति उपलब्धि एक पटक गणना। अपूर्ण सूचीको ग्रेड प्रारम्भिक मात्र हो।';
      annualPrintSnapshot={selectionKey:JSON.stringify(selection),rows,attendance,attendanceSummary,grade,lower,lowerNotes:lowerNotes.filter(Boolean),address:currentSchoolSettings.schoolAddressNe||currentSchoolSettings.schoolAddress||currentSchoolSettings.address||'',studentName:field('student').selectedOptions[0]?.text||'',roll:st?.rollNo??'',school:currentSchoolSettings.schoolNameNe||currentSchoolSettings.schoolName||'',schoolCode:currentSchoolSettings.iemisCode||'',year};
      field('printProgress').disabled=false;
    }finally{if(isCurrent())field('readProgress').disabled=false;}
  };
  // Annex 4, supplied CDC 2083 guide, printed p.148. Print a review copy;
  // recorded attendance days are not the verified school operating calendar.
  const buildAnnualReport=()=>{
    const snap=annualPrintSnapshot;
    if(!canShow()||!snap||snap.selectionKey!==JSON.stringify(schoolSelection())||inlinePending||dialog.querySelector('[data-cdc-grid-editor]'))return null;
    const report=document.implementation.createHTMLDocument('CDC Annual Progress — Review copy');
    report.documentElement.lang='ne';
    const style=report.createElement('style');
    style.textContent='@page{size:A4 portrait;margin:12mm}body{font:12px Arial,"Noto Sans Devanagari",sans-serif;color:#111;margin:0}h2,h3{text-align:center;margin:5px 0}h3{text-decoration:underline}.meta{display:grid;grid-template-columns:2fr 1fr 1fr;gap:10px;margin:18px 0 8px}.meta p{margin:0}table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border:1px solid #222;padding:9px 5px;vertical-align:middle}th{font-weight:600;text-align:center}td:nth-child(1),td:nth-child(3),td:nth-child(4),td:nth-child(5){text-align:center}tr{break-inside:avoid}thead{display:table-header-group}.sign{display:flex;justify-content:space-between;margin-top:44px;text-align:center}.note{font-size:10px;margin-top:12px}';
    report.head.append(style);
    const add=(tag,value,host=report.body)=>{const e=report.createElement(tag);e.textContent=value;host.append(e);return e;};
    add('h2',snap.lower?'अनुसूची २: विद्यार्थीको सिकाइ उपलब्धिको प्रतिवेदन':'अनुसूची ४ : विद्यार्थीको समग्र प्रगति प्रतिवेदनको ढाँचा');
    add('h3',snap.lower?'विद्यार्थीको प्रगति प्रतिवेदन':'प्रगति प्रतिवेदन');
    const meta=report.createElement('div');meta.className='meta';report.body.append(meta);
    const a=snap.attendanceSummary;
    const identity=snap.lower?['विद्यालयको नाम: '+snap.school,'ठेगाना: '+snap.address,'सङ्केत नं.: '+snap.schoolCode,'विद्यार्थीको नाम: '+snap.studentName,'कक्षा: '+snap.grade,'परिचय नं./रोल नं.: '+snap.roll,'अध्ययन गरेको वर्ष: '+snap.year,'विद्यालय सञ्चालन भएको दिन: ______','उपस्थित भएको दिन: '+(a&&a.assessed?a.present:'______'),'उपस्थिति प्रतिशत: ______']:['विद्यार्थीको नाम: '+snap.studentName,'कक्षा: '+snap.grade,'रोल नं.: '+snap.roll,'विद्यालयको नाम: '+snap.school,'सङ्केत नं.: '+snap.schoolCode,'शैक्षिक सत्र: '+snap.year,'उपस्थिति: विद्यालय सञ्चालन भएको दिन: ______','उपस्थित भएको दिन: '+(a&&a.assessed?a.present:'______'),'प्रतिशत: ______'];
    for(const value of identity)add('p',value,meta);
    if(snap.lower)add('p','विषयक्षेत्रअनुसार विद्यार्थीको उपलब्धि स्तर:');
    const table=report.createElement('table');report.body.append(table);
    const head=table.createTHead().insertRow();
    for(const title of annualColumns(snap.grade))add('th',title,head);
    const body=table.createTBody();
    for(const values of snap.rows){const row=body.insertRow();for(const value of values)row.insertCell().textContent=String(value);}
    const signs=report.createElement('div');signs.className='sign';report.body.append(signs);
    for(const label of ['कक्षा शिक्षक','प्रधानाध्यापक','मिति']){const cell=report.createElement('div');add('p','…………………………',cell);add('p',label,cell);signs.append(cell);}
    if(snap.lower)add('p','उपलब्धि स्तर: A* (≥९०%), A (७५–९०% भन्दा कम), B (६०–७५% भन्दा कम), C (४५–६०% भन्दा कम), D (३०–४५% भन्दा कम), E (३०% भन्दा कम)।');
    const note=add('p',snap.lower?'समीक्षा प्रति — अपूर्ण वा स्रोत पुष्टि बाँकीको अन्तिम स्तर खाली। '+snap.lowerNotes.join(' | ')+'। सञ्चालन दिन र उपस्थिति प्रतिशत विद्यालयले पुष्टि गर्नुपर्नेछ।':'समीक्षा प्रति — अपूर्ण सूचीको ग्रेड प्रारम्भिक हो। सञ्चालन दिन र वार्षिक उपस्थिति प्रतिशत विद्यालयले पुष्टि गर्नुपर्नेछ।');note.className='note';
    add('p',snap.attendance).className='note';
    return report;
  };
  field('printProgress').onclick=()=>exportCdcReport(buildAnnualReport(),field('annualFormat').value,'CDC-Annual-Progress-'+year,field('annualStatus'));
  function exportCdcReport(report,format,filename,status){
    if(!report||!canShow()){status.textContent='पहिले सुरक्षित अभिलेख पढ्नुहोस्।';return;}
    try{
      if(format==='pdf'){
        const popup=window.open('','_blank');if(!popup)throw Error('Print खोल्न pop-up अनुमति दिनुहोस्।');
        popup.document.open();popup.document.write('<!doctype html>'+report.documentElement.outerHTML);popup.document.close();popup.focus();popup.print();
      }else cdcDownloadOffice(report,format,filename);
    }catch{status.textContent='फाइल तयार गर्न सकिएन। Print अनुमति र जडान जाँच्नुहोस्।';}
  }
  let portfolioSnapshot=null,portfolioBusy=false;
  const portfolioKey=()=>JSON.stringify([owner,year,field('class').value,field('student').value]);
  function clearPortfolio(){
    portfolioSnapshot=null;
    field('portfolioPreview').replaceChildren();
    field('portfolioExport').disabled=true;
    field('portfolioRead').disabled=!context||!schoolSelection();
    field('portfolioStatus').textContent='';
  }
  field('portfolioRead').onclick=async()=>{
    if(!context||!schoolSelection()||!canShow()||portfolioBusy||batchPrinting||inlinePending||schoolSavePending||dialog.querySelector('[data-cdc-grid-editor]'))return;
    const grade=field('class').value,studentId=field('student').value;
    const original={subject:field('subject').value,unit:field('unit').value,unitEn:field('unitEn').value,topic:field('topic').value};
    const student=assessmentStudents.find(s=>s.id===studentId),key=portfolioKey();
    if(!student)return;
    const status=field('portfolioStatus');
    clearPortfolio();portfolioBusy=true;dialog.inert=true;field('portfolioRead').disabled=true;
    let report=null,problem='',missing=[],count=0;
    const stillHere=()=>canShow()&&field('class').value===grade;
    const makeSection=(single,orientation,name)=>{
      if(!report){
        report=document.implementation.createHTMLDocument('CDC Student Portfolio — Review copy');
        const style=report.createElement('style');
        style.textContent='@page{size:A4 landscape;margin:10mm}@page portfolioPortrait{size:A4 portrait;margin:12mm}body{font:12px Arial,"Noto Sans Devanagari",sans-serif;color:#111}h1,h2,h3{text-align:center}table{border-collapse:collapse;width:100%}th,td{border:1px solid #555;padding:5px;vertical-align:middle}thead{display:table-header-group}tr{break-inside:avoid}.cdc-pupil{break-before:page;page-break-before:always}.cdc-pupil:first-child{break-before:auto;page-break-before:auto}.cdc-pupil[data-page-orientation="portrait"]{page:portfolioPortrait}.meta{display:grid;grid-template-columns:2fr 1fr 1fr;gap:8px}.sign{display:flex;justify-content:space-between;margin-top:35px}.note{font-size:10px}';
        report.head.append(style);
      }
      const page=report.createElement('section');page.className='cdc-pupil';page.dataset.pageOrientation=orientation;page.dataset.sheetName=name;
      for(const node of single.body.childNodes)page.append(report.importNode(node,true));
      report.body.append(page);count++;
    };
    try{
      const role=await assessmentRole();
      if(!stillHere()||portfolioKey()!==key||(!isAdmin()&&role?.active!==true))throw Error('Login वा अनुमति परिवर्तन भयो।');
      const allowed=[...field('subject').options].map(o=>({value:o.value,label:o.text})).filter(o=>o.value&&(isAdmin()||role?.roles?.includes('viewer')||cdcTeacherAssignment(role,grade,o.value,student)));
      if(!allowed.length)throw Error('हेर्न मिल्ने विषय छैन।');
      // Use the same per-subject read and source-specific summary as the main form.
      for(const [i,subject] of allowed.entries()){
        if(!stillHere())throw Error('छनोट परिवर्तन भयो।');
        field('subject').value=subject.value;refreshStudents();field('student').value=studentId;load();
        if(field('student').value!==studentId||!schoolSelection())throw Error('विद्यार्थी छनोट मिलेन।');
        status.textContent='विषय अभिलेख पढ्दै… '+(i+1)+' / '+allowed.length;
        await readSubjectSummary();
        if(!stillHere()||portfolioKey()!==key||field('subject').value!==subject.value)throw Error('छनोट परिवर्तन भयो।');
        if(!summarySnapshot||summarySnapshot.key!==JSON.stringify(schoolSelection()))throw Error('विषय अभिलेख पढ्न सकिएन: '+subject.label);
        const single=buildSubjectSummaryReport();
        if(single)makeSection(single,'landscape',subject.label);
        else missing.push(subject.label);
      }
      // Existing CDC Annex 4 applies only to Grades 4–5 in this implementation.
      field('subject').value=original.subject;refreshStudents();field('student').value=studentId;load();
      if(annualAvailable(grade)){
        status.textContent='वार्षिक प्रगति प्रतिवेदन पढ्दै…';
        await field('readProgress').onclick();
        if(!stillHere()||portfolioKey()!==key)throw Error('छनोट परिवर्तन भयो।');
        const annual=buildAnnualReport();if(annual)makeSection(annual,'portrait','Annual Progress');else missing.push('वार्षिक प्रगति प्रतिवेदन');
      }
      if(!report)throw Error('स्रोत पुष्टि भएको प्रतिवेदन उपलब्ध छैन।');
    }catch(error){problem=error.message||'Portfolio तयार भएन।';}
    finally{
      if(stillHere()){
        field('subject').value=original.subject;refreshStudents();field('student').value=studentId;
        field('unit').value=original.unit;field('unitEn').value=original.unitEn;field('topic').value=original.topic;load();
        if(schoolSelection()&&original.unit&&!field('gridRead').hidden)await field('gridRead').onclick();
        if(stillHere()&&portfolioKey()===key&&!problem&&report){
          portfolioSnapshot={key,report};
          for(const page of report.body.children)field('portfolioPreview').append(document.importNode(page,true));
          field('portfolioExport').disabled=false;
          status.textContent=count+' प्रतिवेदन तयार। '+(missing.length?'स्रोत/ढाँचा बाँकी: '+missing.join(', ')+'। ':'')+(!isAdmin()&&!roleHas('viewer')?'तोकिएको विषयमा सीमित। ':'')+'अपूर्ण अङ्कनलाई खाली राखिएको छ।';
        }else if(stillHere())status.textContent=problem||'छनोट परिवर्तन भयो।';
      }
      portfolioBusy=false;dialog.inert=false;if(canShow())field('portfolioRead').disabled=!schoolSelection();
    }
  };
  field('portfolioExport').onclick=()=>{
    if(!portfolioSnapshot||portfolioSnapshot.key!==portfolioKey()||portfolioBusy||!canShow())return;
    exportCdcReport(portfolioSnapshot.report,field('portfolioFormat').value,'CDC-Portfolio-Class-'+field('class').value+'-'+year,field('portfolioStatus'));
  };
  const clearSchoolResults = () => {
    if(!portfolioBusy)clearPortfolio();
    clearSubjectSummary();clearAnnualProgress();
    schoolReadSequence++;
    field('schoolRows').replaceChildren();
    annexObservations=[];
    annexReadSelection=null;
    seroReadSequence++;seroRecords=[];seroReadKey=null;
    field('printStatus').textContent='';
    field('gridStatus').textContent='';
    renderAnnex();
    field('schoolStatus').textContent='';
    field('readSchool').disabled=!schoolSelection();
    field('saveSchool').disabled=readOnly||schoolSavePending||!schoolSelection();
  };
  // Print the selected, freshly read school record only. Never include editor
  // fields, other students, hidden UI, or an unconfirmed/stale snapshot.
  const buildAssessmentPrint=()=>{
    if(primarySeroGuideReview())return null;
    const seroForm=primarySeroferoReference();
    const seroReady=!!seroForm&&!seroForm.referenceOnly&&year==='2083'&&!!schoolSelection()&&seroReadKey===seroScopeKey();
    if(inlinePending||dialog.querySelector('[data-cdc-grid-editor]')||!canShow()||!field('annexRows').rows.length||
      (seroForm?!seroReady:(!hasAnnexGrid()||!annexReadSelection||annexReadSelection!==JSON.stringify(schoolSelection()))))return null;
    const doc=document.implementation.createHTMLDocument('CDC Assessment — Review copy');
    doc.documentElement.lang=language()==='en'?'en':'ne';
    const style=doc.createElement('style');
    style.textContent='@page{size:A4 landscape;margin:10mm}body{font:11px Arial,"Noto Sans Devanagari",sans-serif;color:#111;margin:0}h1{text-align:center;font-size:16px;margin:0 0 8px}p{margin:5px 0;white-space:pre-wrap}table{width:100%;border-collapse:collapse;table-layout:auto}th,td{border:1px solid #111;padding:4px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{text-align:center}thead{display:table-header-group}tr{break-inside:avoid}tfoot{display:table-row-group}.review{font-size:10px;margin-top:8px}';
    doc.head.append(style);
    const title=doc.createElement('h1');title.textContent=field('annexTitle').textContent;doc.body.append(title);
    for(const name of ['annexIdentity','annexUnit']){
      const p=doc.createElement('p');p.textContent=field(name).textContent;doc.body.append(p);
    }
    const table=doc.importNode(field('annexTable'),true);table.removeAttribute('style');
    if(seroForm){
      // Allocate explicit widths to both stage dates and ratings. Compact short
      // forms without scaling the entire page or hiding any saved evidence.
      table.classList.add('sero-print');
      if(seroForm.groups.length<=6)table.classList.add('sero-compact');
      style.textContent+='table.sero-print{table-layout:fixed}table.sero-print .sero-date{white-space:nowrap;overflow-wrap:normal;text-align:center}table.sero-print th{overflow-wrap:normal;word-break:normal}table.sero-compact{font-size:10px;line-height:1.2}table.sero-compact th,table.sero-compact td{padding:2px 3px}table.sero-print tfoot{break-inside:avoid}';
      const columns=doc.createElement('colgroup');
      for(const width of [7,17,25,6,7.5,4,6,7.5,4,16]){const col=doc.createElement('col');col.style.width=width+'%';columns.append(col);}
      table.prepend(columns);
      // Reconstruct printable values solely from saved records, never from live controls.
      const digits=n=>String(n).replace(/[0-9]/g,d=>'०१२३४५६७८९'[Number(d)]);
      const effective=[],stageScores=[[],[]];
      for(let stage=0;stage<2;stage++){
        const indicators=[...table.querySelectorAll('[data-cdc-sero-indicator="'+stage+'"]')];
        const dates=[...table.querySelectorAll('[data-cdc-sero-date="'+stage+'"]')];
        const scores=[...table.querySelectorAll('[data-cdc-sero-score="'+stage+'"]')];
        const methods=[...table.querySelectorAll('[data-cdc-sero-used-tool="'+stage+'"]')];
        if(indicators.length!==seroForm.groups.length*4||dates.length!==seroForm.groups.length||scores.length!==seroForm.groups.length||methods.length!==indicators.length)return null;
        for(let i=0;i<seroForm.groups.length;i++){
          const record=seroLatest('cdc2076-g'+field('class').value+'-'+(seroForm.start+i),stage?'support':'regular');
          for(let j=0;j<4;j++){
            indicators[i*4+j].replaceWith(doc.createTextNode(record?(record.indicators[j]?'✓':'×'):'—'));
            const method=Array.isArray(record?.usedTools)&&typeof record.usedTools[j]==='string'?record.usedTools[j]:'';
            methods[i*4+j].replaceWith(doc.createTextNode(method?(stage?'थप सहायता: ':'नियमित: ')+method:''));
          }
          dates[i].parentElement.classList.add('sero-date');
          dates[i].replaceWith(doc.createTextNode(record?digits(record.date):'—'));
          const score=record?record.indicators.filter(Boolean).length:null;
          scores[i].textContent=score===null?'—':digits(score);
          if(score!==null)stageScores[stage].push(score);
          if(stage===0||record)effective[i]=score;
        }
      }
      for(const [stage,scores] of stageScores.entries()){
        const cell=table.querySelector('[data-cdc-sero-stage-average="'+stage+'"]');if(!cell)return null;
        cell.textContent=scores.length===seroForm.groups.length?digits((scores.reduce((a,b)=>a+b,0)/scores.length).toFixed(2)):'—';
        cell.removeAttribute('data-cdc-sero-stage-average');
      }
      table.querySelectorAll('[data-cdc-sero-save],[data-cdc-sero-use-suggested]').forEach(button=>button.remove());
      table.querySelectorAll('[data-cdc-sero-score]').forEach(cell=>cell.removeAttribute('data-cdc-sero-score'));
      const foot=table.tFoot?.rows[0];if(!foot||foot.cells.length!==2)return null;
      const complete=effective.filter(v=>v!==null),sum=complete.reduce((a,b)=>a+b,0);
      foot.cells[0].textContent='सुरक्षित अभिलेख — औसत अङ्क';
      foot.cells[1].textContent=(complete.length===seroForm.groups.length?digits((sum/complete.length).toFixed(2)):'—')+' | पूरा: '+digits(complete.length)+' / '+digits(seroForm.groups.length);
    }
    table.querySelectorAll('[data-cdc-grid-edit],[data-cdc-grid-date],[data-cdc-grid-rating]').forEach(control=>control.remove());
    table.querySelectorAll('button').forEach(button=>button.replaceWith(doc.createTextNode(button.textContent)));
    table.querySelectorAll('[data-cdc]').forEach(node=>node.removeAttribute('data-cdc'));
    table.removeAttribute('data-cdc');doc.body.append(table);
    // The Serofero footer already contains both signature lines.
    for(const name of seroForm?['annexStatus']:['annexSign','annexStatus']){
      const p=doc.createElement('p');p.textContent=field(name).textContent;doc.body.append(p);
    }
    const note=doc.createElement('p');note.className='review';note.textContent=seroForm?'समीक्षा प्रति — सुरक्षित सूचक अभिलेख मात्र। मूल फारामसँग छपाइको अन्तिम प्रमाणीकरण बाँकी। शैक्षिक सत्र: '+year+' | '+({'First Term':'प्रथम त्रैमासिक','Second Term':'द्वितीय त्रैमासिक','Final Term':'वार्षिक','Annual':'निरन्तर मूल्याङ्कन'}[field('period').value]||''):'Review copy — CDC layout verification pending. Academic year: '+year+' | '+field('period').value;doc.body.append(note);
    return doc;
  };
  field('printForm').onclick=()=>{
    const doc=buildAssessmentPrint();
    if(!doc){field('printStatus').textContent='पहिले विद्यालयको अभिलेख पढ्नुहोस्।';return;}
    const format=field('exportFormat').value;
    if(format!=='pdf'){
      try{cdcDownloadOffice(doc,format,'CDC-Class-'+field('class').value+'-'+year);field('printStatus').textContent='फाइल तयार भयो।';}
      catch{field('printStatus').textContent='फाइल तयार गर्न सकिएन।';}
      return;
    }
    const popup=window.open('','_blank');
    if(!popup){field('printStatus').textContent='Print खोल्न pop-up अनुमति दिनुहोस्।';return;}
    popup.document.open();popup.document.write('<!doctype html>'+doc.documentElement.outerHTML);popup.document.close();
    popup.focus();popup.print();
  };
  // Batch uses the exact saved-only single-pupil renderer, not a second template.
  // It prints the selected class/subject/theme for every visible eligible pupil.
  field('printAll').onclick=async()=>{
    const status=field('batchPrintStatus');
    if(!context||batchPrinting||portfolioBusy||inlinePending||schoolSavePending||dialog.querySelector('[data-cdc-grid-editor]')||!canShow()||field('printAll').disabled){status.textContent='पहिले खुला मूल्याङ्कन सुरक्षित वा बन्द गर्नुहोस्।';return;}
    const student=field('student'),original=student.value;
    const ids=[...student.options].map(o=>o.value).filter(Boolean);
    const unit=field('unit').value,unitEn=field('unitEn').value,topic=field('topic').value;
    const grade=field('class').value,subject=field('subject').value;
    if(!ids.length||!unit)return;
    if(!window.confirm('छानिएको कक्षा, विषय र विषयक्षेत्रका '+ids.length+' विद्यार्थीको सुरक्षित अभिलेख मात्र छापिनेछ। नसुरक्षित प्रविष्टि भए पहिले Save गर्नुहोस्। अगाडि बढ्ने?'))return;
    const format=field('exportFormat').value;
    const popup=format==='pdf'?window.open('','_blank'):null;
    if(format==='pdf'&&!popup){status.textContent='Print खोल्न pop-up अनुमति दिनुहोस्।';return;}
    setReadUnit(unit);batchPrinting=true;dialog.inert=true;field('printAll').disabled=true;
    let report=null,success=false,problem='';
    const current=()=>canShow()&&field('class').value===grade&&field('subject').value===subject;
    const choose=id=>{
      student.value=id;field('topic').value='';field('unit').value=unit;field('unitEn').value=unitEn;
      load();
    };
    try{
      for(const [i,id] of ids.entries()){
        if(!current()||popup?.closed)throw Error('छनोट परिवर्तन भयो।');
        choose(id);
        if(student.value!==id||field('unit').value!==unit||!schoolSelection())throw Error('विद्यार्थी वा विषयक्षेत्र मिलेन।');
        status.textContent='अभिलेख पढ्दै… '+(i+1)+' / '+ids.length;
        await field('gridRead').onclick();
        if(!current()||student.value!==id||field('unit').value!==unit||popup?.closed)throw Error('छनोट परिवर्तन भयो।');
        const single=buildAssessmentPrint();
        if(!single||field('printForm').disabled)throw Error('सबै विद्यार्थीको सुरक्षित अभिलेख पढ्न सकिएन।');
        if(!report){
          report=single;
          const style=report.createElement('style');
          style.textContent='.cdc-pupil{break-before:page;page-break-before:always}.cdc-pupil:first-child{break-before:auto;page-break-before:auto}';
          report.head.append(style);
          const first=report.createElement('section');first.className='cdc-pupil';
          first.append(...Array.from(report.body.childNodes));report.body.append(first);
        }else{
          const page=report.createElement('section');page.className='cdc-pupil';
          for(const node of single.body.childNodes)page.append(report.importNode(node,true));
          report.body.append(page);
        }
      }
      if(!current()||!report||popup?.closed)throw Error('छपाइ रद्द भयो।');
      if(format==='pdf'){
        popup.document.open();popup.document.write('<!doctype html>'+report.documentElement.outerHTML);popup.document.close();
        popup.focus();popup.print();
      }else cdcDownloadOffice(report,format,'CDC-Class-'+grade+'-'+year+'-All-Students');
      success=true;
    }catch(error){problem=error.message||'PDF तयार भएन।';try{popup?.close();}catch{}}
    finally{
      setReadUnit('');
      if(current()){
        choose(original);field('topic').value=topic;load();
        if(schoolSelection()&&!field('gridRead').hidden)await field('gridRead').onclick();
        status.textContent=success?ids.length+' विद्यार्थीको A4 फाइल तयार भयो।':problem+' कुनै आंशिक फाइल निकालिएको छैन।';
      }
      batchPrinting=false;dialog.inert=false;
      if(canShow())renderAnnex();
    }
  };
  field('readSchool').onclick=async()=>{
    const selection=schoolSelection();
    if(!selection||!canShow()) {if(canShow())field('gridStatus').textContent='पहिले कक्षा, विषय र विद्यार्थी छान्नुहोस्।';return;}
    clearSchoolResults();
    const request=schoolReadSequence;
    const isLatest=()=>canShow()&&request===schoolReadSequence;
    field('readSchool').disabled=true;
    field('schoolStatus').textContent='विद्यालयको अभिलेख पढ्दै…';
    field('gridStatus').textContent='विद्यालयको अभिलेख पढ्दै…';field('gridRead').disabled=true;
    try {
      const filters=Object.entries(assessmentReadScope(selection)).map(([name,value])=>where(name,'==',value));
      const result=await getDocsFromServer(query(collection(db,'cdc_observations'),...filters));
      if(!isLatest()) return;
      const items=result.docs.map(record=>record.data()).sort((a,b)=>
        b.date.localeCompare(a.date)||(b.createdAt?.toMillis()??0)-(a.createdAt?.toMillis()??0));
      annexObservations=items;
      annexReadSelection=JSON.stringify(selection);
      renderAnnex();if(cdcAssessmentSubjectKey(selection.subject)!=='serophero')renderSubjectSummary(items);
      for(const item of items) {
        const row=field('schoolRows').insertRow();
        for(const value of [localized(item.unit,item.unitEn),
          localized(item.topic,item.topicAlt),item.date,item.method,item.level,item.evidence,item.feedback]) {
          row.insertCell().textContent=value||'—';
        }
      }
      field('schoolStatus').textContent=items.length
        ? `यस विद्यार्थी, विषय र अवधिमा ${items.length} अवलोकन छन्।` : 'यस छनोटमा विद्यालयको अभिलेख छैन।';
      field('gridStatus').textContent=readOnly?'अभिलेख पढियो। यो खाता हेर्न मात्र हो।':!field('unit').value.trim()?'अभिलेख पढियो। विषयक्षेत्र छान्नुहोस्।':'Entry तयार छ। मिति कोठामा थिच्नुहोस् वा अङ्कन १–४ छान्नुहोस्, त्यसपछि Save गर्नुहोस्।';
    } catch(error) {
      if(isLatest()){
        const code=String(error?.code||'');
        const message=code.endsWith('permission-denied')?'अभिलेख पढ्ने अनुमति छैन। विषय शिक्षकको कक्षा, विषय र सेक्सन Assignment जाँच्नुहोस्।':code.endsWith('failed-precondition')?'अभिलेख पढ्न आवश्यक Firebase व्यवस्था अपूरो छ। व्यवस्थापकलाई जानकारी दिनुहोस्।':'विद्यालयको अभिलेख पढ्न सकिएन। इन्टरनेट जडान जाँचेर Entry फेरि खोल्नुहोस्।';
        field('schoolStatus').textContent=message;field('gridStatus').textContent=message;
      }
    } finally {
      if(isLatest()){field('readSchool').disabled=false;field('gridRead').disabled=false;}
    }
  };
  field('saveSchool').onclick=async()=>{
    const selection=schoolSelection();
    if(readOnly||schoolSavePending||!selection||!canShow()) return;
    if(primarySeroGuideReview()||primarySeroferoReference()?.guideEntry){field('status').textContent='यस थिमको चार-सूचक फारामबाट मात्र मूल्याङ्कन सुरक्षित गर्नुहोस्।';return;}
    const status=field('status');
    const savingKey=key();
    const isCurrent=()=>canShow()&&key()===savingKey;
    schoolSavePending=true;
    field('saveSchool').disabled=true;
    try {
      const draft=readRecord();
      const title=titleValue();
      const values={unit:unitValue(),unitEn:field('unitEn').value.trim(),topicAlt:field('topicAlt').value.trim(),
        date:field('date').value.trim(),level:field('level').value,method:field('method').value,
        evidence:field('evidence').value,feedback:field('feedback').value};
      if(hasAnnexGrid())values.stage=field('stage').value;
      if(hasAnnexGrid()&&!['regular','support'].includes(values.stage)){status.textContent='मूल्याङ्कन चरण छान्नुहोस्।';return;}
      if(appendObservation||!title||!draft.evidence||Object.entries(values).some(([name,value])=>(draft[name]||'')!==value)) {
        status.textContent='पहिले देखिएको विवरण मस्यौदामा राख्नुहोस्।';return;
      }
      if(!['1','2','3','4'].includes(draft.level)) {
        status.textContent='सिकाइ स्तर १ देखि ४ सम्म छानेर मस्यौदा राख्नुहोस्।';return;
      }
      const observations=collection(db,'cdc_observations');
      const observation=draft.schoolId ? doc(observations,draft.schoolId) : doc(observations);
      if(!draft.schoolId) {
        draft.schoolId=observation.id;
        localStorage.setItem(savingKey,JSON.stringify(draft));
      }
      status.textContent='विद्यालयमा सुरक्षित गर्दै…';
      const payload={...selection,...values,topic:title,level:Number(draft.level),createdBy:owner};
      try {
        await setDoc(observation,{...payload,createdAt:serverTimestamp()});
      } catch(error) {
        if(!canShow()) return;
        // If the first attempt committed, the immutable record confirms the retry.
        const existing=(await getDocFromServer(observation)).data();
        if(!existing||!Object.entries(payload).every(([name,value])=>existing[name]===value)) throw error;
      }
      if(isCurrent()) {
        status.textContent='विद्यार्थीको मूल्याङ्कन विद्यालयमा सुरक्षित भयो।';
        await field('readSchool').onclick();
      }
    } catch {
      if(isCurrent()) status.textContent='विद्यालयमा सुरक्षित भएको पुष्टि भएन। मस्यौदाबाट फेरि प्रयास गर्नुहोस्।';
    } finally {
      schoolSavePending=false;
      if(canShow()) field('saveSchool').disabled=!schoolSelection();
    }
  };
  const load = () => {
    if(!embedded&&multiSnapshot&&multiSnapshot.key!==multiKey(multiSnapshot.mode))closeMulti();
    appendObservation = false;
    clearSchoolResults();
    const chosenUnit = [field('unit').value,field('unitEn').value];
    let record = {};
    field('status').textContent = '';
    refreshRecords();
    const requested = field('topic').value.trim();
    const matches = topicAliases.get(normalizeTitle(requested));
    if(matches?.size===1) {
      const canonical=[...matches][0];
      field('topic').value = language()==='en' ? localized(canonical,topicTranslations.get(canonical)) : canonical;
    }
    try { if(field('topic').value.trim()) record = readRecord(); }
    catch { field('status').textContent = 'मस्यौदा पढ्न सकिएन।'; }
    for(const name of ['unit','unitEn','topicAlt','level','method','evidence','feedback','stage']) field(name).value = record[name] || '';
    if(!record.unit) [field('unit').value,field('unitEn').value]=chosenUnit;
    field('topicAlt').value ||= topicTranslations.get(titleValue()) || '';
    field('date').value = record.date || today();
    showHistory(record);
    refreshRecords();
    refreshClassProgress();
    renderAnnex();
    field('themePick').value=units().some(([ne])=>ne===field('unit').value)?field('unit').value:'';
  };
  const resetTopic = () => {
    for(const name of ['topic','unit','unitEn']) field(name).value='';
    load();
  };
  const units = () => {
    const grade=field('class').value,subject=field('subject').value;
    const pairs=new Map(context?cdcEntryThemeOptions(grade,subject,year).map(({unit,en})=>[unit,en]):cdcVerifiedUnits(grade,subject));
    if(!context&&revisedPrimaryYear&&Number(grade)<=3&&cdcAssessmentSubjectKey(subject)==='mathematics'){
      pairs.clear();for(const {unit,en} of cdcEntryThemeOptions(grade,subject,year))pairs.set(unit,en);
    }
    for(const {unit,unitEn} of getCatalog())if(!pairs.has(unit))pairs.set(unit,unitEn);
    return [...pairs];
  };
  // Accept the source title as an alias, without changing stored unit identifiers.
  const unitDisplayTitle=unit=>context&&!revisedPrimaryYear&&field('class').value==='1'&&cdcAssessmentSubjectKey(field('subject').value)==='nepali'?(cdcPrimaryNepaliForms[unit]?.displayTitle||unit):unit;
  const unitMatches=(names,value)=>[...names,unitDisplayTitle(names[0])].some(name=>normalizeTitle(name)===normalizeTitle(value));
  const matchUnit = input => {
    const pair = field(input).value.trim() && units().find(names=>unitMatches(names,field(input).value));
    if(pair) [field('unit').value,field('unitEn').value]=pair;
    refreshRecords();
  };
  for(const input of ['unit','unitEn']) field(input).onchange=()=>{
    const other = input==='unit' ? 'unitEn' : 'unit';
    const selectedUnit=field(input).value.trim() && units().find(names=>unitMatches(names,field(input).value));
    if(input==='unitEn' && !selectedUnit && language()!=='en') return;
    field(other).value=input==='unitEn' && !selectedUnit ? field(input).value : '';
    matchUnit(input);
    load();
  };
  function refreshUnitSuggestions() {
    const verifiedUnits = units();
    const kinds=new Map(context?cdcEntryThemeOptions(field('class').value,field('subject').value,year).map(({unit,kind})=>[unit,kind]):[]);
    options('themePick',[['','छान्नुहोस्'],...verifiedUnits.map(([ne,en])=>[ne,unitDisplayTitle(localized(ne,en))+(context&&kinds.get(ne)==='manual'?' — पाठ्यक्रम / Curriculum':context&&kinds.get(ne)==='review'?' — समीक्षा / Review':'')])]);
    field('themePick').value=field('unit').value;
    const local=cdcAssessmentSubjectKey(field('subject').value)===cdcLocalSubject[0];
    field('localSubjectHelp').hidden=!local;
    field('themePick').disabled=local&&!verifiedUnits.length;
    field('localSubjectMessage').textContent=local?(verifiedUnits.length?'यस खाताको ब्राउजरमा थपिएको स्थानीय सूची उपलब्ध छ। स्थानीय पाठ्यक्रमसँग मिलाएर मात्र अङ्कन गर्नुहोस्।':'स्थानीय विषयको आधिकारिक एकाइ र सिकाइ उपलब्धि सूची प्रणालीमा जोडिएको छैन। अप्रमाणित सूची वा पूर्णाङ्क प्रयोग नगर्नुहोस्।')+(readOnly?' सुरक्षित अभिलेख हेर्न तलको बटन थिच्नुहोस्।':' तलको बटनबाट एकाइ, उपलब्धि, मिति, अङ्कन र प्रमाण भर्नुहोस्। प्रमाणित सूची भए Excel बाट प्रतिलिपि गरी थप्न सकिन्छ (यही ब्राउजर र खातामा मात्र)।'):'';
    field('localSubjectOpen').textContent=readOnly?'View Local Assessment Records':'Open Local Assessment';
    field('themePick').onchange=async()=>{
      if(!embedded&&!allowMatrixChange()){field('themePick').value=field('unit').value;return;}
      const pair=units().find(([ne])=>ne===field('themePick').value);
      [field('unit').value,field('unitEn').value]=pair||['',''];
      field('topic').value='';load();
      if(context&&!embedded&&entryMode==='class'&&pair){if(matrixSource().rows.length){await showMulti('class');return;}setEntryMode('single');}
      if(context&&pair&&!field('themeEntryHelp').hidden&&!field('themeManualOpen').hidden)openManualAssessment();
      if(context&&pair&&!field('annex3').hidden&&!field('gridRead').hidden&&schoolSelection())await field('gridRead').onclick();
    };
    field('unitCoverage').textContent = verifiedUnits.length
      ? `सुझावमा ${verifiedUnits.length} एकाइ छन्। एकाइ छानेपछि सम्बन्धित उपलब्धि हेर्नुहोस्।`
      : 'यस विषयका एकाइको सुझाव उपलब्ध छैन। एकाइ र सिकाइ उपलब्धि सम्बन्धित स्रोतबाट लेख्नुहोस्।';
    dialog.querySelector('#'+ownId('cdcUnitSuggestions')).replaceChildren(...units().flatMap(([ne,en])=>[
      ...(language()==='both' ? [...new Set([ne,en])].map(value=>new Option(localized(ne,en),value)) :
        [new Option(unitDisplayTitle(localized(ne,en)),unitDisplayTitle(localized(ne,en)))])
    ]));
  }
  function refreshStudents() {
    // CDC 2083 Table 2. Store the same numeric rating across subject languages.
    const levelNames = [['आधारभूतभन्दा कम','Below basic'],['आधारभूत','Basic'],['दक्ष','Proficient'],['उच्च','Advanced']];
    dialog.dataset.cdcSubjectKey=cdcAssessmentSubjectKey(field('subject').value);
    const english = language()==='en';
    field('levelRow').firstChild.textContent=english ? 'Learning level ' : 'सिकाइ स्तर ';
    options('level',[['',english ? 'Select' : 'छान्नुहोस्'],...levelNames.map(([ne,en],i)=>{
      const value=String(i+1);
      return [value,Number(field('class').value)>=4 ? value+' — '+localized(ne,en) : value];
    })]);
    field('unit').parentElement.hidden=language()==='en';
    field('unit').parentElement.firstChild.textContent=language()==='ne' ? 'एकाइ ' : 'एकाइ (नेपाली) ';
    field('unitEn').parentElement.firstChild.textContent=language()==='en' ? 'Unit ' : 'Unit in English ';
    field('topic').parentElement.firstChild.textContent=language()==='en' ? 'Learning outcome '
      : language()==='ne' ? 'सिकाइ उपलब्धि ' : 'सिकाइ उपलब्धि / Learning outcome ';
    field('topic').placeholder=language()==='en' ? 'Enter a learning outcome' : 'सिकाइ उपलब्धि लेख्नुहोस्';
    field('unitEn').parentElement.hidden=language()==='ne';
    field('topicAlt').parentElement.hidden=language()!=='both';
    field('catalogPanel').hidden=readOnly||language()!=='both';
    field('catalogText').value='';
    field('catalogSource').value='';
    field('catalogStatus').textContent='';
    refreshUnitSuggestions();
    const cl = field('class').value, subject = field('subject').value;
    const students = assessmentStudents.filter(st=>st.active!==false&&classNoFromName(st.class??st.className)===cl&&(readOnly||cdcTeacherAssignment(currentUserRole,cl,subject,st)));
    options('student',students.map(st=>[st.id,st.studentNameEnglish||st.nameEnglish||st.studentName||st.name||st.id]));
    field('save').disabled = readOnly || !subject || !students.length;
    resetTopic();
  }
  function refreshSubjects() {
    const cl = field('class').value;
    field('revisedCurriculumSource').hidden=!(Number(cl)>=1&&Number(cl)<=3);
    field('revisedCurriculumSource').textContent='कक्षा १–३ परिमार्जित पाठ्यक्रम २०८२ (लागू: शैक्षिक वर्ष २०८४)';
    field('levelRow').hidden = !cl;
    field('guide').textContent = Number(cl)<=3 ? 'विद्यार्थी मूल्याङ्कन मार्गदर्शन २०७६ (कक्षा १–३)' : 'विद्यार्थी मूल्याङ्कन मार्गदर्शन २०८३ (कक्षा ४–५)';
    field('guide').href = Number(cl)<=3 ? 'https://moecdc.gov.np/content/644/student-assessment-guide-for-basic-level-class/' : 'https://moecdc.gov.np/content/646/guide-to-student-assessment-in-basic-level/';
    field('curriculumSource').href = Number(cl)<=3
      ? 'https://giwmscdnone.gov.np/media/pdf_upload/Basic%20Level%20%28Grade%201-%203%29%20Curriculum_vtgf727.pdf'
      : 'https://moecdc.gov.np/content/203/basic-education-curriculum-2078-grade-4-5-compulsory/';
    const registered = cl ? (context ? context.subjectsFor(cl) : ledgerSubjectsForClass(cl,entryClassGroup(cl))) : [];
    const curriculum = Number(cl)<=3 ? cdcPrimarySubjects : cdcUpperPrimarySubjects;
    const subjects = curriculum.flatMap(([key,ne,en])=>{
      const mode=subjectLanguage(key);
      const label = mode==='en' ? en : mode==='ne' ? ne : ne+' / '+en;
      const matches = registered.filter(subject=>cdcAssessmentSubjectKey(subject)===key);
      const assigned = matches.find(subject=>readOnly||cdcTeacherAssignment(currentUserRole,cl,subject));
      if(assigned) return [[assigned,label]];
      return cl&&(isAdmin()||readOnly) ? [[ne,label]] : [];
    });
    options('subject',subjects);
    refreshStudents();
  }
  const classes = (context ? context.classes : [...getById('entryClass').options].map(o=>classNoFromName(o.value))).filter(n=>Number(n)>=1&&Number(n)<=5);
  options('class',[...new Set(classes)].map(n=>[n,'Class '+n]));
  function renderThemeSummary(){
    const grade=field('summaryClass').value,key=field('summarySubject').value,mode=subjectLanguage(key);
    const rows=cdcThemeMarkRows(grade,key,year),ne=mode==='ne',en=mode==='en';
    // Table 14, printed pp.27–28, 2076 curriculum: each grade has 25 numbered
    // class-level outcomes. Never use them to fill missing theme assessment rows.
    const curriculumVisible=key==='serophero'&&['1','2','3'].includes(grade)&&Number(year)<2084;
    field('seroCurriculumReference').hidden=!curriculumVisible;
    field('seroCurriculumTotal').textContent=curriculumVisible?'कक्षा '+({'1':'१','2':'२','3':'३'}[grade])+' — कक्षागत सिकाइ उपलब्धि: २५। थिमगत फारामको सूची छुट्टै छ।':'';
    const digits=n=>ne?String(n).replace(/[0-9]/g,d=>'०१२३४५६७८९'[Number(d)]):String(n);
    const label=(a,b)=>ne?a:en?b:a+' / '+b;
    const head=field('themeSummaryHead'),body=field('themeSummaryRows'),foot=field('themeSummaryFoot');
    head.replaceChildren();body.replaceChildren();foot.replaceChildren();
    const header=head.insertRow();
    for(const text of [label('क्र.स.','SN'),label('थिम / एकाइ','Theme / Unit'),label('सिकाइ उपलब्धि सङ्ख्या','Number of Learning Achievements'),label('पूर्णाङ्क','Full Marks'),...(key==='serophero'?[label('सूचक सङ्ख्या','Indicators')]:[]),label('स्रोत अवस्था','Source Status')]){
      const th=document.createElement('th');th.textContent=text;header.append(th);
    }
    const statuses={guideMatched:label('मूल मार्गदर्शन — सङ्ख्या मिलेको','Guide — count matched'),mapped:label('प्रणालीको स्रोत सूची','Mapped catalogue'),review:label('समीक्षा फाराम','Review form'),curriculum:label('पाठ्यक्रम नमुना — मार्गदर्शन मिलान बाँकी','Curriculum sample — guide comparison pending'),guideCounts:label('मार्गदर्शन २०७६ — गणना पुष्टि, प्रविष्टि बाँकी','2076 guide — counts verified, entry pending'),pending:label('पुष्टि बाँकी','Pending source'),revised:label('परिमार्जित सूची','Revised catalogue')};
    for(const [i,row] of rows.entries()){
      const tr=body.insertRow();
      const name=ne?row.unit:en?row.en||row.unit:[...new Set([row.unit,row.en].filter(Boolean))].join(' / ');
      for(const value of [digits(i+1),name,row.count===null?'—':digits(row.count),row.fullMark===null?'—':digits(row.fullMark),...(key==='serophero'?[row.indicators===null?'—':digits(row.indicators)]:[]),statuses[row.status]])tr.insertCell().textContent=value;
      const source=key==='serophero'&&Number(year)<2084?cdcSeroferoGuideCounts[grade]?.[row.unit]:cdcUpperGuidePage(grade,key,row.unit,year);
      if(source){const a=document.createElement('a');a.href=field(source.guide==='45'?'guidePdf45':'guidePdf13').href.split('#')[0]+'#page='+source.page;a.target='_blank';a.rel='noopener noreferrer';a.textContent=' — PDF '+digits(source.page);tr.cells[tr.cells.length-1].append(a);}
    }
    if(!rows.length){const cell=body.insertRow().insertCell();cell.colSpan=header.cells.length;cell.textContent=label('यस विषयको स्रोत सूची तयार छैन।','Source catalogue is not yet available.');}
    const known=rows.filter(row=>row.count!==null),total=known.reduce((sum,row)=>sum+row.count,0);
    const tr=foot.insertRow(),title=tr.insertCell();title.colSpan=2;title.textContent=label('सूचीकृत जम्मा (आंशिक हुन सक्छ)','Listed subtotal (may be partial)');
    tr.insertCell().textContent=known.length?digits(total):'—';tr.insertCell().textContent=known.length?digits(known.reduce((sum,row)=>sum+row.fullMark,0)):'—';
    if(key==='serophero')tr.insertCell().textContent=known.length?digits(known.reduce((sum,row)=>sum+(row.indicators||0),0)):'—';
    tr.insertCell().textContent=digits(known.length)+' / '+digits(rows.length);
    field('themeSummaryInfo').textContent=label('शैक्षिक सत्र','Academic year')+': '+digits(year)+' | '+label('सूची भएका थिम','Themes with counts')+': '+digits(known.length)+' / '+digits(rows.length)+' | '+label('मूल स्रोतसँग अन्तिम मिलान बाँकी हुन सक्छ।','Final source verification may be pending.');
  }
  function renderThemeCoverage(){
    const body=field('themeCoverageRows');body.replaceChildren();
    const put=(values)=>{const row=body.insertRow();for(const v of values)row.insertCell().textContent=v;return row;};
    let allKnown=0,allThemes=0,unlisted=0;
    for(const grade of ['1','2','3','4','5']){
      const subjects=Number(grade)<=3?cdcPrimarySubjects:cdcUpperPrimarySubjects;
      for(const [key,ne,en] of subjects){
        const mode=subjectLanguage(key),digits=n=>mode==='ne'?String(n).replace(/[0-9]/g,d=>'०१२३४५६७८९'[Number(d)]):String(n);
        const label=(a,b)=>mode==='ne'?a:mode==='en'?b:a+' / '+b;
        const rows=cdcThemeMarkRows(grade,key,year),known=rows.filter(row=>row.count!==null),review=known.filter(row=>['review','curriculum','guideCounts'].includes(row.status)).length;
        const total=known.reduce((sum,row)=>sum+row.count,0);
        const status=!rows.length?label('स्रोत सूची बाँकी','No source catalogue'):known.length!==rows.length?label('आंशिक सूची','Partial catalogue'):label('सूचीकृत — अन्तिम प्रमाणीकरण बाँकी','Mapped — final verification pending');
        const tr=put(['Class '+grade,mode==='ne'?ne:mode==='en'?en:ne+' / '+en,rows.length?digits(known.length)+' / '+digits(rows.length):'—',known.length?digits(total):'—',known.length?digits(known.reduce((sum,row)=>sum+row.fullMark,0)):'—',status+(review?' ('+digits(review)+' '+label('समीक्षा फाराम','review forms')+')':'')]);
        tr.dataset.cdcCoverageClass=grade;tr.dataset.cdcCoverageSubject=key;
        allKnown+=known.length;allThemes+=rows.length;if(!rows.length)unlisted++;
      }
    }
    field('themeCoverageInfo').textContent='उपलब्ध गणना भएका थिम: '+allKnown+' / '+allThemes+' | स्रोत सूची नै नभएका कक्षा-विषय: '+unlisted+'।';
  }
  function refreshThemeSummarySubjects(){
    const previous=field('summarySubject').value,grade=Number(field('summaryClass').value);
    const list=grade<=3?cdcPrimarySubjects:cdcUpperPrimarySubjects;
    options('summarySubject',list.map(([key,ne,en])=>[key,subjectLanguage(key)==='ne'?ne:subjectLanguage(key)==='en'?en:ne+' / '+en]));
    if(list.some(([key])=>key===previous))field('summarySubject').value=previous;
    renderThemeSummary();
  }
  options('summaryClass',['1','2','3','4','5'].map(n=>[n,'Class '+n]));
  field('summaryClass').value=field('class').value||'1';
  field('summaryClass').onchange=refreshThemeSummarySubjects;
  field('summarySubject').onchange=renderThemeSummary;
  if(!embedded){refreshThemeSummarySubjects();renderThemeCoverage();}
  let previousClass=field('class').value,previousSubject='',previousStudent='';
  const rememberSelection=()=>{previousClass=field('class').value;previousSubject=field('subject').value;previousStudent=field('student').value;};
  field('class').onchange=()=>{if(!embedded&&!allowMatrixChange()){field('class').value=previousClass;return;}closeMulti();refreshSubjects();rememberSelection();};
  field('subject').onchange=()=>{if(!embedded&&!allowMatrixChange()){field('subject').value=previousSubject;return;}closeMulti();refreshStudents();rememberSelection();};
  field('student').onchange=()=>{if(!embedded&&!allowMatrixChange()){field('student').value=previousStudent;return;}load();rememberSelection();if(context&&!embedded&&entryMode==='student')return showMulti('student');};
  field('period').onchange=()=>{if(!context)resetTopic();};
  field('next').onclick=()=>{
    const student=field('student');
    if(student.selectedIndex+1>=student.options.length){field('status').textContent='सूचीको अन्तिम विद्यार्थी।';return;}
    student.selectedIndex++;
    load();
  };
  field('today').onclick=()=>{field('date').value=today();};
  field('new').onclick=()=>{
    appendObservation=true;
    for(const name of ['level','method','evidence','feedback','stage']) field(name).value='';
    field('date').value=today();
    field('status').textContent='थप अवलोकन लेखेर मस्यौदा राख्नुहोस्।';
  };
  field('catalogSave').onclick=async()=>{
    const className=field('class').value, subject=field('subject').value;
    const targetKey=catalogKey();
    const source=field('catalogSource').value.trim();
    const status=field('catalogStatus');
    if(readOnly || !dialog.open || auth.currentUser?.uid!==owner) return;
    const button=field('catalogSave');
    button.disabled=true;
    try{
      if(!source) throw Error('आधिकारिक स्रोतको नाम वा URL राख्नुहोस्।');
      const incoming=parseCdcBilingualCatalog(field('catalogText').value);
      const role=await assessmentRole();
      if(!dialog.open||auth.currentUser?.uid!==owner||catalogKey()!==targetKey) return;
      if(!cdcTeacherAssignment(role,className,subject)) throw Error('यो विषयको assignment छैन।');
      const existing=getCatalog();
      const signatures=new Set(existing.map(({unit,unitEn,ne,en})=>JSON.stringify([unit,unitEn,ne,en])));
      const fresh=incoming.filter(({unit,unitEn,ne,en})=>!signatures.has(JSON.stringify([unit,unitEn,ne,en])));
      parseCdcBilingualCatalog([...existing,...fresh].map(({unit,unitEn,ne,en})=>[unit,unitEn,ne,en].join('\t')).join('\n'));
      localStorage.setItem(targetKey,JSON.stringify({rows:[...existing,...fresh.map(row=>({...row,source}))]}));
      refreshUnitSuggestions();
      refreshRecords();
      status.textContent=`${fresh.length} उपलब्धि थपिए।`;
    } catch(error){status.textContent=error.message||'सूची जोड्न सकिएन।';}
    finally{button.disabled=false;}
  };
  field('date').readOnly=readOnly;
  field('today').disabled=readOnly;
  field('new').disabled=readOnly;
  field('outcomePicker').onchange=()=>{
    const option=field('outcomePicker').selectedOptions[0];
    field('topic').value=option?.value ? (language()==='en' ? option.text : option.value) : '';
    load();
  };
  field('topic').onchange=load;
  field('records').onchange=()=>{
    const selected=field('records').value;
    if(!selected){resetTopic();return;}
    const [title,unit]=JSON.parse(selected);
    field('topic').value=title;
    field('unit').value=unit;
    field('unitEn').value=units().find(([ne])=>normalizeTitle(ne)===unit)?.[1] || (language()==='en' ? unit : '');
    load();
  };
  field('level').disabled=readOnly;
  field('stage').disabled=readOnly;
  field('method').readOnly=readOnly;
  for(const name of ['unit','unitEn','topicAlt']) field(name).readOnly=readOnly;
  for(const name of ['evidence','feedback']) field(name).readOnly=readOnly;
  field('save').onclick=async()=>{
    if(auth.currentUser?.uid!==owner||readOnly||field('save').disabled) return;
    if(primarySeroGuideReview()||primarySeroferoReference()?.guideEntry){field('status').textContent='यस थिमको चार-सूचक फारामबाट मात्र मूल्याङ्कन सुरक्षित गर्नुहोस्।';return;}
    if(!field('topic').value.trim()||!field('evidence').value.trim()) {
      field('status').textContent='सिकाइ उपलब्धि र देखिएको प्रमाण लेख्नुहोस्।';return;
    }
    const savingKey = key();
    field('save').disabled = true;
    try {
      const [,,cl,subject,studentId] = scope();
      const selectedStudent = assessmentStudents.find(st=>st.id===studentId);
      const role = await assessmentRole();
      if (!canShow() || key()!==savingKey) return;
      if (!selectedStudent || !cdcTeacherAssignment(role,cl,subject,selectedStudent)) {
        field('status').textContent='यो कक्षा, विषय वा सेक्शनको मूल्याङ्कन तपाईंलाई तोकिएको छैन।';
        return;
      }
      const supplied = attendanceDigitsToEnglish(field('date').value).trim();
      const normalized = supplied.split('-').map((part,i)=>i?attendancePad(part):part).join('-');
      let verified = false;
      try { verified = /^\d{4}-\d{1,2}-\d{1,2}$/.test(supplied) && attendanceAdToBs(attendanceBsToAd(normalized))===normalized; } catch {}
      if(!verified){field('status').textContent='मान्य नेपाली मिति YYYY-MM-DD ढाँचामा राख्नुहोस्।';return;}
      refreshRecords();
      const title = titleValue();
      const alternate = field('topicAlt').value.trim();
      const assignedTitles = topicAliases.get(normalizeTitle(alternate));
      if(alternate && assignedTitles && [...assignedTitles].some(existing=>existing!==title)){
        field('status').textContent='यो अर्को भाषाको शीर्षक अर्को उपलब्धिसँग जोडिएको छ। सूचीबाट सही उपलब्धि छान्नुहोस्।';return;
      }
      matchUnit('unit');
      const previous=readRecord();
      const {history: earlier = [], ...last} = previous;
      const record={date:normalized,unit:field('unit').value.trim(),unitEn:field('unitEn').value.trim(),topicAlt:alternate,level:field('level').value,
        method:field('method').value,evidence:field('evidence').value,feedback:field('feedback').value,
        history:appendObservation&&last.evidence?[...earlier,last]:earlier};
      if(hasAnnexGrid()){
        record.stage=field('stage').value;
        if(!['regular','support'].includes(record.stage)){field('status').textContent='मूल्याङ्कन चरण छान्नुहोस्।';return;}
        if(last.evidence&&last.stage!==record.stage&&!appendObservation)record.history=[...earlier,last];
      }
      if(last.schoolId&&!appendObservation&&Object.keys(record).every(name=>name==='history'||record[name]===(last[name]||''))) {
        record.schoolId=last.schoolId;
      }
      localStorage.setItem(key(),JSON.stringify(record));
      appendObservation=false;
      field('date').value=normalized;
      showHistory(record);
      refreshRecords();
      refreshClassProgress();
      field('status').textContent='विद्यार्थीको मूल्याङ्कन मस्यौदा राखियो।';
    } catch {field('status').textContent='Assignment पुष्टि गर्न वा मस्यौदा राख्न सकिएन। फेरि प्रयास गर्नुहोस्।';}
    finally { field('save').disabled = readOnly || !field('subject').value || !field('student').value; }
  };
  // Class/theme view uses independent copies of the existing CDC form, not
  // an alternative rating matrix. All student forms share the same page.
  // The original single-student editor and its PDF/Word/Excel paths are retained.
  let multiSnapshot=null,multiPanel=null,multiSequence=0,matrixBusy=false,matrixDirty=()=>false;
  let entryMode=context&&!context.reportOnly&&!embedded?'class':'single';
  const matrixRetries=new Map();
  const matrixAdmin=()=>!readOnly&&canShow()&&isAdmin()&&!roleHas('viewer');
  const matrixRecordKey=o=>JSON.stringify(Object.entries(o||{}).sort(([a],[b])=>a.localeCompare(b)));
  async function deleteMatrixRecords({grade,load,status,current,description}){
    if(!matrixAdmin()||!current()||!['1','2','3','4','5'].includes(grade))return;
    const showStatus=message=>{if(current()){status.textContent=message;status.scrollIntoView?.({block:'nearest',behavior:'smooth'});}};
    if(matrixBusy){showStatus('अर्को काम चलिरहेको छ।');return;}
    if(matrixDirty()&&!window.confirm('सुरक्षित नगरेका परिवर्तन छन्। ती त्यागेर अगाडि बढ्ने?')){showStatus('मेटाउने काम रद्द गरियो।');return;}
    matrixBusy=true;let removed=0,targets=[],progressTimer=null,confirmed=false;
    const originalStyle=status.style.cssText;
    const panel=status.parentElement;
    const locked=[...new Set([...['class','subject','student','themePick','showClassForms','showStudentThemes','showSingleForm'].map(field),...panel.querySelectorAll('button,input,select,textarea')])].map(el=>[el,el.disabled]);
    locked.forEach(([el])=>el.disabled=true);
    status.style.cssText='position:fixed;bottom:18px;left:12px;right:12px;margin:0;z-index:10000;padding:12px;border:2px solid #17466e;background:#fff;color:#17466e;border-radius:8px;box-shadow:0 3px 15px #0003;font-weight:700;white-space:normal;overflow-wrap:anywhere';
    status.setAttribute('aria-live','assertive');status.dataset.cdcDeletePending='true';
    showStatus('मेटाउन मिल्ने सुरक्षित मूल्याङ्कन खोज्दै…');
    try{
      targets=await load();
      if(!current()||!matrixAdmin())return;
      if(!targets.length){showStatus('यस कक्षा/छनोट र शैक्षिक वर्षमा मेटाउन मिल्ने सुरक्षित मूल्याङ्कन छैन।');return;}
      if(!window.confirm(description+' | शैक्षिक वर्ष '+year+' | '+targets.length+' अभिलेख (पुराना पुनर्मूल्याङ्कन समेत)। Backup राख्नुभएको छ? पुष्टि गरेपछि मेटिएका अभिलेख स्वतः फर्काउन सकिँदैन। मेटाउने?')){showStatus('मेटाउने काम रद्द गरियो। कुनै अभिलेख मेटिएको छैन।');return;}
      confirmed=true;
      showStatus('पुष्टि भयो। मूल्याङ्कन मेटाउँदै… 0 / '+targets.length);
      progressTimer=window.setInterval(()=>{if(current()&&matrixBusy)showStatus('Firestore बाट पुष्टि पर्खँदै… '+removed+' / '+targets.length+'। फेरि Delete नथिच्नुहोस्।');},10000);
      for(let offset=0;offset<targets.length;offset+=20){
        if(!current()||!matrixAdmin())throw Error('छनोट वा अनुमति परिवर्तन भयो।');
        const chunk=targets.slice(offset,offset+20);
        await runTransaction(db,async tx=>{
          const fresh=await Promise.all(chunk.map(d=>tx.get(d.ref)));
          if(!current()||!matrixAdmin())throw Error('छनोट वा अनुमति परिवर्तन भयो।');
          if(fresh.some((d,i)=>!d.exists()||matrixRecordKey(d.data())!==matrixRecordKey(chunk[i].data())))throw Error('अभिलेख परिवर्तन भएको छ। फेरि Load गर्नुहोस्।');
          chunk.forEach(d=>tx.delete(d.ref));
        },{maxAttempts:2});
        removed+=chunk.length;
        showStatus('मेटाइयो: '+removed+' / '+targets.length);
      }
      showStatus('मूल्याङ्कन सफलतापूर्वक मेटाइयो: '+removed+' / '+targets.length+'। विद्यार्थी विवरण सुरक्षित छ।');
    }catch(error){
      const reasons={'permission-denied':'Admin अनुमति वा Firestore Rules पुष्टि गर्नुहोस्।','failed-precondition':'डेटाबेस Query वा Index तयार छैन।','unavailable':'इन्टरनेट जडान वा Firestore उपलब्ध छैन।','aborted':'अर्को प्रयोगकर्ताले अभिलेख परिवर्तन गरेको हुन सक्छ। पुनः Load गर्नुहोस्।'};
      const code=String(error?.code||'').split('/').at(-1);
      showStatus('मेटाइयो: '+removed+' / '+targets.length+'। '+(reasons[code]||error?.message||'मेटाउन सकिएन।')+(code?' ('+code+')':''));
    }
    finally{
      if(progressTimer!==null)window.clearInterval(progressTimer);
      status.style.cssText=originalStyle;delete status.dataset.cdcDeletePending;
      locked.forEach(([el,was])=>el.disabled=was);
      matrixBusy=false;
      if(removed&&typeof clearCdcCoverageCache==='function')clearCdcCoverageCache();
      if(confirmed&&current()){
        const message=status.textContent;
        // Only reload after at least one committed deletion. A failed or uncertain
        // write is reported without silently reissuing any destructive operation.
        if(removed){closeMulti();await showMulti('class');}
        const next=multiPanel?.querySelector('[role="status"]')||status;
        next.textContent=message;next.setAttribute('aria-live','assertive');next.scrollIntoView?.({block:'nearest'});
      }
    }
  }
  async function classDeleteSnapshots(grade){
    const ne='०१२३४५६७८९'[Number(grade)],variants=[grade,ne,'Class '+grade,'Class '+ne,'कक्षा '+grade,'कक्षा '+ne];
    // Single-field query avoids depending on an undeployed composite index.
    // The academic-year guard is applied to every document before confirmation or write.
    const result=await Promise.all(['cdc_observations','cdc_serofero_indicators'].map(name=>getDocsFromServer(query(collection(db,name),where('className','in',variants)))));
    return result.flatMap(s=>s.docs).filter(d=>{const data=d.data();return d.ref&&data.academicYear===year&&variants.includes(data.className)&&classNoFromName(data.className)===grade;});
  }
  const setEntryMode=mode=>{
    entryMode=mode;
    field('student').parentElement.classList.toggle('cdc-class-hide-student',mode==='class'&&!embedded);
    for(const [name,value] of [['showClassForms','class'],['showStudentThemes','student'],['showSingleForm','single']])field(name).setAttribute('aria-pressed',String(mode===value));
    if(!embedded&&!context?.reportOnly)field('workspaceHint').textContent=mode==='class'?'कक्षा, विषय र थिम छान्नुहोस्। सबै विद्यार्थी स्वतः देखिन्छन्।':mode==='student'?'विद्यार्थी छान्नुहोस्। सबै थिमको अभिलेख देखिन्छ।':'व्यक्तिगत CDC फाराम — विद्यार्थी र थिम छान्नुहोस्।';
  };
  const allowMatrixChange=()=>!matrixBusy&&(!matrixDirty()||window.confirm('सुरक्षित नगरेको अङ्कन छ। छनोट परिवर्तन गर्ने?'));
  if(!embedded)setLeaveGuard(allowMatrixChange);
  function matrixSource(){
    const g=field('class').value,k=cdcAssessmentSubjectKey(field('subject').value),u=field('unit').value;
    const legacy=primaryLegacyForm(),rev=primaryRevisedForm(),ne=primaryNepaliForm(),eng=primaryEnglishForm(),sero=primarySeroferoReference();
    if(sero&&!sero.referenceOnly&&year==='2083')return {binary:true,page:sero.page,rows:sero.groups.map(([title,indicators,tools],i)=>({title,id:'cdc2076-g'+g+'-'+(sero.start+i),indicators,tools,main:sero.mainRows?.[i]}))};
    if(legacy)return {rows:legacy.rows.map(r=>({title:r.ne,alt:r.en,criteria:r.criteria,toolsMode:g!=='1'}))};
    if(rev)return {rows:rev.rows.map(([content,title,alt])=>({title,alt,content}))};
    if(ne?.editable)return {rows:primaryNepaliRows(ne,u).map(([,title],i)=>{const idx=ne.indices[i],tools=cdcNepaliThemeRows[ne.grade]?cdcNepaliThemeRows[ne.grade][idx].slice(1):cdcPrimaryNepaliTools[idx];return {title,content:tools?.join(' / ')||''};})};
    if(eng){const rows=primaryEnglishRows(eng,u);if(rows.length!==eng.groups.reduce((a,b)=>a+b,0))return {rows:[]};let offset=0;return {rows:eng.groups.flatMap((n,i)=>Array.from({length:n},()=>{const [,title,alt]=rows[offset++];return {title,alt,content:['Listening','Speaking','Reading','Writing'][i]};}))};}
    if(Number(g)>=4&&hasAnnexGrid())return {rows:(cdcVerifiedOutcomes[g+':'+k]||[]).filter(([unit])=>unit===u).map(([,title,alt])=>{const key=JSON.stringify([g,u,title]),math=cdcUpperMathSourceByTitle.get(key),science=cdcUpperScienceByTitle.get(key);return {title,alt,display:math?.[2]||science?.ne,content:math?localized(math[0],math[1]):''};})};
    return {rows:[]};
  }
  async function renderClassMatrix(panel,status,pupils,current){
    const {binary,rows,page}=matrixSource();
    if(!rows.length){status.textContent='यस थिमको प्रमाणित कक्षागत फाराम उपलब्ध छैन। Individual CDC Form बाट स्रोत तथा पुराना अभिलेख हेर्नुहोस्।';return;}
    const unit=field('unit').value,unitEn=field('unitEn').value.trim(),grade=field('class').value,subject=field('subject').value;
    const collectionName=binary?'cdc_serofero_indicators':'cdc_observations';
    const roster=pupils.slice().sort((a,b)=>String(a.section??'').localeCompare(String(b.section??''))||String(a.rollNo??'').localeCompare(String(b.rollNo??''),undefined,{numeric:true})).map(student=>({student,selection:{studentId:student.id,className:String(student.class??student.className),subject,section:String(student.section??''),academicYear:year,period:field('period').value},loaded:false,records:[]}));
    setReadUnit(unit);let cursor=0;status.textContent='सुरक्षित अभिलेख पढ्दै…';
    async function readWorker(){
      while(current()&&cursor<roster.length){
        const row=roster[cursor++],scope=assessmentReadScope(row.selection);
        try{
          const result=await getDocsFromServer(query(collection(db,collectionName),...Object.entries(scope).map(([k,v])=>where(k,'==',v))));
          if(!current())return;
          row.recordRefs=new Map();row.records=result.docs.map(d=>{const data=d.data();if(d.ref)row.recordRefs.set(data,d.ref);return data;}).filter(o=>Object.entries(scope).every(([k,v])=>o[k]===v)&&(binary?o.unit===unit:normalizeTitle(o.unit)===normalizeTitle(unit))&&['regular','support'].includes(o.stage)&&typeof o.date==='string').sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt?.toMillis?.()??0)-(a.createdAt?.toMillis?.()??0));row.loaded=true;
        }catch{}
      }
    }
    try{await Promise.all(Array.from({length:Math.min(4,roster.length)},readWorker));}finally{setReadUnit('');}
    if(!current())return;
    if(binary&&page){const a=document.createElement('a');a.href=field('guidePdf13').href.split('#')[0]+'#page='+page;a.target='_blank';a.rel='noopener noreferrer';a.textContent='मूल CDC PDF — पृष्ठ '+page+' (डिजिटल शब्दावली कार्यगत रूपान्तरण)';panel.append(a);}
    const entries=[],save=document.createElement('button'),stages=['regular','support'];
    const label=(a,b)=>language()==='en'?b:a;
    const add=(parent,tag,value)=>{const node=document.createElement(tag);node.textContent=value;parent.append(node);return node;};
    const pick=(options,initial,aria)=>{const el=document.createElement('select');el.setAttribute('aria-label',aria);el.append(...options.map(([v,l])=>new Option(l,v)));el.value=initial;el.style.cssText='min-width:65px;font-size:16px;min-height:40px';return el;};
    const input=(value,aria,max=10)=>{const el=document.createElement('input');el.type='text';el.value=value;el.maxLength=max;el.setAttribute('aria-label',aria);el.style.cssText='width:'+(max===10?'112':'130')+'px;min-height:40px;font-size:16px';if(max===10)el.inputMode='numeric';return el;};
    for(const [i,item] of rows.entries()){
      const section=document.createElement('section');section.dataset.cdcMatrixOutcome=String(i);section.style.cssText='border:1px solid #b9d5e7;border-radius:8px;margin:12px 0;padding:8px;min-width:0;max-width:100%;box-sizing:border-box';
      add(section,'h3',(item.main?item.main.index+' — सूचक '+(item.main.offset+1)+'–'+(item.main.offset+4):i+1)+'. '+localized(item.display||item.title,item.alt)).style.cssText='font-size:16px;color:#17466e';
      if(item.content)add(section,'p',item.content);
      if(item.criteria||item.indicators){
        const details=document.createElement('details');add(details,'summary',label('सिकाइ उपलब्धिका सूचक / मूल्याङ्कन आधार','Assessment criteria'));
        const list=document.createElement('ol');for(const [j,c] of (item.criteria||item.indicators).entries())add(list,'li',item.criteria?localized(...c)+' ('+(4-j)+')':c+(item.tools?.[j]&&item.tools[j]!=='मूल फाराममा खाली'?' — '+item.tools[j]:''));details.append(list);section.append(details);
      }
      const wrap=document.createElement('div');wrap.className='tablewrap';wrap.style.cssText='overflow-x:auto;max-width:100%;width:100%;min-width:0;overscroll-behavior-x:contain';wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','Assessment table — scroll horizontally');
      const table=document.createElement('table');table.dataset.cdcMatrixTable='true';table.style.cssText='border-collapse:collapse;table-layout:fixed;width:100%;min-width:'+(binary?'1180':'1040')+'px';
      const cols=document.createElement('colgroup');for(const width of [190,150,binary?140:105,binary?205:170,150,binary?140:105,binary?205:170]){const col=document.createElement('col');col.style.width=width+'px';cols.append(col);}table.append(cols);
      const head=table.createTHead(),h=head.insertRow(),sub=head.insertRow();
      for(const name of [label('विद्यार्थी','Student'),label('नियमित मूल्याङ्कन','Regular assessment'),label('थप सहायतापछि','After additional support')]){const th=add(h,'th',name);if(h.cells.length===1){th.rowSpan=2;th.style.cssText='white-space:normal;overflow-wrap:normal;word-break:normal';}else th.colSpan=3;}
      for(const stage of stages)for(const name of [label('मिति','Date'),binary?label('सूचक (✓/×)','Indicators (✓/×)'):label('अङ्कन','Rating'),label(item.toolsMode||binary?'साधन':'कैफियत',item.toolsMode||binary?'Tools':'Remarks')])add(sub,'th',name);
      const body=table.createTBody();
      for(const [j,row] of roster.entries()){
        const tr=body.insertRow();tr.dataset.cdcMatrixStudent=row.student.id;
        const name=row.student.studentNameEnglish||row.student.nameEnglish||row.student.studentName||row.student.name||row.student.id;
        const nameCell=tr.insertCell();nameCell.dataset.cdcMatrixName='true';nameCell.style.cssText='white-space:normal;overflow-wrap:break-word;word-break:normal;line-height:1.4;vertical-align:middle';nameCell.textContent=(j+1)+'. '+name+(row.student.rollNo?' · '+row.student.rollNo:'')+(row.student.section?' ('+row.student.section+')':'')+(row.loaded?'':' — अभिलेख पढ्न सकिएन');
        for(const stage of stages){
          const prev=row.records.find(o=>o.stage===stage&&(binary?o.outcomeId===item.id&&Array.isArray(o.indicators)&&o.indicators.length===4&&o.indicators.every(v=>typeof v==='boolean'):o.topic===item.title&&Number.isInteger(o.level)&&o.level>=1&&o.level<=4));
          const date=input(prev?.date||'',name+' '+stage+' date');date.placeholder='YYYY-MM-DD';date.title='वि.सं. — थिच्दा आजको मिति, आवश्यक भए परिवर्तन गर्नुहोस्।';date.dataset.cdcMatrixDate=stage;date.style.width='128px';tr.insertCell().append(date);
          const fillToday=()=>{if(!date.disabled&&!date.value){const value=today();if(/^20[7-9]\d-\d{2}-\d{2}$/.test(value))date.value=value;}};date.addEventListener('focus',fillToday);date.addEventListener('click',fillToday);
          const scoreCell=tr.insertCell(),remarksCell=tr.insertCell();
          const scores=binary?item.indicators.map((indicator,k)=>{const el=pick([['','—'],['yes','✓'],['no','×']],prev?(prev.indicators[k]?'yes':'no'):'',name+' '+stage+' '+indicator);el.title=indicator;scoreCell.append(el);return el;}):[pick([['','—'],...['1','2','3','4'].map(v=>[v,v])],prev?String(prev.level):'',name+' '+stage+' rating')];
          if(!binary)scoreCell.append(scores[0]);scores.forEach(el=>{el.dataset.cdcMatrixRating=stage;if(binary){el.style.display='block';el.style.marginBottom='4px';}});
          const scoreLabel=binary?add(scoreCell,'small',''):null;
          const remarks=binary?item.indicators.map((indicator,k)=>{const el=input(prev?.usedTools?.[k]||'',name+' '+stage+' '+indicator+' साधन',200);el.placeholder='साधन '+(k+1);remarksCell.append(el);return el;}):[input((item.toolsMode?prev?.method:prev?.feedback)||'',name+' '+stage+' remarks',item.toolsMode?180:500)];
          if(!binary)remarksCell.append(remarks[0]);else for(const el of remarks){el.style.display='block';el.style.marginBottom='4px';}
          const controls=[date,...scores,...remarks];for(const el of controls)el.disabled=readOnly||!row.loaded;
          const values=()=>[date.value,...scores.map(x=>x.value),...remarks.map(x=>x.value)];
          const entry={row,item,stage,prev,date,scores,remarks,controls,baseline:JSON.stringify(values()),values,correct:false,ref:row.recordRefs?.get(prev)};
          entries.push(entry);
          if(matrixAdmin()){
            const edit=add(remarksCell,'button','Edit');edit.type='button';edit.className='btn alt';edit.dataset.cdcMatrixCorrect=stage;edit.hidden=!entry.ref;
            edit.onclick=()=>{if(!matrixBusy&&current()&&matrixAdmin()){entry.correct=!entry.correct;edit.textContent=entry.correct?'Editing saved record':'Edit';date.focus();}};
            const del=add(remarksCell,'button','Delete');del.type='button';del.className='btn alt';del.dataset.cdcMatrixDelete=stage;del.hidden=!entry.ref;
            del.onclick=()=>deleteMatrixRecords({grade,status,current,description:'कक्षा '+grade+' — '+name+' — '+item.title+' — '+stage,load:async()=>{
              const scope=assessmentReadScope(row.selection);
              const result=await getDocsFromServer(query(collection(db,collectionName),...Object.entries(scope).map(([k,v])=>where(k,'==',v))));
              return result.docs.filter(d=>{const o=d.data();return d.ref&&Object.entries(scope).every(([k,v])=>o[k]===v)&&o.stage===stage&&(binary?o.unit===unit&&o.outcomeId===item.id:normalizeTitle(o.unit)===normalizeTitle(unit)&&o.topic===item.title);});
            }});
            entry.editButton=edit;entry.deleteButton=del;controls.push(edit,del);
          }
          const update=()=>{if(scoreLabel){const n=cdcSeroferoIndicatorCount(scores.map(x=>x.value));scoreLabel.textContent=n===null?'— / 4':n+' / 4';}};
          for(const score of scores)score.onchange=()=>{if(score.value)fillToday();update();};update();
        }
      }
      wrap.append(table);section.append(wrap);panel.append(section);
    }
    // A date-only tap on a blank stage is not an assessment; do not block saving other completed students.
    const dirty=e=>e.row.loaded&&JSON.stringify(e.values())!==e.baseline&&(!!e.prev||e.scores.some(el=>el.value!=='')||e.remarks.some(el=>el.value.trim()!==''));matrixDirty=()=>entries.some(dirty);
    const failed=roster.filter(r=>!r.loaded).length;status.textContent=roster.length+' विद्यार्थी | '+rows.length+' सिकाइ उपलब्धि'+(failed?' | पढ्न नसकिएका: '+failed+' (प्रविष्टि बन्द)':'');
    save.type='button';save.className='btn';save.textContent='Save Assessment';save.dataset.cdcMatrixSave='all';save.hidden=readOnly;save.disabled=readOnly||!roster.some(r=>r.loaded);panel.append(save);
    save.onclick=async()=>{
      if(readOnly||matrixBusy||!current())return;
      const changed=entries.filter(dirty);if(!changed.length){status.textContent='नयाँ परिवर्तन छैन।';return;}
      const pending=[];
      for(const e of changed){
        const {row,item,stage,date,scores,remarks,prev}=e;
        const raw=attendanceDigitsToEnglish(date.value).trim(),normalized=raw.split('-').map((p,k)=>k?attendancePad(p):p).join('-');let valid=false;try{valid=/^\d{4}-\d{1,2}-\d{1,2}$/.test(raw)&&attendanceAdToBs(attendanceBsToAd(normalized))===normalized;}catch{}
        const vals=scores.map(x=>x.value),tools=remarks.map(x=>x.value.trim());
        if(!valid||(binary?cdcSeroferoIndicatorCount(vals)===null:!['1','2','3','4'].includes(vals[0]))){status.textContent='मान्य मिति र आवश्यक अङ्कन/सूचक भर्नुहोस्। खाली गर्दा पुरानो अभिलेख मेटिँदैन।';date.focus();return;}
        const payload=binary?{...row.selection,unit,outcomeId:item.id,stage,date:normalized,indicators:vals.map(v=>v==='yes'),...(tools.some(Boolean)?{usedTools:tools}:{}),createdBy:owner}:{...row.selection,unit,unitEn,topic:item.title,topicAlt:item.alt||'',date:normalized,level:Number(vals[0]),method:item.toolsMode?tools[0]:'',evidence:'',feedback:item.toolsMode?(prev?.feedback||''):tools[0],stage,createdBy:owner};
        pending.push({e,payload});
      }
      if(pending.some(({e})=>e.correct)&&(!matrixAdmin()||!window.confirm('छानिएका पुराना अभिलेख सच्याउने? अन्य पुनर्मूल्याङ्कन अभिलेख यथावत् रहनेछन्।')))return;
      matrixBusy=true;save.disabled=true;
      const controls=[...['class','subject','student','themePick','showClassForms','showStudentThemes','showSingleForm'].map(field),...entries.flatMap(e=>e.controls)].map(el=>[el,el.disabled]);controls.forEach(([el])=>el.disabled=true);
      let saved=0,errors=0;
      try{
        const role=await assessmentRole();if(!current()||!role?.active||role.roles?.includes('viewer'))throw Error('Login वा अनुमति परिवर्तन भयो।');
        for(const {e,payload} of pending){
          if(!current())break;
          if(!cdcTeacherAssignment(role,grade,subject,e.row.student)){errors++;continue;}
          if(e.correct){
             try{
               if(!matrixAdmin()||!e.ref)throw Error('Correction permission unavailable');
               const patch=binary?{date:payload.date,indicators:payload.indicators,usedTools:payload.usedTools||['','','','']}:{date:payload.date,level:payload.level,method:payload.method,feedback:payload.feedback};
               await runTransaction(db,async tx=>{
                 const live=await tx.get(e.ref);
                 if(!current()||!matrixAdmin()||!live.exists()||matrixRecordKey(live.data())!==matrixRecordKey(e.prev))throw Error('Saved record changed');
                 tx.update(e.ref,patch);
               });
               e.prev={...e.prev,...patch};e.correct=false;if(e.editButton)e.editButton.textContent='Edit';e.date.value=payload.date;e.baseline=JSON.stringify(e.values());saved++;
             }catch{errors++;}
             continue;
           }
           const retryKey=JSON.stringify([collectionName,payload]),ref=matrixRetries.get(retryKey)||doc(collection(db,collectionName));matrixRetries.set(retryKey,ref);
          try{
            try{await setDoc(ref,{...payload,createdAt:serverTimestamp()});}
            catch(error){const existing=(await getDocFromServer(ref)).data();if(!existing||!Object.entries(payload).every(([k,v])=>JSON.stringify(existing[k])===JSON.stringify(v)))throw error;}
            matrixRetries.delete(retryKey);e.prev=payload;e.ref=null;e.correct=false;e.date.value=payload.date;e.baseline=JSON.stringify(e.values());saved++;
             if(e.editButton){
               e.editButton.hidden=true;e.editButton.textContent='Edit';e.deleteButton.hidden=true;
               try{const snapshot=await getDocFromServer(ref),stored=snapshot.data();if(stored&&Object.entries(payload).every(([k,v])=>JSON.stringify(stored[k])===JSON.stringify(v))){e.prev=stored;e.ref=ref;e.editButton.hidden=false;e.deleteButton.hidden=false;}}catch{}
             }
          }catch{errors++;}
          if(current())status.textContent='सुरक्षित: '+saved+' / '+pending.length+' | असफल: '+errors;
        }
      }catch(error){if(current())status.textContent=error.message||'अङ्कन सुरक्षित भएन।';}
      finally{matrixBusy=false;if(saved&&typeof clearCdcCoverageCache==='function')clearCdcCoverageCache();if(current()){controls.forEach(([el,was])=>el.disabled=was);save.disabled=false;if(saved||errors)status.textContent='सुरक्षित: '+saved+' / '+pending.length+(errors?' | असफल '+errors+' — फेरि Save गर्नुहोस्।':' — मूल्याङ्कन सुरक्षित भयो।');}}
    };
  }
  const multiKey=mode=>JSON.stringify([owner,year,field('class').value,field('subject').value,mode==='class'?field('unit').value:field('student').value]);
  const closeMulti=()=>{
    multiSequence++;multiSnapshot=null;matrixDirty=()=>false;
    multiPanel?.remove();multiPanel=null;
    dialog.classList.remove('cdc-multi-active');
    field('showSingleForm').hidden=false;
  };
  async function showMulti(mode){
    if(!context||embedded||!canShow()||inlinePending||schoolSavePending||portfolioBusy||batchPrinting||dialog.querySelector('[data-cdc-grid-editor]'))return;
    const grade=field('class').value,subject=field('subject').value,selected=field('student').value,unit=field('unit').value;
    if(!grade||!subject||(mode==='class'&&!unit)||(mode==='student'&&!selected)){field('workspaceHint').textContent=mode==='class'?'पहिले कक्षा, विषय र थिम छान्नुहोस्।':'पहिले कक्षा, विषय र विद्यार्थी छान्नुहोस्।';return;}
    if(multiSnapshot&&multiSnapshot.key===multiKey(mode)&&multiSnapshot.mode===mode)return;
    closeMulti();
    const sequence=multiSequence,key=multiKey(mode);
    const current=()=>canShow()&&sequence===multiSequence&&key===multiKey(mode);
    multiSnapshot={mode,key};dialog.classList.add('cdc-multi-active');
    const panel=document.createElement('section');multiPanel=panel;panel.dataset.cdcMulti=mode;panel.style.cssText='min-width:0;max-width:100%';
    const heading=document.createElement('h2');heading.textContent=mode==='class'?'Class '+grade+' — '+localized(unit,field('unitEn').value):'Student Assessment — All Themes';panel.append(heading);
    const note=document.createElement('p');note.className='hint';note.textContent=mode==='class'?'हरेक सिकाइ उपलब्धिमा सबै विद्यार्थीको नियमित र थप सहायतापछिको मूल्याङ्कन भर्नुहोस्। Save Assessment थिच्नुहोस्।':'छानिएको विद्यार्थीका यस विषयका सबै थिमको सुरक्षित अभिलेख — हेर्न मात्र।';panel.append(note);
    const status=document.createElement('p');status.setAttribute('role','status');panel.append(status);
    dialog.after(panel);
    try{
      const role=await assessmentRole();if(!current())return;
      if(!role?.active||(!isAdmin()&&!role.roles?.includes('viewer')&&!role.roles?.includes('subject_teacher')))throw Error('मूल्याङ्कन हेर्ने अनुमति छैन।');
      const eligible=assessmentStudents.filter(st=>st.active!==false&&classNoFromName(st.class??st.className)===grade&&[...field('student').options].some(o=>o.value===st.id)&&(isAdmin()||role.roles?.includes('viewer')||cdcTeacherAssignment(role,grade,subject,st)));
      if(!eligible.length)throw Error('यस छनोटमा विद्यार्थी उपलब्ध छैन।');
      if(mode==='class'){
         if(matrixAdmin()){
           const bulk=document.createElement('button');bulk.type='button';bulk.className='btn alt';bulk.dataset.cdcClassDeleteAll='true';bulk.textContent='Delete All — Class '+grade;
           bulk.onclick=()=>deleteMatrixRecords({grade,status,current,description:'कक्षा '+grade+' का सबै विद्यार्थी, विषय, थिम र चरणका मूल्याङ्कन मात्र',load:()=>classDeleteSnapshots(grade)});
           panel.append(bulk);
         }
         await renderClassMatrix(panel,status,eligible,current);return;
       }
      const themes=units();
      const work=themes.map(theme=>({student:eligible.find(st=>st.id===selected),theme})).filter(x=>x.student);
      if(!work.length)throw Error('यस छनोटमा विद्यार्थी वा थिम उपलब्ध छैन।');
      const cards=work.map(({student,theme},i)=>{
        const card=document.createElement('details');card.open=true;card.style.cssText='border:1px solid #b9d5e7;border-radius:10px;padding:10px;margin:12px 0;min-width:0;max-width:100%;box-sizing:border-box';
        const title=document.createElement('summary');title.style.cssText='font-weight:700;color:#17466e;cursor:pointer;overflow-wrap:anywhere';
        const name=student.studentNameEnglish||student.nameEnglish||student.studentName||student.name||student.id;
        title.textContent=(i+1)+'. '+(mode==='class'?name+(student.rollNo?' — Roll '+student.rollNo:'')+(student.section?' — Section '+student.section:''):unitDisplayTitle(localized(...theme)));
        const host=document.createElement('div');host.textContent='फाराम लोड हुँदै…';card.append(title,host);panel.append(card);return host;
      });
      let cursor=0,finished=0,failed=0;
      status.textContent='फाराम लोड हुँदै… 0 / '+work.length;
      // Small bounded parallelism; reads retain the original per-student rule scope.
      async function worker(){
        while(current()&&cursor<work.length){
          const index=cursor++,{student,theme}=work[index],host=cards[index];
          try{
            const child=openCdcAssessment({host,students:[student],classes:[grade],subjectsFor:()=>[subject],reportOnly:!!context.reportOnly,embedded:true,embeddedReadOnly:mode==='student',parentCurrent:current,initial:{grade,subject,studentId:student.id,theme}});
            if(!child)throw Error('फाराम तयार भएन।');
            await child.read();
            if(current()&&!child.loaded()&&child.requiresRead())failed++;
          }catch{if(current()){host.textContent='फाराम खोल्न सकिएन। सम्बन्धित विद्यार्थीको अनुमति र जडान जाँच्नुहोस्।';failed++;}}
          if(current()){finished++;status.textContent='फाराम: '+finished+' / '+work.length+(failed?' | पढ्न नसकिएका: '+failed:'')+'।';}
        }
      }
      await Promise.all(Array.from({length:Math.min(3,work.length)},worker));
    }catch(error){if(current())status.textContent=error.message||'अभिलेख खोल्न सकिएन।';}
  }
  field('showClassForms').onclick=()=>{if(!allowMatrixChange())return;closeMulti();setEntryMode('class');return field('unit').value?showMulti('class'):undefined;};
  field('showStudentThemes').onclick=()=>{if(!allowMatrixChange())return;closeMulti();setEntryMode('student');return showMulti('student');};
  field('showSingleForm').onclick=()=>{if(!allowMatrixChange())return;closeMulti();setEntryMode('single');load();};
  if(context){
    field('close').hidden=true;
    context.host.replaceChildren(dialog);
    refreshSubjects();rememberSelection();
    if(!embedded){
      field('multiActions').hidden=false;setEntryMode(entryMode);
      const style=document.createElement('style');style.textContent='#cdcAssessmentDialog .cdc-class-hide-student{display:none!important}#cdcAssessmentDialog.cdc-multi-active > [data-cdc="annex3"],#cdcAssessmentDialog.cdc-multi-active > [data-cdc="subjectSummaryPanel"],#cdcAssessmentDialog.cdc-multi-active > [data-cdc="extraReports"],#cdcAssessmentDialog.cdc-multi-active > [data-cdc="portfolioPanel"],#cdcAssessmentDialog.cdc-multi-active > [data-cdc="moreOptions"]{display:none!important}';
      dialog.append(style);
    }else{
      const initial=context.initial;
      field('class').value=initial.grade;refreshSubjects();
      field('subject').value=initial.subject;refreshStudents();
      field('student').value=initial.studentId;
      field('unit').value=initial.theme[0];field('unitEn').value=initial.theme[1]||'';field('topic').value='';load();
      // Keep the exact form and its entry/export controls. Hide duplicated
      // selectors, global reports and options; manual themes retain their
      // existing manual observation workspace where the source permits it.
      const selectors=dialog.querySelector(':scope > .fields');if(selectors)selectors.hidden=true;
      field('themePick').parentElement.hidden=true;field('workspaceHint').hidden=true;
      for(const name of ['subjectSummaryPanel','extraReports','portfolioPanel'])field(name).hidden=true;
      const manual=field('annex3').hidden&&!primarySeroGuideReview();
      if(manual){openManualAssessment();if(readOnly)field('extraManual').hidden=true;}
      else field('moreOptions').hidden=true;
      return {read:async()=>{if(!canShow())return;if(!field('annex3').hidden&&!field('gridRead').hidden)await field('gridRead').onclick();else if(manual)await field('readSchool').onclick();},requiresRead:()=>manual||!field('gridRead').hidden&&!field('annex3').hidden,loaded:()=>!!annexReadSelection||!!seroReadKey};
    }
  }else{
    field('close').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    document.body.append(dialog);
    refreshSubjects();
    dialog.showModal();
  }
}
// Standalone Manage Exam assessment page. Do not load exams or marks to assess primary pupils.
async function loadCdcAssessmentPage(options={}){
  const host=options.host||getById('cdcAssessmentPage');
  const user=auth.currentUser;
  if(!host||!user||!rolePageAllowed('cdc-assessment')||(options.reportOnly&&!cdcSchoolReportAccess()))return;
  const uid=user.uid;
  const allowedGrade=value=>/^[1-5]$/.test(classNoFromName(value));
  try{
    const readOnly=isAdmin()||roleHas('viewer');
    let students=[],registry=[],classNames=[];
    if(readOnly){
      const [ss,cs]=await Promise.all([getDocs(collection(db,'students')),getDocs(collection(db,'classes'))]);
      students=ss.docs.map(d=>({id:d.id,...d.data()}));
      registry=cs.docs.map(d=>({id:d.id,...d.data()}));
      classNames=['1','2','3','4','5'];
    }else{
      const assignments=(currentUserRole.subjectAssignments||[]).filter(a=>allowedGrade(a.className)&&a.subject);
      const names=[...new Set(assignments.map(a=>String(a.className).trim()).filter(Boolean))];
      classNames=[...new Set(names.map(classNoFromName))];
      const snapshots=await Promise.all(names.map(name=>getDocs(query(collection(db,'students'),where('class','==',name)))));
      students=snapshots.flatMap(s=>s.docs.map(d=>({id:d.id,...d.data()})));
      registry=assignments;
    }
    if(!host.isConnected||auth.currentUser?.uid!==uid||(options.reportOnly&&!cdcSchoolReportAccess())||options.isCurrent&&!options.isCurrent())return;
    students=[...new Map(students.filter(s=>s.active!==false&&allowedGrade(s.class??s.className)).map(s=>[s.id,s])).values()];
    openCdcAssessment({host,students,reportOnly:!!options.reportOnly,classes:classNames.sort((a,b)=>Number(a)-Number(b)),subjectsFor:cl=>[...new Set(registry.filter(a=>a.active!==false&&classNoFromName(a.className)===cl).map(a=>a.subject).filter(Boolean))]});
    if(options.reportOnly&&options.grade){
      const field=name=>host.querySelector('[data-cdc="'+name+'"]');
      field('class').value=String(options.grade);field('class').onchange();
      if(options.studentId&&[...field('student').options].some(o=>o.value===options.studentId)){
        field('student').value=options.studentId;field('student').onchange();
      }
      if(options.showPortfolio){
        field('portfolioPanel').open=true;await field('portfolioRead').onclick();
      }
    }
  }catch(error){
    if(host.isConnected&&auth.currentUser?.uid===uid)host.textContent='मूल्याङ्कन विवरण लोड भएन। '+safeNoticeError(error);
  }
}

// School-wide CDC report coverage is deliberately not a grade or completion score.
// Use saved observations for the current year only; repeated assessments are
// counted once per student/subject/unit/outcome, even if they have two stages.
function cdcSchoolReportAccess(){
  return !!auth.currentUser&&(isAdmin()||(currentUserRole?.active===true&&roleHas('viewer')));
}
function cdcCoverageModel(students,ordinary,indicators,year){
  const pupils=new Map(),groups=Array.from({length:5},(_,i)=>({grade:String(i+1),students:0,observed:0,items:0}));
  for(const st of students){
    const grade=classNoFromName(st.class??st.className);
    if(st.active===false||!st.id||!['1','2','3','4','5'].includes(grade)||pupils.has(st.id))continue;
    pupils.set(st.id,{id:st.id,grade,className:String(st.class??st.className),section:String(st.section??''),name:st.studentNameEnglish||st.nameEnglish||st.studentName||st.name||st.id,roll:st.rollNo??'',items:new Set(),subjects:new Set()});
    groups[Number(grade)-1].students++;
  }
  function accept(record,binary){
    const st=pupils.get(record.studentId);
    if(!st||record.academicYear!==year||classNoFromName(record.className)!==st.grade||String(record.section??'')!==st.section||!record.subject||!record.unit)return;
    const subject=cdcAssessmentSubjectKey(record.subject),outcome=binary?record.outcomeId:record.topic;
    const valid=binary?subject==='serophero'&&['1','2','3'].includes(st.grade)&&Array.isArray(record.indicators)&&record.indicators.length===4&&record.indicators.every(x=>typeof x==='boolean'):Number.isInteger(record.level)&&record.level>=1&&record.level<=4;
    if(!valid||!outcome)return;
    st.items.add(JSON.stringify([binary?'indicator-block':'rating',subject,cdcNormalizeTitle(record.unit),outcome]));
    st.subjects.add(subject);
  }
  ordinary.forEach(r=>accept(r,false));indicators.forEach(r=>accept(r,true));
  for(const st of pupils.values()){
    const group=groups[Number(st.grade)-1];group.items+=st.items.size;if(st.items.size)group.observed++;
  }
  return {groups,pupils:[...pupils.values()].map(({items,subjects,...st})=>({...st,items:items.size,subjects:subjects.size}))};
}
// A single per-session snapshot, explicitly refreshable. Avoid re-reading the
// entire school assessment collection on each dashboard navigation.
let cdcCoverageCache=null,cdcCoveragePending=null,cdcCoverageGeneration=0;
function clearCdcCoverageCache(){cdcCoverageCache=null;cdcCoveragePending=null;cdcCoverageGeneration++;}
async function cdcLoadCoverage(force=false){
  if(!cdcSchoolReportAccess())throw Error('हेर्ने अनुमति छैन।');
  const uid=auth.currentUser.uid,year=String(currentSchoolSettings.academicYear||'2083'),key=uid+'|'+year;
  if(!force&&cdcCoverageCache?.key===key&&Date.now()-Date.parse(cdcCoverageCache.model.loadedAt)<120000)return cdcCoverageCache.model;
  if(cdcCoveragePending?.key===key)return cdcCoveragePending.promise;
  const request={key,promise:null,generation:cdcCoverageGeneration};
  request.promise=(async()=>{
    const [students,ordinary,binary]=await Promise.all([
      getDocsFromServer(collection(db,'students')),
      getDocsFromServer(query(collection(db,'cdc_observations'),where('academicYear','==',year))),
      getDocsFromServer(query(collection(db,'cdc_serofero_indicators'),where('academicYear','==',year)))
    ]);
    if(request.generation!==cdcCoverageGeneration||!cdcSchoolReportAccess()||auth.currentUser?.uid!==uid||String(currentSchoolSettings.academicYear||'2083')!==year)throw Error('Login वा शैक्षिक सत्र परिवर्तन भयो।');
    const model={...cdcCoverageModel(students.docs.map(d=>({...d.data(),id:d.id})),ordinary.docs.map(d=>d.data()),binary.docs.map(d=>d.data()),year),year,loadedAt:new Date().toISOString()};
    cdcCoverageCache={key,model};return model;
  })();
  cdcCoveragePending=request;
  try{return await request.promise;}finally{if(cdcCoveragePending===request)cdcCoveragePending=null;}
}
async function loadCdcDashboardOverview(force=false){
  const panel=getById('cdcDashboardPanel'),chart=getById('cdcDashboardAnalytics'),status=getById('cdcDashboardStatus'),refresh=getById('cdcDashboardRefresh');
  if(!panel||!chart||!status||!refresh)return;
  panel.hidden=!cdcSchoolReportAccess();if(panel.hidden){chart.replaceChildren();status.textContent='';return;}
  const uid=auth.currentUser.uid,current=()=>panel.isConnected&&cdcSchoolReportAccess()&&auth.currentUser?.uid===uid;
  refresh.onclick=()=>loadCdcDashboardOverview(true);
  chart.replaceChildren();refresh.disabled=true;status.textContent='मूल्याङ्कन विवरण पढ्दै…';
  try{
    const data=await cdcLoadCoverage(force);if(!current())return;
    for(const g of data.groups){
      const pct=g.students?100*g.observed/g.students:0,item=document.createElement('div');item.className='analytics-bar-item';
      const n=document.createElement('b');n.textContent=g.observed+' / '+g.students;
      const track=document.createElement('div');track.className='analytics-bar-track';
      const fill=document.createElement('div');fill.className='analytics-bar-fill';fill.style.height=pct+'%';if(!pct)fill.style.minHeight='0';track.append(fill);
      const label=document.createElement('small');label.textContent='Class '+g.grade;
      item.append(n,track,label);item.title='Class '+g.grade+': '+pct.toFixed(1)+'% विद्यार्थीको कुनै अभिलेख छ';chart.append(item);
    }
    status.textContent='शैक्षिक सत्र '+data.year+' | '+data.pupils.filter(p=>p.items>0).length+' / '+data.pupils.length+' विद्यार्थीको कम्तीमा एउटा सुरक्षित अभिलेख छ। यो पूर्ण मूल्याङ्कन वा ग्रेड होइन। पछिल्लो लोड: '+new Date(data.loadedAt).toLocaleTimeString('en-GB',{timeZone:'Asia/Kathmandu'});
  }catch{if(current())status.textContent='मूल्याङ्कन Analytics लोड हुन सकेन। Refresh गर्नुहोस्।';}
  finally{if(current())refresh.disabled=false;}
}
function cdcCoveragePrint(data,grade){
  const report=document.implementation.createHTMLDocument('CDC Assessment Coverage — Review copy');
  const style=report.createElement('style');style.textContent='@page{size:A4 landscape;margin:10mm}body{font:12px Arial,"Noto Sans Devanagari",sans-serif}h2{text-align:center}table{border-collapse:collapse;width:100%}th,td{border:1px solid #555;padding:6px}thead{display:table-header-group}tr{break-inside:avoid}';report.head.append(style);
  const add=(tag,value,parent=report.body)=>{const n=report.createElement(tag);n.textContent=String(value??'');parent.append(n);return n;};
  add('h2','कक्षा १–५ मूल्याङ्कन अभिलेख अवस्था');
  add('p',(currentSchoolSettings.schoolNameNe||currentSchoolSettings.schoolName||'')+' | शैक्षिक सत्र '+data.year+' | '+(grade?'Class '+grade:'All Classes'));
  add('p','कम्तीमा एक सुरक्षित अभिलेख भएका विद्यार्थी। पूर्ण मूल्याङ्कन वा आधिकारिक ग्रेड होइन।');
  const table=report.createElement('table');report.body.append(table);
  const head=table.createTHead().insertRow(),body=table.createTBody();
  const headers=grade?['कक्षा','सेक्सन','रोल नं.','विद्यार्थी','अभिलेख भएका विषय','अलग मूल्याङ्कन एकाइ','अवस्था']:['कक्षा','कुल विद्यार्थी','अभिलेख भएका','अभिलेख नभएका','अलग मूल्याङ्कन एकाइ','अभिलेख भएका विद्यार्थी %'];
  for(const x of headers)add('th',x,head);
  const rows=grade?data.pupils.filter(p=>p.grade===grade).sort((a,b)=>a.section.localeCompare(b.section)||Number(a.roll||0)-Number(b.roll||0)||a.name.localeCompare(b.name)).map(p=>['Class '+p.grade,p.section,p.roll,p.name,p.subjects,p.items,p.items?'अभिलेख छ':'अभिलेख छैन']):data.groups.map(g=>['Class '+g.grade,g.students,g.observed,g.students-g.observed,g.items,g.students?(100*g.observed/g.students).toFixed(1)+'%':'—']);
  for(const values of rows){const tr=body.insertRow();for(const x of values)add('td',x,tr);}
  return report;
}
async function loadCdcReportHub(){
  const host=getById('cdcReportHub'),detail=getById('cdcReportDetail');
  if(!host||!detail||!cdcSchoolReportAccess())return;
  const uid=auth.currentUser.uid,current=()=>host.isConnected&&cdcSchoolReportAccess()&&auth.currentUser?.uid===uid;
  host.innerHTML='<h3>Assessment Coverage & Reports</h3><p class="hint">कक्षा १–५ का अभिलेखको अवस्था। विद्यार्थीको विस्तृत प्रतिवेदन तलको View Student Reports बाट हेर्नुहोस्।</p><div class="fields"><label>Class <select data-cdc-hub="grade"><option value="">All Classes</option><option value="1">Class 1</option><option value="2">Class 2</option><option value="3">Class 3</option><option value="4">Class 4</option><option value="5">Class 5</option></select></label><label>Student <select data-cdc-hub="student" disabled></select></label><label>Export Format <select data-cdc-hub="format"><option value="pdf">PDF / Print</option><option value="docx">Word (.docx)</option><option value="xlsx">Excel (.xlsx)</option></select></label></div><div class="toolbar"><button type="button" class="btn alt" data-cdc-hub="refresh">Refresh</button><button type="button" class="btn" data-cdc-hub="view" disabled>View Student Reports</button><button type="button" class="btn alt" data-cdc-hub="export" disabled>Export Coverage</button></div><p class="hint" role="status" data-cdc-hub="status"></p><div class="tablewrap" data-cdc-hub="preview"></div>';
  const field=n=>host.querySelector('[data-cdc-hub="'+n+'"]');
  let data=null,sequence=0,detailSequence=0;
  const clearDetail=()=>{detailSequence++;detail.replaceChildren();detail.hidden=true;};
  const renderCoverage=()=>{
    if(!data||!current())return;
    const grade=field('grade').value,student=field('student'),previous=student.value;
    const pupils=data.pupils.filter(p=>p.grade===grade).sort((a,b)=>a.section.localeCompare(b.section)||Number(a.roll||0)-Number(b.roll||0)||a.name.localeCompare(b.name));
    student.replaceChildren(new Option('Select Student',''),...pupils.map(p=>new Option((p.roll?String(p.roll)+' · ':'')+p.name+(p.section?' · '+p.section:''),p.id)));
    if(pupils.some(p=>p.id===previous))student.value=previous;
    student.disabled=!grade||!pupils.length;field('view').disabled=!student.value;
    const report=cdcCoveragePrint(data,grade);field('preview').replaceChildren(document.importNode(report.querySelector('table'),true));
    field('export').disabled=false;
    field('status').textContent='शैक्षिक सत्र '+data.year+' | सुरक्षित अभिलेखको अवस्था मात्र; पूर्णता वा ग्रेड होइन।';
  };
  field('grade').onchange=()=>{clearDetail();renderCoverage();};
  field('student').onchange=()=>{clearDetail();field('view').disabled=!field('student').value;};
  field('view').onclick=async()=>{
    if(!current()||!field('grade').value||!field('student').value)return;
    clearDetail();const token=detailSequence;detail.hidden=false;detail.textContent='विद्यार्थीको प्रतिवेदन लोड हुँदैछ…';
    await loadCdcAssessmentPage({host:detail,reportOnly:true,grade:field('grade').value,studentId:field('student').value,isCurrent:()=>current()&&token===detailSequence});
    if(current()&&token===detailSequence)detail.scrollIntoView?.({block:'start',behavior:'smooth'});
  };
  field('export').onclick=()=>{
    if(!current()||!data||field('export').disabled)return;
    try{
      const report=cdcCoveragePrint(data,field('grade').value),format=field('format').value;
      if(format==='pdf'){
        const popup=window.open('','_blank');if(!popup)throw Error('Popup blocked');
        popup.document.open();popup.document.write('<!doctype html>'+report.documentElement.outerHTML);popup.document.close();popup.focus();popup.print();
      }else cdcDownloadOffice(report,format,'CDC-Coverage-'+data.year+(field('grade').value?'-Class-'+field('grade').value:'-All-Classes'));
    }catch{field('status').textContent='रिपोर्ट Export भएन। पुनः प्रयास गर्नुहोस्।';}
  };
  async function load(force){
    const token=++sequence;clearDetail();data=null;field('preview').replaceChildren();field('student').replaceChildren();field('student').disabled=true;field('view').disabled=true;field('export').disabled=true;field('refresh').disabled=true;
    field('status').textContent='विद्यालयको मूल्याङ्कन अभिलेख पढ्दै…';
    try{const loaded=await cdcLoadCoverage(force);if(current()&&token===sequence){data=loaded;renderCoverage();}}
    catch{if(current()&&token===sequence)field('status').textContent='मूल्याङ्कन रिपोर्ट लोड भएन। Refresh गर्नुहोस्।';}
    finally{if(current()&&token===sequence)field('refresh').disabled=false;}
  }
  field('refresh').onclick=()=>load(true);await load(false);
}
export {openCdcAssessment,loadCdcAssessmentPage,loadCdcReportHub};
