import { useState, type ReactNode } from 'react';
import type { AppRoute } from '../../types/navigation.ts';
import type { ConversationState } from '../../types/voice.ts';
import {
  BookIcon,
  BrainIcon,
  ChartIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  HistoryIcon,
  HomeIcon,
  LanguagesIcon,
  MenuIcon,
  MicIcon,
  PhoneIcon,
  SettingsIcon,
  SpellCheckIcon,
  TheaterIcon,
  WaveformIcon,
} from '../ui/Icons.tsx';
import { Badge, Button } from '../ui/Primitives.tsx';

interface AppShellProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  isCallActive: boolean;
  callState: ConversationState;
  activeTutorName: string;
  onEndCall: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ route: AppRoute; label: string; icon: typeof HomeIcon; liveBadge?: boolean }> = [
  { route: 'home', label: 'Home', icon: HomeIcon },
  { route: 'live', label: 'Live Companion', icon: MicIcon, liveBadge: true },
  { route: 'roleplay', label: 'Roleplay Studio', icon: TheaterIcon },
  { route: 'bridge', label: 'Native Language Bridge', icon: LanguagesIcon },
  { route: 'grammar', label: 'Grammar Studio', icon: SpellCheckIcon },
  { route: 'vocabulary', label: 'Vocabulary Vault', icon: BookIcon },
  { route: 'pronunciation', label: 'Pronunciation Lab', icon: WaveformIcon },
  { route: 'mistakes', label: 'Mistake Memory', icon: BrainIcon },
  { route: 'analytics', label: 'Progress Analytics', icon: ChartIcon },
  { route: 'history', label: 'Conversation History', icon: HistoryIcon },
  { route: 'settings', label: 'Settings', icon: SettingsIcon },
];

export function AppShell({
  route,
  onNavigate,
  isCallActive,
  callState,
  activeTutorName,
  onEndCall,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (next: AppRoute) => {
    onNavigate(next);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        {/* Brand */}
        <div className="flex items-center justify-between gap-2 px-3 py-4">
          <button
            type="button"
            onClick={() => handleSelect('landing')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-cyan-500 to-violet-500 text-xs font-bold text-white">
              E
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-sm font-semibold tracking-tight text-white">ENE</p>
                <p className="truncate text-[10px] text-slate-400">Think freely. Speak confidently.</p>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:inline-flex"
          >
            {collapsed ? (
              <ChevronRightIcon className="h-4 w-4" />
            ) : (
              <ChevronLeftIcon className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="mt-2 space-y-1 px-2" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleSelect(item.route)}
                title={collapsed ? item.label : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                  active
                    ? 'bg-gradient-to-r from-blue-600/20 to-cyan-500/15 font-medium text-cyan-200 border border-cyan-500/30'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100 border border-transparent'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-cyan-300' : ''}`} />
                {!collapsed && <span className="flex-1 truncate text-left">{item.label}</span>}
                {!collapsed && item.liveBadge && isCallActive && (
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Quick Start Live Call footer */}
      <div className="border-t border-slate-800/80 p-3">
        {!collapsed ? (
          <Button
            size="sm"
            className="w-full"
            onClick={() => handleSelect('live')}
          >
            <PhoneIcon className="h-3.5 w-3.5" />
            {isCallActive ? 'Return to Call' : 'Live Companion'}
          </Button>
        ) : (
          <button
            type="button"
            title="Live Companion"
            onClick={() => handleSelect('live')}
            className="flex w-full items-center justify-center rounded-xl bg-cyan-600 p-2.5 text-white hover:bg-cyan-500"
          >
            <PhoneIcon className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#060913] text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-slate-800/80 bg-[#080d1a] transition-all duration-200 lg:block ${
          collapsed ? 'w-16' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 border-r border-slate-800 bg-[#080d1a]">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <header className="flex items-center justify-between border-b border-slate-800/80 bg-[#080d1a]/90 px-4 py-3 backdrop-blur-sm lg:hidden">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="rounded-lg border border-slate-800 p-2 text-slate-300"
            >
              <MenuIcon className="h-4 w-4" />
            </button>
            <span className="text-sm font-semibold text-white">ENE</span>
          </div>

          <Button size="sm" onClick={() => handleSelect('live')}>
            <PhoneIcon className="h-3.5 w-3.5" />
            {isCallActive ? 'Active Call' : 'Start Call'}
          </Button>
        </header>

        {/* Persistent Active Call Bar when viewing other pages */}
        {isCallActive && route !== 'live' && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-500/30 bg-emerald-950/40 px-5 py-2.5 text-xs">
            <div className="flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="font-medium text-emerald-100">
                Live call active with {activeTutorName}
              </span>
              <Badge tone="emerald">{callState}</Badge>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={() => handleSelect('live')}>
                Return to Call
              </Button>
              <Button variant="danger" size="sm" onClick={onEndCall}>
                End Call
              </Button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
