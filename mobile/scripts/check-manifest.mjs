import fs from 'node:fs';
import path from 'node:path';

const FORBIDDEN_PERMISSIONS = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
];

const SOURCE_ALLOWED_PERMISSIONS = new Set([
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
]);

const MERGED_ALLOWED_PERMISSIONS = new Set([
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.WAKE_LOCK',
  'android.permission.ACCESS_WIFI_STATE',
  'android.permission.DOWNLOAD_WITHOUT_NOTIFICATION',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.FOREGROUND_SERVICE',
  'com.omkarbhure.offlinepdf.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
]);

function extractActivePermissions(xml) {
  const tags = xml.match(/<uses-permission(?:-sdk-23)?\b[^>]*>/gi) ?? [];
  const active = [];
  for (const tag of tags) {
    if (/tools:node\s*=\s*"remove"/i.test(tag)) {
      continue;
    }
    const nameMatch = tag.match(/android:name\s*=\s*"([^"]+)"/i);
    if (nameMatch?.[1]) {
      active.push(nameMatch[1]);
    }
  }
  return active;
}

const sourcePath = path.resolve('android/app/src/main/AndroidManifest.xml');
const sourceXml = fs.readFileSync(sourcePath, 'utf8');

for (const perm of FORBIDDEN_PERMISSIONS) {
  const escaped = perm.replace(/\./g, '\\.');
  const removeRegex = new RegExp(
    `<uses-permission[^>]*android:name="${escaped}"[^>]*tools:node="remove"`,
    'i',
  );
  const reverseOrderRegex = new RegExp(
    `<uses-permission[^>]*tools:node="remove"[^>]*android:name="${escaped}"`,
    'i',
  );
  if (!removeRegex.test(sourceXml) && !reverseOrderRegex.test(sourceXml)) {
    console.error(`Manifest check failed: ${perm} must be stripped with tools:node="remove".`);
    process.exit(1);
  }
}

const sourcePerms = extractActivePermissions(sourceXml);
for (const perm of sourcePerms) {
  if (FORBIDDEN_PERMISSIONS.includes(perm) || !SOURCE_ALLOWED_PERMISSIONS.has(perm)) {
    console.error(`Manifest check failed: unlisted or forbidden source permission "${perm}".`);
    process.exit(1);
  }
}

const mergedArgIdx = process.argv.indexOf('--merged');
if (mergedArgIdx !== -1 && process.argv[mergedArgIdx + 1]) {
  const mergedPath = path.resolve(process.argv[mergedArgIdx + 1]);
  const mergedXml = fs.readFileSync(mergedPath, 'utf8');
  const mergedPerms = extractActivePermissions(mergedXml);
  for (const perm of mergedPerms) {
    if (FORBIDDEN_PERMISSIONS.includes(perm) || !MERGED_ALLOWED_PERMISSIONS.has(perm)) {
      console.error(`Merged manifest check failed: unlisted or forbidden permission "${perm}".`);
      process.exit(1);
    }
  }
  console.log(`Merged manifest allowlist verified (${mergedPerms.length} permission(s)).`);
}

console.log(
  `Manifest privacy check passed: ${sourcePerms.length} allowlisted source permission(s), zero network permissions.`,
);
