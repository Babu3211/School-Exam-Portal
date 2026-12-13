"""Owner-local recovery of exactly two missing V47 teacher Auth identities.
No membership, assignment, Firestore, source, billing, or privilege writes.
Never print passwords, hashes, tokens, emails, UIDs, or raw API responses.
"""
import os, sys, json, getpass, warnings, subprocess, importlib.util
from pathlib import Path
from datetime import datetime, timezone
import requests
HERE=Path(__file__).resolve().parent
def load(name, file):
    s=importlib.util.spec_from_file_location(name,HERE/file)
    m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
a=load("auth","cloud-shell-import-auth.py")
backup=load("backup","cloud-shell-encrypted-backup.py")
S,T,SID=a.SOURCE,a.TARGET,a.SID
def require(ok, msg):
    if not ok: raise ValueError(msg)
def val(d,k):
    return next(iter(d.get(k,{}).values()),None)
def plan(s,t,roles,members,supers):
    si,se=a.index(s);ti,te=a.index(t)
    out=[]
    for uid,r in roles.items():
        if val(r,"active") is not True or val(r,"uid")!=uid:continue
        kinds={x.get("stringValue") for x in (val(r,"roles") or {}).get("values",[])}
        if not kinds or not kinds<={"class_teacher","subject_teacher"}:continue
        u=si.get(uid)
        if not u or u.get("disabled") or uid in ti or uid in supers or u["email"].casefold() in te:continue
        require(uid not in members,"Existing membership needs separate review")
        out.append(a.payload(u))
    return sorted(out,key=lambda u:u["localId"])
def self_test():
    def u(i):return {"localId":i,"email":i+"@example.test","passwordHash":"A"*44,"salt":"YQ==","providerUserInfo":[{"providerId":"password"}]}
    def r(i):return {"uid":{"stringValue":i},"active":{"booleanValue":True},"roles":{"arrayValue":{"values":[{"stringValue":"subject_teacher"}]}}}
    ss=[u("a"),u("b"),u("c"),u("d")]
    tt=[{**u("different"),"email":"c@example.test"},u("d")]
    rr={i:r(i) for i in "abcd"}
    assert [v["localId"] for v in plan(ss,tt,rr,{},set())]==["a","b"]
    assert [v["localId"] for v in plan(ss,tt,rr,{},{"b"})]==["a"]
    try:plan(ss,tt,rr,{"a":{}},set())
    except ValueError:pass
    else:raise AssertionError("membership guard")
    print("PASS synthetic two-account, collision, existing UID, privileged and membership guards")
