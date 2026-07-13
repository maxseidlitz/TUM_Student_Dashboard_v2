import { getDb } from "./db";
import { toLocalIso } from "./format";
import type {
  CalEvent,
  ChatMsg,
  Conversation,
  Exam,
  Module,
  Resource,
  SlideChunk,
  SlideDocument,
  StudySession,
  Task,
} from "./types";

async function all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const db = await getDb();
  return db.select<T[]>(sql, params);
}

async function run(sql: string, params: unknown[] = []) {
  const db = await getDb();
  return db.execute(sql, params);
}

export const Modules = {
  list: () => all<Module>("SELECT * FROM modules ORDER BY name COLLATE NOCASE"),
  create: async (m: {
    name: string;
    code?: string | null;
    color: string;
    link?: string | null;
    notes?: string | null;
  }): Promise<number> => {
    const r = await run(
      "INSERT INTO modules (name, code, color, link, notes) VALUES ($1,$2,$3,$4,$5)",
      [m.name, m.code ?? null, m.color, m.link ?? null, m.notes ?? null],
    );
    return r.lastInsertId ?? 0;
  },
  update: (id: number, m: { name: string; code: string | null; color: string; link: string | null; notes: string | null }) =>
    run("UPDATE modules SET name=$1, code=$2, color=$3, link=$4, notes=$5 WHERE id=$6", [
      m.name,
      m.code,
      m.color,
      m.link,
      m.notes,
      id,
    ]),
  remove: async (id: number) => {
    await run("UPDATE events SET module_id=NULL WHERE module_id=$1", [id]);
    await run("UPDATE tasks SET module_id=NULL WHERE module_id=$1", [id]);
    await run("UPDATE exams SET module_id=NULL WHERE module_id=$1", [id]);
    await run("DELETE FROM modules WHERE id=$1", [id]);
  },
  /** Findet ein Modul per Code (falls vorhanden), sonst per Name; sonst wird eins angelegt. */
  upsertByCodeOrName: async (m: {
    name: string;
    code: string | null;
    color: string;
  }): Promise<number> => {
    const list = await all<Module>("SELECT * FROM modules");
    const byCode = m.code
      ? list.find((x) => x.code?.toUpperCase() === m.code!.toUpperCase())
      : undefined;
    const byName =
      byCode ??
      list.find((x) => x.name.trim().toLowerCase() === m.name.trim().toLowerCase());
    if (byName) {
      // Fehlenden Code nachtragen, wenn er erst jetzt bekannt ist
      if (m.code && !byName.code) {
        await run("UPDATE modules SET code=$1 WHERE id=$2", [m.code, byName.id]);
      }
      return byName.id;
    }
    const r = await run("INSERT INTO modules (name, code, color) VALUES ($1,$2,$3)", [
      m.name,
      m.code,
      m.color,
    ]);
    return r.lastInsertId ?? 0;
  },
};

