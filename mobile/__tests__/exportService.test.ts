import RNFS from 'react-native-fs';
import { NativeModules, Platform, Share } from 'react-native';
import { shareLocalFile } from '../src/services/file/exportService';

describe('exportService Android FileProvider sharing', () => {
  const testFile = `${RNFS.DocumentDirectoryPath}/outputs/test_share.pdf`;
  const originalPlatform = Platform.OS;

  beforeAll(async () => {
    await RNFS.mkdir(`${RNFS.DocumentDirectoryPath}/outputs`);
    await RNFS.writeFile(testFile, 'JVBERi0xLjQK', 'base64');
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalPlatform, configurable: true });
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await RNFS.unlink(testFile).catch(() => {});
  });

  it('delegates Android sharing to FileExportModule.shareFile instead of raw file:// text', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const mockShareFile = jest.fn().mockResolvedValue(true);
    NativeModules.FileExportModule = { shareFile: mockShareFile };

    await shareLocalFile(`file://${testFile}`, 'Merged PDF');
    expect(mockShareFile).toHaveBeenCalledWith(testFile, 'Merged PDF');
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
