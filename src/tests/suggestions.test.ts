import { describe, expect, it } from "vitest";
import { extractTaskSuggestions, stripTaskBlock } from "../lib/ai/suggestions";
import { detectModule } from "../lib/icalImport";

describe("extractTaskSuggestions", () => {
  const reply = [
    "Hier ist dein Plan für die Woche.",
    "",
    "```tasks",
    '[{"title": "Kapitel 3 wiederholen", "priority": 1, "due_date": "2026-07-12", "exam": "Analysis (MA0902)", "module": null},',
    ' {"title": "Übungsblatt 5", "priority": 2, "due_date": null, "exam": null, "module": "Analysis"}]',
    "```",
  ].join("\n");

  it("extrahiert valide Vorschläge", () => {
    const s = extractTaskSuggestions(reply);
    expect(s).toHaveLength(2);
    expect(s[0]).toEqual({
      title: "Kapitel 3 wiederholen",
      priority: 1,
      due_date: "2026-07-12",
      exam: "Analysis (MA0902)",
      module: null,
    });
  });

  it("normalisiert ungültige Werte", () => {
    const s = extractTaskSuggestions('```tasks\n[{"title":"x","priority":9,"due_date":"bald"}]\n```');
    expect(s[0].priority).toBe(2);
    expect(s[0].due_date).toBeNull();
  });

  it("liefert leeres Array bei kaputtem JSON", () => {
    expect(extractTaskSuggestions("```tasks\nkein json\n```")).toEqual([]);
    expect(extractTaskSuggestions("keine Blöcke")).toEqual([]);
  });

  it("entfernt den Block aus dem Anzeigetext", () => {
    expect(stripTaskBlock(reply)).toBe("Hier ist dein Plan für die Woche.");
  });
});

describe("detectModule", () => {
  it("erkennt TUMonline-Kennungen", () => {
    expect(detectModule("Analysis für Informatik (MA0902) VO, Standardgruppe")).toEqual({
      code: "MA0902",
      name: "Analysis für Informatik",
    });
    expect(detectModule("GBS - Grundlagen Betriebssysteme (IN0009) VI")).toEqual({
      code: "IN0009",
      name: "GBS - Grundlagen Betriebssysteme",
    });
  });

  it("liefert null ohne Kennung", () => {
    expect(detectModule("Mittagspause")).toBeNull();
  });
});
