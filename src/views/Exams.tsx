import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ask, save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import { Clock, Download, Plus, Timer } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useData } from "../stores/data";
import { useTimer } from "../stores/timer";
import { Exams as ExamsRepo, Sessions, Tasks } from "../lib/repos";
import { gradeStats, gradesCsv } from "../lib/grades";
import {
  daysUntil,
  fmtDate,
  fmtTime,
  fromInputDateTime,
  toInputDateTime,
  toLocalDateStr,
  toLocalIso,
} from "../lib/format";
import { toast } from "../stores/toasts";
import i18n from "../i18n";
import { Badge, Button, EmptyState, Field, Input, Select, Textarea } from "../components/ui";
import { Modal } from "../components/Modal";
import { ImportDialog } from "../components/ImportDialog";
import type { Exam } from "../lib/types";

function ExamModal({ exam, onClose }: { exam: Exam | null; onClose: () => void }) {
  const { t } = useTranslation();
  const data = useData();
  const defaultDate = new Date();
  defaultDate.setDate(defaultDate.getDate() + 14);
  defaultDate.setHours(10, 0, 0, 0);

  const [title, setTitle] = useState(exam?.title ?? "");
  const [date, setDate] = useState(toInputDateTime(exam?.date ?? toLocalIso(defaultDate)));
  const [location, setLocation] = useState(exam?.location ?? "");
  const [moduleId, setModuleId] = useState(exam?.module_id?.toString() ?? "");
  const [ects, setEcts] = useState(exam?.ects?.toString() ?? "");
  const [grade, setGrade] = useState(exam?.grade?.toString() ?? "");
  const [notes, setNotes] = useState(exam?.notes ?? "");

  const saveExam = async () => {
    if (!title.trim() || !date) return;
    try {
      const payload = {
        title: title.trim(),
        module_id: moduleId ? Number(moduleId) : null,
        date: fromInputDateTime(date),
        location: location.trim() || null,
        ects: ects ? Number(ects.replace(",", ".")) : null,
        grade: grade ? Number(grade.replace(",", ".")) : null,
        notes: notes.trim() || null,
      };
      if (exam) {
        await ExamsRepo.update(exam.id, payload);
      } else {
        const newId = await ExamsRepo.create(payload);
        // Konzept 5.4: nach dem Anlegen automatisch eine Lern-Aufgabe vorschlagen
        const wantsTask = await ask(t("exams.suggestTaskBody", { title: payload.title }), {
          title: t("exams.suggestTaskTitle"),
        });
        if (wantsTask) {
          const due = new Date(payload.date);
          due.setDate(due.getDate() - 1);
          await Tasks.create({
            title: t("exams.studyTaskTitle", { title: payload.title }),
            priority: 1,
            due_date: toLocalDateStr(due),
            exam_id: newId,
            module_id: payload.module_id,
            source: "auto",
          });
          toast.success(t("exams.taskCreated"));
        }
      }
      await data.reload();
      onClose();
    } catch (e) {
      toast.error(i18n.t("errors.save", { message: String(e) }));
    }
  };

  const remove = async () => {
    if (!exam) return;
    const ok = await ask(t("exams.deleteConfirm", { title: exam.title }), {
      title: t("common.confirmDeleteTitle"),
      kind: "warning",
    });
    if (!ok) return;
    await ExamsRepo.remove(exam.id);
    await data.reload();
    onClose();
  };

  return (
    <Modal
      title={exam ? t("exams.editExam") : t("exams.addExam")}
      onClose={onClose}
      footer={
        <>
          {exam && (
            <Button variant="danger" onClick={() => void remove()} className="mr-auto">
              {t("common.delete")}
            </Button>
          )}
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button variant="primary" onClick={() => void saveExam()} disabled={!title.trim()}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t("exams.fields.title")}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`${t("exams.fields.date")} / ${t("exams.fields.time")}`}>
            <Input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label={t("exams.fields.module")}>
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
        <div className="grid grid-cols-3 gap-3">
          <Field label={t("exams.fields.location")}>
            <Input value={location} onChange={(e) => setLocation(e.target.value)} />
          </Field>
          <Field label={t("exams.fields.ects")}>
            <Input
              type="number"
              min="0"
              step="0.5"
              value={ects}
              onChange={(e) => setEcts(e.target.value)}
            />
          </Field>
          <Field label={`${t("exams.fields.grade")} (1,0–5,0)`}>
            <Input
              type="number"
              min="1"
              max="5"
              step="0.1"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
            />
          </Field>
        </div>
        <Field label={t("exams.fields.notes")}>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>
      </div>
    </Modal>
  );
}

