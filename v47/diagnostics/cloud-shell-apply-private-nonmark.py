"""Owner-local create-only V47 historical migration. Never opens private backups in CI.
Uses verified private backup and exact fresh two-project read-only snapshot.
No marks, accounts, rules, billing, Storage or V46 writes.
"""
import hashlib, json, os, sys, getpass, warnings, subprocess
from pathlib import Path
from datetime import datetime, timezone, timedelta
from urllib.parse import quote
from copy import deepcopy
import importlib.util
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("scoped",HERE/"cloud-shell-scoped-private-restore.py")
scoped=importlib.util.module_from_spec(spec);spec.loader.exec_module(scoped)
r=scoped.r
SOURCE=r.dry.SOURCE;TARGET=r.dry.TARGET;SCHOOL=scoped.SCHOOL;COLLECTIONS=scoped.COLLECTIONS
def canonical(x):return scoped.canonical(x)
def typed_school():return {"stringValue":SCHOOL}
def rows_from_backup(data):
    rows=scoped.scoped(data)
    return {k:{i:f for i,f in v.items()} for k,v in rows.items()}
def read_live(token,stamp=None):
    stamp=stamp or (datetime.now(timezone.utc)-timedelta(seconds=10)).isoformat(timespec="microseconds").replace("+00:00","Z")
    req={p:r.backup.api_for(p,token) for p in (SOURCE,TARGET)}
    def list_docs(p,path,cap):
        prefix=r.dry.root(p)+path+"/"
        out={};url="https://firestore.googleapis.com/v1/"+quote(prefix[:-1],safe="/()")
        for doc in r.backup.pages(req[p],url,"documents",{"pageSize":100,"readTime":stamp}):
            name=doc.get("name","");ident=name[len(prefix):]
            if not name.startswith(prefix) or not ident or "/" in ident or ident in out or not isinstance(doc.get("fields"),dict):raise ValueError("Invalid live inventory")
            out[ident]=doc["fields"]
            if len(out)>cap:raise ValueError("Live inventory cap")
        return out
    source_school=list_docs(SOURCE,"school_settings",20)
    if sum(x.get("iemisCode") in (typed_school(),{"integerValue":SCHOOL}) for x in source_school.values())!=1:raise ValueError("Source school identity")
    school_name=r.dry.root(TARGET)+"schools/"+SCHOOL
    school=req[TARGET]("https://firestore.googleapis.com/v1/"+school_name,params={"readTime":stamp})
    if school.get("name")!=school_name:raise ValueError("Target school identity")
    fields=school.get("fields",{})
    if fields.get("id")!=typed_school() or fields.get("active")!={"booleanValue":True} or fields.get("rosterManifestMode")!={"stringValue":"ready"}:raise ValueError("Target not ready")
    students=list_docs(TARGET,"schools/"+SCHOOL+"/students",250)
    rows={}
    for p in (SOURCE,TARGET):
        for c in COLLECTIONS:
            path=("" if p==SOURCE else "schools/"+SCHOOL+"/")+c
            rows[p,c]=list_docs(p,path,100 if c=="attendance" else 1000)
    return stamp,fields,students,rows
def compare_backed_up(backup_rows,live_rows):
    if set(backup_rows)!=set(live_rows):raise ValueError("Scope mismatch")
    for k in backup_rows:
        if canonical(backup_rows[k])!=canonical(live_rows[k]):raise ValueError("Scoped records changed since backup; obtain fresh backup before migration")
def as_list(rows):return [{"id":i,"fields":f} for i,f in rows.items()]
def private_plan(stamp,school,students,rows,digest):
    args={"schoolId":SCHOOL,"school":school,"students":as_list(students),
          "source":{c:as_list(rows[SOURCE,c]) for c in COLLECTIONS},
          "target":{c:as_list(rows[TARGET,c]) for c in COLLECTIONS},
          "sourceReadTime":stamp,"archiveDigest":digest}
    env={k:v for k,v in os.environ.items() if k not in ("NODE_OPTIONS","NODE_PATH")}
    proc=subprocess.run(["node",str(HERE/"private-nonmark-plan.mjs")],input=canonical(args),text=True,capture_output=True,env=env,timeout=60)
    if proc.returncode:raise ValueError("Validated planner refused snapshot")
    return json.loads(proc.stdout)
