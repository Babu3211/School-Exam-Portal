import {BELL_SOUNDS,newBellSchedule,validateBellSchedule} from './school-bell-contract.mjs';
const days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const sounds={classic:'Classic bell',double:'Double bell',soft:'Soft bell'};
const sample=[['10:00','Assembly'],['10:15','First period'],['11:00','Second period'],['11:45','Third period'],['12:30','Fourth period'],['13:15','Lunch break'],['13:45','Fifth period'],['14:30','Sixth period'],['15:15','Seventh period'],['16:00','School closing']];
export function mountNativeSchoolBell({host,connection,member,isCurrent}){
 const doc=host.ownerDocument,el=(tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e};
 const root=el('section');root.className='smss-bell-module';
 const style=el('style',`
 .smss-bell-module{color:#18344c;padding:clamp(8px,2vw,20px);max-width:960px;margin:auto}
 .smss-bell-module h2,.smss-bell-module h3{margin:0 0 .6rem;color:#164b81}
 .smss-bell-module p{margin:.5rem 0;line-height:1.5}
 .smss-bell-module .bell-panel{background:#fff;border:1px solid #d4e2ee;border-radius:12px;padding:14px;margin:12px 0}
 .smss-bell-module .bell-row,.smss-bell-module .bell-actions{display:flex;gap:9px;align-items:center;flex-wrap:wrap}
 .smss-bell-module .bell-row{border-top:1px solid #dfe9f0;padding:12px 0}
 .smss-bell-module input:not([type=checkbox]),.smss-bell-module select,.smss-bell-module textarea{font:inherit;border:1px solid #a6bacb;border-radius:7px;background:white;color:#18344c;padding:8px;max-width:100%;box-sizing:border-box}
 .smss-bell-module button,.smss-bell-module .bell-download{font:inherit;font-weight:650;border:1px solid #1c6495;border-radius:7px;background:#eff7fc;color:#164b81;padding:9px 12px;cursor:pointer;text-decoration:none}
 .smss-bell-module button:disabled{opacity:.45;cursor:not-allowed}
 .smss-bell-module .bell-primary{background:#175d91;color:#fff}
 .smss-bell-module .bell-days{display:flex;gap:8px;flex-wrap:wrap;flex-basis:100%}
 .smss-bell-module label{display:inline-flex;gap:5px;align-items:center}
 .smss-bell-module textarea{display:block;width:100%;min-height:95px;margin:8px 0}
 .smss-bell-module .bell-status{font-weight:600;white-space:pre-wrap;overflow-wrap:anywhere}
 .smss-bell-module .bell-code{display:block;width:100%;margin-top:10px;font-family:monospace;overflow-wrap:anywhere}
 `);
 root.append(style,el('h2','School Bell'),el('p','Windows player • Nepal time (NPT) • Offline automatic schedule'));
 host.replaceChildren(root);
 let disposed=false,busy=false,loaded=false,dirty=false,remote=null,draft=newBellSchedule(),timer,requestVersion=0;
 const active=()=>!disposed&&isCurrent()&&member.role==='school_admin'&&connection.auth.currentUser?.uid===member.uid;
 const close=()=>{disposed=true;clearInterval(timer);root.remove()};close.mayLeave=()=>!dirty||confirm('Unsaved bell changes will be lost. Leave?');
 if(member.role!=='school_admin'||location.pathname.startsWith('/demo/')){root.append(el('p','School Bell is available only in the real portal for School Admin.'));return close}
 const status=el('p','Loading…');status.className='bell-status';status.setAttribute('role','status');root.append(status);
 const panel=title=>{const x=el('div');x.className='bell-panel';x.append(el('h3',title));root.append(x);return x};
 const button=(where,label,fn,primary=false)=>{const b=el('button',label);b.type='button';if(primary)b.className='bell-primary';b.onclick=fn;where.append(b);return b};
 const field=(where,label,control)=>{const l=el('label');l.append(el('span',label),control);where.append(l);return control};
 const inp=(type,value='')=>{const x=el('input');x.type=type;x.value=value;return x};
 const soundSelect=value=>{const x=el('select');for(const s of BELL_SOUNDS){const o=el('option',sounds[s]);o.value=s;x.append(o)}x.value=value;return x};
 const pc=panel('Windows Bell Service'),device=el('p','Not connected'),sync=el('p','');pc.append(device,sync);
 const down=el('a','Download Windows Bell Service');down.href=new URL('./school-bell-windows.txt',import.meta.url).href;down.download='SMSS-Bell.ps1';down.className='bell-download';pc.append(down);
 pc.append(el('p','Connect the Windows PC to the existing powered speaker or amplifier. Download the installer on that PC, review it, unblock that file in Properties if needed, and choose Run with PowerShell. Enter the school ID and pairing code, then keep Windows awake and signed in. The portal and monitor may be closed/off.'));
 const controls=el('div');controls.className='bell-actions';pc.append(controls);
 const code=inp('text');code.readOnly=true;code.className='bell-code';code.hidden=true;code.setAttribute('aria-label','One-time pairing code');pc.append(code);
 const pair=button(controls,'Create pairing code',()=>act(async()=>{if(dirty)throw Error('Save or discard schedule edits first.');if(!confirm('Connect a new computer? This replaces the previously paired computer. An offline old computer must also be stopped locally.'))return;let v=await call('pair',{revision:remote.revision});apply(v,true);code.value=v.pairingCode;code.hidden=false;status.textContent='Pairing code created. Keep it private and paste it into the installer.'}));
 const copy=button(controls,'Copy code',async()=>{try{await navigator.clipboard.writeText(code.value);status.textContent='Pairing code copied.'}catch{code.select();status.textContent='Select and copy the code manually.'}});copy.hidden=true;
 const revoke=button(controls,'Remove device',()=>act(async()=>{if(dirty)throw Error('Save or discard schedule edits first.');if(!confirm('Remove this player and disable automatic bells? Stop any offline player locally too.'))return;apply(await call('revoke',{revision:remote.revision}),true);code.value='';code.hidden=true;status.textContent='Device removed; automatic bells disabled.'}));
 const manual=panel('Manual Bell'),ma=el('div');ma.className='bell-actions';manual.append(ma);
 const duration=inp('number','5');duration.min='1';duration.max='30';duration.step='1';field(ma,'Seconds',duration);const sound=field(ma,'Sound',soundSelect('classic'));
 const ring=button(ma,'Ring now',()=>command('ring'),true),stop=button(ma,'Stop bell',()=>command('stop'));
 const actionStatus=el('p','');manual.append(actionStatus);
 const sched=panel('Automatic Schedule'),enabled=inp('checkbox');field(sched,'Enable automatic bell',enabled);
 enabled.onchange=()=>{draft.enabled=enabled.checked;markDirty()};
 sched.append(el('p','Choose the days for each period. Saturday is not selected in the sample schedule.'));
 const rows=el('div');sched.append(rows);
 const addBar=el('div');addBar.className='bell-actions';sched.append(addBar);
 const add=button(addBar,'Add bell',()=>{draft.entries.push({label:'Period',time:'10:00',days:[0,1,2,3,4,5],seconds:5,sound:'classic'});draw();markDirty()});
 const defaults=button(addBar,'Load sample timetable',()=>{if(draft.entries.length&&!confirm('Replace the unsaved timetable with a sample?'))return;draft.entries=sample.map(([time,label])=>({time,label,days:[0,1,2,3,4,5],seconds:5,sound:'classic'}));draw();markDirty()});
 const holidays=panel('Holiday Dates'),holidayText=el('textarea');holidayText.placeholder='2027-01-15\n2027-02-19';holidayText.setAttribute('aria-label','Gregorian holiday dates');holidays.append(el('p','One Gregorian (AD) date per line. Automatic bells will not ring on these dates.'),holidayText);
 holidayText.oninput=markDirty;
 const bottom=el('div');bottom.className='bell-actions';root.append(bottom);
 const save=button(bottom,'Save schedule',()=>act(async()=>{let schedule=validateBellSchedule({...draft,holidays:holidayText.value.split(/[\s,]+/).filter(Boolean)});if(!confirm('Save the bell timetable for the paired school computer?'))return;apply(await call('save',{revision:remote.revision,schedule}),true);status.textContent='Saved. The player will sync when it is online.'}),true);
 const refresh=button(bottom,'Refresh / discard edits',()=>act(async()=>{if(dirty&&!confirm('Discard unsaved changes?'))return;apply(await call('get'),true);status.textContent='Latest schedule loaded.'}));
 function markDirty(){dirty=true;status.textContent='Unsaved changes';buttons()}
 function draw(){rows.replaceChildren();draft.entries.forEach((r,i)=>{
  const row=el('div');row.className='bell-row';rows.append(row);
  const label=field(row,'Name',inp('text',r.label));label.maxLength=80;label.oninput=()=>{r.label=label.value;markDirty()};
  const time=field(row,'Time',inp('time',r.time));time.oninput=()=>{r.time=time.value;markDirty()};
  const sec=field(row,'Seconds',inp('number',String(r.seconds)));sec.min='1';sec.max='30';sec.oninput=()=>{r.seconds=Number(sec.value);markDirty()};
  const tone=field(row,'Sound',soundSelect(r.sound));tone.onchange=()=>{r.sound=tone.value;markDirty()};
  button(row,'Remove',()=>{draft.entries.splice(i,1);draw();markDirty()});
  const week=el('div');week.className='bell-days';row.append(week);
  days.forEach((name,day)=>{const c=inp('checkbox');c.checked=r.days.includes(day);field(week,name,c);c.onchange=()=>{r.days=c.checked?[...new Set([...r.days,day])]:r.days.filter(x=>x!==day);markDirty()}});
 });buttons()}
 function buttons(){for(const x of [enabled,add,defaults,holidayText,...rows.querySelectorAll('input,button,select')])x.disabled=!loaded||busy;save.disabled=!loaded||busy||!dirty;pair.disabled=!loaded||busy||dirty;revoke.disabled=!loaded||busy||dirty||!remote?.paired;copy.hidden=code.hidden;refresh.disabled=busy;stop.disabled=!loaded||busy||!remote?.online;ring.disabled=stop.disabled||remote?.paused===true}
 async function call(name,body={}){
  if(!active())throw Error('School session changed.');
  const token=await connection.auth.currentUser.getIdToken();
  if(!active())throw Error('School session changed.');
  const r=await fetch('/__smss/bell:'+name,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',body:JSON.stringify({schoolId:member.schoolId,...body})});
  const v=await r.json();if(!r.ok)throw Error(v.error?.message||'Bell Service request failed.');
  if(!active())throw Error('School session changed.');return v;
 }
 function apply(v,reset=false){remote=v;loaded=true;
  device.textContent=v.online?(v.paused?'Connected • Player paused locally':'Connected • Windows player online'):v.paired?'Paired • Windows player offline':'No paired Windows player';
  sync.textContent=v.paired?(v.appliedRevision===v.revision?'Schedule delivered to player': 'Waiting for player to receive latest schedule'):'Create a pairing code on this page.';
  if(v.command){const a=v.ack?.id===v.command.id?v.ack.status:null;actionStatus.textContent=a?'Player reported: '+a:v.command.expiresAt>Date.now()?'Command sent; awaiting player.':'Command expired without confirmation.'}else actionStatus.textContent='';
  if(reset){draft=structuredClone(v.schedule);dirty=false;enabled.checked=draft.enabled;holidayText.value=draft.holidays.join('\n');draw()}
  buttons()
 }
 async function act(fn){if(!active()||busy)return;busy=true;requestVersion++;buttons();try{await fn()}catch(e){if(active())status.textContent=e.message||'Bell request failed.'}finally{busy=false;if(active())buttons()}}
 async function command(kind){await act(async()=>{if(kind==='ring'&&!confirm('Ring the school speaker now?'))return;apply(await call('command',{command:{kind,seconds:Number(duration.value),sound:sound.value}}));status.textContent='Command sent. Wait for the player status.'})}
 async function poll(){if(!active()||busy||!loaded)return;const version=requestVersion;try{const v=await call('get');if(version===requestVersion&&!busy&&active()){if(!dirty&&v.revision!==remote.revision)apply(v,true);else if(dirty&&v.revision!==remote.revision){device.textContent='Schedule changed elsewhere. Refresh before saving.';remote={...remote,online:v.online};buttons()}else apply(v)}}catch{if(version===requestVersion&&active()){device.textContent='Connection unavailable';remote={...remote,online:false};buttons()}}}
 buttons();void act(async()=>{apply(await call('get'),true);status.textContent='Ready. Automatic mode starts disabled until configured.'});
 timer=setInterval(()=>void poll(),10000);
 return close;
}
