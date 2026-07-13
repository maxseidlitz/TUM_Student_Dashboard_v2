import { create } from "zustand";
import { Events, Exams, Modules, Resources, Sessions, Tasks } from "../lib/repos";
import type { CalEvent, Exam, Module, Resource, StudySession, Task } from "../lib/types";
import i18n from "../i18n";
import { toast } from "./toasts";

interface DataState {
  loaded: boolean;
  modules: Module[];
  events: CalEvent[];
  exams: Exam[];
  tasks: Task[];
  sessions: StudySession[];
  resources: Resource[];
  reload: () => Promise<void>;
}

export const useData = create<DataState>((set) => ({
  loaded: false,
  modules: [],
  events: [],
  exams: [],
  tasks: [],
  sessions: [],
  resources: [],
  reload: async () => {
    try {
      const [modules, events, exams, tasks, sessions, resources] = await Promise.all([
        Modules.list(),
        Events.list(),
        Exams.list(),
        Tasks.list(),
        Sessions.list(),
        Resources.list(),
      ]);
      set({ loaded: true, modules, events, exams, tasks, sessions, resources });
    } catch (e) {
      toast.error(i18n.t("errors.load", { message: String(e) }));
    }
  },
}));
