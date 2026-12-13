"""Owner-local two Settings and 40 original marks; one atomic create-only commit.
No official publication, no V46 writes. Existing target documents never updated.
"""
import os,sys,json,getpass,warnings,subprocess,importlib.util,tempfile
from pathlib import Path
from copy import deepcopy
from datetime import datetime,timezone
import requests
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("apply",HERE/"cloud-shell-apply-private-historical-marks.py")
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
r=a.r
ROOT=r.r.dry.root(r.TARGET)+"schools/"+a.SCHOOL+"/"
def checked(plan,live,counts):
    s=plan["summary"];new=plan["newSettings"]
    if len(new)!=2 or s["candidateCount"]!=40 or s["scopeCount"]!=2:raise ValueError("Exact two-subject scope required")
    staged=deepcopy(live);settings_writes=[]
    for n,item in zip(counts,new):
        ident,fields=item["id"],item["fields"]
        if ident in staged["settings"] or "/" in ident or fields.get("schoolId")!=a.typed(a.SCHOOL) or fields.get("classId")!=a.typed("4") or fields.get("examId")!=a.typed("1st") or fields.get("active")!={"booleanValue":True}:raise ValueError("Invalid new setting")
        subject=fields["subjectId"]["stringValue"]
        if ident!="4_"+subject+"_1st" or live["subjects"][subject]["name"]["stringValue"] not in ("Health, Physical and Creative Arts","अनिवार्य विज्ञान तथा प्रविधि"):raise ValueError("Wrong subject")
        parts=fields["components"]["arrayValue"]["values"]
        if [(x["mapValue"]["fields"]["key"]["stringValue"],x["mapValue"]["fields"]["fullMarks"]["integerValue"]) for x in parts]!=[("count",str(n)),("obtained",str(4*n))]:raise ValueError("Owner-selected maxima differ")
        staged["settings"][ident]=fields
        settings_writes.append({"update":{"name":ROOT+"mark_settings/"+ident,"fields":fields},"currentDocument":{"exists":False}})
    writes,expected=a.checked_writes(plan,staged,s["digest"],40)
    from collections import Counter
    if Counter(x["settingsId"] for x in plan["creates"])!=Counter({x["id"]:20 for x in new}):raise ValueError("Wrong subject counts")
    all_writes=settings_writes+writes
    if len(a.canonical({"writes":all_writes}).encode())>8*1024*1024:raise ValueError("Commit size cap")
    return all_writes,{**staged,"target":expected}
def save(folder,stamp,live,plan,counts,password):
    if folder.is_symlink() or not folder.is_dir() or folder.stat().st_mode&0o077:raise ValueError("Private backup directory required")
    snap={"schema":"SMSS-V47-CLASS4-PREWRITE-V1","schoolId":a.SCHOOL,"readTime":stamp,"reviewDigest":plan["summary"]["digest"],"ownerCounts":counts,"inventory":live}
    sealed=r.r.backup.seal_backup(snap,password)
    path=folder/("class4-prewrite-"+datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")+".enc")
    with open(path,"xb",opener=lambda p,flags:os.open(p,flags,0o600)) as f:
        f.write(sealed);f.flush();os.fsync(f.fileno())
    return path,r.r.backup.verify_written_backup(path,snap,password)
def main():
    if sys.argv[1:]==["--self-test"]:
        a.self_test()
        with tempfile.TemporaryDirectory() as tmp:
            p,d=save(Path(tmp),"synthetic",{},{"summary":{"digest":"synthetic"}},[29,7],"synthetic-only-passphrase")
            assert p.is_file() and len(d)==64
        print("PASS private prewrite disk reopen; no live writes");return
    if os.environ.get("CI") or os.environ.get("GITHUB_ACTIONS") or os.environ.get("FIRESTORE_EMULATOR_HOST") or os.environ.get("FIREBASE_AUTH_EMULATOR_HOST") or sys.argv[1:]!=["--apply"]:raise ValueError("Owner-local mode required")
    os.umask(0o077);warnings.simplefilter("error",getpass.GetPassWarning)
    print("Enter SCHOOL-APPROVED maximum learning achievement counts. Full marks = count x 4. No default.")
    counts=[int(input(label+": ")) for label in ("Class 4 Health, Physical and Creative Arts","Class 4 Science and Technology")]
    if any(n<1 or n>5000 for n in counts):raise ValueError("Invalid count")
    token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
    stamp,live=r.read_live(token)
    env={k:v for k,v in os.environ.items() if k not in ("NODE_OPTIONS","NODE_PATH")}
    proc=subprocess.run(["node",str(HERE/"private-class4-settings-marks.mjs"),"--private-pipe"],input=a.canonical({"schoolId":a.SCHOOL,**live,"counts":counts}),text=True,capture_output=True,env=env,timeout=60)
    if proc.returncode:raise ValueError("Original marks or settings review refused; no writes")
    plan=json.loads(proc.stdout);writes,expected=checked(plan,live,counts)
    print("REVIEW:",json.dumps({"scope":"Class 4 first term","ownerCounts":counts,"fullMarks":[4*n for n in counts],"settingsCreates":2,"marksCreates":40,"reviewDigest":plan["summary"]["digest"],"remainingAfter":plan["summary"]["remainingMissing"]}))
    pw=getpass.getpass("New private backup passphrase (16+ characters): ")
    if len(pw)<16 or pw!=getpass.getpass("Repeat private passphrase: "):raise ValueError("Passphrase mismatch")
    folder=Path.home()/"smss-migration";folder.mkdir(mode=0o700,exist_ok=True)
    path,digest=save(folder,stamp,live,plan,counts,pw);del pw
    print("BACKUP VERIFIED:",path,"SHA256:",digest)
    print("Confirm no concurrent marks/settings edits, sufficient Spark quota, school-approved counts. Historical marks may be visible in legacy reports; no official publication.")
    if input("Type CREATE SETTINGS AND MIGRATE CLASS 4 MARKS 40: ").strip()!="CREATE SETTINGS AND MIGRATE CLASS 4 MARKS 40":raise ValueError("Owner confirmation missing")
    _,fresh=r.read_live(token);r.compare(live,fresh)
    response=requests.post("https://firestore.googleapis.com/v1/"+r.r.dry.root(r.TARGET)[:-1]+":commit",json={"writes":writes},headers={"Authorization":"Bearer "+token,"x-goog-user-project":r.TARGET},timeout=(10,90),allow_redirects=False)
    if response.status_code!=200:raise ValueError("Commit refused")
    result=response.json()
    if len(result.get("writeResults",[]))!=42 or not result.get("commitTime"):raise ValueError("Commit uncertain")
    _,final=r.read_live(token,result["commitTime"]);r.compare(expected,final)
    print("CLASS 4 MIGRATION RESULT:",json.dumps({"settingsCreated":2,"marksCreated":40,"exactFinalParity":True,"targetTotal":len(final["target"]),"remainingMissing":len(set(final["source"])-set(final["target"])),"v46Writes":0,"officialPointerWrites":0}))
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        safe={"Original marks or settings review refused; no writes","Owner confirmation missing","Passphrase mismatch","Invalid count","Commit refused","Commit uncertain","Backup and current marks/dependencies differ; no migration"}
        print("CLASS 4 STOPPED:",type(e).__name__,str(e) if str(e) in safe else "scope or verification guard",file=sys.stderr)
        print("If a commit was attempted, verify the target before retrying.",file=sys.stderr);sys.exit(1)
