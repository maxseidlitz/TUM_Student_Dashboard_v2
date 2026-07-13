import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ask, open } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  ExternalLink,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { useData } from "../stores/data";
import {
  Modules as ModulesRepo,
  Resources as ResourcesRepo,
  SlideDocs,
} from "../lib/repos";
import { MODULE_COLORS, rederiveModulesFromEvents } from "../lib/icalImport";
import { importSlides, type SlideImportProgress } from "../lib/slides";
import { fmtTime } from "../lib/format";
import { toast } from "../stores/toasts";
import i18n from "../i18n";
import { Badge, Button, EmptyState, Field, Input, Textarea } from "../components/ui";
import { Modal } from "../components/Modal";
import type { Module, Resource, SlideDocument } from "../lib/types";

function ModuleModal({ module, onClose }: { module: Module | null; onClose: () => void }) {
  const { t } = useTranslation();
  const data = useData();
  const [name, setName] = useState(module?.name ?? "");
  const [code, setCode] = useState(module?.code ?? "");
  const [color, setColor] = useState(module?.color ?? MODULE_COLORS[data.modules.length % MODULE_COLORS.length]);
  const [link, setLink] = useState(module?.link ?? "");
  const [notes, setNotes] = useState(module?.notes ?? "");

  const save = async () => {
    if (!name.trim()) return;
    try {
      const payload = {
        name: name.trim(),
        code: code.trim() || null,
        color,
        link: link.trim() || null,
        notes: notes.trim() || null,
      };
      if (module) await ModulesRepo.update(module.id, payload);
      else await ModulesRepo.create(payload);
      await data.reload();
      onClose();
    } catch (e) {
      toast.error(i18n.t("errors.save", { message: String(e) }));
    }
  };

  const remove = async () => {
    if (!module) return;
    const ok = await ask(t("modules.deleteConfirm", { name: module.name }), {
      title: t("common.confirmDeleteTitle"),
      kind: "warning",
    });
    if (!ok) return;
    await ModulesRepo.remove(module.id);
    await data.reload();
    onClose();
  };

  return (
    <Modal
      title={module ? t("modules.edit") : t("modules.add")}
      onClose={onClose}
      footer={
        <>
          {module && (
            <Button variant="danger" onClick={() => void remove()} className="mr-auto">
              {t("common.delete")}
            </Button>
          )}
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button variant="primary" onClick={() => void save()} disabled={!name.trim()}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t("exams.fields.title")}>
          <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <Field label={t("modules.code")}>
            <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="IN0009" />
          </Field>
          <Field label={t("modules.color")}>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-9 w-14 rounded-md border border-line bg-surface cursor-pointer"
            />
          </Field>
        </div>
        <Field label={t("modules.link")}>
          <Input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="https://moodle.tum.de/course/…"
          />
        </Field>
        <Field label={t("schedule.fields.notes")}>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>
      </div>
    </Modal>
  );
}

