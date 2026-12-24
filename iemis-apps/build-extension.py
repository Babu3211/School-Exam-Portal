"""The browser extension, version 1.7.1 exactly as V46 built it (steps below), with the portal's present address and V47 in its name.
python3 iemis-apps/build-extension.py <new folder>   (run from the repository)"""
import hashlib, pathlib, zipfile, sys, json
root=pathlib.Path.cwd()
original=root/'downloads/SMSS-IEMIS-V46-Inline-Preview-v1.7.0.zip'
assert hashlib.sha256(original.read_bytes()).hexdigest()=='2ce868cb7539883c004f7de568a1468df60938ead5f15acdf6e67bab437bc893'
out=pathlib.Path(sys.argv[1])
assert not out.exists()
with zipfile.ZipFile(original) as z:
 for member in z.infolist():
  path=pathlib.PurePosixPath(member.filename)
  assert not path.is_absolute() and '..' not in path.parts
 z.extractall(out)
base=out/'iemis-importer'
p=base/'content.js'
s=p.read_text()
def exact(old,new):
 global s
 assert s.count(old)==1, old
 s=s.replace(old,new)
exact("renderEditor(); $('apply').disabled = true; $('apply').hidden = true;", "renderEditor(); const eligible=current.mode==='marks'&&!current.localOnly&&!current.readOnly&&current.context.year==='2083'; $('apply').disabled = !eligible; $('apply').hidden = !eligible;")
exact("Preview Test: वास्तविक IEMIS Fill बन्द छ।", "Mark Entry मा Preview जाँचेर Fill गर्नुहोस्। Save IEMIS कै बटनबाट मात्र। अन्य फारामको native Fill बन्द छ।")
core=(root/'mobile-iemis-connector/native-fill-candidate.js').read_text()
exact("  $('apply').onclick = safe(() => {throw Error('Preview Test: वास्तविक IEMIS Fill रोकिएको छ।');});",core+"""
  $('apply').onclick = safe(async () => {
    if(applying||!plan||!file)throw Error('पहिले Preview जाँच्नुहोस्।');
    const reviewed=structuredClone(plan),source=structuredClone(file),rev=revision,stamp=sourceVersion,replace=$('replace').checked;
    if(!window.confirm('Preview का '+reviewed.changes.length+' field IEMIS form मा भर्ने? Save स्वतः हुँदैन।'))return;
    applying=true;$('apply').disabled=true;
    try{
      if(handoffReview){
        const h=handoffReview;
        if(h.rev!==rev||h.stamp!==stamp||h.overwrite!==replace)throw Error('SMSS draft फेरियो। पुनः Portal बाट पठाउनुहोस्।');
        const r=await chrome.runtime.sendMessage({type:'smss-direct',version:'v46',request:h.request});
        if(!r?.ok||r.data?.format!=='SMSS-IEMIS-DIRECT-1'||r.data.savedOnly!==true||r.data.mode!=='marks'||r.data.examTerm!==h.request.examTerm||await fillDigest(fillSource(r.data.grid))!==h.sourceHash)throw Error('SMSS सुरक्षित अङ्क वा Login फेरियो। पुनः Fetch गर्नुहोस्।');
        if(revision!==rev||sourceVersion!==stamp||$('replace').checked!==replace||fingerprint(readForm())!==stamp)throw Error('IEMIS फाराम वा draft फेरियो।');
      }
      const result=await applyReviewedNativeMarks({readForm,fingerprint,makePlan:transfer.makePlan,source,reviewed,stamp,overwrite:replace,setValue,frame:()=>new Promise(r=>requestAnimationFrame(r)),stillCurrent:()=>applying&&revision===rev&&sourceVersion===stamp&&$('replace').checked===replace});
      message(result.changes+' field भरियो। IEMIS को वास्तविक फाराम समीक्षा गरी त्यहाँकै Save बटन आफैँ थिच्नुहोस्।');
    }finally{applying=false;resetPlan();}
  });
""")

