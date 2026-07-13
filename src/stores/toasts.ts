import { create } from "zustand";

export type ToastKind = "error" | "success" | "info";

export interface Toast {
  id: number;
  kind: ToastKind;
  text: string;
}

interface ToastState {
  toasts: Toast[];
  push: (kind: ToastKind, text: string) => void;
  dismiss: (id: number) => void;
}

let nextId = 1;

export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push: (kind, text) => {
    const id = nextId++;
    set((s) => ({ toasts: [...s.toasts, { id, kind, text }] }));
    // Fehler bleiben länger sichtbar
    const ttl = kind === "error" ? 8000 : 4500;
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), ttl);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

/** Für Aufrufe außerhalb von React-Komponenten (Stores, libs). */
export const toast = {
  error: (text: string) => useToasts.getState().push("error", text),
  success: (text: string) => useToasts.getState().push("success", text),
  info: (text: string) => useToasts.getState().push("info", text),
};
