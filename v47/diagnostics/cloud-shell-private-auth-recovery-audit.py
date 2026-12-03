"""Private offline Auth import-material validation; NOT an Auth restore.
No credentials, cloud requests, plaintext export, emulator users or login attempts.
Use only the owner-local authenticated encrypted backup; print aggregates.
"""
import getpass, hashlib, importlib.util, json, os, stat, sys, warnings
from pathlib import Path
HERE=Path(__file__).resolve().parent
def load(name,file):
    spec=importlib.util.spec_from_file_location(name,HERE/file)
    m=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m
dry=load("dry","cloud-shell-migration-dry-run.py")
auth=load("auth","cloud-shell-import-auth.py")
def audit_project(snapshot):
    users=snapshot["users"]
    if not isinstance(users,list) or not 0<len(users)<=3000:raise ValueError("Invalid account inventory")
    ids,emails=auth.index(users)
    cfg=auth.config(snapshot["hashConfig"])
    if not 0<cfg["rounds"]<=32 or not 1<=cfg["memoryCost"]<=20:raise ValueError("Unsupported hash cost")
    counts={"accounts":len(users),"hashAndSaltValidated":0,"passwordImportPayloadValidated":0,"separateProviderOrPrivilegeReview":0,"invalidImportMaterial":0}
    for u in users:
        try:
            h=auth.b64(u.get("passwordHash"));s=auth.b64(u.get("salt"))
            if len(auth.base64.b64decode(h))<16:raise ValueError("Unexpected hash length")
            counts["hashAndSaltValidated"]+=1
        except Exception:
            counts["invalidImportMaterial"]+=1
            continue
        try:
            c=auth.claims(u)
            if not isinstance(c,dict):raise ValueError("Invalid custom claims")
            if u.get("mfaInfo") or u.get("phoneNumber") or u.get("tenantId") or c or u.get("customAuth") or u.get("emailLinkSignin") or any(x.get("providerId")!="password" for x in (u.get("providerUserInfo") or [])):
                counts["separateProviderOrPrivilegeReview"]+=1
                continue
            p=auth.payload(u)
            # Roundtrip the import representation; compare exact decoded credentials
            # and account metadata, never print or persist any actual payload.
            q=json.loads(json.dumps(p,allow_nan=False))
            if q["localId"]!=u["localId"] or q["email"]!=u["email"] or q["passwordHash"]!=h or q["salt"]!=s or q["disabled"]!=bool(u.get("disabled")) or q["emailVerified"]!=bool(u.get("emailVerified")):raise ValueError("Import encoding mismatch")
            counts["passwordImportPayloadValidated"]+=1
        except Exception:
            counts["invalidImportMaterial"]+=1
    return {**counts,"hashConfigValidated":True}
def audit(data):
    if set(data)!={dry.SOURCE,dry.TARGET}:raise ValueError("Unexpected snapshot projects")
    out={}
    for project,snapshot in data.items():
        dry.verify(project,snapshot)
        out[project]=audit_project(snapshot)
    return out
def self_test():
    user={"localId":"synthetic","email":"synthetic@example.test","passwordHash":"QUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUE=","salt":"-w","providerUserInfo":[{"providerId":"password"}]}
    c={"algorithm":"SCRYPT","signerKey":"QUFBQUFBQUFBQUFBQUFBQQ==","saltSeparator":"","rounds":8,"memoryCost":14}
    s={"users":[user],"hashConfig":c}
    assert audit_project(s)["passwordImportPayloadValidated"]==1
    assert audit_project({**s,"users":[{**user,"customAttributes":'{"admin":true}'}]})["separateProviderOrPrivilegeReview"]==1
    assert audit_project({**s,"users":[{**user,"passwordHash":"REDACTED"}]})["invalidImportMaterial"]==1
    for bad in [{**s,"users":[user,user]},{**s,"hashConfig":{**c,"algorithm":"OTHER"}}]:
        try:audit_project(bad)
        except ValueError:pass
        else:raise AssertionError("Invalid recovery inventory accepted")
    print("PASS synthetic Auth import material, metadata, invalid hashes, duplicate identities and privileged review")
def main():
    if sys.argv[1:]==["--self-test"]:self_test();return
    if os.environ.get("CI") or os.environ.get("GITHUB_ACTIONS"):raise ValueError("Private Auth audit forbidden in CI")
    if len(sys.argv)!=3 or not sys.stdin.isatty():raise ValueError("Private owner-local terminal required")
    warnings.simplefilter("error",getpass.GetPassWarning)
    path=Path(sys.argv[1]).expanduser()
    if path.is_symlink() or not path.is_file() or stat.S_IMODE(path.stat().st_mode)&0o077 or path.stat().st_size>97*1024*1024:raise ValueError("Private file required")
    if hashlib.sha256(path.read_bytes()).hexdigest()!=sys.argv[2]:raise ValueError("Backup checksum mismatch")
    data=dry.open_backup(path,getpass.getpass("New backup passphrase: "))
    result=audit(data)
    print("PRIVATE AUTH RECOVERY MATERIAL:",json.dumps(result,sort_keys=True))
    print("OFFLINE ONLY; ZERO LIVE WRITES; NO HASHES OR IDENTITIES EXPORTED; AUTH RESTORE AND SIGN-IN NOT VERIFIED")
    if any(x["invalidImportMaterial"] or x["hashAndSaltValidated"]!=x["accounts"] or x["passwordImportPayloadValidated"]+x["separateProviderOrPrivilegeReview"]!=x["accounts"] for x in result.values()):raise ValueError("Incomplete import material")
    print("AUTH RECOVERY MATERIAL VALIDATED: PASS")
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        print("PRIVATE AUTH AUDIT STOPPED:",type(e).__name__,file=sys.stderr)
        sys.exit(1)
