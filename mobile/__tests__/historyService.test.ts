interface MockRow {
  id: string;
  operation_type: string;
  input_names: string;
  output_path: string;
  output_size_bytes: number;
  created_at: number;
}

const mockStore = new Map<string, MockRow>();
const mockPrefs = new Map<string, string>();

jest.mock('react-native-sqlite-storage', () => ({
  enablePromise: jest.fn(),
  openDatabase: jest.fn(async () => ({
    executeSql: jest.fn(async (sql: string, params: unknown[] = []) => {
      const normalized = sql.trim().toUpperCase();
      if (normalized.startsWith('CREATE TABLE') || normalized.startsWith('CREATE INDEX')) {
        return [{ rows: { length: 0, item: () => undefined } }];
      }
      if (normalized.startsWith('INSERT OR REPLACE INTO APP_PREFERENCES')) {
        const [key, value] = params as [string, string];
        mockPrefs.set(key, value);
        return [{ rows: { length: 0, item: () => undefined } }];
      }
      if (normalized.startsWith('SELECT VALUE FROM APP_PREFERENCES')) {
        const val = mockPrefs.get(String(params[0]));
        const items = val === undefined ? [] : [{ value: val }];
        return [
          {
            rows: {
              length: items.length,
              item: (idx: number) => items[idx],
            },
          },
        ];
      }
      if (normalized.startsWith('INSERT OR REPLACE INTO HISTORY_ITEMS')) {
        const [id, operation_type, input_names, output_path, output_size_bytes, created_at] = params as [
          string,
          string,
          string,
          string,
          number,
          number,
        ];
        mockStore.set(id, {
          id,
          operation_type,
          input_names,
          output_path,
          output_size_bytes,
          created_at,
        });
        return [{ rows: { length: 0, item: () => undefined } }];
      }
      if (normalized.startsWith('SELECT')) {
        const sorted = Array.from(mockStore.values()).sort(
          (a, b) => b.created_at - a.created_at,
        );
        return [
          {
            rows: {
              length: sorted.length,
              item: (idx: number) => sorted[idx],
            },
          },
        ];
      }
      if (normalized.startsWith('DELETE FROM HISTORY_ITEMS WHERE ID = ?')) {
        mockStore.delete(String(params[0]));
        return [{ rows: { length: 0, item: () => undefined } }];
      }
      if (normalized.startsWith('DELETE FROM HISTORY_ITEMS')) {
        mockStore.clear();
        return [{ rows: { length: 0, item: () => undefined } }];
      }
      return [{ rows: { length: 0, item: () => undefined } }];
    }),
    close: jest.fn(async () => {
      mockStore.clear();
    }),
  })),
}));

import {
  addHistoryItem,
  clearAllHistory,
  closeHistoryDb,
  deleteHistoryItem,
  getHistoryItems,
  getHistorySavingEnabled,
  initHistoryDb,
  setHistorySavingEnabled,
} from '../src/services/historyService';

describe('historyService SQLite CRUD tests', () => {
  beforeEach(async () => {
    mockStore.clear();
    mockPrefs.clear();
    await initHistoryDb();
  });

  afterAll(async () => {
    await closeHistoryDb();
  });

  it('inserts, queries newest-first, deletes, and clears HistoryItem records', async () => {
    await addHistoryItem({
      id: 'h-1',
      operationType: 'IMAGES_TO_PDF',
      inputNames: ['photo1.jpg', 'photo2.png'],
      outputPath: '/data/outputs/img_1.pdf',
      outputSizeBytes: 24500,
      createdAt: 1000,
    });

    await addHistoryItem({
      id: 'h-2',
      operationType: 'COMPRESS_PDF',
      inputNames: ['statement.pdf'],
      outputPath: '/data/outputs/compressed_2.pdf',
      outputSizeBytes: 12000,
      createdAt: 2000,
    });

    const listed = await getHistoryItems();
    expect(listed).toHaveLength(2);
    expect(listed[0].id).toBe('h-2');
    expect(listed[1].inputNames).toEqual(['photo1.jpg', 'photo2.png']);

    await deleteHistoryItem('h-2');
    const afterDelete = await getHistoryItems();
    expect(afterDelete).toHaveLength(1);
    expect(afterDelete[0].id).toBe('h-1');

    await clearAllHistory();
    expect(await getHistoryItems()).toEqual([]);
  });

  it("persists the Don't save history preference locally", async () => {
    expect(await getHistorySavingEnabled()).toBe(true);
    await setHistorySavingEnabled(false);
    expect(await getHistorySavingEnabled()).toBe(false);
    await setHistorySavingEnabled(true);
    expect(await getHistorySavingEnabled()).toBe(true);
  });
});
