import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ask } from "@tauri-apps/plugin-dialog";
import { MessageSquare, Pencil, Plus, Trash2, Wand2 } from "lucide-react";
import { useData } from "../stores/data";
import { Tasks as TasksRepo } from "../lib/repos";
import { fmtDate, toLocalDateStr } from "../lib/format";
import { toast } from "../stores/toasts";
import i18n from "../i18n";
import { Badge, Button, EmptyState, Field, Input, Select, Textarea } from "../components/ui";
import { Modal } from "../components/Modal";
import type { Priority, Task } from "../lib/types";

function TaskModal({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const { t } = useTranslation();
  const data = useData();
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 2);
  const [due, setDue] = useState(task?.due_date ?? "");
  const [moduleId, setModuleId] = useState(task?.module_id?.toString() ?? "");
  const [examId, setExamId] = useState(task?.exam_id?.toString() ?? "");

  const save = async () => {
    if (!title.trim()) return;
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        priority,
        due_date: due || null,
        module_id: moduleId ? Number(moduleId) : null,
        exam_id: examId ? Number(examId) : null,
      };
      if (task) await TasksRepo.update(task.id, payload);
      else await TasksRepo.create(payload);
      await data.reload();
      onClose();
    } catch (e) {
      toast.error(i18n.t("errors.save", { message: String(e) }));
    }
  };

  return (
    <Modal
      title={task ? t("tasks.edit") : t("tasks.add")}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button variant="primary" onClick={() => void save()} disabled={!title.trim()}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t("tasks.fields.title")}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </Field>
        <Field label={t("tasks.fields.description")}>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("tasks.fields.priority")}>
            <Select
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value) as Priority)}
            >
              <option value={1}>{t("tasks.prio1")}</option>
              <option value={2}>{t("tasks.prio2")}</option>
              <option value={3}>{t("tasks.prio3")}</option>
            </Select>
          </Field>
          <Field label={t("tasks.fields.due")}>
            <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("tasks.fields.module")}>
            <Select value={moduleId} onChange={(e) => setModuleId(e.target.value)}>
              <option value="">{t("common.none")}</option>
              {data.modules.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("tasks.fields.exam")}>
            <Select value={examId} onChange={(e) => setExamId(e.target.value)}>
              <option value="">{t("common.none")}</option>
              {data.exams.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </div>
    </Modal>
  );
}

const prioTone = { 1: "danger", 2: "accent", 3: "neutral" } as const;

export default function TasksView() {
  const { t } = useTranslation();
  const data = useData();
  const [quickTitle, setQuickTitle] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [editTask, setEditTask] = useState<Task | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const today = toLocalDateStr(new Date());
  const open = data.tasks.filter((t0) => !t0.done);
  const done = data.tasks.filter((t0) => !!t0.done);

  const quickAdd = async () => {
    const title = quickTitle.trim();
    if (!title) return;
    setQuickTitle("");
    await TasksRepo.create({ title, priority: 2 });
    await data.reload();
  };

  const removeTask = async (task: Task) => {
    const ok = await ask(t("tasks.deleteConfirm", { title: task.title }), {
      title: t("common.confirmDeleteTitle"),
      kind: "warning",
    });
    if (!ok) return;
    await TasksRepo.remove(task.id);
    await data.reload();
  };

  const row = (task: Task) => {
    const module = data.modules.find((m) => m.id === task.module_id);
    const exam = data.exams.find((e) => e.id === task.exam_id);
    const overdue = !task.done && task.due_date && task.due_date < today;
    return (
      <div key={task.id} className="flex items-center gap-3 px-4 py-2.5 group">
        <input
          type="checkbox"
          checked={!!task.done}
          onChange={async (e) => {
            await TasksRepo.setDone(task.id, e.target.checked);
            await data.reload();
          }}
          className="accent-[var(--accent)] w-4 h-4 cursor-pointer shrink-0"
        />
        <div className="min-w-0 flex-1">
          <span className={`text-sm ${task.done ? "line-through text-graphite" : ""}`}>
            {task.title}
          </span>
          {task.description && (
            <div className="text-[12px] text-graphite truncate">{task.description}</div>
          )}
        </div>
        {task.source === "chat" && (
          <Badge tone="accent">
            <MessageSquare size={10} className="mr-1" />
            {t("tasks.fromChat")}
          </Badge>
        )}
        {task.source === "auto" && (
          <Badge>
            <Wand2 size={10} className="mr-1" />
            {t("tasks.auto")}
          </Badge>
        )}
        {module && (
          <span className="flex items-center gap-1.5 text-[12px] text-graphite shrink-0 max-w-36 truncate">
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ background: module.color }}
            />
            {module.name}
          </span>
        )}
        {exam && (
          <Badge tone="warn">
            <span className="max-w-32 truncate">{exam.title}</span>
          </Badge>
        )}
        <Badge tone={prioTone[task.priority]}>{t(`tasks.prio${task.priority}`)}</Badge>
        {task.due_date && (
          <span
            className={`text-[12px] shrink-0 w-20 text-right ${overdue ? "text-danger font-medium" : "text-graphite"}`}
          >
            {overdue ? t("tasks.overdue") : fmtDate(task.due_date)}
          </span>
        )}
        <div className="flex opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
          <Button size="sm" variant="ghost" onClick={() => setEditTask(task)} title={t("common.edit")}>
            <Pencil size={13} />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void removeTask(task)}
            title={t("common.delete")}
          >
            <Trash2 size={13} />
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4 max-w-4xl">
      <header className="flex items-center gap-3">
        <h1 className="text-[22px] font-semibold tracking-tight mr-auto">{t("tasks.title")}</h1>
        <label className="flex items-center gap-2 text-[13px] text-graphite cursor-pointer">
          <input
            type="checkbox"
            checked={showDone}
            onChange={(e) => setShowDone(e.target.checked)}
            className="accent-[var(--accent)] cursor-pointer"
          />
          {t("tasks.showDone")}
        </label>
        <Button variant="primary" onClick={() => setShowAdd(true)}>
          <Plus size={14} /> {t("tasks.add")}
        </Button>
      </header>

      <div className="flex gap-2">
        <Input
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void quickAdd()}
          placeholder={`${t("tasks.add")}…`}
        />
        <Button onClick={() => void quickAdd()} disabled={!quickTitle.trim()}>
          <Plus size={14} />
        </Button>
      </div>

      {open.length === 0 && !showDone ? (
        <EmptyState>{t("tasks.empty")}</EmptyState>
      ) : (
        <div className="card divide-y divide-line">{open.map(row)}</div>
      )}

      {showDone && done.length > 0 && (
        <section>
          <div className="eyebrow mb-1.5">{t("tasks.done")}</div>
          <div className="card divide-y divide-line opacity-70">{done.map(row)}</div>
        </section>
      )}

      {(editTask || showAdd) && (
        <TaskModal
          task={editTask}
          onClose={() => {
            setEditTask(null);
            setShowAdd(false);
          }}
        />
      )}
    </div>
  );
}
