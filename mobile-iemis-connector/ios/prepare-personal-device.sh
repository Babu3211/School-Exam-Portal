#!/bin/bash
# Build a separate local Xcode project from this checked-out iPhone branch.
# No signing secrets, deployment, paid services or live data access.
set -euo pipefail
die(){ printf '%s\n' "$*" >&2; exit 1; }
[[ "$(uname -s)" == Darwin ]] || die "A Mac with Xcode is required for Personal Team device installation."
[[ $# == 1 ]] || die "Usage: bash mobile-iemis-connector/ios/prepare-personal-device.sh /absolute/new/output-directory"
for tool in git node npm ruby xcodebuild pod; do command -v "$tool" >/dev/null || die "Missing prerequisite: $tool"; done
xcodebuild -version >/dev/null || die "Select full Xcode before continuing."
ruby -e 'require "xcodeproj"' || die "Install the xcodeproj Ruby gem locally first."
node -e 'if(Number(process.versions.node.split(".")[0])<20)process.exit(1)' || die "Node.js 20 or later is required."
root="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
[[ "$1" == /* && ! -e "$1" ]] || die "Choose an absolute output directory that does not exist."
mkdir "$1"
out="$(cd "$1" && pwd -P)"
git -C "$root" archive HEAD | tar -xf - -C "$out"
cd "$out/android-app"
node --input-type=module <<'JS'
import fs from 'node:fs';
const path='capacitor.config.json',c=JSON.parse(fs.readFileSync(path,'utf8'));
if(c.appId!=='com.smss.examportal')throw Error('Unexpected original application ID');
c.appId='com.smss.examportal.iemispreview';
c.appName='SMSS IEMIS iPhone Test';
c.server={url:'https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app/',cleartext:false};
fs.writeFileSync(path,JSON.stringify(c,null,2)+'\n');
JS
npm install --no-audit --no-fund
npm install --no-save --no-audit --no-fund @capacitor/ios@^7.4.0
npx cap add ios
npx cap sync ios
ruby ../mobile-iemis-connector/ios/patch-preview.rb
test -d ios/App/App.xcworkspace
test -f ios/App/App/smss-iemis-reader.js
test -f ios/App/App/smss-iemis-observer.js
printf '\n%s\n' 'Local Xcode workspace generated; it is not signed or installed.' 'Read-only iEMIS pilot: Fill and Save not implemented.' 'In Xcode select App target > Signing & Capabilities > Automatically manage signing > your Personal Team. Set a unique bundle identifier, then select your own iPhone and Run.'
open -a Xcode "$out/android-app/ios/App/App.xcworkspace"
