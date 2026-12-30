export const APK_DOWNLOADS_ENABLED: boolean = false;

export const APK_ARTIFACTS = {
  arm64: {
    path: '/downloads/OfflinePDF-v1.0.apk',
    filename: 'OfflinePDF-v1.0.apk',
    fallbackBytes: 19_177_205,
  },
  arm32: {
    path: '/downloads/OfflinePDF-v1.0-armeabi-v7a.apk',
    filename: 'OfflinePDF-v1.0-armeabi-v7a.apk',
    fallbackBytes: 17_479_669,
  },
  x86_64: {
    path: '/downloads/OfflinePDF-v1.0-x86_64.apk',
    filename: 'OfflinePDF-v1.0-x86_64.apk',
    fallbackBytes: 19_609_310,
  },
} as const;
