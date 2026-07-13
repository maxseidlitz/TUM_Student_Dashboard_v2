import { invoke } from "@tauri-apps/api/core";
import { parseIcs, type IcsEvent } from "./ical";
import { Events, Exams, Modules } from "./repos";
import { toLocalIso } from "./format";
import type { EventKind } from "./types";

export interface ImportResult {
  imported: number;
  duplicates: number;
  skippedRecurring: number;
  modulesCreated: number;
}

export const MODULE_COLORS = [
  "#3d5a80",
  "#7a5c9e",
  "#1f7a55",
  "#b45309",
  "#8a4f7d",
  "#2f6f8f",
  "#a3543a",
  "#5b7553",
];

/** Erkennt TUMonline-Modulkennungen wie "(IN0009)" oder "(MA0902)" im Titel. */
export function detectModule(summary: string): { code: string; name: string } | null {
  const m = summary.match(/\(([A-Z]{1,4}\d{3,6}[A-Za-z0-9]*)\)/);
  if (!m) return null;
  const code = m[1];
  let name = summary.slice(0, m.index).trim();
  // Kürzel wie "VO", "UE" und Trennzeichen am Ende entfernen
  name = name.replace(/[-–,:.\s]+$/, "").trim();
  return { code, name: name || code };
}

// Veranstaltungs-Typ-Kürzel und -Wörter, die aus dem Titel entfernt werden,
// damit Vorlesung und Übung desselben Fachs denselben Modul-Schlüssel ergeben.
const TYPE_TOKENS = [
  "vorlesung",
  "zentralübung",
  "zentraluebung",
  "tutorübung",
  "tutoruebung",
  "tutorium",
  "übung",
  "uebung",
  "praktikum",
  "seminar",
  "repetitorium",
  "fragestunde",
  "vo",
  "vu",
  "vi",
  "vl",
  "ue",
  "uk",
  "ps",
  "se",
  "pr",
  "hs",
];

/** Entfernt diakritische Zeichen für einen stabilen, vergleichbaren Schlüssel. */
function foldDiacritics(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss");
}

// Diakritika-gefaltete Typ-Tokens für den Vergleich (JS-`\b` ist bei Umlauten
// unzuverlässig, deshalb token-basierter Abgleich statt Regex-Wortgrenzen).
const TYPE_SET = new Set(TYPE_TOKENS.map((t) => foldDiacritics(t)));

/**
 * Bereinigt einen Kalendertitel zu seinem Modul-Basisnamen: entfernt die
 * TUMonline-Kennung, Gruppen-/Kurs-Suffixe und Veranstaltungstyp-Kürzel.
 */
function cleanBaseName(summary: string): string {
  let s = summary;
  // Modulkennung "(IN0009)" entfernen
  s = s.replace(/\([A-Z]{1,4}\d{3,6}[A-Za-z0-9]*\)/g, " ");
  // Gruppen-/Kurs-/Kohorten-Suffixe am Ende entfernen
  s = s.replace(
    /[,;–-]?\s*(standardgruppe|gruppe\s*\w+|kurs\s*\w+|kohorte\s*\w+|group\s*\w+)\s*$/gi,
    " ",
  );
  // Nach Trennzeichen in Tokens zerlegen und Typwörter herausfiltern
  const tokens = s.split(/[\s,;:.–/\\-]+/).filter(Boolean);
  const kept = tokens.filter((tok) => !TYPE_SET.has(foldDiacritics(tok.toLowerCase())));
  return kept.join(" ").trim();
}

export interface ModuleKey {
  /** Stabiler Vergleichsschlüssel (Code großgeschrieben oder normalisierter Name). */
  key: string;
  /** Lesbarer Modulname (Original-Casing, ohne Code/Typ/Gruppe). */
  name: string;
  /** TUMonline-Kennung, falls im Titel vorhanden. */
  code: string | null;
}

/**
 * Leitet aus einem Kalendertitel den Modul-Schlüssel ab – funktioniert auch
 * ohne TUMonline-Kennung. Vorlesung und Übung desselben Fachs ergeben denselben
 * Schlüssel, weil beide auf den bereinigten Basisnamen reduziert werden.
 */
export function deriveModuleKey(summary: string): ModuleKey {
  const det = detectModule(summary);
  const name = cleanBaseName(summary) || det?.name || summary.trim();
  if (det) {
    return { key: det.code.toUpperCase(), name, code: det.code };
  }
  return { key: foldDiacritics(name.toLowerCase()).replace(/\s+/g, " ").trim(), name, code: null };
}

