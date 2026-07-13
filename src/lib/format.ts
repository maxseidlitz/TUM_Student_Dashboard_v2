import { format as dfFormat, differenceInCalendarDays } from "date-fns";
import { de, enUS, tr } from "date-fns/locale";
import i18n from "../i18n";

function locale() {
  switch (i18n.language) {
    case "en":
      return enUS;
    case "tr":
      return tr;
    default:
      return de;
  }
}

export function fmtDate(d: string | Date, pattern = "PP"): string {
  return dfFormat(new Date(d), pattern, { locale: locale() });
}

export function fmtTime(d: string | Date): string {
  return dfFormat(new Date(d), "HH:mm");
}

export function fmtWeekday(d: string | Date): string {
  return dfFormat(new Date(d), "EEEE", { locale: locale() });
}

export function daysUntil(d: string | Date): number {
  return differenceInCalendarDays(new Date(d), new Date());
}

/** Lokale ISO-Zeit ohne Zonenangabe – so werden alle Zeitpunkte gespeichert. */
export function toLocalIso(d: Date): string {
  const p = (n: number, l = 2) => String(n).padStart(l, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function toLocalDateStr(d: Date): string {
  return toLocalIso(d).slice(0, 10);
}

/** Für <input type="datetime-local"> */
export function toInputDateTime(iso: string): string {
  return iso.slice(0, 16);
}

export function fromInputDateTime(v: string): string {
  return v.length === 16 ? `${v}:00` : v;
}

export function minutesAsHours(minutes: number): string {
  return (minutes / 60).toFixed(1).replace(/\.0$/, "");
}
