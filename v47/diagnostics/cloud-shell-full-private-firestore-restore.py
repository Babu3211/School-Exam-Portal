"""Owner-local full Firestore snapshot recovery rehearsal, not live restore.
Private encrypted backup never goes to CI or external services. Auth hashes
and Storage are not restored. A unique local namespace is used on each run.
"""
import getpass, hashlib, importlib.util, json, os, secrets, stat, sys, warnings
from copy import deepcopy
from pathlib import Path
from urllib.parse import quote
HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("rehearsal",HERE/"test-migration-backup-restore-emulator.py")
r=importlib.util.module_from_spec(spec)
spec.loader.exec_module(r)

def canonical(v):
    return json.dumps(v,sort_keys=True,ensure_ascii=False,allow_nan=False,separators=(",",":"))

def plan(data,label):
    if set(data)!=set(r.backup.PROJECTS) or not isinstance(label,str) or len(label)!=24 or any(c not in "0123456789abcdef" for c in label):
        raise ValueError("Invalid snapshot or rehearsal namespace")
    ns={p:r.NS[p]+"/runs/"+label for p in r.backup.PROJECTS}
    def destination(p,name):
        if not isinstance(name,str) or not name.startswith(r.dry.root(p)):
            raise ValueError("Foreign document reference")
        parts=name[len(r.dry.root(p)):].split("/")
        if len(parts)%2 or not all(x and x not in (".","..") for x in parts):
            raise ValueError("Invalid document path")
        return ns[p]+"/"+"/".join(parts)
    def remap(p,value):
        if isinstance(value,list):return [remap(p,x) for x in value]
        if isinstance(value,dict):
            if set(value)=={"referenceValue"}:return {"referenceValue":destination(p,value["referenceValue"])}
            return {k:remap(p,v) for k,v in value.items()}
        return value
    writes=[];missing=[];counts={}
    for p in r.backup.PROJECTS:
        snapshot=data[p]
        r.dry.verify(p,snapshot)
        if len(snapshot["documents"])+len(snapshot.get("missingAncestors",[]))>5000:
            raise ValueError("Snapshot inventory cap")
        counts[p]=len(snapshot["documents"])
        for d in snapshot["documents"]:
            writes.append({"update":{"name":destination(p,d["name"]),"fields":remap(p,d.get("fields",{}))},"currentDocument":{"exists":False}})
        missing.extend(destination(p,n) for n in snapshot.get("missingAncestors",[]))
    if not writes:raise ValueError("No Firestore documents")
    batches=[];batch=[];size=0
    for w in writes:
        n=len(canonical(w).encode())
        if n>3*1024*1024:raise ValueError("Record exceeds rehearsal limit")
        if batch and (len(batch)>=40 or size+n>3*1024*1024):
            batches.append(batch);batch=[];size=0
        batch.append(w);size+=n
    if batch:batches.append(batch)
    return writes,missing,counts,batches

def recover(data):
    writes,missing,counts,batches=plan(data,secrets.token_hex(12))
    # Validate all inventory and reference paths before any emulator mutation.
    for batch in batches:r.call("POST",r.ROOT+":commit",{"writes":batch})
    for w in writes:
        expected=w["update"]
        actual=r.call("GET",quote(expected["name"],safe="/()"))
        if actual is None or actual.get("name")!=expected["name"] or canonical(actual.get("fields",{}))!=canonical(expected["fields"]):
            raise ValueError("Exact restored Firestore fields differ")
    for path in missing:r.call("GET",quote(path,safe="/()"),expected=404)
    return {"documents":counts,"totalRestored":len(writes),"missingAncestorsVerified":len(missing),"batches":len(batches),"snapshotFirestoreRestoreVerified":True,"liveWrites":0,"authRestoreVerified":False,"storageRestoreVerified":False,"productionReleaseAuthorized":False}

def main():
    if os.environ.get("FIRESTORE_EMULATOR_HOST") not in ("127.0.0.1:8081","localhost:8081"):
        raise ValueError("Exact isolated local emulator required")
    if sys.argv[1:]==["--self-test"]:
        data=r.fixture()
        label="0"*24
        w,missing,counts,batches=plan(data,label)
        assert len(w)==10 and len(missing)==2 and sum(counts.values())==10
        assert all(x["currentDocument"]=={"exists":False} for x in w)
        assert all("/runs/"+label+"/" in x["update"]["name"] for x in w)
        bad=deepcopy(data)
        bad[r.dry.TARGET]["documents"][0]["fields"]["foreign"]={"referenceValue":r.dry.root(r.dry.SOURCE)+"students/sample"}
        try:plan(bad,label)
        except ValueError:pass
        else:raise AssertionError("Foreign reference accepted")
        assert recover(data)["totalRestored"]==10
        print("PASS full synthetic Firestore snapshot recovery, namespaced references, missing ancestors and create-only writes")
        return
    if os.environ.get("CI") or os.environ.get("GITHUB_ACTIONS"):
        raise ValueError("Private backup forbidden in CI")
    if len(sys.argv)!=3:raise ValueError("Private backup path and exact encrypted SHA256 required")
    path=Path(sys.argv[1]).expanduser()
    if path.is_symlink() or not path.is_file() or stat.S_IMODE(path.stat().st_mode)&0o077 or path.stat().st_size>97*1024*1024:
        raise ValueError("Private backup file invalid")
    digest=hashlib.sha256(path.read_bytes()).hexdigest()
    if digest!=sys.argv[2]:raise ValueError("Backup digest mismatch")
    warnings.simplefilter("error",getpass.GetPassWarning)
    data=r.dry.open_backup(path,getpass.getpass("Private backup passphrase: "))
    report=recover(data)
    print("PRIVATE FIRESTORE RESTORE: "+canonical(report))
    print("ENCRYPTED BACKUP SHA256: "+digest)
    for p in r.backup.PROJECTS:print("SNAPSHOT READ TIME:",p,data[p]["readTime"])
    print("LOCAL EMULATOR ONLY; NO AUTH OR STORAGE RESTORE; ZERO LIVE WRITES; NO RELEASE APPROVAL")
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        # Do not print private paths, fields, or HTTP response bodies.
        print("PRIVATE RESTORE STOPPED:",type(e).__name__,file=sys.stderr)
        sys.exit(1)
