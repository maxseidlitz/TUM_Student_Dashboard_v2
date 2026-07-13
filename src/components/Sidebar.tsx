import { NavLink, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  BookOpen,
  CalendarDays,
  GraduationCap,
  LayoutDashboard,
  ListChecks,
  Settings,
  Sparkles,
  Sun,
  Timer,
} from "lucide-react";
import { useTimer } from "../stores/timer";
import { useChat } from "../stores/chat";

const items = [
  { to: "/", key: "dashboard", icon: LayoutDashboard, end: true },
  { to: "/today", key: "today", icon: Sun },
  { to: "/schedule", key: "schedule", icon: CalendarDays },
  { to: "/exams", key: "exams", icon: GraduationCap },
  { to: "/tasks", key: "tasks", icon: ListChecks },
  { to: "/modules", key: "modules", icon: BookOpen },
  { to: "/focus", key: "focus", icon: Timer },
  { to: "/assistant", key: "assistant", icon: Sparkles },
] as const;

function fmtClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function Sidebar() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const timer = useTimer();
  const streaming = useChat((s) => s.streaming);

  return (
    <aside className="w-56 shrink-0 border-r border-line bg-surface flex flex-col">
      <div className="px-5 pt-6 pb-5">
        <div className="eyebrow">TUM</div>
        <div className="text-[16px] font-semibold tracking-tight">Study Portal</div>
      </div>

      <nav className="flex-1 px-3 space-y-0.5">
        {items.map(({ to, key, icon: Icon, ...rest }) => (
          <NavLink
            key={to}
            to={to}
            end={"end" in rest}
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
                isActive
                  ? "bg-accent-soft text-accent font-medium"
                  : "text-graphite hover:text-ink hover:bg-surface-2"
              }`
            }
          >
            <Icon size={16} strokeWidth={1.75} />
            {t(`nav.${key}`)}
            {key === "assistant" && streaming && (
              <span
                className="ml-auto w-1.5 h-1.5 rounded-full bg-accent animate-pulse"
                title={t("assistant.streaming")}
              />
            )}
          </NavLink>
        ))}
      </nav>

      <div className="px-3 pb-4 space-y-1.5">
        {timer.running && (
          <button
            onClick={() => navigate("/focus")}
            className="w-full flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] bg-accent-soft text-accent cursor-pointer"
          >
            <Timer size={14} />
            <span className="font-mono font-medium tabular-nums">
              {fmtClock(timer.secondsLeft)}
            </span>
            <span className="text-[11px] opacity-80">
              {t(timer.phase === "focus" ? "focus.focusPhase" : "focus.breakPhase")}
            </span>
          </button>
        )}
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
              isActive
                ? "bg-accent-soft text-accent font-medium"
                : "text-graphite hover:text-ink hover:bg-surface-2"
            }`
          }
        >
          <Settings size={16} strokeWidth={1.75} />
          {t("nav.settings")}
        </NavLink>
      </div>
    </aside>
  );
}
