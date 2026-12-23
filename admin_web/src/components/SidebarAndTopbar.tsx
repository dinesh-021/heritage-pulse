import React, { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Map,
  UsersRound,
  TicketCheck,
  ShieldAlert,
  Route,
  CloudSunRain,
  Cpu,
  Hammer,
  QrCode,
  BarChart3,
  Bell,
  FileClock,
  Settings,
  Sun,
  Moon,
  Search,
  LockKeyhole,
  Radio,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import type { AuthUser, MonumentModel } from "../types/heritage";

export type NavKey =
  | "overview"
  | "map"
  | "crowd"
  | "bookings"
  | "sos"
  | "evacuation"
  | "weather"
  | "hardware"
  | "damage"
  | "tourists"
  | "reports"
  | "notifications"
  | "audit"
  | "settings";

export const SIDEBAR_ITEMS: Array<{ key: NavKey; label: string; icon: React.ComponentType<any> }> = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "map", label: "Live Site Map", icon: Map },
  { key: "crowd", label: "Crowd Management", icon: UsersRound },
  { key: "bookings", label: "Booking Management", icon: TicketCheck },
  { key: "sos", label: "SOS Emergency Centre", icon: ShieldAlert },
  { key: "evacuation", label: "Evacuation Management", icon: Route },
  { key: "weather", label: "Weather Monitoring", icon: CloudSunRain },
  { key: "hardware", label: "Wi-Fi Routers & Monitors", icon: Cpu },
  { key: "damage", label: "Damage Reports", icon: Hammer },
  { key: "tourists", label: "Tourists & QR CMS", icon: QrCode },
  { key: "reports", label: "Reports & Analytics", icon: BarChart3 },
  { key: "notifications", label: "Notifications", icon: Bell },
  { key: "audit", label: "Audit Logs", icon: FileClock },
  { key: "settings", label: "Settings", icon: Settings },
];

interface ShellProps {
  active: NavKey;
  onSelectNav: (k: NavKey) => void;
  monuments: MonumentModel[];
  selectedSiteId: string;
  onSelectSite: (id: string) => void;
  siteStatusText: string;
  siteCritical: boolean;
  wsConnected: boolean;
  demoMode: boolean;
  activeSosCount: number;
  notifCount: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  user: AuthUser | null;
  stepUpActive: boolean;
  onOpenAuthModal: () => void;
  onSignOut: () => void;
  dark: boolean;
  onToggleDark: () => void;
  children: React.ReactNode;
}

