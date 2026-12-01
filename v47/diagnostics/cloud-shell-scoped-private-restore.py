"""Owner-local exact recovery rehearsal of attendance and CDC only.
Private backup never goes to CI, external service, or live Firestore.
Synthetic mode is used by CI; actual mode is restricted to local emulator.
"""
import hashlib
import json
import os
import sys
import getpass
import warnings
from pathlib import Path
from copy import deepcopy
from collections import Counter
import importlib.util

HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("rehearsal",HERE/"test-migration-backup-restore-emulator.py")
r=importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)
SCHOOL="300160003"
COLLECTIONS=("attendance","cdc_observations")
def canonical(x):
    return json.dumps(x,sort_keys=True,ensure_ascii=False,allow_nan=False,separators=(",",":"))
def scoped(data):
    if set(data)!=set(r.backup.PROJECTS):raise ValueError("Wrong snapshot projects")
    for p in r.backup.PROJECTS:r.dry.verify(p,data[p])
    prefix=r.dry.root(r.dry.SOURCE)+"school_settings/"
    identities=[d for d in data[r.dry.SOURCE]["documents"] if d["name"].startswith(prefix) and "/" not in d["name"][len(prefix):] and str(r.dry.val(d,"iemisCode"))==SCHOOL]
    if len(identities)!=1:raise ValueError("Source school identity not verified")
    target_root=r.dry.root(r.dry.TARGET)+"schools/"+SCHOOL
    registry=[d for d in data[r.dry.TARGET]["documents"] if d["name"]==target_root]
    if len(registry)!=1 or r.dry.val(registry[0],"id")!=SCHOOL or r.dry.val(registry[0],"active") is not True or r.dry.val(registry[0],"rosterManifestMode")!="ready":raise ValueError("Target school not ready")
    result={}
    for p in r.backup.PROJECTS:
        for c in COLLECTIONS:
            base=r.dry.root(p)+("" if p==r.dry.SOURCE else "schools/"+SCHOOL+"/")+c+"/"
            rows={}
            for d in data[p]["documents"]:
                if not d["name"].startswith(base):continue
                id=d["name"][len(base):]
                if not id or "/" in id:raise ValueError("Nested scoped record")
                fields=d.get("fields")
                if not isinstance(fields,dict) or id in rows:raise ValueError("Malformed scoped record")
                if p==r.dry.TARGET and r.dry.val(d,"schoolId")!=SCHOOL or p==r.dry.SOURCE and "schoolId" in fields and r.dry.val(d,"schoolId")!=SCHOOL:raise ValueError("Foreign school record")
                rows[id]=fields
            if len(rows)>(100 if c=="attendance" else 1000):raise ValueError("Scoped cap")
            result[(p,c)]=rows
    return result
def recover(rows):
    # A unique local namespace prevents collisions with earlier emulator tests.
    import secrets
    label="private-"+secrets.token_hex(12)
    counts={}
    writes=[]
    for (p,c),items in rows.items():
        counts[("source" if p==r.dry.SOURCE else "target")+"_"+c]=len(items)
        for id,fields in items.items():
            name=r.NS[p]+"/runs/"+label+"/"+c+"/"+id
            # Typed reference fields are rejected, rather than silently redirected.
            def guard(value):
                if isinstance(value,dict):
                    if "referenceValue" in value:raise ValueError("Scoped reference needs separate recovery")
                    for x in value.values():guard(x)
                elif isinstance(value,list):
                    for x in value:guard(x)
            guard(fields)
            writes.append({"update":{"name":name,"fields":fields},"currentDocument":{"exists":False}})
    if not writes:raise ValueError("No scoped records")
    groups=[];group=[]
    for w in writes:
        if len(canonical({"writes":[w]}).encode())>4*1024*1024:raise ValueError("Oversize record")
        if len(group)>=40 or len(canonical({"writes":group+[w]}).encode())>4*1024*1024:
            groups.append(group);group=[]
        group.append(w)
    if group:groups.append(group)
    # All fields and all batches validated before the first local write.
    for batch in groups:r.call("POST",r.ROOT+":commit",{"writes":batch})
    # Verify every record, preserving original typed Unicode and values.
    for w in writes:
        expected=w["update"];actual=r.call("GET",expected["name"])
        if not actual or actual.get("name")!=expected["name"] or canonical(actual.get("fields"))!=canonical(expected["fields"]):raise ValueError("Exact restored fields differ")
    return {"counts":counts,"restored":len(writes),"batches":len(groups),"scope":"attendance and cdc_observations only","exact_emulator_restore":True,"live_writes":0,"full_backup_restore_verified":False,"auth_restore_verified":False,"storage_restore_verified":False,"publication_authorized":False}
