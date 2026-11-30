"""Synthetic two-project SMSS-MIGRATION-V1 restore rehearsal, never real data.
No arguments, cloud credentials, backup inputs, or production endpoints.
Auth/Storage and actual owner backup recovery are NOT certified by this test.
"""
import importlib.util
import json
import os
import sys
import tempfile
from collections import Counter
from copy import deepcopy
from pathlib import Path
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError
from cryptography.exceptions import InvalidTag

HERE=Path(__file__).resolve().parent
def load(name,file):
    spec=importlib.util.spec_from_file_location(name,HERE/file)
    mod=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod
backup=load("backup","cloud-shell-encrypted-backup.py")
dry=load("dry","cloud-shell-migration-dry-run.py")
PROJECT="demo-smss-v47-backup-test"
ROOT=f"projects/{PROJECT}/databases/(default)/documents"
HOST="127.0.0.1:8081"
BASE=f"http://{HOST}/v1/"
NS={dry.SOURCE:ROOT+"/rehearsals/v46",dry.TARGET:ROOT+"/rehearsals/v47"}
class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):
        raise ValueError("Emulator redirect forbidden")
opener=build_opener(NoRedirect())
def call(method,path,payload=None,expected=200):
    if method=="GET":
        if not any(path.startswith(p+"/") for p in NS.values()): raise ValueError("Emulator namespace required")
    elif method=="POST":
        if path!=ROOT+":commit" or not isinstance(payload,dict) or set(payload)!={"writes"}: raise ValueError("Exact emulator commit required")
        for w in payload["writes"]:
            if set(w)!={"update","currentDocument"} or w["currentDocument"]!={"exists":False} or not any(w["update"]["name"].startswith(p+"/") for p in NS.values()): raise ValueError("Create-only emulator scope required")
    else: raise ValueError("Unexpected method")
    req=Request(BASE+path,data=json.dumps(payload,allow_nan=False).encode() if payload is not None else None,method=method,headers={"Content-Type":"application/json","Authorization":"Bearer owner"})
    try:
        with opener.open(req,timeout=20) as response:
            assert response.status==expected
            return json.load(response)
    except HTTPError as e:
        if e.code==expected:return None
        raise

def remap(value,project):
    if isinstance(value,list):return [remap(x,project) for x in value]
    if isinstance(value,dict):
        if set(value)=={"referenceValue"}:
            ref=value["referenceValue"]
            if not isinstance(ref,str) or not ref.startswith(dry.root(project)):
                raise ValueError("Cross-project reference requires manual review")
            return {"referenceValue":NS[project]+"/"+ref[len(dry.root(project)):]}
        return {k:remap(v,project) for k,v in value.items()}
    return value

def fixture():
    stamp="2026-01-01T00:00:00Z"
    result={}
    for project in backup.PROJECTS:
        prefix="" if project==dry.SOURCE else "schools/999990001/"
        parent=prefix+"students/synthetic-student"
        def doc(path,fields):
            return {"name":dry.root(project)+path,"createTime":stamp,"updateTime":stamp,"fields":fields}
        fields={"name":{"stringValue":"नमुना विद्यार्थी"},"roll":{"integerValue":"9223372036854775807"}}
        if project==dry.TARGET:fields["schoolId"]={"stringValue":"999990001"}
        docs=[doc(parent,fields),
              doc(prefix+"marks/synthetic-mark",{"score":{"doubleValue":137.5},"zero":{"integerValue":"0"},"student":{"referenceValue":dry.root(project)+parent},"literal":{"stringValue":dry.root(project)+parent}}),
              doc(prefix+"mark_settings/synthetic-setting",{"components":{"arrayValue":{"values":[{"mapValue":{"fields":{"name":{"stringValue":"स्थानीय विषय"},"fullMarks":{"integerValue":"500"}}}}]}}}),
              doc(prefix+"students/missing-parent/attendance/synthetic-day",{"date":{"timestampValue":stamp},"present":{"booleanValue":True},"data":{"bytesValue":"AAE="}})]
        if project==dry.TARGET:
            docs.append(doc("schools/999990001",{"active":{"booleanValue":True}}))
            docs.append(doc("schools/999990002/students/synthetic-student",{"name":{"stringValue":"Other synthetic school"},"schoolId":{"stringValue":"999990002"}}))
        result[project]={"readTime":stamp,"documents":docs,"missingAncestors":[dry.root(project)+prefix+"students/missing-parent"],"collectionCounts":dict(Counter(x["name"].rsplit("/",1)[0] for x in docs)),"users":[],"hashConfig":{}}
    return result

