"""Owner-local, additive-only repair of verified missing V47 student fields.
No V46, marks, roles, portal codes, Auth, billing, Rules or Hosting writes.
Default --review is read only. Apply requires exact review digest, current
operator-approved quota/window, encrypted backup and per-document updateTime.
"""
import hashlib, json, os, re, sys, getpass, warnings, subprocess, tempfile
from copy import deepcopy
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.parse import quote
import importlib.util
import requests

HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("nonmark",HERE/"cloud-shell-apply-private-nonmark.py")
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
SOURCE,TARGET,SCHOOL=a.SOURCE,a.TARGET,a.SCHOOL
FIELDS={"iemisCode","school","sourceClass","sourceSerialNo","age","isTransferred"}
ROOT=a.r.dry.root(TARGET)+"schools/"+SCHOOL+"/students/"
def canonical(x):return json.dumps(x,sort_keys=True,separators=(",",":"),ensure_ascii=False,allow_nan=False)
def digest(x):return hashlib.sha256(canonical(x).encode()).hexdigest()
def typed(x):return {"stringValue":x}

def inventory(token,stamp=None):
    stamp=stamp or (datetime.now(timezone.utc)-timedelta(seconds=10)).isoformat(timespec="microseconds").replace("+00:00","Z")
    api={p:a.r.backup.api_for(p,token) for p in (SOURCE,TARGET)}
    def docs(p,path,cap):
        prefix=a.r.dry.root(p)+path+"/"
        url="https://firestore.googleapis.com/v1/"+quote(prefix[:-1],safe="/()")
        out={}
        for d in a.r.backup.pages(api[p],url,"documents",{"pageSize":100,"readTime":stamp}):
            name=d.get("name","");i=name[len(prefix):]
            if not name.startswith(prefix) or not re.fullmatch(r"[A-Za-z0-9_-]{1,128}",i) or i in out or not isinstance(d.get("fields"),dict) or not isinstance(d.get("updateTime"),str):raise ValueError("Invalid inventory")
            out[i]={"fields":d["fields"],"updateTime":d["updateTime"]}
            if len(out)>cap:raise ValueError("Inventory cap")
        return out
    ss=docs(SOURCE,"school_settings",20)
    if sum(d["fields"].get("iemisCode") in (typed(SCHOOL),{"integerValue":SCHOOL}) for d in ss.values())!=1:raise ValueError("Wrong source school")
    name=a.r.dry.root(TARGET)+"schools/"+SCHOOL
    school=api[TARGET]("https://firestore.googleapis.com/v1/"+name,params={"readTime":stamp})
    f=school.get("fields",{})
    if school.get("name")!=name or f.get("id")!=typed(SCHOOL) or f.get("active")!={"booleanValue":True} or f.get("rosterManifestMode")!=typed("ready"):raise ValueError("Wrong target school")
    source=docs(SOURCE,"students",250);target=docs(TARGET,"schools/"+SCHOOL+"/students",250)
    if any("schoolId" in d["fields"] and d["fields"]["schoolId"] not in (typed(SCHOOL),{"integerValue":SCHOOL}) for d in source.values()) or any(d["fields"].get("schoolId")!=typed(SCHOOL) for d in target.values()):raise ValueError("Foreign student")
    return stamp,{"school":school,"source":source,"target":target}

