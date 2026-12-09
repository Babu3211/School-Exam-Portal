"""Local-only encrypted V46 snapshot rehearsal; no production restore path.
Run against a fresh Firestore emulator started with demo-smss-v46-backup-test.
Never upload a real snapshot or its passphrase to GitHub, CI, or chat.
"""
import argparse
import getpass
import hashlib
import importlib.util
import json
import os
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, build_opener, ProxyHandler, HTTPRedirectHandler

spec=importlib.util.spec_from_file_location("backup",Path(__file__).with_name("v46-local-firestore-backup.py"))
backup=importlib.util.module_from_spec(spec)
spec.loader.exec_module(backup)
HOST="127.0.0.1:8080"
TARGET="projects/demo-smss-v46-backup-test/databases/(default)/documents"
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        raise ValueError("Unexpected emulator redirect")
opener=build_opener(ProxyHandler({}),NoRedirect())

def call(method,path,payload=None,missing=False):
    if os.environ.get("FIRESTORE_EMULATOR_HOST") not in (HOST,"localhost:8080"):
        raise ValueError("Local emulator required")
    if not ((method=="GET" and path.startswith(TARGET+"/")) or
            (method=="POST" and path in (TARGET+":commit",TARGET+":listCollectionIds"))):
        raise ValueError("Local rehearsal target guard")
    req=Request("http://"+HOST+"/v1/"+path,
                data=json.dumps(payload).encode() if payload is not None else None,
                method=method,headers={"Content-Type":"application/json","Authorization":"Bearer owner"})
    try:
        with opener.open(req,timeout=30) as res:
            return json.load(res)
    except HTTPError as e:
        if missing and e.code==404:return None
        raise ValueError("Local emulator request failed: HTTP "+str(e.code)) from None

def remap(value):
    if isinstance(value,list):return [remap(v) for v in value]
    if isinstance(value,dict):
        if set(value)=={"referenceValue"}:
            ref=value["referenceValue"]
            if not isinstance(ref,str) or not ref.startswith(backup.ROOT+"/"):
                raise ValueError("Cross-project reference requires manual review")
            return {"referenceValue":TARGET+ref[len(backup.ROOT):]}
        return {k:remap(v) for k,v in value.items()}
    return value

def target(name):
    if not isinstance(name,str) or not name.startswith(backup.ROOT+"/"):
        raise ValueError("Unexpected source path")
    suffix=name[len(backup.ROOT):]
    parts=suffix[1:].split("/")
    if len(parts)%2 or any(not p or p in (".","..") or any(c in p for c in ("?","#","%")) for p in parts):
        raise ValueError("Unsupported document path; manual review needed")
    return TARGET+suffix

def rehearse(data):
    backup.validate(data)
    if data.get("database")!="(default)" or data.get("project")!=backup.PROJECT:
        raise ValueError("Unexpected snapshot database")
    root=call("POST",TARGET+":listCollectionIds",{"pageSize":1})
    if root.get("collectionIds") or root.get("nextPageToken"):
        raise ValueError("Fresh empty demo emulator required; never delete existing data")
    writes=[]
    names=set()
    for d in data["documents"]:
        name=target(d["name"])
        if name in names:raise ValueError("Duplicate document")
        names.add(name)
        writes.append({"update":{"name":name,"fields":remap(d.get("fields",{}))},"currentDocument":{"exists":False}})
    missing=[target(n) for n in data.get("missingAncestors",[])]
    if len(set(missing))!=len(missing) or set(missing)&names:
        raise ValueError("Invalid missing ancestor inventory")
    # Complete validation before any writes; bound each commit below API limit.
    batches=[]
    batch=[]
    size=0
    for w in writes:
        n=len(json.dumps(w,ensure_ascii=False).encode())
        if n>5_000_000:raise ValueError("Oversized document")
        if batch and (len(batch)>=100 or size+n>5_000_000):
            batches.append(batch);batch=[];size=0
        batch.append(w);size+=n
    if batch:batches.append(batch)
    for batch in batches:call("POST",TARGET+":commit",{"writes":batch})
    for w in writes:
        d=w["update"]
        actual=call("GET",d["name"])
        if actual.get("name")!=d["name"] or actual.get("fields",{})!=d["fields"]:
            raise ValueError("Restored field mismatch")
    for name in missing:
        if call("GET",name,missing=True) is not None:
            raise ValueError("Missing ancestor unexpectedly exists")
    print("PASS local field-by-field rehearsal:",len(writes),"documents;",len(missing),"missing ancestors")
    print("Document values only; Auth, indexes, rules, server timestamps and managed recovery are outside scope.")

def self_test():
    t="2026-01-01T00:00:00Z"
    name=backup.ROOT+"/students/synthetic"
    nested=backup.ROOT+"/students/missing/history/one"
    fields={"n":{"integerValue":"9223372036854775807"},"ref":{"referenceValue":name},"bytes":{"bytesValue":"AAE="}}
    docs=[{"name":n,"fields":fields,"createTime":t,"updateTime":t} for n in (name,nested)]
    data={"format":"SMSS-Firestore-REST-Snapshot","version":1,"project":backup.PROJECT,"database":"(default)",
          "documents":docs,"collectionCounts":{n.rsplit("/",1)[0]:1 for n in (name,nested)},
          "documentCount":2,"collectionCount":2,"missingAncestors":[backup.ROOT+"/students/missing"]}
    data=backup.unseal(backup.seal(data,"synthetic-passphrase"),"synthetic-passphrase")
    rehearse(data)
    try:rehearse(data)
    except ValueError as e:
        if "Fresh empty" not in str(e):raise
    else:raise AssertionError("Non-empty emulator accepted")

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--self-test",action="store_true")
    p.add_argument("--snapshot",type=Path)
    p.add_argument("--confirm")
    a=p.parse_args()
    if a.self_test:
        if a.snapshot:raise ValueError("Synthetic test cannot accept real snapshot")
        self_test();return
    if os.environ.get("CI") or os.environ.get("GITHUB_ACTIONS"):
        raise ValueError("Real data rehearsal forbidden in CI")
    if a.confirm!="LOCAL-EMULATOR-ONLY" or not a.snapshot:
        raise ValueError("Explicit snapshot and LOCAL-EMULATOR-ONLY confirmation required")
    path=a.snapshot.expanduser().resolve()
    repo=Path(__file__).resolve().parent.parent
    if repo in path.parents or path.suffix!=".enc" or path.stat().st_size>backup.MAX_BYTES+128:
        raise ValueError("Use encrypted snapshot outside repository")
    raw=path.read_bytes()
    data=backup.unseal(raw,getpass.getpass("Backup passphrase: "))
    rehearse(data)
    print("Ciphertext SHA256:",hashlib.sha256(raw).hexdigest())
    print("Snapshot readTime:",data["readTime"])
if __name__=="__main__":
    try:main()
    except Exception as e:
        print("Rehearsal failed:",type(e).__name__,str(e) if isinstance(e,ValueError) else "")
        raise SystemExit(1)
