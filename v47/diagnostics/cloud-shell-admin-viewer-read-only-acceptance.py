"""Owner-local V47 actual school Admin or Viewer read-only acceptance.
Normal Firebase client authentication; no privileged service account.
No write probes, academic content export, credentials or identifiers printed.
A PASS is metadata/read access only, not browser, Save or Viewer write-denial proof.
"""
import importlib.util,sys,os,getpass,warnings,json,urllib.parse
from pathlib import Path
spec=importlib.util.spec_from_file_location("client",Path(__file__).with_name("cloud-shell-teacher-read-only-acceptance.py"))
c=importlib.util.module_from_spec(spec);spec.loader.exec_module(c)
def validate_members(rows,school):
    counts={role:0 for role in ("school_admin","teacher","viewer")}
    inactive=0
    for uid,d in rows:
        c.require(c.ident(uid) and d.get("uid")==uid and d.get("schoolId")==school and d.get("role") in counts and type(d.get("active")) is bool,"Invalid membership inventory")
        if d["active"]:counts[d["role"]]+=1
        else:inactive+=1
    return counts,inactive
def audit(uid,token,role):
    school=c.SCHOOL
    root="schools/"+school
    def get(path,mask,allowed=()):
        url=c.BASE+"/"+urllib.parse.quote(path,safe="/:")+"?"+urllib.parse.urlencode([("mask.fieldPaths",k) for k in mask])
        r=c.request(url,token=token,allowed=allowed)
        return r if isinstance(r,int) else c.fields(r)
    def query(name,mask,cap,allowed=()):
        q={"from":[{"collectionId":name}],"select":{"fields":[{"fieldPath":x} for x in mask]},"limit":cap+1}
        r=c.request(c.BASE+"/"+root+":runQuery",{"structuredQuery":q},token,allowed)
        if isinstance(r,int):return r
        rows=[(x["document"]["name"].rsplit("/",1)[-1],c.fields(x["document"])) for x in r if "document" in x]
        c.require(len(rows)<=cap and len({x[0] for x in rows})==len(rows),"Inventory cap or duplicate rows")
        return rows
    registry=get(root,["id","active"])
    c.require(registry=={"id":school,"active":True},"Active school required")
    m=get(root+"/members/"+uid,["uid","schoolId","role","active"],(403,404))
    # A successful password sign-in is not authorization to act as school Admin.
    # Explain the actual mismatch without revealing UID, email or granting roles.
    if m==404:raise c.Stopped("Firebase login passed; no membership document for this school")
    if m==403:raise c.Stopped("Firebase login passed; school membership read denied")
    actual=m.get("role")
    safe_role=actual if actual in ("school_admin","teacher","viewer") else "unknown"
    print("LOGIN ROLE CHECK:",json.dumps({"firebaseLogin":True,"expectedRole":role,"actualSchoolRole":safe_role,"active":m.get("active") is True,"scopeValid":m.get("uid")==uid and m.get("schoolId")==school}))
    c.require(m=={"uid":uid,"schoolId":school,"role":role,"active":True},"Role mismatch or inactive membership; no role changed")
    out={"role":role,"loginVerified":True,"metadataReads":{},"academicWrites":0,"browserUIVerified":False,"writeDenialVerified":False,"actualSaveVerified":False}
    for collection,cap in [("students",1500),("subjects",500),("exams",150),("mark_settings",1000)]:
        rows=query(collection,["schoolId"],cap)
        c.require(all(d.get("schoolId")==school for _,d in rows),"Unexpected school scope")
        out["metadataReads"][collection]=len(rows)
    # Check representative attendance and historic marks metadata; never read values.
    for collection in ("attendance","marks","component_marks"):
        rows=c.request(c.BASE+"/"+root+":runQuery",{"structuredQuery":{"from":[{"collectionId":collection}],"select":{"fields":[{"fieldPath":"schoolId"}]},"limit":1}},token)
        docs=[c.fields(x["document"]) for x in rows if "document" in x]
        c.require(len(docs)<=1 and all(d.get("schoolId")==school for d in docs),"Unexpected school metadata")
        out["metadataReads"][collection+"Sample"]=len(docs)
    if role=="school_admin":
        members=query("members",["uid","schoolId","role","active"],100)
        counts,inactive=validate_members(members,school)
        out["activeRoles"]=counts
        out["inactiveMemberships"]=inactive
        out["adminDraftMetadataCount"]=len(query("class_mark_drafts",["schoolId"],500))
        out["viewerTestAvailable"]=counts["viewer"]>0
    else:
        out["adminMemberListDenied"]=query("members",["role"],1,(403,))==403
        out["adminDraftListDenied"]=query("class_mark_drafts",["state"],1,(403,))==403
        c.require(out["adminMemberListDenied"] and out["adminDraftListDenied"],"Viewer administrative read restrictions failed")
    # Confirm membership did not change while querying.
    c.require(get(root+"/members/"+uid,["uid","schoolId","role","active"])==m,"Membership changed")
    return out
def main():
    if sys.argv[1:]==["--self-test"]:
        assert validate_members([("demo",{"uid":"demo","schoolId":"12345","role":"viewer","active":True})],"12345")==({"school_admin":0,"teacher":0,"viewer":1},0)
        print("PASS synthetic membership validator only");return
    c.require(len(sys.argv)==2 and sys.argv[1] in ("school_admin","viewer") and sys.stdin.isatty() and not os.getenv("CI") and not os.getenv("GITHUB_ACTIONS"),"Owner-local interactive terminal and explicit role required")
    role=sys.argv[1]
    warnings.simplefilter("error",getpass.GetPassWarning)
    print("Enter credentials ONLY at the hidden prompts. Press Enter once per field. Do not enter credentials again at the shell prompt.")
    email=getpass.getpass("Account email (hidden): ").strip()
    password=getpass.getpass("Account password (hidden): ")
    try:r=c.request("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key="+c.API_KEY,{"email":email,"password":password,"returnSecureToken":True})
    finally:del email,password
    uid,token=r.get("localId"),r.get("idToken");del r
    c.require(c.ident(uid) and isinstance(token,str) and bool(token),"Invalid Auth response")
    try:out=audit(uid,token,role)
    finally:del uid,token
    print(json.dumps(out,sort_keys=True,indent=2))
    print("ACTUAL V47 "+role.upper()+" READ-ONLY ACCEPTANCE: PASS")
    print("END OF TEST. No further credentials needed. No academic writes; normal Auth sign-in metadata only.")
if __name__=="__main__":
    try:main()
    except c.Stopped as e:print("STOP:",e,file=sys.stderr);sys.exit(1)
    except (Exception,KeyboardInterrupt) as e:print("STOP:",type(e).__name__,file=sys.stderr);sys.exit(1)
