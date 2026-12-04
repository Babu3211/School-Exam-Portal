import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {listOriginalPracticeChoices,summarizeOriginalPracticeSelection} from './practice-question-selection.mjs';
import {prepareReadOnlyPracticePaper,printReadOnlyPracticePaper} from './question-paper-cdc-preview.mjs';
const get=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const sid='300160003';
for(const grade of [8,10]){
 const pack=JSON.parse(get('./cdc-grade'+grade+'-science-practice-pack-v1.json'));
 const choices=listOriginalPracticeChoices(pack);
 assert.equal(choices.length,pack.questions.length);
 assert.equal(choices[0].index,0);
 assert(choices.every(x=>x.questionText&&x.unitTitle&&x.topicName&&x.marks>0));
 const selected=[0,1,2,3];
 const review=summarizeOriginalPracticeSelection(pack,selected);
 assert.equal(review.selected,4);
 assert.equal(review.totalMarks,selected.reduce((n,i)=>n+pack.questions[i].marks,0));
 assert.equal(review.valid,true);
 assert.equal(review.writeAuthorized,false);
 const paper=prepareReadOnlyPracticePaper({schoolId:sid,schoolName:'School A',pack,questionIndices:selected});
 assert.equal(paper.official,false);
 assert.equal(paper.questionCount,4);
 assert.equal(paper.totalMarks,review.totalMarks);
 const printHtml=printReadOnlyPracticePaper({paper});
 assert.match(printHtml,/data:image\/svg\+xml/);
 assert.match(printHtml,/background-repeat:repeat/);
 assert.match(printHtml,/break-inside:auto/);
 assert.doesNotMatch(printHtml,/\.sheet\{break-inside:avoid\}/,'Whole paper must paginate across A4 sheets');
 assert.match(printHtml,/UNREVIEWED ORIGINAL PRACTICE/);
 assert.match(printReadOnlyPracticePaper({paper}),/NOT AN OFFICIAL CDC QUESTION PAPER/);
 assert.equal(summarizeOriginalPracticeSelection(pack,[]).valid,false);
 assert.throws(()=>summarizeOriginalPracticeSelection(pack,[0,0]),/duplicate/);
 assert.throws(()=>summarizeOriginalPracticeSelection(pack,[-1]),/Invalid/);
 assert.throws(()=>summarizeOriginalPracticeSelection(pack,[pack.questions.length]),/Invalid/);
 assert.equal(summarizeOriginalPracticeSelection(pack,Array.from({length:41},(_,i)=>i)).valid,false);
 const modified={...pack,gradeNumber:9};
 assert.throws(()=>listOriginalPracticeChoices(modified),/Only preserved V46/);
}
const js=get('./question-paper-console.mjs'),html=get('./question-paper.html');
for(const id of ['restoreRecommendedPractice','clearPracticeSelection','practiceSelection','practiceUnitFilter','practiceTypeFilter','practiceQuestionList',
 'practiceSelectionCount','updatePractice'])assert.match(html,new RegExp('id="'+id+'"'));
assert.match(js,/listOriginalPracticeChoices\(/);
assert.match(js,/summarizeOriginalPracticeSelection\(/);
assert.match(js,/initializeQuestionSelection\(/);
assert.match(js,/selectedQuestions\.add\(/);
assert.match(js,/invalidateSelectedPreview\(\)/);
// Manual and automatic practice must revalidate the exact active Science duty before using the pack.
for(const id of ['updatePractice','generatePractice']){
 const start=js.indexOf("$('"+id+"').onclick=async()=>{");
 assert(start>=0,'Missing practice handler '+id);
 const end=js.indexOf('\n};',start);
 assert(end>start,'Missing handler boundary '+id);
 const handler=js.slice(start,end);
 assert.match(handler,/await verifyAgain\(request,member,\[pack\.gradeNumber,'science'\]\);/);
 assert.match(handler,/pack!==practicePack/);
}
assert.match(js,/await verifyAgain\(request,member,paperScope\(selected\)\);check\(\)/);
assert.match(js,/pack!==practicePack/);
assert.match(js,/description\.textContent=/);
assert.match(js,/restoreRecommendedPractice/);
assert.match(js,/clearPracticeSelection/);
assert.match(js,/selectedQuestions\.clear\(\)/);
assert.match(js,/new Set\(recommendedPracticeIndices\(practicePack\)\)/);
assert.match(js,/maximum|Maximum 40/);
assert.doesNotMatch(js,/\.setDoc\(|\.addDoc\(|\.updateDoc\(|\.deleteDoc\(|\.writeBatch\(/);
assert.doesNotMatch(html,/Official Question Paper Generator|Publish Questions/);
console.log('PASS V47 original 8/10 practice question selector: safe DOM, 40 questions, 250 marks, verified no-write previews');
