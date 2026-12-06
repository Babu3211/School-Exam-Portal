import {calculateConfiguredPercentage} from './configured-percentage.mjs';
import {previewGrade} from './iemis-grade-preview.mjs';
import {assessmentStagePercentage,reviewCombinedAchievement} from './primary-assessment-percentage.mjs';
import {grade9CompulsoryMathPracticeBank} from './cdc-grade9-compulsory-math-practice.mjs';
import './iemis-importer-transfer.js';
import {previewPayroll} from './accounting/payroll-preview.mjs';
import {createVoucherDraft} from './accounting/voucher-draft.mjs';

// All demo records are synthetic and live only in this tab's memory.
const subjects=Object.freeze([{name:'Mathematics',theoryFullMarks:75,practicalFullMarks:25},{name:'English',theoryFullMarks:75,practicalFullMarks:25},{name:'Science',theoryFullMarks:75,practicalFullMarks:25}]);
const seed=()=>[
 {id:'D001',name:'Demo Student 01',roll:1,attendance:'Present',marks:[{theory:64,practical:22},{theory:57,practical:20},{theory:60,practical:23}]},
 {id:'D002',name:'Demo Student 02',roll:2,attendance:'Present',marks:[{theory:51,practical:19},{theory:60,practical:21},{theory:53,practical:18}]},
 {id:'D003',name:'Demo Student 03',roll:3,attendance:'Absent',marks:[{theory:46,practical:18},{theory:48,practical:19},{theory:50,practical:20}]}
];
const tabs={admin:['Dashboard','School Profile','Students','Teacher & Staff','Marks Entry','Attendance','Mark Ledger','Grade Sheet','CDC Assessment','Question Paper','IEMIS Importer','Online Result','Salary','Accounting'],teacher:['Dashboard','Marks Entry','Attendance','Mark Ledger','Grade Sheet','CDC Assessment','Question Paper','IEMIS Importer','Online Result'],viewer:['Dashboard','Students','Mark Ledger','Grade Sheet','Online Result']};
let records=seed(),role='admin',tab='Dashboard',subjectIndex=0,selectedStudent='D001',started=Date.now();
let assessment={regular:'2343',support:'____'},published=null;
const sampleScope={schoolId:'000000000',fiscalYear:'2083/84'};
const sampleStaff=[{id:'demo-staff',name:'Demo Teacher 01',schoolId:sampleScope.schoolId,active:true}];
const sampleComponents=[{id:'allowance',name:'Allowance',type:'earning'},{id:'fund',name:'Provident fund',type:'deduction'},{id:'insurance',name:'Insurance',type:'deduction'},{id:'tax',name:'Tax',type:'deduction'}].map(x=>({...x,...sampleScope,active:true}));
const sampleAccounts=[{id:'cash',type:'cash'},{id:'income',type:'income'},{id:'expense',type:'expense'}].map(x=>({...x,schoolId:sampleScope.schoolId,active:true}));
const $=id=>document.getElementById(id);
const panel=$('demoPanel'),nav=$('demoNav');
function element(tag,text,parent){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(parent)parent.append(e);return e}
function heading(title,description){panel.replaceChildren();element('h2',title,panel);if(description)element('p',description,panel).className='muted'}
function table(headers,rows,parent=panel){const wrap=element('div',undefined,parent);wrap.className='scroll';const t=element('table',undefined,wrap);const h=element('tr',undefined,element('thead',undefined,t));for(const title of headers){const th=element('th',title,h);th.scope='col'}const body=element('tbody',undefined,t);for(const row of rows){const tr=element('tr',undefined,body);for(const cell of row){const td=element('td',undefined,tr);if(cell instanceof Node)td.append(cell);else td.textContent=String(cell)}}return t}
function button(label,handler,parent=panel){const b=element('button',label,parent);b.type='button';b.className='primary';b.addEventListener('click',handler);return b}
function select(options,value,handler){const s=element('select');for(const [v,label] of options){const opt=element('option',label,s);opt.value=String(v)}s.value=String(value);s.addEventListener('change',()=>handler(s.value));return s}
function markInput(value,max,label){const i=element('input');i.type='number';i.min='0';i.max=String(max);i.step='0.01';i.value=String(value);i.required=true;i.setAttribute('aria-label',label);return i}
function notify(message){$('status').textContent=message}
function reset(){assessment={regular:'2343',support:'____'};published=null;records=seed();subjectIndex=0;selectedStudent='D001';started=Date.now();tab='Dashboard';render();notify('नमुना डाटा पुनः सुरु भयो।')}
function summary(student,index){const result=calculateConfiguredPercentage(subjects[index],student.marks[index]);return {...result,grade:previewGrade(result.percentage)?.grade??'—'}}
function allowedSubjects(){return role==='teacher'?[0]:[0,1,2]}
function dashboard(){heading('Namaste! Welcome to Demo School','Academic Year 2083 · Class 6 · Sample records only');const grid=element('div',undefined,panel);grid.className='metrics';for(const [label,value] of [['Students',records.length],['Teachers',2],['Classes',1],['Subjects',3],['Present',records.filter(x=>x.attendance==='Present').length]]){const m=element('div',undefined,grid);m.className='metric';element('span',label,m);element('strong',String(value),m)}element('p','Select a menu to try the sample workflow. No official account or records are used.',panel)}
function students(){heading('Student Information','Fictional Class 6 roster');table(['Roll','Student ID','Student name','Class'],records.map(r=>[r.roll,r.id,r.name,'6']))}
function marks(){heading('Marks Entry','First Term 2083 · Class 6 · Changes remain in this demo tab only.');const s=select(allowedSubjects().map(i=>[i,subjects[i].name]),subjectIndex,v=>{subjectIndex=Number(v);renderPanel()});s.setAttribute('aria-label','Subject');panel.append(s);const inputs=records.map(r=>[markInput(r.marks[subjectIndex].theory,75,r.name+' theory'),markInput(r.marks[subjectIndex].practical,25,r.name+' practical')]);table(['Roll','Student','Theory / 75','Internal / 25'],records.map((r,i)=>[r.roll,r.name,...inputs[i]]));button('Save Demo Marks',()=>{try{if(!['admin','teacher'].includes(role)||!allowedSubjects().includes(subjectIndex))throw Error('Demo role cannot edit this subject');const proposed=inputs.map(([th,pr])=>{if(!th.checkValidity()||!pr.checkValidity())throw Error('सबै अङ्क पूर्णाङ्कभित्र भर्नुहोस्।');const entry={theory:th.valueAsNumber,practical:pr.valueAsNumber};calculateConfiguredPercentage(subjects[subjectIndex],entry);return entry});records.forEach((r,i)=>r.marks[subjectIndex]=proposed[i]);notify('नमुना अङ्क सुरक्षित भयो (यो ट्याबमा मात्र)।')}catch(e){notify(e.message)}})}
function attendance(){heading('Daily Attendance','Class 6 · Sample attendance');const controls=records.map(r=>{const s=select([['Present','Present'],['Absent','Absent'],['Leave','Leave']],r.attendance,()=>{});s.setAttribute('aria-label',r.name+' attendance');return s});table(['Roll','Student','Attendance'],records.map((r,i)=>[r.roll,r.name,controls[i]]));button('Save Demo Attendance',()=>{if(!['admin','teacher'].includes(role))return;records.forEach((r,i)=>r.attendance=controls[i].value);notify('नमुना हाजिरी सुरक्षित भयो।')})}
function ledger(){heading('Mark Ledger — Demo','First Term 2083 · Class 6 · Total percentage preview, not an official result.');const indices=allowedSubjects();table(['Roll','Student',...indices.map(i=>subjects[i].name+' / 100')],records.map(r=>[r.roll,r.name,...indices.map(i=>summary(r,i).obtainedMarks)]))}
function sheet(){heading('Grade Sheet — Demo','Sample grade bands from the V47 preview calculator. Not a certified grade sheet or GPA.');const s=select(records.map(r=>[r.id,r.name]),selectedStudent,v=>{selectedStudent=v;renderPanel()});s.setAttribute('aria-label','Student');panel.append(s);const r=records.find(x=>x.id===selectedStudent);element('h3',r.name+' · Class 6 · First Term 2083',panel);table(['Subject','Full marks','Obtained','Grade (sample)'],allowedSubjects().map(i=>{const a=summary(r,i);return [subjects[i].name,a.fullMarks,a.obtainedMarks,a.grade]}));element('p','DEMO ONLY — NOT AN OFFICIAL RESULT',panel).className='watermark';button('Print Demo Sheet',()=>window.print())}
function assessmentPanel(){
 heading('CDC Assessment — Class 4 Mathematics','Practice ratings for four illustrative learning achievements; not the complete official CDC form.');
 const names=['Recognize place value','Solve addition problems','Compare fractions','Measure length'];
 const choices=[['_','Not assessed'],...['1','2','3','4'].map(n=>[n,n])];
 const inputs=names.map((name,i)=>['regular','support'].map(stage=>{const s=select(choices,assessment[stage][i],()=>{});s.setAttribute('aria-label',name+' '+stage);return s}));
 table(['Learning achievement (sample)','Regular','Additional support'],names.map((name,i)=>[name,...inputs[i]]));
 const review=reviewCombinedAchievement(assessment.regular,assessment.support);
 element('p','Regular: '+(assessmentStagePercentage(assessment.regular).percentage??'—')+'% · Combined sample review: '+(review.percentage??'—')+'% · '+(review.grade?.letter??'Pending'),panel);
 button('Save Demo Assessment',()=>{if(!['admin','teacher'].includes(role))return;const next={regular:inputs.map(x=>x[0].value).join(''),support:inputs.map(x=>x[1].value).join('')};reviewCombinedAchievement(next.regular,next.support);assessment=next;renderPanel();notify('नमुना मूल्याङ्कन सुरक्षित भयो।')});
}
function questionPanel(){
 heading('Question Paper — Class 9 Mathematics','Original SMSS practice questions from the existing question bank; teacher review required. Not an approved CDC grid.');
 const bank=grade9CompulsoryMathPracticeBank({grade:9,subject:'Mathematics'});
 const unit=select(bank.units.map(u=>[u.unitCode,u.unitTitle]),bank.units[0].unitCode,()=>{});
 unit.setAttribute('aria-label','Unit');panel.append(unit);
 const language=select([['en','English'],['ne','Nepali'],['both','Bilingual']],'both',()=>{});
 language.setAttribute('aria-label','Language');panel.append(language);
 const output=element('div',undefined,panel);
 button('Generate Practice Paper',()=>{output.replaceChildren();const pool=bank.questions.filter(q=>q.unitCode===unit.value);const chosen=[1,2,3].map(m=>{const group=pool.filter(q=>q.marks===m);return group[Math.floor(Math.random()*group.length)]}).filter(Boolean);element('h3','Practice paper · Full marks '+chosen.reduce((a,q)=>a+q.marks,0),output);chosen.forEach((q,i)=>element('p',(i+1)+'. '+(language.value==='en'?q.questionTextEn:language.value==='ne'?q.questionText:q.questionText+' / '+q.questionTextEn)+' ['+q.marks+']',output));element('p','DEMO ONLY — TEACHER REVIEW REQUIRED',output).className='watermark'});
 button('Print Practice Paper',()=>{if(output.children.length)window.print();else notify('पहिले नमुना प्रश्नपत्र बनाउनुहोस्।')});
}
function importerPanel(){
 heading('IEMIS Importer — Safe Preview','Uses the real subject-name and column mapping helpers on synthetic data. No connection to the IEMIS website; no transfer or publication.');
 const T=globalThis.SmssIemisTransfer;
 const target=select([['50','50'],['25','25'],['100','100']],'50',()=>{});
 target.setAttribute('aria-label','Sample target full marks');panel.append(target);const output=element('div',undefined,panel);
 button('Fetch Sample SMSS Marks',()=>{const max=Number(target.value);const order=T.orderSubjects(subjects.map(s=>s.name),'Class 6');const rows=records.flatMap(r=>order.filter(name=>allowedSubjects().some(i=>subjects[i].name===name)).map(name=>{const i=subjects.findIndex(s=>s.name===name);const a=summary(r,i);return [r.id,name,T.subjectKey(name),a.obtainedMarks,100,max,(a.obtainedMarks*max/100).toFixed(2)]}));renderPreview(rows);notify('नमुना अङ्क मिलान भयो। वास्तविक IEMIS मा पठाइएको छैन।')});
 function renderPreview(rows){output.replaceChildren();table(['Student','Subject','Mapped subject','Source marks','Source full','Target full','Converted (illustration)'],rows,output)}
}
function resultPanel(){
 heading('Online Result — Demo','Only an in-memory sample publication snapshot is visible. No official results are released.');
 if(role==='admin')button('Publish Sample Result',()=>{published=records.map(r=>({id:r.id,name:r.name,marks:subjects.map((s,i)=>({subject:s.name,...summary(r,i)}))}));renderPanel();notify('नमुना नतिजा मात्र तयार भयो।')});
 if(!published){element('p','No sample results published yet. Switch to Demo Admin to publish a sample.',panel);return}
 const s=select(published.map(r=>[r.id,r.name]),selectedStudent,v=>{selectedStudent=v;renderPanel()});
 s.setAttribute('aria-label','Sample student result');panel.append(s);
 const r=published.find(x=>x.id===selectedStudent)||published[0];
 element('h3',r.name+' · First Term 2083',panel);
 table(['Subject','Marks','Grade (sample)'],r.marks.filter((_,i)=>allowedSubjects().includes(i)).map(m=>[m.subject,m.obtainedMarks,m.grade]));
 element('p','DEMO ONLY — NOT AN OFFICIAL RESULT',panel).className='watermark';
}
function moneyInput(label,value){const field=markInput(value,1000000,label);field.step='0.01';const wrap=element('label',label,panel);wrap.append(field);return field}
function paisa(field){if(!field.checkValidity())throw Error('मान्य रकम लेख्नुहोस्।');return Math.round(field.valueAsNumber*100)}
function salaryPanel(){
 heading('Salary — Sample Calculation','Manual illustrative amounts only; not verified government pay scales or statutory deductions. No payment, bank submission or posting.');
 const inputs=[moneyInput('Basic salary (NPR)',40000),moneyInput('Allowance (NPR)',2000),moneyInput('Provident fund (NPR)',4000),moneyInput('Insurance (NPR)',400),moneyInput('Tax (NPR)',500)];
 const output=element('p','',panel);
 button('Calculate Demo Salary',()=>{try{const [basic,...lines]=inputs.map(paisa);const month='2083-04';const result=previewPayroll({...sampleScope,month,staff:sampleStaff,components:sampleComponents,entries:[{...sampleScope,month,staffId:'demo-staff',reference:'SAMPLE',basicPaisa:basic,lines:lines.map((amountPaisa,i)=>({componentId:sampleComponents[i].id,amountPaisa}))}]});const t=result.totals;output.textContent='Gross NPR '+(t.grossPaisa/100).toFixed(2)+' · Deductions NPR '+(t.deductionPaisa/100).toFixed(2)+' · Net NPR '+(t.netPaisa/100).toFixed(2);notify('नमुना तलब गणना भयो।')}catch(e){notify(e.message)}});
}
function accountingPanel(){
 heading('Accounting — Sample Voucher','Illustrative cash income/expense draft; no real financial transaction or posting.');
 const kind=select([['income','Income'],['expense','Expense']],'income',()=>{});kind.setAttribute('aria-label','Voucher type');panel.append(kind);
 const amount=moneyInput('Amount (NPR)',1500);const output=element('p','',panel);
 button('Preview Demo Voucher',()=>{try{const draft=createVoucherDraft({...sampleScope,date:'2083-04-01',kind:kind.value,description:'Demo transaction',amount:(paisa(amount)/100).toFixed(2),cashAccountId:'cash',otherAccountId:kind.value,accounts:sampleAccounts});output.textContent=draft.lines.map(x=>x.accountId+': Debit NPR '+(x.debitPaisa/100).toFixed(2)+' / Credit NPR '+(x.creditPaisa/100).toFixed(2)).join(' · ');notify('नमुना भौचर मात्र तयार भयो।')}catch(e){notify(e.message)}});
}
function renderPanel(){notify('');switch(tab){case 'Dashboard':dashboard();break;case 'School Profile':heading('School Profile','Demo School · विद्यालय नमुना · Class 6 · Academic Year 2083 · No real IEMIS ID');break;case 'Students':students();break;case 'Teacher & Staff':heading('Teacher & Staff','Fictional teaching assignments');table(['Name','Role','Assignment'],[['Demo Teacher 01','Teacher','Class 6 Mathematics / Class Teacher'],['Demo Teacher 02','Teacher','Class 6 English and Science']]);break;case 'Marks Entry':marks();break;case 'Attendance':attendance();break;case 'Mark Ledger':ledger();break;case 'Grade Sheet':sheet();break;case 'CDC Assessment':assessmentPanel();break;case 'Question Paper':questionPanel();break;case 'IEMIS Importer':importerPanel();break;case 'Online Result':resultPanel();break;case 'Salary':salaryPanel();break;case 'Accounting':accountingPanel();break}}
function render(){nav.replaceChildren();if(!tabs[role].includes(tab))tab='Dashboard';for(const name of tabs[role]){const b=element('button',name,nav);b.type='button';b.setAttribute('aria-pressed',String(tab===name));b.addEventListener('click',()=>{tab=name;render()})}renderPanel()}
$('demoRole').addEventListener('change',()=>{role=$('demoRole').value;if(!Object.hasOwn(tabs,role))role='viewer';subjectIndex=0;tab='Dashboard';render()});
$('demoReset').addEventListener('click',reset);
const expire=()=>{if(Date.now()-started>=86400000)reset()};
document.addEventListener('visibilitychange',expire);
document.addEventListener('pointerdown',expire,true);
document.addEventListener('keydown',expire,true);
setInterval(expire,60000);
render();
