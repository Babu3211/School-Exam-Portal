# Build an offline, manual-only hosting tree. Never deploy from this script.
import pathlib, subprocess, tarfile, io, shutil, re, sys, json
root=pathlib.Path.cwd()
out=pathlib.Path(sys.argv[1]).resolve()
if out.exists(): raise SystemExit('Output must not already exist')
main='d59f5033b23d676a0b6cfb7843369ce011753db8'
source='433a1dc4fad3352d92c68adc71e6f7a244c4577c'
def git(*args): return subprocess.check_output(['git',*args])
out.mkdir(parents=True)
# Start from the current audited production baseline, not a wholesale QA merge.
with tarfile.open(fileobj=io.BytesIO(git('archive',main))) as t:
    t.extractall(out,filter='data')
# No native source, build workflows, rules or deployment credentials in package.
for n in ['.github','docs','android-app','mobile-iemis-connector','scripts','firestore.rules','firebase.json','package.json','package-lock.json','README.md','.firebaserc']:
    p=out/n
    if p.is_dir(): shutil.rmtree(p)
    elif p.exists(): p.unlink()
files=['index.html','sw.js','iemis-importer/transfer.js','iemis-direct-saved-marks.js','iemis-direct-attendance.js','mobile-iemis-connector/portal-entry.mjs','mobile-iemis-connector/portal-session.mjs','mobile-iemis-connector/manual-workbook.mjs','mobile-iemis-connector/preview.mjs']
for f in files:
    p=out/f;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(git('show',source+':'+f))
def edit(f,fn):
    p=out/f;p.write_text(fn(p.read_text()),encoding='utf-8')
def once(s,a,b):
    assert s.count(a)==1, a
    return s.replace(a,b,1)
def index(s):
    # Classic scripts execute before the deferred Firebase module defines role helpers.
    # The authenticated onAuthStateChanged callback already renders the first permitted page.
    # Do not render or expose any dashboard while authentication is still starting.
    s=once(s,'function render(p){if(!names[p])return;', 'function render(p){if(typeof window.roleHas!=="function"||typeof window.isAdmin!=="function")return;if(!names[p])return;')
    s=once(s,'if(goButton){render(goButton.dataset.go);}});render("dashboard");','if(goButton){render(goButton.dataset.go);}});')
    assert 'window.isAdmin=isAdmin;' in s and 'window.roleHas=roleHas;' in s
    assert 'render(rolePageAllowed(window.currentPage||"dashboard")?window.currentPage||"dashboard":"dashboard");' in s
    s=once(s,'<button data-page="iemis-importer" style="display:none">Mark Importer Desktop</button>','')
    s=once(s,'import {mountInlineImporter} from "./iemis-inline-importer.js?v=171.qa1";\n','')
    s=once(s,'import {mountNativeCaptureReview} from "./mobile-iemis-connector/capture-review.mjs?v=2";\n','')
    lines=s.splitlines(keepends=True)
    prefixes=('const mountV46DesktopImporter=','if(location.origin==="https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app")Object.defineProperty(globalThis,"__SMSS_IEMIS_MOBILE_SESSION_V1__"','if(!Object.hasOwn(globalThis,"__SMSS_IEMIS_READ_SAVED_V1__"))','Object.defineProperty(globalThis,"__SMSS_IEMIS_PROVIDER_REVISION__"')
    for prefix in prefixes:
        assert sum(l.startswith(prefix) for l in lines)==1,prefix
    lines=[l for l in lines if not l.startswith(prefixes)]
    assert sum(l.startswith('if(p==="iemis-importer")h=') for l in lines)==1
    s=''.join('if(p==="iemis-importer")h=head("Desktop Importer","Not part of this isolated manual preview");\n' if l.startswith('if(p==="iemis-importer")h=') else l for l in lines)
    s=once(s,'if(page==="iemis-importer")return document.getElementById("inlineIemisRoot")&&!document.getElementById("mobileIemisRoot")?mountV46DesktopImporter():()=>{};','if(page==="iemis-importer")return ()=>{};')
    assert 'manualOnly:true' in s and 'rolePageAllowed("iemis-importer")&&location.origin==="https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app"' in s
    for token in ['mountNativeCaptureReview','mountV46DesktopImporter','__SMSS_IEMIS_READ_SAVED_V1__','__SMSS_IEMIS_MOBILE_SESSION_V1__','SMSS-IEMIS-V46-Fill-QA-v1.7.1.zip']:
        assert token not in s,token
    return s
