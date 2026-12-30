#!/usr/bin/env bash
set -euo pipefail

# Zero-Network & Permission Allowlist Manifest Audit Script
# Verifies source manifest, merged release manifest, every app-*-release.apk, and app-release.aab.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
SOURCE_MANIFEST="${PROJECT_ROOT}/android/app/src/main/AndroidManifest.xml"
SOURCE_ONLY=false
GENERATE_MERGED=false
MERGED_ONLY=false
REQUIRE_APKS=true
REQUIRE_AAB=true
CUSTOM_MERGED_PATH=""

EXPECTED_ABIS=("arm64-v8a" "armeabi-v7a" "x86_64")
ALLOWED_PERMISSIONS=(
  "android.permission.READ_EXTERNAL_STORAGE"
  "android.permission.WRITE_EXTERNAL_STORAGE"
  "android.permission.WAKE_LOCK"
  "android.permission.ACCESS_WIFI_STATE"
  "android.permission.DOWNLOAD_WITHOUT_NOTIFICATION"
  "android.permission.RECEIVE_BOOT_COMPLETED"
  "android.permission.FOREGROUND_SERVICE"
  "com.omkarbhure.offlinepdf.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"
)

for arg in "$@"; do
  case "$arg" in
    --source-only)
      SOURCE_ONLY=true
      ;;
    --generate)
      GENERATE_MERGED=true
      MERGED_ONLY=true
      ;;
    --merged-only)
      MERGED_ONLY=true
      ;;
    --aab-only)
      REQUIRE_APKS=false
      REQUIRE_AAB=true
      ;;
    --apks-only)
      REQUIRE_APKS=true
      REQUIRE_AAB=false
      ;;
    *)
      CUSTOM_MERGED_PATH="$arg"
      ;;
  esac
done

is_allowed_permission() {
  local perm="$1"
  if [[ "${perm}" == "android.permission.INTERNET" || "${perm}" == "android.permission.ACCESS_NETWORK_STATE" ]]; then
    return 1
  fi
  for allowed in "${ALLOWED_PERMISSIONS[@]}"; do
    if [[ "${perm}" == "${allowed}" ]]; then
      return 0
    fi
  done
  return 1
}

find_aapt2() {
  if command -v aapt2 >/dev/null 2>&1; then
    command -v aapt2
    return 0
  fi
  local sdk_root="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
  if [[ -z "${sdk_root}" && -n "${LOCALAPPDATA:-}" ]]; then
    sdk_root="${LOCALAPPDATA}/Android/Sdk"
  fi
  if [[ -n "${sdk_root}" && -d "${sdk_root}/build-tools" ]]; then
    local found
    found="$(find "${sdk_root}/build-tools" -maxdepth 2 -type f \( -name "aapt2" -o -name "aapt2.exe" \) 2>/dev/null | sort -V | tail -n 1)"
    if [[ -n "${found}" ]]; then
      echo "${found}"
      return 0
    fi
  fi
  return 1
}

echo "==> [1/4] Auditing source manifest via check-manifest.mjs..."
(cd "${PROJECT_ROOT}" && node scripts/check-manifest.mjs)

if [[ "${SOURCE_ONLY}" == "true" ]]; then
  echo "Source-only manifest audit complete."
  exit 0
fi

if [[ "${GENERATE_MERGED}" == "true" ]]; then
  echo "==> [2/4] Running Gradle :app:processReleaseMainManifest..."
  (cd "${PROJECT_ROOT}/android" && ./gradlew :app:processReleaseMainManifest --no-daemon)
fi

CANDIDATE_MANIFESTS=(
  "${CUSTOM_MERGED_PATH}"
  "${PROJECT_ROOT}/android/app/build/intermediates/merged_manifest/release/processReleaseMainManifest/AndroidManifest.xml"
  "${PROJECT_ROOT}/android/app/build/intermediates/merged_manifests/release/processReleaseMainManifest/AndroidManifest.xml"
  "${PROJECT_ROOT}/android/app/build/intermediates/merged_manifests/release/processReleaseManifest/arm64-v8a/AndroidManifest.xml"
  "${PROJECT_ROOT}/android/app/build/intermediates/merged_manifests/release/AndroidManifest.xml"
  "${PROJECT_ROOT}/android/app/build/intermediates/merged_manifest/release/AndroidManifest.xml"
)