export interface DerivedModule {
  key: string;
  name: string;
  code: string | null;
  count: number;
}

/**
 * Gruppiert alle Nicht-Prüfungs-Termine nach Modul-Schlüssel und zählt ihr
 * Vorkommen. So lassen sich echte, wiederkehrende Module von Einmal-Einträgen
 * (z. B. „Vorlesungsfrei") trennen.
 */
export function deriveModules(events: IcsEvent[]): Map<string, DerivedModule> {
  const map = new Map<string, DerivedModule>();
  for (const e of events) {
    if (detectKind(e) === "exam") continue;
    const { key, name, code } = deriveModuleKey(e.summary);
    if (!key) continue;
    const existing = map.get(key);
    if (existing) {
      existing.count++;
      // Vollständigsten Namen behalten, Code ergänzen falls erst später gesehen
      if (name.length > existing.name.length) existing.name = name;
      if (!existing.code && code) existing.code = code;
    } else {
      map.set(key, { key, name, code, count: 1 });
    }
  }
  return map;
}

/** Ein Modul-Schlüssel wird angelegt, wenn er einen Code hat ODER mehrfach vorkommt. */
export function qualifiesAsModule(m: DerivedModule): boolean {
  return m.code != null || m.count >= 2;
}

export function detectKind(e: IcsEvent): EventKind {
  const hay = `${e.summary} ${e.categories ?? ""} ${e.description ?? ""}`.toLowerCase();
  if (/(prüfung|pruefung|klausur|exam\b|examination)/.test(hay)) return "exam";
  return "lecture";
}

/**
 * Legt aus den abgeleiteten Modulen die qualifizierten (Code oder count>=2) in
 * der DB an bzw. verknüpft bestehende und liefert eine Map key→moduleId zurück.
 */
async function upsertQualifiedModules(
  derived: Map<string, DerivedModule>,
): Promise<Map<string, number>> {
  const existingCount = (await Modules.list()).length;
  const keyToId = new Map<string, number>();
  let colorIdx = existingCount;
  for (const m of derived.values()) {
    if (!qualifiesAsModule(m)) continue;
    const color = MODULE_COLORS[colorIdx % MODULE_COLORS.length];
    const id = await Modules.upsertByCodeOrName({ name: m.name, code: m.code, color });
    keyToId.set(m.key, id);
    colorIdx++;
  }
  return keyToId;
}

/** Ordnet Modul-Schlüssel bestehender Module ihrer id zu (Code bzw. normalisierter Name). */
async function existingModuleLookup(): Promise<Map<string, number>> {
  const lookup = new Map<string, number>();
  for (const m of await Modules.list()) {
    const key = m.code
      ? m.code.toUpperCase()
      : foldDiacritics(m.name.toLowerCase()).replace(/\s+/g, " ").trim();
    lookup.set(key, m.id);
  }
  return lookup;
}

export async function fetchIcs(url: string): Promise<string> {
  return invoke<string>("fetch_ical", { url: url.trim() });
}

/** Importiert Vorlesungs-/Übungstermine; Duplikate werden über UID+Startzeit erkannt. */
export async function importScheduleIcs(icsText: string): Promise<ImportResult> {
  const { events, skippedRecurring } = parseIcs(icsText);
  const existing = await Events.list();
  const seen = new Set<string>();
  for (const ev of existing) {
    if (ev.ics_uid) seen.add(`u:${ev.ics_uid}|${ev.original_start ?? ev.start}`);
    seen.add(`t:${ev.title}|${ev.original_start ?? ev.start}`);
  }

  // Pass 1: Module aus allen (nicht-Prüfungs-)Terminen ableiten und anlegen.
  const modulesBefore = (await Modules.list()).length;
  const derived = deriveModules(events);
  const keyToModuleId = await upsertQualifiedModules(derived);

  // Pass 2: Termine anlegen und über ihren Modul-Schlüssel verknüpfen.
  let imported = 0;
  let duplicates = 0;

  for (const e of events) {
    const startIso = toLocalIso(e.start);
    const key = e.uid ? `u:${e.uid}|${startIso}` : `t:${e.summary}|${startIso}`;
    const titleKey = `t:${e.summary}|${startIso}`;
    if (seen.has(key) || seen.has(titleKey)) {
      duplicates++;
      continue;
    }
    seen.add(key);
    seen.add(titleKey);

    const moduleId =
      detectKind(e) === "exam"
        ? null
        : keyToModuleId.get(deriveModuleKey(e.summary).key) ?? null;
    await Events.create({
      title: e.summary,
      kind: detectKind(e),
      start: startIso,
      end: toLocalIso(e.end),
      original_start: startIso,
      location: e.location,
      module_id: moduleId,
      series_key: e.summary,
      ics_uid: e.uid,
      source: "import",
      is_modified: 0,
      notes: null,
    });
    imported++;
  }

  const modulesCreated = (await Modules.list()).length - modulesBefore;
  return { imported, duplicates, skippedRecurring, modulesCreated };
}

