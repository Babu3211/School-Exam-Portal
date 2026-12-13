"""Owner-local archive of exactly 39 unresolved historical marks, not operational migration.
Preserve exact original typed fields; no marks/settings/roles/source/publication writes.
"""
import sys,os,json,hashlib,subprocess,getpass,warnings,importlib.util
from pathlib import Path
from datetime import datetime,timezone
from collections import Counter
import requests
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("review",HERE/"cloud-shell-review-private-marks.py")
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
S,T,SID=r.SOURCE,r.TARGET,r.SCHOOL
ROOT="projects/"+T+"/databases/(default)/documents"
FS="https://firestore.googleapis.com/v1/"
def require(ok,msg):
    if not ok:raise ValueError(msg)
def canonical(x):return json.dumps(x,sort_keys=True,separators=(",",":"),ensure_ascii=False,allow_nan=False)
def val(f,k):return next(iter(f.get(k,{}).values()),None)
def st(v):return {"stringValue":v}
def plan(live):
    require(len(live["source"])==713 and len(live["target"])==674,"Marks inventory changed")
    require(set(live["target"])<=set(live["source"]),"Unexpected target-only marks")
    rows={i:f for i,f in live["source"].items() if i not in live["target"]}
    count=Counter()
    for i,f in rows.items():
        require(bool(i) and "/" not in i and i not in (".",".."),"Invalid mark id")
        require(val(f,"schoolId") in (None,SID),"Foreign source mark")
        require(val(f,"termKey")=="first" and str(val(f,"academicYear"))=="2083","Unexpected term")
        cl=str(val(f,"className")).strip().translate(str.maketrans("०१२३४५६७८९","0123456789"))
        cl=cl.replace("कक्षा","").replace("Class","").strip()
        count[(cl,val(f,"subject"),str(val(f,"totalFullMarks")))]+=1
    expected={("4","Hamro Dhunibeshi","64"):16,("4","Hamro Dhunibeshi","0"):3,("4","Hamro Dhunibeshi","240"):1,("5","Health, Physical and Creative Arts","100"):16,("5","Health, Physical and Creative Arts","0"):3}
    require(count==expected,"Exact 39-record scope changed")
    digest=hashlib.sha256(canonical({"sourceProject":S,"schoolId":SID,"marks":rows}).encode()).hexdigest()
    base=ROOT+"/v47_migration_archives/"+SID+"/snapshots/"+digest
    out={base+"/marks/"+i:f for i,f in rows.items()}
    out[base]={"schoolId":st(SID),"sourceProject":st(S),"sourceDigest":st(digest),"documentCount":{"integerValue":"39"},"state":st("ARCHIVE_VERIFIED_NOT_OPERATIONAL"),"scope":st("held-first-term-2083-marks")}
    return out,digest
def selftest():
    def f(c,n,fm):return {"className":st("कक्षा "+c),"subject":st(n),"totalFullMarks":{"integerValue":fm},"termKey":st("first"),"academicYear":st("2083")}
    old={str(i):{} for i in range(674)}
    src=dict(old)
    for c,n,fm,k in [("4","Hamro Dhunibeshi","64",16),("4","Hamro Dhunibeshi","0",3),("4","Hamro Dhunibeshi","240",1),("5","Health, Physical and Creative Arts","100",16),("5","Health, Physical and Creative Arts","0",3)]:
        for i in range(k):src[str(len(src))]=f(c,n,fm)
    w,d=plan({"source":src,"target":old})
    assert len(w)==40 and all("/v47_migration_archives/" in i for i in w)
    assert list(w.values())[0]==src["674"]
    try:plan({"source":src,"target":{**old,"674":src["674"]}})
    except ValueError:pass
    else:raise AssertionError("scope guard")
    print("PASS exact original fields, private archive scope and count guard")
