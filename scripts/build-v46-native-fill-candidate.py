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
      const result=await applyReviewedNativeMarks({readForm,fingerprint,makePlan:transfer.makePlan,source,reviewed,stamp,overwrite:replace,setValue,frame:()=>new Promise(r=>requestAnimationFrame(r)),stillCurrent:()=>applying&&revision===rev&&sourceVersion===stamp&&$('replace').checked===replace});
      message(result.changes+' field भरियो। IEMIS को वास्तविक फाराम समीक्षा गरी त्यहाँकै Save बटन आफैँ थिच्नुहोस्।');
    }finally{applying=false;resetPlan();}
  });
""")
p.write_text(s)
manifest=base/'manifest.json'
m=json.loads(manifest.read_text())
m['name']='SMSS IEMIS Importer – V46 Native Fill QA Candidate'
m['version']='1.7.1'
m['description']='Isolated mark-entry Fill candidate; Save is manual. Not a production release.'
manifest.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
print('Candidate only: original preview ZIP and portal are unchanged.')
