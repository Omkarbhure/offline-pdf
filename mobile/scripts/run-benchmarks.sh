#!/usr/bin/env bash
set -euo pipefail

# Automated Performance & Memory Benchmark Harness (SRS Section 4.1, 4.2, 9)
# Runs Jest pdf-lib benchmarks and optionally captures Android 3 GB RAM AVD metrics via adb.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
APP_PACKAGE="${APP_PACKAGE:-com.pdfconverter}"

echo "================================================================="
echo " Offline-First PDF Converter — Performance & Memory Benchmarks"
echo "================================================================="

cd "${PROJECT_ROOT}"

echo ""
echo "[1/2] Running Service-Layer Timing & Heap Benchmarks (Jest)..."
npx jest __tests__/benchmark.test.ts --verbose --no-cache

echo ""
echo "[2/2] Checking connected Android device / 3 GB RAM emulator..."
if command -v adb >/dev/null 2>&1 && adb get-state >/dev/null 2>&1; then
  DEVICE_MODEL="$(adb shell getprop ro.product.model | tr -d '\r')"
  ANDROID_SDK="$(adb shell getprop ro.build.version.sdk | tr -d '\r')"
  TOTAL_RAM_KB="$(adb shell awk '/MemTotal/ {print $2}' /proc/meminfo | tr -d '\r')"
  TOTAL_RAM_GB="$(awk -v kb="${TOTAL_RAM_KB:-0}" 'BEGIN { printf "%.2f GB", kb/1048576 }')"

  echo "Connected Device: ${DEVICE_MODEL} (API ${ANDROID_SDK}, RAM ${TOTAL_RAM_GB})"

  if adb shell pidof "${APP_PACKAGE}" >/dev/null 2>&1; then
    TOTAL_PSS_KB="$(adb shell dumpsys meminfo "${APP_PACKAGE}" | awk '/TOTAL PSS:/ {print $3; exit}' | tr -d '\r')"
    TOTAL_PSS_MB="$(awk -v kb="${TOTAL_PSS_KB:-0}" 'BEGIN { printf "%.1f MB", kb/1024 }')"
  else
    TOTAL_PSS_MB="App not running (launch release build for live PSS)"
  fi

  echo ""
  echo "### Device Snapshot (Paste into README.md)"
  echo ""
  echo "| Device | Android API | Total RAM | Live Process PSS |"
  echo "|---|---:|---:|---:|"
  echo "| ${DEVICE_MODEL} | ${ANDROID_SDK} | ${TOTAL_RAM_GB} | ${TOTAL_PSS_MB} |"
else
  echo "No Android emulator/device connected via adb. Start a 3 GB RAM AVD (e.g. -memory 3072) to capture native PSS metrics."
fi
