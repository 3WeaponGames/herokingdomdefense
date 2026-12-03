# Native Release preview

Build and run a normal Start preview with a Windows x86 Release simulator. Build outputs and preview sessions stay outside the project. Scenes, normal player progress and the installed SDK remain unchanged. The build process does not install software or change global settings.

Prerequisites: Windows, Node 22+, the original Cocos Creator 2.4.13 SDK, Visual Studio 2022 Desktop C++ tools with the x64-hosted x86 compiler, and a Windows 10 SDK with x86 libraries. `vswhere` discovers Visual Studio unless `--vs-root` is supplied. Missing tools produce a clear error; this script does not install them.

From the project root:

```powershell
node tools/native/build-native-preview.cjs --sdk-root 'C:/ProgramData/cocos/editors/Creator/2.4.13/resources/cocos2d-x' --output-root "$env:USERPROFILE/Documents/Codex Artifacts/HeroKingdomDefense/native-preview-stock"
```

Use a fresh output directory each time. Optional arguments: `--project-root`, `--vs-root`, `--windows-sdk-root`, and `--windows-sdk-version`. An explicit SDK root supports a separately unpacked toolchain without changing Program Files, the registry, or the user's environment. If this tool is outside `tools/native`, pass `--project-root <your project folder>` explicitly.

The tool checks the three original SDK project hashes and a deterministic digest of all 3,909 implementation/header files, rejects modified/unsupported SDKs, refuses output inside the project, tool directory or installed SDK, and preserves previous/partial builds. It copies the SDK, verifies the copy, then edits only copied project metadata by default. Installed implementations must remain pristine throughout the build. Copied implementations must match stock bytes or the exact optional patch set described below. The SDK must remain stable during copying/building.

The three project transformations reproduce the validated Release/O2/MD/fp:precise/C++14 configuration, unique object paths, matching static/Release ABI, missing compatibility includes, and removed SDK build events. Compiler concurrency is capped at six workers. No fast-math, simulation-clock, source-art, worker-threshold, swap-interval, or diagnostic-profiler changes are included.

The stock build uses Cocos's original matrix workers. All build variants use the same presentation behavior and timer pacing.

For native Spine lifetime validation, add the value-free `--spine-inline-color-cleanup` flag and use a separate fresh output directory. This opt-in applies an exact, hash-guarded 11-file patch only to the external SDK copy. It retires the seven inline Color handles owned by Skeleton, Slot, SlotData, RegionAttachment and MeshAttachment when those owners are destroyed. Generic Color/base destructors, renderer loops, simulation timing and the installed SDK remain unchanged. Omit the flag for a stock engine build.

All 11 original and resulting source hashes are checked in memory before any feature source is written. Exact originals are retained under `source-patch-backups/spine-inline-color-cleanup/`; `spine-inline-color-cleanup-diff.json` records the literal before/after replacements. Preparation and build manifests record the feature, source hashes, diff hash and separate original/copied implementation digests. Every other copied implementation must remain stock. Modified input SDKs and already-patched inputs are refused.

This option is a native lifetime correction candidate, not an FPS optimization. A successful source transform or tooling test does not establish native correctness or performance. Compiler validation, controlled native lifetime/reuse tests, the gameplay suite and matched frame measurements are required before using its executable as a deployed preview. The builder never launches it or selects it as the default engine.

### Optional native unit health bounds

Add `--unit-region-bounds` when building a separate Windows x86 Release preview with the verified Creator 2.4.13 SDK. This enables native Spine bounds helpers for health bars and occlusion matching. The health-bar helper reads live region geometry and can explicitly include weighted meshes for the stock hero mount. Other rigs with visible meshes and unsupported geometry use the JavaScript path. Occlusion matching also uses the JavaScript path for rigs with authored aperture lights. Use the stock build for custom JavaScript overrides of Spine attachment and slot behavior.

