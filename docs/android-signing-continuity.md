# Android APK signing continuity audit

Audit date: 2026-12-20  
Application ID: `com.wonder.navigation`

## Published APK evidence

The APK SHA-256 values below match both the downloaded release assets and GitHub's asset digests. Certificate fingerprints were extracted from the APK v2 signing-block certificate:

| Release asset | APK SHA-256 | Signer certificate SHA-256 |
|---|---|---|
| `v1.5.33/Wonder-Navigation-DEV-BUILD-v1.5.33.apk` | `c4017ea32490883edffd3480c79ff2f03a6c238dcd1ddefa5e1ff95a864e9264` | `a21cea8cb8998a9415d46bdb8f3629c78a27a7fbe6023b88a6862f5a5bdcf4e9` |
| `v1.5.34/Wonder-Navigation-DEV-BUILD-v1.5.34.apk` | `57f26bfd7f43bd40f038b31ce1b241a663204b636e1e5cd366db1abb2e625107` | `156217e87ee3d054b9e4c075816f0b662682f2ec8180cdbad27f7648f4c269b3` |
| `apk-latest/Wonder-Navigation.apk` | same as `v1.5.34` | same as `v1.5.34` |

The two versioned releases have different signing certificates. Consequently, Android cannot install one over the other as an in-place update. The installed app's data is not changed by Android rejecting an incompatible APK.

## Existing safeguards and risks

- The in-app updater downloads a versioned release APK, then compares the installed and incoming signer-certificate sets before opening Android's installer. On mismatch it reports that the current app has not changed. This is a useful fail-safe, not a way to update across different keys.
- The Gradle release configuration previously fell back to the machine's debug key when stable signing values were missing. The APK workflow also allowed public Releases to be replaced without checking signer continuity.
- The app stores saved places and journeys on-device. Settings → Privacy offers JSON save/restore for `wn_` local-storage data. Do not uninstall or clear app data to bypass a signature error; export the available backup before any recovery that could delete local data.
- No `.jks` or `.keystore` file was found in the local workspace. A certificate or APK does not contain the private key needed to recreate that signer. The existence of owner-held offline backups or GitHub Actions secrets was not established.

## Safeguards on `fix/novanav-signing-continuity`

- Removed the debug-key fallback from Gradle's release build type. Without the configured stable keystore, release outputs are no longer signed with a temporary debug key.
- The Android workflow still creates a test APK artifact, but now leaves public Releases unchanged unless all stable-signing secrets are present and the new APK's signer matches the current `apk-latest` APK.
- Before any release is published, CI runs Android `apksigner verify` on both APKs and compares their certificate SHA-256 fingerprints. Missing, invalid, or changed signers fail closed. The existing public APK is not overwritten on that failure.
- Replaced the release-note instruction to uninstall the old app with explicit signature-mismatch and local-data safety guidance; corrected the README's artifact and backup instructions.

## Remaining recovery decision

To resume compatible releases, the owner must locate the keystore that matches the currently installed app (or the latest published signer) and keep it backed up outside GitHub before adding it to the repository's Actions secrets. Do not generate or substitute a new key for the existing application ID. If the matching private key is genuinely unavailable, preserve current installs and data; a separate package ID plus an explicit backup/restore migration is safer than asking users to uninstall.

The fingerprints above identify the embedded certificates; this workspace did not have Android `apksigner` available to independently verify the full APK signatures. The new CI gate performs that verification for future publication. No device-side install/update test was run.