export const Events = {
  list: () => all<CalEvent>("SELECT * FROM events ORDER BY start"),
  create: async (e: Omit<CalEvent, "id">): Promise<number> => {
    const r = await run(
      `INSERT INTO events (title, kind, start, end, original_start, location, module_id, series_key, ics_uid, source, is_modified, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        e.title,
        e.kind,
        e.start,
        e.end,
        e.original_start,
        e.location,
        e.module_id,
        e.series_key,
        e.ics_uid,
        e.source,
        e.is_modified,
        e.notes,
      ],
    );
    return r.lastInsertId ?? 0;
  },
  update: (
    id: number,
    e: { title: string; kind: string; start: string; end: string; location: string | null; module_id: number | null; notes: string | null; is_modified: number },
  ) =>
    run(
      "UPDATE events SET title=$1, kind=$2, start=$3, end=$4, location=$5, module_id=$6, notes=$7, is_modified=$8 WHERE id=$9",
      [e.title, e.kind, e.start, e.end, e.location, e.module_id, e.notes, e.is_modified, id],
    ),
  setModule: (id: number, moduleId: number | null) =>
    run("UPDATE events SET module_id=$1 WHERE id=$2", [moduleId, id]),
  remove: (id: number) => run("DELETE FROM events WHERE id=$1", [id]),
};

export const Exams = {
  list: () => all<Exam>("SELECT * FROM exams ORDER BY date"),
  create: async (e: {
    title: string;
    module_id: number | null;
    date: string;
    end_date?: string | null;
    location?: string | null;
    ects?: number | null;
    grade?: number | null;
    ics_uid?: string | null;
    notes?: string | null;
  }): Promise<number> => {
    const r = await run(
      `INSERT INTO exams (title, module_id, date, end_date, location, ects, grade, ics_uid, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        e.title,
        e.module_id,
        e.date,
        e.end_date ?? null,
        e.location ?? null,
        e.ects ?? null,
        e.grade ?? null,
        e.ics_uid ?? null,
        e.notes ?? null,
      ],
    );
    return r.lastInsertId ?? 0;
  },
  update: (
    id: number,
    e: { title: string; module_id: number | null; date: string; location: string | null; ects: number | null; grade: number | null; notes: string | null },
  ) =>
    run(
      "UPDATE exams SET title=$1, module_id=$2, date=$3, location=$4, ects=$5, grade=$6, notes=$7 WHERE id=$8",
      [e.title, e.module_id, e.date, e.location, e.ects, e.grade, e.notes, id],
    ),
  setModule: (id: number, moduleId: number | null) =>
    run("UPDATE exams SET module_id=$1 WHERE id=$2", [moduleId, id]),
  remove: async (id: number) => {
    await run("UPDATE tasks SET exam_id=NULL WHERE exam_id=$1", [id]);
    await run("UPDATE study_sessions SET exam_id=NULL WHERE exam_id=$1", [id]);
    await run("DELETE FROM exams WHERE id=$1", [id]);
  },
};