The builder patches one binding file in the external SDK copy. It keeps the original file under `source-patch-backups/unit-region-bounds/` and writes `unit-region-bounds-diff.json` for review. The build manifest records the opt-in and the diff hash. You can combine this flag with `--spine-inline-color-cleanup`. The installed SDK requires no changes.

### Optional manual camera matrix optimization

Add `--manual-camera-matrices` for a Windows x86 Release preview that uses the main thread for manual-camera matrix updates and skips clean local matrix slots in groups of four. Manual cameras draw into textures for effects such as unit occlusion. The main camera uses the original matrix dispatch. The optimization is most useful when a frame contains many manual captures.

The builder checks the original and patched `RenderFlow.cpp` hashes and applies the patch to the external SDK copy. The build manifest records the feature and the hash of `manual-camera-matrices-diff.json`. This option can be combined with the other Release build flags above.

### Optional foreground stencil reuse

Add `--foreground-stencil-reuse` for a Windows x86 Release preview that reuses an identical scenery stencil within the current camera view. The renderer uses spare stencil bits for eligible foreground masks and keeps the original paint order. Masks that need the stock path are drawn normally. This option can be combined with `--unit-region-bounds` and `--manual-camera-matrices`.

The builder verifies the engine sources before patching the external copy. The manifest records the feature and the hash of `foreground-stencil-reuse-diff.json`.

### Optional capture renderer inventory

Add `--capture-renderer-inventory` to build a separate Windows x86 Release preview that exposes initialized realtime Spine renderers to the game's native capture setup. The registry follows renderer initialization and destruction, including rigs temporarily removed from the middleware schedule. Each new battle or scene checks the inventory against the original renderer list and order before using it. Stock builds and unsupported capture paths use the scene walk. This option targets the game's stock Spine adapter and component queries.

The builder verifies and patches two files in its external SDK copy. It keeps originals under `source-patch-backups/capture-renderer-inventory/` and records the feature and the hash of `capture-renderer-inventory-diff.json`. The flag can be combined with `--unit-region-bounds`. In that case the binding backup for the inventory is the exact region-bounds output, and the region-bounds backup holds the stock source.

This build also lets the battle renderer reuse individual unit render targets after a switch away from the actor atlas. The native binding resets color and stencil on the exact target before the original capture. The battle keeps up to 96 idle targets within an estimated 8 MiB and releases them as actors and scenes retire. Unsupported targets use the original allocation path.

### Optional capture framebuffer validation reuse

Add `--capture-framebuffer-status` for a Windows x86 Release preview that reuses the completeness result for an unchanged, owned actor capture framebuffer. The flag enables capture renderer inventory and retained actor render targets. The original camera, attachment writes, clear and draw still run. Framebuffer or attachment changes and graphics device or context recreation invalidate the stored result. Unrecognized captures use the original status check.

The builder applies the verified source patches to its external SDK copy and records their hashes in `capture-framebuffer-status-diff.json`. Launch the resulting Release manifest with the current compiled game scripts to exercise the optimization.

### Optional NVIDIA graphics preference