function LogHoursModal({ exam, onClose }: { exam: Exam; onClose: () => void }) {
  const { t } = useTranslation();
  const data = useData();
  const [hours, setHours] = useState("1");

  const log = async () => {
    const h = Number(hours.replace(",", "."));
    if (!h || h <= 0) return;
    await Sessions.create({
      started_at: toLocalIso(new Date()),
      minutes: Math.round(h * 60),
      exam_id: exam.id,
    });
    toast.success(t("focus.sessionSaved", { minutes: Math.round(h * 60) }));
    await data.reload();
    onClose();
  };

  return (
    <Modal
      title={`${t("exams.logHoursTitle")} – ${exam.title}`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button variant="primary" onClick={() => void log()}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <Field label={t("exams.hours")}>
        <Input
          type="number"
          min="0.25"
          step="0.25"
          value={hours}
          onChange={(e) => setHours(e.target.value)}
          autoFocus
          onKeyDown={(e) => e.key === "Enter" && void log()}
        />
      </Field>
    </Modal>
  );
}

function ExamCard({
  exam,
  onEdit,
  onLog,
}: {
  exam: Exam;
  onEdit: () => void;
  onLog: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const data = useData();
  const module = data.modules.find((m) => m.id === exam.module_id);
  const days = daysUntil(exam.date);
  const studiedMin = data.sessions
    .filter((s) => s.exam_id === exam.id)
    .reduce((sum, s) => sum + s.minutes, 0);

  return (
    <div className="card p-4 flex items-center gap-5">
      <div className="w-16 text-center shrink-0">
        <div
          className={`font-mono text-[28px] font-medium tabular-nums leading-none ${
            days <= 7 ? "text-warn" : ""
          }`}
        >
          {days === 0 ? "!" : days}
        </div>
        <div className="text-[10px] uppercase tracking-wide text-graphite mt-1">
          {days === 0
            ? t("exams.today")
            : days === 1
              ? t("dashboard.dayLeft")
              : t("dashboard.daysLeft")}
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <button
          onClick={onEdit}
          className="text-sm font-semibold truncate flex items-center gap-2 hover:text-accent cursor-pointer text-left"
        >
          {module && (
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: module.color }} />
          )}
          {exam.title}
        </button>
        <div className="text-[12px] text-graphite mt-0.5">
          {fmtDate(exam.date, "PPP")} · {fmtTime(exam.date)}
          {exam.location ? ` · ${exam.location}` : ""}
          {exam.ects ? ` · ${exam.ects} ECTS` : ""}
        </div>
        <div className="text-[12px] text-graphite mt-0.5 flex items-center gap-1">
          <Clock size={11} />
          {t("exams.studyHours")}: {(studiedMin / 60).toFixed(1).replace(".", ",")}
        </div>
      </div>
      <div className="flex gap-1.5 shrink-0">
        <Button size="sm" onClick={onLog}>
          {t("exams.logHours")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          title={t("today.startFocus")}
          onClick={() => {
            useTimer.getState().setLink(exam.id, null);
            navigate("/focus");
          }}
        >
          <Timer size={14} />
        </Button>
      </div>
    </div>
  );
}

function GradesTab() {
  const { t } = useTranslation();
  const data = useData();
  const stats = gradeStats(data.exams);
  const graded = data.exams.filter((e) => e.grade != null);
  const moduleName = (id: number | null) =>
    data.modules.find((m) => m.id === id)?.name ?? "";

  const exportAs = async (kind: "csv" | "json") => {
    try {
      const path = await save({
        defaultPath: `noten-${toLocalDateStr(new Date())}.${kind}`,
        filters: [{ name: kind.toUpperCase(), extensions: [kind] }],
      });
      if (!path) return;
      const content =
        kind === "csv"
          ? gradesCsv(data.exams, moduleName)
          : JSON.stringify(
              graded.map((e) => ({
                title: e.title,
                module: moduleName(e.module_id) || null,
                date: e.date.slice(0, 10),
                ects: e.ects,
                grade: e.grade,
              })),
              null,
              2,
            );
      await writeTextFile(path, content);
      toast.success(t("grades.exported"));
    } catch (e) {
      toast.error(i18n.t("errors.save", { message: String(e) }));
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-4">
        <div className="card p-5">
          <div className="eyebrow mb-1">{t("grades.average")}</div>
          <div className="font-mono text-[36px] font-medium tabular-nums leading-tight">
            {stats.average != null ? stats.average.toFixed(2).replace(".", ",") : "–"}
          </div>
          <div className="text-[11px] text-graphite mt-1">{t("grades.averageHint")}</div>
        </div>
        <div className="card p-5">
          <div className="eyebrow mb-1">{t("grades.ectsCollected")}</div>
          <div className="font-mono text-[36px] font-medium tabular-nums leading-tight">
            {stats.ectsCollected}
          </div>
        </div>
        <div className="card p-5">
          <div className="eyebrow mb-1">{t("grades.graded")}</div>
          <div className="font-mono text-[36px] font-medium tabular-nums leading-tight">
            {stats.gradedCount}
          </div>
        </div>
      </div>

      {graded.length === 0 ? (
        <EmptyState>{t("grades.noGrades")}</EmptyState>
      ) : (
        <>
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-graphite border-b border-line">
                  <th className="px-4 py-2.5 font-medium">{t("exams.fields.title")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("exams.fields.module")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("exams.fields.date")}</th>
                  <th className="px-4 py-2.5 font-medium text-right">{t("exams.fields.ects")}</th>
                  <th className="px-4 py-2.5 font-medium text-right">{t("grades.grade")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {graded.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-2.5">{e.title}</td>
                    <td className="px-4 py-2.5 text-graphite">{moduleName(e.module_id)}</td>
                    <td className="px-4 py-2.5 text-graphite font-mono tabular-nums text-[13px]">
                      {e.date.slice(0, 10)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {e.ects ?? "–"}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Badge tone={(e.grade as number) <= 4 ? "ok" : "danger"}>
                        <span className="font-mono tabular-nums">
                          {(e.grade as number).toFixed(1).replace(".", ",")}
                        </span>
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => void exportAs("csv")}>
              <Download size={13} /> {t("grades.exportCsv")}
            </Button>
            <Button size="sm" onClick={() => void exportAs("json")}>
              <Download size={13} /> {t("grades.exportJson")}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

export default function ExamsView() {
  const { t } = useTranslation();
  const data = useData();
  const [tab, setTab] = useState<"upcoming" | "past" | "grades">("upcoming");
  const [editExam, setEditExam] = useState<Exam | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [logExam, setLogExam] = useState<Exam | null>(null);
  const [showImport, setShowImport] = useState(false);

  const today = toLocalDateStr(new Date());
  const upcoming = data.exams.filter((e) => e.date.slice(0, 10) >= today);
  const past = [...data.exams.filter((e) => e.date.slice(0, 10) < today)].reverse();

  const tabs = [
    { id: "upcoming" as const, label: t("exams.upcoming") },
    { id: "past" as const, label: t("exams.past") },
    { id: "grades" as const, label: t("exams.gradesTab") },
  ];

  return (
    <div className="space-y-4">
      <header className="flex items-center gap-3 flex-wrap">
        <h1 className="text-[22px] font-semibold tracking-tight mr-auto">{t("exams.title")}</h1>
        <Button onClick={() => setShowImport(true)}>
          <Download size={14} /> {t("exams.import")}
        </Button>
        <Button variant="primary" onClick={() => setShowAdd(true)}>
          <Plus size={14} /> {t("exams.addExam")}
        </Button>
      </header>

      <div className="flex items-center gap-1 border-b border-line">
        {tabs.map((tb) => (
          <button
            key={tb.id}
            onClick={() => setTab(tb.id)}
            className={`px-3 py-2 text-sm cursor-pointer border-b-2 -mb-px transition-colors ${
              tab === tb.id
                ? "border-accent text-accent font-medium"
                : "border-transparent text-graphite hover:text-ink"
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {tab === "upcoming" &&
        (upcoming.length === 0 ? (
          <EmptyState>{t("exams.noUpcoming")}</EmptyState>
        ) : (
          <div className="space-y-3">
            {upcoming.map((e) => (
              <ExamCard
                key={e.id}
                exam={e}
                onEdit={() => setEditExam(e)}
                onLog={() => setLogExam(e)}
              />
            ))}
          </div>
        ))}

      {tab === "past" &&
        (past.length === 0 ? (
          <EmptyState>{t("exams.noPast")}</EmptyState>
        ) : (
          <div className="card divide-y divide-line">
            {past.map((e) => {
              const module = data.modules.find((m) => m.id === e.module_id);
              return (
                <button
                  key={e.id}
                  onClick={() => setEditExam(e)}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-surface-2 cursor-pointer"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ background: module?.color ?? "var(--graphite)" }}
                  />
                  <span className="text-sm truncate flex-1">{e.title}</span>
                  <span className="text-[12px] text-graphite font-mono tabular-nums">
                    {e.date.slice(0, 10)}
                  </span>
                  {e.grade != null ? (
                    <Badge tone={e.grade <= 4 ? "ok" : "danger"}>
                      <span className="font-mono tabular-nums">
                        {e.grade.toFixed(1).replace(".", ",")}
                      </span>
                    </Badge>
                  ) : (
                    <Badge>{t("exams.fields.grade")}: –</Badge>
                  )}
                </button>
              );
            })}
          </div>
        ))}

      {tab === "grades" && <GradesTab />}

      {(editExam || showAdd) && (
        <ExamModal
          exam={editExam}
          onClose={() => {
            setEditExam(null);
            setShowAdd(false);
          }}
        />
      )}
      {logExam && <LogHoursModal exam={logExam} onClose={() => setLogExam(null)} />}
      {showImport && <ImportDialog mode="exams" onClose={() => setShowImport(false)} />}
    </div>
  );
}
