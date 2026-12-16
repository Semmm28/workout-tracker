#!/bin/bash
# Run only in the ios-testflight environment. Never publish an IPA or key as an artifact.
set -euo pipefail
umask 077
: "${RUNNER_TEMP:?}" "${ASC_KEY_ID:?}" "${ASC_ISSUER_ID:?}" "${ASC_PRIVATE_KEY_B64:?}"
private_dir=$(mktemp -d "$RUNNER_TEMP/workout-signing.XXXXXXXX")
trap 'rm -rf "$private_dir"' EXIT
export API_PRIVATE_KEYS_DIR="$private_dir"
key="$private_dir/AuthKey_$ASC_KEY_ID.p8"
printf '%s' "$ASC_PRIVATE_KEY_B64" | base64 -D > "$key"
unset ASC_PRIVATE_KEY_B64
cat > "$private_dir/options.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>export</string>
  <key>signingStyle</key><string>automatic</string>
  <key>teamID</key><string>4245X522US</string>
  <key>iCloudContainerEnvironment</key><string>Production</string>
  <key>manageAppVersionAndBuildNumber</key><false/>
  <key>uploadSymbols</key><false/>
</dict>
</plist>
PLIST
xcodebuild -exportArchive -archivePath build/App.xcarchive \
  -exportPath "$private_dir/export" -exportOptionsPlist "$private_dir/options.plist" \
  -allowProvisioningUpdates -authenticationKeyPath "$key" \
  -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID"

ipas=("$private_dir"/export/*.ipa)
test "${#ipas[@]}" -eq 1
ipa="${ipas[0]}"
ditto -x -k "$ipa" "$private_dir/verified"
app="$private_dir/verified/Payload/App.app"
watch="$app/Watch/WorkoutWatch.app"
test -x "$watch/WorkoutWatch"
codesign --verify --deep --strict "$app"
codesign --verify --strict "$watch"
codesign -d --entitlements - "$app" > "$private_dir/phone.plist"
codesign -d --entitlements - "$watch" > "$private_dir/watch.plist"
python3 - "$private_dir" <<'PY'
import pathlib, plistlib, sys

root = pathlib.Path(sys.argv[1])
phone = root / "verified/Payload/App.app"
archive = pathlib.Path("build/App.xcarchive/Products/Applications/App.app")
source = plistlib.loads((archive / "Info.plist").read_bytes())
bundle = "nl.sem.workouttracker"
for folder, identifier, name in [(phone, bundle, "phone"),
                                 (phone / "Watch/WorkoutWatch.app", bundle + ".watchkitapp", "watch")]:
    meta = plistlib.loads((folder / "Info.plist").read_bytes())
    rights = plistlib.loads((root / (name + ".plist")).read_bytes())
    assert meta["CFBundleIdentifier"] == identifier
    for key in ["CFBundleShortVersionString", "CFBundleVersion"]:
        assert meta[key] == source[key]
    assert rights["application-identifier"] == "4245X522US." + identifier
    assert not rights.get("get-task-allow")
    if name == "phone":
        assert rights["aps-environment"] == "production"
        assert "iCloud." + bundle in rights["com.apple.developer.icloud-container-identifiers"]
        assert "CloudKit" in rights["com.apple.developer.icloud-services"]
        assert rights["com.apple.developer.icloud-container-environment"] == "Production"
    else:
        assert meta["WKCompanionAppBundleIdentifier"] == bundle
    print("Verified", identifier, meta["CFBundleShortVersionString"], meta["CFBundleVersion"])
PY

# Upload only. TestFlight group membership stays under App Store Connect control.
xcrun altool --upload-app --type ios --file "$ipa" \
  --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID"
