# Release Keystore Rotation, Backup & Migration Guide

## 1. Git History & Local Keystore Audit Findings

Audited across all commits (`git log --all`) and `HEAD` (`8223ae1`):

- **Commit `1e10622` (Initial commit):** Committed `mobile/android/app/debug.keystore` (`2,257 bytes`) alongside React Native's standard debug signing config (`signingConfigs.debug` in `mobile/android/app/build.gradle`).
- **Commit `8869f5a`:** Introduced release signing fallbacks (`offlinepdf-release.keystore`, default store/key fallback strings, and a fallback to `debug.keystore`) inside `mobile/android/app/build.gradle`.
- **Commit `53a8318`:** Removed all default release passwords and the `debug.keystore` fallback from `mobile/android/app/build.gradle`. Release Gradle tasks now fail immediately if `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` (or `android.injected.signing.*` properties) are missing.
- **Current Repository State:**
  - `HEAD` contains zero release secrets or passwords in source or CI files.
  - Because git history was not rewritten, historical commits `1e10622` and `8869f5a` remain inspectable in history, so the `CN=OfflinePDF` key (`SHA-256: de9ab881832f0d405f4b43998b536d20ceb96e86849337f3e5220541704cea86`) used on the old pre-built APKs must **not** be used for Play Store production releases.
  - An untracked local `mobile/android/app/offlinepdf-release.keystore` (`2,752 bytes`) exists on disk inside the workspace folder (ignored by `*release*.keystore` in `.gitignore`). Keep your new production keystore strictly **outside** the repository folder.

---

## 2. Step-by-Step: Create a New Release Keystore Outside the Repository

1. **Create a dedicated directory outside the project folder:**
   ```powershell
   New-Item -ItemType Directory -Force -Path "$env:USERPROFILE\.android-keys"
   ```
   *(macOS/Linux: `mkdir -p ~/.android-keys && chmod 700 ~/.android-keys`)*

2. **Generate a 4096-bit RSA upload/release keystore (`keytool` from JDK 17/22):**
   ```powershell
   & "C:\Program Files\Java\jdk-22\bin\keytool.exe" -genkeypair -v `
     -keystore "$env:USERPROFILE\.android-keys\localpdf-release.keystore" `
     -alias "localpdf-release" `
     -keyalg RSA -keysize 4096 -validity 10000
   ```
   Enter a strong unique keystore password, key password, and distinguished name (`CN`, `O`, `C`).

3. **Inspect the public certificate fingerprint (never share the `.keystore` binary or passwords):**
   ```powershell
   & "C:\Program Files\Java\jdk-22\bin\keytool.exe" -list -v `
     -keystore "$env:USERPROFILE\.android-keys\localpdf-release.keystore" `
     -alias "localpdf-release"
   ```

4. **Move/retire any old keystore inside the project directory** once you no longer need it for testing:
   Verify `mobile/android/app/` contains no production keystores before packaging or archiving the workspace.

---

## 3. Step-by-Step: Back Up the New Keystore Safely

- Store **two independent encrypted backups** outside the git repository:
  1. Attach the `.keystore` file and store both passwords + alias (`localpdf-release`) inside an encrypted password manager (e.g., Bitwarden / 1Password / KeePassXC).
  2. Copy the encrypted archive / `.keystore` onto an offline encrypted USB drive kept in a separate physical location.
- **Never** commit `.keystore`, `.jks`, `.p12`, `.env`, or `play-store-key.json` into any git branch, issue, or screenshot.
- When onboarding to **Google Play Console**, enroll in **Google Play App Signing** so loss/compromise of an upload key can be reset via Play Support without breaking future Play Store app updates.

---

## 4. Step-by-Step: Configure GitHub Actions CI Secrets

1. **Base64-encode the new keystore in PowerShell (do not paste/print to chat logs):**
   ```powershell
   $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:USERPROFILE\.android-keys\localpdf-release.keystore"))
   Set-Clipboard -Value $b64
   # Remove variable from shell memory afterwards:
   Remove-Variable b64
   ```
2. Open your GitHub repository → **Settings → Secrets and variables → Actions → New repository secret**, and add:
   - `ANDROID_KEYSTORE_BASE64`: Paste the Base64 keystore from clipboard.
   - `ANDROID_KEYSTORE_PASSWORD`: Your keystore password.
   - `ANDROID_KEY_ALIAS`: `localpdf-release` (exact alias you chose in Step 2).
   - `ANDROID_KEY_PASSWORD`: Your key password.
   - `PLAY_STORE_JSON_KEY` *(optional, only needed for Play Console `deploy_internal` on `v*` tags)*: Service account JSON key contents.

3. Test locally before running CI:
   ```powershell
   $env:JAVA_HOME = "C:\Program Files\Java\jdk-22"
   $env:ANDROID_KEYSTORE_PATH = "$env:USERPROFILE\.android-keys\localpdf-release.keystore"
   $env:ANDROID_KEYSTORE_PASSWORD = "<prompted-by-you>"
   $env:ANDROID_KEY_ALIAS = "localpdf-release"
   $env:ANDROID_KEY_PASSWORD = "<prompted-by-you>"

   Set-Location mobile\android
   .\gradlew.bat bundleRelease assembleRelease --offline --no-daemon --max-workers=2
   ```

---

## 5. Effect on Users of the Old Sideloaded APKs (`CN=OfflinePDF`)

Android enforces strict package-signing continuity per `applicationId` (`com.omkarbhure.offlinepdf`):

1. **In-Place Upgrades Will Fail:** Any user who already installed an old APK signed with certificate SHA-256 `de9ab881...` (`public/downloads/` dated `29-12-2026`) **cannot update directly** to an APK signed with the new keystore. Android's package installer rejects mismatched signatures (`INSTALL_FAILED_UPDATE_INCOMPATIBLE` / *"App not installed as package conflicts with an existing package"*).
2. **Uninstall Required First:** Existing sideload users must:
   - Export/save any important converted PDFs or images from the app using **Save** / **Share** first.
   - Uninstall the old `OfflinePDF` app (`uninstall` removes app-private SQLite history and internal `files/outputs/`).
   - Install the newly signed APK cleanly.
3. **Ongoing Updates:** Once users install an APK signed by the new key (or install through Google Play App Signing), all future releases signed with that key will upgrade smoothly in place with data preserved.
