import SQLite, { SQLiteDatabase } from 'react-native-sqlite-storage';
import { HistoryItem, OperationType } from '../types/models';

SQLite.enablePromise(true);

const DB_NAME = 'offline_pdf_converter.db';
const DB_LOCATION = 'default';

let dbInstance: SQLiteDatabase | null = null;

const CREATE_HISTORY_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS history_items (
    id TEXT PRIMARY KEY NOT NULL,
    operation_type TEXT NOT NULL,
    input_names TEXT NOT NULL,
    output_path TEXT NOT NULL,
    output_size_bytes INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
`;

const CREATE_PREFS_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS app_preferences (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
`;

const SAVE_HISTORY_PREF_KEY = 'save_history_enabled';

const CREATE_HISTORY_INDEX_SQL = `
  CREATE INDEX IF NOT EXISTS idx_history_created_at
  ON history_items (created_at DESC);
`;

interface RawHistoryRow {
  id: string;
  operation_type: string;
  input_names: string;
  output_path: string;
  output_size_bytes: number;
  created_at: number;
}

function parseInputNames(serialized: string): string[] {
  try {
    const parsed: unknown = JSON.parse(serialized);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
    return [];
  } catch {
    return [];
  }
}

function mapRowToHistoryItem(row: RawHistoryRow): HistoryItem {
  return {
    id: row.id,
    operationType: row.operation_type as OperationType,
    inputNames: parseInputNames(row.input_names),
    outputPath: row.output_path,
    outputSizeBytes: Number(row.output_size_bytes) || 0,
    createdAt: Number(row.created_at) || 0,
  };
}

/**
 * Opens or returns the singleton SQLite database connection and ensures
 * the local history schema exists.
 */
export async function getHistoryDatabase(): Promise<SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }

  const db = await SQLite.openDatabase({
    name: DB_NAME,
    location: DB_LOCATION,
  });

  await db.executeSql(CREATE_HISTORY_TABLE_SQL);
  await db.executeSql(CREATE_HISTORY_INDEX_SQL);
  await db.executeSql(CREATE_PREFS_TABLE_SQL);
  dbInstance = db;
  return db;
}

export async function initHistoryDb(): Promise<void> {
  await getHistoryDatabase();
}

export async function getHistoryItems(limit = 100): Promise<HistoryItem[]> {
  const db = await getHistoryDatabase();
  const [result] = await db.executeSql(
    `SELECT id, operation_type, input_names, output_path, output_size_bytes, created_at
     FROM history_items
     ORDER BY created_at DESC
     LIMIT ?;`,
    [limit],
  );

  const items: HistoryItem[] = [];
  for (let i = 0; i < result.rows.length; i += 1) {
    const row = result.rows.item(i) as RawHistoryRow;
    items.push(mapRowToHistoryItem(row));
  }
  return items;
}

export async function addHistoryItem(item: HistoryItem): Promise<HistoryItem> {
  const db = await getHistoryDatabase();
  await db.executeSql(
    `INSERT OR REPLACE INTO history_items
     (id, operation_type, input_names, output_path, output_size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?, ?);`,
    [
      item.id,
      item.operationType,
      JSON.stringify(item.inputNames),
      item.outputPath,
      item.outputSizeBytes,
      item.createdAt,
    ],
  );
  return item;
}

export async function deleteHistoryItem(id: string): Promise<void> {
  const db = await getHistoryDatabase();
  await db.executeSql('DELETE FROM history_items WHERE id = ?;', [id]);
}

export async function clearAllHistory(): Promise<void> {
  const db = await getHistoryDatabase();
  await db.executeSql('DELETE FROM history_items;');
}

export async function getHistorySavingEnabled(): Promise<boolean> {
  const db = await getHistoryDatabase();
  const [result] = await db.executeSql(
    'SELECT value FROM app_preferences WHERE key = ?;',
    [SAVE_HISTORY_PREF_KEY],
  );
  if (result.rows.length === 0) {
    return true;
  }
  const row = result.rows.item(0) as { value?: string };
  return row.value !== 'false';
}

export async function setHistorySavingEnabled(enabled: boolean): Promise<void> {
  const db = await getHistoryDatabase();
  await db.executeSql(
    'INSERT OR REPLACE INTO app_preferences (key, value) VALUES (?, ?);',
    [SAVE_HISTORY_PREF_KEY, enabled ? 'true' : 'false'],
  );
}

export async function closeHistoryDb(): Promise<void> {
  if (dbInstance) {
    await dbInstance.close();
    dbInstance = null;
  }
}
