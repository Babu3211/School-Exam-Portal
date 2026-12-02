"""Owner-local migration of exactly reviewed original V46 historical marks.
Operational historical records may become visible in V47 legacy reports.
Not official class-pointer publication. No live execution from GitHub CI.
"""
import os,sys,json,hashlib,getpass,warnings,subprocess,importlib.util
from pathlib import Path
from copy import deepcopy
import requests
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("review",HERE/"cloud-shell-review-private-marks.py")
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
EXPECTED="ff9106042e1bdf6d6c88277162eee23ae578ed4c09e4f168a21bb724fa6f1dd8"
COUNT=187
SCHOOL=r.SCHOOL
PREFIX=r.r.dry.root(r.TARGET)+"schools/"+SCHOOL+"/marks/"
def canonical(x):return r.scoped.canonical(x)
def typed(x):return {"stringValue":x}
def checked_writes(plan,live,expected_digest=EXPECTED,expected_count=COUNT,allowed_terms=('1st',)):
    summary=plan.get("summary",{})
    rows=plan.get("creates",[])
    if summary.get("digest")!=expected_digest or summary.get("candidateCount")!=expected_count or len(rows)!=expected_count or summary.get("schoolId")!=SCHOOL or summary.get("publicationAuthorized") is not False or summary.get("writeAuthorized") is not False:
        raise ValueError("Exact reviewed digest, count and scope required")
    expected=deepcopy(live["target"]);writes=[]
    for item in rows:
        ident=item.get("id");fields=item.get("fields");setting=item.get("settingsId")
        if not isinstance(ident,str) or not ident or "/" in ident or ident in expected or ident not in live["source"] or not isinstance(fields,dict):raise ValueError("Existing or invalid original ID")
        original=live["source"][ident]
        if any(k not in fields or canonical(fields[k])!=canonical(v) for k,v in original.items()):raise ValueError("Original field changed")
        if set(fields)-set(original)-{"schoolId","class","term","subjectId"}:raise ValueError("Unreviewed added field")
        cfg=live["settings"].get(setting)
        if cfg is None or canonical(cfg)!=canonical(item.get("settingsFields")) or cfg.get("schoolId")!=typed(SCHOOL) or cfg.get("active")!={"booleanValue":True}:raise ValueError("Reviewed settings changed")
        if fields.get("schoolId")!=typed(SCHOOL) or fields.get("term") not in tuple(typed(t) for t in allowed_terms) or fields.get("class")!=cfg.get("classId") or fields.get("subjectId")!=cfg.get("subjectId") or fields.get("term")!=cfg.get("examId"):raise ValueError("Unreviewed destination scope")
        expected[ident]=fields
        writes.append({"update":{"name":PREFIX+ident,"fields":fields},"currentDocument":{"exists":False}})
    if not 1<=len(writes)<=400 or len(canonical({"writes":writes}).encode())>8*1024*1024:raise ValueError("Atomic commit size cap")
    return writes,expected
def self_test():
    f={"score":{"integerValue":"0"}}
    cfg={"schoolId":typed(SCHOOL),"active":{"booleanValue":True},"classId":typed("4"),"subjectId":typed("s"),"examId":typed("1st")}
    data={"source":{"p":f},"target":{"keep":f},"settings":{"4_s_1st":cfg}}
    plan={"summary":{"schoolId":SCHOOL,"digest":"synthetic","candidateCount":1,"publicationAuthorized":False,"writeAuthorized":False},"creates":[{"id":"p","fields":{**f,"schoolId":typed(SCHOOL),"class":typed("4"),"subjectId":typed("s"),"term":typed("1st")},"settingsId":"4_s_1st","settingsFields":cfg}]}
    writes,expected=checked_writes(plan,data,"synthetic",1)
    assert writes[0]["currentDocument"]=={"exists":False} and writes[0]["update"]["name"]==PREFIX+"p" and expected["keep"]==f
    for change in ["score","foreign","extra","collision","settings"]:
        bad=deepcopy(plan);live=deepcopy(data)
        if change=="score":bad["creates"][0]["fields"]["score"]={"integerValue":"1"}
        if change=="foreign":bad["creates"][0]["fields"]["schoolId"]=typed("other")
        if change=="extra":bad["creates"][0]["fields"]["official"]=typed("yes")
        if change=="collision":live["target"]["p"]=f
        if change=="settings":live["settings"]["4_s_1st"]["active"]={"booleanValue":False}
        try:checked_writes(bad,live,"synthetic",1)
        except ValueError:pass
        else:raise AssertionError("Unsafe candidate accepted")
    print("PASS exact create-only historical marks, preserved source fields, settings identity, atomic scope and collision refusal")