function ResourceModal({
  resource,
  onClose,
}: {
  resource: Resource | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const data = useData();
  const [title, setTitle] = useState(resource?.title ?? "");
  const [url, setUrl] = useState(resource?.url ?? "");
  const [category, setCategory] = useState(resource?.category ?? "");

  const save = async () => {
    if (!title.trim() || !url.trim()) return;
    try {
      const payload = {
        title: title.trim(),
        url: url.trim(),
        category: category.trim() || null,
      };
      if (resource) await ResourcesRepo.update(resource.id, payload);
      else await ResourcesRepo.create(payload);
      await data.reload();
      onClose();
    } catch (e) {
      toast.error(i18n.t("errors.save", { message: String(e) }));
    }
  };

  return (
    <Modal
      title={resource ? t("modules.editResource") : t("modules.addResource")}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t("common.cancel")}</Button>
          <Button
            variant="primary"
            onClick={() => void save()}
            disabled={!title.trim() || !url.trim()}
          >
            {t("common.save")}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t("modules.resourceTitle")}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </Field>
        <Field label={t("modules.resourceUrl")}>
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        </Field>
        <Field label={`${t("modules.resourceCategory")} (${t("common.optional")})`}>
          <Input value={category} onChange={(e) => setCategory(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

/** Wiederkehrende Wochentermine aus den (importierten) Einzelterminen ableiten. */
function weeklySlots(moduleId: number, events: { module_id: number | null; start: string; end: string }[]): string[] {
  const groups = new Map<string, { count: number; label: string; sort: number }>();
  for (const e of events) {
    if (e.module_id !== moduleId) continue;
    const d = new Date(e.start);
    const weekday = (d.getDay() + 6) % 7; // Mo = 0
    const key = `${weekday}|${fmtTime(e.start)}`;
    const existing = groups.get(key);
    if (existing) existing.count++;
    else {
      const dayName = d.toLocaleDateString(i18n.language, { weekday: "short" });
      groups.set(key, {
        count: 1,
        label: `${dayName} ${fmtTime(e.start)}–${fmtTime(e.end)}`,
        sort: weekday * 10000 + d.getHours() * 100 + d.getMinutes(),
      });
    }
  }
  return [...groups.values()]
    .filter((g) => g.count >= 2)
    .sort((a, b) => a.sort - b.sort)
    .map((g) => g.label);
}

function ModuleSlides({ moduleId }: { moduleId: number }) {
  const { t } = useTranslation();
  const [docs, setDocs] = useState<SlideDocument[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<SlideImportProgress | null>(null);

  const load = async () => setDocs(await SlideDocs.byModule(moduleId));
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleId]);

  const pickAndImport = async () => {
    const selected = await open({
      multiple: true,
      filters: [{ name: "Folien", extensions: ["pdf", "pptx"] }],
    });
    if (!selected) return;
    const paths = Array.isArray(selected) ? selected : [selected];
    setBusy(true);
    setProgress(null);
    try {
      const r = await importSlides(moduleId, paths, setProgress);
      await load();
      if (r.documents > 0) {
        toast.success(t("slides.imported", { docs: r.documents, chunks: r.chunks }));
      }
      for (const s of r.skipped) {
        toast.error(t("slides.skipped", { file: s.file, reason: s.reason }));
      }
    } catch (e) {
      toast.error(i18n.t("errors.generic", { message: String(e) }));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const removeDoc = async (doc: SlideDocument) => {
    const ok = await ask(t("slides.deleteConfirm", { file: doc.filename }), {
      title: t("common.confirmDeleteTitle"),
      kind: "warning",
    });
    if (!ok) return;
    await SlideDocs.remove(doc.id);
    await load();
  };

  const totalChunks = docs.reduce((sum, d) => sum + d.chunk_count, 0);

  return (
    <div className="mt-3 pt-3 border-t border-line">
      <div className="flex items-center gap-2 mb-1.5">
        <div className="eyebrow">{t("slides.title")}</div>
        {totalChunks > 0 && (
          <Badge tone="accent">{t("slides.searchable", { count: totalChunks })}</Badge>
        )}
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto"
          onClick={() => void pickAndImport()}
          disabled={busy}
          title={t("slides.import")}
        >
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
          {t("slides.import")}
        </Button>
      </div>

      {busy && progress && (
        <div className="text-[11px] text-graphite mb-1.5">
          {t(`slides.step.${progress.step}`)} · {progress.file} (
          {progress.fileIndex + 1}/{progress.fileCount})
        </div>
      )}

      {docs.length === 0 ? (
        <div className="text-[12px] text-graphite">{t("slides.empty")}</div>
      ) : (
        <div className="space-y-1">
          {docs.map((d) => (
            <div key={d.id} className="flex items-center gap-2 text-[12px] group">
              <FileText size={12} className="text-graphite shrink-0" />
              <span className="truncate flex-1" title={d.filename}>
                {d.filename}
              </span>
              <span className="text-graphite shrink-0 tabular-nums">
                {t("slides.chunks", { count: d.chunk_count })}
              </span>
              <button
                onClick={() => void removeDoc(d)}
                className="opacity-0 group-hover:opacity-100 text-graphite hover:text-danger cursor-pointer shrink-0"
                title={t("common.delete")}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ModulesView() {
  const { t } = useTranslation();
  const data = useData();
  const [editModule, setEditModule] = useState<Module | null>(null);
  const [showAddModule, setShowAddModule] = useState(false);
  const [editResource, setEditResource] = useState<Resource | null>(null);
  const [showAddResource, setShowAddResource] = useState(false);

  const [redetecting, setRedetecting] = useState(false);

  const removeResource = async (r: Resource) => {
    const ok = await ask(t("modules.deleteResourceConfirm", { title: r.title }), {
      title: t("common.confirmDeleteTitle"),
      kind: "warning",
    });
    if (!ok) return;
    await ResourcesRepo.remove(r.id);
    await data.reload();
  };

  const redetect = async () => {
    setRedetecting(true);
    try {
      const r = await rederiveModulesFromEvents();
      await data.reload();
      toast.success(
        t("modules.redetectDone", {
          created: r.modulesCreated,
          linked: r.eventsLinked + r.examsLinked,
        }),
      );
    } catch (e) {
      toast.error(i18n.t("errors.generic", { message: String(e) }));
    } finally {
      setRedetecting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3">
        <h1 className="text-[22px] font-semibold tracking-tight mr-auto">
          {t("modules.title")}
        </h1>
        <Button onClick={() => void redetect()} disabled={redetecting}>
          <Wand2 size={14} /> {t("modules.redetect")}
        </Button>
        <Button variant="primary" onClick={() => setShowAddModule(true)}>
          <Plus size={14} /> {t("modules.add")}
        </Button>
      </header>

      {data.modules.length === 0 ? (
        <EmptyState>{t("modules.empty")}</EmptyState>
      ) : (
        <div className="grid grid-cols-2 gap-4">
          {data.modules.map((m) => {
            const slots = weeklySlots(m.id, data.events);
            const eventCount = data.events.filter((e) => e.module_id === m.id).length;
            const openTasks = data.tasks.filter((t0) => t0.module_id === m.id && !t0.done).length;
            return (
              <div key={m.id} className="card overflow-hidden">
                <div className="h-1" style={{ background: m.color }} />
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{m.name}</div>
                      {m.code && (
                        <div className="font-mono text-[11px] text-graphite mt-0.5">{m.code}</div>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditModule(m)}
                      title={t("common.edit")}
                    >
                      <Pencil size={13} />
                    </Button>
                  </div>

                  <div className="mt-3">
                    <div className="eyebrow mb-1">{t("modules.weeklySlots")}</div>
                    {slots.length === 0 ? (
                      <div className="text-[12px] text-graphite">{t("modules.noSlots")}</div>
                    ) : (
                      <div className="space-y-0.5">
                        {slots.map((s) => (
                          <div key={s} className="font-mono text-[12px] tabular-nums">
                            {s}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between mt-3 pt-3 border-t border-line">
                    <span className="text-[12px] text-graphite">
                      {t("modules.stats", { events: eventCount, tasks: openTasks })}
                    </span>
                    {m.link && (
                      <Button size="sm" onClick={() => void openUrl(m.link as string)}>
                        <ExternalLink size={12} /> {t("modules.openLink")}
                      </Button>
                    )}
                  </div>

                  <ModuleSlides moduleId={m.id} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <section>
        <div className="flex items-center gap-3 mb-2">
          <h2 className="text-[16px] font-semibold mr-auto">{t("modules.resources")}</h2>
          <Button size="sm" onClick={() => setShowAddResource(true)}>
            <Plus size={13} /> {t("modules.addResource")}
          </Button>
        </div>
        {data.resources.length === 0 ? (
          <EmptyState>{t("modules.resourcesEmpty")}</EmptyState>
        ) : (
          <div className="card divide-y divide-line">
            {data.resources.map((r) => (
              <div key={r.id} className="flex items-center gap-3 px-4 py-2.5 group">
                <button
                  onClick={() => void openUrl(r.url)}
                  className="text-sm text-accent hover:underline cursor-pointer truncate text-left"
                >
                  {r.title}
                </button>
                {r.category && <span className="text-[11px] text-graphite">{r.category}</span>}
                <span className="text-[11px] text-graphite/70 truncate flex-1">{r.url}</span>
                <div className="flex opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditResource(r)}
                    title={t("common.edit")}
                  >
                    <Pencil size={13} />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => void removeResource(r)}
                    title={t("common.delete")}
                  >
                    <Trash2 size={13} />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {(editModule || showAddModule) && (
        <ModuleModal
          module={editModule}
          onClose={() => {
            setEditModule(null);
            setShowAddModule(false);
          }}
        />
      )}
      {(editResource || showAddResource) && (
        <ResourceModal
          resource={editResource}
          onClose={() => {
            setEditResource(null);
            setShowAddResource(false);
          }}
        />
      )}
    </div>
  );
}
