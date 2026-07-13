import { useTranslation } from "react-i18next";
import { ask } from "@tauri-apps/plugin-dialog";
import { Plus, Trash2 } from "lucide-react";
import { useChat } from "../stores/chat";
import { fmtDate } from "../lib/format";
import { Button } from "../components/ui";
import { ChatPanel } from "../components/ChatPanel";

export default function Assistant() {
  const { t } = useTranslation();
  const chat = useChat();

  const removeConversation = async (id: number) => {
    const ok = await ask(t("assistant.deleteChatConfirm"), {
      title: t("common.confirmDeleteTitle"),
      kind: "warning",
    });
    if (!ok) return;
    await chat.deleteConversation(id);
  };

  return (
    <div className="flex gap-6 h-[calc(100vh-4rem)]">
      <aside className="w-60 shrink-0 flex flex-col min-h-0">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-[18px] font-semibold tracking-tight">{t("assistant.title")}</h1>
          <Button size="sm" onClick={() => void chat.openConversation(null)}>
            <Plus size={13} /> {t("assistant.newChat")}
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto min-h-0 space-y-1">
          {chat.conversations.length === 0 && (
            <p className="text-[12px] text-graphite">{t("assistant.noConversations")}</p>
          )}
          {chat.conversations.map((c) => (
            <div
              key={c.id}
              className={`group flex items-center gap-1 rounded-md ${
                chat.activeId === c.id ? "bg-accent-soft" : "hover:bg-surface-2"
              }`}
            >
              <button
                onClick={() => void chat.openConversation(c.id)}
                className="flex-1 text-left px-2.5 py-2 min-w-0 cursor-pointer"
              >
                <div
                  className={`text-[13px] truncate ${chat.activeId === c.id ? "text-accent font-medium" : ""}`}
                >
                  {c.title}
                  {chat.streaming && chat.streamingConvId === c.id && (
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-accent animate-pulse ml-1.5 align-middle" />
                  )}
                </div>
                <div className="text-[11px] text-graphite">{fmtDate(c.updated_at)}</div>
              </button>
              <button
                onClick={() => void removeConversation(c.id)}
                className="opacity-0 group-hover:opacity-100 p-1.5 mr-1 text-graphite hover:text-danger cursor-pointer shrink-0"
                title={t("assistant.deleteChat")}
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      </aside>

      <div className="flex-1 min-w-0 card p-5 flex flex-col">
        <ChatPanel />
      </div>
    </div>
  );
}
