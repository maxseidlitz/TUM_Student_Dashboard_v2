import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Plus, Send, Square } from "lucide-react";
import { useChat } from "../stores/chat";
import { useData } from "../stores/data";
import { useSettings } from "../stores/settings";
import { aiConfigFromSettings, isConfigured } from "../lib/ai/providers";
import { extractTaskSuggestions, stripTaskBlock, type TaskSuggestion } from "../lib/ai/suggestions";
import { mdToHtml } from "../lib/markdown";
import { Tasks } from "../lib/repos";
import { toast } from "../stores/toasts";
import { Button } from "./ui";
import type { ChatMsg } from "../lib/types";

function SuggestionList({ suggestions }: { suggestions: TaskSuggestion[] }) {
  const { t } = useTranslation();
  const data = useData();
  const [created, setCreated] = useState<Set<number>>(new Set());

  const createOne = async (s: TaskSuggestion, idx: number) => {
    const exam = s.exam ? data.exams.find((e) => e.title === s.exam) : undefined;
    const module = s.module
      ? data.modules.find((m) => m.name === s.module || m.code === s.module)
      : undefined;
    await Tasks.create({
      title: s.title,
      priority: s.priority,
      due_date: s.due_date,
      exam_id: exam?.id ?? null,
      module_id: module?.id ?? exam?.module_id ?? null,
      source: "chat",
    });
    setCreated((prev) => new Set(prev).add(idx));
    toast.success(t("assistant.taskCreated"));
    await data.reload();
  };

  return (
    <div className="mt-2 border border-line rounded-lg overflow-hidden">
      <div className="px-3 py-1.5 bg-surface-2 eyebrow">{t("assistant.suggestedTasks")}</div>
      {suggestions.map((s, i) => (
        <div
          key={i}
          className="flex items-center gap-2 px-3 py-2 border-t border-line text-[13px]"
        >
          <span className="flex-1 leading-snug">
            {s.title}
            {s.due_date && <span className="text-graphite"> · {s.due_date}</span>}
          </span>
          <Button size="sm" onClick={() => createOne(s, i)} disabled={created.has(i)}>
            {created.has(i) ? t("assistant.taskCreated") : t("assistant.createTask")}
          </Button>
        </div>
      ))}
    </div>
  );
}

function MessageBubble({ msg }: { msg: ChatMsg }) {
  if (msg.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="bg-accent-soft text-ink rounded-lg rounded-br-sm px-3.5 py-2.5 max-w-[85%] text-sm whitespace-pre-wrap leading-relaxed">
          {msg.content}
        </div>
      </div>
    );
  }
  const suggestions = extractTaskSuggestions(msg.content);
  const display = stripTaskBlock(msg.content);
  return (
    <div className="max-w-[95%]">
      <div
        className="chat-content text-sm leading-relaxed"
        dangerouslySetInnerHTML={{ __html: mdToHtml(display) }}
      />
      {suggestions.length > 0 && <SuggestionList suggestions={suggestions} />}
    </div>
  );
}

export function ChatPanel({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const chat = useChat();
  const settings = useSettings();
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const configured = isConfigured(aiConfigFromSettings(settings.values));
  const showStream = chat.streaming && chat.streamingConvId === chat.activeId;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [chat.messages, chat.streamText, chat.activeId]);

  const send = () => {
    const text = input.trim();
    if (!text || chat.streaming) return;
    setInput("");
    void chat.send(text);
  };

  const examples = [t("assistant.example1"), t("assistant.example2"), t("assistant.example3")];

  return (
    <div className="flex flex-col h-full min-h-0">
      <div ref={scrollRef} className="flex-1 overflow-y-auto min-h-0 space-y-4 pr-1">
        {!configured && (
          <div className="card p-3.5 text-[13px] text-graphite">
            {t("assistant.notConfigured")}{" "}
            <button
              className="text-accent underline cursor-pointer"
              onClick={() => {
                chat.setFloatingOpen(false);
                navigate("/settings");
              }}
            >
              {t("assistant.toSettings")}
            </button>
          </div>
        )}
        {chat.messages.length === 0 && !showStream && (
          <div className={compact ? "pt-2" : "pt-10 text-center"}>
            <div className="text-[15px] font-semibold mb-1">{t("assistant.emptyTitle")}</div>
            <p className="text-graphite text-[13px] mb-4">{t("assistant.emptyBody")}</p>
            <div
              className={`flex flex-col gap-2 ${compact ? "" : "items-center"}`}
            >
              {examples.map((ex) => (
                <button
                  key={ex}
                  onClick={() => void chat.send(ex)}
                  disabled={chat.streaming}
                  className="text-left text-[13px] border border-line rounded-md px-3 py-2 hover:bg-surface-2 cursor-pointer max-w-md"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}
        {chat.messages.map((m) => (
          <MessageBubble key={m.id} msg={m} />
        ))}
        {showStream && (
          <div className="max-w-[95%]">
            <div
              className="chat-content text-sm leading-relaxed"
              dangerouslySetInnerHTML={{ __html: mdToHtml(stripTaskBlock(chat.streamText)) }}
            />
            <span className="inline-block w-2 h-4 bg-accent/60 animate-pulse rounded-sm align-text-bottom" />
          </div>
        )}
      </div>

      <div className="pt-3 mt-auto">
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={t("assistant.placeholder")}
            rows={compact ? 1 : 2}
            className="flex-1 px-3 py-2.5 rounded-md border border-line bg-surface text-sm resize-none focus:border-accent placeholder:text-graphite/70"
          />
          {chat.streaming ? (
            <Button variant="outline" onClick={chat.cancel} title={t("assistant.stop")}>
              <Square size={14} />
              {!compact && t("assistant.stop")}
            </Button>
          ) : (
            <Button variant="primary" onClick={send} disabled={!input.trim()} title={t("assistant.send")}>
              <Send size={14} />
              {!compact && t("assistant.send")}
            </Button>
          )}
        </div>
        {!compact && (
          <div className="flex items-center gap-3 mt-2">
            <button
              onClick={() => void chat.openConversation(null)}
              className="inline-flex items-center gap-1 text-[12px] text-graphite hover:text-ink cursor-pointer"
            >
              <Plus size={12} /> {t("assistant.newChat")}
            </button>
            <span className="text-[11px] text-graphite/80">{t("assistant.contextNote")}</span>
          </div>
        )}
      </div>
    </div>
  );
}
