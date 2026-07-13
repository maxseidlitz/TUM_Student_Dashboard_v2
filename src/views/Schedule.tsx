import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { addDays, getISOWeek, isSameDay, startOfWeek } from "date-fns";
import { ask } from "@tauri-apps/plugin-dialog";
import { CalendarDays, ChevronLeft, ChevronRight, Download, List, Plus } from "lucide-react";
import { useData } from "../stores/data";
import { Events } from "../lib/repos";
import {
  fmtDate,
  fmtTime,
  fromInputDateTime,
  toInputDateTime,
  toLocalIso,
} from "../lib/format";
import { toast } from "../stores/toasts";
import i18n from "../i18n";
import { Badge, Button, EmptyState, Field, Input, Select, Textarea } from "../components/ui";
import { Modal } from "../components/Modal";
import { ImportDialog } from "../components/ImportDialog";
import type { CalEvent, EventKind } from "../lib/types";

const DAY_START = 7;
const DAY_END = 21;
const HOUR_PX = 46;

function EventModal({
  event,
  defaultStart,
  onClose,
}: {
  event: CalEvent | null;
  defaultStart?: Date;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const data = useData();
  const base = defaultStart ?? new Date();
  base.setMinutes(0, 0, 0);

  const [title, setTitle] = useState(event?.title ?? "");
  const [kind, setKind] = useState<EventKind>(event?.kind ?? "lecture");
  const [start, setStart] = useState(toInputDateTime(event?.start ?? toLocalIso(base)));
  const [end, setEnd] = useState(
    toInputDateTime(event?.end ?? toLocalIso(new Date(base.getTime() + 90 * 60000))),
  );
  const [location, setLocation] = useState(event?.location ?? "");
  const [moduleId, setModuleId] = useState<string>(event?.module_id?.toString() ?? "");
  const [notes, setNotes] = useState(event?.notes ?? "");

  const save = async () => {
    if (!title.trim() || !start || !end) return;
    try {
      const payload = {
        title: title.trim(),
        kind,
        start: fromInputDateTime(start),
        end: fromInputDateTime(end),
        location: location.trim() || null,
        module_id: moduleId ? Number(moduleId) : null,
        notes: notes.trim() || null,
      };
      if (event) {
        const moved =
          event.source === "import" &&
          (payload.start !== event.start || payload.end !== event.end);
        await Events.update(event.id, {
          ...payload,
          is_modified: event.is_modified || moved ? 1 : 0,
        });
      } else {
        await Events.create({
          ...payload,
          original_start: null,
          series_key: null,
          ics_uid: null,
          source: "manual",
          is_modified: 0,
        });
      }
      await data.reload();
      onClose();
    } catch (e) {
      toast.error(i18n.t("errors.save", { message: String(e) }));
    }
  };

  const remove = async () => {
    if (!event) return;
    const ok = await ask(t("schedule.deleteConfirm"), {
      title: t("common.confirmDeleteTitle"),
      kind: "warning",
    });
    if (!ok) return;
    await Events.remove(event.id);
    await data.reload();
    onClose();
  };

  return (
    <Modal
      title={event ? t("schedule.editEvent") : t("schedule.addEvent")}
      onClose={onClose}
      footer={
        <>
          {event && (
            <Button variant="danger" onClick={() => void remove()} className="mr-auto">
              {t("common.delete")}
            </Button>
          )}
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button variant="primary" onClick={() => void save()} disabled={!title.trim()}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {event?.source === "import" && (
          <p className="text-[12px] text-graphite bg-surface-2 rounded-md px-3 py-2">
            {t("schedule.onlyThisEvent")}
          </p>
        )}
        <Field label={t("schedule.fields.title")}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("schedule.fields.start")}>
            <Input
              type="datetime-local"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </Field>
          <Field label={t("schedule.fields.end")}>
            <Input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("schedule.fields.kind")}>
            <Select value={kind} onChange={(e) => setKind(e.target.value as EventKind)}>
              <option value="lecture">{t("schedule.kinds.lecture")}</option>
              <option value="exam">{t("schedule.kinds.exam")}</option>
              <option value="other">{t("schedule.kinds.other")}</option>
            </Select>
          </Field>
          <Field label={t("schedule.fields.module")}>
            <Select value={moduleId} onChange={(e) => setModuleId(e.target.value)}>
              <option value="">{t("common.none")}</option>
              {data.modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={t("schedule.fields.location")}>
          <Input value={location} onChange={(e) => setLocation(e.target.value)} />
        </Field>
        <Field label={t("schedule.fields.notes")}>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>
      </div>
    </Modal>
  );
}

function WeekGrid({
  days,
  onSelect,
}: {
  days: Date[];
  onSelect: (e: CalEvent) => void;
}) {
  const data = useData();
  const hours = Array.from({ length: DAY_END - DAY_START }, (_, i) => DAY_START + i);

  return (
    <div className="card overflow-hidden">
      <div
        className="grid border-b border-line"
        style={{ gridTemplateColumns: `52px repeat(${days.length}, 1fr)` }}
      >
        <div />
        {days.map((d) => (
          <div
            key={d.toISOString()}
            className={`px-2 py-2 text-center border-l border-line ${
              isSameDay(d, new Date()) ? "bg-accent-soft/60" : ""
            }`}
          >
            <div className="text-[11px] uppercase tracking-wide text-graphite">
              {fmtDate(d, "EEE")}
            </div>
            <div className="font-mono text-[14px] font-medium tabular-nums">
              {fmtDate(d, "d.M.")}
            </div>
          </div>
        ))}
      </div>
      <div
        className="grid relative"
        style={{ gridTemplateColumns: `52px repeat(${days.length}, 1fr)` }}
      >
        <div className="relative" style={{ height: hours.length * HOUR_PX }}>
          {hours.map((h) => (
            <div
              key={h}
              className="absolute right-2 -translate-y-1/2 font-mono text-[10px] text-graphite tabular-nums"
              style={{ top: (h - DAY_START) * HOUR_PX }}
            >
              {h > DAY_START ? `${String(h).padStart(2, "0")}:00` : ""}
            </div>
          ))}
        </div>
        {days.map((d) => {
          const dayEvents = data.events.filter((e) => isSameDay(new Date(e.start), d));
          return (
            <div
              key={d.toISOString()}
              className={`relative border-l border-line ${
                isSameDay(d, new Date()) ? "bg-accent-soft/25" : ""
              }`}
              style={{ height: hours.length * HOUR_PX }}
            >
              {hours.map((h) => (
                <div
                  key={h}
                  className="absolute left-0 right-0 border-t border-line/60"
                  style={{ top: (h - DAY_START) * HOUR_PX }}
                />
              ))}
              {dayEvents.map((e) => {
                const s = new Date(e.start);
                const en = new Date(e.end);
                const startH = s.getHours() + s.getMinutes() / 60;
                const endH = en.getHours() + en.getMinutes() / 60;
                const top = Math.max(0, (startH - DAY_START) * HOUR_PX);
                const height = Math.max(
                  22,
                  (Math.min(endH, DAY_END) - Math.max(startH, DAY_START)) * HOUR_PX - 2,
                );
                const mod = data.modules.find((m) => m.id === e.module_id);
                const color = mod?.color ?? "var(--graphite)";
                return (
                  <button
                    key={e.id}
                    onClick={() => onSelect(e)}
                    className={`absolute left-0.5 right-1 rounded px-1.5 py-1 text-left overflow-hidden cursor-pointer hover:opacity-90 ${
                      e.kind === "exam" ? "bg-warn-soft" : "bg-surface-2"
                    }`}
                    style={{ top, height, borderLeft: `3px solid ${color}` }}
                    title={e.title}
                  >
                    <div className="font-mono text-[10px] text-graphite tabular-nums leading-none">
                      {fmtTime(e.start)}
                    </div>
                    <div className="text-[11px] font-medium leading-tight truncate">
                      {e.title}
                    </div>
                    {height > 44 && e.location && (
                      <div className="text-[10px] text-graphite truncate">{e.location}</div>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Schedule() {
  const { t } = useTranslation();
  const data = useData();
  const [view, setView] = useState<"week" | "list">("week");
  const [weekOffset, setWeekOffset] = useState(0);
  const [editEvent, setEditEvent] = useState<CalEvent | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);

  const weekStart = useMemo(
    () => startOfWeek(addDays(new Date(), weekOffset * 7), { weekStartsOn: 1 }),
    [weekOffset],
  );

  const hasWeekend = data.events.some((e) => {
    const d = new Date(e.start);
    return d >= weekStart && d < addDays(weekStart, 7) && (d.getDay() === 0 || d.getDay() === 6);
  });
  const days = Array.from({ length: hasWeekend ? 7 : 5 }, (_, i) => addDays(weekStart, i));

  const weekEvents = data.events
    .filter((e) => {
      const d = new Date(e.start);
      return d >= weekStart && d < addDays(weekStart, 7);
    })
    .sort((a, b) => a.start.localeCompare(b.start));

  return (
    <div className="space-y-4">
      <header className="flex items-center gap-3 flex-wrap">
        <h1 className="text-[22px] font-semibold tracking-tight mr-auto">
          {t("schedule.title")}
        </h1>
        <div className="flex items-center border border-line rounded-md overflow-hidden">
          <button
            onClick={() => setView("week")}
            className={`px-2.5 h-8 text-[13px] flex items-center gap-1.5 cursor-pointer ${view === "week" ? "bg-accent-soft text-accent font-medium" : "text-graphite hover:bg-surface-2"}`}
          >
            <CalendarDays size={14} /> {t("schedule.weekView")}
          </button>
          <button
            onClick={() => setView("list")}
            className={`px-2.5 h-8 text-[13px] flex items-center gap-1.5 cursor-pointer border-l border-line ${view === "list" ? "bg-accent-soft text-accent font-medium" : "text-graphite hover:bg-surface-2"}`}
          >
            <List size={14} /> {t("schedule.listView")}
          </button>
        </div>
        <Button onClick={() => setShowImport(true)}>
          <Download size={14} /> {t("schedule.import")}
        </Button>
        <Button variant="primary" onClick={() => setShowAdd(true)}>
          <Plus size={14} /> {t("schedule.addEvent")}
        </Button>
      </header>

      <div className="flex items-center gap-2">
        <Button size="sm" onClick={() => setWeekOffset(weekOffset - 1)} aria-label="prev">
          <ChevronLeft size={14} />
        </Button>
        <Button size="sm" onClick={() => setWeekOffset(0)}>
          {t("common.today")}
        </Button>
        <Button size="sm" onClick={() => setWeekOffset(weekOffset + 1)} aria-label="next">
          <ChevronRight size={14} />
        </Button>
        <span className="text-[13px] text-graphite ml-1">
          {t("common.week", { week: getISOWeek(weekStart) })} ·{" "}
          {fmtDate(weekStart, "d. MMM")} – {fmtDate(addDays(weekStart, days.length - 1), "d. MMM")}
        </span>
      </div>

      {data.events.length === 0 ? (
        <EmptyState>{t("schedule.noEvents")}</EmptyState>
      ) : view === "week" ? (
        <WeekGrid days={days} onSelect={setEditEvent} />
      ) : weekEvents.length === 0 ? (
        <EmptyState>{t("dashboard.freeDay")}</EmptyState>
      ) : (
        <div className="space-y-4">
          {days
            .filter((d) => weekEvents.some((e) => isSameDay(new Date(e.start), d)))
            .map((d) => (
              <section key={d.toISOString()}>
                <div className="eyebrow mb-1.5">{fmtDate(d, "EEEE, d. MMMM")}</div>
                <div className="card divide-y divide-line">
                  {weekEvents
                    .filter((e) => isSameDay(new Date(e.start), d))
                    .map((e) => {
                      const mod = data.modules.find((m) => m.id === e.module_id);
                      return (
                        <button
                          key={e.id}
                          onClick={() => setEditEvent(e)}
                          className="w-full flex items-center gap-4 px-4 py-2.5 text-left hover:bg-surface-2 cursor-pointer"
                        >
                          <span className="font-mono tabular-nums text-[13px] text-graphite w-24 shrink-0">
                            {fmtTime(e.start)}–{fmtTime(e.end)}
                          </span>
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ background: mod?.color ?? "var(--graphite)" }}
                          />
                          <span className="text-sm truncate flex-1">{e.title}</span>
                          {!!e.is_modified && (
                            <Badge tone="accent">{t("schedule.movedBadge")}</Badge>
                          )}
                          {e.kind === "exam" && (
                            <Badge tone="warn">{t("schedule.kinds.exam")}</Badge>
                          )}
                          {e.location && (
                            <span className="text-[12px] text-graphite shrink-0 max-w-40 truncate">
                              {e.location}
                            </span>
                          )}
                        </button>
                      );
                    })}
                </div>
              </section>
            ))}
        </div>
      )}

      {(editEvent || showAdd) && (
        <EventModal
          event={editEvent}
          defaultStart={weekOffset === 0 ? new Date() : weekStart}
          onClose={() => {
            setEditEvent(null);
            setShowAdd(false);
          }}
        />
      )}
      {showImport && <ImportDialog mode="schedule" onClose={() => setShowImport(false)} />}
    </div>
  );
}
