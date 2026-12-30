import RNFS from 'react-native-fs';
import {
  APP_OUTPUTS_DIR,
  TEMP_JOBS_DIR,
  TEMP_PICKER_DIR,
  clearStaleTempCaches,
  ensureDirExists,
} from '../src/utils/tempCache';

describe('tempCache cold-start cleanup', () => {
  const stalePicked = `${TEMP_PICKER_DIR}/stale_pick.pdf`;
  const activePicked = `${TEMP_PICKER_DIR}/active_pick.pdf`;
  const staleJob = `${TEMP_JOBS_DIR}/stale_stage.pdf`;
  const savedOutput = `${APP_OUTPUTS_DIR}/final_output.pdf`;

  beforeEach(async () => {
    await ensureDirExists(TEMP_PICKER_DIR);
    await ensureDirExists(TEMP_JOBS_DIR);
    await ensureDirExists(APP_OUTPUTS_DIR);
    await RNFS.writeFile(stalePicked, 'stale', 'utf8');
    await RNFS.writeFile(activePicked, 'active', 'utf8');
    await RNFS.writeFile(staleJob, 'job', 'utf8');
    await RNFS.writeFile(savedOutput, 'output', 'utf8');
  });

  afterAll(async () => {
    await RNFS.unlink(TEMP_PICKER_DIR);
    await RNFS.unlink(TEMP_JOBS_DIR);
    await RNFS.unlink(APP_OUTPUTS_DIR);
  });

  it('deletes stale picked/ and jobs/ files while preserving outputs/ and protected files', async () => {
    const removed = await clearStaleTempCaches([activePicked], false);
    expect(removed).toBe(2);
    expect(await RNFS.exists(stalePicked)).toBe(false);
    expect(await RNFS.exists(staleJob)).toBe(false);
    expect(await RNFS.exists(activePicked)).toBe(true);
    expect(await RNFS.exists(savedOutput)).toBe(true);
  });

  it('skips cleanup completely when a job is active', async () => {
    const removed = await clearStaleTempCaches([], true);
    expect(removed).toBe(0);
    expect(await RNFS.exists(stalePicked)).toBe(true);
    expect(await RNFS.exists(staleJob)).toBe(true);
    expect(await RNFS.exists(savedOutput)).toBe(true);
  });
});
