// V46-style student list and explicit workspaces. Presentation only; no mutation APIs.
import {SCHOOL_CLASSES} from './class-catalog.mjs';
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
 const add=$('addStudentAction')??button('+ Add Student','addStudentAction');add.textContent='+ Add Student';const excel=button('Excel Tools','studentExcelAction');toolbar.append(add,$('refresh'),excel);
 const heads=list.querySelectorAll('thead th');['Roll','Student Name','Class','IEMIS No.','Action'].forEach((v,i)=>{if(heads[i])heads[i].textContent=v});
 const table=$('students').closest('table');table.classList.add('student-list-table');list.append($('count'),$('next'));
 const note=[...list.children].find(e=>e.tagName==='P'&&e.id!=='count');if(note)note.hidden=true;
 const excelButtons=make('div');excelButtons.className='student-list-actions';excelButtons.append($('sampleExcel'),$('exportExcel'),$('exportAllExcel'));$('sampleExcel').textContent='Sample Excel';$('exportExcel').textContent='Export Selected Class (.xlsx)';$('exportAllExcel').textContent='Export Entire School (.xlsx)';
 const excelHeader=excelArea.querySelector('h2');excelHeader.textContent='Student Excel Tools';
 const upload=make('div');upload.id='studentExcelImportPanel';for(const node of [...excelArea.children])if(node!==excelHeader)upload.append(node);
 excelArea.append(excelButtons,upload);$('iemisPreviewLink').textContent='IEMIS Excel Preview';$('previewImport').textContent='Validate Excel';$('importPaste').rows=4;
 for(const p of upload.querySelectorAll('p:not([id])')){if(p.contains($('iemisPreviewLink')))continue;p.textContent=p.textContent.includes('सङ्कुचित')?'पुरानो Excel का लागि Copy/Paste प्रयोग गर्नुहोस्।':'Preview मात्र — डाटा Save हुँदैन।'}
 const backButtons=[];for(const area of [addArea,editArea,excelArea]){const back=button('← Student List');back.className='student-back';area.prepend(back);backButtons.push(back);}
 addArea.querySelector('h2').textContent='Add Student';editArea.querySelector('h2').textContent='Edit Student';
 const warning=root.querySelector('main > p.warn');if(warning){warning.textContent='विद्यार्थी विवरण कक्षा अनुसार हेर्नुहोस्।';warning.hidden=true;}
 function group(panel,attribute){
  const labels=[...panel.querySelectorAll('label')],used=new Set();
  const field=(label)=>label.querySelector('input')?.dataset[attribute];
  for(const [name,keys] of GROUPS){
   const group=make('details');group.className='student-profile-group';group.setAttribute('data-keep-native-details','');const summary=make('summary',name);group.append(summary);const grid=make('div');grid.className='student-form-grid';
   for(const key of keys){const label=labels.find(l=>field(l)===key);if(label){used.add(label);if(LABELS[key])label.firstChild.textContent=LABELS[key];grid.append(label);}}
   if(grid.children.length){group.append(grid);panel.append(group);}
  }
  const other=labels.filter(l=>!used.has(l));if(other.length){const group=make('details');group.className='student-profile-group';group.setAttribute('data-keep-native-details','');group.append(make('summary','Additional Details'));const grid=make('div');grid.className='student-form-grid';grid.append(...other);group.append(grid);panel.append(group);}
 }
 const show=(mode,role)=>{const admin=role==='school_admin';list.hidden=mode!=='list';addArea.hidden=mode!=='add'||!admin;editArea.hidden=mode!=='edit'||!admin;excelArea.hidden=mode!=='excel';upload.hidden=!admin;add.hidden=!admin;for(const area of [addArea,editArea])for(const detail of area.querySelectorAll('details'))detail.open=false;};
 const reset=()=>{for(const area of [list,addArea,editArea,excelArea])area.hidden=true;classFilter.value='1';};
 const style=make('style');style.textContent=`
 [hidden]{display:none!important} .student-list-actions{display:flex;flex-wrap:wrap;align-items:end;gap:8px;margin:8px 0} .student-list-actions label{margin:0;min-width:130px}
 .student-list-actions select{display:block;width:100%;margin-top:4px} .student-list-actions button,.student-back{min-height:44px;margin:0}
 .student-back{background:white;color:#175e9e;border-color:#a7bed6;margin-bottom:12px}
 #createArea label,#editArea label,#importArea label{display:block;min-width:0;font-weight:600}
 #createArea label>input,#editArea label>input,#createArea label>select,#editArea label>select,#importArea label>input{display:block;width:100%;margin-top:4px;min-height:44px;font-size:16px}
 .student-profile-group{border:1px solid #dbe5ef;border-radius:8px;padding:10px;margin:8px 0}
 .student-profile-group summary{font-weight:700;color:#175e9e;cursor:pointer;padding:4px}
 .student-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}
 .student-elective-summary{padding:8px 12px;border:1px solid #dbe5ef;border-radius:8px;margin:10px 0}.student-elective-summary p{margin:4px 0}.student-elective-summary small{color:#526b83}
 #recordsArea .student-list-table{min-width:480px!important} #recordsArea .student-list-table :is(td,th){min-width:0!important}
 @media(max-width:700px){.student-form-grid{grid-template-columns:1fr}.student-list-actions{gap:6px}.student-list-actions label{flex:1 1 100%}.student-list-actions button{flex:1 1 auto;font-size:13px}}
 `;root.append(style);
 reset();return {classFilter,add,excel,backButtons,show,reset,groupEditProfile:panel=>group(panel,'editStudentProfile'),groupAddProfile:()=>group($('additionalStudentFields'),'studentField')};
}
