"""Hosting-only release: preserve all current live file hashes and serving config."""
import os, json, hashlib, gzip, time
from pathlib import Path
import requests
from google.oauth2 import service_account
from google.auth.transport.requests import AuthorizedSession

site="exam-portal-smss-95016"
origin="https://"+site+".web.app"
root="https://firebasehosting.googleapis.com/v1beta1/"
prefix="sites/"+site
paths=["/android-update.json","/android-update-notice.mjs"]
data={p:Path(p[1:]).read_bytes() for p in paths}
manifest=json.loads(data[paths[0]])
assert manifest=={"enabled":True,"channel":"official","packageId":"com.smss.examportal","allowVerifiedLegacy":False,"required":False,"versionCode":10133,"versionName":"1.0.133","downloadUrl":"https://github.com/Babu3211/School-Exam-Portal/releases/download/v46-mobile-v1.0.133/SMSS-IEMIS-Importer-V1.0.133.apk"}
info=json.loads(os.environ["HOSTING_SERVICE_ACCOUNT"])
assert info["project_id"]==site
s=AuthorizedSession(service_account.Credentials.from_service_account_info(info,scopes=["https://www.googleapis.com/auth/firebase.hosting"]))
def api(method, path, **kw):
    r=s.request(method,root+path,timeout=60,**kw)
    if not r.ok:
        raise RuntimeError(f"Hosting {method} {path}: HTTP {r.status_code} {r.text[:500]}")
    return r.json()
def live():
    return api("GET",prefix+"/channels/live")["release"]["version"]["name"]
def version(name):
    assert name.startswith(prefix+"/versions/")
    return api("GET",name)
def inventory(name):
    result={}; token=None
    while True:
        params={"pageSize":1000,"status":"ACTIVE"}
        if token: params["pageToken"]=token
        resp=api("GET",name+"/files",params=params)
        for f in resp.get("files",[]):
            path=f["path"]
            assert path.startswith("/") and path not in result and len(f["hash"])==64
            result[path]=f["hash"]
        token=resp.get("nextPageToken")
        if not token: return result
def public(path):
    r=requests.get(origin+("/" if path=="/index.html" else path),params={"updatecheck":os.environ["GITHUB_RUN_ID"]+"-"+str(time.time_ns())},headers={"Cache-Control":"no-cache"},timeout=40)
    r.raise_for_status()
    assert r.url.startswith(origin+"/")
    return r.content
def blob(b): return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
prior=live()
old=version(prior)
assert old["status"]=="FINALIZED"
before=inventory(prior)
assert len(before)>50 and len(before)==int(old["fileCount"])
assert all(p in before for p in paths+["/index.html","/sw.js"])
prior_json=public(paths[0]); prior_notice=public(paths[1])
assert blob(prior_json)=="5347c0a629d04e8bb79cc561436b89dd18a8596b","Live update manifest differs from reviewed disabled baseline"
assert blob(prior_notice)=="7f39d2cd083651b87cd5b15a0df4717c66282995","Live notice differs from reviewed baseline"
protected={p:public(p) for p in ["/index.html","/sw.js","/iemis-direct-saved-marks.js","/iemis-direct-attendance.js"]}
assert b'checkAndroidUpdate' in protected["/index.html"] and b'android-update.json' in protected["/sw.js"]
assert b'android-update-notice.mjs' in protected["/sw.js"]
print("Verified live rollback:",prior,"files:",len(before),flush=True)
with open(os.environ["GITHUB_STEP_SUMMARY"],"a") as f:f.write("Prior finalized Hosting version: "+prior+"; "+str(len(before))+" active file hashes. No Firestore access.\n")
assert live()==prior
new=api("POST",prefix+"/versions",json={"config":old["config"]})["name"]
assert new.startswith(prefix+"/versions/") and new!=prior
payloads={hashlib.sha256(gzip.compress(b,mtime=0)).hexdigest():gzip.compress(b,mtime=0) for b in data.values()}
after=dict(before)
for p,b in data.items():after[p]=hashlib.sha256(gzip.compress(b,mtime=0)).hexdigest()
assert {p for p in before if before[p]!=after[p]}==set(paths)
entries=list(after.items())
for i in range(0,len(entries),1000):
    resp=api("POST",new+":populateFiles",json={"files":dict(entries[i:i+1000])})
    hashes=resp.get("uploadRequiredHashes",[])
    assert set(hashes)<=set(payloads),"Unexpected missing unchanged content; stop"
    if hashes:
        upload=resp["uploadUrl"]
        assert upload=="https://upload-firebasehosting.googleapis.com/upload/"+new+"/files"
        for h in hashes:
            r=s.post(upload+"/"+h,data=payloads[h],headers={"Content-Type":"application/octet-stream"},timeout=60)
            r.raise_for_status()
final=api("PATCH",new,params={"updateMask":"status"},json={"status":"FINALIZED"})
assert final["status"]=="FINALIZED" and final["config"]==old["config"]
final=version(new)
assert final["status"]=="FINALIZED" and final["config"]==old["config"]
actual=inventory(new)
assert len(actual)==len(before) and actual==after
if "fileCount" in final: assert int(final["fileCount"])==len(before)
assert live()==prior,"Concurrent hosting change; no release"
assert version(prior)["status"]=="FINALIZED"
print("Verified candidate",new,"exactly two changed file hashes, identical serving config",flush=True)
try:
    release=api("POST",prefix+"/releases",params={"versionName":new},json={"message":"Owner-approved V46 optional Android 10133 update notice only"})
    assert release["version"]["name"]==new
    for attempt in range(8):
        try:
            if live()==new and all(public(p)==b for p,b in data.items()) and all(public(p)==b for p,b in protected.items()):break
        except requests.RequestException:pass
        time.sleep(3)
    else:raise RuntimeError("Post-deploy verification failed")
    assert inventory(new)==after
    print("PASS LIVE:",new,"only update notice and manifest changed; all other live hashes unchanged",flush=True)
    with open(os.environ["GITHUB_STEP_SUMMARY"],"a") as f:f.write("Live: "+new+"; optional prompt 10133; exact two-file change; prior rollback "+prior+"\n")
except Exception:
    if live()==new:
        api("POST",prefix+"/releases",params={"versionName":prior},json={"message":"Automatic rollback: Android notice post-release verification failed"})
        assert live()==prior
        print("Rolled back to",prior,flush=True)
    raise
