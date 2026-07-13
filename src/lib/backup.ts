import { open, save } from "@tauri-apps/plugin-dialog";
import {
  BaseDirectory,
  exists,
  mkdir,
  readDir,
  readTextFile,
  remove,
  writeTextFile,
} from "@tauri-apps/plugin-fs";
import { getDb } from "./db";
import { toLocalDateStr } from "./format";

const TABLES = [
  "modules",
  "events",
  "exams",
  "tasks",
  "study_sessions",
  "conversations",
  "messages",
  "resources",
  "slide_documents",
  "slide_chunks",
  "settings",
];

const WIPE_ORDER = [
  "slide_chunks",
  "slide_documents",
  "messages",
  "conversations",
  "study_sessions",
  "tasks",
  "exams",
  "events",
  "resources",
  "modules",
  "settings",
];

const BACKUP_DIR = "backups";
const KEEP_BACKUPS = 14;

export async function buildExport(): Promise<string> {
  const db = await getDb();
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) {
    data[t] = await db.select(`SELECT * FROM ${t}`);
  }
  return JSON.stringify(
    { app: "tum-study-portal", version: 1, exportedAt: new Date().toISOString(), data },
    null,
    2,
  );
}

/** Vollexport über einen Speichern-Dialog. Gibt false zurück, wenn abgebrochen. */
export async function exportToFile(): Promise<boolean> {
  const path = await save({
    defaultPath: `studyportal-export-${toLocalDateStr(new Date())}.json`,
    filters: [{ name: "JSON", extensions: ["json"] }],
  });
  if (!path) return false;
  await writeTextFile(path, await buildExport());
  return true;
}

export async function restoreFromText(text: string): Promise<void> {
  let parsed: { app?: string; data?: Record<string, Record<string, unknown>[]> };
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("invalid-backup");
  }
  if (parsed?.app !== "tum-study-portal" || typeof parsed.data !== "object" || !parsed.data) {
    throw new Error("invalid-backup");
  }
  const db = await getDb();
  for (const t of WIPE_ORDER) {
    await db.execute(`DELETE FROM ${t}`);
  }
  for (const t of TABLES) {
    const rows = parsed.data[t] ?? [];
    for (const row of rows) {
      const keys = Object.keys(row);
      if (keys.length === 0) continue;
      await db.execute(
        `INSERT INTO ${t} (${keys.join(",")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(",")})`,
        keys.map((k) => row[k]),
      );
    }
  }
}

/** Wiederherstellung über einen Öffnen-Dialog. Gibt false zurück, wenn abgebrochen. */
export async function restoreFromFile(): Promise<boolean> {
  const path = await open({
    multiple: false,
    filters: [{ name: "JSON", extensions: ["json"] }],
  });
  if (!path) return false;
  await restoreFromText(await readTextFile(path as string));
  return true;
}

export async function backupNow(): Promise<string> {
  await mkdir(BACKUP_DIR, { baseDir: BaseDirectory.AppData, recursive: true });
  const name = `backup-${toLocalDateStr(new Date())}.json`;
  await writeTextFile(`${BACKUP_DIR}/${name}`, await buildExport(), {
    baseDir: BaseDirectory.AppData,
  });
  await pruneBackups();
  return name;
}

export async function listBackups(): Promise<string[]> {
  if (!(await exists(BACKUP_DIR, { baseDir: BaseDirectory.AppData }))) return [];
  const entries = await readDir(BACKUP_DIR, { baseDir: BaseDirectory.AppData });
  return entries
    .map((e) => e.name)
    .filter((n): n is string => !!n && n.startsWith("backup-") && n.endsWith(".json"))
    .sort()
    .reverse();
}

async function pruneBackups(): Promise<void> {
  const backups = await listBackups();
  for (const name of backups.slice(KEEP_BACKUPS)) {
    await remove(`${BACKUP_DIR}/${name}`, { baseDir: BaseDirectory.AppData });
  }
}

export async function restoreBackupByName(name: string): Promise<void> {
  const text = await readTextFile(`${BACKUP_DIR}/${name}`, {
    baseDir: BaseDirectory.AppData,
  });
  await restoreFromText(text);
}

/** Legt beim App-Start höchstens einmal pro Tag eine Sicherung an. */
export async function autoBackupIfDue(lastBackupAt: string | null): Promise<boolean> {
  if (lastBackupAt) {
    const age = Date.now() - new Date(lastBackupAt).getTime();
    if (age < 20 * 60 * 60 * 1000) return false;
  }
  await backupNow();
  return true;
}
