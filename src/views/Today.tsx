import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Timer } from "lucide-react";
import { useData } from "../stores/data";
import { fmtDate, fmtTime, toLocalDateStr, toLocalIso } from "../lib/format";
import { Tasks } from "../lib/repos";
import { Badge, Button, EmptyState } from "../components/ui";
import type { Task } from "../lib/types";

function TodayTaskRow({ task, overdue }: { task: Task; overdue?: boolean }) {
  const { t } = useTranslation();
  const data = useData();
  const module = data.modules.find((m) => m.id === task.module_id);
  return (
    <label className="flex items-center gap-3 py-2.5 cursor-pointer">
      <input
        type="checkbox"
        checked={!!task.done}
        onChange={async (e) => {
          await Tasks.setDone(task.id, e.target.checked);
          await data.reload();
        }}
        className="accent-[var(--accent)] w-4 h-4 cursor-pointer"
      />
      <span className="text-sm flex-1 truncate">{task.title}</span>
      {module && (
        <span className="flex items-center gap-1.5 text-[12px] text-graphite shrink-0">
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: module.color }} />
          {module.name}
        </span>
      )}
      {task.priority === 1 && <Badge tone="danger">{t("tasks.prio1")}</Badge>}
      {overdue && <Badge tone="warn">{t("tasks.overdue")}</Badge>}
    </label>
  );
}

export default function Today() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const data = useData();
  const today = toLocalDateStr(new Date());
  const nowIso = toLocalIso(new Date());

  const events = data.events
    .filter((e) => e.start.startsWith(today))
    .sort((a, b) => a.start.localeCompare(b.start));
  const dueTasks = data.tasks.filter((t0) => !t0.done && t0.due_date === today);
  const overdueTasks = data.tasks.filter((t0) => !t0.done && t0.due_date && t0.due_date < today);

  return (
    <div className="space-y-6 max-w-3xl">
      <header>
        <h1 className="text-[22px] font-semibold tracking-tight">{t("today.title")}</h1>
        <p className="text-graphite text-[13px]">{fmtDate(new Date(), "PPPP")}</p>
      </header>

      <section>
        <div className="eyebrow mb-2">{t("today.schedule")}</div>
        {events.length === 0 ? (
          <EmptyState>{t("today.noEvents")}</EmptyState>
        ) : (
          <div className="card divide-y divide-line">
            {events.map((e) => {
              const mod = data.modules.find((m) => m.id === e.module_id);
              const past = e.end < nowIso;
              const ongoing = e.start <= nowIso && e.end >= nowIso;
              return (
                <div
                  key={e.id}
                  className={`flex items-center gap-4 px-4 py-3 ${past ? "opacity-50" : ""} ${
                    ongoing ? "border-l-2 border-l-accent" : ""
                  }`}
                >
                  <div className="font-mono tabular-nums text-[13px] text-graphite w-24 shrink-0">
                    {fmtTime(e.start)}–{fmtTime(e.end)}
                  </div>
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ background: mod?.color ?? "var(--graphite)" }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">
                      {e.title}
                      {ongoing && (
                        <span className="text-accent text-[11px] ml-2 font-normal">
                          {t("today.now")}
                        </span>
                      )}
                    </div>
                    {e.location && (
                      <div className="text-[12px] text-graphite truncate">{e.location}</div>
                    )}
                  </div>
                  {e.kind === "exam" && <Badge tone="warn">{t("schedule.kinds.exam")}</Badge>}
                  {!past && (
                    <Button
                      size="sm"
                      variant="ghost"
                      title={t("today.startFocus")}
                      onClick={() => navigate("/focus")}
                    >
                      <Timer size={14} />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <div className="eyebrow mb-2">{t("today.tasksDue")}</div>
        {dueTasks.length === 0 && overdueTasks.length === 0 ? (
          <EmptyState>{t("today.noTasks")}</EmptyState>
        ) : (
          <div className="card px-4 divide-y divide-line">
            {overdueTasks.map((task) => (
              <TodayTaskRow key={task.id} task={task} overdue />
            ))}
            {dueTasks.map((task) => (
              <TodayTaskRow key={task.id} task={task} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
