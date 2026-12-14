"""Owner-local bounded attendance/CDC catch-up, exact original fields and fresh
encrypted scoped backup. Never writes marks, official pointers or V46.
"""
import os,sys,json,getpass,warnings,subprocess,importlib.util,tempfile
from pathlib import Path
from datetime import datetime,timezone
import requests
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("nonmark",HERE/"cloud-shell-apply-private-nonmark.py")
a=importlib.util.module_from_spec(spec);spec.loader.exec_module(a)
def save(folder,stamp,school,students,rows,pw):
    if folder.is_symlink() or not folder.is_dir() or folder.stat().st_mode&0o077:raise ValueError("Private backup directory required")
    snap={"schema":"SMSS-V47-NONMARK-CATCHUP-V1","schoolId":a.SCHOOL,"readTime":stamp,"school":school,"students":students,"inventory":{p:{c:rows[p,c] for c in a.COLLECTIONS} for p in (a.SOURCE,a.TARGET)}}
    sealed=a.r.backup.seal_backup(snap,pw)
    path=folder/("nonmark-catchup-"+datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")+".enc")
    with open(path,"xb",opener=lambda p,flags:os.open(p,flags,0o600)) as f:
        f.write(sealed);f.flush();os.fsync(f.fileno())
    return path,a.r.backup.verify_written_backup(path,snap,pw)
def validate(plan,rows,count):
    desired,total=a.verify_plan(plan,rows)
    if total!=count or not 1<=count<=40 or len(plan["batches"])!=1:raise ValueError("Reviewed count or atomic batch changed")
    if len(plan["batches"][0])!=count:raise ValueError("Wrong batch length")
    return desired
def main():
    if sys.argv[1:]==["--self-test"]:
        a.self_test()
        rows={(p,c):{} for p in (a.SOURCE,a.TARGET) for c in a.COLLECTIONS}
        rows[a.SOURCE,"attendance"]["a"]={"test":{"integerValue":"1"}}
        fields={**rows[a.SOURCE,"attendance"]["a"],"schoolId":a.typed_school()}
        name=a.r.dry.root(a.TARGET)+"schools/"+a.SCHOOL+"/attendance/a"
        plan={"batches":[[{"update":{"name":name,"fields":fields},"currentDocument":{"exists":False}}]]}
        assert validate(plan,rows,1)["attendance"]["a"]==fields
        try:validate(plan,rows,2)
        except ValueError:pass
        else:raise AssertionError("Wrong count accepted")
        with tempfile.TemporaryDirectory() as tmp:
            path,sha=save(Path(tmp),"synthetic",{},{},rows,"synthetic-only-passphrase")
            assert path.is_file() and len(sha)==64
        print("PASS bounded exact nonmark catch-up and fresh encrypted backup reopen");return
    if any(os.environ.get(k) for k in ("CI","GITHUB_ACTIONS","FIRESTORE_EMULATOR_HOST","FIREBASE_AUTH_EMULATOR_HOST")) or len(sys.argv)!=3 or sys.argv[1]!="--apply":raise ValueError("Owner-local mode required")
    count=int(sys.argv[2])
    if not 1<=count<=40:raise ValueError("Expected bounded count required")
    os.umask(0o077);warnings.simplefilter("error",getpass.GetPassWarning)
    token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
    stamp,school,students,rows=a.read_live(token)
    missing={c:len(set(rows[a.SOURCE,c])-set(rows[a.TARGET,c])) for c in a.COLLECTIONS}
    if sum(missing.values())!=count:raise ValueError("Reviewed count changed")
    print("READ-ONLY MISSING COUNTS:",json.dumps(missing,sort_keys=True))
    pw=getpass.getpass("New private backup passphrase (16+ characters): ")
    if len(pw)<16 or pw!=getpass.getpass("Repeat private passphrase: "):raise ValueError("Passphrase mismatch")
    folder=Path.home()/"smss-migration";folder.mkdir(mode=0o700,exist_ok=True)
    path,sha=save(folder,stamp,school,students,rows,pw);del pw
    plan=a.private_plan(stamp,school,students,rows,sha)
    validate(plan,rows,count)
    print("BACKUP VERIFIED:",path,"SHA256:",sha)
    print("EXACT REVIEW:",json.dumps({"count":count,"reviewDigest":plan["reviewDigest"],"missing":missing,"publicationAuthorized":False},sort_keys=True))
    print("Confirm enough Spark quota and no concurrent attendance/CDC or student edits in either project.")
    phrase="MIGRATE ATTENDANCE CDC "+str(count)
    if input("Type "+phrase+": ").strip()!=phrase:raise ValueError("Owner confirmation missing")
    last=None
    def reread():
        _,sc,st,live=a.read_live(token,last)
        if a.canonical(sc)!=a.canonical(school) or a.canonical(st)!=a.canonical(students):raise ValueError("School or student inventory changed")
        return live
    def commit(batch):
        nonlocal last
        resp=requests.post("https://firestore.googleapis.com/v1/"+a.r.dry.root(a.TARGET)[:-1]+":commit",json={"writes":batch},headers={"Authorization":"Bearer "+token,"x-goog-user-project":a.TARGET},timeout=(10,90),allow_redirects=False)
        if resp.status_code!=200:raise ValueError("Commit refused")
        out=resp.json();last=out.get("commitTime")
        if len(out.get("writeResults",[]))!=count or not isinstance(last,str):raise ValueError("Commit uncertain")
    print("NONMARK CATCH-UP RESULT:",json.dumps(a.execute(plan,rows,reread,commit),sort_keys=True))
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        safe={"Reviewed count changed","Reviewed count or atomic batch changed","Passphrase mismatch","Owner confirmation missing","Commit refused","Commit uncertain","School or student inventory changed","Validated planner refused snapshot","Scoped records changed since backup; obtain fresh backup before migration","Target final exact parity differs","Source changed during copy; fresh reconciliation required"}
        print("NONMARK CATCH-UP STOPPED:",type(e).__name__,str(e) if str(e) in safe else "scope or verification guard",file=sys.stderr)
        print("If a commit was attempted, verify the target before retrying.",file=sys.stderr);sys.exit(1)