/**
 * Leitet Module aus den bereits importierten Terminen in der Datenbank neu ab,
 * legt fehlende an und zieht die Modul-Verknüpfung von Terminen und Prüfungen
 * nach. Heilt Altbestände, ohne dass neu importiert werden muss.
 */
export async function rederiveModulesFromEvents(): Promise<{
  modulesCreated: number;
  eventsLinked: number;
  examsLinked: number;
}> {
  const events = await Events.list();
  const asIcs = (title: string): IcsEvent => ({
    uid: null,
    summary: title,
    description: null,
    location: null,
    categories: null,
    start: new Date(),
    end: new Date(),
    allDay: false,
  });

  const modulesBefore = (await Modules.list()).length;
  const derived = deriveModules(events.map((e) => asIcs(e.title)));
  const keyToModuleId = await upsertQualifiedModules(derived);

  let eventsLinked = 0;
  for (const e of events) {
    if (e.kind === "exam") continue;
    const moduleId = keyToModuleId.get(deriveModuleKey(e.title).key) ?? null;
    if (moduleId != null && moduleId !== e.module_id) {
      await Events.setModule(e.id, moduleId);
      eventsLinked++;
    }
  }

  // Prüfungen ebenfalls nach Titel zuordnen (nur wenn eindeutig ein Modul passt).
  let examsLinked = 0;
  for (const ex of await Exams.list()) {
    const moduleId = keyToModuleId.get(deriveModuleKey(ex.title).key) ?? null;
    if (moduleId != null && moduleId !== ex.module_id) {
      await Exams.setModule(ex.id, moduleId);
      examsLinked++;
    }
  }

  const modulesCreated = (await Modules.list()).length - modulesBefore;
  return { modulesCreated, eventsLinked, examsLinked };
}

/** Importiert Prüfungstermine. Enthält der Kalender erkennbare Prüfungen, werden nur diese übernommen. */
export async function importExamsIcs(icsText: string): Promise<ImportResult> {
  const { events, skippedRecurring } = parseIcs(icsText);
  const examEvents = events.filter((e) => detectKind(e) === "exam");
  const source = examEvents.length > 0 ? examEvents : events;

  const existing = await Exams.list();
  const seen = new Set<string>();
  for (const ex of existing) {
    if (ex.ics_uid) seen.add(`u:${ex.ics_uid}`);
    seen.add(`t:${ex.title}|${ex.date.slice(0, 10)}`);
  }

  const modulesBefore = (await Modules.list()).length;
  const lookup = await existingModuleLookup();
  let imported = 0;
  let duplicates = 0;

  for (const e of source) {
    const dateIso = toLocalIso(e.start);
    const uidKey = e.uid ? `u:${e.uid}` : null;
    const titleKey = `t:${e.summary}|${dateIso.slice(0, 10)}`;
    if ((uidKey && seen.has(uidKey)) || seen.has(titleKey)) {
      duplicates++;
      continue;
    }
    if (uidKey) seen.add(uidKey);
    seen.add(titleKey);

    // An bestehendes Modul knüpfen; bei vorhandenem Code notfalls neu anlegen
    // (eine einzelne Prüfung ohne Code erzeugt kein Modul).
    const dm = deriveModuleKey(e.summary);
    let moduleId = lookup.get(dm.key) ?? null;
    if (moduleId == null && dm.code) {
      const color = MODULE_COLORS[(modulesBefore + lookup.size) % MODULE_COLORS.length];
      moduleId = await Modules.upsertByCodeOrName({ name: dm.name, code: dm.code, color });
      lookup.set(dm.key, moduleId);
    }
    await Exams.create({
      title: e.summary,
      module_id: moduleId,
      date: dateIso,
      end_date: toLocalIso(e.end),
      location: e.location,
      ics_uid: e.uid,
    });
    imported++;
  }

  const modulesCreated = (await Modules.list()).length - modulesBefore;
  return { imported, duplicates, skippedRecurring, modulesCreated };
}
