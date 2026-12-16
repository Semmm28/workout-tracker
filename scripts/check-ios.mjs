import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFile(resolve(root, path), 'utf8');
const config = JSON.parse(await read('capacitor.config.json'));
const workflows = parse(await read('codemagic.yaml')).workflows;
const actions = parse(await read('.github/workflows/ios.yml'));
assert.deepEqual(actions.on.push.branches, ['ios-app']);
assert.equal(actions.permissions.contents, 'read');
const release = actions.jobs.testflight;
assert.equal(release.environment, 'ios-testflight');
assert.deepEqual(release.needs, ['build', 'simulator']);
assert.ok(release.if.includes("github.ref == 'refs/heads/ios-app'"));
assert.ok(release.if.includes("startsWith(github.event.head_commit.message, '[testflight] ')"));
for (const job of [actions.jobs.build, actions.jobs.simulator]) {
  assert.ok(!job.environment && !JSON.stringify(job).includes('secrets.'), 'Build and test independently of Apple credentials.');
}
const project = await read('ios/App/App.xcodeproj/project.pbxproj');
const info = await read('ios/App/App/Info.plist');
const privacy = await read('ios/App/App/PrivacyInfo.xcprivacy');
const scheme = await read('ios/App/App.xcodeproj/xcshareddata/xcschemes/App.xcscheme');
const swiftPackage = await read('ios/App/CapApp-SPM/Package.swift');

assert.equal(config.webDir, 'dist');
assert.equal(config.loggingBehavior, 'none', 'Native bridge logs must not include private workout payloads.');
for (const file of ['WorkoutEnvelope.swift', 'WorkoutCloudStore.swift', 'WorkoutCloudPlugin.swift', 'WorkoutWatchPlugin.swift', 'WatchModels.swift', 'PhoneModel.swift', 'TrainingModel.swift', 'TrainingViews.swift', 'PhoneStore.swift', 'PhoneMigration.swift', 'PhoneViews.swift', 'PhoneEditors.swift', 'WorkoutControls.swift']) {
  assert.ok(project.includes(`${file} in Sources`), `${file} must compile into the iOS target.`);
}
assert.match(await read('ios/App/App/SceneDelegate.swift'), /UIHostingController\(rootView: PhoneRootView\(\)\)/);
assert.ok(!info.includes('UIMainStoryboardFile') && !info.includes('UISceneStoryboardFile'));
assert.ok(!config.server?.url, 'Production builds must load bundled assets, not a hosted URL.');
assert.equal(workflows['ios-testflight'].environment.ios_signing.bundle_identifier, config.appId);
assert.equal(workflows['ios-testflight'].environment.ios_signing.distribution_type, 'app_store');
const ids = [...project.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)].map((match) => match[1]);
assert.equal(ids.filter(id => id === config.appId).length, 2);
assert.equal(ids.filter(id => id === `${config.appId}.watchkitapp`).length, 2);
assert.equal(ids.filter(id => id === `${config.appId}.uitests`).length, 2);
assert.equal(ids.length, 6, 'Phone, Watch and UI tests need separate Bundle IDs.');
assert.match(project, /Embed Watch Content/);
assert.equal([...project.matchAll(/TARGETED_DEVICE_FAMILY = 4;/g)].length, 2);
assert.equal([...project.matchAll(/WATCHOS_DEPLOYMENT_TARGET = 9.0;/g)].length, 2);
assert.match(await read('ios/App/WorkoutWatch/Info.plist'), /WKCompanionAppBundleIdentifier<\/key><string>nl.sem.workouttracker<\/string>/);
assert.match(scheme, /BlueprintIdentifier="504EC3031FED79650016851F"/);
assert.match(project, /PrivacyInfo\.xcprivacy in Resources/);
assert.match(privacy, /NSPrivacyAccessedAPICategoryFileTimestamp/);
assert.match(privacy, /C617\.1/);
assert.match(info, /ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/);
assert.match(info, /<string>remote-notification<\/string>/);
for (const [build, cloud, push] of [['Debug', 'Development', 'development'], ['Release', 'Production', 'production']]) {
  const entitlements = await read(`ios/App/App/App.${build}.entitlements`);
  assert.ok(project.includes(`CODE_SIGN_ENTITLEMENTS = App/App.${build}.entitlements;`));
  assert.ok(entitlements.includes(`<string>iCloud.${config.appId}</string>`), 'CloudKit container must match the registered app.');
  assert.match(entitlements, /<string>CloudKit<\/string>/);
  assert.ok(entitlements.includes(`<string>${cloud}</string>`), `${build} must use the ${cloud} CloudKit environment.`);
  assert.ok(entitlements.includes(`<string>${push}</string>`), `${build} must use the ${push} push environment.`);
}
assert.match(swiftPackage, /CapacitorFilesystem/);
assert.match(swiftPackage, /CapacitorShare/);
assert.ok(!swiftPackage.includes('C:\\'), 'Native dependencies must use portable paths.');
assert.ok(!workflows['ios-check'].integrations, 'The check workflow must work without Apple credentials.');
assert.ok(!workflows['ios-check'].environment.ios_signing);
assert.equal(workflows['ios-testflight'].publishing.app_store_connect.submit_to_app_store, false);
for (const workflow of Object.values(workflows)) {
  assert.ok(!workflow.triggering, 'Builds are manual until explicitly enabled.');
}
for (const filename of ['index.html', 'app.js', 'styles.css', 'assets/icon-512.png']) {
  assert.ok((await readFile(resolve(root, 'dist', filename))).length > 0, `Missing bundled asset: ${filename}`);
}
const icon = await readFile(resolve(root, 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png'));
assert.equal(icon.readUInt32BE(16), 1024, 'iOS app icon must be 1024 pixels wide.');
assert.equal(icon.readUInt32BE(20), 1024, 'iOS app icon must be 1024 pixels high.');
assert.equal(icon[25], 2, 'The App Store icon must be RGB without an alpha channel.');
console.log('iOS configuration, workflows, bundled assets and app icon validated.');
