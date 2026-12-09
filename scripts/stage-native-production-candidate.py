"""Stage a native candidate against the approved main snapshot, never deploy.
Only reviewed importer deltas are taken from the signed QA source. Fail closed
on merge conflict, configuration drift, or a preview-only native origin.
"""
import pathlib, subprocess, tempfile, re, json, hashlib
root=pathlib.Path.cwd()
base="94eb84c79f8de3c34dfbb548f4c79a9bd10f62b7"
qa="89d8f2b9970529d4c0327aef92c7c49eec1a22c7"
main="2a95258b32835c7ffe036a5d4bab225a2e2a02e7"
preview="exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app"
live="exam-portal-smss-95016.web.app"
def git(*args): return subprocess.check_output(["git",*args])
def at(rev,p): return git("show",rev+":"+p)
assert git("rev-parse","HEAD").decode().strip()==main
def put(p,b):
    target=root/p
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_bytes(b)
def replace(p,a,b):
    target=root/p
    s=target.read_text()
    assert a in s,(p,a)
    target.write_text(s.replace(a,b))
def merge(p,theirs=None):
    with tempfile.TemporaryDirectory() as d:
        paths=[pathlib.Path(d)/n for n in ("ours","base","theirs")]
        for f,b in zip(paths,[at(main,p),at(base,p),at(qa,p) if theirs is None else theirs]): f.write_bytes(b)
        result=subprocess.run(["git","merge-file","-p",*map(str,paths)],capture_output=True)
        assert result.returncode==0, "Manual conflict review required: "+p
        put(p,result.stdout)
# Explicit delta only. No rules, auth configuration, salary or other modules.
for p in ("iemis-direct-saved-marks.js","iemis-direct-attendance.js","iemis-inline-importer.js"):
    put(p,at(qa,p))
merge("iemis-importer/transfer.js")
# The reviewed ZIP is an internal build input, not a hosted download.
archive="downloads/SMSS-IEMIS-V46-Inline-Preview-v1.7.0.zip"
raw=at(qa,archive)
assert hashlib.sha256(raw).hexdigest()=="2ce868cb7539883c004f7de568a1468df60938ead5f15acdf6e67bab437bc893"
put(archive,raw)

# Keep main's independent update startup block rather than inserting it twice.
q=at(qa,"index.html").decode()
q,n=re.subn(r'<script type="module">\s*import \{checkAndroidUpdate\} from [\x27"]\./android-update-notice\.mjs[\x27"];\s*void checkAndroidUpdate\(\);\s*</script>\s*', "",q)
assert n==1, "QA startup hook changed"
merge("index.html",q.encode())
# Do not ship QA extension binaries or advertise them as production downloads.
p=root/"index.html"
s=p.read_text()
s,n=re.subn(r'<a href=\\"downloads/SMSS-IEMIS-V46-Inline-Preview-v1\.7\.0\.zip\\" download>Download Extension V1\.7\.0</a> · <a href=\\"downloads/SMSS-IEMIS-V46-Fill-QA-v1\.7\.1\.zip\\" download>Download V1\.7\.1 Fill QA</a> · Chrome/Edge मा स्थापना गर्नुहोस्।', "Desktop Extension release pending verification.",s)
assert n==1,"Desktop link anchor changed"
# Preserve separate menus and the admin authorization. Desktop QA transport is not enabled.
s=s.replace(preview,live)
assert s.count("void checkAndroidUpdate()")==1
p.write_text(s)
paths=git("ls-tree","-r","--name-only",qa,"mobile-iemis-connector").decode().splitlines()
for p in paths:
    if p.startswith("mobile-iemis-connector/ios/") or "/tests/" in p or p.endswith("patch-compatible-upgrade.mjs") or p.endswith("README.md"): continue
    put(p,at(qa,p))
for p in ("mobile-iemis-connector/preview.mjs","mobile-iemis-connector/portal-entry.mjs","mobile-iemis-connector/build-mobile-refresh.mjs","mobile-iemis-connector/android/ConnectorBrowser.java"):
    replace(p,preview,live)
# Do not advertise this pre-release as official; no shortcuts or debug installs.
p=root/"mobile-iemis-connector/android/patch-preview.mjs"
s=p.read_text()
s=s.replace(preview,live)
p.write_text(s)
cfg=json.loads((root/"android-app/capacitor.config.json").read_text())
assert cfg["appId"]=="com.smss.examportal" and cfg["server"]["url"]=="https://"+live+"/" and not cfg["server"].get("allowNavigation")
pkg=json.loads((root/"android-app/package.json").read_text())
pkg["dependencies"]["@capacitor/app"]="^7.0.0"
(root/"android-app/package.json").write_text(json.dumps(pkg,indent=2)+"\n")
# Keep main's SW logic, add only existing importer assets from QA.
p=root/"sw.js"
s=p.read_text()
q=at(qa,"sw.js").decode()
for line in q.splitlines():
    if re.match(r"  '\./(?:mobile-iemis-connector/|iemis-inline-importer\.js|iemis-direct-)",line) and line not in s:
        asset=line.strip().strip(",").strip("'").split("?")[0]
        assert (root/asset).is_file(),asset
        s=s.replace("const APP_SHELL = [","const APP_SHELL = [\n"+line,1)
s,n=re.subn(r"const CACHE_NAME = '[^']+';","const CACHE_NAME = 'smss-pwa-v46-native-production-candidate';",s,count=1)
assert n==1 and "android-update.json" in s
p.write_text(s)
for p in ("firestore.rules","firebase.json","android-update.json","android-update-notice.mjs","android-app/capacitor.config.json"):
    assert (root/p).read_bytes()==at(main,p),p
assert json.loads((root/"android-update.json").read_text())["enabled"] is False
print("Staged native candidate only: main configuration preserved, exact production origin, updater still disabled, desktop QA downloads excluded.")
