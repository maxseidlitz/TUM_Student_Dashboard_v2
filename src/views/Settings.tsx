import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ask } from "@tauri-apps/plugin-dialog";
import { CheckCircle2, Download, RefreshCw, Upload } from "lucide-react";
import i18n, { LANGUAGES } from "../i18n";
import { useSettings } from "../stores/settings";
import { useData } from "../stores/data";
import { useChat } from "../stores/chat";
import { useTimer } from "../stores/timer";
import { toast } from "../stores/toasts";
import {
  backupNow,
  exportToFile,
  listBackups,
  restoreBackupByName,
  restoreFromFile,
} from "../lib/backup";
import { wipeAllData } from "../lib/repos";
import {
  aiConfigFromSettings,
  CLAUDE_MODELS,
  GROQ_MODELS,
  listOllamaModels,
  testConnection,
  activeModel,
  type ProviderId,
} from "../lib/ai/providers";
import { fmtDate, fmtTime } from "../lib/format";
import { Button, Field, Input, Select } from "../components/ui";
import { ImportForm } from "../components/ImportDialog";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="text-[15px] font-semibold mb-4">{title}</h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

async function reloadEverything() {
  await useSettings.getState().load();
  const s = useSettings.getState();
  const lang = s.get("language", "de");
  if (i18n.language !== lang) await i18n.changeLanguage(lang);
  useTimer
    .getState()
    .configure(Number(s.get("focus_minutes", "25")) || 25, Number(s.get("break_minutes", "5")) || 5);
  await useData.getState().reload();
  await useChat.getState().loadConversations();
}

