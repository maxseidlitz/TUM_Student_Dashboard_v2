import { useTranslation } from "react-i18next";
import { Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { useData } from "../stores/data";
import { useTimer } from "../stores/timer";
import { toLocalDateStr } from "../lib/format";
import { Button, Field, Select } from "../components/ui";

function fmtClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function Focus() {
  const { t } = useTranslation();
  const data = useData();
  const timer = useTimer();

  const today = toLocalDateStr(new Date());
  const weekAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000);
  const todayMinutes = data.sessions
    .filter((s) => s.started_at.startsWith(today))
    .reduce((sum, s) => sum + s.minutes, 0);
  const weekMinutes = data.sessions
    .filter((s) => new Date(s.started_at) >= weekAgo)
    .reduce((sum, s) => sum + s.minutes, 0);

  const perExam = data.exams
    .map((e) => ({
      exam: e,
      minutes: data.sessions
        .filter((s) => s.exam_id === e.id)
        .reduce((sum, s) => sum + s.minutes, 0),
    }))
    .filter((x) => x.minutes > 0)
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 6);

  const R = 88;
  const CIRC = 2 * Math.PI * R;
  const progress = timer.totalSeconds > 0 ? timer.secondsLeft / timer.totalSeconds : 1;

  const linkValue =
    timer.linkExamId != null
      ? `e${timer.linkExamId}`
      : timer.linkTaskId != null
        ? `t${timer.linkTaskId}`
        : "";

  const upcomingExams = data.exams.filter((e) => e.date.slice(0, 10) >= today);
  const openTasks = data.tasks.filter((t0) => !t0.done);

  return (
    <div className="space-y-6 max-w-3xl">
      <header>
        <h1 className="text-[22px] font-semibold tracking-tight">{t("focus.title")}</h1>
      </header>

      <div className="grid grid-cols-[auto_1fr] gap-8 items-center">
        <div className="relative w-56 h-56">
          <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90">
            <circle cx="100" cy="100" r={R} fill="none" stroke="var(--line)" strokeWidth="6" />
            <circle
              cx="100"
              cy="100"
              r={R}
              fill="none"
              stroke={timer.phase === "focus" ? "var(--accent)" : "var(--ok)"}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={CIRC}
              strokeDashoffset={CIRC * (1 - progress)}
              style={{ transition: "stroke-dashoffset 0.9s linear" }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="font-mono text-[42px] font-medium tabular-nums leading-none">
              {fmtClock(timer.secondsLeft)}
            </div>
            <div className="eyebrow mt-2">
              {t(timer.phase === "focus" ? "focus.focusPhase" : "focus.breakPhase")}
              {timer.running && ` · ${t("focus.running")}`}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex gap-2">
            {timer.running ? (
              <Button variant="primary" onClick={timer.pause}>
                <Pause size={14} /> {t("focus.pause")}
              </Button>
            ) : (
              <Button variant="primary" onClick={timer.start}>
                <Play size={14} />{" "}
                {timer.secondsLeft < timer.totalSeconds ? t("focus.resume") : t("focus.start")}
              </Button>
            )}
            <Button onClick={timer.reset}>
              <RotateCcw size={14} /> {t("focus.reset")}
            </Button>
            {timer.phase === "break" && (
              <Button onClick={timer.skipBreak}>
                <SkipForward size={14} /> {t("focus.skipBreak")}
              </Button>
            )}
          </div>

          <Field label={t("focus.bookOn")}>
            <Select
              value={linkValue}
              onChange={(e) => {
                const v = e.target.value;
                if (!v) useTimer.getState().setLink(null, null);
                else if (v.startsWith("e")) useTimer.getState().setLink(Number(v.slice(1)), null);
                else useTimer.getState().setLink(null, Number(v.slice(1)));
              }}
            >
              <option value="">{t("focus.noLink")}</option>
              {upcomingExams.length > 0 && (
                <optgroup label={t("nav.exams")}>
                  {upcomingExams.map((e) => (
                    <option key={`e${e.id}`} value={`e${e.id}`}>
                      {e.title}
                    </option>
                  ))}
                </optgroup>
              )}
              {openTasks.length > 0 && (
                <optgroup label={t("nav.tasks")}>
                  {openTasks.map((t0) => (
                    <option key={`t${t0.id}`} value={`t${t0.id}`}>
                      {t0.title}
                    </option>
                  ))}
                </optgroup>
              )}
            </Select>
          </Field>

          <div className="text-[12px] text-graphite">
            {t("focus.focusLength")}: {timer.focusMin} {t("focus.minutes")} ·{" "}
            {t("focus.breakLength")}: {timer.breakMin} {t("focus.minutes")}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="card p-5">
          <div className="eyebrow mb-1">{t("focus.todayTotal")}</div>
          <div className="font-mono text-[30px] font-medium tabular-nums">
            {todayMinutes}
            <span className="text-[14px] text-graphite ml-1.5">{t("common.minutesShort")}</span>
          </div>
        </div>
        <div className="card p-5">
          <div className="eyebrow mb-1">{t("focus.weekTotal")}</div>
          <div className="font-mono text-[30px] font-medium tabular-nums">
            {weekMinutes}
            <span className="text-[14px] text-graphite ml-1.5">{t("common.minutesShort")}</span>
          </div>
        </div>
      </div>

      {perExam.length > 0 && (
        <section>
          <div className="eyebrow mb-2">{t("exams.studyHours")}</div>
          <div className="card divide-y divide-line">
            {perExam.map(({ exam, minutes }) => (
              <div key={exam.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="text-sm truncate flex-1">{exam.title}</span>
                <span className="font-mono text-[13px] tabular-nums text-graphite">
                  {(minutes / 60).toFixed(1).replace(".", ",")} {t("common.hoursShort")}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
