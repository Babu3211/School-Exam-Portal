// Presentation only. Do not alter persisted data, roles, rules or internal errors.
const errors={
 'smss/elective-roster-required':'ऐच्छिक विषयको विद्यार्थीगत सूची फरक छ वा अपूर्ण छ। गलत विद्यार्थीको अङ्क, GPA वा Grade Sheet नबनोस् भनेर यो मस्यौदा/नतिजा रोकिएको छ। प्रमाणित ऐच्छिक विद्यार्थी सूची मात्र हेर्न मिल्छ।',
 'smss/no-primary-assessment-duty':'तपाईंलाई कक्षा १–५ को कुनै विषयको मूल्याङ्कन जिम्मेवारी तोकिएको छैन। School Admin सँग सम्पर्क गर्नुहोस्।',
 'smss/no-exam-settings':'छानिएको कक्षा, विषय र Term को Assessment Settings तयार छैन। School Admin ले Marks Entry मा सही पूर्णाङ्कसहित Settings सिर्जना गर्नुहोस्। त्यसपछि कक्षा पुनः लोड गर्नुहोस्।',
 'smss/duplicate-exam-settings':'छानिएको कक्षा, विषय र Term का एकभन्दा बढी सक्रिय Assessment Settings भेटिए। School Admin ले अभिलेख जाँच्नुहोस्। सही सेटिङ प्रमाणित नभएसम्म अङ्क प्रविष्टि रोकिएको छ।',
 'smss/report-settings-missing':'छानिएको कक्षा र Term का सबै सक्रिय विषयको Assessment Settings तयार छैन। School Admin ले Settings जाँचेर पूरा गर्नुहोस्। पुराना अङ्क हेर्न Historical Reference छुट्टै छान्नुहोस्।',
 'smss/report-reviewed-save-missing':'यस Term का सबै छानिएका विषयको नयाँ Saved Marks उपलब्ध छैन। पुराना सुरक्षित अङ्कका लागि Previous Marks छान्नुहोस्। नयाँ अङ्कका लागि Mark Entry मा सम्बन्धित विषय पूरा गरी Save गर्नुहोस्।',
 'smss/report-draft-missing':'सबै विषयको सुरक्षित Draft उपलब्ध छैन। School Admin ले Marks Entry मा पूरा कक्षाको अङ्क जाँचेर Draft Save गर्नुहोस्। पुराना अङ्क हेर्न Historical Reference छुट्टै छान्नुहोस्।',
 'smss/report-publication-missing':'सबै विषयका प्रमाणित प्रकाशित अङ्क उपलब्ध छैनन्। School Admin लाई सम्पर्क गर्नुहोस्। पुराना अङ्क हेर्न Historical Reference छुट्टै छान्नुहोस्।',
 'auth/invalid-credential':'इमेल वा पासवर्ड मिलेन।','auth/wrong-password':'इमेल वा पासवर्ड मिलेन।','auth/user-not-found':'यो खाता दर्ता भएको छैन।','auth/invalid-email':'मान्य इमेल ठेगाना राख्नुहोस्।','auth/user-disabled':'यो खाता निष्क्रिय छ।','auth/email-already-in-use':'यो इमेल पहिल्यै दर्ता छ।','auth/too-many-requests':'धेरै प्रयास भएका छन्। केही समयपछि पुनः प्रयास गर्नुहोस्।','auth/network-request-failed':'इन्टरनेट जडान जाँचेर पुनः प्रयास गर्नुहोस्।','auth/operation-not-allowed':'यो लगइन विधि सक्षम गरिएको छैन। व्यवस्थापकलाई सम्पर्क गर्नुहोस्।','permission-denied':'यो काम गर्ने अनुमति छैन। आफ्नो विद्यालयको सदस्यता र भूमिका जाँच्नुहोस्।','unavailable':'सेवा हाल उपलब्ध छैन। पुनः प्रयास गर्नुहोस्।','resource-exhausted':'सेवाको प्रयोग सीमा पुगेको छ। व्यवस्थापकलाई सम्पर्क गर्नुहोस्।','failed-precondition':'आवश्यक पूर्वसर्त पूरा भएको छैन। व्यवस्थापकलाई सम्पर्क गर्नुहोस्।','deadline-exceeded':'अनुरोधको समयसीमा सकियो। फेरि प्रयास गर्नुहोस्।','not-found':'खोजिएको विवरण भेटिएन।','already-exists':'यो विवरण पहिल्यै दर्ता छ।','unauthenticated':'पहिले लगइन गर्नुहोस्।'
};
const exact={
 'Attendance changed; reload before updating':'हाजिरी अर्को अनुरोधबाट परिवर्तन भएको छ वा पहिले नै सुरक्षित छ। Load थिचेर हालको विवरण जाँच्नुहोस्, त्यसपछि Edit / Update गर्नुहोस्।',
 'Attendance identity requires review':'हाजिरीको पहिचान पुष्टि भएन। पुनः Load गरेर सही अभिलेख जाँच्नुहोस्।',
 'Existing attendance identity or format mismatch':'सुरक्षित हाजिरीको ढाँचा वा पहिचान मिलेन। पुरानो अभिलेख सुरक्षित छ।',
 'तपाईंलाई कुनै कक्षाको हाजिरी जिम्मेवारी तोकिएको छैन।':'तपाईंलाई कुनै कक्षाको हाजिरी जिम्मेवारी तोकिएको छैन। School Admin सँग सम्पर्क गर्नुहोस्।',
 'No verified attendance duty':'तपाईंलाई यो कक्षाको हाजिरी जिम्मेवारी तोकिएको छैन।',
 'Attendance duty inactive or mismatched':'यो कक्षाको हाजिरी जिम्मेवारी सक्रिय छैन। School Admin सँग सम्पर्क गर्नुहोस्।',
 'Complete class and subject marks required':'पूर्ण कक्षाको सबै विषयको अङ्क अभिलेख उपलब्ध छैन। Marks Entry र परीक्षा छनोट जाँच्नुहोस्।',
 'No matching records for selected exam':'छानिएको परीक्षाका अङ्क अभिलेख भेटिएनन्।',
 'Multiple exams in this class and term; explicit exam selection required':'यो कक्षा र Term मा एकभन्दा बढी परीक्षा छन्। सही परीक्षा छान्नुहोस्।',
 'Historical exam identity or academic year not verified':'पुरानो परीक्षा वा शैक्षिक वर्ष प्रमाणित भएन।',
 'Foreign, inactive or duplicate subject':'विषयको सक्रिय अवस्था, पहिचान र Credit Hour जाँच्नुहोस्।',
 'Foreign, inactive or duplicate student':'विद्यार्थीको सक्रिय अवस्था र अभिलेख जाँच्नुहोस्।',
 'Duplicate class subject marks':'एउटै विद्यार्थी र विषयका दोहोरो अङ्क भेटिए। अभिलेख जाँच्नुहोस्।',
 'Incompatible V46 IEMIS assessment components':'सुरक्षित अङ्कका शीर्षकहरू V46 IEMIS ढाँचासँग मिलेनन्। Assessment Settings जाँच्नुहोस्।',
 'V47 publication runtime unavailable':'V47 को सुरक्षित प्रकाशन सर्भर उपलब्ध छैन। सुरक्षित मस्यौदा यथावत् छ।',
 'Settings already exist. No changes made':'छानिएका Term मध्ये कुनैको सेटिङ पहिल्यै छ। कुनै नयाँ सेटिङ सिर्जना गरिएको छैन।',
 'Choose distinct examination terms':'फरक Term हरू मात्र छान्नुहोस्।',
 'Invalid or duplicate examination component setting':'कुनै विषयको Assessment Settings (शीर्षक वा पूर्णाङ्क) मिलेको छैन। School Admin ले Marks Entry मा त्यो विषयको Settings सच्याउनुहोस्।',
 'Active component settings required':'कुनै विषयको सक्रिय Assessment Settings छैन। School Admin ले Marks Entry मा Settings बनाउनुहोस्।',
 'Verified subject examination settings required':'छानिएको कक्षा, विषय र Term को Assessment Settings भेटिएन। School Admin ले Settings जाँच्नुहोस्।',
 'Primary learning achievement requires a count and obtained score with maximum count × 4; full marks are derived':'कक्षा १–५ को Settings मा "सिकाइ उपलब्धि संख्या" र "प्राप्त सिकाइ उपलब्धि" (संख्या × ४ सम्म) मात्र हुनुपर्छ। School Admin ले Settings सच्याउनुहोस्।',
 'Primary learning achievement requires whole count and obtained marks within count × 4':'कक्षा १–५ मा उपलब्धि संख्या पूर्ण अङ्कमा र प्राप्त उपलब्धि संख्या × ४ भित्र हुनुपर्छ।',
 'School ID must be an IEMIS number string (5–20 digits)':'विद्यालयको IEMIS ID ५–२० अङ्कको हुनुपर्छ।',
 'Valid school name required':'विद्यालयको मान्य नाम राख्नुहोस्।',
 'School unavailable':'विद्यालय उपलब्ध छैन वा सक्रिय छैन। IEMIS ID र विद्यालयको अवस्था जाँच्नुहोस्।',
 'Membership unavailable':'यस विद्यालयमा सक्रिय सदस्यता प्रमाणित भएन। विद्यालयको प्रशासकलाई सम्पर्क गर्नुहोस्।',
 'Sign-in required':'पहिले लगइन गर्नुहोस्।',
 'Authentication changed during verification':'प्रमाणीकरण गर्दा लगइन परिवर्तन भयो। फेरि लगइन गर्नुहोस्।',
 'Cross-school profile rejected':'अर्को विद्यालयको विवरण प्रयोग गर्न मिल्दैन।',
 'Login changed during profile load':'विद्यालयको विवरण लोड गर्दा लगइन परिवर्तन भयो। फेरि लगइन गर्नुहोस्।',
 'School is no longer active':'विद्यालय अब सक्रिय छैन। व्यवस्थापकलाई सम्पर्क गर्नुहोस्।',
 'School not found or access denied':'विद्यालय भेटिएन वा अनुमति छैन।','School is inactive':'विद्यालय निष्क्रिय छ।','School inactive':'विद्यालय निष्क्रिय छ।','No school membership':'यस विद्यालयमा तपाईंको सदस्यता छैन।','Active School Admin membership required':'सक्रिय School Admin सदस्यता आवश्यक छ।','School Admin required':'School Admin अनुमति आवश्यक छ।','School Admin sign-in required':'School Admin बाट लगइन गर्नुहोस्।','Super Admin required':'Super Admin अनुमति आवश्यक छ।','School Admin permission required':'School Admin अनुमति आवश्यक छ।','Enter email and password':'इमेल र पासवर्ड राख्नुहोस्।','Enter a valid subject name and class':'मान्य विषयको नाम र कक्षा राख्नुहोस्।','Check student name, class and roll number':'विद्यार्थीको नाम, कक्षा र रोल नम्बर जाँच्नुहोस्।','Enter every scenario value':'अनुमानका सबै विवरण भर्नुहोस्।','Login expired':'लगइनको समय सकियो। फेरि लगइन गर्नुहोस्।','School membership changed':'विद्यालयको सदस्यता परिवर्तन भएको छ। फेरि लगइन गर्नुहोस्।','School session changed':'विद्यालयको सत्र परिवर्तन भएको छ। फेरि लगइन गर्नुहोस्।','Session changed':'सत्र परिवर्तन भएको छ। फेरि लगइन गर्नुहोस्।'
};
export function neError(error){
 const code=typeof error?.code==='string'?error.code.replace(/^firestore\//,''):'';
 if(code==='smss/elective-roster-required'){
  const c=error?.electiveCounts;
  const count=(x,max)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
  if(c&&count(c.students,1500)&&c.students>0&&count(c.missingSelections,3000)&&count(c.unresolvedSelections,3000)&&count(c.expected,45000)&&count(c.records,30000)){
   const msg='कक्षा सूची: '+c.students+' विद्यार्थी। छुटेका ऐच्छिक छनोट: '+c.missingSelections+'; नमिलेका छनोट: '+c.unresolvedSelections+'। प्रमाणित छनोटका आधारमा अपेक्षित अङ्क अभिलेख: '+c.expected+'; उपलब्ध: '+c.records+'।';
   const action=c.missingSelections+c.unresolvedSelections>0?' Student Record मा सम्बन्धित विद्यार्थीको सही विषय छनोट पुष्टि गर्नुहोस्।':'';
   return msg+action+' Marks Entry र मूल परीक्षा अभिलेख जाँच्नुहोस्। पूर्ण Ledger/GPA/Grade Sheet रोकिएको छ; छुटेका अङ्कलाई शून्य मानिएको छैन।';
  }
 }
 if(code==='smss/incomplete-legacy-grid'){
  const c=error.reportCounts;
  if(c&&Number.isSafeInteger(c.students)&&c.students>=1&&c.students<=1500&&Number.isSafeInteger(c.subjects)&&c.subjects>=1&&c.subjects<=30&&Number.isSafeInteger(c.records)&&c.records>=0&&c.records<=30000&&c.expected===c.students*c.subjects&&(c.records!==c.expected||Array.isArray(c.subjectCoverage)&&c.subjectCoverage.some(x=>Number.isSafeInteger(x?.missing)&&x.missing>0))){
   const coverage=c.subjectCoverage;
   const valid=Array.isArray(coverage)&&coverage.length===c.subjects&&coverage.every(x=>x&&typeof x.subject==='string'&&x.subject.trim().length>0&&x.subject.length<=160&&!Array.from(x.subject).some(ch=>ch.charCodeAt(0)<32||ch.charCodeAt(0)===127)&&x.expected===c.students&&Number.isSafeInteger(x.recorded)&&x.recorded>=0&&x.recorded<=x.expected&&x.missing===x.expected-x.recorded);
   if(valid){
    const gaps=coverage.filter(x=>x.missing>0);
    if(gaps.length){
     const detail=gaps.map(x=>x.subject+': '+x.recorded+'/'+x.expected).join(', ');
     const missing=gaps.reduce((n,x)=>n+x.missing,0);
     return 'पूर्ण Grade Preview तयार भएन। '+c.students+' विद्यार्थी र Assessment Settings अनुसार '+c.subjects+' विषयका '+c.expected+' अङ्क अभिलेख चाहिन्छन्; उपलब्ध '+c.records+' छन्। अपुग विषय: '+detail+'। '+missing+' अङ्क अभिलेख बाँकी छन्। Previous Marks (V46) मा नयाँ V47 Save मिसिँदैन। पूर्ण V47 Grade Sheet का लागि एउटै V47 Reviewed Save मा सबै छानिएका विषयका वास्तविक अङ्क पूरा गरी Save गर्नुहोस्। नदर्ता भएको अङ्कलाई शून्य मानिएको छैन।';
    }
   }
   return 'पूर्ण Grade Preview तयार भएन। '+c.students+' विद्यार्थी, '+c.subjects+' विषय, '+c.records+' अङ्क अभिलेख उपलब्ध छन्। पूर्ण कक्षा–विषय तालिकाको आधार '+c.expected+' अभिलेख हो। दोहोरो, नमिलेको वा परीक्षा छनोटको अभिलेख जाँच्नुहोस्।';
  }
 }
 if(code==='smss/report-settings-missing'&&Number.isSafeInteger(error?.missingSubjectCount)&&error.missingSubjectCount>0&&error.missingSubjectCount<=100)
  return error.missingSubjectCount+' सक्रिय विषयको Assessment Settings तयार छैन। पूर्ण Grade Ledger, GPA र Grade Sheet रोकिएको छ। School Admin ले Settings पूरा गर्नुहोस्। Historical Reference वा Settings भएका विषयको Mark Ledger छुट्टै हेर्न सकिन्छ।';
 if(['smss/report-settings-missing','smss/report-draft-missing','smss/report-publication-missing','smss/report-reviewed-save-missing'].includes(code)&&typeof error?.missingSubjectName==='string'){
  const name=error.missingSubjectName.trim();
  if(name.length>0&&name.length<=160&&!/[\u0000-\u001f\u007f]/.test(name))
   return 'पहिलो भेटिएको अपूर्ण विषय: '+name+'। '+errors[code];
 }
 if(Object.hasOwn(errors,code))return errors[code];
 const message=typeof error==='string'?error:error?.message;
 if(typeof message==='string'&&Object.hasOwn(exact,message))return exact[message];
 return 'अनुरोध पूरा भएन। विवरण र अनुमति जाँचेर पुनः प्रयास गर्नुहोस्।';
}
const registry={'Document ID is not a valid IEMIS number':'विद्यालयको ID मान्य IEMIS नम्बर होइन','School ID does not match document ID':'विद्यालयको ID अभिलेखसँग मिलेन','IEMIS code does not match document ID':'IEMIS नम्बर अभिलेखको ID सँग मिलेन','Missing or invalid school name':'विद्यालयको नाम छुटेको वा अमान्य छ','Invalid active status':'सक्रिय अवस्था अमान्य छ','Invalid registry record':'विद्यालयको दर्ता अभिलेख अमान्य छ'};
export const neRegistryIssue=issue=>Object.hasOwn(registry,issue)?registry[issue]:'विद्यालयको विवरण जाँच आवश्यक छ';

// Explicit user review; either cancellation prevents the caller from writing.
export function confirmSaveReview(details,action='Save',ask=message=>window.confirm(message)){
 const verb=action==='Update'?'Update':'Save';
 return ask('Review details (1/2)\n'+details+'\nकुनै विवरण छुटेको छ भने Cancel गर्नुहोस्।')===true &&
  ask('Final confirmation (2/2)\n'+details+'\nAre you sure you want to '+verb.toLowerCase()+'?')===true;
}
