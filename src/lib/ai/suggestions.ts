import type { Priority } from "../types";

export interface TaskSuggestion {
  title: string;
  priority: Priority;
  due_date: string | null;
  exam: string | null;
  module: string | null;
}

const BLOCK_RE = /```tasks\s*\n([\s\S]*?)```/;

/** Zieht den ```tasks-Block aus einer Assistenten-Antwort. */
export function extractTaskSuggestions(text: string): TaskSuggestion[] {
  const m = text.match(BLOCK_RE);
  if (!m) return [];
  try {
    const parsed = JSON.parse(m[1]);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s) => s && typeof s.title === "string" && s.title.trim().length > 0)
      .slice(0, 5)
      .map((s) => ({
        title: String(s.title).trim().slice(0, 200),
        priority: ([1, 2, 3].includes(s.priority) ? s.priority : 2) as Priority,
        due_date:
          typeof s.due_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.due_date)
            ? s.due_date
            : null,
        exam: typeof s.exam === "string" && s.exam.trim() ? s.exam.trim() : null,
        module: typeof s.module === "string" && s.module.trim() ? s.module.trim() : null,
      }));
  } catch {
    return [];
  }
}

/** Entfernt den Vorschlagsblock für die Anzeige des Antworttexts. */
export function stripTaskBlock(text: string): string {
  return text.replace(BLOCK_RE, "").trim();
}