edit('index.html',index)
# Retain only the exact existing validation function, not desktop transport.
inline=git('show',source+':iemis-inline-importer.js').decode()
validator=inline[inline.index('export function validateTarget('):inline.index('// The context and both header rows')]
(out/'iemis-inline-importer.js').write_text(validator,encoding='utf-8')
def portal(s):
    start=s.index('export function mobileCapability(env){')
    end=s.index('// Only the exact isolated preview',start)
    s=s[:start]+"""export function mobileCapability(env){
 const ua=env?.navigator?.userAgent||'';
 const mobile=/Android|iPhone|iPad|iPod/i.test(ua)||env?.navigator?.platform==='MacIntel'&&env.navigator.maxTouchPoints>1;
 return {kind:mobile?'mobile-web':'desktop'};
}
"""+s[end:]
    start=s.index(" if(cap.kind==='native-browser'){")
    end=s.index(" open.classList.add('mobile-secondary')",start)
    part=s[start:end]
    marker=" }else{\n"
    assert part.count(marker)==1
    manual=part.split(marker)[1]
    assert manual.endswith(" }\n")
    s=s[:start]+manual[:-3]+s[end:]
    s=once(s," let nativeFill=false;\n","")
    s=once(s," const readyNotice='परीक्षण App: Native Marks Review बाट IEMIS Login, Load, Review र Fill परीक्षण गर्नुहोस्। Save IEMIS मै गर्नुहोस्।';\n","")
    assert 'fillReviewedMarks' not in s and 'SmssIemisBrowser' not in s
    return s
edit('mobile-iemis-connector/portal-entry.mjs',portal)
def sw(s):
    s=once(s,"smss-pwa-v171-manual-mobile-qa1","smss-pwa-v171-manual-only-staged1")
    lines=s.splitlines(keepends=True)
    s=''.join(l for l in lines if not any(k in l for k in ['capture-review.mjs','mobile-fill-handoff.mjs','fill-handoff.mjs']))
    return s
edit('sw.js',sw)
# Exclude QA desktop extension bundles; baseline desktop source is unchanged.
for p in (out/'downloads').glob('*Fill-QA*'): p.unlink()
for f in ['index.html','sw.js','iemis-inline-importer.js','mobile-iemis-connector/portal-entry.mjs']:
    assert (out/f).is_file()
assert not (out/'mobile-iemis-connector/android').exists()
assert not (out/'mobile-iemis-connector/ios').exists()
assert not (out/'mobile-iemis-connector/capture-review.mjs').exists()
# All precached assets must exist on disk (queries are cache keys, not paths).
for item in re.findall(r"^\s*'(\./[^']*)',?$",(out/'sw.js').read_text(),re.M):
    p=item.split('?')[0]
    assert (out/p).exists(),item
# Syntax of full app and all newly staged module sources.
subprocess.run(['node',str(root/'scripts/check-inline-js.mjs')],cwd=out,check=True)
# .js uses ESM; check text using stdin without requiring package.json on Hosting.
for f in ['sw.js','iemis-inline-importer.js','iemis-direct-saved-marks.js','iemis-direct-attendance.js','mobile-iemis-connector/portal-entry.mjs','mobile-iemis-connector/manual-workbook.mjs','mobile-iemis-connector/preview.mjs','mobile-iemis-connector/portal-session.mjs']:
    subprocess.run(['node','--input-type=module','--check'],input=(out/f).read_bytes(),check=True)
print('PASS: complete baseline-derived manual staging tree; no candidate native or desktop transport, no deployment.')
