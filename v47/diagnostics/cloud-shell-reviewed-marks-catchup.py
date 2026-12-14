"""Reusable owner-local catch-up with independent audit digest, fresh scoped backup,
create-only writes and exact post-commit readback. No V46 writes or official publication.
"""
import os,sys,json,getpass,warnings,subprocess,importlib.util,tempfile,re
from pathlib import Path
from datetime import datetime,timezone
import requests
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("apply",HERE/"cloud-shell-apply-private-historical-marks.py")
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
r=a.r
def backup(folder,stamp,live,expected,pw):
    if folder.is_symlink() or not folder.is_dir() or folder.stat().st_mode&0o077:raise ValueError("Private backup directory required")
    snapshot={"schema":"SMSS-V47-REVIEWED-CATCHUP-V1","schoolId":a.SCHOOL,"readTime":stamp,"independentReview":expected,"inventory":live}
    sealed=r.r.backup.seal_backup(snapshot,pw)
    path=folder/("reviewed-catchup-"+datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")+".enc")
    with open(path,"xb",opener=lambda p,flags:os.open(p,flags,0o600)) as f:
        f.write(sealed);f.flush();os.fsync(f.fileno())
    return path,r.r.backup.verify_written_backup(path,snapshot,pw)
def main():
    if sys.argv[1:]==["--self-test"]:
        a.self_test()
        with tempfile.TemporaryDirectory() as tmp:
            p,d=backup(Path(tmp),"synthetic",{},{"count":1},"synthetic-only-passphrase")
            assert p.is_file() and len(d)==64
        print("PASS reusable encrypted scoped backup and reopen");return
    if os.environ.get("CI") or os.environ.get("GITHUB_ACTIONS") or os.environ.get("FIRESTORE_EMULATOR_HOST") or os.environ.get("FIREBASE_AUTH_EMULATOR_HOST") or len(sys.argv)!=5 or sys.argv[1]!="--apply":raise ValueError("Owner-local mode required")
    count=int(sys.argv[2]);digest,portable=sys.argv[3:5]
    if not 1<=count<=400 or any(not re.fullmatch(r"[a-f0-9]{64}",x) for x in (digest,portable)):raise ValueError("Independent audit arguments required")
    expected={"count":count,"digest":digest,"portableDigest":portable}
    os.umask(0o077);warnings.simplefilter("error",getpass.GetPassWarning)
    token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
    stamp,live=r.read_live(token)
    env={k:v for k,v in os.environ.items() if k not in ("NODE_OPTIONS","NODE_PATH")}
    proc=subprocess.run(["node",str(HERE/"private-reviewed-marks-catchup.mjs"),"--private-pipe"],input=a.canonical({"schoolId":a.SCHOOL,**live,"expected":expected}),text=True,capture_output=True,env=env,timeout=60)
    if proc.returncode:raise ValueError("Independent audit or current Settings review refused")
    plan=json.loads(proc.stdout)
    if plan["summary"]["portableDigest"]!=portable:raise ValueError("Portable digest mismatch")
    writes,target=a.checked_writes(plan,live,digest,count,allowed_terms=("1st","2nd","3rd","final"))
    print("EXACT CATCH-UP REVIEW:",json.dumps(plan["summary"],sort_keys=True))
    pw=getpass.getpass("New private backup passphrase (16+ characters): ")
    if len(pw)<16 or pw!=getpass.getpass("Repeat private passphrase: "):raise ValueError("Passphrase mismatch")
    folder=Path.home()/"smss-migration";folder.mkdir(mode=0o700,exist_ok=True)
    path,sha=backup(folder,stamp,live,expected,pw);del pw
    print("BACKUP VERIFIED:",path,"SHA256:",sha)
    print("Confirm no concurrent V46/V47 marks or Settings edits, sufficient Spark quota. Historical records may appear in legacy reports; no official publication.")
    confirm="MIGRATE HISTORICAL MARKS "+str(count)
    if input("Type "+confirm+": ").strip()!=confirm:raise ValueError("Owner confirmation missing")
    _,fresh=r.read_live(token);r.compare(live,fresh)
    response=requests.post("https://firestore.googleapis.com/v1/"+r.r.dry.root(r.TARGET)[:-1]+":commit",json={"writes":writes},headers={"Authorization":"Bearer "+token,"x-goog-user-project":r.TARGET},timeout=(10,90),allow_redirects=False)
    if response.status_code!=200:raise ValueError("Commit refused")
    result=response.json()
    if len(result.get("writeResults",[]))!=count or not result.get("commitTime"):raise ValueError("Commit uncertain")
    _,final=r.read_live(token,result["commitTime"]);r.compare({**live,"target":target},final)
    print("CATCH-UP MIGRATION RESULT:",json.dumps({"created":count,"exactFinalParity":True,"targetTotal":len(final["target"]),"remainingMissing":len(set(final["source"])-set(final["target"])),"v46Writes":0,"officialPointerWrites":0}))
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        safe={"Independent audit or current Settings review refused","Portable digest mismatch","Owner confirmation missing","Passphrase mismatch","Commit refused","Commit uncertain","Backup and current marks/dependencies differ; no migration"}
        print("CATCH-UP STOPPED:",type(e).__name__,str(e) if str(e) in safe else "scope or verification guard",file=sys.stderr)
        print("If a commit was attempted, verify target before retrying.",file=sys.stderr);sys.exit(1)
