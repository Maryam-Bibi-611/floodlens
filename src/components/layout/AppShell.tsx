import React from 'react';
import {
  Bell,
  Camera,
  ClipboardList,
  Cpu,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  PlusCircle,
  UserCircle2,
} from 'lucide-react';
import { AppView, InAppNotification, UserProfile } from '../../types/floodlens';
import { NotificationCenter } from '../common/NotificationCenter';
import { BrandMark } from '../common/FloodArt';

interface AppShellProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  user: UserProfile;
  onLogout: () => void;
  activeAlertCount: number;
  unreadNotificationCount: number;
  notifications?: InAppNotification[];
  isLiveDatabase?: boolean;
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onOpenNotification?: (notification: InAppNotification) => void;
  children: React.ReactNode;
}

interface NavItem {
  id: AppView;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  coordinatorOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'map', label: 'Live Map', shortLabel: 'Map', icon: MapIcon },
  { id: 'report', label: 'Report Flood', shortLabel: 'Report', icon: PlusCircle },
  { id: 'reports', label: 'Reports List', shortLabel: 'Reports', icon: ClipboardList },
  { id: 'ai-analysis', label: 'AI Analyzer', shortLabel: 'AI', icon: Camera },
  { id: 'alerts', label: 'Hazard Alerts', shortLabel: 'Alerts', icon: Bell },
  {
    id: 'sensors',
    label: 'ESP32 Sensors',
    shortLabel: 'Sensors',
    icon: Cpu,
    coordinatorOnly: true,
  },
  { id: 'profile', label: 'Profile', shortLabel: 'Profile', icon: UserCircle2 },
];

const VIEW_TITLES: Record<AppView, string> = {
  dashboard: 'FloodLens Home',
  map: 'Interactive Flood & Sensor Map',
  report: 'Report Waterlogging Incident',
  reports: 'Community Flood Reports',
  'ai-analysis': 'AI Visual Waterlogging Analyzer',
  alerts: 'Community Hazard Alerts',
  sensors: 'ESP32 Sensor Telemetry',
  profile: 'Account Profile & Permissions',
  'risk-detail': 'Flood Risk Detail',
};

const MOBILE_VIEW_TITLES: Record<AppView, string> = {
  dashboard: 'Home',
  map: 'Flood Map',
  report: 'Report Flood',
  reports: 'Reports',
  'ai-analysis': 'AI Analyzer',
  alerts: 'Alerts',
  sensors: 'Sensors',
  profile: 'Profile',
  'risk-detail': 'Risk Detail',
};