def verify_plan(plan,rows):
    desired={c:deepcopy(rows[TARGET,c]) for c in COLLECTIONS}
    expected={}
    for c in COLLECTIONS:
        for i,f in rows[SOURCE,c].items():
            if "schoolId" in f and f["schoolId"]!=typed_school():raise ValueError("Foreign source school")
            target={**f,"schoolId":typed_school()}
            if i in desired[c]:
                if canonical(desired[c][i])!=canonical(target):raise ValueError("Existing destination differs")
            else:expected[c,i]=target
    seen=set()
    prefix=r.dry.root(TARGET)+"schools/"+SCHOOL+"/"
    for batch in plan["batches"]:
        if not isinstance(batch,list) or not 1<=len(batch)<=40 or len(canonical({"writes":batch}).encode())>4*1024*1024:raise ValueError("Invalid batch")
        for w in batch:
            if set(w)!={"update","currentDocument"} or w["currentDocument"]!={"exists":False}:raise ValueError("Create only")
            u=w["update"];name=u.get("name","")
            if set(u)!={"name","fields"} or not name.startswith(prefix):raise ValueError("Wrong destination")
            parts=name[len(prefix):].split("/")
            if len(parts)!=2:raise ValueError("Wrong destination")
            key=tuple(parts)
            if key in seen or key not in expected or canonical(u["fields"])!=canonical(expected[key]):raise ValueError("Unreviewed destination")
            seen.add(key);desired[key[0]][key[1]]=u["fields"]
    if seen!=set(expected) or len(seen)>800:raise ValueError("Incomplete or oversized plan")
    return desired,len(seen)
def execute(plan,initial,read_again,commit):
    desired,count=verify_plan(plan,initial)
    # Re-read full bounded scope immediately before the first production write.
    compare_backed_up(initial,read_again())
    done=0
    for batch in plan["batches"]:
        # All writes in each batch are atomically create-only. Never retry
        # automatically after an uncertain response or overwrite a collision.
        commit(batch)
        done+=len(batch)
        print("V47 HISTORICAL CREATED:",done,"/",count,flush=True)
    final=read_again()
    for c in COLLECTIONS:
        if canonical(final[SOURCE,c])!=canonical(initial[SOURCE,c]):raise ValueError("Source changed during copy; fresh reconciliation required")
        if canonical(final[TARGET,c])!=canonical(desired[c]):raise ValueError("Target final exact parity differs")
    return {"created":count,"exact_final_scoped_parity":True,"v46_writes":0,"official_marks_writes":0}
def self_test():
    rows={(p,c):{} for p in (SOURCE,TARGET) for c in COLLECTIONS}
    rows[SOURCE,"attendance"]["a"]={"value":{"integerValue":"0"}}
    rows[SOURCE,"cdc_observations"]["b"]={"value":{"integerValue":"3"}}
    rows[TARGET,"attendance"]["keep"]={"schoolId":typed_school(),"value":{"integerValue":"1"}}
    prefix=r.dry.root(TARGET)+"schools/"+SCHOOL+"/"
    plan={"batches":[[{"update":{"name":prefix+c+"/"+i,"fields":{**f,"schoolId":typed_school()}},"currentDocument":{"exists":False}}] for c in COLLECTIONS for i,f in rows[SOURCE,c].items()]}
    current=deepcopy(rows)
    def commit(batch):
        for w in batch:
            c,i=w["update"]["name"][len(prefix):].split("/")
            if i in current[TARGET,c]:raise ValueError("Collision")
            current[TARGET,c][i]=w["update"]["fields"]
    assert execute(plan,rows,lambda:deepcopy(current),commit)["created"]==2
    assert current[TARGET,"attendance"]["keep"]==rows[TARGET,"attendance"]["keep"]
    bad=deepcopy(plan);bad["batches"][0][0]["update"]["name"]=prefix+"marks/illegal"
    for candidate in (bad,{"batches":[]},plan):
        try:
            if candidate is plan:execute(candidate,rows,lambda:deepcopy(current),commit)
            else:verify_plan(candidate,rows)
        except ValueError:pass
        else:raise AssertionError("Unsafe plan accepted")
    print("PASS create-only migration scope, exact backed-up data, stale snapshot and target-only preservation")