def plan(snapshot):
    s,t=snapshot["source"],snapshot["target"]
    if len(s)!=192 or len(t)!=192 or set(s)!=set(t):raise ValueError("Roster changed; review needed")
    payload={"schoolId":SCHOOL,"source":[[i,d["fields"]] for i,d in s.items()],"target":[[i,d["fields"]] for i,d in t.items()]}
    js="""import {planStudentLegacyFieldRepair as p} from './student-legacy-field-repair-plan.mjs';let raw='';for await(const chunk of process.stdin)raw+=chunk;const x=JSON.parse(raw);process.stdout.write(JSON.stringify(p({...x,source:new Map(x.source),target:new Map(x.target)})));"""
    env={k:v for k,v in os.environ.items() if k not in ("NODE_OPTIONS","NODE_PATH")}
    proc=subprocess.run(["node","--input-type=module","-e",js],cwd=HERE,input=canonical(payload),text=True,capture_output=True,env=env,timeout=60)
    if proc.returncode:raise ValueError("Planner refused")
    result=json.loads(proc.stdout);summary=result["summary"]
    if summary["eligibleStudents"]!=187 or summary["heldStudents"]!=1 or summary["existingFieldConflicts"]!=0 or summary["invalidSourceFields"]!=0 or summary["fieldsToAdd"]!={k:187 for k in FIELDS} or summary["writeAuthorized"] is not False:raise ValueError("Reviewed scope changed")
    return result

def writes_for(snapshot,patches):
    expected={i:deepcopy(d["fields"]) for i,d in snapshot["target"].items()}
    writes=[];seen=set()
    for p in patches:
        i,f=p["id"],p["fields"]
        if i in seen or i not in expected or set(f)!=FIELDS or not re.fullmatch(r"[A-Za-z0-9_-]{1,128}",i):raise ValueError("Unexpected patch")
        seen.add(i)
        for k,v in f.items():
            old=snapshot["source"][i]["fields"].get(k,{})
            raw=old.get("stringValue",old.get("integerValue",old.get("doubleValue",old.get("booleanValue"))))
            if isinstance(raw,bool):raw=str(raw).lower()
            elif isinstance(raw,float) and raw.is_integer():raw=str(int(raw))
            elif raw is not None:raw=str(raw)
            if k in expected[i] or v!=typed(raw) or not isinstance(raw,str) or not raw.strip():raise ValueError("Existing or non-original field")
        expected[i].update(f)
        writes.append({"update":{"name":ROOT+i,"fields":f},"updateMask":{"fieldPaths":sorted(FIELDS)},"currentDocument":{"updateTime":snapshot["target"][i]["updateTime"]}})
    return writes,expected

