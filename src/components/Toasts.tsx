import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useToasts } from "../stores/toasts";

const icons = {
  error: <AlertCircle size={15} className="text-danger shrink-0" />,
  success: <CheckCircle2 size={15} className="text-ok shrink-0" />,
  info: <Info size={15} className="text-accent shrink-0" />,
};

export function Toasts() {
  const { toasts, dismiss } = useToasts();
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-2 items-center pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === "error" ? "alert" : "status"}
          className="card pointer-events-auto flex items-center gap-2.5 pl-3.5 pr-2 py-2.5 shadow-lg max-w-lg text-sm view-in"
        >
          {icons[t.kind]}
          <span className="leading-snug">{t.text}</span>
          <button
            onClick={() => dismiss(t.id)}
            className="text-graphite hover:text-ink p-1 rounded cursor-pointer shrink-0"
            aria-label="dismiss"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