function AiSection() {
  const { t } = useTranslation();
  const settings = useSettings();
  const cfg = aiConfigFromSettings(settings.values);
  const [testing, setTesting] = useState(false);
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);

  const set = (key: string, value: string) => void settings.set(key, value);

  const loadModels = async () => {
    try {
      const models = await listOllamaModels(cfg.ollamaBaseUrl);
      setOllamaModels(models);
      if (models.length === 0) toast.info(t("settings.noModels"));
      else if (!cfg.ollamaModel) set("ollama_model", models[0]);
    } catch (e) {
      toast.error(t("errors.ai", { message: String(e) }));
    }
  };

  const runTest = async () => {
    setTesting(true);
    try {
      const outcome = await testConnection(cfg);
      if (outcome.error) toast.error(t("errors.ai", { message: outcome.error }));
      else toast.success(t("settings.testOk", { model: activeModel(cfg) }));
    } finally {
      setTesting(false);
    }
  };

  return (
    <Section title={t("settings.ai")}>
      <Field label={t("settings.provider")}>
        <Select
          value={cfg.provider}
          onChange={(e) => set("ai_provider", e.target.value as ProviderId)}
        >
          <option value="ollama">{t("settings.providerOllama")}</option>
          <option value="claude">{t("settings.providerClaude")}</option>
          <option value="groq">{t("settings.providerGroq")}</option>
        </Select>
      </Field>

      {cfg.provider === "ollama" && (
        <>
          <Field label={t("settings.baseUrl")}>
            <Input
              value={cfg.ollamaBaseUrl}
              onChange={(e) => set("ollama_base_url", e.target.value)}
              placeholder="http://localhost:11434"
            />
          </Field>
          <Field label={t("settings.model")}>
            <div className="flex gap-2">
              <Input
                value={cfg.ollamaModel}
                onChange={(e) => set("ollama_model", e.target.value)}
                placeholder="llama3.2"
                list="ollama-models"
              />
              <datalist id="ollama-models">
                {ollamaModels.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
              <Button onClick={() => void loadModels()}>
                <RefreshCw size={13} /> {t("settings.refreshModels")}
              </Button>
            </div>
          </Field>
        </>
      )}

      {cfg.provider === "claude" && (
        <>
          <Field label={t("settings.apiKey")}>
            <Input
              type="password"
              value={cfg.claudeApiKey}
              onChange={(e) => set("claude_api_key", e.target.value)}
              placeholder="sk-ant-…"
            />
          </Field>
          <Field label={t("settings.model")}>
            <Select
              value={cfg.claudeModel}
              onChange={(e) => set("claude_model", e.target.value)}
            >
              {CLAUDE_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </Field>
        </>
      )}

      {cfg.provider === "groq" && (
        <>
          <Field label={t("settings.apiKey")}>
            <Input
              type="password"
              value={cfg.groqApiKey}
              onChange={(e) => set("groq_api_key", e.target.value)}
              placeholder="gsk_…"
            />
          </Field>
          <Field label={t("settings.model")}>
            <Select value={cfg.groqModel} onChange={(e) => set("groq_model", e.target.value)}>
              {GROQ_MODELS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </Field>
        </>
      )}

      <div className="flex items-center gap-3">
        <Button onClick={() => void runTest()} disabled={testing}>
          <CheckCircle2 size={14} />
          {testing ? t("settings.testing") : t("settings.testConnection")}
        </Button>
        {cfg.provider !== "ollama" && (
          <span className="text-[12px] text-graphite">{t("settings.apiKeyStored")}</span>
        )}
      </div>

      <div className="border-t border-line pt-4">
        <Field label={t("settings.embedModel")}>
          <div className="flex gap-2">
            <Input
              value={settings.get("embed_model", "all-minilm:l6-v2")}
              onChange={(e) => set("embed_model", e.target.value)}
              placeholder="all-minilm:l6-v2"
              list="ollama-models"
            />
            <Button onClick={() => void loadModels()}>
              <RefreshCw size={13} /> {t("settings.refreshModels")}
            </Button>
          </div>
        </Field>
        <p className="text-[12px] text-graphite mt-1.5">{t("settings.embedHint")}</p>
      </div>
    </Section>
  );
}

function DataSection() {
  const { t } = useTranslation();
  const settings = useSettings();
  const [backups, setBackups] = useState<string[] | null>(null);

  const refreshBackups = async () => setBackups(await listBackups());

  const doExport = async () => {
    try {
      if (await exportToFile()) toast.success(t("settings.exportDone"));
    } catch (e) {
      toast.error(t("errors.backup", { message: String(e) }));
    }
  };

  const doRestore = async () => {
    const ok = await ask(t("settings.restoreConfirm"), {
      title: t("settings.restore"),
      kind: "warning",
    });
    if (!ok) return;
    try {
      if (await restoreFromFile()) {
        await reloadEverything();
        toast.success(t("settings.restored"));
      }
    } catch (e) {
      const msg = String(e).includes("invalid-backup") ? t("errors.invalidBackup") : String(e);
      toast.error(t("errors.restore", { message: msg }));
    }
  };

  const doBackupNow = async () => {
    try {
      await backupNow();
      await settings.set("last_backup_at", new Date().toISOString());
      toast.success(t("settings.backupDone"));
      if (backups !== null) await refreshBackups();
    } catch (e) {
      toast.error(t("errors.backup", { message: String(e) }));
    }
  };

  const restoreNamed = async (name: string) => {
    const ok = await ask(t("settings.restoreConfirm"), {
      title: t("settings.restore"),
      kind: "warning",
    });
    if (!ok) return;
    try {
      await restoreBackupByName(name);
      await reloadEverything();
      toast.success(t("settings.restored"));
    } catch (e) {
      toast.error(t("errors.restore", { message: String(e) }));
    }
  };

  const lastBackup = settings.get("last_backup_at");

  return (
    <Section title={t("settings.data")}>
      <div className="flex gap-2 flex-wrap">
        <Button onClick={() => void doExport()}>
          <Download size={14} /> {t("settings.exportAll")}
        </Button>
        <Button onClick={() => void doRestore()}>
          <Upload size={14} /> {t("settings.restore")}
        </Button>
        <Button onClick={() => void doBackupNow()}>{t("settings.backupNow")}</Button>
      </div>
      <div className="text-[12px] text-graphite space-y-1">
        <p>{t("settings.autoBackupHint")}</p>
        <p>
          {lastBackup
            ? t("settings.lastBackup", {
                date: `${fmtDate(lastBackup)} ${fmtTime(lastBackup)}`,
              })
            : t("settings.noBackupYet")}
        </p>
      </div>
      <div>
        <button
          onClick={() => void refreshBackups()}
          className="text-[12px] text-accent underline cursor-pointer"
        >
          {t("settings.backupList")}
        </button>
        {backups !== null && (
          <div className="mt-2 space-y-1">
            {backups.length === 0 && (
              <p className="text-[12px] text-graphite">{t("settings.noBackupYet")}</p>
            )}
            {backups.map((name) => (
              <div key={name} className="flex items-center gap-2 text-[13px]">
                <span className="font-mono text-[12px] flex-1">{name}</span>
                <Button size="sm" onClick={() => void restoreNamed(name)}>
                  {t("settings.restoreThis")}
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Section>
  );
}

export default function SettingsView() {
  const { t } = useTranslation();
  const settings = useSettings();
  const timer = useTimer();

  const setLanguage = async (lang: string) => {
    await settings.set("language", lang);
    await i18n.changeLanguage(lang);
  };

  const setPomodoro = async (key: "focus_minutes" | "break_minutes", value: string) => {
    await settings.set(key, value);
    const focus = Number(useSettings.getState().get("focus_minutes", "25")) || 25;
    const brk = Number(useSettings.getState().get("break_minutes", "5")) || 5;
    timer.configure(focus, brk);
  };

  const resetAll = async () => {
    const ok = await ask(t("settings.resetConfirm"), {
      title: t("settings.resetAll"),
      kind: "warning",
    });
    if (!ok) return;
    try {
      await wipeAllData();
      await reloadEverything();
      toast.success(t("settings.resetDone"));
    } catch (e) {
      toast.error(t("errors.generic", { message: String(e) }));
    }
  };

  const languageNames: Record<string, string> = {
    de: "Deutsch",
    en: "English",
    tr: "Türkçe",
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <h1 className="text-[22px] font-semibold tracking-tight">{t("settings.title")}</h1>

      <Section title={t("settings.appearance")}>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("settings.theme")}>
            <Select
              value={settings.get("theme", "system")}
              onChange={(e) => void settings.set("theme", e.target.value)}
            >
              <option value="system">{t("settings.themeSystem")}</option>
              <option value="light">{t("settings.themeLight")}</option>
              <option value="dark">{t("settings.themeDark")}</option>
            </Select>
          </Field>
          <Field label={t("settings.language")}>
            <Select
              value={settings.get("language", "de")}
              onChange={(e) => void setLanguage(e.target.value)}
            >
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {languageNames[l]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Section>

      <AiSection />

      <Section title={t("settings.calendar")}>
        <div>
          <div className="eyebrow mb-2">{t("settings.scheduleUrl")}</div>
          <ImportForm mode="schedule" autoFocus={false} />
        </div>
        <div className="border-t border-line pt-4">
          <div className="eyebrow mb-2">{t("settings.examsUrl")}</div>
          <ImportForm mode="exams" autoFocus={false} />
        </div>
      </Section>

      <Section title={t("settings.pomodoro")}>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("settings.focusMinutes")}>
            <Input
              type="number"
              min="5"
              max="120"
              value={settings.get("focus_minutes", "25")}
              onChange={(e) => void setPomodoro("focus_minutes", e.target.value)}
            />
          </Field>
          <Field label={t("settings.breakMinutes")}>
            <Input
              type="number"
              min="1"
              max="60"
              value={settings.get("break_minutes", "5")}
              onChange={(e) => void setPomodoro("break_minutes", e.target.value)}
            />
          </Field>
        </div>
      </Section>

      <DataSection />

      <Section title={t("settings.danger")}>
        <Button variant="danger" onClick={() => void resetAll()}>
          {t("settings.resetAll")}
        </Button>
      </Section>
    </div>
  );
}
