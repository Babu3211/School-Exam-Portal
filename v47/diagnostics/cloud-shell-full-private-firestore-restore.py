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

# Firestore REST Value is a typed union. Compare equivalent wire encodings,
# never coerce between types or silently round timestamps/numbers.
import base64, math, re
from datetime import datetime, timezone
class RestoreMismatch(ValueError):
    pass
def fields_key(fields):
    if not isinstance(fields,dict):raise RestoreMismatch("invalid fields envelope")
    return tuple(sorted((k,value_key(v)) for k,v in fields.items()))
def value_key(v):
    if not isinstance(v,dict) or len(v)!=1:raise RestoreMismatch("invalid typed value")
    kind,x=next(iter(v.items()))
    if kind=="mapValue":
        if not isinstance(x,dict) or set(x)-{"fields"}:raise RestoreMismatch("invalid map encoding")
        return kind,fields_key(x.get("fields",{}))
    if kind=="arrayValue":
        if not isinstance(x,dict) or set(x)-{"values"} or not isinstance(x.get("values",[]),list):raise RestoreMismatch("invalid array encoding")
        return kind,tuple(value_key(item) for item in x.get("values",[]))
    if kind=="timestampValue":
        m=re.fullmatch(r"(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?(Z|[+-]\d\d:\d\d)",x) if isinstance(x,str) else None
        if not m:raise RestoreMismatch("invalid timestamp encoding")
        instant=datetime.fromisoformat(m[1]+("+00:00" if m[3]=="Z" else m[3])).astimezone(timezone.utc)
        return kind,instant,int((m[2] or "").ljust(9,"0"))
    if kind=="integerValue":
        if type(x) is int:n=x
        elif isinstance(x,str) and re.fullmatch(r"-?(?:0|[1-9]\d*)",x):n=int(x)
        else:raise RestoreMismatch("invalid integer encoding")
        if not -(2**63)<=n<2**63:raise RestoreMismatch("integer out of range")
        return kind,n
    if kind=="doubleValue":
        if isinstance(x,str) and x in ("NaN","Infinity","-Infinity"):return kind,x
        if type(x) not in (float,int) or not math.isfinite(x):raise RestoreMismatch("invalid double encoding")
        # Compare IEEE-754 double values, preserving signed zero.
        return kind,float(x).hex()
    if kind=="nullValue":
        if x is not None and x!="NULL_VALUE":raise RestoreMismatch("invalid null encoding")
        return kind,None
    if kind=="booleanValue":
        if type(x) is not bool:raise RestoreMismatch("invalid boolean encoding")
        return kind,x
    if kind=="bytesValue":
        if not isinstance(x,str):raise RestoreMismatch("invalid bytes encoding")
        return kind,base64.b64decode(x,validate=True)
    if kind=="geoPointValue":
        if not isinstance(x,dict) or set(x)-{"latitude","longitude"}:raise RestoreMismatch("invalid geographic encoding")
        lat,lon=x.get("latitude",0),x.get("longitude",0)
        if type(lat) not in (float,int) or type(lon) not in (float,int) or not -90<=lat<=90 or not -180<=lon<=180:raise RestoreMismatch("invalid geographic coordinates")
        return kind,float(lat).hex(),float(lon).hex()
    if kind in ("stringValue","referenceValue"):
        if not isinstance(x,str):raise RestoreMismatch("invalid string or reference encoding")
        return kind,x
    raise RestoreMismatch("unknown Firestore value type")

def mismatch_category(a,b):
    # Aggregate reason categories only: never print field paths, names or values.
    if not isinstance(a,dict) or not isinstance(b,dict):return "fields envelope"
    if set(a)!=set(b):return "field inventory"
    def compare(x,y):
        if value_key(x)==value_key(y):return None
        k=next(iter(x));j=next(iter(y))
        if k!=j:return "value type"
        if k=="mapValue":
            return mismatch_category(x[k].get("fields",{}),y[k].get("fields",{}))
        if k=="arrayValue":
            u,v=x[k].get("values",[]),y[k].get("values",[])
            if len(u)!=len(v):return "array length"
            for i,z in enumerate(u):
                reason=compare(z,v[i])
                if reason:return reason
        return k
    for key in sorted(a):
        reason=compare(a[key],b[key])
        if reason:return reason
    return None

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
        if actual is None or actual.get("name")!=expected["name"]:
            raise RestoreMismatch("document identity")
        reason=mismatch_category(expected["fields"],actual.get("fields",{}))
        if reason:raise RestoreMismatch(reason)
    for path in missing:r.call("GET",quote(path,safe="/()"),expected=404)
    return {"documents":counts,"totalRestored":len(writes),"missingAncestorsVerified":len(missing),"batches":len(batches),"snapshotFirestoreRestoreVerified":True,"liveWrites":0,"authRestoreVerified":False,"storageRestoreVerified":False,"productionReleaseAuthorized":False}

def main():
    if os.environ.get("FIRESTORE_EMULATOR_HOST") not in ("127.0.0.1:8081","localhost:8081"):
        raise ValueError("Exact isolated local emulator required")
    if sys.argv[1:]==["--self-test"]:
        equivalent=[
            ({"mapValue":{}},{"mapValue":{"fields":{}}}),
            ({"arrayValue":{"values":[]}},{"arrayValue":{}}),
            ({"doubleValue":12},{"doubleValue":12.0}),
            ({"integerValue":"12"},{"integerValue":12}),
            ({"timestampValue":"2026-01-01T00:00:00.120000000Z"},{"timestampValue":"2026-01-01T00:00:00.12Z"}),
            ({"nullValue":None},{"nullValue":"NULL_VALUE"}),
            ({"geoPointValue":{"latitude":0,"longitude":23}},{"geoPointValue":{"longitude":23.0}})
        ]
        for a,b in equivalent:assert mismatch_category({"v":a},{"v":b}) is None
        for a,b in [
            ({"integerValue":"12"},{"doubleValue":12}),
            ({"integerValue":"12"},{"integerValue":"13"}),
            ({"timestampValue":"2026-01-01T00:00:00.123456789Z"},{"timestampValue":"2026-01-01T00:00:00.123456Z"}),
            ({"stringValue":"1"},{"stringValue":"2"}),
            ({"referenceValue":"first"},{"referenceValue":"second"}),
            ({"arrayValue":{"values":[{"integerValue":"1"},{"integerValue":"2"}]}},{"arrayValue":{"values":[{"integerValue":"2"},{"integerValue":"1"}]}}),
            ({"doubleValue":-0.0},{"doubleValue":0.0}),
            ({"mapValue":{"fields":{"a":{"nullValue":None}}}},{"mapValue":{}})
        ]:assert mismatch_category({"v":a},{"v":b}) is not None
        assert mismatch_category({"a":{"integerValue":"1"}},{})=="field inventory"
        data=r.fixture()
        data[r.dry.SOURCE]["documents"][0]["fields"].update({
            "emptyMap":{"mapValue":{"fields":{}}},
            "emptyArray":{"arrayValue":{"values":[]}},
            "integralDouble":{"doubleValue":12.0},
            "null":{"nullValue":None},
            "fractionalTimestamp":{"timestampValue":"2026-01-01T00:00:00.120000000Z"}
        })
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
        if isinstance(e,RestoreMismatch):print("MISMATCH CATEGORY:",str(e),file=sys.stderr)
        sys.exit(1)