def main():
    if sys.argv[1:]==["--self-test"]:selftest();return
    require(sys.argv[1:]==["--apply"] and sys.stdin.isatty() and not any(os.getenv(k) for k in ("CI","GITHUB_ACTIONS","FIRESTORE_EMULATOR_HOST","FIREBASE_AUTH_EMULATOR_HOST")),"Owner local only")
    os.umask(0o077);warnings.simplefilter("error",getpass.GetPassWarning)
    token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
    def call(url,body=None):
        require(body is None or url in (FS+ROOT+":batchGet",FS+ROOT+":commit"),"Endpoint scope")
        x=requests.request("GET" if body is None else "POST",url,json=body,headers={"Authorization":"Bearer "+token,"x-goog-user-project":T},timeout=(10,90),allow_redirects=False)
        require(x.status_code==200,"Target HTTP "+str(x.status_code));return x.json()
    def rules():
        rb="https://firebaserules.googleapis.com/v1/"
        name=call(rb+"projects/"+T+"/releases/cloud.firestore")["rulesetName"]
        require(name.startswith("projects/"+T+"/rulesets/"),"Wrong rules project")
        files=call(rb+name)["source"]["files"]
        local=(HERE.parent/"firestore.rules").read_text()
        require(len(files)==1 and files[0]["content"]==local and "match /{document=**} { allow read, write: if false; }" in local and "v47_migration_archives" not in local,"Private archive rules not verified")
        return name
    rule=rules()
    stamp,live=r.read_live(token);out,digest=plan(live)
    names=sorted(out)
    def check():
        j=call(FS+ROOT+":batchGet",{"documents":names})
        require(isinstance(j,list),"Invalid batch response")
        values={}
        for item in j:
            f=item.get("found")
            n=f["name"] if f else item.get("missing")
            require(n in out and n not in values,"Invalid archive identity")
            values[n]=f.get("fields",{}) if f else None
        require(set(values)==set(names),"Incomplete archive read")
        require(all(v is None or canonical(v)==canonical(out[n]) for n,v in values.items()),"Archive conflict")
        return [n for n in names if values[n] is None]
    missing=check()
    print("PRIVATE ARCHIVE REVIEW: 39 original marks, operational marks unchanged, records to create including manifest:",len(missing))
    if not missing:print("ARCHIVE ALREADY EXACT; ZERO WRITES");return
    require(len(missing)==40,"Partial archive; inspect before retry")
    pw=getpass.getpass("Private backup passphrase (16+ characters): ")
    require(len(pw)>=16 and pw==getpass.getpass("Repeat private passphrase: "),"Passphrase mismatch")
    folder=Path.home()/"smss-migration";folder.mkdir(mode=0o700,exist_ok=True)
    require(not folder.is_symlink() and folder.is_dir() and not folder.stat().st_mode&0o077,"Private folder required")
    snapshot={"schema":"SMSS-HELD-MARKS-ARCHIVE-V1","readTime":stamp,"sourceDigest":digest,"inventory":live}
    p=folder/("held-marks-archive-"+datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")+".enc")
    raw=r.r.backup.seal_backup(snapshot,pw)
    with open(p,"xb",opener=lambda p,f:os.open(p,f,0o600)) as f:
        f.write(raw);f.flush();os.fsync(f.fileno())
    print("PRIVATE BACKUP VERIFIED:",r.r.backup.verify_written_backup(p,snapshot,pw));del pw
    require(input("Confirm quota and no concurrent marks edits; type ARCHIVE ORIGINAL MARKS 39: ").strip()=="ARCHIVE ORIGINAL MARKS 39","Not confirmed")
    _,fresh=r.read_live(token)
    require(canonical(fresh)==canonical(live) and rules()==rule and check()==missing,"Snapshot changed; no writes")
    writes=[{"update":{"name":n,"fields":out[n]},"currentDocument":{"exists":False}} for n in missing]
    require(len(canonical(writes).encode())<8*1024*1024,"Commit size")
    result=call(FS+ROOT+":commit",{"writes":writes})
    require(len(result.get("writeResults",[]))==40,"Uncertain commit")
    require(not check(),"Archive readback incomplete")
    _,final=r.read_live(token)
    require(canonical(final)==canonical(live),"Operational inventory drift")
    print("PRIVATE ARCHIVE RESULT: 39 original marks preserved, 40 archive documents verified, operational marks still 674/713, source/official/operational writes ZERO")
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        safe={"Marks inventory changed","Exact 39-record scope changed","Passphrase mismatch","Private archive rules not verified","Snapshot changed; no writes","Not confirmed"}
        print("ARCHIVE STOPPED:",str(e) if str(e) in safe else "scope or verification guard; inspect before retry",file=sys.stderr);sys.exit(1)
