import { Outlet, useLocation } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { Toasts } from "./Toasts";
import { FloatingAssistant } from "./FloatingAssistant";

export function Layout() {
  const location = useLocation();
  return (
    <div className="flex h-full">
      <Sidebar />
      <main className="flex-1 overflow-y-auto">
        <div key={location.pathname} className="max-w-5xl mx-auto px-8 py-8 view-in">
          <Outlet />
        </div>
      </main>
      {location.pathname !== "/assistant" && <FloatingAssistant />}
      <Toasts />
    </div>
  );
}
