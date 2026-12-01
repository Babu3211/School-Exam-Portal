"""Owner-local read-only verification of the exact 187 historical mark candidates.
No upload, Firebase writes, official publication, or private records in output.
"""
import os,sys,json,hashlib,getpass,warnings,subprocess,importlib.util
from pathlib import Path
from datetime import datetime,timezone,timedelta
from urllib.parse import quote
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("scoped",HERE/"cloud-shell-scoped-private-restore.py")
scoped=importlib.util.module_from_spec(spec);spec.loader.exec_module(scoped)
r=scoped.r
SOURCE=r.dry.SOURCE;TARGET=r.dry.TARGET;SCHOOL=scoped.SCHOOL
CAPS={"source":800,"target":800,"subjects":250,"settings":250,"students":250,"exams":100}
def paths():
    base="schools/"+SCHOOL+"/"
    return {"source":(SOURCE,"marks"),"target":(TARGET,base+"marks"),"subjects":(TARGET,base+"subjects"),"settings":(TARGET,base+"mark_settings"),"students":(TARGET,base+"students"),"exams":(TARGET,base+"exams")}
def backup_rows(data):
    # Scoped verifier also validates both snapshot inventories and school identity.
    scoped.scoped(data)
    result={}
    for key,(project,path) in paths().items():
        prefix=r.dry.root(project)+path+"/"
        rows={}
        for d in data[project]["documents"]:
            if not d["name"].startswith(prefix):continue
            ident=d["name"][len(prefix):]
            if not ident or "/" in ident or ident in rows:raise ValueError("Invalid backed-up identity")
            rows[ident]=d["fields"]
        if len(rows)>CAPS[key]:raise ValueError("Backup inventory cap")
        result[key]=rows
    return result
def compare(saved,live):
    if set(saved)!=set(live):raise ValueError("Scope mismatch")
    for key in saved:
        if scoped.canonical(saved[key])!=scoped.canonical(live[key]):raise ValueError("Backup and current marks/dependencies differ; no migration")
def read_live(token,stamp=None):
    stamp=stamp or (datetime.now(timezone.utc)-timedelta(seconds=10)).isoformat(timespec="microseconds").replace("+00:00","Z")
    req={p:r.backup.api_for(p,token) for p in (SOURCE,TARGET)}
    def list_docs(p,path,cap):
        prefix=r.dry.root(p)+path+"/"
        out={}
        for doc in r.backup.pages(req[p],"https://firestore.googleapis.com/v1/"+quote(prefix[:-1],safe="/()"),"documents",{"pageSize":100,"readTime":stamp}):
            name=doc.get("name","");ident=name[len(prefix):]
            if not name.startswith(prefix) or not ident or "/" in ident or ident in out or not isinstance(doc.get("fields"),dict):raise ValueError("Invalid live inventory")
            out[ident]=doc["fields"]
            if len(out)>cap:raise ValueError("Live inventory cap")
        return out
    typed={"stringValue":SCHOOL}
    ss=list_docs(SOURCE,"school_settings",20)
    if sum(f.get("iemisCode") in (typed,{"integerValue":SCHOOL}) for f in ss.values())!=1:raise ValueError("Source school identity")
    name=r.dry.root(TARGET)+"schools/"+SCHOOL
    school=req[TARGET]("https://firestore.googleapis.com/v1/"+name,params={"readTime":stamp})
    f=school.get("fields",{})
    if school.get("name")!=name or f.get("id")!=typed or f.get("active")!={"booleanValue":True} or f.get("rosterManifestMode")!={"stringValue":"ready"}:raise ValueError("Target not ready")
    return stamp,{k:list_docs(p,path,CAPS[k]) for k,(p,path) in paths().items()}
def self_test():
    fake={k:{} for k in CAPS};compare(fake,fake)
    changed={**fake,"source":{"sample":{"x":{"integerValue":"1"}}}}
    try:compare(fake,changed)
    except ValueError:pass
    else:raise AssertionError("Changed source accepted")
    assert all("official" not in path and "draft" not in path for p,path in paths().values())
    print("PASS read-only backup comparison guard and marks scope")
def main():
    if sys.argv[1:]==["--self-test"]:self_test();return
    if os.environ.get("CI") or os.environ.get("GITHUB_ACTIONS") or os.environ.get("FIRESTORE_EMULATOR_HOST") or os.environ.get("FIREBASE_AUTH_EMULATOR_HOST"):raise ValueError("Private local review only")
    if len(sys.argv)!=3:raise ValueError("Backup path and SHA256 required")
    path=Path(sys.argv[1]).expanduser()
    if path.is_symlink() or not path.is_file() or path.stat().st_mode&0o077 or path.stat().st_size>97*1024*1024:raise ValueError("Private backup required")
    if hashlib.sha256(path.read_bytes()).hexdigest()!=sys.argv[2]:raise ValueError("Backup digest mismatch")
    warnings.simplefilter("error",getpass.GetPassWarning)
    saved=backup_rows(r.dry.open_backup(path,getpass.getpass("Private backup passphrase: ")))
    token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
    stamp,live=read_live(token)
    compare(saved,live)
    env={k:v for k,v in os.environ.items() if k not in ("NODE_OPTIONS","NODE_PATH")}
    proc=subprocess.run(["node",str(HERE/"private-historical-marks-review.mjs")],input=scoped.canonical({"schoolId":SCHOOL,**live}),text=True,capture_output=True,env=env,timeout=60)
    if proc.returncode:raise ValueError("Exact reviewed candidate digest changed")
    result=json.loads(proc.stdout)
    print("PRIVATE HISTORICAL MARKS BACKUP REVIEW:",json.dumps(result,sort_keys=True))
    print("READ TIME:",stamp)
    print("EXACT BACKUP AND CURRENT MARKS/DEPENDENCIES: PASS; ZERO LIVE WRITES; NO PUBLICATION")
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        safe={"Backup and current marks/dependencies differ; no migration","Backup digest mismatch","Exact reviewed candidate digest changed"}
        print("MARKS REVIEW STOPPED:",type(e).__name__,str(e) if str(e) in safe else "",file=sys.stderr)
        sys.exit(1)