def main():
    if len(sys.argv)!=1 or os.environ.get("FIRESTORE_EMULATOR_HOST") not in (HOST,"localhost:8081"):
        raise SystemExit("Exact local emulator required; no input backup accepted")
    data=fixture()
    password="synthetic-only-rehearsal-passphrase"
    raw=backup.seal_backup(data,password)
    assert "नमुना विद्यार्थी".encode() not in raw
    with tempfile.TemporaryDirectory() as temp:
        path=Path(temp)/"synthetic.enc"
        path.write_bytes(raw)
        recovered=dry.open_backup(path,password)
        assert recovered==data
        for bad in (raw[:-1]+bytes([raw[-1]^1]),raw):
            path.write_bytes(bad)
            try:dry.open_backup(path,password if bad!=raw else "wrong-synthetic-password")
            except InvalidTag:pass
            else:raise AssertionError("Invalid encryption accepted")
    writes=[]
    missing=[]
    for project in backup.PROJECTS:
        dry.verify(project,recovered[project])
        for d in recovered[project]["documents"]:
            name=NS[project]+"/"+d["name"][len(dry.root(project)):]
            writes.append({"update":{"name":name,"fields":remap(d["fields"],project)},"currentDocument":{"exists":False}})
        missing.extend(NS[project]+"/"+n[len(dry.root(project)):] for n in recovered[project]["missingAncestors"])
    invalid=deepcopy(recovered[dry.TARGET]);invalid["collectionCounts"]={}
    try:dry.verify(dry.TARGET,invalid)
    except ValueError:pass
    else:raise AssertionError("Incomplete inventory accepted")
    # Malformed inventories must stop before any emulator write.
    variants=[]
    good=recovered[dry.TARGET]
    for change in ("foreign_doc","empty_path","duplicate","foreign_collection","negative_count","boolean_count","invalid_fields","foreign_missing","present_missing","duplicate_missing","duplicate_auth","invalid_auth"):
        bad=deepcopy(good)
        if change=="foreign_doc":bad["documents"][0]["name"]=dry.root(dry.SOURCE)+"students/synthetic-student"
        elif change=="empty_path":bad["documents"][0]["name"]=dry.root(dry.TARGET)+"schools//students/synthetic"
        elif change=="duplicate":bad["documents"].append(deepcopy(bad["documents"][0]))
        elif change=="foreign_collection":bad["collectionCounts"][dry.root(dry.SOURCE)+"students"]=0
        elif change=="negative_count":bad["collectionCounts"][next(iter(bad["collectionCounts"]))]=-1
        elif change=="boolean_count":bad["collectionCounts"][next(iter(bad["collectionCounts"]))]=True
        elif change=="invalid_fields":bad["documents"][0]["fields"]=[]
        elif change=="foreign_missing":bad["missingAncestors"].append(dry.root(dry.SOURCE)+"students/missing")
        elif change=="present_missing":bad["missingAncestors"].append(bad["documents"][0]["name"])
        elif change=="duplicate_missing":bad["missingAncestors"].append(bad["missingAncestors"][0])
        elif change=="duplicate_auth":bad["users"]=[{"localId":"synthetic"},{"localId":"synthetic"}]
        elif change=="invalid_auth":bad["users"]=[{"localId":""}]
        variants.append((change,bad))
    for change,bad in variants:
        try:dry.verify(dry.TARGET,bad)
        except ValueError:pass
        else:raise AssertionError("Malformed inventory accepted: "+change)
    print("PASS 12 malformed backup inventories refused before restore")
    try:remap({"referenceValue":dry.root(dry.SOURCE)+"students/synthetic-student"},dry.TARGET)
    except ValueError:pass
    else:raise AssertionError("Cross-project reference accepted")
    call("POST",ROOT+":commit",{"writes":writes})
    def verify():
        for w in writes:
            expected=w["update"];actual=call("GET",expected["name"])
            assert actual["name"]==expected["name"]
            assert actual["fields"]==expected["fields"],"Typed restored document mismatch"
        for name in missing:call("GET",name,expected=404)
    verify()
    newname=NS[dry.TARGET]+"/schools/999990001/marks/never-created"
    newwrite={"update":{"name":newname,"fields":{"score":{"integerValue":"1"}}},"currentDocument":{"exists":False}}
    try:call("POST",ROOT+":commit",{"writes":[newwrite,writes[0]]})
    except HTTPError as e:assert e.code in (400,409,412)
    else:raise AssertionError("Existing record overwrite accepted")
    call("GET",newname,expected=404)
    verify()
    print("PASS SMSS-MIGRATION-V1 synthetic encrypted restore: 10 typed documents, two source namespaces, two V47 schools, orphan preservation, tamper/wrong passphrase, cross-project denial, atomic collision refusal")
    print("No production reads/writes, real backup, Auth recovery, Storage recovery or disaster recovery certified.")
if __name__=="__main__":main()
