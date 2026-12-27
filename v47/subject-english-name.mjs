// English name for a subject stored in Nepali. A name that is not known gives null, never a guess.
// Names are compared with NFC, one kind of spacing and without the spelling differences seen in school records.
import {isEnglishSubjectName} from './subject-validation.mjs';
const NEPALI=/[\u0900-\u097f]/;
const plain=v=>String(v??'').normalize('NFC').replace(/[\u200b-\u200d\ufeff]/g,'').replace(/[(),:।–—_/.-]/g,' ').replace(/\s+/g,' ').trim()
 .replace(/अङ्ग्रेजी|अँग्रेजी|अंग्रेजि/g,'अंग्रेजी').replace(/कम्प्यूटर|कम्पुटर/g,'कम्प्युटर').replace(/मानवमूल्य/g,'मानव मूल्य').replace(/ (?:एवम्|एवं|र|तथा|व) /g,' र ').replace(/सृजनात्मक/g,'सिर्जनात्मक').replace(/सेरो फेरो/g,'सेरोफेरो');
const NAMES=new Map(Object.entries({
 'नेपाली':'Nepali','नेपाली भाषा':'Nepali','अंग्रेजी':'English','अंग्रेजी भाषा':'English','गणित':'Mathematics',
 'विज्ञान':'Science','विज्ञान र प्रविधि':'Science & Technology',
 'सामाजिक':'Social Studies','सामाजिक अध्ययन':'Social Studies','सामाजिक शिक्षा':'Social Studies','सामाजिक अध्ययन र मानव मूल्य शिक्षा':'Social Studies & Human Value Education',
 'सामाजिक अध्ययन र जीवनोपयोगी शिक्षा':'Social Studies & Life Skills Education',
 'स्वास्थ्य शारीरिक र सिर्जनात्मक कला':'Health Physical & Creative Art','स्वास्थ्य शारीरिक शिक्षा र सिर्जनात्मक कला':'Health Physical & Creative Art',
 'स्वास्थ्य र शारीरिक शिक्षा':'Health & Physical Education','स्वास्थ्य शिक्षा':'Health Education','स्वास्थ्य':'Health','शारीरिक शिक्षा':'Physical Education','सिर्जनात्मक कला':'Creative Art',
 'सेरोफेरो':'Hamro Serofero','हाम्रो सेरोफेरो':'Hamro Serofero',
 'स्थानीय':'Local Subject','स्थानीय विषय':'Local Subject','स्थानीय पाठ्यक्रम':'Local Subject','मातृभाषा':'Mother Tongue or Local Subject','मातृभाषा वा स्थानीय विषय':'Mother Tongue or Local Subject','मातृभाषा स्थानीय विषय':'Mother Tongue or Local Subject',
 'कम्प्युटर':'Computer Science','कम्प्युटर विज्ञान':'Computer Science','कम्प्युटर शिक्षा':'Computer Science',
 'वातावरण विज्ञान':'Environment Science','अतिरिक्त गणित':'Additional Mathematics','लेखा':'Account','अर्थशास्त्र':'Economics',
 'कृषि':'Agriculture','शिक्षा':'Education','नैतिक शिक्षा':'Moral Education','संस्कृत':'Sanskrit','सामान्य ज्ञान':'General Knowledge',
 'पेसा व्यवसाय र प्रविधि शिक्षा':'Occupation Business & Technology Education','पेशा व्यवसाय र प्रविधि शिक्षा':'Occupation Business & Technology Education',
 'भौतिक विज्ञान':'Physics','भौतिकशास्त्र':'Physics','रसायन विज्ञान':'Chemistry','रसायनशास्त्र':'Chemistry','जीव विज्ञान':'Biology',
 'इतिहास':'History','भूगोल':'Geography','समाजशास्त्र':'Sociology','राजनीतिशास्त्र':'Political Science','होटल व्यवस्थापन':'Hotel Management','व्यावसायिक गणित':'Business Mathematics','व्यवसाय अध्ययन':'Business Studies'
}));
for(const s of ['धुनिबेँशी','धुनिबेशी','धुनिवेशी','धुनिबेसी','धुनीबेँसी','धुनीबेशी','धुनिबेंशी'])NAMES.set('हाम्रो '+s,'Hamro Dhunibeshi');
const PREFIX=[[/^ऐच्छिक (?:द्वितीय|दोस्रो|२|2|II) /,'Optional II: '],[/^ऐच्छिक (?:प्रथम|पहिलो|१|1|I) /,'Optional I: '],[/^ऐच्छिक /,'Optional '],[/^अनिवार्य /,'Comp. ']];
export const hasNepaliText=v=>NEPALI.test(String(v??''));
export function englishSubjectName(value){
 const raw=String(value??'').normalize('NFC').trim();
 if(!NEPALI.test(raw))return raw||null;
 const whole=plain(raw);
 if(NAMES.has(whole))return NAMES.get(whole);
 for(const [start,label] of PREFIX)if(start.test(whole)){const rest=NAMES.get(whole.replace(start,''));return rest?label+rest:null}
 // Both languages in one name, such as "गणित / Mathematics": the school's own English part is kept.
 const latin=raw.replace(/[\u0900-\u097f\u200b-\u200d]+/g,' ').replace(/\(\s*\)/g,' ').replace(/\s+/g,' ').replace(/^[\s/|,:–—-]+|[\s/|,:–—-]+$/g,'').replace(/^\(([^()]*)\)$/,'$1').trim();
 return /[A-Za-z]{3}/.test(latin)&&isEnglishSubjectName(latin)?latin:null;
}
