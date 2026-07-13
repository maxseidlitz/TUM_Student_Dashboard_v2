import { describe, expect, it } from "vitest";
import { parseIcs } from "../lib/ical";

const TUM_FIXTURE = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "PRODID:-//TUMonline//EN",
  "BEGIN:VTIMEZONE",
  "TZID:Europe/Berlin",
  "END:VTIMEZONE",
  "BEGIN:VEVENT",
  "UID:tumonline-123456-20260112T081500@campus.tum.de",
  "DTSTART;TZID=Europe/Berlin:20260112T081500",
  "DTEND;TZID=Europe/Berlin:20260112T094500",
  "SUMMARY:Analysis für Informatik (MA0902) VO\\, Standardgruppe",
  "LOCATION:MW 2001\\, Carl-von-Linde-Hörsaal (5510.02.001)",
  "DESCRIPTION:fix\\; Abhaltung\\; ",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:tumonline-777-20260220T103000@campus.tum.de",
  "DTSTART:20260220T093000Z",
  "DTEND:20260220T120000Z",
  "SUMMARY:Prüfung Grundlagen Betriebssysteme (IN0009)",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:allday-1",
  "DTSTART;VALUE=DATE:20260301",
  "SUMMARY:Vorlesungsfrei",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:recurring-1",
  "DTSTART;TZID=Europe/Berlin:20260112T100000",
  "DTEND;TZID=Europe/Berlin:20260112T120000",
  "RRULE:FREQ=WEEKLY;COUNT=10",
  "SUMMARY:Serientermin",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("parseIcs", () => {
  it("parst TUMonline-Termine mit TZID, Escaping und Zeilenumbrüchen", () => {
    const { events, skippedRecurring } = parseIcs(TUM_FIXTURE);
    expect(events).toHaveLength(3);
    expect(skippedRecurring).toBe(1);

    const lecture = events[0];
    expect(lecture.summary).toBe("Analysis für Informatik (MA0902) VO, Standardgruppe");
    expect(lecture.location).toBe("MW 2001, Carl-von-Linde-Hörsaal (5510.02.001)");
    expect(lecture.start.getFullYear()).toBe(2026);
    expect(lecture.start.getHours()).toBe(8);
    expect(lecture.start.getMinutes()).toBe(15);
    expect(lecture.end.getHours()).toBe(9);
    expect(lecture.allDay).toBe(false);
  });

  it("wandelt UTC-Zeiten (Z-Suffix) korrekt um", () => {
    const { events } = parseIcs(TUM_FIXTURE);
    const exam = events.find((e) => e.summary.startsWith("Prüfung"));
    expect(exam).toBeDefined();
    // 09:30 UTC im Februar = 10:30 in Berlin (CET) – geräteabhängig lokal geprüft
    expect(exam!.start.getTime()).toBe(Date.UTC(2026, 1, 20, 9, 30, 0));
  });

  it("erkennt ganztägige Termine", () => {
    const { events } = parseIcs(TUM_FIXTURE);
    const allDay = events.find((e) => e.summary === "Vorlesungsfrei");
    expect(allDay?.allDay).toBe(true);
  });

  it("entfaltet gefaltete Zeilen (RFC 5545 folding)", () => {
    const folded = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:folded-1",
      "DTSTART:20260110T100000",
      "SUMMARY:Ein sehr langer Titel der über",
      " mehrere Zeilen gefaltet wurde",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const { events } = parseIcs(folded);
    expect(events[0].summary).toBe("Ein sehr langer Titel der übermehrere Zeilen gefaltet wurde");
  });

  it("setzt ein Ende von +1h, wenn DTEND fehlt", () => {
    const noEnd = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:noend-1",
      "DTSTART:20260110T100000",
      "SUMMARY:Ohne Ende",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\n");
    const { events } = parseIcs(noEnd);
    expect(events[0].end.getTime() - events[0].start.getTime()).toBe(3600_000);
  });
});
