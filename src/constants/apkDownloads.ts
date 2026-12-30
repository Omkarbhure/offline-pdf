export const APK_DOWNLOADS_ENABLED: boolean = false;

const buildMeta =
  typeof __APK_BUILD_METADATA__ !== 'undefined'
    ? __APK_BUILD_METADATA__
    : { arm64Bytes: null, arm32Bytes: null, x86_64Bytes: null };

export const APK_ARTIFACTS = {
  arm64: {
    path: '/downloads/OfflinePDF-v1.0.apk',
    filename: 'OfflinePDF-v1.0.apk',
    sizeBytes: buildMeta.arm64Bytes,
  },
  arm32: {
    path: '/downloads/OfflinePDF-v1.0-armeabi-v7a.apk',
    filename: 'OfflinePDF-v1.0-armeabi-v7a.apk',
    sizeBytes: buildMeta.arm32Bytes,
  },
  x86_64: {
    path: '/downloads/OfflinePDF-v1.0-x86_64.apk',
    filename: 'OfflinePDF-v1.0-x86_64.apk',
    sizeBytes: buildMeta.x86_64Bytes,
  },
} as const;
