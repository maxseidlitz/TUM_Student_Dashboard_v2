import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./i18n";
import "./index.css";
import i18n from "./i18n";
import { toast } from "./stores/toasts";

// Sichtbare Fehler statt stiller Aussetzer (Konzept 5.10)
window.addEventListener("unhandledrejection", (ev) => {
  toast.error(i18n.t("errors.generic", { message: String(ev.reason) }));
});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
