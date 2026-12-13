"""Owner-local exact source teacher duty restoration, no Auth or source writes.
Only current missing/inactive teacher memberships and their exact duties.
Conflicts, sections, unsupported roles, claims, and unmatched subjects held.
"""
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
def plan(x):
    src={u["localId"]:u for u in x["sourceAuth"]}
    dst={u["localId"]:u for u in x["targetAuth"]}
    emails={u["email"].casefold():u["localId"] for u in dst.values()}
    req(len(src)==len(x["sourceAuth"]) and len(dst)==len(x["targetAuth"]) and len(emails)==len(dst),"Ambiguous auth")
    members=x["members"];duties=x["duties"];supers=set(x["supers"])
    admins={uid for uid,d in members.items() if val(d["fields"],"role")=="school_admin" and val(d["fields"],"active") is True}
    req(bool(admins),"Missing active school admin")
    catalog={}
    for ident,d in x["subjects"].items():
        f=d["fields"];req(val(f,"schoolId")==SID,"Foreign subject")
        if val(f,"active") is not True:continue
        k=(cls(val(f,"class")),key(val(f,"name")))
        req(k not in catalog,"Ambiguous subject catalogue")
        catalog[k]=ident
    byuid={}
    for ident,d in duties.items():
        f=d["fields"];uid=val(f,"uid")
        req(isinstance(uid,str) and val(f,"schoolId")==SID and ident==":".join([SID,uid,str(val(f,"classId")),str(val(f,"subjectId"))]),"Invalid existing duty")
        byuid.setdefault(uid,{})[ident]=d
    writes=[];counts=Counter();held=Counter()
    for uid,d in x["roles"].items():
        f=d["fields"]
        if val(f,"active") is not True:continue
        kinds={v.get("stringValue") for v in arr(f,"roles")}
        if not kinds or not kinds<={"class_teacher","subject_teacher"}:continue
        m=members.get(uid)
        if m and val(m["fields"],"active") is True:continue
        if val(f,"uid")!=uid or uid in supers or uid in admins or not re.fullmatch(r"[A-Za-z0-9_-]{6,128}",uid):held["identity or privilege"]+=1;continue
        u,v=src.get(uid),dst.get(uid)
        if not u or not v or not u.get("email") or u.get("email")!=v.get("email") or emails.get(u["email"].casefold())!=uid or u.get("disabled") or v.get("disabled"):
            held["missing or conflicting identity"]+=1;continue
        if json.loads(u.get("customAttributes") or "{}") or json.loads(v.get("customAttributes") or "{}"):
            held["custom claims"]+=1;continue
        if val(f,"schoolId") not in (None,"",SID):held["source school scope"]+=1;continue
        expected={}
        try:
            def add(c,sub):
                ident=":".join((SID,uid,c,sub))
                expected[ident]={"schoolId":s(SID),"uid":s(uid),"classId":s(c),"subjectId":s(sub),"active":b(True)}
            if "class_teacher" in kinds:
                for row in arr(f,"classTeacherClasses"):
                    z=row.get("mapValue",{}).get("fields",{})
                    req(not str(val(z,"section") or "").strip(),"section")
                    add(cls(val(z,"className")),"attendance")
            if "subject_teacher" in kinds:
                for row in arr(f,"subjectAssignments"):
                    z=row.get("mapValue",{}).get("fields",{})
                    req(not str(val(z,"section") or "").strip(),"section")
                    c=cls(val(z,"className"));sub=catalog.get((c,key(val(z,"subject"))))
                    req(bool(sub),"unmatched subject");add(c,sub)
            req(bool(expected),"no duties")
        except ValueError:
            held["unmatched, section-specific or empty duties"]+=1;continue
        existing=byuid.get(uid,{})
        mf={"schoolId":s(SID),"uid":s(uid),"role":s("teacher"),"active":b(True)}
        def match(d,f):
            old=d["fields"]
            return type(val(old,"active")) is bool and {k:v for k,v in old.items() if k!="active"}=={k:v for k,v in f.items() if k!="active"}
        if (m and not match(m,mf)) or set(existing)-set(expected) or any(not match(z,expected[i]) for i,z in existing.items()):
            held["existing membership or duty conflict"]+=1;continue
        if m and set(existing)!=set(expected):
            held["inactive membership with incomplete staged duties"]+=1;continue
        if not m and existing:
            held["missing membership with existing duties"]+=1;continue
        def write(path,f,d):
            if d is None:
                writes.append({"update":{"name":path,"fields":f},"currentDocument":{"exists":False}})
                return "created"
            if val(d["fields"],"active") is False:
                writes.append({"update":{"name":path,"fields":{"active":b(True)}},"updateMask":{"fieldPaths":["active"]},"currentDocument":{"updateTime":d["updateTime"]}})
                return "activated"
            return "unchanged"
        counts["teachers"]+=1
        counts["members_"+write(BASE+"/members/"+uid,mf,m)]+=1
        for i,z in expected.items():
            counts["duties_"+write(BASE+"/teacher_assignments/"+i,z,existing.get(i))]+=1
    return sorted(writes,key=lambda w:w["update"]["name"]),dict(counts),dict(held)
