"""Owner-local school access removal only. No global Auth deletion, school staff deletion, historical student work, V46, billing or Settings writes. Stop if a handover is required."""
import os,sys,json,re,hashlib,getpass,warnings,subprocess,importlib.util
from pathlib import Path
from datetime import datetime,timezone
from collections import Counter
import requests
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("backup",HERE/"cloud-shell-encrypted-backup.py")
backup=importlib.util.module_from_spec(spec);spec.loader.exec_module(backup)
S,T,SID="exam-portal-smss-95016","smss-exam-portal-v47","300160003"
ROOT="projects/"+T+"/databases/(default)/documents"
BASE=ROOT+"/schools/"+SID
FS="https://firestore.googleapis.com/v1/"
def req(ok,msg):
    if not ok:raise ValueError(msg)
def val(f,k):
    v=f.get(k,{})
    return next(iter(v.values()),None)
def s(v):return {"stringValue":v}
def b(v):return {"booleanValue":v}
def arr(f,k):
    v=f.get(k,{}).get("arrayValue",{}).get("values",[])
    req(isinstance(v,list),"Invalid role array")
    return v
def cls(v):
    req(not isinstance(v,bool) and v is not None,"Invalid class")
    t=str(v).strip().translate(str.maketrans("०१२३४५६७८९","0123456789"))
    if t.upper() in ("ECD","LKG","UKG"):return t.upper()
    if t.upper()=="EARLY CHILDHOOD DEVELOPMENT":return "ECD"
    m=re.fullmatch(r"(?:(?:class|कक्षा)\s*)?([1-9]|1[012])",t,re.I)
    req(m is not None,"Invalid class")
    return m.group(1)
def key(v):
    req(isinstance(v,str) and bool(v.strip()),"Invalid subject")
    v=" ".join(v.strip().lower().split())
    return "हाम्रो धुनिबेँशी" if v in ("स्थानीय","स्थानीय विषय","local","local subject","हाम्रो धुनिबेँशी","hamro dhunibeshi","hamro dhunibesi") else v
def norm(x):
    return " ".join(str(x or "").split()).casefold()
def plan(x,names):
    req(len(names)==2 and len(set(map(norm,names)))==2 and all(norm(n) for n in names),"Two distinct names required")
    src={u["localId"]:u for u in x["sourceAuth"]}
    dst={u["localId"]:u for u in x["targetAuth"]}
    req(len(src)==len(x["sourceAuth"]) and len(dst)==len(x["targetAuth"]),"Duplicate Auth identity")
    req(any(val(d["fields"],"role")=="school_admin" and val(d["fields"],"active") is True for d in x["members"].values()),"Active admin required")
    writes=[];counts=Counter();uids=set()
    for name in names:
        hits=[(uid,d["fields"]) for uid,d in x["roles"].items() if norm(val(d["fields"],"displayName"))==norm(name)]
        req(len(hits)==1,"Name missing or ambiguous; no deletes")
        uid,f=hits[0]
        req(uid not in uids and re.fullmatch(r"[A-Za-z0-9_-]{6,128}",uid) and val(f,"uid")==uid and val(f,"schoolId") in (None,"",SID),"Source identity scope")
        uids.add(uid)
        kinds={z.get("stringValue") for z in arr(f,"roles")}
        req(bool(kinds) and kinds<={"class_teacher","subject_teacher","viewer"},"Protected source role")
        req(uid not in x["supers"],"Protected administrator")
        u,v=src.get(uid),dst.get(uid)
        req(u and v and u.get("email") and u.get("email")==v.get("email") and sum(norm(z.get("email"))==norm(u["email"]) for z in dst.values())==1,"Auth identity mismatch")
        req(not json.loads(u.get("customAttributes") or "{}") and not json.loads(v.get("customAttributes") or "{}"),"Protected custom claims")
        m=x["members"].get(uid)
        req(m and m["fields"] in [{"schoolId":s(SID),"uid":s(uid),"role":s(role),"active":b(active)} for role in ("teacher","viewer") for active in (True,False)],"Protected or missing target membership")
        req(not x["handover"].get(uid),"Historical drafts or finance role found; handover required")
        def delete(path,d):
            writes.append({"delete":path,"currentDocument":{"updateTime":d["updateTime"]}})
        delete(BASE+"/members/"+uid,m);counts["members_deleted"]+=1
        for ident,d in x["duties"].items():
            z=d["fields"]
            if val(z,"uid")!=uid:continue
            req(val(z,"schoolId")==SID and ident==":".join([SID,uid,str(val(z,"classId")),str(val(z,"subjectId"))]),"Duty scope")
            delete(BASE+"/teacher_assignments/"+ident,d);counts["duties_deleted"]+=1
        if uid in x["activity"]:
            d=x["activity"][uid]
            req(val(d["fields"],"uid")==uid and val(d["fields"],"schoolId")==SID,"Activity scope")
            delete(BASE+"/dashboard_activity/"+uid,d);counts["activity_deleted"]+=1
    req(counts["members_deleted"]==2 and len(writes)<=80,"Unexpected delete scope")
    return sorted(writes,key=lambda w:w["delete"]),dict(counts)
