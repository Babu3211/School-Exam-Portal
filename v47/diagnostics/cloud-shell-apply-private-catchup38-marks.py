"""Owner-local exact 38 Class 2 and Class 6 records; new encrypted scoped pre-write backup.
No official pointers or V46 writes. Historical V47 reports may display records.
"""
import os,sys,json,getpass,warnings,subprocess,importlib.util,tempfile
from pathlib import Path
from datetime import datetime,timezone
import requests
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("apply",HERE/"cloud-shell-apply-private-historical-marks.py")
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
r=a.r
EXPECTED="549026f21a4f8c5547b96d36e0babf2a27818b45e4726f49a6f1951cb8a9c185"
COUNT=38
def check(plan,live):
    s=plan["summary"]
    if s.get("source")!=len(live["source"]) or s.get("target")!=len(live["target"]) or s.get("scopeCount")!=2 or s.get("portableDigest")!="5f012c6f4ce7c6a5e7b6a8260f3d34e151d33cf8ea92fa17be9c47207b8bcbcb" or s.get("remainingMissing")!=len(set(live["source"])-set(live["target"]))-COUNT:raise ValueError("Reviewed inventory changed")
    writes,expected=a.checked_writes(plan,live,EXPECTED,COUNT)
    from collections import Counter
    counts=Counter(w["update"]["fields"].get("class",{}).get("stringValue") for w in writes)
    if counts!=Counter({"2":16,"6":22}):raise ValueError("Wrong reviewed class scope")
    cfg={x["settingsId"] for x in plan["creates"]}
    if len(cfg)!=2:raise ValueError("Wrong setting scope")
    for ident in cfg:
        setting=live["settings"][ident]
        if setting.get("classId")==a.typed("2"):
            parts=setting["components"]["arrayValue"]["values"]
            maxima=[(x["mapValue"]["fields"]["key"]["stringValue"],x["mapValue"]["fields"]["fullMarks"]["integerValue"]) for x in parts]
            if maxima!=[("count","33"),("obtained","132")]:raise ValueError("Reviewed maxima changed")
    return writes,expected
