import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {englishLabel} from './english-labels.mjs';
import {LABELS} from './english-labels-data.mjs';
for(const [ne,en] of [['१. परीक्षाको तयारी','1. Exam Preparation'],['कक्षा १२','Class 12'],['+ नयाँ कर्मचारी','+ New Staff'],['📅 कहिले के गर्ने?','📅 What to Do When?'],['हटाइएका ० जना फेरि ल्याउने','Bring Back 0 Removed'],
 ['साउन महिना','Shrawan'],['असार बन्द','Asar closed'],['साउन देखि असोज सम्म (3 महिना)','Shrawan to Ashwin (3 months)'],['मा. शि. प्र. — 62,466.00','Secondary, First Class — 62,466.00'],['नगरपालिका शिक्षक (कक्षा ९–१०)','Municipality Teacher (Class 9–10)'],
 ['पासवर्ड बिर्सनुभयो? / Forgot Password','Forgot Password'],['📊 संक्षिप्त विश्लेषण (Analytics)','📊 Analytics'],['२०८३-०७-१५','2083-07-15'],['गणित','Mathematics'],['१. म र मेरो परिवार / Me and my family','1. Me and my family'],['११ जनाको परिचयपत्र छाप्ने / PDF','Print 11 ID Cards / PDF'],['फा. १२ — बैंक नगदी किताब','Form 12 — Bank Cash Book']])assert.equal(englishLabel(ne),en);
// Guidance, names and anything unknown stay as they are.
for(const ne of ['पहिले Term छान्नुहोस्।','नमुना शिक्षक','राम बहादुर थापा','श्री नमुना माध्यमिक विद्यालय','अङ्क Save भयो।','English only'])assert.equal(englishLabel(ne),null,ne);
for(const ne of ['तालिका Save भयो','Result Code मिलेन','नयाँ password राखियो'])assert.equal(englishLabel(ne),null,ne);
const seen=new Set();for(const line of LABELS.trim().split('\n')){assert.equal(line.split('|').length,2,line);const [ne,en]=line.split('|');assert.ok(/[\u0900-\u097f]/.test(ne)&&en&&!/[\u0900-\u097f]/.test(en),line);assert.equal((ne.match(/#/g)??[]).length>=(en.match(/#/g)??[]).length,true,line);assert.ok(!seen.has(ne),'twice: '+ne);seen.add(ne)}
for(const page of ['index.html','admin.html','result.html'])assert.match(readFileSync(new URL(page,import.meta.url),'utf8'),/english-labels\.mjs"><\/script><script/);
// Salary Setup and Accounting are worked in Nepali, as the owner asked (2083-09-12 B.S.).
assert.match(readFileSync(new URL('./native-page-view.mjs',import.meta.url),'utf8'),/\['salary\.html','accounts\.html','letters\.html'\]\.includes\(file\)\)element\.toggleAttribute\('data-keep-nepali',true\)/);
console.log('PASS fixed words of the screen in English; guidance, names and unknown words untouched');
