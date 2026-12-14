"""Build a separate, preview-only V47 connector from exact V46 archive bytes.
No source mutation, credentials, network, Firebase calls, or native IEMIS Fill.
"""
import hashlib
import json
import pathlib
import sys
import zipfile

SOURCE_BLOB = "f59ba7ae89d77d3a1623ed5ef5e5f5e990ca0b28"
V46 = "https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app"
V47 = "https://smss-exam-portal-v47--v47-test-mkxgy83q.web.app"
IEMIS = "https://emis.cehrd.gov.np"
FILES = (
    "manifest.json", "content.js", "transfer.js", "bridge.js",
    "portal-relay.js", "vendor/exceljs.min.js", "vendor/EXCELJS-LICENSE.txt",
)
def require(ok, message):
    if not ok:
        raise RuntimeError(message)

def replace_exact(source, old, new, count=1):
    require(source.count(old) == count, "Unexpected source anchor: " + old[:80])
    return source.replace(old, new)

def main():
    archive, output = map(pathlib.Path, sys.argv[1:])
    raw = archive.read_bytes()
    actual = hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest()
    require(actual == SOURCE_BLOB, "Source archive is not exact pinned Git blob")
    output.mkdir(parents=True, exist_ok=False)
    with zipfile.ZipFile(archive) as z:
        require(len(z.namelist()) == len(set(z.namelist())), "Duplicate ZIP members")
        source = {}
        for name in FILES:
            member = z.getinfo("iemis-importer/" + name)
            require(0 < member.file_size < 2_000_000, "Invalid member size")
            source[name] = z.read(member)
    manifest = json.loads(source["manifest.json"])
    require(manifest["version"] == "1.7.0" and manifest["manifest_version"] == 3, "Unexpected source manifest")
    require(manifest["host_permissions"] == [V46+"/*", IEMIS+"/*"], "Unexpected source hosts")
    require(set(manifest["permissions"]) == {"scripting", "storage"}, "Unexpected privileges")
    manifest["name"] = "SMSS IEMIS Importer - V47 Preview Candidate"
    manifest["version_name"] = "1.7.0 V47 Preview Candidate"
    manifest["description"] = "Read-only V47 preview Fetch and Review. Native Fill and Save are disabled."
    manifest["host_permissions"] = [V47+"/*", IEMIS+"/*"]
    require(manifest["content_scripts"][1]["matches"] == [V46+"/*"], "Unexpected relay scope")
    manifest["content_scripts"][1]["matches"] = [V47+"/*"]
    source["manifest.json"] = (json.dumps(manifest, indent=2)+"\n").encode()
    bridge = source["bridge.js"].decode("utf-8")
    bridge = replace_exact(bridge, "const PORTALS={v46:'"+V46+"'};", "const PORTALS={v47:'"+V47+"'};")
    bridge = bridge.replace("smss-v46-", "smss-v47-").replace("PORTALS.v46", "PORTALS.v47")
    require(V46 not in bridge and "PORTALS.v46" not in bridge, "Legacy portal remains")
    source["bridge.js"] = bridge.encode()
    relay = source["portal-relay.js"].decode("utf-8")
    relay = replace_exact(relay, V46, V47).replace("smss-v46-", "smss-v47-").replace("V46 preview origin", "V47 preview origin")
    source["portal-relay.js"] = relay.encode()
    content = source["content.js"].decode("utf-8")
    content = replace_exact(content, 'value="v46">V46 Preview', 'value="v47">V47 Preview')
    content = content.replace("V46 Preview · V1.7.0", "V47 Preview · V1.7.0 Candidate")
    require("value=\"v46\"" not in content and "V46 Preview" not in content, "Old selector remains")
    require("$('apply').onclick = safe(() => {throw Error(" in content, "Native Fill safety gate missing")
    require('id="apply" class="red" type="button" disabled hidden' in content, "Native Fill hidden control missing")
    source["content.js"] = content.encode()
    for name, data in source.items():
        target = output / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    (output/"CANDIDATE-NOT-FOR-DISTRIBUTION.txt").write_text(
        "Preview-only test candidate, not official release.\nSource Git blob: "+SOURCE_BLOB+
        "\nV47 Preview and IEMIS only. No production host. Native Fill disabled.\n"
        "Never use simultaneously with the V46 extension. Live authenticated testing remains required.\n",
        encoding="utf-8")
    print("PASS exact source, dedicated V47 preview host, unchanged transfer library, disabled Fill")
if __name__ == "__main__":
    main()
