"""Owner-local restore of five exact duties for two previously reviewed inactive teachers. No source or Auth writes. Explicit partial restoration; three unmatched or section duties held."""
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
    # Only the two already-staged, inactive teachers with the previously
    # reviewed duty patterns. Never widen section-specific assignments.
    src={u["localId"]:u for u in x["sourceAuth"]}
    dst={u["localId"]:u for u in x["targetAuth"]}
    emails={u["email"].casefold():u["localId"] for u in dst.values()}
    req(len(src)==len(x["sourceAuth"]) and len(dst)==len(x["targetAuth"]) and len(emails)==len(dst),"Ambiguous auth")
    members=x["members"];duties=x["duties"];supers=set(x["supers"])
    req(any(val(d["fields"],"role")=="school_admin" and val(d["fields"],"active") is True for d in members.values()),"Missing active school admin")
    catalog={}
    for ident,d in x["subjects"].items():
        f=d["fields"];req(val(f,"schoolId")==SID,"Foreign subject")
        if val(f,"active") is not True:continue
        k=(cls(val(f,"class")),key(val(f,"name")))
        req(k not in catalog and re.fullmatch(r"[A-Za-z0-9_-]{1,128}",ident),"Ambiguous subject catalogue")
        catalog[k]=ident
    byuid={}
    for ident,d in duties.items():
        f=d["fields"];uid=val(f,"uid")
        req(isinstance(uid,str) and val(f,"schoolId")==SID and ident==":".join([SID,uid,str(val(f,"classId")),str(val(f,"subjectId"))]),"Invalid existing duty")
        byuid.setdefault(uid,{})[ident]=d
    wanted=[
      (frozenset({("6",key("Mathematics"))}),frozenset({("5",key("Social"),True)})),
      (frozenset({("4","attendance"),("2",key("Hamro Serofero")),("3",key("Hamro Serofero")),("3",key("Hamro Dhunibeshi"))}),frozenset({("4",key("Social Studies and Human Values Education"),False),("5",key("Social Studies and Human Values Education"),False)}))
    ]
    writes=[];counts=Counter();held=Counter();seen=set()
    inactive={u for u,m in members.items() if val(m["fields"],"role")=="teacher" and val(m["fields"],"active") is False}
    req(len(inactive)==2,"Expected exactly two inactive teacher memberships")
    for uid in sorted(inactive):
        req(uid in x["roles"] and uid not in supers and re.fullmatch(r"[A-Za-z0-9_-]{6,128}",uid),"Teacher identity scope")
        f=x["roles"][uid]["fields"];m=members[uid]
        req(val(f,"uid")==uid and val(f,"active") is True and val(f,"schoolId") in (None,"",SID),"Source role scope")
        kinds={z.get("stringValue") for z in arr(f,"roles")}
        req(bool(kinds) and kinds<={"class_teacher","subject_teacher"},"Unsupported role")
        u,v=src.get(uid),dst.get(uid)
        req(u and v and u.get("email") and u.get("email")==v.get("email") and emails.get(u["email"].casefold())==uid and not u.get("disabled") and not v.get("disabled"),"Identity conflict")
        req(not json.loads(u.get("customAttributes") or "{}") and not json.loads(v.get("customAttributes") or "{}"),"Custom claims")
        expected={};safe=set();blocked=set()
        def add(c,label,section,attendance=False):
            k="attendance" if attendance else key(label)
            sub="attendance" if attendance else catalog.get((c,k))
            if section or not sub:
                blocked.add((c,k,section));return
            safe.add((c,k))
            ident=":".join((SID,uid,c,sub))
            expected[ident]={"schoolId":s(SID),"uid":s(uid),"classId":s(c),"subjectId":s(sub),"active":b(True)}
        for field,role in (("classTeacherClasses","class_teacher"),("subjectAssignments","subject_teacher")):
            rows=arr(f,field)
            req(role in kinds or not rows,"Unexpected role duties")
            for row in rows:
                z=row.get("mapValue",{}).get("fields",{})
                add(cls(val(z,"className")),val(z,"subject"),bool(str(val(z,"section") or "").strip()),field=="classTeacherClasses")
        sig=(frozenset(safe),frozenset(blocked))
        req(sig in wanted and sig not in seen,"Reviewed duty pattern changed");seen.add(sig)
        mf={"schoolId":s(SID),"uid":s(uid),"role":s("teacher"),"active":b(True)}
        req(m["fields"]=={**mf,"active":b(False)},"Membership fields changed")
        existing=byuid.get(uid,{})
        for ident,d in existing.items():
            # Activating the membership must not turn on an unreviewed duty.
            req(val(d["fields"],"active") is False,"Existing active duty held")
            if ident in expected:req(d["fields"]=={**expected[ident],"active":b(False)},"Staged duty conflict")
        def activate(path,d):
            writes.append({"update":{"name":path,"fields":{"active":b(True)}},"updateMask":{"fieldPaths":["active"]},"currentDocument":{"updateTime":d["updateTime"]}})
        activate(BASE+"/members/"+uid,m);counts["members_activated"]+=1
        for ident,z in expected.items():
            if ident in existing:
                activate(BASE+"/teacher_assignments/"+ident,existing[ident]);counts["duties_activated"]+=1
            else:
                writes.append({"update":{"name":BASE+"/teacher_assignments/"+ident,"fields":z},"currentDocument":{"exists":False}});counts["duties_created"]+=1
        counts["teachers"]+=1;held["unmatched_or_section_duties"]+=len(blocked)
    req(len(seen)==2 and counts["teachers"]==2 and len(writes)==7 and held["unmatched_or_section_duties"]==3,"Unexpected partial scope")
    return sorted(writes,key=lambda w:w["update"]["name"]),dict(counts),dict(held)
