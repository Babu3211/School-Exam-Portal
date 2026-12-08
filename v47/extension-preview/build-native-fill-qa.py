"""Separate V47 V1.7.1 QA-only native Fill derivative.
Build the existing read-only candidate first. Reuse exact reviewed V46 QA
native control core. Never modify the original archive or deployed portal.
"""
import hashlib,json,pathlib,sys,subprocess
archive,output=map(pathlib.Path,sys.argv[1:])
here=pathlib.Path(__file__).resolve().parent
subprocess.run([sys.executable,str(here/"build-connector.py"),str(archive),str(output)],check=True)
core=(here/"native-fill-candidate.js").read_bytes()
assert hashlib.sha1(b"blob "+str(len(core)).encode()+b"\0"+core).hexdigest()=="f3b764509cb9d5160c6174aafd88552287c3d98c"
p=output/"content.js"
s=p.read_text(encoding="utf-8")
def exact(old,new):
 global s
 assert s.count(old)==1,old
 s=s.replace(old,new)
# Native Fill is restricted to an unchanged, directly fetched saved report.
# Manual Excel/paste/relay remain available for review/export only in this QA build.
exact("  let syncRequest=null;", """  let syncRequest=null;
  let directReview=null;
  const directSnapshot=g=>JSON.stringify({context:g.context,columns:g.columns,rows:g.rows});
  const draftSnapshot=()=>JSON.stringify(file);
  const reviewCurrent=()=>!!directReview&&revision===directReview.rev&&sourceVersion===directReview.stamp&&draftSnapshot()===directReview.draft&&$('smss-version').value===directReview.version;
""")
exact("  function startDraft() {", "  function startDraft() {\n    directReview=null;")
exact("  function forgetForm() {", "  function forgetForm() {\n    directReview=null;")
exact("      stage(source,true);$('replace').checked=false;resetPlan();", """      stage(source,true);$('replace').checked=false;resetPlan();
      if(mode==='marks')directReview={request:structuredClone(request),version,rev:revision,stamp:sourceVersion,source:directSnapshot(source),draft:draftSnapshot()};
""")
exact("renderEditor(); $('apply').disabled = true; $('apply').hidden = true;", "renderEditor(); const eligible=current.mode==='marks'&&!current.localOnly&&!current.readOnly&&current.context.year==='2083'&&reviewCurrent(); $('apply').disabled = !eligible; $('apply').hidden = !eligible;")
exact("Preview Test: वास्तविक IEMIS Fill बन्द छ।","QA: Direct Fetch गरेको अपरिवर्तित सुरक्षित Mark Entry मात्र Fill गर्न मिल्छ। IEMIS Save नगर्नुहोस्। अन्य आयात Review/Export मात्र।")
exact("  $('apply').onclick = safe(() => {throw Error('Preview Test: वास्तविक IEMIS Fill रोकिएको छ।');});",core.decode("utf-8")+"""
  $('apply').onclick = safe(async () => {
    if(applying||!plan||!file||!reviewCurrent())throw Error('SMSS सुरक्षित अङ्क पुनः Fetch र Preview गर्नुहोस्।');
    const direct=directReview;
    const reviewed=structuredClone(plan),source=structuredClone(file),rev=revision,stamp=sourceVersion,replace=$('replace').checked;
    if(!window.confirm('QA: Preview का '+reviewed.changes.length+' field IEMIS form मा भर्ने? Save नगर्नुहोस्।'))return;
    applying=true;$('apply').disabled=true;
    try{
      const r=await chrome.runtime.sendMessage({type:'smss-direct',version:direct.version,request:direct.request});
      if(!r?.ok||r.data?.format!=='SMSS-IEMIS-DIRECT-1'||r.data.savedOnly!==true||r.data.mode!=='marks'||r.data.examTerm!==direct.request.examTerm||!r.data.grid||directSnapshot(r.data.grid)!==direct.source)throw Error('SMSS सुरक्षित अङ्क वा Login फेरियो। पुनः Fetch गर्नुहोस्।');
      if(directReview!==direct||!reviewCurrent()||revision!==rev||sourceVersion!==stamp||$('replace').checked!==replace||fingerprint(readForm())!==stamp)throw Error('IEMIS फाराम वा draft फेरियो।');
      const result=await applyReviewedNativeMarks({readForm,fingerprint,makePlan:transfer.makePlan,source,reviewed,stamp,overwrite:replace,setValue,frame:()=>new Promise(r=>requestAnimationFrame(r)),stillCurrent:()=>applying&&directReview===direct&&reviewCurrent()&&revision===rev&&sourceVersion===stamp&&$('replace').checked===replace});
      message(result.changes+' field भरियो। QA परीक्षण मात्र; IEMIS Save नगर्नुहोस्।');
    }finally{applying=false;directReview=null;resetPlan();}
  });
""")
s=s.replace("V47 Preview · V1.7.0 Candidate","V47 Fill QA · V1.7.1")
assert "V46 Preview" not in s
p.write_text(s,encoding="utf-8")
manifest=output/"manifest.json"
m=json.loads(manifest.read_text())
m["name"]="SMSS IEMIS Importer - V47 Native Fill QA Candidate"
m["version"]="1.7.1"
m["version_name"]="1.7.1 V47 Native Fill QA"
m["description"]="Mark Entry Fill QA only, no automatic Save, not for public distribution."
assert set(m["host_permissions"])=={"https://smss-exam-portal-v47--v47-test-mkxgy83q.web.app/*","https://emis.cehrd.gov.np/*"}
manifest.write_text(json.dumps(m,indent=2)+"\n")
(output/"CANDIDATE-NOT-FOR-DISTRIBUTION.txt").write_text("V47 native Fill QA candidate. Never install on production. Desktop direct-fetched marks only; no automatic Save. Real native behavior, authenticated acceptance and automatic-save absence must be independently verified before release. Do not Save actual IEMIS marks. V47 portal-to-extension push handoff not implemented; Direct Fetch, Preview and fresh source recheck required. Manual imports review/export only.\n")
print("PASS exact pinned QA native control core, V47 preview origin, version 1.7.1; no distribution")
