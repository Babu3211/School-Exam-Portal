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
exact("renderEditor(); $('apply').disabled = true; $('apply').hidden = true;", "renderEditor(); const eligible=current.mode==='marks'&&!current.localOnly&&!current.readOnly&&current.context.year==='2083'; $('apply').disabled = !eligible; $('apply').hidden = !eligible;")
exact("Preview Test: वास्तविक IEMIS Fill बन्द छ।","QA: Mark Entry मा Preview जाँचेर Fill पुष्टि गर्नुहोस्। IEMIS Save स्वतः हुँदैन। अन्य फारामको native Fill बन्द छ।")
exact("  $('apply').onclick = safe(() => {throw Error('Preview Test: वास्तविक IEMIS Fill रोकिएको छ।');});",core.decode("utf-8")+"""
  $('apply').onclick = safe(async () => {
    if(applying||!plan||!file)throw Error('पहिले Preview जाँच्नुहोस्।');
    const reviewed=structuredClone(plan),source=structuredClone(file),rev=revision,stamp=sourceVersion,replace=$('replace').checked;
    if(!window.confirm('QA: Preview का '+reviewed.changes.length+' field IEMIS form मा भर्ने? Save नगर्नुहोस्।'))return;
    applying=true;$('apply').disabled=true;
    try{
      const result=await applyReviewedNativeMarks({readForm,fingerprint,makePlan:transfer.makePlan,source,reviewed,stamp,overwrite:replace,setValue,frame:()=>new Promise(r=>requestAnimationFrame(r)),stillCurrent:()=>applying&&revision===rev&&sourceVersion===stamp&&$('replace').checked===replace});
      message(result.changes+' field भरियो। QA परीक्षण मात्र; IEMIS Save नगर्नुहोस्।');
    }finally{applying=false;resetPlan();}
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
(output/"CANDIDATE-NOT-FOR-DISTRIBUTION.txt").write_text("V47 native Fill QA candidate. Never install on production. Desktop marks only; no automatic Save. Real native behavior, authenticated acceptance and automatic-save absence must be independently verified before release. Do not Save actual IEMIS marks. V47 portal-to-extension reviewed-handoff not implemented; manual reviewed Preview only.\n")
print("PASS exact pinned QA native control core, V47 preview origin, version 1.7.1; no distribution")