def main():
    if sys.argv[1:]==["--self-test"]:self_test();return
    require(sys.argv[1:]==["--apply"] and sys.stdin.isatty() and not any(os.environ.get(k) for k in ("CI","GITHUB_ACTIONS","FIRESTORE_EMULATOR_HOST","FIREBASE_AUTH_EMULATOR_HOST")),"Owner-local interactive mode required")
    os.umask(0o077);warnings.simplefilter("error",getpass.GetPassWarning)
    token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
    session=requests.Session()
    def call(p,url,params=None,body=None):
        require(p in (S,T) and (body is None or (p==T and url=="https://identitytoolkit.googleapis.com/v1/projects/"+T+"/accounts:batchCreate")),"Project or write scope")
        resp=session.request("GET" if body is None else "POST",url,params=params,json=body,headers={"Authorization":"Bearer "+token,"x-goog-user-project":p},timeout=(10,90),allow_redirects=False)
        require(resp.status_code==200,"API refused; inspect before retry")
        return resp.json()
    def users(p):
        j=call(p,"https://identitytoolkit.googleapis.com/v1/projects/"+p+"/accounts:batchGet",{"maxResults":100})
        require(not j.get("nextPageToken") and len(j.get("users",[]))<=100,"Auth cap")
        return sorted(j.get("users",[]),key=lambda u:u["localId"])
    def fs(p,path):
        return "https://firestore.googleapis.com/v1/projects/"+p+"/databases/(default)/documents/"+path
    def docs(p,path):
        j=call(p,fs(p,path),{"pageSize":100})
        require(not j.get("nextPageToken") and len(j.get("documents",[]))<=100,"Firestore cap")
        return {d["name"].split("/")[-1]:d.get("fields",{}) for d in j.get("documents",[])}
    def config(p):
        return call(p,"https://identitytoolkit.googleapis.com/admin/v2/projects/"+p+"/config").get("signIn",{})
    def snapshot():
        ss,tt=users(S),users(T)
        sc,tc=config(S),config(T)
        hc=a.config(sc.get("hashConfig") or sc.get("email",{}).get("hashConfig") or {})
        require(tc.get("email",{}).get("enabled") is True,"Target password provider disabled")
        profiles=docs(S,"school_settings")
        school=call(T,fs(T,"schools/"+SID)).get("fields",{})
        require(sum(str(val(p,"iemisCode"))==SID for p in profiles.values())==1 and val(school,"id")==SID and val(school,"active") is True,"School scope")
        return {"source":ss,"target":tt,"sourceHashConfig":hc,"targetHashConfig":tc.get("hashConfig") or tc.get("email",{}).get("hashConfig") or {},"roles":docs(S,"user_roles"),"members":docs(T,"schools/"+SID+"/members"),"supers":docs(T,"v47_super_admins"),"school":school}
    snap=snapshot()
    require(len(snap["source"])==21 and len(snap["target"])==19,"Account inventory changed")
    new=plan(snap["source"],snap["target"],snap["roles"],snap["members"],set(snap["supers"]))
    require(len(new)==2,"Exact two-teacher scope changed")
    print("AUTH RECOVERY REVIEW: source 21, target 19, eligible create-only teachers 2; no roles or claims; all collisions held")
    pw=getpass.getpass("Private backup passphrase (16+ characters): ")
    require(len(pw)>=16 and pw==getpass.getpass("Repeat private passphrase: "),"Passphrase mismatch")
    folder=Path.home()/"smss-migration";folder.mkdir(mode=0o700,exist_ok=True)
    require(not folder.is_symlink() and folder.is_dir() and not folder.stat().st_mode&0o077,"Private backup directory required")
    path=folder/("teacher-auth-recovery-"+datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")+".enc")
    sealed=backup.seal_backup(snap,pw)
    with open(path,"xb",opener=lambda p,f:os.open(p,f,0o600)) as f:
        f.write(sealed);f.flush();os.fsync(f.fileno())
    print("PRIVATE BACKUP VERIFIED:",backup.verify_written_backup(path,snap,pw));del pw
    require(input("Confirm owner-approved identity recovery and no concurrent Auth/role edits; type IMPORT TWO TEACHER AUTH: ").strip()=="IMPORT TWO TEACHER AUTH","Not confirmed")
    fresh=snapshot()
    def comparable(x):
        return {**x,"source":[{k:v for k,v in u.items() if k not in ("lastLoginAt","lastRefreshAt")} for u in x["source"]],"target":[{k:v for k,v in u.items() if k not in ("lastLoginAt","lastRefreshAt")} for u in x["target"]]}
    require(comparable(fresh)==comparable(snap),"Inventory changed; no writes")
    body=dict(snap["sourceHashConfig"],users=new,sanityCheck=True,allowOverwrite=False)
    result=call(T,"https://identitytoolkit.googleapis.com/v1/projects/"+T+"/accounts:batchCreate",body=body)
    require(not result.get("error") and not result.get("errors"),"Import result uncertain")
    final=snapshot();old,_=a.index(snap["target"]);after,_=a.index(final["target"])
    require(set(after)==set(old)|{u["localId"] for u in new},"Unexpected account result")
    require(all(a.stable(after[k])==a.stable(v) for k,v in old.items()),"Existing identity drift")
    require(all(after[u["localId"]]["email"]==u["email"] and not after[u["localId"]].get("disabled") and bool(after[u["localId"]].get("emailVerified"))==u["emailVerified"] and not a.claims(after[u["localId"]]) for u in new),"New identity verification failed")
    require(final["members"]==snap["members"] and final["roles"]==snap["roles"] and final["supers"]==snap["supers"],"Role inventory drift")
    print("AUTH RECOVERY RESULT: created=2, targetTotal=21, existingIdentitiesPreserved=19, roleWrites=0, sourceWrites=0. Real password sign-in and duty review remain separate.")
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt):
        print("AUTH RECOVERY STOPPED: scope, access, or verification guard. If confirmation was entered, do not retry until inventory is checked.",file=sys.stderr)
        sys.exit(1)