def main():
    if sys.argv[1:]==["--self-test"]:self_test();return
    if os.environ.get("CI") or os.environ.get("GITHUB_ACTIONS") or os.environ.get("FIRESTORE_EMULATOR_HOST") or os.environ.get("FIREBASE_AUTH_EMULATOR_HOST"):raise ValueError("Private local operator only")
    if len(sys.argv)!=4 or sys.argv[3] not in ("--review","--apply"):raise ValueError("Specify private backup, digest and mode")
    path=Path(sys.argv[1]).expanduser()
    if path.is_symlink() or not path.is_file() or path.stat().st_mode&0o077 or path.stat().st_size>97*1024*1024:raise ValueError("Private file required")
    digest=hashlib.sha256(path.read_bytes()).hexdigest()
    if digest!=sys.argv[2]:raise ValueError("Backup digest mismatch")
    warnings.simplefilter("error",getpass.GetPassWarning)
    data=r.dry.open_backup(path,getpass.getpass("Private backup passphrase: "))
    saved=rows_from_backup(data)
    token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
    stamp,school,students,live=read_live(token)
    compare_backed_up(saved,live)
    plan=private_plan(stamp,school,students,live,digest)
    _,count=verify_plan(plan,live)
    print("SCOPED MIGRATION REVIEW:",json.dumps({"count":count,"summary":plan["summary"],"reviewDigest":plan["reviewDigest"],"batches":len(plan["batches"]),"publication_authorized":False},sort_keys=True))
    if sys.argv[3]=="--review" or not count:print("ZERO LIVE WRITES");return
    # Operator explicitly confirms current observed quota and exclusive V47
    # maintenance window. V46 remains readable, never written by this script.
    if input("Confirm restored backup, current quota, no concurrent V47 attendance/CDC edits; type MIGRATE "+str(count)+": ").strip()!="MIGRATE "+str(count):raise ValueError("Operator confirmation missing")
    last_commit_time=None
    def reread():
        _,fresh_school,fresh_students,fresh=read_live(token,last_commit_time)
        if canonical(fresh_school)!=canonical(school) or canonical(fresh_students)!=canonical(students):raise ValueError("School or student inventory changed")
        return fresh
    import requests
    def commit(batch):
        nonlocal last_commit_time
        response=requests.post("https://firestore.googleapis.com/v1/"+r.dry.root(TARGET)[:-1]+":commit",
          json={"writes":batch},headers={"Authorization":"Bearer "+token,"x-goog-user-project":TARGET},timeout=(10,60),allow_redirects=False)
        if response.status_code!=200:raise ValueError("Commit HTTP "+str(response.status_code))
        result=response.json()
        stamp=result.get("commitTime")
        if len(result.get("writeResults",[]))!=len(batch) or not isinstance(stamp,str):raise ValueError("Commit outcome uncertain")
        # Firestore server commit timestamp includes the last batch in the
        # final consistent read, unlike the initial deliberately lagged time.
        last_commit_time=stamp
    print("HISTORICAL MIGRATION RESULT:",json.dumps(execute(plan,live,reread,commit),sort_keys=True))
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        # No private content or response body is ever printed.
        msg=str(e)
        safe={"Scoped records changed since backup; obtain fresh backup before migration","Source changed during copy; fresh reconciliation required","Target final exact parity differs","Validated planner refused snapshot","Operator confirmation missing","Backup digest mismatch","School or student inventory changed"}
        print("MIGRATION STOPPED:",type(e).__name__,msg if msg in safe else "",file=sys.stderr)
        print("Do not retry uncertain writes; recheck exact target and source before any new plan.",file=sys.stderr)
        sys.exit(1)