def selftest():
    doc=lambda f:{"fields":f,"updateTime":"test"}
    def row(c,n=None,sec=""):
        fields={"className":s(c),"section":s(sec)}
        if n is not None:fields["subject"]=s(n)
        return {"mapValue":{"fields":fields}}
    def ar(rows):return {"arrayValue":{"values":rows}}
    def role(u,k,subjects,classes):
        return doc({"uid":s(u),"active":b(True),"roles":ar([s(z) for z in k]),"subjectAssignments":ar(subjects),"classTeacherClasses":ar(classes)})
    ids=["teacher1","teacher2"];users=[{"localId":u,"email":u+"@example.test"} for u in ids]
    x={"sourceAuth":users,"targetAuth":users,"roles":{
      ids[0]:role(ids[0],["subject_teacher"],[row("5","Social","A"),row("6","Mathematics")],[]),
      ids[1]:role(ids[1],["class_teacher","subject_teacher"],[row("2","Hamro Serofero"),row("3","Hamro Serofero"),row("3","Hamro Dhunibeshi"),row("4","Social Studies and Human Values Education"),row("5","Social Studies and Human Values Education")],[row("4")])},
      "members":{**{u:doc({"uid":s(u),"schoolId":s(SID),"role":s("teacher"),"active":b(False)}) for u in ids},"admin":doc({"role":s("school_admin"),"active":b(True)})},"duties":{},"supers":{},"subjects":{}}
    for i,(c,n) in enumerate([("6","Mathematics"),("2","Hamro Serofero"),("3","Hamro Serofero"),("3","Hamro Dhunibeshi")]):
        x["subjects"]["s"+str(i)]=doc({"schoolId":s(SID),"class":s(c),"name":s(n),"active":b(True)})
    w,c,h=plan(x);assert len(w)==7 and c["duties_created"]==5 and h["unmatched_or_section_duties"]==3
    import copy
    for change in ("supers","extra_role","active_duty","claim","email"):
        y=copy.deepcopy(x)
        if change=="supers":y["supers"][ids[0]]={}
        elif change=="extra_role":y["roles"][ids[0]]["fields"]["subjectAssignments"]["arrayValue"]["values"].append(row("4","Other"))
        elif change=="active_duty":y["duties"][SID+":"+ids[0]+":6:s0"]=doc({"uid":s(ids[0]),"schoolId":s(SID),"classId":s("6"),"subjectId":s("s0"),"active":b(True)})
        elif change=="claim":y["targetAuth"][0]["customAttributes"]='{"admin":true}'
        elif change=="email":y["targetAuth"]=copy.deepcopy(users);y["targetAuth"][0]["email"]="other@example.test"
        try:plan(y)
        except ValueError:pass
        else:raise AssertionError("partial guard "+change)
    print("PASS exact five duties, no section expansion, identity, claims, existing active duties and drift guards")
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
    req(c.get("teachers")==2 and len(w)==7,"Unexpected scope")
    print("PARTIAL TEACHER ROLE REVIEW:",json.dumps(c,sort_keys=True),"HELD:",json.dumps(h,sort_keys=True),"WRITES:",len(w))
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
    path=folder/("teacher-duty-repair-"+datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-%f")+".enc")
    sealed=backup.seal_backup(x,pw)
    with open(path,"xb",opener=lambda p,f:os.open(p,f,0o600)) as f:
        f.write(sealed);f.flush();os.fsync(f.fileno())
    print("PRIVATE BACKUP VERIFIED:",backup.verify_written_backup(path,x,pw));del pw
    req(input("Confirm partial roles only (3 duties remain held), sufficient quota and no concurrent role edits; type RESTORE FIVE EXACT TEACHER DUTIES: ").strip()=="RESTORE FIVE EXACT TEACHER DUTIES","Not confirmed")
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
    for coll in ("members","duties"):
        changed={z["update"]["name"].rsplit("/",1)[1] for z in w if ("/members/" in z["update"]["name"])==(coll=="members")}
        req({i:d for i,d in y[coll].items() if i not in changed}=={i:d for i,d in x[coll].items() if i not in changed},"Unrelated duty drift")
    req(y["school"]==x["school"] and y["subjects"]==x["subjects"] and y["rules"]==x["rules"],"School or catalogue drift")
    print("PARTIAL TEACHER ROLE RESTORE RESULT:",json.dumps(c,sort_keys=True),"HELD:",json.dumps(h,sort_keys=True),"V46/ AUTH/ MARKS WRITES: ZERO")
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        safe={"Passphrase mismatch","Live rules mismatch","Auth count drift","Inventory drift; zero writes","Private folder required","Not confirmed","Unexpected scope"}
        print("TEACHER ROLE RESTORE STOPPED:",str(e) if str(e) in safe else "scope, access or verification guard. If confirmed, inspect before retry.",file=sys.stderr);sys.exit(1)