def main():
    if sys.argv[1:]==["--self-test"]:self_test();return
    if os.environ.get("CI") or os.environ.get("GITHUB_ACTIONS") or os.environ.get("FIRESTORE_EMULATOR_HOST") or os.environ.get("FIREBASE_AUTH_EMULATOR_HOST"):raise ValueError("Private owner-local execution only")
    if len(sys.argv)!=4 or sys.argv[3]!="--apply-reviewed-historical-marks":raise ValueError("Exact owner authorization mode required")
    path=Path(sys.argv[1]).expanduser()
    if path.is_symlink() or not path.is_file() or path.stat().st_mode&0o077 or path.stat().st_size>97*1024*1024:raise ValueError("Private backup required")
    if hashlib.sha256(path.read_bytes()).hexdigest()!=sys.argv[2]:raise ValueError("Backup digest mismatch")
    warnings.simplefilter("error",getpass.GetPassWarning)
    saved=r.backup_rows(r.r.dry.open_backup(path,getpass.getpass("Private backup passphrase: ")))
    token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
    _,live=r.read_live(token);r.compare(saved,live)
    env={k:v for k,v in os.environ.items() if k not in ("NODE_OPTIONS","NODE_PATH")}
    proc=subprocess.run(["node",str(HERE/"private-historical-marks-review.mjs"),"--private-apply-pipe"],input=canonical({"schoolId":SCHOOL,**live}),text=True,capture_output=True,env=env,timeout=60)
    if proc.returncode:raise ValueError("Exact independently reviewed digest changed")
    plan=json.loads(proc.stdout)
    writes,expected=checked_writes(plan,live)
    print("EXACT HISTORICAL MARKS MIGRATION REVIEW:",json.dumps(plan["summary"],sort_keys=True))
    print("WARNING: These historical marks may be visible in V47 legacy reports. Official publication pointers will NOT be created. 56 unverified marks remain.")
    print("Confirm V46/V47 mark and settings edit freeze, current quota and explicit owner permission.")
    if input("Type MIGRATE HISTORICAL MARKS 187 to apply: ").strip()!="MIGRATE HISTORICAL MARKS 187":raise ValueError("Owner confirmation missing")
    _,fresh=r.read_live(token);r.compare(live,fresh)
    # One atomic commit with create-only preconditions; no retry on uncertain response.
    url="https://firestore.googleapis.com/v1/"+r.r.dry.root(r.TARGET)[:-1]+":commit"
    resp=requests.post(url,json={"writes":writes},headers={"Authorization":"Bearer "+token,"x-goog-user-project":r.TARGET},timeout=(10,90),allow_redirects=False)
    if resp.status_code!=200:raise ValueError("Commit HTTP "+str(resp.status_code))
    result=resp.json();stamp=result.get("commitTime")
    if len(result.get("writeResults",[]))!=COUNT or not isinstance(stamp,str):raise ValueError("Commit outcome uncertain")
    _,final=r.read_live(token,stamp)
    r.compare({**live,"target":expected},final)
    print("HISTORICAL MARKS MIGRATION RESULT:",json.dumps({"created":COUNT,"exact_final_parity":True,"remaining_unverified":56,"v46_writes":0,"official_pointer_writes":0,"legacy_report_visibility_possible":True},sort_keys=True))
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        safe={"Backup and current marks/dependencies differ; no migration","Exact independently reviewed digest changed","Backup digest mismatch","Owner confirmation missing"}
        print("HISTORICAL MARKS MIGRATION STOPPED:",type(e).__name__,str(e) if str(e) in safe else "",file=sys.stderr)
        print("If a commit was attempted, verify the target before any retry.",file=sys.stderr)
        sys.exit(1)