def backup(snapshot,stamp,review,pw,folder):
    if folder.is_symlink() or not folder.is_dir() or folder.stat().st_mode&0o077:raise ValueError("Private backup directory required")
    data={"schema":"SMSS-V47-STUDENT-ADDITIVE-PREWRITE-V1","readTime":stamp,"reviewDigest":review,"schoolId":SCHOOL,"inventory":snapshot}
    sealed=a.r.backup.seal_backup(data,pw)
    path=folder/("student-additive-"+datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")+".enc")
    with open(path,"xb",opener=lambda p,flags:os.open(p,flags,0o600)) as f:
        f.write(sealed);f.flush();os.fsync(f.fileno())
    return path,a.r.backup.verify_written_backup(path,data,pw)

def self_test():
    fields={k:typed("test") for k in FIELDS};snap={"source":{"a":{"fields":fields}},"target":{"a":{"fields":{"name":typed("Synthetic")},"updateTime":"synthetic"}}}
    w,e=writes_for(snap,[{"id":"a","fields":fields}])
    assert w[0]["updateMask"]["fieldPaths"]==sorted(FIELDS) and w[0]["currentDocument"]=={"updateTime":"synthetic"} and e["a"]["name"]==typed("Synthetic")
    for bad in [{"id":"a","fields":{**fields,"name":typed("wrong")}},{"id":"a","fields":{**fields,"age":typed("wrong")}}]:
        try:writes_for(snap,[bad])
        except ValueError:pass
        else:raise AssertionError("Unsafe patch accepted")
    snap["target"]["a"]["fields"]["age"]=typed("existing")
    try:writes_for(snap,[{"id":"a","fields":fields}])
    except ValueError:pass
    else:raise AssertionError("Overwrite accepted")
    with tempfile.TemporaryDirectory() as tmp:
        p,h=backup(snap,"synthetic","synthetic","synthetic-only-passphrase",Path(tmp));assert p.is_file() and len(h)==64
    print("PASS synthetic additive masks, stale-write preconditions, original fields, no overwrite and private backup reopen")

def main():
    if sys.argv[1:]==["--self-test"]:self_test();return
    if any(os.environ.get(k) for k in ("CI","GITHUB_ACTIONS","FIRESTORE_EMULATOR_HOST","FIREBASE_AUTH_EMULATOR_HOST")) or not sys.stdin.isatty():raise ValueError("Owner-local terminal required")
    if sys.argv[1:]!=["--review"] and not(len(sys.argv)==3 and sys.argv[1]=="--apply" and re.fullmatch(r"[a-f0-9]{64}",sys.argv[2])):raise ValueError("Use --review or --apply reviewed digest")
    os.umask(0o077);warnings.simplefilter("error",getpass.GetPassWarning)
    token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
    stamp,snap=inventory(token);p=plan(snap);w,expected=writes_for(snap,p["patches"])
    if len(w)!=187 or len(canonical({"writes":w}).encode())>4*1024*1024:raise ValueError("Unexpected write count or size")
    review=digest({"snapshot":snap,"writes":sorted(w,key=lambda x:x["update"]["name"])})
    print("STUDENT ADDITIVE REVIEW:",json.dumps({"summary":p["summary"],"reviewDigest":review,"writeAuthorized":False},sort_keys=True))
    if sys.argv[1]=="--review":print("ZERO LIVE WRITES");return
    if review!=sys.argv[2]:raise ValueError("Review digest changed")
    pw=getpass.getpass("Private backup passphrase (16+ characters): ")
    if len(pw)<16 or pw!=getpass.getpass("Repeat private passphrase: "):raise ValueError("Passphrase mismatch")
    folder=Path.home()/"smss-migration";folder.mkdir(mode=0o700,exist_ok=True)
    path,h=backup(snap,stamp,review,pw,folder);del pw
    print("BACKUP VERIFIED:",path,"SHA256:",h)
    if input("Confirm Spark quota, school approval and no concurrent roster edits in both projects; type ADD STUDENT FIELDS 187: ").strip()!="ADD STUDENT FIELDS 187":raise ValueError("Owner confirmation missing")
    _,fresh=inventory(token)
    if canonical(fresh)!=canonical(snap):raise ValueError("Inventory changed")
    resp=requests.post("https://firestore.googleapis.com/v1/"+a.r.dry.root(TARGET)[:-1]+":commit",json={"writes":w},headers={"Authorization":"Bearer "+token,"x-goog-user-project":TARGET},timeout=(10,90),allow_redirects=False)
    if resp.status_code!=200:raise ValueError("Commit refused")
    result=resp.json();when=result.get("commitTime")
    if len(result.get("writeResults",[]))!=187 or not isinstance(when,str):raise ValueError("Commit outcome uncertain")
    _,final=inventory(token,when)
    if final["source"]!=snap["source"] or final["school"]!=snap["school"] or {i:d["fields"] for i,d in final["target"].items()}!=expected:raise ValueError("Final parity differs")
    print("STUDENT REPAIR RESULT:",json.dumps({"updated":187,"addedFields":1122,"exactScopedParity":True,"heldStudents":1,"v46Writes":0,"marksWrites":0,"authWrites":0},sort_keys=True))
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        safe={"Reviewed scope changed","Review digest changed","Inventory changed","Owner confirmation missing","Commit refused","Commit outcome uncertain","Final parity differs","Roster changed; review needed"}
        print("STUDENT REPAIR STOPPED:",type(e).__name__,str(e) if str(e) in safe else "scope or verification guard",file=sys.stderr)
        print("Do not retry uncertain writes; verify source and target first.",file=sys.stderr)
        sys.exit(1)
