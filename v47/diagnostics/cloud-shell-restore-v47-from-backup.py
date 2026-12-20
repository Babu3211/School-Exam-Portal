"""Owner-run, create-only restore of the V47 Firestore project from a private
encrypted SMSS migration backup (cloud-shell-encrypted-backup.py format).

  python3 cloud-shell-restore-v47-from-backup.py ~/smss-migration/backup-X.enc          # inspect (read-only)
  python3 cloud-shell-restore-v47-from-backup.py ~/smss-migration/backup-X.enc --apply  # restore

* Runs only in the owner's Cloud Shell with the owner's gcloud credentials.
* Prints collection names and COUNTS only; never prints document IDs or values.
* Touches only project smss-exam-portal-v47. V46 is never written.
* Every write uses precondition exists=false: nothing existing is overwritten
  or deleted. Firebase Auth accounts are not touched.
* After writing, every restored document is read back and compared exactly.
"""
import getpass, json, os, re, subprocess, sys, warnings
from collections import Counter
from pathlib import Path
from urllib.parse import quote
import requests
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt

TARGET = "smss-exam-portal-v47"
SOURCE = "exam-portal-smss-95016"
MAGIC = b"SMSS-MIGRATION-V1"
BASE = "https://firestore.googleapis.com/v1/"
ROOT = f"projects/{TARGET}/databases/(default)/documents"

def open_backup(path, password):
    raw = Path(path).read_bytes()
    n = len(MAGIC)
    if len(raw) > 120 * 1024 * 1024 or len(raw) < n + 44 or not raw.startswith(MAGIC):
        raise SystemExit("Not an SMSS encrypted backup")
    key = Scrypt(salt=raw[n:n + 16], length=32, n=2 ** 17, r=8, p=1).derive(password.encode())
    try:
        plain = AESGCM(key).decrypt(raw[n + 16:n + 28], raw[n + 28:], raw[:n + 28])
    except Exception:
        raise SystemExit("Wrong password or damaged backup (nothing was changed)") from None
    return json.loads(plain)

def shape(name):
    rel = name[len(ROOT) + 1:].split("/")
    return "/".join(p if i % 2 == 0 else "{id}" for i, p in enumerate(rel[:-1]))

def canonical(v):
    return json.dumps(v, sort_keys=True, ensure_ascii=False, separators=(",", ":"))

def session():
    token = subprocess.check_output(["gcloud", "auth", "print-access-token"], text=True).strip()
    s = requests.Session()
    s.headers.update({"Authorization": "Bearer " + token, "x-goog-user-project": TARGET})
    return s

def live_root_collections(s):
    r = s.post(BASE + quote(ROOT, safe="/()") + ":listCollectionIds", json={"pageSize": 100}, timeout=60)
    if r.status_code != 200:
        raise SystemExit("Cannot read V47 Firestore (HTTP %d); nothing was changed" % r.status_code)
    return r.json().get("collectionIds", [])

def find_backups():
    """Try ONE passphrase on every backup file; read-only, prints file names only."""
    password = getpass.getpass("Backup passphrase: ")
    files = sorted(Path.home().joinpath("smss-migration").glob("*.enc"))
    opened = 0
    for f in files:
        try:
            b = open_backup(f, password)
        except SystemExit:
            print("no      " + f.name)
            continue
        opened += 1
        v47 = b.get(TARGET, {}) if isinstance(b, dict) else {}
        print("OPENS   %s  (V47 documents: %d, readTime: %s)" % (f.name, len(v47.get("documents", [])), v47.get("readTime")))
    print("\n%d of %d backup files open with this passphrase. Nothing was written." % (opened, len(files)))

def main():
    if os.environ.get("CI") or os.environ.get("GITHUB_ACTIONS"):
        raise SystemExit("Owner Cloud Shell only")
    if len(sys.argv) == 2 and sys.argv[1] == "--find":
        return find_backups()
    if len(sys.argv) not in (2, 3) or (len(sys.argv) == 3 and sys.argv[2] != "--apply"):
        raise SystemExit(__doc__)
    apply = len(sys.argv) == 3
    warnings.simplefilter("error", getpass.GetPassWarning)
    backup = open_backup(sys.argv[1], getpass.getpass("Backup passphrase: "))
    part = backup.get(TARGET)
    if not isinstance(part, dict) or not isinstance(part.get("documents"), list):
        raise SystemExit("This backup has no V47 section")
    docs = part["documents"]
    for d in docs:
        if not isinstance(d, dict) or not str(d.get("name", "")).startswith(ROOT + "/") or not isinstance(d.get("fields", {}), dict):
            raise SystemExit("Unexpected document outside V47; nothing was changed")
    if len({d["name"] for d in docs}) != len(docs):
        raise SystemExit("Duplicate documents in backup; nothing was changed")
    counts = Counter(shape(d["name"]) for d in docs)
    print("Backup readTime (V47):", part.get("readTime"))
    print("V47 documents in backup:", len(docs))
    for k, v in sorted(counts.items()):
        print("%7d  %s" % (v, k))
    if SOURCE in backup:
        print("(V46 section present:", len(backup[SOURCE].get("documents", [])), "documents; it is NOT written)")
    s = session()
    existing = live_root_collections(s)
    print("Live V47 root collections now:", len(existing))
    if not apply:
        print("\nINSPECT ONLY: nothing was written. Re-run with --apply to restore.")
        return
    if existing:
        raise SystemExit("Live V47 is not empty (%d root collections). Refusing; nothing was changed." % len(existing))
    expected = "RESTORE V47 %d" % len(docs)
    if input('Type exactly "%s" to restore: ' % expected).strip() != expected:
        raise SystemExit("Not confirmed; nothing was changed")
    commit = BASE + quote(f"projects/{TARGET}/databases/(default)", safe="/()") + "/documents:commit"
    done = 0
    for i in range(0, len(docs), 400):
        writes = [{"update": {"name": d["name"], "fields": d.get("fields", {})},
                   "currentDocument": {"exists": False}} for d in docs[i:i + 400]]
        r = s.post(commit, json={"writes": writes}, timeout=120)
        if r.status_code != 200:
            raise SystemExit("Commit stopped at %d/%d documents (HTTP %d). Earlier batches were written; "
                             "re-run inspect before retrying." % (done, len(docs), r.status_code))
        done += len(writes)
        print("Restored", done, "/", len(docs), flush=True)
    # Exact read-back verification.
    get = BASE + quote(f"projects/{TARGET}/databases/(default)", safe="/()") + "/documents:batchGet"
    want = {d["name"]: canonical(d.get("fields", {})) for d in docs}
    bad = 0
    names = list(want)
    for i in range(0, len(names), 100):
        r = s.post(get, json={"documents": names[i:i + 100]}, timeout=120)
        if r.status_code != 200:
            raise SystemExit("Read-back failed (HTTP %d); restore written, verification incomplete" % r.status_code)
        for line in r.json():
            found = line.get("found")
            if not found or canonical(found.get("fields", {})) != want.get(found.get("name")):
                bad += 1
    print("Read-back verified:", len(names) - bad, "/", len(names), "exact matches")
    if bad:
        raise SystemExit("%d documents differ; report this before using V47" % bad)
    print("RESTORE COMPLETE. Firebase Auth accounts were not changed.")

if __name__ == "__main__":
    main()