export function AppShell({
  activeView,
  onNavigate,
  user,
  onLogout,
  activeAlertCount,
  unreadNotificationCount,
  notifications = [],
  isLiveDatabase = false,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onOpenNotification,
  children,
}: AppShellProps) {
  const isCoordinator = user.role === 'Municipal Coordinator';

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.coordinatorOnly || isCoordinator
  );

  const mobileBottomItems = [
    NAV_ITEMS[0], // Dashboard / Home
    NAV_ITEMS[1], // Map
    NAV_ITEMS[2], // Report
    NAV_ITEMS[3], // Reports
    NAV_ITEMS[4], // AI Check
    NAV_ITEMS[5], // Alerts
  ];

  // Treat risk-detail as nested inside dashboard navigation highlight on desktop/mobile
  const effectiveNavView: AppView =
    activeView === 'risk-detail' ? 'dashboard' : activeView;

  const activeTabIndex = mobileBottomItems.findIndex((item) => item.id === effectiveNavView);

  return (
    <div className="min-h-screen overflow-x-clip text-slate-900 lg:flex">
      {/* Desktop Sidebar (Preserved) */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:bg-gradient-to-b lg:from-slate-950 lg:via-slate-900 lg:to-blue-900">
        <div className="flex h-16 shrink-0 items-center border-b border-white/10 px-5">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight text-white whitespace-nowrap"
          >
            <BrandMark />
            FloodLens
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="flex-1 space-y-1 px-3 py-4">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = effectiveNavView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`group flex w-full min-h-[44px] items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-all duration-200 active:scale-[0.98] whitespace-nowrap ${
                  isActive
                    ? 'bg-white text-blue-800 shadow-sm'
                    : 'text-slate-300 hover:translate-x-1 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-blue-600' : 'text-cyan-300'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </span>
                {item.id === 'alerts' && activeAlertCount > 0 && (
                  <span className="fl-pulse flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1.5 font-mono text-[11px] font-bold text-white tabular-nums">
                    {activeAlertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="w-full rounded-xl p-2 text-left text-xs text-slate-400 transition-colors hover:bg-white/10"
          >
            <p className="font-semibold text-white truncate">{user.name}</p>
            <p className="mt-0.5 truncate">{user.role}</p>
            <p
              className={`mt-0.5 capitalize ${
                user.isDemoSession ? 'text-cyan-300' : 'text-emerald-300'
              }`}
            >
              {user.city} · {user.isDemoSession ? 'Demo Mode' : 'Supabase Live'}
            </p>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="mt-2.5 flex w-full min-h-[40px] items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top App Bar (Mobile-optimized compact header + Desktop bar) */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-white/60 bg-white/75 px-3.5 shadow-xs backdrop-blur-xl sm:gap-4 sm:px-6 lg:h-16 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="flex items-center gap-1.5 font-display text-base font-extrabold tracking-tight text-blue-800 lg:hidden whitespace-nowrap"
            >
              <BrandMark className="h-7 w-7" />
              <span className="max-[400px]:sr-only">FloodLens</span>
            </button>
            <span className="text-slate-300 lg:hidden" aria-hidden="true">
              /
            </span>
            <h1 className="truncate font-display text-sm font-semibold text-slate-900 sm:hidden">
              {MOBILE_VIEW_TITLES[activeView]}
            </h1>
            <h1 className="hidden truncate font-display text-base font-semibold text-slate-900 sm:block lg:text-lg">
              {VIEW_TITLES[activeView]}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <NotificationCenter
              notifications={notifications}
              unreadCount={unreadNotificationCount}
              isLiveDatabase={isLiveDatabase}
              onMarkRead={(id) => onMarkNotificationRead?.(id)}
              onMarkAllRead={() => onMarkAllNotificationsRead?.()}
              onOpenAlertsCenter={() => onNavigate('alerts')}
              onOpenNotification={onOpenNotification}
            />
            {isCoordinator && (
              <button
                type="button"
                onClick={() => onNavigate('sensors')}
                aria-label="Open ESP32 Sensors"
                className={`inline-flex lg:hidden min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeView === 'sensors'
                    ? 'border-blue-200 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Cpu className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Sensors</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              aria-label="Open account profile"
              className={`inline-flex lg:hidden min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border transition-colors ${
                activeView === 'profile'
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <UserCircle2 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-all hover:bg-blue-800 active:scale-[0.98] whitespace-nowrap"
            >
              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Report Waterlogging</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign out"
              className="inline-flex lg:hidden min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Viewport with smooth view transition */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-3.5 py-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-5 lg:px-8 lg:py-7 lg:pb-10">
          <div
            key={activeView}
            className={activeView === 'map' ? 'floodlens-view-enter' : 'floodlens-view-enter fl-views'}
          >
            {children}
          </div>
        </main>
      </div>

      {/* Persistent Mobile App Bottom Tab Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-2 right-2 z-30 mx-auto max-w-xl rounded-3xl border border-white/70 bg-white/90 p-1 shadow-[0_14px_34px_-12px_rgba(12,58,120,0.4)] backdrop-blur-xl lg:hidden"
      >
        <div className="relative grid grid-cols-6">
          {activeTabIndex >= 0 && (
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 w-1/6 rounded-2xl bg-blue-100/80 transition-transform duration-300 ease-spring"
              style={{ transform: `translateX(${activeTabIndex * 100}%)` }}
            />
          )}
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            const isActive = effectiveNavView === item.id;
            const isReport = item.id === 'report';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex min-w-0 flex-col items-center justify-center min-h-[50px] px-0.5 text-[9px] sm:text-[11px] font-medium leading-none transition-all duration-200 active:scale-90 ${
                  isActive ? 'font-semibold text-blue-800' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <span
                  className={`relative flex h-7 w-9 items-center justify-center rounded-full ${
                    isReport
                      ? 'bg-gradient-to-br from-cyan-400 to-blue-700 text-white shadow-[0_6px_14px_-4px_rgba(7,87,194,0.7)]'
                      : ''
                  }`}
                >
                  <Icon className="h-[19px] w-[19px]" aria-hidden="true" />
                  {item.id === 'alerts' && unreadNotificationCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="fl-pulse absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 font-mono text-[9px] font-bold text-white tabular-nums"
                    >
                      {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                    </span>
                  )}
                </span>
                <span className="mt-0.5 truncate max-w-full">{item.shortLabel}</span>
                {item.id === 'alerts' && unreadNotificationCount > 0 && (
                  <span className="sr-only">{unreadNotificationCount} unread notifications</span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