# Stage action transports hashes and scope only from the Portal. The service
# worker re-reads the saved marks from the same authenticated sender tab.
helpers=(root/'mobile-iemis-connector/fill-handoff.mjs').read_text().replace('export ','')
s=s.replace("  let syncRequest=null;", "  let syncRequest=null;let handoffReview=null;\n"+helpers,1)
assert s.count('let handoffReview=null;')==1
exact("  // Read native form only. No Load, Fill, Save or other native action is triggered.", """
  // Transfer into the extension's isolated draft only, never native inputs.
  chrome.runtime.onMessage.addListener((m,sender,reply)=>{
    if(m?.type!=='smss-inline-native-stage'||sender.id!==chrome.runtime.id)return;
    (async()=>{
      if(applying||syncRequest||loading||file?.rows.some(row=>row.slice(4).some(v=>v!=='')))throw Error('IEMIS मा पुरानो draft छ वा काम चलिरहेको छ।');
      const h=validateHandoff(m.handoff),data=m.data;
      if(data?.format!=='SMSS-IEMIS-DIRECT-1'||data.savedOnly!==true||data.mode!=='marks'||data.examTerm!==h.request.examTerm)throw Error('Saved data scope मिलेन।');
      const current=readForm(),stamp=fingerprint(current),rev=revision;
      if(current.localOnly||current.readOnly||current.mode!=='marks'||await fillDigest(fillTarget(current))!==h.targetHash||await fillDigest(fillSource(data.grid))!==h.sourceHash)throw Error('Portal समीक्षा वा IEMIS फाराम फेरियो।');
      const reviewed=transfer.makePlan(data.grid,current,h.overwrite,{autoConvert:'labeled',allowUnchanged:true});
      if(!reviewed.changes.length||await fillDigest(fillChanges(reviewed))!==h.planHash)throw Error('Reviewed plan मिलेन।');
      if(revision!==rev||applying||syncRequest||loading||fingerprint(readForm())!==stamp)throw Error('IEMIS फाराम फेरियो।');
      readLoadedForm(current);startDraft();
      for(const c of reviewed.changes)file.rows[c.row][c.column]=c.value;
      $('replace').checked=h.overwrite;
      showConversions(reviewed.conversions);renderEditor();
      plan=transfer.makePlan(file,current,h.overwrite);
      if(JSON.stringify(fillChanges(plan))!==JSON.stringify(fillChanges(reviewed))){resetPlan();throw Error('Native preview मिलेन।');}
      handoffReview={...h,rev:revision,stamp:sourceVersion};
      $('preview').disabled=false;$('apply').hidden=false;$('apply').disabled=false;
      panel.hidden=false;host.hidden=false;launcher.hidden=true;
      message('Portal को समीक्षा गरिएको अङ्क Draft मा आयो। Fill पुष्टि गर्नुहोस्; Save IEMIS कै बटनबाट गर्नुहोस्।');
      return {ok:true,staged:true};
    })().then(reply,e=>{resetPlan();reply({ok:false,error:String(e.message||e).slice(0,300)});});return true;
  });
  // Read native form only. No Load, Fill, Save or other native action is triggered.
""")
# Reset only on an entirely new form; edits after a handoff fail the Fill revision guard.
exact("  function forgetForm() {", "  function forgetForm() {\n    handoffReview=null;")
# readLoadedForm always replaces the previous draft; insert reset at its function opening.
import re
s,n=re.subn(r'(  function readLoadedForm\([^\n]*?\) \{)',r'\1\n    handoffReview=null;',s)
assert n==1, 'readLoadedForm signature changed'
exact("  $('clear').onclick = () => {\n    if (applying) return;", "  $('clear').onclick = () => {\n    if (applying) return;\n    handoffReview=null;")
exact("  $('clear-read').onclick = () => {\n    if (applying) return;", "  $('clear-read').onclick = () => {\n    if (applying) return;\n    handoffReview=null;")
# The candidate label must not impersonate the public extension.
exact(" · V46 Preview · V1.7.0", " · V46 Fill QA · V1.7.1")
p.write_text(s)
p=base/'portal-relay.js'
s=p.read_text()
exact("!['open','read'].includes(d.action)", "!['open','read','stage'].includes(d.action)")
exact(":{type:'smss-v46-inline-read'}",":d.action==='read'?{type:'smss-v46-inline-read'}:{type:'smss-v46-inline-stage',handoff:d.handoff}")
exact("if(d.action==='read')out.grid=response.grid;else out.state=response.state;", "if(d.action==='read')out.grid=response.grid;else if(d.action==='stage')out.staged=response.staged===true;else out.state=response.state;")
p.write_text(s)
p=base/'bridge.js'
s=p.read_text()
exact("const MAX=8*1024*1024, STORE='smssTransferRequests';","const MAX=8*1024*1024, STORE='smssTransferRequests';\n"+helpers)
exact("  if(m.type==='smss-v46-inline-read'&&o===PORTALS.v46){", """
  if(m.type==='smss-v46-inline-stage'&&o===PORTALS.v46){
   const h=validateHandoff(m.handoff),request=validateDirectRequest(h.request);
   const tabs=(await chrome.tabs.query({url:IEMIS+'/*'})).filter(t=>t.id!==undefined&&origin(t)===IEMIS);
   if(tabs.length!==1)throw Error('IEMIS को एउटा सही tab मात्र खोल्नुहोस्।');
   const response=await chrome.scripting.executeScript({target:{tabId:id,frameIds:[0]},world:'MAIN',func:requestPortalGrid,args:[PORTALS.v46,request]});
   const result=response?.[0]?.result,data=result?.data;
   if(!result?.ok||data?.format!=='SMSS-IEMIS-DIRECT-1'||data.savedOnly!==true||data.mode!=='marks'||data.examTerm!==request.examTerm||JSON.stringify(data).length>MAX||await fillDigest(fillSource(data.grid))!==h.sourceHash)throw Error('SMSS अङ्क वा Login फेरियो। पुनः Fetch गर्नुहोस्।');
   const staged=await chrome.tabs.sendMessage(tabs[0].id,{type:'smss-inline-native-stage',handoff:h,data},{frameId:0});
   if(staged?.ok!==true||staged.staged!==true)throw Error(staged?.error||'IEMIS draft तयार भएन।');
   await chrome.tabs.update(tabs[0].id,{active:true});return {ok:true,staged:true};
  }
  if(m.type==='smss-v46-inline-read'&&o===PORTALS.v46){
""")
p.write_text(s)

