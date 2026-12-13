"""Owner-local read-only Class 5 health subject lineage check. No student or account data."""
import os, sys, json, subprocess
import requests
S,T,SID="exam-portal-smss-95016","smss-exam-portal-v47","300160003"
def v(f,k):return next(iter(f.get(k,{}).values()),None)
def grade(x):return str(x or "").strip().translate(str.maketrans("०१२३४५६७८९","0123456789")).removeprefix("कक्षा").strip()
def main():
    if os.getenv("CI") or os.getenv("GITHUB_ACTIONS"):raise ValueError("Owner local only")
    token=subprocess.check_output(["gcloud","auth","print-access-token"],text=True).strip()
    def get(p,path,collection=True):
        r=requests.get(f"https://firestore.googleapis.com/v1/projects/{p}/databases/(default)/documents/{path}",headers={"Authorization":"Bearer "+token,"x-goog-user-project":p},params={"pageSize":300} if collection else None,timeout=30,allow_redirects=False)
        if r.status_code!=200:raise ValueError("HTTP "+str(r.status_code))
        j=r.json()
        if not collection:return j["fields"]
        if j.get("nextPageToken"):raise ValueError("Inventory cap")
        return {x["name"].rsplit("/",1)[1]:x["fields"] for x in j.get("documents",[])}
    base="schools/"+SID
    profile=get(S,"school_settings");school=get(T,base,False)
    if sum(str(v(f,"iemisCode"))==SID for f in profile.values())!=1 or v(school,"id")!=SID or v(school,"active") is not True:raise ValueError("School scope")
    src=get(S,"classes");dst=get(T,base+"/classes");subs=get(T,base+"/subjects")
    old=[(i,f) for i,f in src.items() if grade(v(f,"className"))=="5" and v(f,"subject")=="Health, Physical and Creative Arts" and v(f,"active") is not False]
    print("CLASS5 ORIGINAL HEALTH CLASS RECORDS:",len(old))
    for i,f in old:
        z=dst.get(i,{})
        print("SOURCE:",v(f,"subject"),"CREDIT:",v(f,"creditHour"))
        print("SAME-ID TARGET:",v(z,"subject"),"CREDIT:",v(z,"creditHour"),"ACTIVE:",v(z,"active"))
        linked=[]
        for g in subs.values():
            if v(g,"class")!="5" or v(g,"schoolId")!=SID:continue
            ids=[x.get("stringValue") for x in g.get("sourceClassRecordIds",{}).get("arrayValue",{}).get("values",[])]
            if i in ids:linked.append(g)
        print("LINKED SUBJECTS:",len(linked))
        for g in linked:print("LINK:",v(g,"name"),"CREDIT:",v(g,"creditHour"),"ACTIVE:",v(g,"active"))
    print("ZERO LIVE WRITES")
if __name__=="__main__":
    try:main()
    except Exception as e:
        print("LINEAGE REVIEW STOPPED:",type(e).__name__,file=sys.stderr);sys.exit(1)