def selftest():
    ids=["teacher1","teacher2"];names=["Example One","Example Two"];users=[{"localId":u,"email":u+"@example.test"} for u in ids]
    doc=lambda f:{"fields":f,"updateTime":"test"}
    x={"sourceAuth":users,"targetAuth":users,"roles":{u:doc({"uid":s(u),"displayName":s(n),"roles":{"arrayValue":{"values":[s("subject_teacher")]}}}) for u,n in zip(ids,names)},"members":{**{u:doc({"uid":s(u),"schoolId":s(SID),"role":s("teacher"),"active":b(True)}) for u in ids},"admin":doc({"role":s("school_admin"),"active":b(True)})},"duties":{},"supers":{},"activity":{},"handover":{}}
    w,c=plan(x,names);assert len(w)==2 and c["members_deleted"]==2
    for y in ({**x,"supers":{ids[0]:{}}},{**x,"handover":{ids[0]:True}},{**x,"members":{**x["members"],ids[0]:doc({"role":s("school_admin")})}}):
        try:plan(y,names)
        except ValueError:pass
        else:raise AssertionError("Protected scope guard")
    print("PASS exact names, two membership deletions, privileged and student-work guards")
def main():
    if sys.argv[1:]==["--self-test"]:selftest();return
    req(sys.argv[1:] in (["--review"],["--apply"]) and sys.stdin.isatty() and not any(os.getenv(k) for k in ("CI","GITHUB_ACTIONS","FIRESTORE_EMULATOR_HOST","FIREBASE_AUTH_EMULATOR_HOST")),"Owner local required")
    os.umask(0o077);warnings.simplefilter("error",getpass.GetPassWarning)
    token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
    def call(p,url,params=None,body=None):
        req(p in (S,T) and (body is None or p==T and url==FS+ROOT+":commit"),"Endpoint scope")
        r=requests.request("GET" if body is None else "POST",url,params=params,json=body,headers={"Authorization":"Bearer "+token,"x-goog-user-project":p},timeout=(10,60),allow_redirects=False)
        req(r.status_code==200,"API HTTP "+str(r.status_code));return r.json()
    def fs(p,path):return FS+"projects/"+p+"/databases/(default)/documents/"+path
    def docs(p,path,cap=300):
        j=call(p,fs(p,path),{"pageSize":cap})
        rows=j.get("documents",[]);req(not j.get("nextPageToken") and len(rows)<=cap,"Inventory cap")
        out={d["name"].rsplit("/",1)[1]:{"fields":d.get("fields",{}),"updateTime":d["updateTime"]} for d in rows}
        req(len(out)==len(rows),"Duplicate document");return out
    def auth(p):
        j=call(p,"https://identitytoolkit.googleapis.com/v1/projects/"+p+"/accounts:batchGet",{"maxResults":100,"fields":"users(localId,email,disabled,customAttributes),nextPageToken"})
        req(not j.get("nextPageToken"),"Auth cap")
        return sorted(j.get("users",[]),key=lambda u:u["localId"])
    def rules():
        rb="https://firebaserules.googleapis.com/v1/"
        name=call(T,rb+"projects/"+T+"/releases/cloud.firestore")["rulesetName"]
        req(name.startswith("projects/"+T+"/rulesets/"),"Rules project")
        f=call(T,rb+name)["source"]["files"]
        req(len(f)==1 and f[0]["content"]==(HERE.parent/"firestore.rules").read_text(),"Live rules mismatch")
        return name
    names=[input("Exact teacher name 1: ").strip(),input("Exact teacher name 2: ").strip()]
    def snapshot():
        p=docs(S,"school_settings")
        req(sum(str(val(d["fields"],"iemisCode"))==SID for d in p.values())==1,"Source school scope")
        school=call(T,fs(T,"schools/"+SID))["fields"]
        req(val(school,"id")==SID and val(school,"active") is True,"Target school scope")
        roles=docs(S,"user_roles")
        members=docs(T,"schools/"+SID+"/members")
        handover={}
        candidates=[u for u,d in roles.items() if norm(val(d["fields"],"displayName")) in set(map(norm,names))]
        req(len(candidates)==2,"Names not uniquely matched")
        for uid in candidates:
            req(re.fullmatch(r"[A-Za-z0-9_-]{6,128}",uid),"Invalid UID")
            # showMissing is essential: parent docs may be absent while their descendants exist.
            has_work=False
            for rel in ("teacher_mark_drafts/"+uid+"/class_drafts","teacher_assessment_drafts/"+uid+"/classes","admin_assessment_drafts/"+uid+"/classes"):
                j=call(T,fs(T,"schools/"+SID+"/"+rel),{"pageSize":1,"showMissing":"true"})
                has_work=has_work or bool(j.get("documents") or j.get("nextPageToken"))
            # Finance roles need their own reviewed offboarding, never delete here.
            finance=docs(T,"schools/"+SID+"/accounting_members")
            handover[uid]=has_work or uid in finance
        return {"sourceAuth":auth(S),"targetAuth":auth(T),"school":school,"roles":roles,"members":members,"duties":docs(T,"schools/"+SID+"/teacher_assignments"),"activity":docs(T,"schools/"+SID+"/dashboard_activity"),"supers":docs(T,"v47_super_admins"),"handover":handover,"rules":rules()}
    x=snapshot();w,c=plan(x,names)
    print("EXACT SCHOOL ROLE DELETE REVIEW:", " / ".join(names),json.dumps(c,sort_keys=True),"DELETE COUNT:",len(w))
    if not w or sys.argv[1:]==["--review"]:
        print("ZERO LIVE WRITES");return
    for attempt in range(3):
        pw=getpass.getpass("Private backup passphrase (16+ characters): ")
        if len(pw)<16:
            print("Use at least 16 characters.");continue
        if pw!=getpass.getpass("Repeat private passphrase: "):
            print("Passphrases differ; retry.");continue
        break
    else:raise ValueError("Passphrase mismatch")
    folder=Path.home()/"smss-migration";folder.mkdir(mode=0o700,exist_ok=True)
    req(not folder.is_symlink() and folder.is_dir() and not folder.stat().st_mode&0o077,"Private folder required")
    path=folder/("teacher-role-delete-"+datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")+".enc")
    sealed=backup.seal_backup(x,pw)
    with open(path,"xb",opener=lambda p,f:os.open(p,f,0o600)) as f:
        f.write(sealed);f.flush();os.fsync(f.fileno())
    print("PRIVATE BACKUP VERIFIED:",backup.verify_written_backup(path,x,pw));del pw
    req(input("Confirm permanent school-role removal only, sufficient quota and no concurrent school-role or draft edits; type DELETE TWO VERIFIED SCHOOL ROLES: ").strip()=="DELETE TWO VERIFIED SCHOOL ROLES","Not confirmed")
    req(snapshot()==x,"Inventory drift; zero writes")
    j=call(T,FS+ROOT+":commit",body={"writes":w})
    req(len(j.get("writeResults",[]))==len(w),"Commit response uncertain")
    y=snapshot()
    for coll in ("members","duties","activity"):
        prefix={"members":"members","duties":"teacher_assignments","activity":"dashboard_activity"}[coll]
        deleted={z["delete"].rsplit("/",1)[1] for z in w if z["delete"].startswith(BASE+"/"+prefix+"/")}
        req(y[coll]=={i:d for i,d in x[coll].items() if i not in deleted},"School deletion readback drift")
    req(all(y[k]==x[k] for k in x if k not in ("members","duties","activity")),"Unrelated identity or school drift")
    print("SCHOOL ROLE DELETE RESULT:",json.dumps(c,sort_keys=True),"AUTH/ V46/ MARKS WRITES: ZERO")
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        safe={"Name missing or ambiguous; no deletes","Names not uniquely matched","Protected source role","Protected administrator","Auth identity mismatch","Protected custom claims","Protected or missing target membership","Historical drafts or finance role found; handover required","Passphrase mismatch","Live rules mismatch","Inventory drift; zero writes","Private folder required","Not confirmed","Unexpected delete scope","Two distinct names required"}
        print("SCHOOL ROLE DELETE STOPPED:",str(e) if str(e) in safe else "scope, access or verification guard; if confirmed, inspect before retry",file=sys.stderr);sys.exit(1)