def selftest():
    uid="teacher1";u={"localId":uid,"email":"t@example.test"}
    doc=lambda f:{"fields":f,"updateTime":"test"}
    f={"uid":s(uid),"active":b(True),"roles":{"arrayValue":{"values":[s("subject_teacher")]}},"subjectAssignments":{"arrayValue":{"values":[{"mapValue":{"fields":{"className":s("6"),"subject":s("Math")}}}]}}}
    x={"sourceAuth":[u],"targetAuth":[u],"roles":{uid:doc(f)},"members":{"admin":doc({"role":s("school_admin"),"active":b(True)})},"duties":{},"supers":{},"subjects":{"math":doc({"schoolId":s(SID),"class":s("6"),"name":s("Math"),"active":b(True)})}}
    w,c,h=plan(x);assert len(w)==2 and c["teachers"]==1 and all(z["currentDocument"]=={"exists":False} for z in w)
    assert not plan({**x,"subjects":{}})[0]
    assert not plan({**x,"supers":{uid:{}}})[0]
    assert not plan({**x,"targetAuth":[{**u,"customAttributes":'{"admin":true}'}]})[0]
    m=doc({"uid":s(uid),"schoolId":s(SID),"role":s("teacher"),"active":b(False)})
    assert not plan({**x,"members":{**x["members"],uid:m}})[0]
    duty=doc({"uid":s(uid),"schoolId":s(SID),"classId":s("6"),"subjectId":s("math"),"active":b(False)})
    w,c,h=plan({**x,"members":{**x["members"],uid:m},"duties":{SID+":"+uid+":6:math":duty}})
    assert len(w)==2 and all(z["updateMask"]=={"fieldPaths":["active"]} for z in w)
    print("PASS synthetic exact subject, create-only, inactive activation, claim, missing-duty and super-admin guards")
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
    def snapshot():
        p=docs(S,"school_settings")
        req(sum(str(val(d["fields"],"iemisCode"))==SID for d in p.values())==1,"Source school scope")
        school=call(T,fs(T,"schools/"+SID))["fields"]
        req(val(school,"id")==SID and val(school,"active") is True,"Target school scope")
        return {"sourceAuth":auth(S),"targetAuth":auth(T),"school":school,"roles":docs(S,"user_roles"),"members":docs(T,"schools/"+SID+"/members"),"duties":docs(T,"schools/"+SID+"/teacher_assignments"),"subjects":docs(T,"schools/"+SID+"/subjects"),"supers":docs(T,"v47_super_admins"),"rules":rules()}
    x=snapshot();w,c,h=plan(x)
    req(len(x["sourceAuth"])==21 and len(x["targetAuth"])==21,"Auth count drift")
    req(c.get("teachers",0)<=4 and len(w)<=100,"Unexpected scope")
    print("EXACT TEACHER ROLE REVIEW:",json.dumps(c,sort_keys=True),"HELD:",json.dumps(h,sort_keys=True),"WRITES:",len(w))
    if not w or sys.argv[1:]==["--review"]:
        print("ZERO LIVE WRITES");return
    pw=getpass.getpass("Private backup passphrase (16+ characters): ")
    req(len(pw)>=16 and pw==getpass.getpass("Repeat private passphrase: "),"Passphrase mismatch")
    folder=Path.home()/"smss-migration";folder.mkdir(mode=0o700,exist_ok=True)
    req(not folder.is_symlink() and folder.is_dir() and not folder.stat().st_mode&0o077,"Private folder required")
    path=folder/("teacher-duty-repair-"+datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")+".enc")
    sealed=backup.seal_backup(x,pw)
    with open(path,"xb",opener=lambda p,f:os.open(p,f,0o600)) as f:
        f.write(sealed);f.flush();os.fsync(f.fileno())
    print("PRIVATE BACKUP VERIFIED:",backup.verify_written_backup(path,x,pw));del pw
    req(input("Confirm school-approved exact duties, quota and no concurrent role edits; type RESTORE VERIFIED TEACHER ROLES: ").strip()=="RESTORE VERIFIED TEACHER ROLES","Not confirmed")
    req(snapshot()==x,"Inventory drift; zero writes")
    j=call(T,FS+ROOT+":commit",body={"writes":w})
    req(len(j.get("writeResults",[]))==len(w),"Commit response uncertain")
    y=snapshot()
    for z in w:
        path=z["update"]["name"];ident=path.rsplit("/",1)[1];coll="members" if "/members/" in path else "duties"
        f=z["update"]["fields"]
        actual=y[coll][ident]["fields"]
        req(all(actual.get(k)==v for k,v in f.items()),"Readback mismatch")
    req(y["sourceAuth"]==x["sourceAuth"] and y["targetAuth"]==x["targetAuth"] and y["roles"]==x["roles"] and y["supers"]==x["supers"],"Identity or source drift")
    print("TEACHER ROLE RESTORE RESULT:",json.dumps(c,sort_keys=True),"HELD:",json.dumps(h,sort_keys=True),"V46/ AUTH/ MARKS WRITES: ZERO")
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        safe={"Passphrase mismatch","Live rules mismatch","Auth count drift","Inventory drift; zero writes","Private folder required","Not confirmed","Unexpected scope"}
        print("TEACHER ROLE RESTORE STOPPED:",str(e) if str(e) in safe else "scope, access or verification guard. If confirmed, inspect before retry.",file=sys.stderr);sys.exit(1)
