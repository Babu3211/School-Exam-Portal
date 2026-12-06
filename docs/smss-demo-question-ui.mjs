// Browser-only original question bank demo. All engines are the pinned V47 originals.
import {grade9PracticeLanguages,grade9PracticeTopics,grade9PracticeCapacity,generateGrade9CurriculumPractice} from './grade9-curriculum-practice.mjs';
import {generateComputerPractice,computerGridReference} from './computer-grid-practice.mjs';
import {generateMathPractice,printMathPractice} from './optional-math-practice-preview.mjs';
import {practiceUnitOptions,generatePracticePreview} from './automatic-practice-preview.mjs';
import {printReadOnlyPracticePaper} from './question-paper-cdc-preview.mjs';
import {exportPracticeDocx} from './practice-docx-export.mjs';
import pack8 from './cdc-grade8-science-practice-pack-v1.json';
import pack10 from './cdc-grade10-science-practice-pack-v1.json';
import bilingual from './cdc-science-bilingual-mcq-v1.json';
const $=id=>document.getElementById(id);
const subjects=[['math','Compulsory Mathematics'],['nepali','Nepali'],['english','English'],['science','Science and Technology'],['social','Social Studies'],['environment','Environmental Science'],['economics','Economics'],['accounting','Office Operation and Accounting'],['health','Health and Physical Education'],['computer','Optional Computer Science'],['optional_math','Optional Mathematics']];
const labels={ne:'नेपाली',en:'English',both:'Bilingual'};
let paper=null;
function options(el,values,preferred){el.replaceChildren(...values.map(([value,title])=>{const o=document.createElement('option');o.value=value;o.textContent=title;return o}));if(values.some(([v])=>v===preferred))el.value=preferred}
const grade=$('grade'),subject=$('subject'),language=$('language'),unit=$('unit'),marks=$('marks'),output=$('paper'),status=$('status'),answer=$('answers');
const say=x=>{status.textContent=x};
function clear(){paper=null;output.replaceChildren();$('print').disabled=true;$('word').disabled=true;answer.checked=false}
const isSpecial=()=>['computer','optional_math'].includes(subject.value)&&grade.value==='9';
const getPack=()=>grade.value==='8'?pack8:pack10;
function gradeChanged(){options(subject,grade.value==='9'?subjects:[['science','Science and Technology']],subject.value);subjectChanged()}
function subjectChanged(){const l=grade.value==='9'&&!isSpecial()?grade9PracticeLanguages(subject.value):['ne','en','both'];options(language,l.map(x=>[x,labels[x]]),language.value);languageChanged()}
function languageChanged(){
 clear();say('');
 try{
 if(isSpecial()){options(unit,[['all','All required units']]);unit.disabled=true;marks.disabled=true;marks.value=subject.value==='computer'?'50':'75';return;}
 unit.disabled=false;marks.disabled=false;
 const choices=grade.value==='9'?grade9PracticeTopics(subject.value,language.value).filter(u=>u.topics.some(t=>t.available>0)).map(u=>[u.id,u.name]):practiceUnitOptions({pack:getPack(),bilingual,language:language.value}).filter(u=>u.available>0).map(u=>[u.id,u.name]);
 options(unit,choices,unit.value);if(!choices.length)throw Error('No reviewed original question bank for this selection');
 unitChanged();
 }catch(e){say(e.message)}
}
function unitChanged(){clear();if(isSpecial())return;try{if(grade.value==='9'){const p=grade9PracticeCapacity({key:subject.value,language:language.value,topicIds:[unit.value],coverage:'unit',fullMarks:6});marks.value=p.possible.includes(6)?'6':String(p.possible[0]??1);say('Available question marks: '+p.possible.join(', '));}else{marks.value='6';say('Choose supported marks for the selected original science unit.');}}catch(e){say(e.message)}}
function render(){if(!paper)return;const html=paper.questionFormat==='cdc_optional_math_composite'?printMathPractice({paper,showAnswers:answer.checked}):printReadOnlyPracticePaper({paper,showAnswers:answer.checked});const doc=new DOMParser().parseFromString(html,'text/html');const style=doc.querySelector('style');$('printStyle').textContent=style?.textContent??'';output.replaceChildren(...[...doc.body.childNodes].map(n=>document.importNode(n,true)));$('print').disabled=false;$('word').disabled=false;say('Generated '+paper.questionCount+' original practice questions · Full marks '+paper.totalMarks);}
function generate(){
 clear();try{
 const common={schoolId:'999999999',schoolName:'Demo School',language:language.value};
 if(grade.value==='9'&&subject.value==='computer')paper=generateComputerPractice(common);
 else if(grade.value==='9'&&subject.value==='optional_math')paper=generateMathPractice(common);
 else if(grade.value==='9')paper=generateGrade9CurriculumPractice({...common,key:subject.value,topicIds:[unit.value],fullMarks:Number(marks.value),coverage:'unit'});
 else paper=generatePracticePreview({...common,pack:getPack(),bilingual,topicIds:[unit.value],fullMarks:Number(marks.value)});
 render();
 }catch(e){clear();say(e.message)}
}
grade.addEventListener('change',gradeChanged);subject.addEventListener('change',subjectChanged);language.addEventListener('change',languageChanged);unit.addEventListener('change',unitChanged);marks.addEventListener('input',clear);$('generate').addEventListener('click',generate);answer.addEventListener('change',render);
$('print').addEventListener('click',()=>{if(paper)window.print()});
$('word').addEventListener('click',async()=>{const selected=paper;if(!selected)return;try{const bytes=await exportPracticeDocx({document,paper:selected,assertCurrent:()=>{if(paper!==selected)throw Error('Paper changed')}});const blob=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download='SMSS_DEMO_Practice_Class_'+selected.grade+'.docx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000)}catch(e){say(e.message)}});
gradeChanged();document.documentElement.dataset.demoReady='true';