export const ControlCentreShell: React.FC<ShellProps> = ({
  active,
  onSelectNav,
  monuments,
  selectedSiteId,
  onSelectSite,
  siteStatusText,
  siteCritical,
  wsConnected,
  demoMode,
  activeSosCount,
  notifCount,
  searchQuery,
  onSearchChange,
  user,
  stepUpActive,
  onOpenAuthModal,
  onSignOut,
  dark,
  onToggleDark,
  children,
}) => {
  const [clock, setClock] = useState(() => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      setClock(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const SidebarContent = (
    <div className="flex flex-col h-full bg-[#174C3C] text-white w-64 select-none">
      <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#C59B52] text-[#174C3C] font-serif font-bold text-lg flex items-center justify-center shadow">
            H
          </div>
          <div>
            <div className="text-sm font-bold tracking-wide text-white">HeritagePulse</div>
            <div className="text-[10px] uppercase tracking-widest text-[#C59B52] font-semibold">Control Centre</div>
          </div>
        </div>
        <button className="lg:hidden text-white/80" onClick={() => setMobileOpen(false)}>
          <X size={18} />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
        {SIDEBAR_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.key;
          return (
            <button
              key={item.key}
              onClick={() => {
                onSelectNav(item.key);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                isActive
                  ? "bg-white/15 text-[#F6E2BC] border-l-4 border-[#C59B52]"
                  : "text-emerald-50/80 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon size={16} className={isActive ? "text-[#C59B52]" : "text-emerald-200/80"} />
                <span>{item.label}</span>
              </span>
              {item.key === "sos" && activeSosCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold">
                  {activeSosCount}
                </span>
              )}
              {item.key === "notifications" && notifCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#C59B52] text-[#174C3C] text-[10px] font-bold">
                  {notifCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-white/10 text-[11px] text-emerald-100/80 space-y-1">
        <div className="flex items-center justify-between">
          <span>Environment</span>
          <span className="font-mono text-[#C59B52]">{demoMode ? "SIM / DEMO" : "PRODUCTION"}</span>
        </div>
        <div className="flex items-center justify-between">
          <span>RBAC Enforcement</span>
          <span className="text-emerald-300 font-semibold">Active</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className={`min-h-screen flex ${dark ? "dark bg-[#0F1513] text-[#EDF2EF]" : "bg-[#F4F6F5] text-[#202824]"}`}>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0">{SidebarContent}</aside>

      {/* Mobile / Tablet Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          {SidebarContent}
          <div className="flex-1 bg-black/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="h-14 bg-white dark:bg-[#17201D] border-b border-slate-200 dark:border-slate-800 px-4 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 min-w-0">
            <button onClick={() => setMobileOpen(true)} className="lg:hidden p-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
              <Menu size={18} />
            </button>
            <select
              value={selectedSiteId}
              onChange={(e) => onSelectSite(e.target.value)}
              className="text-xs font-semibold bg-[#F4F6F5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 max-w-[210px] truncate"
            >
              {monuments.length > 0 ? (
                monuments.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.city})
                  </option>
                ))
              ) : (
                <option value="brihad-heritage-01">Brihadisvara & Stepwell Complex</option>
              )}
            </select>
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                siteCritical
                  ? "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200"
                  : "bg-emerald-100 text-[#174C3C] dark:bg-emerald-900/40 dark:text-emerald-200"
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${siteCritical ? "bg-red-600 animate-pulse" : "bg-emerald-600"}`} />
              {siteStatusText}
            </span>
            <span
              className={`hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono border ${
                wsConnected
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : "border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
              }`}
            >
              <Radio size={12} /> {wsConnected ? "WS LIVE" : "REST POLL"}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden xl:flex items-center bg-[#F4F6F5] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 w-52">
              <Search size={14} className="text-slate-400 mr-1.5" />
              <input
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search zones, devices, QR..."
                className="bg-transparent text-xs outline-none w-full"
              />
            </div>

            <span className="hidden sm:inline font-mono text-xs text-slate-500 dark:text-slate-400 px-2">{clock}</span>

            <button
              onClick={onToggleDark}
              title="Toggle Light / Dark Theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {dark ? <Sun size={15} className="text-[#C59B52]" /> : <Moon size={15} />}
            </button>

            <button
              onClick={() => onSelectNav("notifications")}
              className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Notifications"
            >
              <Bell size={15} />
              {notifCount > 0 && <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[9px] font-bold flex items-center justify-center">{notifCount}</span>}
            </button>

            {user ? (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={onOpenAuthModal}
                  className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#174C3C] text-white text-xs font-semibold"
                >
                  <LockKeyhole size={13} className={stepUpActive ? "text-emerald-300" : "text-[#C59B52]"} />
                  <span className="hidden sm:inline max-w-[110px] truncate">{user.name.split(" ")[0]}</span>
                  <span className="px-1.5 py-0.5 rounded bg-white/15 text-[10px] uppercase font-mono">{user.role.replace("_officer", "")}</span>
                </button>
                <button onClick={onSignOut} title="Sign Out" className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-red-600">
                  <LogOut size={14} />
                </button>
              </div>
            ) : (
              <button
                onClick={onOpenAuthModal}
                className="px-3 py-1.5 rounded-lg bg-[#C59B52] text-[#174C3C] text-xs font-bold shadow-sm hover:opacity-95"
              >
                Officer Sign In
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 overflow-x-hidden">{children}</main>
      </div>
    </div>
  );
};
