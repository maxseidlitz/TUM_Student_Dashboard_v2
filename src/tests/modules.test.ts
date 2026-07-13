import { describe, expect, it } from "vitest";
import {
  deriveModuleKey,
  deriveModules,
  qualifiesAsModule,
  detectModule,
} from "../lib/icalImport";
import type { IcsEvent } from "../lib/ical";

function ev(summary: string): IcsEvent {
  return {
    uid: null,
    summary,
    description: null,
    location: null,
    categories: null,
    start: new Date(),
    end: new Date(),
    allDay: false,
  };
}

describe("deriveModuleKey", () => {
  it("nutzt die TUMonline-Kennung als Schlüssel, wenn vorhanden", () => {
    const r = deriveModuleKey("Analysis für Informatik (MA0902) VO, Standardgruppe");
    expect(r.code).toBe("MA0902");
    expect(r.key).toBe("MA0902");
    expect(r.name).toBe("Analysis für Informatik");
  });

  it("erkennt Module OHNE Kennung über den bereinigten Namen", () => {
    const r = deriveModuleKey("Einführung in die Softwaretechnik Vorlesung");
    expect(r.code).toBeNull();
    expect(r.name).toBe("Einführung in die Softwaretechnik");
    expect(r.key).toBe("einfuhrung in die softwaretechnik");
  });

  it("führt Vorlesung und Übung desselben Fachs auf denselben Schlüssel", () => {
    const vo = deriveModuleKey("Diskrete Strukturen VO");
    const ue = deriveModuleKey("Diskrete Strukturen UE, Gruppe 03");
    const zue = deriveModuleKey("Diskrete Strukturen Zentralübung");
    expect(vo.key).toBe(ue.key);
    expect(ue.key).toBe(zue.key);
  });

  it("mit und ohne Code zusammengeführt wird über den Code-Schlüssel", () => {
    const withCode = deriveModuleKey("Lineare Algebra (MA0901) VO");
    expect(withCode.key).toBe("MA0901");
  });

  it("entfernt Gruppen- und Kurs-Suffixe", () => {
    expect(deriveModuleKey("Physik UE, Gruppe 12").name).toBe("Physik");
    expect(deriveModuleKey("Physik, Standardgruppe").name).toBe("Physik");
  });
});

describe("deriveModules + qualifiesAsModule", () => {
  it("zählt Wiederholungen und trennt echte Module von Einmal-Einträgen", () => {
    const events = [
      ev("Analysis für Informatik (MA0902) VO"),
      ev("Analysis für Informatik (MA0902) UE"),
      ev("Softwaretechnik Vorlesung"),
      ev("Softwaretechnik Vorlesung"),
      ev("Softwaretechnik Übung"),
      ev("Vorlesungsfrei"),
    ];
    const map = deriveModules(events);

    const analysis = map.get("MA0902")!;
    expect(analysis.count).toBe(2);
    expect(qualifiesAsModule(analysis)).toBe(true);

    const swt = map.get("softwaretechnik")!;
    expect(swt.count).toBe(3);
    expect(qualifiesAsModule(swt)).toBe(true);

    // Einmal-Eintrag ohne Code qualifiziert sich nicht als Modul
    const frei = map.get("vorlesungsfrei")!;
    expect(frei.count).toBe(1);
    expect(qualifiesAsModule(frei)).toBe(false);
  });

  it("erkennt genau 6 Module aus einem gemischten Kalender", () => {
    // Wochenraster: 6 Fächer, teils mit Code, teils ohne, je Vorlesung + Übung
    const week = [
      "Analysis (MA0902) VO",
      "Analysis (MA0902) UE",
      "Lineare Algebra (MA0901) VO",
      "Lineare Algebra (MA0901) UE",
      "Grundlagen Betriebssysteme (IN0009) VI",
      "Einführung in die Informatik VO",
      "Einführung in die Informatik Übung",
      "Technische Informatik Vorlesung",
      "Diskrete Strukturen Zentralübung",
    ];
    // zwei Wochen → jede Zeile doppelt (echte Wiederholung)
    const events = [...week, ...week].map(ev);
    const qualified = [...deriveModules(events).values()].filter(qualifiesAsModule);
    expect(qualified).toHaveLength(6);
  });
});

describe("detectModule (bestehend, unverändert)", () => {
  it("erkennt TUMonline-Kennungen", () => {
    expect(detectModule("GBS - Grundlagen Betriebssysteme (IN0009) VI")).toEqual({
      code: "IN0009",
      name: "GBS - Grundlagen Betriebssysteme",
    });
  });
});
