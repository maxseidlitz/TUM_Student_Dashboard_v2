import { create } from "zustand";
import { SettingsRepo } from "../lib/repos";
import i18n from "../i18n";
import { toast } from "./toasts";

/**
 * Alle Einstellungen leben in der settings-Tabelle (Key-Value) und sind
 * damit Teil von Export/Backup. Bekannte Keys:
 * language, theme, onboarding_done, schedule_ical_url, exams_ical_url,
 * last_backup_at, focus_minutes, break_minutes,
 * ai_provider, ollama_base_url, ollama_model,
 * claude_api_key, claude_model, groq_api_key, groq_model
 */
interface SettingsState {
  loaded: boolean;
  values: Record<string, string>;
  load: () => Promise<void>;
  set: (key: string, value: string) => Promise<void>;
  get: (key: string, fallback?: string) => string;
}

export const useSettings = create<SettingsState>((set, get) => ({
  loaded: false,
  values: {},
  load: async () => {
    const values = await SettingsRepo.getAll();
    set({ values, loaded: true });
  },
  set: async (key, value) => {
    set((s) => ({ values: { ...s.values, [key]: value } }));
    try {
      await SettingsRepo.set(key, value);
    } catch (e) {
      toast.error(i18n.t("errors.save", { message: String(e) }));
    }
  },
  get: (key, fallback = "") => get().values[key] ?? fallback,
}));
