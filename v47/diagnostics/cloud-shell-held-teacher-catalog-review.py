"""Read-only held teacher duties and canonical subject catalogue. No identity output."""
import importlib.util,json,subprocess,sys,os
from pathlib import Path
import requests
from collections import Counter
spec=importlib.util.spec_from_file_location("repair",Path(__file__).with_name("cloud-shell-exact-teacher-duty-repair.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
def main():
    if any(os.getenv(k) for k in ("CI","GITHUB_ACTIONS","FIRESTORE_EMULATOR_HOST")):raise ValueError("Owner local only")
    token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
    def get(p,path,collection=True):
        r=requests.get(f"https://firestore.googleapis.com/v1/projects/{p}/databases/(default)/documents/{path}",headers={"Authorization":"Bearer "+token,"x-goog-user-project":p},params={"pageSize":300} if collection else None,timeout=30,allow_redirects=False)
        if r.status_code!=200:raise ValueError("HTTP "+str(r.status_code))
        j=r.json()
        if not collection:return j.get("fields",{})
        if j.get("nextPageToken"):raise ValueError("Inventory cap")
        return {d["name"].rsplit("/",1)[1]:d.get("fields",{}) for d in j.get("documents",[])}
    base="schools/"+m.SID
    profile=get(m.S,"school_settings");school=get(m.T,base,False)
    if sum(str(m.val(f,"iemisCode"))==m.SID for f in profile.values())!=1 or m.val(school,"id")!=m.SID or m.val(school,"active") is not True:raise ValueError("School scope")
    roles=get(m.S,"user_roles");members=get(m.T,base+"/members");subjects=get(m.T,base+"/subjects")
    catalog={}
    for f in subjects.values():
        if m.val(f,"schoolId")!=m.SID:raise ValueError("Foreign subject")
        if m.val(f,"active") is True:
            c=m.cls(m.val(f,"class"));name=m.val(f,"name")
            catalog.setdefault(c,[]).append(name)
    held=[uid for uid,f in members.items() if m.val(f,"role")=="teacher" and m.val(f,"active") is False]
    if len(held)!=2:raise ValueError("Held teacher scope changed")
    needed=set()
    for i,uid in enumerate(sorted(held),1):
        f=roles.get(uid,{})
        if m.val(f,"uid")!=uid or m.val(f,"active") is not True:raise ValueError("Source role scope")
        print("HELD TEACHER",i)
        for field in ("classTeacherClasses","subjectAssignments"):
            for row in m.arr(f,field):
                z=row.get("mapValue",{}).get("fields",{})
                c=m.cls(m.val(z,"className"));needed.add(c)
                section=bool(str(m.val(z,"section") or "").strip())
                name=m.val(z,"subject") if field=="subjectAssignments" else "attendance"
                matches=[n for n in catalog.get(c,[]) if m.key(n)==m.key(name)] if field=="subjectAssignments" else ["attendance"]
                print("Class",c,"|",name,"| section:",section,"| exact:",len(matches))
    for c in sorted(needed|{"4","5"},key=lambda n:(len(n),n)):
        print("CLASS",c,"CATALOG:", " / ".join(sorted(catalog.get(c,[]))))
    print("ZERO LIVE WRITES")
if __name__=="__main__":
    try:main()
    except Exception as e:
        print("REVIEW STOPPED:",type(e).__name__,file=sys.stderr);sys.exit(1)
