import { create } from "zustand";
import { aiConfigFromSettings, startChatStream } from "../lib/ai/providers";
import { buildSystemPrompt } from "../lib/ai/context";
import { formatRetrieved, retrieveRelevant } from "../lib/ai/retrieval";
import { Conversations, Messages } from "../lib/repos";
import type { ChatMsg, Conversation } from "../lib/types";
import i18n from "../i18n";
import { toast } from "./toasts";
import { useData } from "./data";
import { useSettings } from "./settings";

interface ChatState {
  conversations: Conversation[];
  activeId: number | null;
  messages: ChatMsg[];
  /** Läuft gerade ein Stream? Er läuft store-seitig weiter, egal welche Ansicht offen ist. */
  streaming: boolean;
  streamingConvId: number | null;
  streamText: string;
  floatingOpen: boolean;
  cancelFn: (() => void) | null;
  loadConversations: () => Promise<void>;
  openConversation: (id: number | null) => Promise<void>;
  deleteConversation: (id: number) => Promise<void>;
  send: (text: string) => Promise<void>;
  cancel: () => void;
  setFloatingOpen: (open: boolean) => void;
}

export const useChat = create<ChatState>((set, get) => ({
  conversations: [],
  activeId: null,
  messages: [],
  streaming: false,
  streamingConvId: null,
  streamText: "",
  floatingOpen: false,
  cancelFn: null,

  loadConversations: async () => {
    set({ conversations: await Conversations.list() });
  },

  openConversation: async (id) => {
    set({ activeId: id, messages: id == null ? [] : await Messages.list(id) });
  },

  deleteConversation: async (id) => {
    await Conversations.remove(id);
    if (get().activeId === id) set({ activeId: null, messages: [] });
    await get().loadConversations();
  },

  send: async (rawText) => {
    const text = rawText.trim();
    if (!text || get().streaming) return;

    const settings = useSettings.getState();
    const cfg = aiConfigFromSettings(settings.values);

    let convId = get().activeId;
    if (convId == null) {
      convId = await Conversations.create(text.slice(0, 48));
      set({ activeId: convId });
      await get().loadConversations();
    }
    await Messages.create(convId, "user", text);
    const history = await Messages.list(convId);
    set({ messages: history });

    const d = useData.getState();

    // Folien-Kontext abrufen (RAG) – Fehler nicht-fatal, Chat läuft ohne weiter.
    let retrieved: string | null = null;
    try {
      const chunks = await retrieveRelevant(text, d.modules);
      retrieved = formatRetrieved(chunks);
    } catch {
      retrieved = null;
    }

    const system = buildSystemPrompt({
      modules: d.modules,
      events: d.events,
      exams: d.exams,
      tasks: d.tasks,
      sessions: d.sessions,
      language: settings.get("language", "de"),
      retrieved,
    });

    set({ streaming: true, streamingConvId: convId, streamText: "" });
    const handle = startChatStream({
      cfg,
      system,
      // Nur die letzten 30 Nachrichten mitschicken, damit der Kontext nicht explodiert
      messages: history.slice(-30).map((m) => ({ role: m.role, content: m.content })),
      onDelta: (full) => set({ streamText: full }),
    });
    set({ cancelFn: handle.cancel });

    const outcome = await handle.promise;
    const finalText = outcome.text.trim();
    if (finalText) {
      await Messages.create(convId, "assistant", finalText);
      await Conversations.touch(convId);
    }
    if (outcome.error) {
      toast.error(i18n.t("errors.ai", { message: outcome.error }));
    } else if (outcome.cancelled) {
      toast.info(i18n.t("assistant.cancelled"));
    }

    if (get().activeId === convId) {
      set({ messages: await Messages.list(convId) });
    }
    set({ streaming: false, streamingConvId: null, streamText: "", cancelFn: null });
    await get().loadConversations();
  },

  cancel: () => {
    get().cancelFn?.();
  },

  setFloatingOpen: (open) => set({ floatingOpen: open }),
}));
