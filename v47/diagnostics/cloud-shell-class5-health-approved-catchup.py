"""Owner-local exact 19 owner-approved class5 Health historical rows only. No official publication."""
import os,sys,json,getpass,warnings,subprocess,importlib.util
from pathlib import Path
import requests
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("catchup",HERE/"cloud-shell-reviewed-marks-catchup.py")
c=importlib.util.module_from_spec(spec);spec.loader.exec_module(c)
a,r=c.a,c.r
def req(ok,msg):
    if not ok:raise ValueError(msg)
def review(live):
    env={k:v for k,v in os.environ.items() if k not in ("NODE_OPTIONS","NODE_PATH")}
    p=subprocess.run(["node",str(HERE/"private-class5-health-approved-catchup.mjs"),"--private-pipe"],input=a.canonical(live),text=True,capture_output=True,env=env,timeout=60)
    req(p.returncode==0,p.stderr.strip() if p.stderr.strip() in {"Marks inventory drift","Subject catalogue drift","Subject credit mismatch","Settings identity mismatch","Settings maxima drift","Equivalent target already exists","Original field collision","Historical display identity refused","Original component compatibility refused"} else "Exact candidate validation refused")
    plan=json.loads(p.stdout)
    w,expected=a.checked_writes(plan,live,plan["summary"]["digest"],19)
    req(len(w)==19,"Write count")
    return plan,w,expected
def hosting_ready():
    path=HERE.parent/"reviewed-class5-historical-label.mjs"
    response=requests.get("https://smss-exam-portal-v47.web.app/reviewed-class5-historical-label.mjs",params={"review":"class5-health-20261213"},headers={"Cache-Control":"no-cache"},timeout=(10,30),allow_redirects=False)
    req(response.status_code==200 and response.content==path.read_bytes(),"Production historical reader not deployed; zero writes")
def main():
    req(sys.argv[1:] in (["--review"],["--apply"]) and sys.stdin.isatty() and not any(os.getenv(k) for k in ("CI","GITHUB_ACTIONS","FIRESTORE_EMULATOR_HOST","FIREBASE_AUTH_EMULATOR_HOST")),"Owner local required")
    os.umask(0o077);warnings.simplefilter("error",getpass.GetPassWarning)
    token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
    stamp,live=r.read_live(token);plan,w,expected=review(live)
    print("VERIFIED CLASS5 HEALTH: 19 original rows; 16 present FM100, 3 absent; one Class4 FM240 held. No settings or official pointer changes.")
    print("REVIEW DIGEST:",plan["summary"]["digest"])
    if sys.argv[1:]==["--review"]:print("ZERO LIVE WRITES");return
    hosting_ready()
    for attempt in range(3):
        pw=getpass.getpass("Private backup passphrase (16+ characters): ")
        if len(pw)<16:
            print("Passphrase too short; use at least 16 characters. Try again.");continue
        if pw!=getpass.getpass("Repeat private passphrase: "):
            print("Passphrases differ. Try again; no Firebase writes.");continue
        break
    else:
        raise ValueError("Passphrase mismatch")
    folder=Path.home()/"smss-migration";folder.mkdir(mode=0o700,exist_ok=True)
    p,h=c.backup(folder,stamp,live,{"count":19,"digest":plan["summary"]["digest"]},pw);del pw
    print("PRIVATE BACKUP VERIFIED:",h)
    print("Historical rows may appear in V47 legacy reports. Incomplete class report remains gated.")
    req(input("Confirm quota and no concurrent marks/settings edits; type MIGRATE APPROVED CLASS5 HEALTH 19: ").strip()=="MIGRATE APPROVED CLASS5 HEALTH 19","Not confirmed")
    _,fresh=r.read_live(token);r.compare(live,fresh)
    freshplan,ww,_=review(fresh);req(ww==w and freshplan["summary"]==plan["summary"],"Candidate drift")
    hosting_ready()
    url="https://firestore.googleapis.com/v1/"+r.r.dry.root(r.TARGET)[:-1]+":commit"
    result=requests.post(url,json={"writes":w},headers={"Authorization":"Bearer "+token,"x-goog-user-project":r.TARGET},timeout=(10,90),allow_redirects=False)
    req(result.status_code==200,"Commit refused; verify before retry")
    j=result.json();req(len(j.get("writeResults",[]))==19 and isinstance(j.get("commitTime"),str),"Commit uncertain")
    _,final=r.read_live(token,j["commitTime"])
    req(final["target"]==expected and all(final[k]==live[k] for k in live if k!="target"),"Final parity mismatch")
    print("CLASS5 HEALTH RESULT: 19 created, targetTotal=712, remainingMissing=1, source/settings/official writes=0")
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        safe={"Production historical reader not deployed; zero writes","Marks inventory drift","Subject catalogue drift","Subject credit mismatch","Settings identity mismatch","Settings maxima drift","Equivalent target already exists","Original field collision","Historical display identity refused","Original component compatibility refused","Exact candidate validation refused","Passphrase mismatch","Not confirmed","Commit refused; verify before retry","Commit uncertain","Final parity mismatch","Candidate drift"}
        print("CLASS5 HEALTH STOPPED:",str(e) if str(e) in safe else "scope or verification guard; if confirmed, inspect before retry",file=sys.stderr);sys.exit(1)
