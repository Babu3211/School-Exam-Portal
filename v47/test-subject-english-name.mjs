import assert from 'node:assert/strict';
import {englishSubjectName} from './subject-english-name.mjs';
import {isEnglishSubjectName} from './subject-validation.mjs';
import {legacySettingsSubjectKey} from './preview-v46-mark-settings-migration.mjs';
import {primarySubjectKey} from './primary-assessment-teacher-worksheet.mjs';
import {electiveSlotForSubject} from './elective-roster-review.mjs';
import {MAIN_TERMS,EXTRA_TERMS,nepaliNamedSubjects,renameKeepsOldMarks} from './subject-manager-core.mjs';
for(const [ne,en] of [['नेपाली','Nepali'],['अङ्ग्रेजी','English'],['अंग्रेजी भाषा','English'],['गणित','Mathematics'],['विज्ञान तथा प्रविधि','Science & Technology'],
 ['सामाजिक अध्ययन तथा मानवमूल्य शिक्षा','Social Studies & Human Value Education'],['स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला','Health Physical & Creative Art'],
 ['हाम्रो सेरोफेरो','Hamro Serofero'],['हाम्रो धुनिबेँशी','Hamro Dhunibeshi'],['कम्प्यूटर विज्ञान','Computer Science'],['अनिवार्य गणित','Comp. Mathematics'],
 ['ऐच्छिक प्रथम: वातावरण विज्ञान','Optional I: Environment Science'],['ऐच्छिक द्वितीय: कम्प्युटर विज्ञान','Optional II: Computer Science'],['गणित / Mathematics','Mathematics'],['Social Studies (सामाजिक)','Social Studies']]){
 assert.equal(englishSubjectName(ne),en);assert.ok(isEnglishSubjectName(en),en);
 // Old marks, the Class 1–5 assessment and the optional group must find the renamed subject.
 for(const grade of ['1','5','6','8','9','10']){assert.equal(legacySettingsSubjectKey(ne,grade),legacySettingsSubjectKey(en,grade),ne+' '+grade);assert.equal(renameKeepsOldMarks(ne,en,grade),true)}
 if(primarySubjectKey(ne))assert.equal(primarySubjectKey(en),primarySubjectKey(ne));
 assert.equal(electiveSlotForSubject(en),electiveSlotForSubject(ne));
}
assert.equal(englishSubjectName('Nepali'),'Nepali');
for(const unknown of ['हाम्रो अज्ञात विषय','ऐच्छिक प्रथम: अज्ञात',''])assert.equal(englishSubjectName(unknown),null,'an unknown name is never guessed');
assert.equal(renameKeepsOldMarks('गणित','Science','8'),false);
assert.deepEqual(nepaliNamedSubjects([{id:'a',name:'गणित',active:true},{id:'b',name:'English',active:true},{id:'c',name:'नेपाली',active:false},{id:'d',name:'अज्ञात',active:true}]).map(s=>[s.id,s.english]),[['a','Mathematics'],['d','']]);
assert.ok([...MAIN_TERMS,...EXTRA_TERMS].every(([,label])=>/^[A-Za-z ]+$/.test(label)),'term names are in English');
console.log('PASS subject and term names in English; old marks keep their subject');
