import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

export type ProviderId = "ollama" | "claude" | "groq";

export interface AiConfig {
  provider: ProviderId;
  ollamaBaseUrl: string;
  ollamaModel: string;
  claudeApiKey: string;
  claudeModel: string;
  groqApiKey: string;
  groqModel: string;
}

export const CLAUDE_MODELS = [
  "claude-sonnet-5",
  "claude-opus-4-8",
  "claude-haiku-4-5-20251001",
];

export const GROQ_MODELS = [
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
];

export function aiConfigFromSettings(v: Record<string, string>): AiConfig {
  const provider = (v.ai_provider as ProviderId) || "ollama";
  return {
    provider: ["ollama", "claude", "groq"].includes(provider) ? provider : "ollama",
    ollamaBaseUrl: v.ollama_base_url || "http://localhost:11434",
    ollamaModel: v.ollama_model || "gemma4:e2b",
    claudeApiKey: v.claude_api_key || "",
    claudeModel: v.claude_model || CLAUDE_MODELS[0],
    groqApiKey: v.groq_api_key || "",
    groqModel: v.groq_model || GROQ_MODELS[0],
  };
}

export function activeModel(cfg: AiConfig): string {
  switch (cfg.provider) {
    case "claude":
      return cfg.claudeModel;
    case "groq":
      return cfg.groqModel;
    default:
      return cfg.ollamaModel;
  }
}

/** Grob geprüft: Ist der gewählte Anbieter überhaupt einsatzbereit konfiguriert? */
export function isConfigured(cfg: AiConfig): boolean {
  switch (cfg.provider) {
    case "claude":
      return cfg.claudeApiKey.trim().length > 0;
    case "groq":
      return cfg.groqApiKey.trim().length > 0;
    default:
      return cfg.ollamaModel.trim().length > 0;
  }
}

export interface StreamOutcome {
  text: string;
  error: string | null;
  cancelled: boolean;
}

export interface StreamHandle {
  promise: Promise<StreamOutcome>;
  cancel: () => void;
}

interface DeltaPayload {
  request_id: string;
  delta: string;
}

interface DonePayload {
  request_id: string;
  error: string | null;
  cancelled: boolean;
}

/**
 * Startet einen Streaming-Chat über das Rust-Backend.
 * Die Events laufen store-seitig weiter, auch wenn die auslösende
 * Ansicht gewechselt wird.
 */
export function startChatStream(opts: {
  cfg: AiConfig;
  system: string | null;
  messages: { role: string; content: string }[];
  onDelta: (fullText: string) => void;
}): StreamHandle {
  const requestId = crypto.randomUUID();
  let text = "";

  const promise = new Promise<StreamOutcome>((resolve) => {
    const unsubs: UnlistenFn[] = [];
    const cleanup = () => unsubs.forEach((u) => u());

    (async () => {
      unsubs.push(
        await listen<DeltaPayload>("chat-delta", (ev) => {
          if (ev.payload.request_id !== requestId) return;
          text += ev.payload.delta;
          opts.onDelta(text);
        }),
      );
      unsubs.push(
        await listen<DonePayload>("chat-done", (ev) => {
          if (ev.payload.request_id !== requestId) return;
          cleanup();
          resolve({ text, error: ev.payload.error, cancelled: ev.payload.cancelled });
        }),
      );
      try {
        await invoke("chat_stream", {
          requestId,
          provider: opts.cfg.provider,
          baseUrl: opts.cfg.provider === "ollama" ? opts.cfg.ollamaBaseUrl : null,
          apiKey:
            opts.cfg.provider === "claude"
              ? opts.cfg.claudeApiKey
              : opts.cfg.provider === "groq"
                ? opts.cfg.groqApiKey
                : null,
          model: activeModel(opts.cfg),
          system: opts.system,
          messages: opts.messages,
        });
      } catch (e) {
        cleanup();
        resolve({ text, error: String(e), cancelled: false });
      }
    })();
  });

  return {
    promise,
    cancel: () => {
      invoke("chat_cancel", { requestId }).catch(() => {});
    },
  };
}

export async function listOllamaModels(baseUrl: string): Promise<string[]> {
  return invoke<string[]>("list_ollama_models", { baseUrl });
}

export function isLocalOllamaUrl(url: string): boolean {
  return url.includes("localhost") || url.includes("127.0.0.1");
}

export type EnsureOllamaStatus =
  | "already_running"
  | "started_process"
  | "start_failed"
  | "not_found"
  | "remote";

/** Startet bei Bedarf automatisch nur den Ollama-Server (`ollama serve`), nie die GUI-App. */
export async function ensureOllamaRunning(baseUrl: string): Promise<EnsureOllamaStatus> {
  return invoke<EnsureOllamaStatus>("ensure_ollama_running", { baseUrl });
}

/** Schickt eine Mini-Anfrage, um die Konfiguration ehrlich zu prüfen. */
export async function testConnection(cfg: AiConfig): Promise<StreamOutcome> {
  const handle = startChatStream({
    cfg,
    system: null,
    messages: [{ role: "user", content: "Reply with the single word: ok" }],
    onDelta: () => {},
  });
  return handle.promise;
}
