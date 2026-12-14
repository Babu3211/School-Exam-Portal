"""Owner-local actual V47 Teacher sign-in and read-only permissions check.
Uses the normal Firebase client identity, never Admin SDK/service credentials.
No academic writes, tokens, private names, account IDs or raw responses printed.
A normal sign-in updates Auth sign-in metadata. Not a Save or browser UI test.
"""
import getpass,json,math,os,re,sys,urllib.request,urllib.error,urllib.parse,warnings
PROJECT="smss-exam-portal-v47"
SCHOOL="300160003"
API_KEY="AIzaSyCqwHormyNH4Z5F8V0xJpW9rJcJeCtM0cQ" # public web app key
BASE="https://firestore.googleapis.com/v1/projects/"+PROJECT+"/databases/(default)/documents"
ID=re.compile(r"^[A-Za-z0-9_-]{1,128}$")
CLASSES={"ECD","LKG","UKG",*map(str,range(1,13))}
TERMS=("1st","2nd","3rd","final")
class Stopped(Exception):pass
def require(ok,message):
    if not ok:raise Stopped(message)
def request(url,body=None,token=None,allowed=()):
    headers={"Accept":"application/json"}
    if token:headers["Authorization"]="Bearer "+token
    if body is not None:headers["Content-Type"]="application/json"
    req=urllib.request.Request(url,data=None if body is None else json.dumps(body).encode(),headers=headers)
    try:
        with urllib.request.urlopen(req,timeout=30) as r:
            data=r.read(8_000_001)
            require(len(data)<=8_000_000,"Response size limit")
            return json.loads(data)
    except urllib.error.HTTPError as e:
        if e.code in allowed:return e.code
        raise Stopped("HTTP "+str(e.code)) from None
def val(v):
    if "stringValue" in v:return v["stringValue"]
    if "booleanValue" in v:return v["booleanValue"]
    if "integerValue" in v:return int(v["integerValue"])
    if "doubleValue" in v:return v["doubleValue"]
    if "arrayValue" in v:return [val(x) for x in v["arrayValue"].get("values",[])]
    if "mapValue" in v:return {k:val(x) for k,x in v["mapValue"].get("fields",{}).items()}
    return None
def fields(d):
    return {k:val(v) for k,v in d.get("fields",{}).items()}
def ident(x):
    return isinstance(x,str) and bool(ID.fullmatch(x))
def valid_components(d):
    items=d.get("components")
    return isinstance(items,list) and 1<=len(items)<=6 and all(isinstance(x,dict) and re.fullmatch(r"[A-Za-z][A-Za-z0-9_-]{0,63}",str(x.get("key",""))) and isinstance(x.get("name"),str) and 1<=len(x["name"])<=160 and type(x.get("fullMarks")) in (int,float) and math.isfinite(x["fullMarks"]) and 0<x["fullMarks"]<=100000 for x in items) and len({x["key"] for x in items})==len(items)
