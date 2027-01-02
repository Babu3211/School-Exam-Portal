import {BELL_SOUNDS,BELL_TONES,VOICE_SOUNDS,VOICE_LABELS,isVoice,voiceForLabel,VOICE_PACK_VERSION,newBellSchedule,validateBellSchedule} from './school-bell-contract.mjs';

const days=['आइत','सोम','मंगल','बुध','बिही','शुक्र','शनि'];
const sounds={classic:'साधारण घण्टी',double:'दोहोरो घण्टी',soft:'मधुर घण्टी',...VOICE_LABELS};
const weekdays=[0,1,2,3,4,5];
const sample=[['10:00','प्रार्थना'],['10:15','पहिलो पिरियड'],['11:00','दोस्रो पिरियड'],['11:45','तेस्रो पिरियड'],['12:30','चौथो पिरियड'],['13:15','खाजा छुट्टी'],['13:45','पाँचौँ पिरियड'],['14:30','छैटौँ पिरियड'],['15:15','सातौँ पिरियड'],['16:00','विद्यालय छुट्टी']];
const messages={
 'Update Windows Bell Service to use spoken announcements.':'नेपाली घोषणा बजाउन कम्प्युटरमा नयाँ Bell Service एकपटक चलाउनुहोस्।',
 'Invalid bell schedule.':'समयतालिका मिलेको छैन।',
 'Check the label, time, days, duration and sound.':'नाम, समय, दिन र घण्टीको अवधि जाँच्नुहोस्।',
 'Two bells cannot share the same day and time.':'एउटै दिन र समयमा दुई घण्टी राख्न मिल्दैन।',
 'Holiday dates must be valid Gregorian YYYY-MM-DD dates.':'बिदाको मिति इस्वी संवत् (AD) मा सही राख्नुहोस्।',
 'Add at least one bell before enabling automatic mode.':'स्वचालित घण्टी चालु गर्न कम्तीमा एउटा समय राख्नुहोस्।',
 'Invalid manual bell command.':'घण्टीको अवधि १ देखि ३० सेकेन्ड राख्नुहोस्।',
 'Schedule changed. Refresh before saving.':'अर्को ठाउँबाट समयतालिका फेरिएको छ। पहिले पुनः लोड गर्नुहोस्।',
 'Bell Service is not connected. Manual commands require an online player.':'कम्प्युटर अनलाइन छैन। अहिले घण्टी बजाउन मिल्दैन।',
 'Windows player is paused locally. Resume it on the school PC.':'कम्प्युटरमै घण्टी रोकिएको छ। त्यहीँबाट पुनः चालु गर्नुहोस्।',
 'A command is pending. Wait or press Stop.':'अघिल्लो आदेश बाँकी छ। केही बेर पर्खनुहोस् वा रोक्नुहोस्।',
 'School session changed.':'विद्यालयको लगइन बदलिएको छ। फेरि खोल्नुहोस्।',
 'Save or discard schedule edits first.':'पहिले समयतालिका सुरक्षित गर्नुहोस् वा परिवर्तन रद्द गर्नुहोस्।'
};
const errorText=e=>messages[e?.message]||'काम पूरा भएन। इन्टरनेट जाँचेर फेरि प्रयास गर्नुहोस्।';
// The same original two-second PCM signal as Write-BellWave in the Windows
// player, rendered locally; it does not contact the school controller.
export function bellPreviewSamples(tone){
 if(!BELL_TONES.includes(tone))throw Error('Invalid preview sound.');
 const rate=22050,samples=new Float32Array(rate*2),freq=tone==='soft'?440:660;
 for(let i=0;i<samples.length;i++){
  let t=i/rate;if(tone==='double'&&t>=.8)t-=.8;
  const decay=Math.exp(-4.3*t),fade=Math.min(1,t/.005),phase=2*Math.PI*freq*t;
  samples[i]=Math.round(15000*decay*fade*(.55*Math.sin(phase)+.25*Math.sin(2.76*phase)+.12*Math.sin(4.1*phase)))/32768;
 }
 return samples;
}
export function mountNativeSchoolBell({host,connection,member,isCurrent}){
 const doc=host.ownerDocument,el=(tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e};
 const root=el('section');root.className='smss-bell-module';root.lang='ne';
 const style=el('style',`
 .smss-bell-module{--bell-blue:#15527f;--bell-border:#d9e4eb;color:#18344c;padding:4px;max-width:790px;margin:auto;font-size:14px;line-height:1.5;box-sizing:border-box}
 .smss-bell-module *{box-sizing:border-box}
 .smss-bell-module h3{font-size:16px;color:#164b81;margin:0}
 .smss-bell-module p{margin:5px 0;line-height:1.5}
 .smss-bell-module .bell-panel{background:#fff;border:1px solid var(--bell-border);border-radius:12px;padding:12px;margin:0 0 10px;min-width:0}
 .smss-bell-module .bell-head,.smss-bell-module .bell-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
 .smss-bell-module .bell-head{justify-content:space-between}
 .smss-bell-module .bell-actions>*{min-width:0}
 .smss-bell-module .bell-muted{font-size:12px;color:#526b7c}
 .smss-bell-module input:not([type=checkbox]),.smss-bell-module select{font:inherit;border:1px solid #b8cbd8;border-radius:7px;background:#fff;color:#18344c;padding:6px 7px;min-width:0;max-width:100%;min-height:36px}
 .smss-bell-module button,.smss-bell-module .bell-download{font:inherit;font-weight:650;border:1px solid #b6ccd9;border-radius:8px;background:#f6fafc;color:#164b81;padding:8px 11px;cursor:pointer;text-decoration:none;min-height:38px}
 .smss-bell-module button:disabled{opacity:.48;cursor:not-allowed}
 .smss-bell-module .bell-primary{background:var(--bell-blue);border-color:var(--bell-blue);color:#fff}
 .smss-bell-module .bell-danger{background:#fff4f3;color:#a32f35;border-color:#edc4c6}
 .smss-bell-module .bell-main-buttons{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
 .smss-bell-module .bell-main-buttons button{min-height:44px;font-size:15px}
 .smss-bell-module .bell-preview-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:8px 0 0}
 .smss-bell-module .bell-preview-row label{flex:1;min-width:105px}
 .smss-bell-module .bell-preview-row select{flex:1}
 .smss-bell-module .bell-preview-row button{flex:0 0 auto}
 .smss-bell-module audio{width:100%;height:42px;margin-top:6px}
 .smss-bell-module .bell-preview-status:empty{display:none}
 .smss-bell-module label{display:inline-flex;align-items:center;gap:5px}
 .smss-bell-module input[type=checkbox]{appearance:auto;width:17px;height:17px;accent-color:var(--bell-blue);margin:0;flex-shrink:0}
 .smss-bell-module .bell-badge{display:inline-flex;align-items:center;gap:5px;border-radius:20px;padding:4px 9px;background:#fff1db;color:#805000;font-size:12px;font-weight:700}
 .smss-bell-module .bell-badge::before{content:'';width:7px;height:7px;background:currentColor;border-radius:50%;display:inline-block}
 .smss-bell-module .bell-badge[data-state=online]{background:#dff4e8;color:#17633d}
 .smss-bell-module .bell-badge[data-state=paused]{background:#fce8e7;color:#9c3436}
 .smss-bell-module .bell-status{font-size:12px;overflow-wrap:anywhere;margin:8px 0;color:#31536b}
 .smss-bell-module .bell-status:empty{display:none}
 .smss-bell-module .bell-status[data-kind=error]{background:#fff3f2;color:#a22b2b;padding:8px;border-radius:7px}
 .smss-bell-module .bell-table-head,.smss-bell-module .bell-line{display:grid;grid-template-columns:minmax(0,1fr) minmax(100px,112px) 36px;align-items:center;gap:6px}
 .smss-bell-module .bell-table-head{padding:4px 0 6px;font-size:12px;color:#526b7c;font-weight:650}
 .smss-bell-module .bell-row{border-top:1px solid #e7eef2;padding:6px 0}
 .smss-bell-module .bell-line input{width:100%;min-width:0}
 .smss-bell-module .bell-line input[type=time]{padding:5px 3px}
 .smss-bell-module .bell-more{padding:4px;min-height:36px;font-size:18px;line-height:1}
 .smss-bell-module .bell-extra{margin:7px 0 3px;background:#f6f9fc;padding:9px;border-radius:8px}
 .smss-bell-module .bell-days{display:flex;gap:7px 13px;flex-wrap:wrap;margin:8px 0}
 .smss-bell-module .bell-days label{font-size:13px}
 .smss-bell-module .bell-inline{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
 .smss-bell-module .bell-inline input[type=number]{width:63px}
 .smss-bell-module details>summary{font-weight:650;color:#164b81;cursor:pointer;min-height:36px;display:flex;gap:6px;align-items:center;list-style:none}
 .smss-bell-module details>summary::after{content:'＋';margin-left:auto;font-size:16px}
 .smss-bell-module details[open]>summary::after{content:'−'}
 .smss-bell-module details>summary::-webkit-details-marker{display:none}
 .smss-bell-module .bell-code{display:block;width:100%;margin:8px 0;font-family:monospace}
 .smss-bell-module .bell-holiday-item{display:flex;align-items:center;justify-content:space-between;padding:4px 0;border-bottom:1px solid #e9eff3}
 .smss-bell-module .bell-savebar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px solid #e5edf3}
 .smss-bell-module .bell-savebar .bell-primary{flex:1}
 .smss-bell-module [hidden]{display:none!important}
 @media(max-width:380px){.smss-bell-module{padding:0;font-size:13px}.smss-bell-module .bell-panel{padding:9px}.smss-bell-module .bell-table-head,.smss-bell-module .bell-line{grid-template-columns:minmax(0,1fr) minmax(87px,102px) 32px;gap:4px}.smss-bell-module .bell-line input{padding:4px}.smss-bell-module .bell-line input[type=time]{padding:4px 1px}.smss-bell-module .bell-more{padding:2px}}
 `);
 root.append(style);host.replaceChildren(root);
 let disposed=false,busy=false,loaded=false,dirty=false,remote=null,draft=newBellSchedule(),timer,requestVersion=0;
 const active=()=>!disposed&&isCurrent()&&member.role==='school_admin'&&connection.auth.currentUser?.uid===member.uid;
 let previewAudio=null,previewButton=null,previewStatus=null,previewTimer=null,previewVersion=0;
 const resetPreview=(message='')=>{
  previewVersion++;clearTimeout(previewTimer);
  if(previewAudio){previewAudio.pause();try{previewAudio.currentTime=0}catch{}}
  if(previewButton){previewButton.textContent='आवाज सुन्नुहोस्';previewButton.setAttribute('aria-pressed','false')}
  if(previewStatus)previewStatus.textContent=message;
 };
 const hidePreview=()=>{if(doc.hidden)resetPreview()};
 const close=()=>{disposed=true;clearInterval(timer);doc.removeEventListener('visibilitychange',hidePreview);resetPreview();if(previewAudio){previewAudio.removeAttribute('src');previewAudio.load()}root.remove()};close.mayLeave=()=>!dirty||confirm('सुरक्षित नगरिएका परिवर्तन हराउनेछन्। बाहिर जाने?');
 if(member.role!=='school_admin'||location.pathname.startsWith('/demo/')){root.append(el('p','विद्यालयको वास्तविक पोर्टलमा व्यवस्थापकले मात्र घण्टी चलाउन सक्नुहुन्छ।'));return close}
 const panel=(title)=>{const x=el('div');x.className='bell-panel';if(title)x.append(el('h3',title));root.append(x);return x};
 const button=(where,label,fn,kind='')=>{const b=el('button',label);b.type='button';if(kind)b.className=kind;b.onclick=fn;where.append(b);return b};
 const field=(where,label,control)=>{const l=el('label');l.append(el('span',label),control);where.append(l);return control};
 const inp=(type,value='')=>{const x=el('input');x.type=type;x.value=value;return x};
 const soundSelect=value=>{const x=el('select');for(const [name,ids] of [['घण्टी',BELL_TONES],['नेपाली महिला आवाज',VOICE_SOUNDS]]){const group=el('optgroup');group.label=name;for(const s of ids){const o=el('option',sounds[s]);o.value=s;group.append(o)}x.append(group)}x.value=value;return x};
 const details=(where,title)=>{const x=el('details'),s=el('summary',title);x.append(s);where.append(x);return x};
 const muted=(where,text)=>{const x=el('p',text);x.className='bell-muted';where.append(x);return x};

 // Daily operation comes first. Setup and less-used options stay collapsed.
 const manual=panel(),mh=el('div');mh.className='bell-head';manual.append(mh);
 mh.append(el('h3','घण्टी नियन्त्रण'));const device=el('span','जोडिँदैछ…');device.className='bell-badge';mh.append(device);
 const sync=muted(manual,'');
 const ma=el('div');ma.className='bell-main-buttons';manual.append(ma);
 const ring=button(ma,'अहिले बजाउनुहोस्',()=>command('ring'),'bell-primary'),stop=button(ma,'रोक्नुहोस्',()=>command('stop'),'bell-danger');
 const actionStatus=muted(manual,'');actionStatus.setAttribute('aria-live','polite');
 const previewRow=el('div');previewRow.className='bell-preview-row';manual.append(previewRow);
 const sound=field(previewRow,'आवाज',soundSelect('classic'));sound.setAttribute('aria-label','आवाज');
 previewButton=button(previewRow,'आवाज सुन्नुहोस्',playPreview);previewButton.setAttribute('aria-pressed','false');
 previewAudio=el('audio');previewAudio.controls=true;previewAudio.preload='none';previewAudio.setAttribute('playsinline','');previewAudio.setAttribute('aria-label','नमुना अडियो');previewAudio.hidden=true;manual.append(previewAudio);
 muted(manual,'नेपाली घोषणा: पाँच पटक घण्टी, त्यसपछि महिला आवाज। नमुना यही उपकरणमा मात्र बज्छ।');
 previewStatus=muted(manual,'');previewStatus.classList.add('bell-preview-status');previewStatus.setAttribute('role','status');
 const setPreview=()=>{resetPreview();previewAudio.src=new URL('./school-bell-'+sound.value+'.wav',import.meta.url).href;previewAudio.hidden=true};
 setPreview();sound.onchange=()=>{setPreview();duration.disabled=isVoice(sound.value)};
 const manualExtra=details(manual,'घण्टीको अवधि'),manualFields=el('div');manualFields.className='bell-inline';manualExtra.append(manualFields);
 const duration=inp('number','5');duration.min='1';duration.max='30';duration.step='1';field(manualFields,'सेकेन्ड',duration);muted(manualExtra,'नेपाली घोषणा पूरा एकपटक बज्छ। अवधि साधारण घण्टीमा मात्र लागू हुन्छ।');
 doc.addEventListener('visibilitychange',hidePreview);
 previewAudio.onplaying=()=>{if(!active())return;clearTimeout(previewTimer);previewButton.textContent='नमुना रोक्नुहोस्';previewButton.setAttribute('aria-pressed','true');previewStatus.textContent='नमुना यही उपकरणमा बज्दैछ।'};
 previewAudio.onended=()=>resetPreview('नमुना सकियो।');
 previewAudio.onpause=()=>{if(!previewAudio.ended){previewButton.textContent='आवाज सुन्नुहोस्';previewButton.setAttribute('aria-pressed','false')}};
 previewAudio.onerror=()=>{if(active()&&!previewAudio.hidden)resetPreview('आवाज लोड भएन। इन्टरनेट जाँचेर फेरि थिच्नुहोस्।')};
 // Use real media playback (and native controls as a fallback), not Web Audio.
 function playPreview(){
  if(!active())return;
  if(!previewAudio.paused){resetPreview('नमुना रोकियो।');return}
  previewAudio.hidden=false;previewStatus.textContent='नमुना सुरु हुँदैछ…';const version=++previewVersion;
  if(previewAudio.error)previewAudio.load();
  try{
   const playing=previewAudio.play();
   previewTimer=setTimeout(()=>{if(version===previewVersion&&previewAudio.paused){resetPreview('तलको अडियोमा ▶ थिच्नुहोस्।')}},5000);
   Promise.resolve(playing).catch(()=>{if(version===previewVersion)resetPreview('तलको अडियोमा ▶ थिच्नुहोस् र मिडिया भोल्युम जाँच्नुहोस्।')});
  }catch{resetPreview('तलको अडियोमा ▶ थिच्नुहोस्।')}
 }
 const status=el('p','लोड हुँदैछ…');status.className='bell-status';status.setAttribute('role','status');root.append(status);
 const say=(text,kind='')=>{status.textContent=text;status.dataset.kind=kind};

 const sched=panel(),sh=el('div');sh.className='bell-head';sched.append(sh);sh.append(el('h3','समयतालिका'));
 const enabled=inp('checkbox');field(sh,'स्वचालित घण्टी',enabled);enabled.onchange=()=>{draft.enabled=enabled.checked;markDirty()};
 const scheduleInfo=muted(sched,'नेपाल समय • दिन, अवधि र आवाज फेर्न ⋯ थिच्नुहोस्।');
 const header=el('div');header.className='bell-table-head';header.append(el('span','पिरियड / कार्यक्रम'),el('span','समय'),el('span','थप'));sched.append(header);
 const rows=el('div');sched.append(rows);
 const addBar=el('div');addBar.className='bell-actions';sched.append(addBar);
 const add=button(addBar,'+ घण्टी थप्नुहोस्',()=>{if(draft.entries.length>=80){say('बढीमा ८० वटा घण्टी राख्न मिल्छ।','error');return}draft.entries.push({label:'नयाँ पिरियड',time:'10:00',days:[...weekdays],seconds:5,sound:'classic'});draw(draft.entries.length-1);markDirty()});
 const defaults=button(addBar,'नमुना समयतालिका',()=>{if(draft.entries.length&&!confirm('अहिलेको समयतालिकाको सट्टा नमुना राख्ने? सुरक्षित गरेपछि मात्र लागू हुनेछ।'))return;draft.entries=sample.map(([time,label])=>({time,label,days:[...weekdays],seconds:5,sound:voiceForLabel(label)||'classic'}));draw();markDirty()});

 const voiceAll=button(addBar,'नेपाली आवाज राख्नुहोस्',()=>{let count=0;for(const r of draft.entries){const v=voiceForLabel(r.label);if(v&&r.sound!==v){r.sound=v;count++}}if(count){draw();markDirty();say(count+' वटा चिनिएका पिरियडमा नेपाली आवाज राखियो। सुरक्षित गर्नुहोस्।')}else say('फेर्न मिल्ने परिचित नाम भेटिएन वा आवाज पहिल्यै राखिएको छ। ⋯ बाट आफैँ छान्न सक्नुहुन्छ।')});
 muted(sched,'नामअनुसार आवाज राख्न माथिको नेपाली आवाज बटन थिच्नुहोस्। समय र दिन फेरिँदैनन्।');

 const holidayDetails=details(sched,'बिदा');muted(holidayDetails,'बिदाको दिन स्वचालित घण्टी बज्दैन। मिति AD मा छान्नुहोस्।');
 const holidayControls=el('div');holidayControls.className='bell-inline';holidayDetails.append(holidayControls);
 const holidayDate=inp('date');holidayDate.setAttribute('aria-label','बिदाको मिति');holidayControls.append(holidayDate);
 const holidayAdd=button(holidayControls,'बिदा थप्नुहोस्',()=>{const value=holidayDate.value;if(!value){say('बिदाको मिति छान्नुहोस्।','error');return}if(draft.holidays.includes(value)){say('यो बिदा पहिल्यै राखिएको छ।');return}if(draft.holidays.length>=370){say('बढीमा ३७० वटा बिदा राख्न मिल्छ।','error');return}draft.holidays=[...draft.holidays,value].sort();holidayDate.value='';drawHolidays();markDirty()});
 const holidayList=el('div');holidayDetails.append(holidayList);
 const bottom=el('div');bottom.className='bell-savebar';sched.append(bottom);
 const save=button(bottom,'सुरक्षित गर्नुहोस्',()=>act(async()=>{const schedule=validateBellSchedule(draft);if(!confirm('यो समयतालिका विद्यालयको कम्प्युटरमा लागू गर्न सुरक्षित गर्ने?'))return;apply(await call('save',{revision:remote.revision,schedule}),true);say('सुरक्षित भयो। कम्प्युटर अनलाइन भएपछि लागू हुन्छ।')}),'bell-primary');
 const refresh=button(bottom,'पुनः लोड',()=>act(async()=>{if(dirty&&!confirm('सुरक्षित नगरिएका परिवर्तन रद्द गर्ने?'))return;apply(await call('get'),true);say('समयतालिका पुनः लोड भयो।')}));

 const pc=panel(),setup=details(pc,'कम्प्युटर जडान (एकपटक मात्र)');
 const down=el('a','Bell Service डाउनलोड / अपडेट');down.href=new URL('./school-bell-windows.txt',import.meta.url).href;down.download='SMSS-Bell.ps1';down.className='bell-download';
 const steps=el('ol');steps.style.margin='8px 0';steps.style.paddingInlineStart='24px';
 for(const line of ['विद्यालयको Windows कम्प्युटरमा स्पिकर जोड्नुहोस्।','त्यही कम्प्युटरमा तलको Bell Service डाउनलोड गर्नुहोस्।','फाइल जाँचेर दायाँ क्लिक → Run with PowerShell गर्नुहोस्। आवश्यक भए सोही फाइलको Properties मा Unblock गर्नुहोस्।','पहिले नै जडान भए अपडेट आफैँ हुन्छ। नयाँ कम्प्युटर भए मात्र IEMIS ID र जडान कोड राख्नुहोस्।','कम्प्युटर चालु, साइन इन र Sleep बन्द राख्नुहोस्। स्क्रिन बन्द गर्न मिल्छ।'])steps.append(el('li',line));
 setup.append(steps,down);muted(setup,'Net हुँदा समयतालिका पठाइन्छ। Net नहुँदा पछिल्लो सुरक्षित तालिकाले काम गर्छ।');
 const controls=el('div');controls.className='bell-actions';controls.style.marginTop='8px';setup.append(controls);
 const code=inp('text');code.readOnly=true;code.className='bell-code';code.hidden=true;code.setAttribute('aria-label','जडान कोड');code.autocomplete='off';setup.append(code);
 const codeHint=muted(setup,'कोड गोप्य राख्नुहोस्। कोड बनेपछि कपी गरेर कम्प्युटरको Setup मा राख्नुहोस्।');codeHint.hidden=true;
 const pair=button(controls,'जडान कोड बनाउनुहोस्',()=>act(async()=>{if(dirty)throw Error('Save or discard schedule edits first.');if(!confirm(remote.paired?'नयाँ कोड बनाउँदा पुरानो कम्प्युटरको जडान हट्छ। पुरानो कम्प्युटर अफलाइन भए त्यहीँबाट घण्टी रोक्नुहोस्। अगाडि बढ्ने?':'कम्प्युटर जडान गर्न नयाँ कोड बनाउने?'))return;const v=await call('pair',{revision:remote.revision});apply(v,true);code.value=v.pairingCode;code.hidden=false;codeHint.hidden=false;say('जडान कोड तयार भयो। कम्प्युटरको Setup मा राख्नुहोस्।')}));
 const copy=button(controls,'कोड कपी',async()=>{try{await navigator.clipboard.writeText(code.value);say('कोड कपी भयो।')}catch{code.select();say('कोड छानेर कपी गर्नुहोस्।')}});copy.hidden=true;
 const revoke=button(controls,'जडान हटाउनुहोस्',()=>act(async()=>{if(dirty)throw Error('Save or discard schedule edits first.');if(!confirm('जडान हटाउँदा स्वचालित घण्टी बन्द हुन्छ। अफलाइन कम्प्युटर भए त्यहीँबाट पनि रोक्नुहोस्। हटाउने?'))return;apply(await call('revoke',{revision:remote.revision}),true);clearCode();say('कम्प्युटरको जडान हट्यो।')}),'bell-danger');
 const clearCode=()=>{code.value='';code.hidden=true;codeHint.hidden=true;copy.hidden=true};
 setup.ontoggle=()=>{if(!setup.open)clearCode();buttons()};

 function markDirty(){dirty=true;say('परिवर्तन सुरक्षित गर्न बाँकी छ।');buttons()}
 function draw(focusIndex=-1){rows.replaceChildren();header.hidden=!draft.entries.length;
  if(!draft.entries.length){muted(rows,'अहिले कुनै समय छैन। नमुना राख्नुहोस् वा घण्टी थप्नुहोस्।');buttons();return}
  draft.entries.forEach((r,i)=>{
   const row=el('div');row.className='bell-row';rows.append(row);const line=el('div');line.className='bell-line';row.append(line);
   const label=inp('text',r.label);label.maxLength=80;label.setAttribute('aria-label','पिरियड '+(i+1)+' को नाम');line.append(label);label.oninput=()=>{r.label=label.value;markDirty()};
   const time=inp('time',r.time);time.setAttribute('aria-label','पिरियड '+(i+1)+' को समय');line.append(time);time.oninput=()=>{r.time=time.value;markDirty()};
   const extra=el('div');extra.className='bell-extra';extra.hidden=true;
   const more=button(line,'⋯',()=>{extra.hidden=!extra.hidden;more.setAttribute('aria-expanded',String(!extra.hidden))},'bell-more');more.setAttribute('aria-label','पिरियड '+(i+1)+' का थप विकल्प');more.setAttribute('aria-expanded','false');row.append(extra);
   const opts=el('div');opts.className='bell-inline';extra.append(opts);
   const sec=inp('number',String(r.seconds));sec.min='1';sec.max='30';field(opts,'सेकेन्ड',sec);sec.oninput=()=>{r.seconds=Number(sec.value);markDirty()};
   const tone=field(opts,'आवाज',soundSelect(r.sound));sec.disabled=isVoice(r.sound);tone.onchange=()=>{r.sound=tone.value;markDirty()};button(opts,'सुन्नुहोस्',()=>{sound.value=r.sound;sound.onchange();playPreview();previewAudio.scrollIntoView({block:'nearest'})});
   const week=el('div');week.className='bell-days';extra.append(week);
   days.forEach((name,day)=>{const c=inp('checkbox');c.checked=r.days.includes(day);field(week,name,c);c.onchange=()=>{r.days=c.checked?[...new Set([...r.days,day])]:r.days.filter(x=>x!==day);markDirty()}});
   button(extra,'यो घण्टी हटाउनुहोस्',()=>{draft.entries.splice(i,1);draw();markDirty()},'bell-danger');
   if(i===focusIndex)label.focus();
  });buttons()
 }
 function drawHolidays(){holidayList.replaceChildren();if(!draft.holidays.length)muted(holidayList,'बिदा राखिएको छैन।');
  for(const date of draft.holidays){const row=el('div');row.className='bell-holiday-item';row.append(el('span',date));button(row,'हटाउनुहोस्',()=>{draft.holidays=draft.holidays.filter(x=>x!==date);drawHolidays();markDirty()});holidayList.append(row)}
  holidayDetails.querySelector('summary').textContent='बिदा'+(draft.holidays.length?' ('+draft.holidays.length+')':'');buttons()
 }
 function buttons(){for(const x of [enabled,add,defaults,voiceAll,holidayDate,holidayAdd,...holidayList.querySelectorAll('button'),...rows.querySelectorAll('input,button,select')])x.disabled=!loaded||busy;for(const row of rows.querySelectorAll('.bell-row')){const tone=row.querySelector('select'),sec=row.querySelector('input[type=number]');if(sec&&tone&&isVoice(tone.value))sec.disabled=true}save.disabled=!loaded||busy||!dirty;pair.disabled=!loaded||busy||dirty;revoke.hidden=!remote?.paired;revoke.disabled=!loaded||busy||dirty||!remote?.paired;copy.hidden=code.hidden;copy.disabled=busy;refresh.disabled=busy;stop.disabled=!loaded||busy||!remote?.online;ring.disabled=stop.disabled||remote?.paused===true}
 async function call(name,body={}){
  if(!active())throw Error('School session changed.');
  const token=await connection.auth.currentUser.getIdToken();
  if(!active())throw Error('School session changed.');
  const r=await fetch('/__smss/bell:'+name,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',body:JSON.stringify({schoolId:member.schoolId,...body})});
  const v=await r.json();if(!r.ok)throw Error(v.error?.message||'Bell Service request failed.');
  if(!active())throw Error('School session changed.');return v;
 }
 function apply(v,reset=false){remote=v;loaded=true;
  device.textContent=v.online?(v.paused?'कम्प्युटरमा रोकिएको':'कम्प्युटर अनलाइन'):v.paired?'कम्प्युटर अफलाइन':'कम्प्युटर जोडिएको छैन';
  device.dataset.state=v.online?(v.paused?'paused':'online'):'offline';
  sync.textContent=!v.paired?'तल कम्प्युटर जडान खोल्नुहोस्।':v.paused?'कम्प्युटरबाट पुनः चालु गर्नुहोस्।':!v.online?'अहिले बजाउन कम्प्युटर अनलाइन हुनुपर्छ।':v.appliedRevision===v.revision?'समयतालिका कम्प्युटरमा पुगेको छ।':'नयाँ समयतालिका कम्प्युटरमा पठाउँदैछ।';
  if(v.paired&&v.voicePack!==VOICE_PACK_VERSION)sync.textContent+=' नयाँ पाँच घण्टी र स्पष्ट नेपाली आवाजका लागि Bell Service एकपटक अपडेट गर्नुहोस्।';
  if(v.command){const a=v.ack?.id===v.command.id?v.ack.status:null;actionStatus.textContent=a?({started:'कम्प्युटरले घण्टी सुरु गरेको छ।',stopped:'कम्प्युटरले घण्टी रोकेको छ।',failed:'कम्प्युटरमा आवाज बजाउन सकिएन।',skipped:'कम्प्युटरले आदेश छोडेको छ।'}[a]||'आदेशको जवाफ प्राप्त भयो।'):v.command.expiresAt>Date.now()?'आदेश पठाइयो, जवाफ पर्खँदैछ।':'आदेशको समय सकियो; पुष्टि भएन।'}else actionStatus.textContent='';
  if(reset){draft=structuredClone(v.schedule);dirty=false;enabled.checked=draft.enabled;draw();drawHolidays()}
  buttons()
 }
 async function act(fn){if(!active()||busy)return;busy=true;requestVersion++;buttons();try{await fn()}catch(e){if(active())say(errorText(e),'error')}finally{busy=false;if(active())buttons()}}
 async function command(kind){await act(async()=>{if(kind==='ring'&&!confirm('विद्यालयको स्पिकरमा अहिले घण्टी बजाउने?'))return;apply(await call('command',{command:{kind,seconds:isVoice(sound.value)?5:Number(duration.value),sound:sound.value}}));say('आदेश पठाइयो। कम्प्युटरको जवाफ पर्खनुहोस्।')})}
 async function poll(){if(!active()||busy||!loaded)return;const version=requestVersion;try{const v=await call('get');if(version===requestVersion&&!busy&&active()){if(!dirty&&v.revision!==remote.revision){clearCode();apply(v,true)}else if(dirty&&v.revision!==remote.revision){say('समयतालिका अर्को ठाउँबाट फेरिएको छ। सुरक्षित गर्नुअघि पुनः लोड गर्नुहोस्।','error');remote={...remote,online:v.online};buttons()}else apply(v)}}catch{if(version===requestVersion&&active()){device.textContent='सम्पर्क भएन';device.dataset.state='offline';remote={...remote,online:false};buttons()}}}
 buttons();void act(async()=>{apply(await call('get'),true);say('')});
 timer=setInterval(()=>void poll(),10000);
 return close;
}
