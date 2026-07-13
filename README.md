# TUM Study Portal

Persönliches Studien-Cockpit für TUM-Studierende: Prüfungen, Stundenplan, Aufgaben,
Fokus-Timer und ein privater KI-Assistent – alles lokal, keine Cloud.

## Starten

```bash
npm install
npm run tauri dev      # Entwicklung (öffnet die Desktop-App)
npm run tauri build    # Release-Build (.app / Installer)
npm test               # Unit-Tests (iCal-Parser, Noten, KI-Vorschläge)
```

Voraussetzungen: Node ≥ 20, Rust-Toolchain (stable).

## Architektur

| Schicht | Technik |
|---|---|
| Shell | Tauri 2 (Rust) – iCal-Fetch, KI-Streaming (`chat-delta`/`chat-done`-Events), SQLite-Migrationen |
| UI | React 19 + TypeScript, Tailwind v4, Zustand, react-router (Hash), i18next (de/en/tr) |
| Daten | SQLite (`studyportal.db` im App-Datenordner), JSON-Vollexport, tägliche Auto-Backups (letzte 14) |
| KI | Provider-Abstraktion: **Ollama** (lokal, Default) · **Claude API** · **Groq** – umschaltbar in den Einstellungen |

Wichtige Pfade:

- `src-tauri/src/ai.rs` – Streaming-Clients für alle drei Provider (SSE/NDJSON, Abbruch)
- `src-tauri/migrations/001_init.sql` – Datenbankschema
- `src/lib/ical.ts` + `src/lib/icalImport.ts` – TUMonline-iCal-Parser, Duplikat-Erkennung, Modulerkennung
- `src/lib/ai/context.ts` – lokal erzeugter Studien-Kontext für den Systemprompt
- `src/stores/` – globale Stores (Chat-Stream läuft beim Viewwechsel weiter)

## Prinzipien

Privacy First (alle Daten bleiben auf dem Gerät) · Ehrlichkeit vor Feature-Fülle
(sichtbare Fehler, keine Schein-Features) · Automatisieren statt abtippen (iCal-Import) ·
Vom Überblick zur Aktion.
