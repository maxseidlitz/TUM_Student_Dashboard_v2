import type { Exam } from "./types";

export interface GradeStats {
  /** ECTS-gewichteter Schnitt über bestandene, benotete Prüfungen (TUM: Note ≤ 4,0). */
  average: number | null;
  /** Summe der ECTS aller bestandenen Prüfungen. */
  ectsCollected: number;
  gradedCount: number;
}

export function gradeStats(exams: Exam[]): GradeStats {
  const graded = exams.filter((e) => e.grade != null);
  const passed = graded.filter((e) => (e.grade as number) <= 4.0);

  let average: number | null = null;
  const weighted = passed.filter((e) => (e.ects ?? 0) > 0);
  if (weighted.length > 0 && weighted.length === passed.length) {
    const totalEcts = weighted.reduce((s, e) => s + (e.ects as number), 0);
    average = weighted.reduce((s, e) => s + (e.grade as number) * (e.ects as number), 0) / totalEcts;
  } else if (passed.length > 0) {
    // Ohne (vollständige) ECTS-Angaben: ungewichteter Schnitt
    average = passed.reduce((s, e) => s + (e.grade as number), 0) / passed.length;
  }

  return {
    average: average != null ? Math.round(average * 100) / 100 : null,
    ectsCollected: passed.reduce((s, e) => s + (e.ects ?? 0), 0),
    gradedCount: graded.length,
  };
}

export function gradesCsv(
  exams: Exam[],
  moduleName: (id: number | null) => string,
): string {
  const header = "Titel;Modul;Datum;ECTS;Note";
  const lines = exams
    .filter((e) => e.grade != null)
    .map((e) =>
      [
        e.title.replaceAll(";", ","),
        moduleName(e.module_id).replaceAll(";", ","),
        e.date.slice(0, 10),
        e.ects ?? "",
        String(e.grade).replace(".", ","),
      ].join(";"),
    );
  return [header, ...lines].join("\n");
}
