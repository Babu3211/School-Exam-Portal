// Shared mobile menu. Mount only in a trusted local app workspace, not on
// the government login page. No remote WebView bridge is exposed here.
import {createMobileConnector} from './preview.mjs';
export const CLASSES=Object.freeze(Array.from({length:10},(_,i)=>String(i+1)));
export function menuForClass(className){
 if(!CLASSES.includes(String(className)))throw Error('कक्षा १–१० छान्नुहोस्।');
 const primary=Number(className)<=5;
 return [{kind:primary?'assessment':'marks',label:primary?'Assessment (Class 1–5)':'Mark Entry'},{kind:'attendance',label:'Attendance'}];
}
export function mountMobileWorkspace(root,host){
 if(!root?.ownerDocument)throw Error('Mobile workspace root required');
 const d=root.ownerDocument, connector=createMobileConnector(host);
 const make=(tag,text='')=>{const e=d.createElement(tag);e.textContent=text;return e;};
 const button=label=>{const e=make('button',label);e.type='button';return e;};
 const label=(name,control)=>{const e=make('label',name+' ');e.append(control);return e;};
 const cls=make('select'),form=make('select'),term=make('select');
 for(const n of CLASSES){const opt=make('option','Class '+n);opt.value=n;cls.append(opt);}
 for(const [value,name] of [['','Read from IEMIS'],['first','First Term'],['second','Second Term'],['third','Third Term'],['final','Final Term']]){const opt=make('option',name);opt.value=value;term.append(opt);}
 const connect=button('Connect IEMIS'),fetch=button('Fetch SMSS Data & Preview'),trial=button('Test Fill'),send=button('Send to IEMIS'),clear=button('Clear');
 send.disabled=true;send.title='Live form writes are not available in this preview.';
 const replace=make('input');replace.type='checkbox';
 const status=make('p','IEMIS Login गरी सही कक्षा र फाराम Load गर्नुहोस्।');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const output=make('div');output.style.overflow='auto';output.style.maxHeight='50vh';
 const panel=make('section');panel.style.cssText='display:grid;gap:12px;max-width:100%;font:16px system-ui,sans-serif;';
 panel.append(make('h2','SMSS Mobile IEMIS Connector'),make('p','Read-only Preview • Academic Year 2083'),label('Class',cls),label('Form',form),label('Term',term),connect,fetch,label('Review replacing existing values',replace),trial,send,clear,status,output);
 root.replaceChildren(panel);
 let busy=false,ready=false,disposed=false;
 const message=t=>{if(!disposed)status.textContent=String(t).slice(0,300);};
 const buttons=()=>{for(const el of [cls,form,term,replace,connect,fetch,clear])el.disabled=busy;connect.disabled=busy||typeof host.openIemis!=='function';trial.disabled=busy||!ready;send.disabled=true;};
 const invalidate=()=>{connector.clear();ready=false;output.replaceChildren();buttons();};
 const refresh=()=>{const opts=menuForClass(cls.value).map(item=>{const el=make('option',item.label);el.value=item.kind;return el;});form.replaceChildren(...opts);invalidate();};
 const run=fn=>async()=>{if(busy||disposed)return;busy=true;buttons();try{await fn();}catch(e){invalidate();message(e?.message||e);}finally{busy=false;if(!disposed)buttons();}};
 function draw(preview){
  if(disposed)return;
  const table=make('table');table.style.cssText='border-collapse:collapse;white-space:nowrap;';
  const head=table.createTHead().insertRow();
  for(const name of ['S.N','Student Name','Regd. No.','Symbol No.',...preview.columns.map(c=>c.subject+' / '+c.label)]){const e=make('th',name);e.style.cssText='border:1px solid #b9cce6;padding:8px;text-align:left;';head.append(e);}
  const body=table.createTBody();for(const row of preview.rows){const tr=body.insertRow();for(const value of row){const td=make('td',String(value??''));td.style.cssText='border:1px solid #b9cce6;padding:8px;';tr.append(td);}}
  output.replaceChildren(make('p',preview.matchedStudents+' matched / '+preview.targetStudents+' students • '+preview.changes.length+' proposed cells'),table);
  if(preview.conversions.length){const audit=make('ul');for(const c of preview.conversions)audit.append(make('li',preview.rows[c.row][1]+' — '+c.subject+' '+c.component+': '+c.before+'/'+c.from+' → '+c.after+'/'+c.to));output.append(audit);}
 }
 cls.onchange=refresh;form.onchange=term.onchange=replace.onchange=invalidate;
 connect.onclick=run(async()=>{invalidate();await host.openIemis();message('IEMIS मा Login र फाराम Load गरेपछि Fetch थिच्नुहोस्।');});
 fetch.onclick=run(async()=>{invalidate();const p=await connector.preview({examTerm:term.value||undefined,selection:{className:cls.value,kind:form.value},replaceExisting:replace.checked});if(disposed)return;draw(p);ready=true;message('Preview तयार। वास्तविक IEMIS मा कुनै परिवर्तन भएको छैन।');});
 trial.onclick=run(async()=>{ready=false;const p=await connector.rehearse();draw(p);message('Test Fill प्रतिलिपिमा मात्र सफल। IEMIS Save गरिएको छैन।');});
 clear.onclick=()=>{invalidate();replace.checked=false;message('Preview हटाइयो।');};
 refresh();
 return ()=>{disposed=true;connector.clear();root.replaceChildren();};
}