manifest=base/'manifest.json'
m=json.loads(manifest.read_text())
m['name']='SMSS IEMIS Importer – V46 Native Fill QA Candidate'
m['version']='1.7.1'
m['description']='Isolated mark-entry Fill candidate; Save is manual. Not a production release.'
manifest.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')

OLD='https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app'
NEW='https://smss.babukrishnakhanal.com.np'
for name in ('manifest.json','bridge.js','portal-relay.js','content.js'):
 q=base/name;t=q.read_text()
 if name!='content.js':assert OLD in t,name
 q.write_text(t.replace(OLD,NEW))
p=base/'content.js';s=p.read_text()
exact('value="v46">V46 Preview','value="v46">SMSS V47')
s=s.replace('V46 Fill QA','V47').replace('V46 Preview','V47')
p.write_text(s)
p=base/'bridge.js';s=p.read_text()
exact('SMSS Portal मा Direct Sync Data Provider अझै जडान भएको छैन। Manual Excel Transfer प्रयोग गर्नुहोस्।','SMSS Portal मा School Admin ले Login गरी IEMIS Importer → Mark Importer Desktop खोलेर राख्नुहोस्, अनि फेरि Fetch थिच्नुहोस्।')
p.write_text(s)
m=json.loads(manifest.read_text())
m['name']='SMSS IEMIS Importer – V47'
m['description']='SMSS Exam Portal बाट सुरक्षित अङ्क IEMIS फाराममा। Save IEMIS मै आफैँ गर्नुहोस्।'
assert set(m['host_permissions'])=={NEW+'/*','https://emis.cehrd.gov.np/*'} and set(m['permissions'])=={'scripting','storage'}
manifest.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
for q in base.glob('*.js'):assert 'exam-portal-smss' not in q.read_text(),q.name
for extra in ('tests','portal-integration'):
 import shutil;shutil.rmtree(out/extra,ignore_errors=True)
(out/'VERIFICATION.md').unlink(missing_ok=True);(base/'README.md').unlink(missing_ok=True)
print('Extension 1.7.1 for V47 ready')
