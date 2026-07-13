import { create } from "zustand";
import { Sessions } from "../lib/repos";
import { toLocalIso } from "../lib/format";
import i18n from "../i18n";
import { toast } from "./toasts";
import { useData } from "./data";

type Phase = "focus" | "break";

interface TimerState {
  phase: Phase;
  running: boolean;
  secondsLeft: number;
  totalSeconds: number;
  focusMin: number;
  breakMin: number;
  linkExamId: number | null;
  linkTaskId: number | null;
  startedAt: string | null;
  configure: (focusMin: number, breakMin: number) => void;
  setLink: (examId: number | null, taskId: number | null) => void;
  start: () => void;
  pause: () => void;
  reset: () => void;
  skipBreak: () => void;
}

let interval: ReturnType<typeof setInterval> | null = null;

function stopInterval() {
  if (interval) {
    clearInterval(interval);
    interval = null;
  }
}

export const useTimer = create<TimerState>((set, get) => {
  const completePhase = async () => {
    const s = get();
    stopInterval();
    if (s.phase === "focus") {
      // Ehrliche Buchung: nur wirklich abgeschlossene Fokus-Einheiten zählen
      try {
        await Sessions.create({
          started_at: s.startedAt ?? toLocalIso(new Date()),
          minutes: s.focusMin,
          exam_id: s.linkExamId,
          task_id: s.linkTaskId,
        });
        toast.success(i18n.t("focus.sessionSaved", { minutes: s.focusMin }));
        void useData.getState().reload();
      } catch (e) {
        toast.error(i18n.t("errors.save", { message: String(e) }));
      }
      set({
        phase: "break",
        secondsLeft: s.breakMin * 60,
        totalSeconds: s.breakMin * 60,
        startedAt: null,
      });
      get().start(); // Pause läuft automatisch an
    } else {
      set({
        phase: "focus",
        running: false,
        secondsLeft: s.focusMin * 60,
        totalSeconds: s.focusMin * 60,
        startedAt: null,
      });
    }
  };

  return {
    phase: "focus",
    running: false,
    secondsLeft: 25 * 60,
    totalSeconds: 25 * 60,
    focusMin: 25,
    breakMin: 5,
    linkExamId: null,
    linkTaskId: null,
    startedAt: null,

    configure: (focusMin, breakMin) => {
      const s = get();
      set({ focusMin, breakMin });
      if (!s.running) {
        const secs = (s.phase === "focus" ? focusMin : breakMin) * 60;
        set({ secondsLeft: secs, totalSeconds: secs });
      }
    },

    setLink: (examId, taskId) => set({ linkExamId: examId, linkTaskId: taskId }),

    start: () => {
      if (interval) return;
      const s = get();
      if (s.phase === "focus" && !s.startedAt) {
        set({ startedAt: toLocalIso(new Date()) });
      }
      set({ running: true });
      interval = setInterval(() => {
        const cur = get();
        if (cur.secondsLeft <= 1) {
          void completePhase();
        } else {
          set({ secondsLeft: cur.secondsLeft - 1 });
        }
      }, 1000);
    },

    pause: () => {
      stopInterval();
      set({ running: false });
    },

    reset: () => {
      stopInterval();
      const s = get();
      set({
        phase: "focus",
        running: false,
        secondsLeft: s.focusMin * 60,
        totalSeconds: s.focusMin * 60,
        startedAt: null,
      });
    },

    skipBreak: () => {
      if (get().phase !== "break") return;
      stopInterval();
      const s = get();
      set({
        phase: "focus",
        running: false,
        secondsLeft: s.focusMin * 60,
        totalSeconds: s.focusMin * 60,
        startedAt: null,
      });
    },
  };
});
