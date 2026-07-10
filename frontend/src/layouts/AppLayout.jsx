import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import {
  LayoutDashboard,
  ClipboardList,
  PlusSquare,
  FileText,
  Settings,
  LogOut,
  Building2,
  Sparkles,
} from "lucide-react";
import { Toaster } from "@/components/ui/sonner";

const links = [
  { to: "/app", icon: LayoutDashboard, label: "Dashboard", end: true, testid: "nav-dashboard" },
  { to: "/app/inspections", icon: ClipboardList, label: "Inspections", testid: "nav-inspections" },
  { to: "/app/inspections/new", icon: PlusSquare, label: "New Inspection", testid: "nav-new-inspection" },
  { to: "/app/assistant", icon: Sparkles, label: "AI Assistant", testid: "nav-assistant" },
  { to: "/app/reports", icon: FileText, label: "Reports", testid: "nav-reports" },
  { to: "/app/settings", icon: Settings, label: "Settings", testid: "nav-settings" },
];

export default function AppLayout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const onLogout = async () => {
    await signOut();
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC]">
      {/* Sidebar */}
      <aside className="hidden md:flex md:w-64 lg:w-72 flex-col border-r border-slate-200 bg-white">
        <div className="px-6 py-6 flex items-center gap-2 border-b border-slate-200">
          <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-sky-600 to-teal-700 grid place-items-center text-white">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <div className="font-display text-lg font-semibold text-slate-900 tracking-tight">Inspectra</div>
            <div className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-500">Inspection OS</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              data-testid={l.testid}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive ? "nav-active" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`
              }
            >
              <l.icon className="h-4 w-4" />
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-200">
          <div className="flex items-center gap-3 px-2 py-2">
            <div className="h-9 w-9 rounded-full bg-slate-200 grid place-items-center font-semibold text-slate-700">
              {user?.name?.[0]?.toUpperCase() || "U"}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-slate-900 truncate">{user?.name}</div>
              <div className="text-xs text-slate-500 truncate">{user?.email}</div>
            </div>
          </div>
          <button
            data-testid="logout-button"
            onClick={onLogout}
            className="mt-2 w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-50 hover:text-rose-600 transition-colors"
          >
            <LogOut className="h-4 w-4" /> Logout
          </button>
        </div>
      </aside>

      {/* Mobile top-bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-30 bg-white border-b border-slate-200 h-14 flex items-center justify-between px-4">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-sky-600 to-teal-700 grid place-items-center text-white">
            <Building2 className="h-4 w-4" />
          </div>
          <div className="font-display font-semibold">Inspectra</div>
        </div>
        <button
          data-testid="mobile-logout-button"
          onClick={onLogout}
          className="text-slate-500 hover:text-rose-600 p-2"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>

      {/* Main content */}
      <main className="flex-1 min-w-0 pt-14 md:pt-0">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 py-8">
          <Outlet />
        </div>

        {/* Mobile bottom nav */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 grid grid-cols-6">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center py-2 text-[10px] font-medium ${
                  isActive ? "text-sky-600" : "text-slate-500"
                }`
              }
            >
              <l.icon className="h-4 w-4 mb-0.5" />
              {l.label.split(" ")[0]}
            </NavLink>
          ))}
        </nav>
        <div className="md:hidden h-16" />
      </main>

      <Toaster position="top-right" richColors />
    </div>
  );
}
