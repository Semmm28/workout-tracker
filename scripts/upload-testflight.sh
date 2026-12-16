#!/bin/bash
# Run only in the ios-testflight environment. Never publish an IPA or key as an artifact.
set -euo pipefail
umask 077
: "${RUNNER_TEMP:?}" "${ASC_KEY_ID:?}" "${ASC_ISSUER_ID:?}" "${ASC_PRIVATE_KEY_B64:?}"
: "${IOS_DISTRIBUTION_P12_B64:?}" "${IOS_P12_PASSWORD:?}" "${IOS_PROFILE_B64:?}" "${WATCH_PROFILE_B64:?}"
private_dir=$(mktemp -d "$RUNNER_TEMP/workout-signing.XXXXXXXX")
keychain="$private_dir/release.keychain-db"
cleanup() {
  security delete-keychain "$keychain" >/dev/null 2>&1 || true
  rm -rf "$private_dir"
}
trap cleanup EXIT
ASC_KEY_ID=$(printf '%s' "$ASC_KEY_ID" | tr -d '[:space:]')
ASC_ISSUER_ID=$(printf '%s' "$ASC_ISSUER_ID" | tr -d '[:space:]')
export API_PRIVATE_KEYS_DIR="$private_dir"
key="$private_dir/AuthKey_$ASC_KEY_ID.p8"
printf '%s' "$ASC_PRIVATE_KEY_B64" | tr -d '[:space:]' | base64 -D > "$key"
printf '%s' "$IOS_DISTRIBUTION_P12_B64" | tr -d '[:space:]' | base64 -D > "$private_dir/release.p12"
unset ASC_PRIVATE_KEY_B64 IOS_DISTRIBUTION_P12_B64
keychain_password=$(openssl rand -hex 32)
security create-keychain -p "$keychain_password" "$keychain"
security set-keychain-settings -lut 3600 "$keychain"
security unlock-keychain -p "$keychain_password" "$keychain"
security import "$private_dir/release.p12" -P "${IOS_P12_PASSWORD%$'\r'}" -T /usr/bin/codesign -k "$keychain"
security set-key-partition-list -S apple-tool:,apple: -k "$keychain_password" "$keychain" >/dev/null
security list-keychains -d user -s "$keychain" "$HOME/Library/Keychains/login.keychain-db"
unset IOS_P12_PASSWORD keychain_password

python3 - "$private_dir" <<'PY'
import base64, datetime, os, pathlib, plistlib, subprocess, sys

target = pathlib.Path.home() / "Library/Developer/Xcode/UserData/Provisioning Profiles"
target.mkdir(parents=True, exist_ok=True)
profiles = {}
for variable, bundle in [("IOS_PROFILE_B64", "nl.sem.workouttracker"),
                         ("WATCH_PROFILE_B64", "nl.sem.workouttracker.watchkitapp")]:
    raw = base64.b64decode(os.environ[variable].strip(), validate=True)
    profile = plistlib.loads(subprocess.check_output(["security", "cms", "-D"], input=raw))
    assert profile["Entitlements"]["application-identifier"] == "4245X522US." + bundle
    assert profile["ExpirationDate"] > datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)
    profiles[bundle] = profile["UUID"]
    (target / (profile["UUID"] + ".mobileprovision")).write_bytes(raw)
settings = dict(method="app-store-connect", destination="export", signingStyle="manual",
                signingCertificate="Apple Distribution", teamID="4245X522US",
                provisioningProfiles=profiles, iCloudContainerEnvironment="Production",
                manageAppVersionAndBuildNumber=False, uploadSymbols=False)
(pathlib.Path(sys.argv[1]) / "options.plist").write_bytes(plistlib.dumps(settings))
PY
unset IOS_PROFILE_B64 WATCH_PROFILE_B64
xcodebuild -exportArchive -archivePath build/App.xcarchive \
  -exportPath "$private_dir/export" -exportOptionsPlist "$private_dir/options.plist"

ipas=("$private_dir"/export/*.ipa)
test "${#ipas[@]}" -eq 1
ipa="${ipas[0]}"
ditto -x -k "$ipa" "$private_dir/verified"
app="$private_dir/verified/Payload/App.app"
watch="$app/Watch/WorkoutWatch.app"
test -x "$watch/WorkoutWatch"
codesign --verify --deep --strict "$app"
codesign --verify --strict "$watch"
# The default codesign display is human-readable. plistlib needs the XML form.
codesign --display --entitlements - --xml "$app" > "$private_dir/phone.plist"
codesign --display --entitlements - --xml "$watch" > "$private_dir/watch.plist"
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
