/**
 * Minimaler, robuster iCalendar-Parser für TUMonline-Exporte.
 * TUMonline exportiert jede Terminwiederholung als eigenes VEVENT –
 * RRULE-Serien werden deshalb nicht expandiert, sondern gezählt und gemeldet.
 */

export interface IcsEvent {
  uid: string | null;
  summary: string;
  description: string | null;
  location: string | null;
  categories: string | null;
  start: Date;
  end: Date;
  allDay: boolean;
}

export interface ParseResult {
  events: IcsEvent[];
  skippedRecurring: number;
}

function unescapeText(v: string): string {
  return v
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\");
}

function parseIcsDate(value: string): { date: Date; allDay: boolean } | null {
  // Reines Datum (ganztägig): 20260112
  let m = value.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) {
    return { date: new Date(+m[1], +m[2] - 1, +m[3]), allDay: true };
  }
  // Datum + Zeit: 20260112T081500 oder ...Z (UTC)
  m = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  const date = z
    ? new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s))
    : // TZID=Europe/Berlin wird als lokale Zeit interpretiert (Gerät steht auf Berlin-Zeit)
      new Date(+y, +mo - 1, +d, +h, +mi, +s);
  return { date, allDay: false };
}

export function parseIcs(text: string): ParseResult {
  const rawLines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");

  // Zeilen entfalten: Fortsetzungszeilen beginnen mit Leerzeichen/Tab
  const lines: string[] = [];
  for (const line of rawLines) {
    if ((line.startsWith(" ") || line.startsWith("\t")) && lines.length > 0) {
      lines[lines.length - 1] += line.slice(1);
    } else {
      lines.push(line);
    }
  }

  const events: IcsEvent[] = [];
  let skippedRecurring = 0;
  let cur: Record<string, { params: string; value: string }> | null = null;

  for (const line of lines) {
    const trimmed = line.trimEnd();
    if (trimmed === "BEGIN:VEVENT") {
      cur = {};
      continue;
    }
    if (trimmed === "END:VEVENT") {
      if (cur) {
        const ev = buildEvent(cur);
        if (ev === "recurring") skippedRecurring++;
        else if (ev) events.push(ev);
      }
      cur = null;
      continue;
    }
    if (!cur) continue;

    const m = trimmed.match(/^([A-Za-z0-9-]+)((?:;[^:]*)?):(.*)$/);
    if (!m) continue;
    const name = m[1].toUpperCase();
    cur[name] = { params: m[2] ?? "", value: m[3] ?? "" };
  }

  events.sort((a, b) => a.start.getTime() - b.start.getTime());
  return { events, skippedRecurring };
}

function buildEvent(
  props: Record<string, { params: string; value: string }>,
): IcsEvent | "recurring" | null {
  if (props.RRULE) return "recurring";
  const dtstart = props.DTSTART ? parseIcsDate(props.DTSTART.value) : null;
  if (!dtstart) return null;

  let end = props.DTEND ? parseIcsDate(props.DTEND.value) : null;
  if (!end) {
    // Fallback: 1 Stunde (bzw. Tagesende bei ganztägig)
    const e = new Date(dtstart.date);
    if (dtstart.allDay) e.setDate(e.getDate() + 1);
    else e.setHours(e.getHours() + 1);
    end = { date: e, allDay: dtstart.allDay };
  }
  if (end.date.getTime() < dtstart.date.getTime()) {
    end = { ...end, date: new Date(dtstart.date.getTime() + 60 * 60 * 1000) };
  }

  return {
    uid: props.UID ? props.UID.value.trim() : null,
    summary: props.SUMMARY ? unescapeText(props.SUMMARY.value).trim() : "(ohne Titel)",
    description: props.DESCRIPTION ? unescapeText(props.DESCRIPTION.value).trim() : null,
    location: props.LOCATION ? unescapeText(props.LOCATION.value).trim() || null : null,
    categories: props.CATEGORIES ? unescapeText(props.CATEGORIES.value).trim() || null : null,
    start: dtstart.date,
    end: end.date,
    allDay: dtstart.allDay,
  };
}
