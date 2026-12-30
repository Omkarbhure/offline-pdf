import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function readApkSizeBytes(filename: string): number | null {
  try {
    const filePath = path.resolve(__dirname, 'public/downloads', filename);
    const stats = fs.statSync(filePath);
    return stats.isFile() ? stats.size : null;
  } catch {
    return null;
  }
}

const apkBuildMetadata = {
  arm64Bytes: readApkSizeBytes('OfflinePDF-v1.0.apk'),
  arm32Bytes: readApkSizeBytes('OfflinePDF-v1.0-armeabi-v7a.apk'),
  x86_64Bytes: readApkSizeBytes('OfflinePDF-v1.0-x86_64.apk'),
};

export default defineConfig({
  plugins: [react()],
  define: {
    __APK_BUILD_METADATA__: JSON.stringify(apkBuildMetadata),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          pdfjs: ['pdfjs-dist'],
          pdflib: ['pdf-lib', 'jszip'],
          xlsx: ['xlsx'],
        },
      },
    },
  },
});
