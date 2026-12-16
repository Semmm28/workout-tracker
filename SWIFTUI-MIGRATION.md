# SwiftUI rebuild and verification

The iPhone interface moves to SwiftUI, keeping iOS 16 support and the existing bundle ID, CloudKit container, Watch companion and version-1 PWA backup format. The PWA on `main` stays compatible.

Design: background #0B0B0F, surface #13141A, raised surface #22252D, text #F4F5F8, action #9DB8FF, destructive #FF6F7F. Use the system typeface with Dynamic Type, left-aligned lists and monospaced training values. Native navigation, sheets, swipe actions and forms replace custom web gestures. Charts and set values carry the emphasis; omit decorative dashboards.

```
Workouts             Machine              Log set
Search brands        Machine note         Weight | Repetitions
Brand > machines     Progress chart       Date/time, RPE, notes
Recent activity      Day > sets           Save
                     Log set
Tabs: Workouts / Recent / Log set / Bodyweight / Settings
```

The centre **Log set** button opens the machine picker. When a machine is visible, the centre and machine buttons open the same set editor directly. The sheet opens from the bottom centre and respects Reduce Motion.

Both the set editor and training plans start with the weight from the highest-e1RM set on that machine's last local training day. Once a set is logged today, later sets use its most recent weight. Manual edits take precedence. Adjust whole and fractional kilograms separately or type the weight. The 0.05 and 0.1 kg settings change the wheel intervals while preserving exact values.

## Preserved behavior

Brands and machines retain search, counts, add/edit/delete, cascade confirmation, undo, reorder and machine notes. Sets retain quick logging, add/edit/delete/undo, dates and times, zero values, optional RPE/notes, chronological day groups and e1RM personal records. Charts retain all five selections. Recent activity retains expandable days and navigation to machines. Bodyweight retains adding measurements, dated history, charts and delete/undo. The interface uses Dutch text and system controls with Dynamic Type.

## Data and compatibility

The first launch reads the original Capacitor IndexedDB origin once, including all four collections, synchronization revisions/tombstones, owner binding and chart preference. The original database is retained. A separate recovery copy is written before migration is marked complete. Subsequent screens and storage are native; Capacitor is retained only for this migration.

Native writes are atomic. Failed imports and failed disk writes leave the previous snapshot intact. Version-1 backups preserve IDs, timestamps, numeric strings and unknown record fields. Repeated imports update matching IDs without duplicates. Orphaned records are retained in storage and exports. Existing opt-in CloudKit services and the Watch transport are reused; Watch acknowledgements follow durable native storage.

## Verification evidence

- [GitHub Actions run 10](https://github.com/Semmm28/workout-tracker/actions/runs/49893303153) built 0.4.0 (51). All twelve simulator test runs passed. On iPhone SE and iPhone 15 Pro, a list of 30 machines reaches the bottom of the screen and its final row scrolls fully above the tab buttons. The native tab controller accounts for the home indicator.
- [GitHub Actions run 7](https://github.com/Semmm28/workout-tracker/actions/runs/49858900903) built the iPhone and Watch archive for 0.4.0 (48). All 111 JavaScript tests, three Watch signing tests, native model checks and the iOS configuration check passed.
- All ten simulator test runs passed across the iPhone SE and iPhone 15 Pro. Both devices exercised contextual set logging and the weight wheels. The compact suite also checked large text, history and migration. The training suite checked preferences, drafts, timers and resuming a plan.
- Swift model checks cover migration/relaunch, idempotence, backup compatibility, invalid/future files, storage failure, account conflicts, cascade deletion/undo, chart calculations and sparse chart ranges. Existing CloudKit and Watch model checks also pass.
- Codemagic check build 12, commit `986d30af9102e917f951745dc70e5cadc6046b8a`, passed all three UI tests and the simulator build including the Watch app. The tests run on an iPhone SE (3rd generation), iOS 26.5, and cover real IndexedDB-to-SwiftUI migration/relaunch, new brands/machines/sets, editing zero values, native navigation, backup controls, accessibility text sizing and keyboard access. Screenshots are exported as CI artifacts.
- An actual Swift export was imported and exported again using the current PWA code at `d8738bf0f5df81335ac010bcd894c58488c185b5`; all collection contents and fields matched.
- Visual inspection prompted fixes for the full set-row tap area, constant chart scales, whole-day axis labels and the compact bodyweight navigation title.

## Release procedure

GitHub Actions builds the iPhone app and Watch companion on each push to `ios-app`. The device archive and simulator tests run on separate standard macOS runners. The marketing version comes from `package.json`. Build numbers start after the previous TestFlight build (41) and use the workflow run number.

To release, prefix the head commit message of the push to `ios-app` with `[testflight] ` (including a space). After both simulator jobs and the device build pass, the release job signs the matching archive on a clean runner. The `ios-testflight` environment is limited to this branch. It holds `ASC_ISSUER_ID`, `ASC_KEY_ID` and `ASC_PRIVATE_KEY_B64` for the upload. Distribution uses `IOS_DISTRIBUTION_P12_B64`, `IOS_P12_PASSWORD`, `IOS_PROFILE_B64` and `WATCH_PROFILE_B64`. Renew the certificate and matching profiles before expiry. Never commit signing material.

If export fails before upload, a signing-only change can reuse an unexpired archive with the exact commit subject `[testflight] retry <run-id>`. The job verifies the source branch, workflow, history, tests and unchanged app files before using the original build number. The job verifies the bundle identifiers, versions, signatures, Watch companion, CloudKit and push entitlements before uploading. Verify processing and the internal group in App Store Connect. Apple controls automatic group distribution. The workflow does not submit to App Review or change group membership.

Physical iPhone/Watch communication, live multi-device iCloud exchange and the iOS 16 runtime are not tested here.

## 0.2.1 performance correction

The reported slow saves and scrolling exposed history-dependent work on the main actor: decoding/sorting the full backup, repeatedly constructing date formatters during comparison, filtering every set for each machine row, and rebuilding day groups/PRs/charts in view bodies.

The repository actor now prepares a cached presentation, reuses unchanged decoded records, and publishes one coherent update. Record dates are parsed once and invalidated when their source fields change. Counts, groups, PRs and chart points are read from the prepared presentation. Cloud/Watch payload preparation and backup encoding run on the repository actor. Identical cloud replays and unchanged Watch snapshots avoid unnecessary work and disk writes. Durable writes, conflict resolution and the version-1 backup format remain unchanged.

Regression coverage includes 5,000 sets across 30 machines, durable save and reopen, repeated cached reads, unchanged cloud replay, cached date mutation, all chart modes, cascade/undo invalidation, and a simulator save/scroll flow. These results describe the test machine.
