import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Maximize2, Sparkles, X } from "lucide-react";
import { useChat } from "../stores/chat";
import { ChatPanel } from "./ChatPanel";

/**
 * Schwebender Schnellzugriff auf den Assistenten – von überall erreichbar.
 * Der Chat-Stream lebt im Store und läuft beim Schließen/Viewwechsel weiter.
 */
export function FloatingAssistant() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { floatingOpen, setFloatingOpen, streaming } = useChat();

  if (!floatingOpen) {
    return (
      <button
        onClick={() => setFloatingOpen(true)}
        className="fixed bottom-6 right-6 z-40 w-12 h-12 rounded-full bg-accent text-accent-ink shadow-lg flex items-center justify-center hover:opacity-90 cursor-pointer"
        aria-label={t("assistant.quickTitle")}
        title={t("assistant.quickTitle")}
      >
        <Sparkles size={20} />
        {streaming && (
          <span className="absolute top-0 right-0 w-3 h-3 rounded-full bg-warn border-2 border-paper animate-pulse" />
        )}
      </button>
    );
  }

  return (
    <div className="fixed bottom-6 right-6 z-40 w-[400px] h-[540px] card shadow-2xl flex flex-col view-in">
      <div className="flex items-center justify-between px-4 py-3 border-b border-line">
        <div className="flex items-center gap-2 text-[14px] font-semibold">
          <Sparkles size={15} className="text-accent" />
          {t("assistant.quickTitle")}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              setFloatingOpen(false);
              navigate("/assistant");
            }}
            className="p-1.5 text-graphite hover:text-ink rounded cursor-pointer"
            title={t("assistant.openFull")}
          >
            <Maximize2 size={14} />
          </button>
          <button
            onClick={() => setFloatingOpen(false)}
            className="p-1.5 text-graphite hover:text-ink rounded cursor-pointer"
            aria-label={t("common.close")}
          >
            <X size={15} />
          </button>
        </div>
      </div>
      <div className="flex-1 min-h-0 p-3.5">
        <ChatPanel compact />
      </div>
    </div>
  );
}
