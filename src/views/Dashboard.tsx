import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { addDays, isSameDay, startOfWeek } from "date-fns";
import { ArrowRight, GraduationCap, Sparkles, Timer } from "lucide-react";
import { useData } from "../stores/data";
import { useChat } from "../stores/chat";
import { useTimer } from "../stores/timer";
import { useSettings } from "../stores/settings";
import { aiConfigFromSettings, isConfigured } from "../lib/ai/providers";
import { daysUntil, fmtDate, fmtTime, toLocalDateStr } from "../lib/format";
import { Tasks } from "../lib/repos";
import { Button, Badge, EmptyState } from "../components/ui";
import type { Exam, Task } from "../lib/types";

function greetingKey(): string {
  const h = new Date().getHours();
  if (h < 11) return "dashboard.greetingMorning";
  if (h < 18) return "dashboard.greetingDay";
  return "dashboard.greetingEvening";
}

/** Regelbasierte Empfehlung – ehrlich lokal berechnet, ohne KI. */
function useRecommendation() {
  const { t } = useTranslation();
  const data = useData();
  const navigate = useNavigate();
  const chat = useChat();
  const today = toLocalDateStr(new Date());

  return useMemo(() => {
    const openTasks = data.tasks.filter((t0) => !t0.done);
    const overdue = openTasks.filter((t0) => t0.due_date && t0.due_date < today);
    const nextExam = data.exams.find((e) => e.date.slice(0, 10) >= today);

    if (overdue.length > 0) {
      return {
        text: t("reco.overdue", { count: overdue.length, title: overdue[0].title }),
        actionLabel: t("nav.tasks"),
        action: () => navigate("/tasks"),
      };
    }
    if (nextExam && daysUntil(nextExam.date) <= 7) {
      return {
        text: t("reco.examSoon", { title: nextExam.title, count: daysUntil(nextExam.date) }),
        actionLabel: t("today.startFocus"),
        action: () => {
          useTimer.getState().setLink(nextExam.id, null);
          navigate("/focus");
        },
      };
    }
    if (nextExam && daysUntil(nextExam.date) <= 21) {
      return {
        text: t("reco.examPlan", { title: nextExam.title }),
        actionLabel: t("reco.makePlan"),
        action: () => {
          navigate("/assistant");
          void chat
            .openConversation(null)
            .then(() => chat.send(t("reco.planPrompt", { title: nextExam.title })));
        },
      };
    }
    if (openTasks.length > 0) {
      return {
        text: t("reco.topTask", { title: openTasks[0].title }),
        actionLabel: t("nav.tasks"),
        action: () => navigate("/tasks"),
      };
    }
    if (data.events.length === 0) {
      return {
        text: t("reco.importFirst"),
        actionLabel: t("schedule.import"),
        action: () => navigate("/schedule"),
      };
    }
    return { text: t("reco.allGood"), actionLabel: null, action: null };
  }, [data.tasks, data.exams, data.events, t, navigate, chat, today]);
}

