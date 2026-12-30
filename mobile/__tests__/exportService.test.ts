import RNFS from 'react-native-fs';
import { NativeModules, Platform, Share } from 'react-native';
import {
  sanitizeExportFilename,
  saveOutputToDownloads,
  shareLocalFile,
} from '../src/services/file/exportService';

describe('exportService Android FileProvider sharing & SAF saving', () => {
  const testDir = `${RNFS.CachesDirectoryPath}/export_service_unit`;
  const testFile = `${testDir}/export_unit_test_share.pdf`;
  const originalPlatform = Platform.OS;

  beforeAll(async () => {
    await RNFS.mkdir(RNFS.CachesDirectoryPath).catch(() => {});
    await RNFS.mkdir(testDir).catch(() => {});
    await RNFS.writeFile(testFile, 'JVBERi0xLjQK', 'base64');
  });

  beforeEach(async () => {
    if (!(await RNFS.exists(testFile))) {
      await RNFS.mkdir(testDir).catch(() => {});
      await RNFS.writeFile(testFile, 'JVBERi0xLjQK', 'base64');
    }
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalPlatform, configurable: true });
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await RNFS.unlink(testFile).catch(() => {});
  });

  it('sanitizes traversal and reserved characters in export filenames', () => {
    expect(sanitizeExportFilename('../../../etc/passwd.pdf')).toBe('passwd.pdf');
    expect(sanitizeExportFilename('my:report*2026?.pdf')).toBe('my_report_2026_.pdf');
    expect(sanitizeExportFilename('   ...   ', 'fallback.pdf')).toBe('fallback.pdf');
    expect(sanitizeExportFilename('a..b\\c/clean name.pdf')).toBe('clean name.pdf');
  });

  it('delegates Android sharing to FileExportModule.shareFile instead of raw file:// text', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const mockShareFile = jest.fn().mockResolvedValue(true);
    NativeModules.FileExportModule = { shareFile: mockShareFile, saveDocument: jest.fn() };

    await shareLocalFile(`file://${testFile}`, 'Merged PDF');
    expect(mockShareFile).toHaveBeenCalledWith(testFile, 'Merged PDF');
  });

  it('saves via SAF ACTION_CREATE_DOCUMENT on Android and returns null on cancel', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const mockSaveDocument = jest
      .fn()
      .mockResolvedValueOnce({
        cancelled: false,
        savedUri: 'content://com.android.externalstorage.documents/document/primary%3Aout.pdf',
        filename: 'report_out.pdf',
      })
      .mockResolvedValueOnce({
        cancelled: true,
        savedUri: null,
        filename: null,
      });

    NativeModules.FileExportModule = { shareFile: jest.fn(), saveDocument: mockSaveDocument };

    const saved = await saveOutputToDownloads(testFile, '../../bad:name/report:out.pdf');
    expect(saved).toBe('content://com.android.externalstorage.documents/document/primary%3Aout.pdf');
    expect(mockSaveDocument).toHaveBeenCalledWith(testFile, 'report_out.pdf');

    const cancelled = await saveOutputToDownloads(testFile, 'report.pdf');
    expect(cancelled).toBeNull();
  });

  it('uses Share.share with URL on iOS', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });

    await shareLocalFile(testFile, 'Merged PDF');
    expect(shareSpy).toHaveBeenCalledWith({ title: 'Merged PDF', url: `file://${testFile}` });
  });

  it('rejects when output file does not exist on device', async () => {
    await expect(
      shareLocalFile(`${RNFS.DocumentDirectoryPath}/outputs/missing.pdf`, 'Missing'),
    ).rejects.toThrow(/no longer exists/i);
  });
});