MERGED_MANIFEST=""
for candidate in "${CANDIDATE_MANIFESTS[@]}"; do
  if [[ -n "${candidate}" && -f "${candidate}" ]]; then
    MERGED_MANIFEST="${candidate}"
    break
  fi
done

if [[ -z "${MERGED_MANIFEST}" ]]; then
  echo "FAIL: Compiled release AndroidManifest.xml not found." >&2
  echo "Run './gradlew :app:processReleaseMainManifest' or pass --generate / <path-to-merged-manifest>." >&2
  exit 1
fi

echo "==> [2/4] Inspecting compiled release manifest allowlist: ${MERGED_MANIFEST}"
(cd "${PROJECT_ROOT}" && node scripts/check-manifest.mjs --merged "${MERGED_MANIFEST}")

if [[ "${MERGED_ONLY}" == "true" ]]; then
  echo "Merged manifest audit complete."
  exit 0
fi

if [[ "${REQUIRE_APKS}" == "true" ]]; then
  echo "==> [3/4] Auditing every split release APK (app-*-release.apk)..."
  AAPT2_BIN="$(find_aapt2 || true)"
  if [[ -z "${AAPT2_BIN}" ]]; then
    echo "FAIL: aapt2 binary not found in PATH or Android SDK build-tools." >&2
    exit 1
  fi

  APK_DIR="${PROJECT_ROOT}/android/app/build/outputs/apk/release"
  for abi in "${EXPECTED_ABIS[@]}"; do
    expected_apk="${APK_DIR}/app-${abi}-release.apk"
    if [[ ! -f "${expected_apk}" ]]; then
      echo "FAIL: Expected split release APK missing: ${expected_apk}" >&2
      exit 1
    fi
  done

  shopt -s nullglob
  SPLIT_APKS=("${APK_DIR}"/app-*-release.apk)
  shopt -u nullglob
  if [[ "${#SPLIT_APKS[@]}" -eq 0 ]]; then
    echo "FAIL: No app-*-release.apk files found in ${APK_DIR}." >&2
    exit 1
  fi

  for apk_file in "${SPLIT_APKS[@]}"; do
    echo "    Inspecting $(basename "${apk_file}")..."
    PERMS_DUMP="$("${AAPT2_BIN}" dump permissions "${apk_file}" | tr -d '\r')"
    while IFS= read -r line; do
      if [[ "${line}" =~ uses-permission:\ name=\'([^\']+)\' ]]; then
        perm="${BASH_REMATCH[1]}"
        if ! is_allowed_permission "${perm}"; then
          echo "SECURITY FAILURE: $(basename "${apk_file}") declares disallowed permission: ${perm}" >&2
          exit 1
        fi
      fi
    done <<< "${PERMS_DUMP}"
  done
  echo "PASS: All ${#SPLIT_APKS[@]} split release APK(s) match permission allowlist."
fi

if [[ "${REQUIRE_AAB}" == "true" ]]; then
  echo "==> [4/4] Auditing release App Bundle (app-release.aab)..."
  AAB_PATH="${PROJECT_ROOT}/android/app/build/outputs/bundle/release/app-release.aab"
  if [[ ! -f "${AAB_PATH}" ]]; then
    echo "FAIL: Expected release App Bundle missing: ${AAB_PATH}" >&2
    exit 1
  fi
  if ! command -v bundletool >/dev/null 2>&1; then
    echo "FAIL: bundletool is required to audit ${AAB_PATH} but was not found on PATH." >&2
    exit 1
  fi

  AAB_MANIFEST="$(bundletool dump manifest --bundle="${AAB_PATH}")"
  while IFS= read -r perm; do
    if [[ -n "${perm}" ]] && ! is_allowed_permission "${perm}"; then
      echo "SECURITY FAILURE: app-release.aab declares disallowed permission: ${perm}" >&2
      exit 1
    fi
  done < <(echo "${AAB_MANIFEST}" | grep -oE 'android\.permission\.[A-Z0-9_]+|com\.omkarbhure\.offlinepdf\.[A-Z0-9_]+' || true)
  echo "PASS: app-release.aab permission allowlist verified."
fi

echo "OFFLINE MANIFEST AUDIT PASSED."
