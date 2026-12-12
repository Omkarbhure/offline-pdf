import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
const manifest = fs.readFileSync(manifestPath, 'utf8');

const hasInternetRemoveRule =
  /android:name="android\.permission\.INTERNET"[\s\S]*?tools:node="remove"/.test(manifest);

const hasUnremovedInternet =
  /<uses-permission[^>]*android:name="android\.permission\.INTERNET"(?![^>]*tools:node="remove")[^>]*>/i.test(
    manifest,
  );

if (!hasInternetRemoveRule || hasUnremovedInternet) {
  console.error('Manifest check failed: INTERNET permission must be explicitly removed with tools:node="remove".');
  process.exit(1);
}

console.log('Manifest privacy check passed: INTERNET permission is explicitly stripped.');
