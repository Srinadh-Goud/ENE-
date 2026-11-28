import { useState, type ReactNode } from 'react';
import type { AppRoute } from '../../types/navigation.ts';
import type { ConversationState } from '../../types/voice.ts';
import {
  BookIcon,
  BrainIcon,
  ChartIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FlaskIcon,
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
import { EneLogo } from '../ui/EneLogo.tsx';
import { Badge, Button } from '../ui/Primitives.tsx';

interface AppShellProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  isCallActive: boolean;
  callState: ConversationState;
  activeTutorName: string;
  onEndCall: () => void;
  authMode: 'guest' | 'authenticated';
  userEmail: string | null;
  onSignOut: () => void;
  onOpenAuth: () => void;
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
  { route: 'research', label: 'HAI Research Lab', icon: FlaskIcon },
  { route: 'settings', label: 'Settings', icon: SettingsIcon },
];

export function AppShell({
  route,
  onNavigate,
  isCallActive,
  callState,
  activeTutorName,
  onEndCall,
  authMode,
  userEmail,
  onSignOut,
  onOpenAuth,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (next: AppRoute) => {
    onNavigate(next);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#FFFFFF]">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#E0DCD5] px-3.5 py-3.5">
          <button
            type="button"
            onClick={() => handleSelect('landing')}
            className="rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007D80]/40"
          >
            {collapsed ? (
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#007D80] font-editorial text-sm font-semibold text-[#F9F7F3]">
                E
              </div>
            ) : (
              <EneLogo size="sm" showFullName />
            )}
          </button>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden rounded-lg p-1.5 text-[#657080] hover:bg-[#F3EFE8] hover:text-[#172335] lg:inline-flex"
          >
            {collapsed ? (
              <ChevronRightIcon className="h-4 w-4" />
            ) : (
              <ChevronLeftIcon className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto px-2.5 pb-2" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleSelect(item.route)}
                title={collapsed ? item.label : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${
                  active
                    ? 'border border-[#B8DFE0] bg-[#E6F3F3] font-medium text-[#005D60]'
                    : 'border border-transparent text-[#657080] hover:bg-[#F5F2EC] hover:text-[#172335]'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#007D80]' : ''}`} />
                {!collapsed && <span className="flex-1 truncate text-left">{item.label}</span>}
                {!collapsed && item.liveBadge && isCallActive && (
                  <span className="h-2 w-2 rounded-full bg-[#15803D] animate-pulse" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-2 border-t border-[#E0DCD5] p-3">
        {!collapsed ? (
          <>
            <Button size="sm" className="w-full" onClick={() => handleSelect('live')}>
              <PhoneIcon className="h-3.5 w-3.5" />
              {isCallActive ? 'Return to Call' : 'Start Conversation'}
            </Button>
            {authMode === 'authenticated' ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E0DCD5] bg-[#F9F7F3] px-2.5 py-2 text-[11px]">
                <span className="truncate font-medium text-[#172335]" title={userEmail ?? 'Signed in'}>
                  {userEmail ?? 'Signed in'}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="shrink-0 font-semibold text-[#007D80] hover:underline"
                >
                  Log out
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[#F2D59F] bg-[#FEF8EC] px-2.5 py-2 text-[11px]">
                <span className="font-medium text-[#94580A]">Guest Mode</span>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="shrink-0 font-semibold text-[#007D80] hover:underline"
                >
                  Sign In
                </button>
              </div>
            )}
          </>
        ) : (
          <button
            type="button"
            title="Live Companion"
            onClick={() => handleSelect('live')}
            className="flex w-full items-center justify-center rounded-xl bg-[#007D80] p-2.5 text-white hover:bg-[#006669]"
          >
            <PhoneIcon className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-[#F9F7F3] text-[#172335]">
      <aside
        className={`hidden shrink-0 border-r border-[#E0DCD5] bg-[#FFFFFF] transition-all duration-200 lg:block ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        <div className="sticky top-0 h-dvh">{sidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#172335]/35"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-dvh w-72 max-w-[85vw] border-r border-[#E0DCD5] bg-[#FFFFFF]">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-2 border-b border-[#E0DCD5] bg-[#FFFFFF] px-4 py-2.5 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="shrink-0 rounded-lg border border-[#E0DCD5] p-2 text-[#172335]"
            >
              <MenuIcon className="h-4 w-4" />
            </button>
            <EneLogo size="sm" />
          </div>

          <Button size="sm" onClick={() => handleSelect('live')}>
            <PhoneIcon className="h-3.5 w-3.5" />
            {isCallActive ? 'Active Call' : 'Start Call'}
          </Button>
        </header>

        {authMode === 'guest' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2D59F] bg-[#FEF8EC] px-4 py-2 text-xs text-[#94580A] sm:px-6">
            <span className="min-w-0">
              <strong>Guest Mode:</strong> Voice & camera preview work normally, but guest history
              is stored only in this browser and session limits apply.
            </span>
            <Button size="sm" onClick={onOpenAuth}>
              Create Account to Save Progress
            </Button>
          </div>
        )}

        {isCallActive && route !== 'live' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#BBE5CE] bg-[#ECF8F1] px-4 py-2 text-xs sm:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#15803D] animate-pulse" />
              <span className="truncate font-medium text-[#172335]">
                Live conversation active with {activeTutorName}
              </span>
              <Badge tone="emerald">{callState}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => handleSelect('live')}>
                Return to Call
              </Button>
              <Button variant="danger" size="sm" onClick={onEndCall}>
                End Call
              </Button>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 py-4 sm:px-6 sm:py-5">
          {children}
        </main>
      </div>
    </div>
  );
}