def audit(uid,token):
    root="schools/"+SCHOOL
    def get(path,mask,allowed=()):
        url=BASE+"/"+urllib.parse.quote(path,safe="/:")+"?"+urllib.parse.urlencode([("mask.fieldPaths",k) for k in mask])
        r=request(url,token=token,allowed=allowed)
        return r if isinstance(r,int) else fields(r)
    def query(collection,filters,mask,limit,allowed=()):
        q={"from":[{"collectionId":collection}],"select":{"fields":[{"fieldPath":k} for k in mask]},"limit":limit}
        fs=[{"fieldFilter":{"field":{"fieldPath":k},"op":"EQUAL","value":{"booleanValue":v} if type(v)is bool else {"stringValue":v}}} for k,v in filters]
        if fs:q["where"]=fs[0] if len(fs)==1 else {"compositeFilter":{"op":"AND","filters":fs}}
        r=request(BASE+"/"+root+":runQuery",{"structuredQuery":q},token,allowed)
        if isinstance(r,int):return r
        return [(x["document"]["name"].rsplit("/",1)[-1],fields(x["document"])) for x in r if "document" in x]
    school=get(root,["id","active","rosterManifestMode"])
    require(school.get("id")==SCHOOL and school.get("active") is True,"School not active")
    m=get(root+"/members/"+uid,["uid","schoolId","role","active"])
    require(m=={"uid":uid,"schoolId":SCHOOL,"role":"teacher","active":True},"Active Teacher required")
    duties=query("teacher_assignments",[("uid",uid)],["uid","schoolId","classId","subjectId","active"],301)
    require(len(duties)<=300,"Duty count cap")
    active=[]
    for did,d in duties:
        c,s=d.get("classId"),d.get("subjectId")
        require(c in CLASSES and ident(s) and d.get("uid")==uid and d.get("schoolId")==SCHOOL and type(d.get("active"))is bool and did==":".join([SCHOOL,uid,c,s]),"Invalid assignment")
        if d["active"]:active.append((c,s))
    subjects=[(c,s) for c,s in active if s!="attendance"]
    require(len(subjects)<=50,"Bounded per-teacher settings audit cap")
    out={"teacherLoginVerified":True,"activeSubjectDuties":len(subjects),"attendanceDuties":len(active)-len(subjects),"primarySubjectDuties":sum(c in {"1","2","3","4","5"} for c,s in subjects),"termSettings":{t:{"valid":0,"missing":0,"invalid":0} for t in TERMS},"rostersVerified":0,"rosterFailures":0,"firstTermDraftReadable":0,"firstTermDraftExists":0}
    # Query only assigned subject Settings. Read manifest IDs, not names.
    for c in sorted({c for c,s in active}):
        r=get(root+"/class_roster_manifests/"+c,["schoolId","classId","version","ids"],(403,404))
        ids=r.get("ids") if isinstance(r,dict) else None
        if school.get("rosterManifestMode")=="ready" and isinstance(r,dict) and r.get("schoolId")==SCHOOL and r.get("classId")==c and type(r.get("version"))is int and r["version"]>=1 and isinstance(ids,list) and 1<=len(ids)<=1500 and all(ident(x) for x in ids) and len(set(ids))==len(ids):out["rostersVerified"]+=1
        else:out["rosterFailures"]+=1
    for c,s in subjects:
        for t in TERMS:
            key="_".join([c,s,t])
            rows=query("mark_settings",[("classId",c),("subjectId",s),("examId",t),("active",True)],["schoolId","id","classId","subjectId","examId","active","components"],2,(403,))
            n=out["termSettings"][t]
            if rows==[]:n["missing"]+=1;continue
            if not isinstance(rows,list) or len(rows)!=1:n["invalid"]+=1;continue
            did,d=rows[0]
            if did!=key or d.get("id")!=key or d.get("schoolId")!=SCHOOL or d.get("classId")!=c or d.get("subjectId")!=s or d.get("examId")!=t or d.get("active") is not True or not valid_components(d):n["invalid"]+=1;continue
            n["valid"]+=1
            if t=="1st":
                draft=get(root+"/teacher_mark_drafts/"+uid+"/class_drafts/"+key,["state","revision","rosterCount"],(403,404))
                if draft!=403:out["firstTermDraftReadable"]+=1
                if isinstance(draft,dict):out["firstTermDraftExists"]+=1
    # An Admin-only membership listing must be denied. Request only role metadata.
    out["adminMemberListDenied"]=query("members",[],["role"],1,(403,))==403
    out["academicWrites"]=0
    out["teacherSaveVerified"]=False
    out["browserUIVerified"]=False
    return out
def selftest():
    assert fields({"fields":{"a":{"arrayValue":{"values":[{"stringValue":"x"},{"integerValue":"2"}]}}}})=={"a":["x",2]}
    assert valid_components({"components":[{"key":"theory","name":"Theory","fullMarks":75}]})
    assert not valid_components({"components":[{"key":"theory","name":"Theory","fullMarks":False}]})
    assert not valid_components({"components":[{"key":"theory","name":"Theory","fullMarks":0}]})
    print("PASS offline field/component validators only")
def main():
    if sys.argv[1:]==["--self-test"]:selftest();return
    require(not sys.argv[1:] and sys.stdin.isatty() and not os.getenv("CI") and not os.getenv("GITHUB_ACTIONS"),"Owner-local interactive terminal only")
    warnings.simplefilter("error",getpass.GetPassWarning)
    email=getpass.getpass("Teacher email (hidden): ").strip()
    password=getpass.getpass("Teacher password (hidden): ")
    try:r=request("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key="+API_KEY,{"email":email,"password":password,"returnSecureToken":True})
    finally:del email,password
    uid,token=r.get("localId"),r.get("idToken")
    del r
    require(ident(uid) and isinstance(token,str) and bool(token),"Auth response invalid")
    try:result=audit(uid,token)
    finally:del token,uid
    print("ACTUAL V47 TEACHER READ-ONLY:",json.dumps(result,sort_keys=True))
    print("No academic writes; normal Auth sign-in metadata only. No Save or UI acceptance.")
    require(result["adminMemberListDenied"] and result["rosterFailures"]==0 and result["termSettings"]["1st"]["valid"]==result["activeSubjectDuties"] and result["firstTermDraftReadable"]==result["activeSubjectDuties"],"Read-only acceptance incomplete")
    print("TEACHER FIRST TERM READ-ONLY ACCEPTANCE: PASS")
if __name__=="__main__":
    try:main()
    except Stopped as e:print("STOP:",e,file=sys.stderr);sys.exit(1)
    except (Exception,KeyboardInterrupt) as e:print("STOP:",type(e).__name__,file=sys.stderr);sys.exit(1)