def fixture():
    stamp="2026-12-01T00:00:00Z"
    out={}
    for p in r.backup.PROJECTS:
        base="" if p==r.dry.SOURCE else "schools/"+SCHOOL+"/"
        def doc(path,fields):
            return {"name":r.dry.root(p)+path,"updateTime":stamp,"fields":fields}
        s=lambda x:{"stringValue":x}
        docs=[doc("school_settings/s",{"iemisCode":s(SCHOOL)})] if p==r.dry.SOURCE else [doc("schools/"+SCHOOL,{"id":s(SCHOOL),"active":{"booleanValue":True},"rosterManifestMode":s("ready")})]
        for c in COLLECTIONS:
            docs.append(doc(base+c+"/sample",{"value":{"integerValue":"0"},"feedback":s("थप सहायता"),**({"schoolId":s(SCHOOL)} if p==r.dry.TARGET else {})}))
        docs.append(doc(base+"marks/never",{"score":{"integerValue":"10"}}))
        out[p]={"readTime":stamp,"documents":docs,"collectionCounts":dict(Counter(d["name"].rsplit("/",1)[0] for d in docs)),"users":[],"missingAncestors":[]}
    return out
def main():
    if os.environ.get("FIRESTORE_EMULATOR_HOST") not in ("127.0.0.1:8081","localhost:8081"):
        raise ValueError("Exact isolated local emulator required")
    if sys.argv[1:]==["--self-test"]:
        data=fixture()
        rows=scoped(data)
        assert len(rows)==4 and sum(map(len,rows.values()))==4
        bad=deepcopy(data);bad[r.dry.TARGET]["documents"][1]["fields"]["schoolId"]={"stringValue":"999999"}
        try:scoped(bad)
        except ValueError:pass
        else:raise AssertionError("Foreign record accepted")
        assert recover(rows)["restored"]==4
        print("PASS synthetic scoped actual-file recovery logic; no marks or live writes")
        return
    if os.environ.get("CI") or os.environ.get("GITHUB_ACTIONS"):raise ValueError("Private backup forbidden in CI")
    if len(sys.argv)!=3:raise ValueError("Backup path and exact encrypted SHA256 required")
    path=Path(sys.argv[1]).expanduser()
    if path.is_symlink() or not path.is_file() or path.stat().st_mode&0o077:raise ValueError("Backup file not private")
    if path.stat().st_size>97*1024*1024:raise ValueError("Backup size limit")
    digest=hashlib.sha256(path.read_bytes()).hexdigest()
    if digest!=sys.argv[2]:raise ValueError("Backup ciphertext digest mismatch")
    warnings.simplefilter("error",getpass.GetPassWarning)
    data=r.dry.open_backup(path,getpass.getpass("Private backup passphrase: "))
    report=recover(scoped(data))
    print("PRIVATE SCOPED RESTORE: "+json.dumps(report,sort_keys=True))
    print("ENCRYPTED BACKUP SHA256: "+digest)
    print("SOURCE READ TIME: "+data[r.dry.SOURCE]["readTime"])
    print("TARGET READ TIME: "+data[r.dry.TARGET]["readTime"])
    print("FIREBASE LIVE WRITES: ZERO; PRIVATE SCOPE ONLY; NO MARKS PUBLICATION")
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        # Never echo private paths, fields, HTTP response bodies or exceptions.
        print("SCOPED RESTORE STOPPED:",type(e).__name__,file=sys.stderr)
        sys.exit(1)