def save_scoped(folder,stamp,live,password):
    if folder.is_symlink() or not folder.is_dir() or folder.stat().st_mode&0o077:raise ValueError("Private backup directory required")
    snapshot={"schema":"SMSS-V47-CATCHUP38-PREWRITE-SCOPE-V1","schoolId":a.SCHOOL,"readTime":stamp,"reviewDigest":EXPECTED,"inventory":live}
    sealed=r.r.backup.seal_backup(snapshot,password)
    path=folder/("catchup38-marks-prewrite-"+datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")+".enc")
    with open(path,"xb",opener=lambda p,flags:os.open(p,flags,0o600)) as f:
        f.write(sealed);f.flush();os.fsync(f.fileno())
    return path,r.r.backup.verify_written_backup(path,snapshot,password)
def self_test():
    a.self_test()
    with tempfile.TemporaryDirectory() as tmp:
        p,d=save_scoped(Path(tmp),"synthetic",{"source":{"a":{"x":{"integerValue":"0"}}},"target":{}},"synthetic-only-passphrase")
        assert p.is_file() and len(d)==64
    print("PASS scoped encrypted prewrite snapshot and disk reopen")
def main():
    if sys.argv[1:]==["--self-test"]:self_test();return
    if os.environ.get("CI") or os.environ.get("GITHUB_ACTIONS") or os.environ.get("FIRESTORE_EMULATOR_HOST") or os.environ.get("FIREBASE_AUTH_EMULATOR_HOST") or sys.argv[1:]!=["--apply"]:raise ValueError("Owner-local mode required")
    os.umask(0o077);warnings.simplefilter("error",getpass.GetPassWarning)
    token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
    stamp,live=r.read_live(token)
    env={k:v for k,v in os.environ.items() if k not in ("NODE_OPTIONS","NODE_PATH")}
    proc=subprocess.run(["node",str(HERE/"private-catchup38-marks-review.mjs"),"--private-apply-pipe"],input=a.canonical({"schoolId":a.SCHOOL,**live}),text=True,capture_output=True,env=env,timeout=60)
    if proc.returncode:
        # Only allow known aggregate JSON and exact guard labels out of the private pipe.
        for line in proc.stderr.splitlines():
            if line.startswith("REVIEW AGGREGATE: "):
                try:
                    value=json.loads(line[len("REVIEW AGGREGATE: "):])
                    keys=("source","target","candidateCount","remainingMissing","scopeCount")
                    safe={k:value[k] for k in keys if type(value.get(k)) is int}
                    for k in ("digest","portableDigest"):
                        v=value.get(k,"")
                        if isinstance(v,str) and len(v)==64 and all(c in "0123456789abcdef" for c in v):safe[k]=v
                    print("READ ONLY REVIEW AGGREGATE:",json.dumps(safe,sort_keys=True))
                except (ValueError,TypeError):pass
            elif line in ["Exact catchup review refused: "+x for x in ("Bounded exact school inventory required","Strict settings review required","Foreign destination","Foreign or duplicate original mark","Duplicate target mark","Existing source fields differ","Duplicate reviewed subject","Alternate ID already exists","Subject identity changed","Settings identity changed","Original dependency changed","Original field collision","Exact review candidate count differs","Reviewed candidate digest or count changed","Reviewed inventory changed","guard")]:print(line)
        raise ValueError("Exact reviewed candidate digest changed")
    plan=json.loads(proc.stdout);writes,expected=check(plan,live)
    print("CATCHUP 38 EXACT MARKS REVIEW:",json.dumps(plan["summary"],sort_keys=True))
    password=getpass.getpass("New private scoped backup passphrase (16+ characters): ")
    if len(password)<16 or password!=getpass.getpass("Repeat new passphrase: "):raise ValueError("Passphrase mismatch or too short")
    folder=Path.home()/"smss-migration";folder.mkdir(mode=0o700,exist_ok=True)
    path,digest=save_scoped(folder,stamp,live,password)
    del password
    print("SCOPED BACKUP:",path,"SHA256:",digest)
    print("PRIVATE DISK REOPEN AND EXACT SNAPSHOT CHECK: PASS")
    print("Confirm quota and no concurrent V46/V47 marks or Settings edits. Historical marks may be visible in legacy reports. No official publication.")
    if input("Type MIGRATE HISTORICAL MARKS 38: ").strip()!="MIGRATE HISTORICAL MARKS 38":raise ValueError("Owner confirmation missing")
    _,fresh=r.read_live(token);r.compare(live,fresh)
    url="https://firestore.googleapis.com/v1/"+r.r.dry.root(r.TARGET)[:-1]+":commit"
    response=requests.post(url,json={"writes":writes},headers={"Authorization":"Bearer "+token,"x-goog-user-project":r.TARGET},timeout=(10,90),allow_redirects=False)
    if response.status_code!=200:raise ValueError("Commit HTTP "+str(response.status_code))
    result=response.json();stamp=result.get("commitTime")
    if len(result.get("writeResults",[]))!=COUNT or not isinstance(stamp,str):raise ValueError("Commit uncertain")
    _,final=r.read_live(token,stamp);r.compare({**live,"target":expected},final)
    print("CATCHUP 38 HISTORICAL MARKS MIGRATION RESULT:",json.dumps({"created":COUNT,"exact_final_parity":True,"target_total":len(final["target"]),"remaining_unverified":len(set(final["source"])-set(final["target"])),"v46_writes":0,"official_pointer_writes":0},sort_keys=True))
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        safe={"Exact reviewed candidate digest changed","Passphrase mismatch or too short","Owner confirmation missing","Backup and current marks/dependencies differ; no migration","Reviewed inventory changed","Reviewed maxima changed"}
        print("CATCHUP 38 MIGRATION STOPPED:",type(e).__name__,str(e) if str(e) in safe else "",file=sys.stderr)
        print("If commit attempted, verify target before any retry.",file=sys.stderr)
        sys.exit(1)
