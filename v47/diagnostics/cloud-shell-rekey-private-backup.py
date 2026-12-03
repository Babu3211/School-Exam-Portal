"""Owner-local re-encryption of an existing private snapshot; no cloud API calls.
Never output a passphrase, credential, identity, or snapshot field.
The original is retained until the owner verifies independent secure copies.
"""
import getpass, hashlib, importlib.util, os, stat, sys, tempfile, warnings
from pathlib import Path
HERE=Path(__file__).resolve().parent
def load(name,path):
    spec=importlib.util.spec_from_file_location(name,HERE/path)
    m=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m
backup=load("backup","cloud-shell-encrypted-backup.py")
dry=load("dry","cloud-shell-migration-dry-run.py")
def check(path,digest):
    if path.is_symlink() or not path.is_file() or stat.S_IMODE(path.stat().st_mode)&0o077 or path.stat().st_size>97*1024*1024:
        raise ValueError("Private file required")
    if hashlib.sha256(path.read_bytes()).hexdigest()!=digest:raise ValueError("Backup checksum mismatch")
def rekey(path,digest,dest,old,new):
    check(path,digest)
    if path.resolve()==dest.resolve() or len(new)<16 or old==new:raise ValueError("Distinct new passphrase and output required")
    data=dry.open_backup(path,old)
    if set(data)!=set(backup.PROJECTS):raise ValueError("Wrong snapshot")
    for p in backup.PROJECTS:dry.verify(p,data[p])
    result=backup.seal_backup(data,new)
    fd=None
    created=False
    try:
        fd=os.open(dest,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
        created=True
        with os.fdopen(fd,"wb") as f:
            fd=None
            f.write(result);f.flush();os.fsync(f.fileno())
        newdigest=backup.verify_written_backup(dest,data,new)
        check(path,digest)
    except BaseException:
        if fd is not None:os.close(fd)
        if created:dest.unlink(missing_ok=True)
        raise
    return newdigest, {p:{"documents":len(data[p]["documents"]),"authAccounts":len(data[p]["users"]),"authHashesPresent":sum(bool(u.get("passwordHash")) for u in data[p]["users"]),"authHashConfigPresent":bool(data[p].get("hashConfig",{}).get("signerKey"))} for p in backup.PROJECTS}
def selftest():
    data={p:{"readTime":"2026-01-01T00:00:00Z","documents":[],"missingAncestors":[],"collectionCounts":{},"users":[],"hashConfig":{}} for p in backup.PROJECTS}
    with tempfile.TemporaryDirectory() as td:
        path=Path(td)/"old.enc";dest=Path(td)/"new.enc"
        raw=backup.seal_backup(data,"synthetic-old-passphrase")
        path.write_bytes(raw);path.chmod(0o600)
        digest=hashlib.sha256(raw).hexdigest()
        nd,_=rekey(path,digest,dest,"synthetic-old-passphrase","synthetic-new-passphrase")
        assert nd!=digest and path.read_bytes()==raw
        assert dry.open_backup(dest,"synthetic-new-passphrase")==data
        try:rekey(path,digest,dest,"synthetic-old-passphrase","synthetic-another-passphrase")
        except FileExistsError:pass
        else:raise AssertionError("Existing output overwritten")
        assert dry.open_backup(dest,"synthetic-new-passphrase")==data
    print("PASS synthetic re-encryption, exact reopen, source retained, no overwrite")
def main():
    if sys.argv[1:]==["--self-test"]:selftest();return
    if os.environ.get("CI") or os.environ.get("GITHUB_ACTIONS"):raise ValueError("Private backup forbidden in CI")
    if len(sys.argv)!=3 or not sys.stdin.isatty():raise ValueError("Owner-local terminal required")
    warnings.simplefilter("error",getpass.GetPassWarning)
    os.umask(0o077)
    path=Path(sys.argv[1]).expanduser()
    digest=sys.argv[2]
    check(path,digest)
    dest=path.with_name(path.stem+"-rekeyed.enc")
    if dest.exists() or dest.is_symlink():raise FileExistsError("Output already exists")
    old=getpass.getpass("Existing backup passphrase: ")
    # Authenticate the old snapshot before asking for a replacement passphrase.
    data=dry.open_backup(path,old)
    if set(data)!=set(backup.PROJECTS):raise ValueError("Wrong snapshot")
    for p in backup.PROJECTS:dry.verify(p,data[p])
    del data
    print("EXISTING BACKUP AUTHENTICATION: PASS")
    for _ in range(3):
        new=getpass.getpass("New unique passphrase (16+ characters): ")
        if len(new)<16:
            print("New passphrase is shorter than 16 characters. Try again.")
            continue
        if new==old:
            print("New passphrase must differ from the old one. Try again.")
            continue
        if new!=getpass.getpass("Repeat new passphrase: "):
            print("New passphrases do not match. Try again.")
            continue
        break
    else:raise ValueError("New passphrase validation failed after three attempts")
    nd,counts=rekey(path,digest,dest,old,new)
    print("REKEY AND EXACT SNAPSHOT REOPEN: PASS")
    print("NEW ENCRYPTED SHA256:",nd)
    print("NEW FILE:",dest.name)
    for p,info in counts.items():print("SNAPSHOT INVENTORY:",p,info)
    print("ORIGINAL RETAINED; ZERO LIVE WRITES; AUTH INVENTORY ONLY; STORAGE NOT BACKED UP; NO RELEASE APPROVAL")
if __name__=="__main__":
    try:main()
    except (Exception,KeyboardInterrupt) as e:
        print("PRIVATE REKEY STOPPED:",type(e).__name__,file=sys.stderr)
        if type(e).__name__=="InvalidTag":print("REASON: Existing passphrase or encrypted authentication failed.",file=sys.stderr)
        elif str(e) in {"Private file required","Backup checksum mismatch","Distinct new passphrase and output required","Wrong snapshot","Output already exists","Owner-local terminal required","New passphrase validation failed after three attempts","Invalid snapshot inventory","Collection count mismatch","Private backup forbidden in CI"}:print("REASON:",str(e),file=sys.stderr)
        sys.exit(1)
