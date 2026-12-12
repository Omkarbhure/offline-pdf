#!/usr/bin/env bash
set -euo pipefail

# Zero-Network & Manifest Security Audit Script (SRS Section 1.2, 4.3, 9)
# Verifies that android.permission.INTERNET and android.permission.ACCESS_NETWORK_STATE
# are stripped from source manifests and completely absent from compiled release manifests.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
SOURCE_MANIFEST="${PROJECT_ROOT}/android/app/src/main/AndroidManifest.xml"
SOURCE_ONLY=false
GENERATE_MERGED=false
CUSTOM_MERGED_PATH=""

for arg in "$@"; do
  case "$arg" in
    --source-only)
      SOURCE_ONLY=true
      ;;
    --generate)
      GENERATE_MERGED=true
      ;;
    *)
      CUSTOM_MERGED_PATH="$arg"
      ;;
  esac
done

echo "==> [1/3] Auditing source manifest: ${SOURCE_MANIFEST}"
if [[ ! -f "${SOURCE_MANIFEST}" ]]; then
  echo "FAIL: Source AndroidManifest.xml not found at ${SOURCE_MANIFEST}" >&2
  exit 1
fi

for perm in "android.permission.INTERNET" "android.permission.ACCESS_NETWORK_STATE"; do
  if ! grep -Eq "android:name=\"${perm}\"" "${SOURCE_MANIFEST}"; then
    echo "FAIL: Missing tools:node=\"remove\" rule for ${perm} in source AndroidManifest.xml" >&2
    exit 1
  fi
  if grep -Eq "<uses-permission[^>]*android:name=\"${perm}\"(?![^>]*tools:node=\"remove\")" "${SOURCE_MANIFEST}" 2>/dev/null; then
    echo "FAIL: Found unstripped ${perm} declaration in source AndroidManifest.xml" >&2
    exit 1
  fi
done
echo "PASS: Source manifest contains explicit tools:node=\"remove\" rules for network permissions."

if [[ "${SOURCE_ONLY}" == "true" ]]; then
  echo "Source-only audit complete."
  exit 0
fi

if [[ "${GENERATE_MERGED}" == "true" ]]; then
  echo "==> [2/3] Running Gradle processReleaseMainManifest to merge AAR dependencies..."
  (cd "${PROJECT_ROOT}/android" && ./gradlew :app:processReleaseMainManifest --no-daemon)
fi

CANDIDATE_MANIFESTS=(
  "${CUSTOM_MERGED_PATH}"
  "${PROJECT_ROOT}/android/app/build/intermediates/merged_manifests/release/processReleaseMainManifest/AndroidManifest.xml"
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

echo "==> [2/3] Inspecting compiled release manifest: ${MERGED_MANIFEST}"
for perm in "android.permission.INTERNET" "android.permission.ACCESS_NETWORK_STATE"; do
  if grep -Fq "${perm}" "${MERGED_MANIFEST}"; then
    echo "SECURITY FAILURE: ${perm} was injected into compiled release AndroidManifest.xml!" >&2
    grep -n "${perm}" "${MERGED_MANIFEST}" >&2 || true
    exit 1
  fi
done
echo "PASS: Compiled release manifest contains ZERO network permissions."

echo "==> [3/3] Checking built APK/AAB artifacts if present..."
AAB_PATH="${PROJECT_ROOT}/android/app/build/outputs/bundle/release/app-release.aab"
APK_PATH="${PROJECT_ROOT}/android/app/build/outputs/apk/release/app-release.apk"

if [[ -f "${APK_PATH}" ]] && command -v aapt2 >/dev/null 2>&1; then
  PERMS_OUT="$(aapt2 dump permissions "${APK_PATH}")"
  if echo "${PERMS_OUT}" | grep -Eq "android\.permission\.(INTERNET|ACCESS_NETWORK_STATE)"; then
    echo "SECURITY FAILURE: Release APK requests forbidden network permission!" >&2
    echo "${PERMS_OUT}" >&2
    exit 1
  fi
  echo "PASS: Release APK permission dump verified clean."
elif [[ -f "${AAB_PATH}" ]] && command -v bundletool >/dev/null 2>&1; then
  AAB_MANIFEST="$(bundletool dump manifest --bundle="${AAB_PATH}")"
  if echo "${AAB_MANIFEST}" | grep -Eq "android\.permission\.(INTERNET|ACCESS_NETWORK_STATE)"; then
    echo "SECURITY FAILURE: Release AAB requests forbidden network permission!" >&2
    exit 1
  fi
  echo "PASS: Release AAB manifest dump verified clean."
else
  echo "INFO: No APK/AAB binary inspection tool run (merged XML already verified)."
fi

echo "OFFLINE MANIFEST AUDIT PASSED."
