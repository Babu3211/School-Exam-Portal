// V46-style student list and explicit workspaces. Presentation only; no mutation APIs.
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {UPLOAD_STYLE} from './excel-upload-panel.mjs';
const LABELS={studentNameNepali:'Student Name (Nepali)',dob:'Date of Birth (B.S.)',dobAD:'Date of Birth (A.D.)',studentIemisId:'Student IEMIS No.',nebRegNo:'NEB Registration No.',symbolNo:'Symbol No.'};
const GROUPS=[['Basic Information',['studentNameNepali','gender','section','studentIemisId','admissionNo','dob','dobAD']],['Family & Contact',['fatherName','motherName','guardianName','phone']],['Address & Other Details',['permanentAddress','temporaryAddress','motherTongue','disabilityType','birthRegistrationNo','nebRegNo','symbolNo']]];
export function installStudentWorkspace(root){
 const $=id=>root.getElementById(id),doc=root.ownerDocument??root;
 const make=(tag,text)=>{const e=doc.createElement(tag);if(text)e.textContent=text;return e};
 const button=(text,id)=>{const b=make('button',text);b.type='button';if(id)b.id=id;return b};
 const list=$('recordsArea'),addArea=$('createArea'),editArea=$('editArea'),excelArea=$('importArea');
 const title=make('h2','Student Information');list.insertBefore(title,list.firstChild);$('heading').hidden=true;
 const toolbar=make('div');toolbar.className='student-list-actions';$('refresh').before(toolbar);
 const filterLabel=make('label','Class');const classFilter=make('select');classFilter.id='studentClassFilter';
 for(const cls of SCHOOL_CLASSES){const option=make('option',/^[0-9]+$/.test(cls)?'Class '+cls:cls);option.value=cls;classFilter.append(option)}
 const all=make('option','All classes');all.value='all';classFilter.append(all);classFilter.value='1';filterLabel.append(classFilter);toolbar.append(filterLabel);
 const add=$('addStudentAction')??button('+ Add Student','addStudentAction');add.textContent='+ Add Student';const exportClass=$('exportExcel'),exportSchool=$('exportAllExcel'),excel=$('studentExcelAction'),sample=$('sampleExcel');toolbar.append(add,exportClass,exportSchool,excel,sample,$('refresh'));
 const choices=make('a','Optional Subjects');choices.id='studentOptionalSubjects';choices.className='student-link';choices.hidden=true;excel.before(choices);
 const syncChoices=admin=>{const cls=classFilter.value;choices.hidden=!admin||!['9','10','11','12'].includes(cls);choices.href='./subject-manager.html?classId='+cls+'&open=student-subjects'};let adminView=false;classFilter.addEventListener('change',()=>syncChoices(adminView));
 const syncExport=()=>{const every=classFilter.value==='all',cls=classFilter.selectedOptions[0]?.textContent??'';exportClass.hidden=every;exportSchool.hidden=!every;exportClass.textContent='Excel Export – '+cls;exportSchool.textContent='Excel Export – All'};classFilter.addEventListener('change',syncExport);
 const heads=list.querySelectorAll('thead th');['Roll','Student Name','Class','IEMIS No.','Action'].forEach((v,i)=>{if(heads[i])heads[i].textContent=v});const sn=make('th','S.N.');sn.scope='col';heads[0].before(sn);const actionHead=heads[4];for(const head of list.querySelectorAll('thead th'))head.scope='col';
 const table=$('students').closest('table');table.classList.add('student-list-table');table.setAttribute('aria-label','Class-wise student records');const scroll=table.parentElement;scroll.classList.add('student-table-scroll');list.insertBefore($('count'),scroll);list.append($('next'));$('next').hidden=true;
 const backButtons=[];for(const area of [addArea,editArea,excelArea]){const back=button('← Student List');back.className='student-back';area.prepend(back);backButtons.push(back);}
 addArea.querySelector('h2').textContent='Add Student';editArea.querySelector('h2').textContent='Edit Student';
 function group(panel,attribute){
  const labels=[...panel.querySelectorAll('label')],used=new Set();
  const field=(label)=>label.querySelector('input')?.dataset[attribute];
  for(const [name,keys] of GROUPS){
   const group=make('div');group.className='student-profile-group';const summary=button(name);summary.className='student-group-button';summary.setAttribute('aria-expanded','false');group.append(summary);const grid=make('div');grid.className='student-form-grid';grid.hidden=true;summary.onclick=()=>{grid.hidden=!grid.hidden;summary.setAttribute('aria-expanded',String(!grid.hidden));};
   for(const key of keys){const label=labels.find(l=>field(l)===key);if(label){used.add(label);if(LABELS[key])label.firstChild.textContent=LABELS[key];grid.append(label);}}
   if(grid.children.length){group.append(grid);panel.append(group);}
  }
  const other=labels.filter(l=>!used.has(l));if(other.length){const group=make('div');group.className='student-profile-group';const toggle=button('Additional Details');toggle.className='student-group-button';toggle.setAttribute('aria-expanded','false');const grid=make('div');grid.className='student-form-grid';grid.hidden=true;toggle.onclick=()=>{grid.hidden=!grid.hidden;toggle.setAttribute('aria-expanded',String(!grid.hidden));};grid.append(...other);group.append(toggle,grid);panel.append(group);}
 }
 const show=(mode,role)=>{const admin=role==='school_admin';list.hidden=mode!=='list';addArea.hidden=mode!=='add'||!admin;editArea.hidden=mode!=='edit'||!admin;excelArea.hidden=mode!=='excel'||!admin;add.hidden=excel.hidden=sample.hidden=!admin;adminView=admin;syncChoices(admin);syncExport();actionHead.hidden=!admin;for(const area of [addArea,editArea])for(const toggle of area.querySelectorAll('.student-group-button')){const grid=toggle.nextElementSibling;grid.hidden=true;toggle.setAttribute('aria-expanded','false');}};
 const reset=()=>{for(const area of [list,addArea,editArea,excelArea])area.hidden=true;classFilter.value='1';syncExport();};
 const style=make('style');style.textContent=`
 [hidden]{display:none!important} .student-list-actions{display:flex;flex-wrap:wrap;align-items:end;gap:8px;margin:8px 0} .student-list-actions label{margin:0;min-width:130px}
 .student-list-actions select{display:block;width:100%;margin-top:4px} .student-list-actions button,.student-back{min-height:44px;margin:0}
 .student-link{display:inline-flex;align-items:center;min-height:44px;box-sizing:border-box;padding:9px 12px;border:1px solid #a7bed6;border-radius:7px;background:white;color:#175e9e;text-decoration:none}
 .student-back{background:white;color:#175e9e;border-color:#a7bed6;margin-bottom:12px}
 ${UPLOAD_STYLE}
 #createArea label,#editArea label,#importArea label{display:block;min-width:0;font-weight:600}
 #createArea label>input,#editArea label>input,#createArea label>select,#editArea label>select,#importArea label>input{display:block;width:100%;margin-top:4px;min-height:44px;font-size:16px}
 .student-profile-group{border:1px solid #dbe5ef;border-radius:8px;padding:10px;margin:8px 0}
 .student-group-button{font-weight:700;color:#175e9e;background:#eef5fc;border-color:#b8cde1;cursor:pointer;padding:8px 12px;width:100%;text-align:left;min-height:44px}.student-group-button[aria-expanded=true]{background:#175e9e;color:white}
 .student-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}
 .student-elective-summary{padding:8px 12px;border:1px solid #dbe5ef;border-radius:8px;margin:10px 0}.student-elective-summary p{margin:4px 0}.student-elective-summary small{color:#526b83}
 #recordsArea .student-table-scroll{overflow:auto;max-width:100%;max-height:65vh;border:1px solid #dbe5ef;border-radius:8px} #recordsArea .student-list-table{min-width:680px!important;border-collapse:separate;border-spacing:0} #recordsArea .student-list-table :is(td,th){min-width:0!important;padding:8px 10px} #recordsArea .student-list-table th{position:sticky;top:0;z-index:1;background:#e8f2fc;color:#194b78} #recordsArea .student-list-table tbody tr:nth-child(even){background:#f6faff} #recordsArea .student-list-table td:nth-child(3){min-width:150px;white-space:normal;overflow-wrap:anywhere} #recordsArea .student-list-table td:last-child button{margin:2px} #recordsArea #count{font-weight:700;color:#175e9e}
 .nepali-names>div{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr));gap:4px 14px;max-height:60vh;overflow:auto} .nepali-names label{display:block;font-weight:600;margin:4px 0} .nepali-names input{display:block;width:100%;margin-top:4px;min-height:44px;font-size:16px} .nepali-names button{min-height:44px;margin:10px 8px 0 0}
 @media(max-width:700px){.student-form-grid{grid-template-columns:1fr}.student-list-actions{gap:6px}.student-list-actions label{flex:1 1 100%}.student-list-actions button{flex:1 1 auto;font-size:13px}}
 `;(root.nodeType===9?root.head:root).append(style);
 reset();return {classFilter,add,excel,backButtons,show,reset,groupEditProfile:panel=>group(panel,'editStudentProfile'),groupAddProfile:()=>{const panel=$('additionalStudentFields'),details=panel.closest('details');if(details){details.before(panel);details.remove();}group(panel,'studentField');}};
}