export const Tasks = {
  list: () => all<Task>("SELECT * FROM tasks ORDER BY done, priority, due_date IS NULL, due_date"),
  create: async (t: {
    title: string;
    description?: string | null;
    priority: number;
    due_date?: string | null;
    module_id?: number | null;
    exam_id?: number | null;
    source?: string;
  }): Promise<number> => {
    const r = await run(
      `INSERT INTO tasks (title, description, priority, due_date, module_id, exam_id, source)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        t.title,
        t.description ?? null,
        t.priority,
        t.due_date ?? null,
        t.module_id ?? null,
        t.exam_id ?? null,
        t.source ?? "manual",
      ],
    );
    return r.lastInsertId ?? 0;
  },
  update: (
    id: number,
    t: { title: string; description: string | null; priority: number; due_date: string | null; module_id: number | null; exam_id: number | null },
  ) =>
    run(
      "UPDATE tasks SET title=$1, description=$2, priority=$3, due_date=$4, module_id=$5, exam_id=$6 WHERE id=$7",
      [t.title, t.description, t.priority, t.due_date, t.module_id, t.exam_id, id],
    ),
  setDone: (id: number, done: boolean) =>
    run("UPDATE tasks SET done=$1, completed_at=$2 WHERE id=$3", [
      done ? 1 : 0,
      done ? toLocalIso(new Date()) : null,
      id,
    ]),
  remove: (id: number) => run("DELETE FROM tasks WHERE id=$1", [id]),
};

export const Sessions = {
  list: () => all<StudySession>("SELECT * FROM study_sessions ORDER BY started_at DESC"),
  create: async (s: { started_at: string; minutes: number; exam_id?: number | null; task_id?: number | null; note?: string | null }): Promise<number> => {
    const r = await run(
      "INSERT INTO study_sessions (started_at, minutes, exam_id, task_id, note) VALUES ($1,$2,$3,$4,$5)",
      [s.started_at, s.minutes, s.exam_id ?? null, s.task_id ?? null, s.note ?? null],
    );
    return r.lastInsertId ?? 0;
  },
};

export const Conversations = {
  list: () => all<Conversation>("SELECT * FROM conversations ORDER BY updated_at DESC"),
  create: async (title: string): Promise<number> => {
    const now = toLocalIso(new Date());
    const r = await run(
      "INSERT INTO conversations (title, created_at, updated_at) VALUES ($1,$2,$3)",
      [title, now, now],
    );
    return r.lastInsertId ?? 0;
  },
  touch: (id: number) =>
    run("UPDATE conversations SET updated_at=$1 WHERE id=$2", [toLocalIso(new Date()), id]),
  remove: async (id: number) => {
    await run("DELETE FROM messages WHERE conversation_id=$1", [id]);
    await run("DELETE FROM conversations WHERE id=$1", [id]);
  },
};

export const Messages = {
  list: (conversationId: number) =>
    all<ChatMsg>("SELECT * FROM messages WHERE conversation_id=$1 ORDER BY id", [conversationId]),
  create: async (conversationId: number, role: string, content: string): Promise<number> => {
    const r = await run(
      "INSERT INTO messages (conversation_id, role, content, created_at) VALUES ($1,$2,$3,$4)",
      [conversationId, role, content, toLocalIso(new Date())],
    );
    return r.lastInsertId ?? 0;
  },
};

export const Resources = {
  list: () => all<Resource>("SELECT * FROM resources ORDER BY category, title COLLATE NOCASE"),
  create: async (r0: { title: string; url: string; category?: string | null }): Promise<number> => {
    const r = await run("INSERT INTO resources (title, url, category) VALUES ($1,$2,$3)", [
      r0.title,
      r0.url,
      r0.category ?? null,
    ]);
    return r.lastInsertId ?? 0;
  },
  update: (id: number, r: { title: string; url: string; category: string | null }) =>
    run("UPDATE resources SET title=$1, url=$2, category=$3 WHERE id=$4", [r.title, r.url, r.category, id]),
  remove: (id: number) => run("DELETE FROM resources WHERE id=$1", [id]),
};

export const SlideDocs = {
  list: () =>
    all<SlideDocument>("SELECT * FROM slide_documents ORDER BY imported_at DESC"),
  byModule: (moduleId: number) =>
    all<SlideDocument>(
      "SELECT * FROM slide_documents WHERE module_id=$1 ORDER BY imported_at DESC",
      [moduleId],
    ),
  create: async (d: {
    module_id: number | null;
    filename: string;
    source_path: string | null;
    chunk_count: number;
  }): Promise<number> => {
    const r = await run(
      "INSERT INTO slide_documents (module_id, filename, source_path, chunk_count) VALUES ($1,$2,$3,$4)",
      [d.module_id, d.filename, d.source_path, d.chunk_count],
    );
    return r.lastInsertId ?? 0;
  },
  remove: (id: number) => run("DELETE FROM slide_documents WHERE id=$1", [id]),
};

export const SlideChunks = {
  /** Alle Chunks mit Embedding (für die Vektorsuche). Optional nach Modul gefiltert. */
  withEmbeddings: (moduleId?: number | null) =>
    moduleId == null
      ? all<SlideChunk>("SELECT * FROM slide_chunks WHERE embedding IS NOT NULL")
      : all<SlideChunk>(
          "SELECT * FROM slide_chunks WHERE embedding IS NOT NULL AND module_id=$1",
          [moduleId],
        ),
  countByModule: async (moduleId: number): Promise<number> => {
    const rows = await all<{ n: number }>(
      "SELECT COUNT(*) as n FROM slide_chunks WHERE module_id=$1",
      [moduleId],
    );
    return rows[0]?.n ?? 0;
  },
  create: (c: {
    document_id: number;
    module_id: number | null;
    ord: number;
    content: string;
    token_est: number;
    embedding: number[] | null;
  }) =>
    run(
      "INSERT INTO slide_chunks (document_id, module_id, ord, content, token_est, embedding) VALUES ($1,$2,$3,$4,$5,$6)",
      [c.document_id, c.module_id, c.ord, c.content, c.token_est, c.embedding],
    ),
};

export const SettingsRepo = {
  getAll: async (): Promise<Record<string, string>> => {
    const rows = await all<{ key: string; value: string }>("SELECT key, value FROM settings");
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  },
  set: (key: string, value: string) =>
    run(
      "INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT(key) DO UPDATE SET value=$2",
      [key, value],
    ),
};

/** Löscht alle Nutzdaten – Reihenfolge beachtet die Fremdschlüssel. */
export async function wipeAllData(): Promise<void> {
  for (const t of [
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
  ]) {
    await run(`DELETE FROM ${t}`);
  }
}
