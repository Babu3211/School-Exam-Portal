// The statement above a wall result, for the class and term, in Nepali and English.
export const WALL_LANGUAGES=Object.freeze([['both','नेपाली र English'],['ne','नेपाली'],['en','English']]);
export const nepaliDigits=v=>String(v??'').replace(/[0-9]/g,d=>'०१२३४५६७८९'[d]);
const EN={'1st':'First Terminal Examination','2nd':'Second Terminal Examination','3rd':'Third Terminal Examination',final:'Annual (Final) Examination'};
const NE={'1st':'प्रथम त्रैमासिक परीक्षा','2nd':'दोस्रो त्रैमासिक परीक्षा','3rd':'तेस्रो त्रैमासिक परीक्षा',final:'वार्षिक परीक्षा'};
export const wallTerm=(term,lang)=>{if(!Object.hasOwn(EN,term))throw Error('Class result required');return (lang==='ne'?NE:EN)[term]};
export function wallStatements({term,classNo,year='2083',language='both'}){
 const ne='यस विद्यालयको शैक्षिक सत्र '+nepaliDigits(year)+' को '+wallTerm(term,'ne')+'मा सम्मिलित कक्षा '+nepaliDigits(classNo)+' का विद्यार्थीहरूको नतिजा तपसिल बमोजिम प्रकाशित गरिएको व्यहोरा सम्बन्धित सबैको जानकारीका लागि सूचित गरिन्छ।';
 const en='This is to notify all concerned that the result of the '+wallTerm(term,'en')+' of the academic year '+year+' B.S. for the students of Class '+classNo+' is hereby published as follows.';
 return language==='ne'?[['ne',ne]]:language==='en'?[['en',en]]:[['ne',ne],['en',en]];
}
