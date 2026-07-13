import { describe, expect, it } from "vitest";
import { gradeStats, gradesCsv } from "../lib/grades";
import type { Exam } from "../lib/types";

function exam(partial: Partial<Exam>): Exam {
  return {
    id: 1,
    title: "Test",
    module_id: null,
    date: "2026-02-20T10:00:00",
    end_date: null,
    location: null,
    ects: null,
    grade: null,
    ics_uid: null,
    notes: null,
    created_at: "2026-01-01T00:00:00",
    ...partial,
  };
}

describe("gradeStats", () => {
  it("gewichtet den Schnitt nach ECTS", () => {
    const stats = gradeStats([
      exam({ id: 1, grade: 1.0, ects: 10 }),
      exam({ id: 2, grade: 3.0, ects: 5 }),
    ]);
    // (1,0·10 + 3,0·5) / 15 = 25/15 ≈ 1,67
    expect(stats.average).toBeCloseTo(1.67, 2);
    expect(stats.ectsCollected).toBe(15);
    expect(stats.gradedCount).toBe(2);
  });

  it("zählt nicht bestandene Prüfungen (5,0) nicht in den Schnitt", () => {
    const stats = gradeStats([
      exam({ id: 1, grade: 2.0, ects: 5 }),
      exam({ id: 2, grade: 5.0, ects: 5 }),
    ]);
    expect(stats.average).toBe(2.0);
    expect(stats.ectsCollected).toBe(5);
    expect(stats.gradedCount).toBe(2);
  });

  it("fällt auf ungewichteten Schnitt zurück, wenn ECTS fehlen", () => {
    const stats = gradeStats([
      exam({ id: 1, grade: 1.0 }),
      exam({ id: 2, grade: 2.0, ects: 5 }),
    ]);
    expect(stats.average).toBe(1.5);
  });

  it("liefert null ohne Noten", () => {
    const stats = gradeStats([exam({ id: 1 })]);
    expect(stats.average).toBeNull();
    expect(stats.gradedCount).toBe(0);
  });
});

describe("gradesCsv", () => {
  it("erzeugt deutschsprachige CSV mit Semikolon und Dezimalkomma", () => {
    const csv = gradesCsv(
      [exam({ id: 1, title: "Analysis", grade: 1.7, ects: 8, module_id: 1 })],
      () => "Mathe (MA0902)",
    );
    expect(csv.split("\n")[0]).toBe("Titel;Modul;Datum;ECTS;Note");
    expect(csv.split("\n")[1]).toBe("Analysis;Mathe (MA0902);2026-02-20;8;1,7");
  });
});