function CountdownCard({ exams }: { exams: Exam[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const data = useData();
  const today = toLocalDateStr(new Date());
  const upcoming = exams.filter((e) => e.date.slice(0, 10) >= today);
  const next = upcoming[0];

  if (!next) {
    return (
      <div className="card p-6 col-span-2">
        <div className="eyebrow mb-3">{t("dashboard.nextExam")}</div>
        <EmptyState>
          {t("dashboard.noExams")}{" "}
          <button
            className="text-accent underline cursor-pointer"
            onClick={() => navigate("/exams")}
          >
            {t("dashboard.addExam")}
          </button>
        </EmptyState>
      </div>
    );
  }

  const days = daysUntil(next.date);
  const module = data.modules.find((m) => m.id === next.module_id);

  return (
    <div className="card p-6 col-span-2 relative overflow-hidden">
      <div className="eyebrow mb-4">{t("dashboard.nextExam")}</div>
      <div className="flex items-end gap-6">
        <div className="shrink-0">
          {days === 0 ? (
            <div className="font-mono text-[56px] leading-none font-medium text-warn">
              {t("dashboard.examToday")}
            </div>
          ) : (
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[72px] leading-none font-medium tabular-nums tracking-tight">
                {days}
              </span>
              <span className="text-graphite text-sm mb-1.5">
                {days === 1 ? t("dashboard.dayLeft") : t("dashboard.daysLeft")}
              </span>
            </div>
          )}
        </div>
        <div className="min-w-0 pb-1.5">
          <div className="text-[16px] font-semibold truncate flex items-center gap-2">
            {module && (
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ background: module.color }}
              />
            )}
            {next.title}
          </div>
          <div className="text-graphite text-[13px] mt-0.5">
            {fmtDate(next.date, "PPPP")} · {fmtTime(next.date)} {t("common.clock")}
            {next.location ? ` · ${next.location}` : ""}
          </div>
          <div className="flex gap-2 mt-3">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                useTimer.getState().setLink(next.id, null);
                navigate("/focus");
              }}
            >
              <Timer size={13} /> {t("today.startFocus")}
            </Button>
            <Button size="sm" onClick={() => navigate("/exams")}>
              <GraduationCap size={13} /> {t("nav.exams")}
            </Button>
          </div>
        </div>
      </div>
      {upcoming.length > 1 && (
        <div className="mt-5 pt-4 border-t border-line space-y-1.5">
          {upcoming.slice(1, 4).map((e) => (
            <div key={e.id} className="flex items-center gap-2 text-[13px]">
              <span className="font-mono tabular-nums text-graphite w-8 text-right">
                {daysUntil(e.date)}d
              </span>
              <span className="truncate">{e.title}</span>
              <span className="text-graphite ml-auto shrink-0">{fmtDate(e.date)}</span>
            </div>
          ))}
          {upcoming.length > 4 && (
            <div className="text-[12px] text-graphite">
              {t("dashboard.moreExams", { count: upcoming.length - 4 })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function WeekStrip() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const data = useData();
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  return (
    <div className="card p-5">
      <div className="eyebrow mb-3">{t("dashboard.weekOverview")}</div>
      <div className="grid grid-cols-7 gap-2">
        {days.map((day) => {
          const dayEvents = data.events.filter((e) => isSameDay(new Date(e.start), day));
          const dayExams = data.exams.filter((e) => isSameDay(new Date(e.date), day));
          const isToday = isSameDay(day, new Date());
          return (
            <button
              key={day.toISOString()}
              onClick={() => navigate("/schedule")}
              className={`rounded-md border p-2 text-left cursor-pointer transition-colors hover:bg-surface-2 ${
                isToday ? "border-accent bg-accent-soft/50" : "border-line"
              }`}
            >
              <div
                className={`text-[11px] uppercase tracking-wide ${isToday ? "text-accent font-semibold" : "text-graphite"}`}
              >
                {fmtDate(day, "EEE")}
              </div>
              <div className="font-mono text-[15px] font-medium tabular-nums">
                {fmtDate(day, "d")}
              </div>
              <div className="mt-1.5 space-y-1 min-h-6">
                {dayExams.slice(0, 1).map((e) => (
                  <div
                    key={`x${e.id}`}
                    className="text-[10px] leading-tight px-1 py-0.5 rounded bg-warn-soft text-warn font-medium truncate"
                    title={e.title}
                  >
                    {e.title}
                  </div>
                ))}
                {dayEvents.slice(0, 3 - Math.min(dayExams.length, 1)).map((e) => {
                  const mod = data.modules.find((m) => m.id === e.module_id);
                  return (
                    <div key={e.id} className="flex items-center gap-1" title={e.title}>
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ background: mod?.color ?? "var(--graphite)" }}
                      />
                      <span className="text-[10px] text-graphite truncate leading-tight">
                        {fmtTime(e.start)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TaskRow({ task }: { task: Task }) {
  const data = useData();
  const { t } = useTranslation();
  const today = toLocalDateStr(new Date());
  const overdue = task.due_date && task.due_date < today;
  return (
    <label className="flex items-center gap-2.5 py-1.5 cursor-pointer group">
      <input
        type="checkbox"
        checked={!!task.done}
        onChange={async (e) => {
          await Tasks.setDone(task.id, e.target.checked);
          await data.reload();
        }}
        className="accent-[var(--accent)] w-4 h-4 cursor-pointer"
      />
      <span className="text-sm truncate flex-1 group-hover:text-ink">{task.title}</span>
      {task.priority === 1 && <Badge tone="danger">{t("tasks.prio1")}</Badge>}
      {task.due_date && (
        <span className={`text-[12px] shrink-0 ${overdue ? "text-danger" : "text-graphite"}`}>
          {overdue ? t("tasks.overdue") : fmtDate(task.due_date)}
        </span>
      )}
    </label>
  );
}

export default function Dashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const data = useData();
  const settings = useSettings();
  const chat = useChat();
  const reco = useRecommendation();
  const aiReady = isConfigured(aiConfigFromSettings(settings.values));

  const today = toLocalDateStr(new Date());
  const todayEvents = data.events
    .filter((e) => e.start.startsWith(today))
    .sort((a, b) => a.start.localeCompare(b.start));
  const openTasks = data.tasks.filter((t0) => !t0.done);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-[22px] font-semibold tracking-tight">{t(greetingKey())}</h1>
        <p className="text-graphite text-[13px]">{fmtDate(new Date(), "PPPP")}</p>
      </header>

      <div className="grid grid-cols-3 gap-5">
        <CountdownCard exams={data.exams} />

        <div className="card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="eyebrow">{t("dashboard.todayTitle")}</div>
            <button
              onClick={() => navigate("/today")}
              className="text-graphite hover:text-ink cursor-pointer"
              aria-label={t("common.showAll")}
            >
              <ArrowRight size={14} />
            </button>
          </div>
          {todayEvents.length === 0 ? (
            <p className="text-[13px] text-graphite">{t("dashboard.freeDay")}</p>
          ) : (
            <div className="space-y-2 overflow-hidden">
              {todayEvents.slice(0, 5).map((e) => {
                const mod = data.modules.find((m) => m.id === e.module_id);
                return (
                  <div key={e.id} className="flex items-center gap-2 text-[13px]">
                    <span className="font-mono tabular-nums text-graphite shrink-0">
                      {fmtTime(e.start)}
                    </span>
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ background: mod?.color ?? "var(--graphite)" }}
                    />
                    <span className="truncate">{e.title}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <WeekStrip />

      <div className="grid grid-cols-2 gap-5">
        <div className="card p-5">
          <div className="flex items-center justify-between mb-2">
            <div className="eyebrow">{t("dashboard.openTasks")}</div>
            <button
              onClick={() => navigate("/tasks")}
              className="text-graphite hover:text-ink cursor-pointer"
              aria-label={t("common.showAll")}
            >
              <ArrowRight size={14} />
            </button>
          </div>
          {openTasks.length === 0 ? (
            <p className="text-[13px] text-graphite py-2">{t("dashboard.noTasks")}</p>
          ) : (
            <div className="divide-y divide-line">
              {openTasks.slice(0, 5).map((task) => (
                <TaskRow key={task.id} task={task} />
              ))}
            </div>
          )}
        </div>

        <div className="card p-5">
          <div className="eyebrow mb-2">{t("dashboard.recommendation")}</div>
          <p className="text-sm leading-relaxed">{reco.text}</p>
          <div className="flex items-center gap-2 mt-3">
            {reco.actionLabel && reco.action && (
              <Button size="sm" variant="primary" onClick={reco.action}>
                {reco.actionLabel}
              </Button>
            )}
            {aiReady && (
              <Button
                size="sm"
                onClick={() => {
                  navigate("/assistant");
                  void chat
                    .openConversation(null)
                    .then(() => chat.send(t("reco.refinePrompt")));
                }}
              >
                <Sparkles size={13} /> {t("dashboard.refineWithAi")}
              </Button>
            )}
          </div>
          <p className="text-[11px] text-graphite mt-3">{t("dashboard.recommendationSource")}</p>
        </div>
      </div>
    </div>
  );
}
