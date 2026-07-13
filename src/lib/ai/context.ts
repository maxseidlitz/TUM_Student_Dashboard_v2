import { daysUntil, fmtTime, toLocalDateStr } from "../format";
import type { CalEvent, Exam, Module, StudySession, Task } from "../types";

const LANGUAGE_NAMES: Record<string, string> = {
  de: "German",
  en: "English",
  tr: "Turkish",
};

/**
 * Baut den Systemprompt mit einer lokal erzeugten Zusammenfassung der
 * Studiendaten. Nur diese Zusammenfassung verlässt das Gerät – und auch
 * nur beim gewählten KI-Anbieter.
 */
export function buildSystemPrompt(args: {
  modules: Module[];
  events: CalEvent[];
  exams: Exam[];
  tasks: Task[];
  sessions: StudySession[];
  language: string;
  /** Optionaler, vorab abgerufener Folien-Kontext (RAG). */
  retrieved?: string | null;
}): string {
  const { modules, events, exams, tasks, sessions, language, retrieved } = args;
  const now = new Date();
  const todayStr = toLocalDateStr(now);
  const moduleName = (id: number | null) =>
    modules.find((m) => m.id === id)?.name ?? null;

  const lines: string[] = [];
  lines.push(
    `You are the study assistant inside "TUM Study Portal", the personal study cockpit of a student at the Technical University of Munich.`,
    `Current date/time: ${now.toString()}.`,
    `Always answer in ${LANGUAGE_NAMES[language] ?? "German"}. Be concrete and actionable, refer to the student's actual data below, avoid generic filler. Keep answers compact and well-structured.`,
    ``,
    `STUDY DATA (summarized locally on the student's device):`,
  );

  const upcoming = exams
    .filter((e) => e.date >= todayStr)
    .slice(0, 8)
    .map((e) => {
      const studied = sessions
        .filter((s) => s.exam_id === e.id)
        .reduce((sum, s) => sum + s.minutes, 0);
      const mod = moduleName(e.module_id);
      return `- "${e.title}" on ${e.date.slice(0, 10)} (${daysUntil(e.date)} days left${mod ? `, module: ${mod}` : ""}${studied > 0 ? `, ${Math.round(studied / 6) / 10}h studied so far` : ""})`;
    });
  lines.push(`Upcoming exams:${upcoming.length ? "" : " none"}`);
  lines.push(...upcoming);

  const openTasks = tasks
    .filter((t) => !t.done)
    .slice(0, 12)
    .map((t) => {
      const mod = moduleName(t.module_id);
      return `- [P${t.priority}] "${t.title}"${t.due_date ? ` (due ${t.due_date})` : ""}${mod ? ` [${mod}]` : ""}`;
    });
  lines.push(``, `Open tasks (P1 = high priority):${openTasks.length ? "" : " none"}`);
  lines.push(...openTasks);

  const todayEvents = events
    .filter((e) => e.start.startsWith(todayStr))
    .map(
      (e) =>
        `- ${fmtTime(e.start)}–${fmtTime(e.end)} ${e.title}${e.location ? ` (${e.location})` : ""}`,
    );
  lines.push(``, `Today's schedule:${todayEvents.length ? "" : " nothing scheduled"}`);
  lines.push(...todayEvents);

  if (modules.length > 0) {
    lines.push(
      ``,
      `Modules: ${modules.map((m) => (m.code ? `${m.name} (${m.code})` : m.name)).join(", ")}`,
    );
  }

  const weekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
  const weekMinutes = sessions
    .filter((s) => new Date(s.started_at) >= weekAgo)
    .reduce((sum, s) => sum + s.minutes, 0);
  lines.push(``, `Focus time logged in the last 7 days: ${weekMinutes} minutes.`);

  if (retrieved && retrieved.trim()) {
    lines.push(
      ``,
      `COURSE MATERIAL (retrieved from the student's own lecture slides — use it to answer content questions and refer to it; say so if it doesn't contain the answer):`,
      retrieved,
    );
  }

  lines.push(
    ``,
    `TASK SUGGESTIONS: If (and only if) concrete to-dos would genuinely help, end your reply with a fenced code block tagged "tasks" containing a JSON array, e.g.:`,
    "```tasks",
    `[{"title": "…", "priority": 2, "due_date": "YYYY-MM-DD", "exam": null, "module": null}]`,
    "```",
    `Fields: title (string, in ${LANGUAGE_NAMES[language] ?? "German"}), priority 1|2|3 (1 = high), due_date or null, exam = exact exam title from above or null, module = exact module name or null. Maximum 5 suggestions, nothing else inside the block. The app renders them as one-click "create task" buttons.`,
  );

  return lines.join("\n");
}