Add `--prefer-nvidia` and use a fresh build output directory to request high-performance NVIDIA graphics for the Windows x86 Release simulator on Optimus systems. The NVIDIA driver reads the `NvOptimusEnablement` export at startup. The active adapter still depends on the machine and its graphics policy. [NVIDIA Optimus rendering policies](https://developer.download.nvidia.com/devzone/devcenter/gamegraphics/files/OptimusRenderingPolicies.pdf)

The build tool adds the export to `main.cpp` in its external SDK copy and verifies the executable contains the exported DWORD with value 1. The build manifest records the source diff and executable hashes, with the export receipt under `runtime.nvidiaOptimusPreference`. Select that build's manifest when launching the preview. The option can be combined with the other Release build flags.

### Optional terrain geometry revisions

Add `--terrain-geometry-revision` to the Windows x86 Release builder to enable revision tracking for generated static scenery in the native preview. The option patches the verified Creator 2.4.13 core and JSB adapter in the external SDK copy. The battle only uses this tracking for eligible scenery. Unsupported scenery continues through the regular geometry path.

The build writes `terrain-geometry-revision-diff.json` and retains both original resources under `source-patch-backups/terrain-geometry-revision/`. Launch using that build's manifest. The launcher verifies both resources, loads them from the isolated session and records their hashes under `patches.terrainGeometryRevision` in `preview-proof.json`. Add `--grouped-mask-queue` at launch to combine the two options. Builds without the terrain option keep the original core and adapter resources.

### Optional empty actor capture optimization

Add `--targetless-actor-captures` to both the Windows x86 Release build and its preview launch. The build requires `--capture-framebuffer-status` and `--terrain-geometry-revision`. The launch flag selects the verified core and grouped mask adapter for the supplied build manifest.

In crowded scenes, the preview can skip preparing a render target when it proves that an ordinary enemy's scenery capture has no reader. The original animation update, middleware render and actor order still run at that capture position. When an observer needs the target, the preview binds the original texture and completes the physical render in the same pass. The build emits `targetless-actor-captures-diff.json` for the native source changes. The isolated preview records the deployed resources in `preview-proof.json`.

### Optional sparse matrices for targetless captures

Add `--targetless-leaf-matrices` to a fresh Windows x86 Release build with `--manual-camera-matrices`, `--targetless-actor-captures`, `--capture-framebuffer-status` and `--terrain-geometry-revision`. Launch the resulting manifest with the existing `--targetless-actor-captures` option.

The native solver updates only the necessary world matrices when it can verify that the dirty rows have no dependents and the original level and pool registrations agree. Other passes use the original solver. The builder saves the exact changes in `targetless-leaf-matrices-diff.json` and checks the matching executable export. The launcher's `preview-proof.json` records the selected build and whether its targetless route is active.

Paired Stage 10 tests measured a lower matrix cost in dense captures. Separate whole-battle Release runs averaged higher frame times with this option, so it remains off by default.

### Optional V8 inlining budget

Add `--v8-inline-budget` to a fresh Creator 2.4.13 Windows x86 Release build. This raises TurboFan’s single, cumulative, and small-function inlining budgets for the embedded JavaScript runtime. Supply the resulting manifest to the usual preview launcher. The builder records the native source patch and checks the linked export. The launcher records both in `preview-proof.json`.

A same-executable Stage 10 test with 100 active actors measured a reduction from 26.50 ms to 23.72 ms. Separate comparisons of the clean Release build reversed direction with launch order and averaged 24.52 ms for the existing build and 23.90 ms with the setting. The setting remains experimental and off by default.

### Launch a Release preview

Keep Creator open on this project and let it finish compiling/importing. The launcher consumes Creator's existing native-preview files; it does not generate them. Its checks require the generated `simulator/win32/main.js`, `preview-scene.json` for the normal Start scene, and current `temp/quick-scripts/dst` source maps. Refresh those files through Creator's native preview when needed, then close the stock simulator before launching:

```powershell
node tools/native/launch-optimized-preview.cjs --creator-project-root . --creator-sdk-root 'C:/ProgramData/cocos/editors/Creator/2.4.13/resources/cocos2d-x' --release-manifest "$env:USERPROFILE/Documents/Codex Artifacts/HeroKingdomDefense/native-preview-stock/build-manifest.json" --output-root "$env:USERPROFILE/Documents/Codex Artifacts/HeroKingdomDefense/native-preview-sessions"
```

Add `--prepare-only` to validate and snapshot the current project without launching. The launcher checks the Release manifest and runtime hashes, then verifies Creator's compiled source maps against current game scripts. Stale scripts, a different project or scene, missing assets, or changed inputs cause a clear refusal; refresh the native preview in Creator and retry. It does not replace stale compiled modules with raw source.

Add `--grouped-mask-queue` to enable grouped mask preparation in a Release preview session. The launcher applies the patch to the isolated copy of a supported Creator 2.4.13 adapter and points the copied Start entry at that file. The session's `preview-proof.json` records the source adapter, deployed adapter, and Start entry hashes under `patches.groupedMaskQueue`. Combine the option with `--prepare-only` to inspect the prepared session.

The preview starts at the normal Start screen with audio muted before loading. It does not navigate menus, seed battles, grant progress, or change pause behavior. A persistent, separate preview save is used under the chosen output root; normal project progress is never copied. Imported assets, compiled scripts and runtime resources are snapshotted into each external session so subsequent editor imports cannot silently change a running preview. Allow space for those snapshots and the SDK build. Close the preview window when finished. Session proof, snapshots and logs remain outside the project for review.

Output stays outside the repository: SDK clone, object/libs, build logs, source/toolchain/patch manifests, and a local Release DLL deployment. The tool audits all 346 compile commands, checks x86 architecture and Release CRTs, and resolves the executable's transitive local DLL imports. `build-manifest.json` is emitted only after success, with executable/runtime/source/toolchain hashes. It contains absolute paths for a separate normal-preview launcher; no game entry or compiled game assets are generated by this build tool. The original installed SDK and all pre-existing executable deployments remain untouched.

No SDK copy, executable, DLL, generated entry, benchmark fixture, screenshot, log, or machine-specific manifest belongs in Git. Maintained delivery consists only of parameterized tooling, the PE inspection helper, focused regression tests, and documentation.

## Android release size

Creator packages the contents of `resources` and custom asset bundles. The Android staging tool copies the project to a fresh external directory and follows the paths and UUIDs used by the shipped scenes, prefabs, and configuration. It skips unreferenced files in the imported unit library, baked equipment, character editor thumbnails, generated map artwork, and two icon libraries. Add new dynamically constructed paths in those folders to the staging roots when introducing a runtime loader.

The release copy applies `GameTools.campaignStageLimit` to the campaign table before resolving asset dependencies. It excludes later-stage prefabs and their unreferenced generated artwork. The source project keeps the parked stages available for future releases.

Use Node 22+, `cwebp` from [libwebp](https://developers.google.com/speed/webp/download), and FFmpeg with the `libvorbis` encoder. With both programs on `PATH`, run this from the project root. Use a Git working tree or a UTF-8-aware extractor for a frozen source snapshot. The stage loader uses exact resource paths, so staging checks that projectile trail paths still match their texture IDs.

```powershell
$release = Join-Path $env:TEMP ("hkd-android-" + (Get-Date -Format 'yyyyMMdd-HHmmss'))
node tools/native/prepare-android-release.cjs --out $release --cwebp cwebp --ffmpeg ffmpeg
```

The build copy uses WebP for selected large artwork at its original dimensions with lossless alpha. Other eligible textures use lossless WebP when it saves space. The music pass uses a lower Vorbis bitrate with the original sample rate and channels. The `android-asset-report.json` file in the copy lists the exact omissions and conversions. Authoring uses the source project, which retains every asset and its original encoding.

Open the generated directory in Creator **2.4.13**. Build Android in **Release** mode from this copy with a clean output directory. The project selects **Portrait**. For an APK for modern ARM devices, select **arm64-v8a**. Use the existing package name and signing key for an update. If you need 32-bit support, measure a separate **armeabi-v7a** APK or let Google Play deliver the device-specific APK from an App Bundle. [Cocos Android build options](https://docs.cocos.com/creator/2.4/manual/en/publish/publish-native.html)

Measure the signed APK against the 200 MB budget on the build PC.

```powershell
$size = (Get-Item -LiteralPath $apk).Length
"{0:N1} MB" -f ($size / 1000000)
if ($size -gt 200000000) { throw 'APK exceeds the 200 MB budget' }
```

## AdMob rewarded test build

The test build connects every placement in `assets/_script/AdPlacements.js` to Google's rewarded test ad on a separate Android installation. Each placement follows its usual eligibility rules and grants the in-game reward after AdMob reports that the reward was earned and the ad closes.

1. Export the Android Studio project from an external staging copy with Cocos Creator's Debug option off. Leave the game's development Test Mode off during verification.
2. In the generated Android Gradle project, use JDK 17, AndroidX and an Android Gradle Plugin that supports compile SDK 36. The demo build used Android Gradle Plugin 9.0 with Gradle 9.1. With that plugin and the legacy Cocos template, set `android.newDsl=false` and `android.builtInKotlin=false`, and use `proguard-android-optimize.txt` for the default ProGuard file in the app and Cocos library modules. The `app/admob-demo.gradle` script and the shared `app/admob` sources come from the JSB-link build template. Apply the script at the end of the generated `app/build.gradle` with `apply from: 'admob-demo.gradle'`.
3. Build the Gradle `assembleDebug` task for the app module. The script adds the SDK and bridge to the debug variant and appends `.admobtest` to its package ID so it installs with its own save.
4. To verify a placement, choose its watch-ad option, complete the test ad and close it. Check that the game grants the listed reward once. Try cancelling during loading or closing the ad early to verify that the reward requires completion.

Keep the emulator muted before launch. The bridge also requests muted ad playback. The separate debug variant uses [Google's demo IDs](https://developers.google.com/admob/android/next-gen/test-ads).

### Google Play rewarded ads

The Play release shares **Rewarded - All Placements** across the positions in `assets/_script/AdPlacements.js`. AdMob uses **1 In-game reward** for this unit. The placement's game code determines the actual reward and grants it once after AdMob reports that it was earned and the ad closes. Players confirm map offers and can review the possible relic rewards before opting into a draw. [Rewarded ads](https://developers.google.com/admob/android/next-gen/rewarded) · [Rewarded ads policies](https://support.google.com/admob/answer/7313578)

At the end of the exported app module's `build.gradle`, add `apply from: 'admob.gradle'`. The release script supplies the registered app and rewarded ad unit IDs and defaults the Play package to `com.herokingdomdefense.game`. To configure a different app or ad unit, set these Gradle properties when building the release bundle.

```text
HKD_PLAY_APPLICATION_ID
HKD_ADMOB_APP_ID
HKD_ADMOB_REWARDED_UNIT_ID
```

Existing build scripts can supply `HKD_ADMOB_ENERGY_UNIT_ID` as a fallback for the shared unit. AdMob aggregates reporting and ad-unit frequency caps across the shared unit. Google offers more granular reporting through Placements for publishers in the beta. [AdMob Placements](https://support.google.com/admob/answer/16837672)

The release variant targets Android 16 and applies the AdMob manifest metadata. Create and publish the applicable consent message in AdMob **Privacy & messaging** with the app's privacy policy. Google UMP checks consent before the game requests ads. **Ad privacy options** appears in Settings when UMP requires it. Register your own device as a test device when verifying an ad unit you own. [Consent setup](https://developers.google.com/admob/android/privacy) · [Test devices](https://developers.google.com/admob/android/next-gen/test-ads)

Use an Android Gradle Plugin version that supports API 36 and NDK r27c or newer. The release script requests 16 KB pages when Gradle builds the Cocos library. Verify every 64-bit library supplied separately to the export before packaging.

Build the signed Android App Bundle with `bundleRelease` and the Play upload key. Confirm the version code, package and 16 KB compatibility before submission. Declare ads and complete Data safety. Link the Play listing in AdMob and verify its developer website's `app-ads.txt` before expecting full ad serving. [16 KB compatibility](https://developer.android.com/guide/practices/page-sizes) · [Ad SDK data disclosures](https://developers.google.com/admob/android/next-gen/privacy/play-data-disclosure) · [AdMob app verification](https://support.google.com/admob/answer/14538460)
