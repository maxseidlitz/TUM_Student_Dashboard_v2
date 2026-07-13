import { useEffect } from "react";
import { HashRouter, Route, Routes } from "react-router-dom";
import i18n from "./i18n";
import { useSettings } from "./stores/settings";
import { useData } from "./stores/data";
import { useChat } from "./stores/chat";
import { useTimer } from "./stores/timer";
import { toast } from "./stores/toasts";
import { autoBackupIfDue } from "./lib/backup";
import { rederiveModulesFromEvents } from "./lib/icalImport";
import { aiConfigFromSettings, ensureOllamaRunning, isLocalOllamaUrl } from "./lib/ai/providers";
import { Layout } from "./components/Layout";
import { Toasts } from "./components/Toasts";
import Onboarding from "./views/Onboarding";
import Dashboard from "./views/Dashboard";
import Today from "./views/Today";
import Schedule from "./views/Schedule";
import ExamsView from "./views/Exams";
import TasksView from "./views/Tasks";
import ModulesView from "./views/Modules";
import Focus from "./views/Focus";
import Assistant from "./views/Assistant";
import SettingsView from "./views/Settings";

let initialized = false;

async function initApp() {
  const settings = useSettings.getState();
  await settings.load();
  const s = useSettings.getState();

  const lang = s.get("language", "de");
  if (i18n.language !== lang) await i18n.changeLanguage(lang);

  useTimer
    .getState()
    .configure(
      Number(s.get("focus_minutes", "25")) || 25,
      Number(s.get("break_minutes", "5")) || 5,
    );

  await useData.getState().reload();
  await useChat.getState().loadConversations();

  // Einmalig Altbestände heilen: Module aus vorhandenen Terminen neu ableiten
  // (die frühere Erkennung fand nur Module mit geklammertem Code).
  if (s.get("modules_rederived") !== "1") {
    try {
      const r = await rederiveModulesFromEvents();
      if (r.modulesCreated > 0 || r.eventsLinked > 0) {
        await useData.getState().reload();
      }
    } catch {
      // nicht kritisch – Nutzer kann es manuell in „Module" auslösen
    }
    await s.set("modules_rederived", "1");
  }

  // Ollama bei Bedarf automatisch starten – nicht awaited, damit ein langsamer
  // Ollama-Boot den restlichen App-Start nicht blockiert.
  const aiCfg = aiConfigFromSettings(s.values);
  if (aiCfg.provider === "ollama" && isLocalOllamaUrl(aiCfg.ollamaBaseUrl)) {
    ensureOllamaRunning(aiCfg.ollamaBaseUrl)
      .then((status) => {
        if (status === "not_found") {
          toast.info(i18n.t("settings.ollamaAutoStartFailed"));
        }
      })
      .catch(() => {});
  }

  // Automatische Tagessicherung (Konzept 5.9)
  try {
    if (await autoBackupIfDue(s.get("last_backup_at") || null)) {
      await s.set("last_backup_at", new Date().toISOString());
    }
  } catch (e) {
    toast.error(i18n.t("errors.backup", { message: String(e) }));
  }
}

export default function App() {
  const settingsLoaded = useSettings((s) => s.loaded);
  const dataLoaded = useData((s) => s.loaded);
  const theme = useSettings((s) => s.values.theme ?? "system");
  const onboardingDone = useSettings((s) => s.values.onboarding_done === "1");

  useEffect(() => {
    if (initialized) return;
    initialized = true;
    initApp().catch((e) => toast.error(i18n.t("errors.load", { message: String(e) })));
  }, []);

  useEffect(() => {
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const resolved = theme === "system" ? (mql.matches ? "dark" : "light") : theme;
      document.documentElement.dataset.theme = resolved;
    };
    apply();
    mql.addEventListener("change", apply);
    return () => mql.removeEventListener("change", apply);
  }, [theme]);

  if (!settingsLoaded || !dataLoaded) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-2">
        <div className="eyebrow">TUM</div>
        <div className="text-[16px] font-semibold tracking-tight">Study Portal</div>
        <Toasts />
      </div>
    );
  }

  if (!onboardingDone) {
    return (
      <>
        <Onboarding />
        <Toasts />
      </>
    );
  }

  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/today" element={<Today />} />
          <Route path="/schedule" element={<Schedule />} />
          <Route path="/exams" element={<ExamsView />} />
          <Route path="/tasks" element={<TasksView />} />
          <Route path="/modules" element={<ModulesView />} />
          <Route path="/focus" element={<Focus />} />
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/settings" element={<SettingsView />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
