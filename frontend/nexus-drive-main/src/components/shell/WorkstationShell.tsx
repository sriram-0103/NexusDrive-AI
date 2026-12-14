import { useEffect, useState, type ReactNode } from 'react';
import {
  Command,
  Eye,
  EyeOff,
  FlaskConical,
  Maximize2,
  Menu,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Terminal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { MODULES } from '../../data/demoData';
import { useNexusStore } from '../../store/useNexusStore';
import { CommandPalette } from './CommandPalette';
import { DeveloperTerminal } from './DeveloperTerminal';

interface WorkstationShellProps {
  children: ReactNode;
}

export function WorkstationShell({ children }: WorkstationShellProps) {
  const activeModule = useNexusStore((s) => s.activeModule);
  const setActiveModule = useNexusStore((s) => s.setActiveModule);
  const dataMode = useNexusStore((s) => s.dataMode);
  const focusMode = useNexusStore((s) => s.focusMode);
  const privacyMode = useNexusStore((s) => s.privacyMode);
  const researchMode = useNexusStore((s) => s.researchMode);
  const terminalOpen = useNexusStore((s) => s.terminalOpen);
  const soundEnabled = useNexusStore((s) => s.soundEnabled);
  const reducedMotion = useNexusStore((s) => s.reducedMotion);
  const sidebarCollapsed = useNexusStore((s) => s.sidebarCollapsed);
  const vaultStatus = useNexusStore((s) => s.vault.status);
  const deviceState = useNexusStore((s) => s.device.state);

  const setCommandPaletteOpen = useNexusStore((s) => s.setCommandPaletteOpen);
  const toggleFocusMode = useNexusStore((s) => s.toggleFocusMode);
  const togglePrivacyMode = useNexusStore((s) => s.togglePrivacyMode);
  const toggleResearchMode = useNexusStore((s) => s.toggleResearchMode);
  const toggleTerminal = useNexusStore((s) => s.toggleTerminal);
  const toggleSound = useNexusStore((s) => s.toggleSound);
  const toggleSidebar = useNexusStore((s) => s.toggleSidebar);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const currentModule = MODULES.find((m) => m.id === activeModule) ?? MODULES[0];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(true);
      }
    };
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [setCommandPaletteOpen]);

  const handleFullscreenToggle = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  return (
    <div
      className={`h-screen w-screen overflow-hidden flex flex-col bg-[#090A0B] text-[#E4E1D9] ${
        reducedMotion ? 'reduced-motion' : ''
      }`}
      data-testid="workstation-shell"
      data-active-module={activeModule}
    >
      {/* Top Workstation Header */}
      <header className="h-12 border-b border-[#383831] bg-[#101112] px-4 flex items-center justify-between gap-4 shrink-0">
        {/* Zone 1: Brand Wordmark & Mobile Drawer Toggle */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label="Toggle module navigation"
            className="lg:hidden p-1.5 border border-[#383831] text-[#E4E1D9] hover:border-[#D0BA90]"
          >
            {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveModule('cognitive-core')}
            className="font-display text-xs sm:text-sm font-semibold tracking-[0.1em] sm:tracking-[0.16em] text-[#E4E1D9] hover:text-[#D0BA90] transition-colors truncate"
          >
            NEXUSDRIVE / OBSIDIAN
          </button>
        </div>

        {/* Zone 2: Quiet Unboxed Active Context */}
        <div className="hidden md:flex items-center gap-2.5 text-xs text-[#969891] font-mono truncate">
          <span className="text-[#D0BA90] tabular-nums">{currentModule.code}</span>
          <span className="text-[#E4E1D9]">{currentModule.name}</span>
          <span aria-hidden="true">·</span>
          <span>{dataMode === 'simulated' ? 'Simulated Demo' : 'Live FastAPI'}</span>
          <span aria-hidden="true">·</span>
          <span>Vault {vaultStatus === 'unlocked' ? 'Unlocked' : 'Locked'}</span>
          <span aria-hidden="true">·</span>
          <span>Device {deviceState}</span>
        </div>

        {/* Zone 3: Compact Workstation Utility Controls + Primary Command Palette */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={togglePrivacyMode}
            aria-pressed={privacyMode}
            aria-label="Toggle Privacy Mode"
            title="Privacy Mode"
            className={`hidden sm:inline-flex px-2 py-1.5 text-xs border transition-colors items-center gap-1.5 whitespace-nowrap ${
              privacyMode
                ? 'border-[#D0BA90] bg-[#191B1C] text-[#D0BA90]'
                : 'border-[#383831] bg-[#090A0B] text-[#969891] hover:text-[#E4E1D9]'
            }`}
          >
            {privacyMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span className="hidden xl:inline">Privacy</span>
          </button>

          <button
            type="button"
            onClick={toggleResearchMode}
            aria-pressed={researchMode}
            aria-label="Toggle Research Mode"
            title="Research Mode"
            className={`hidden sm:inline-flex px-2 py-1.5 text-xs border transition-colors items-center gap-1.5 whitespace-nowrap ${
              researchMode
                ? 'border-[#D0BA90] bg-[#191B1C] text-[#D0BA90]'
                : 'border-[#383831] bg-[#090A0B] text-[#969891] hover:text-[#E4E1D9]'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Research</span>
          </button>

          <button
            type="button"
            onClick={toggleFocusMode}
            aria-pressed={focusMode}
            aria-label="Toggle Focus Mode"
            title="Focus Mode"
            className={`hidden sm:inline-flex px-2 py-1.5 text-xs border transition-colors items-center gap-1.5 whitespace-nowrap ${
              focusMode
                ? 'border-[#D0BA90] bg-[#191B1C] text-[#D0BA90]'
                : 'border-[#383831] bg-[#090A0B] text-[#969891] hover:text-[#E4E1D9]'
            }`}
          >
            {focusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden 2xl:inline">Focus</span>
          </button>

          <button
            type="button"
            onClick={toggleTerminal}
            aria-pressed={terminalOpen}
            aria-label="Toggle Developer Terminal"
            title="Developer Terminal"
            className={`hidden sm:inline-flex p-1.5 border transition-colors ${
              terminalOpen
                ? 'border-[#D0BA90] bg-[#191B1C] text-[#D0BA90]'
                : 'border-[#383831] bg-[#090A0B] text-[#969891] hover:text-[#E4E1D9]'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            title={soundEnabled ? 'Sound On' : 'Sound Off'}
            className="hidden md:inline-flex p-1.5 border border-[#383831] bg-[#090A0B] text-[#969891] hover:text-[#E4E1D9] transition-colors"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-[#D0BA90]" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={handleFullscreenToggle}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            title="Fullscreen"
            className="hidden md:inline-flex p-1.5 border border-[#383831] bg-[#090A0B] text-[#969891] hover:text-[#E4E1D9] transition-colors"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setCommandPaletteOpen(true)}
            aria-label="Open Command Palette"
            className="px-2.5 py-1.5 border border-[#D0BA90]/60 bg-[#191B1C] text-xs font-mono text-[#E4E1D9] hover:border-[#D0BA90] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Command className="w-3.5 h-3.5 text-[#D0BA90]" aria-hidden="true" />
            <span>Ctrl+K</span>
          </button>
        </div>
      </header>

      {/* Active Mode Hairline Strip (only when Privacy or Research mode is active) */}
      {(privacyMode || researchMode) && (
        <div className="px-4 py-1 border-b border-[#383831] bg-[#191B1C] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <div className="flex items-center gap-3 text-[#D0BA90]">
            {privacyMode && (
              <span>Privacy Mode active — sensitive memory content and identifiers masked</span>
            )}
            {privacyMode && researchMode && <span aria-hidden="true">/</span>}
            {researchMode && (
              <span>Research Mode active — verification telemetry and semantic weights exposed</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {privacyMode && (
              <button
                type="button"
                onClick={togglePrivacyMode}
                className="text-[#969891] hover:text-[#E4E1D9] underline"
              >
                Exit Privacy
              </button>
            )}
            {researchMode && (
              <button
                type="button"
                onClick={toggleResearchMode}
                className="text-[#969891] hover:text-[#E4E1D9] underline"
              >
                Exit Research
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Desktop Navigation Rail */}
        {!focusMode && (
          <aside
            aria-label="System Modules"
            className={`hidden lg:flex flex-col border-r border-[#383831] bg-[#101112] shrink-0 transition-[width] duration-150 ${
              sidebarCollapsed ? 'w-16' : 'w-60'
            }`}
          >
            <div className="px-3 py-2.5 border-b border-[#383831] flex items-center justify-between">
              {!sidebarCollapsed && (
                <span className="text-[11px] font-mono text-[#969891]">Modules 01–10</span>
              )}
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className="p-1 text-[#969891] hover:text-[#E4E1D9] ml-auto"
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="w-3.5 h-3.5" />
                ) : (
                  <PanelLeftClose className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto py-1.5" aria-label="Primary modules">
              {MODULES.map((mod) => {
                const isActive = mod.id === activeModule;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => setActiveModule(mod.id)}
                    aria-current={isActive ? 'page' : undefined}
                    title={`${mod.code} ${mod.name}`}
                    className={`w-full text-left px-3 py-2.5 flex items-center gap-3 transition-colors border-b border-[#383831]/30 ${
                      isActive
                        ? 'bg-[#191B1C] text-[#D0BA90]'
                        : 'text-[#969891] hover:bg-[#191B1C]/50 hover:text-[#E4E1D9]'
                    }`}
                  >
                    <span
                      className={`text-[11px] font-mono tabular-nums shrink-0 ${
                        isActive ? 'text-[#D0BA90]' : 'text-[#969891]'
                      }`}
                    >
                      {mod.code}
                    </span>
                    {!sidebarCollapsed && (
                      <span className="text-xs font-medium truncate">{mod.name}</span>
                    )}
                  </button>
                );
              })}
            </nav>

            {!sidebarCollapsed && (
              <div className="p-3 border-t border-[#383831] text-[11px] font-mono text-[#969891] space-y-1">
                <div className="text-[#E4E1D9]">Personal Intelligence</div>
                <div>The intelligence changes.</div>
                <div className="text-[#D0BA90]">The identity remains.</div>
              </div>
            )}
          </aside>
        )}

        {/* Mobile Navigation Drawer */}
        {mobileNavOpen && (
          <div className="lg:hidden fixed inset-0 z-40 bg-[#090A0B]/85 flex">
            <nav
              aria-label="Mobile modules"
              className="w-72 max-w-[85vw] bg-[#101112] border-r border-[#383831] flex flex-col h-full"
            >
              <div className="px-4 py-3 border-b border-[#383831] flex items-center justify-between">
                <span className="font-display text-xs tracking-[0.14em] text-[#E4E1D9]">
                  MODULES 01–10
                </span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1 text-[#969891] hover:text-[#E4E1D9]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                {MODULES.map((mod) => {
                  const isActive = mod.id === activeModule;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => {
                        setActiveModule(mod.id);
                        setMobileNavOpen(false);
                      }}
                      className={`w-full text-left px-4 py-3 flex items-center gap-3 border-b border-[#383831]/40 ${
                        isActive ? 'bg-[#191B1C] text-[#D0BA90]' : 'text-[#E4E1D9]'
                      }`}
                    >
                      <span className="text-xs font-mono tabular-nums text-[#969891]">
                        {mod.code}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-medium">{mod.name}</div>
                        <div className="text-[11px] text-[#969891] truncate">{mod.subtitle}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </nav>
            <button
              type="button"
              aria-label="Close overlay"
              className="flex-1"
              onClick={() => setMobileNavOpen(false)}
            />
          </div>
        )}

        {/* Active Module Viewport + Bottom Developer Terminal */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <main className="flex-1 min-h-0 overflow-y-auto bg-[#090A0B]">{children}</main>
          <DeveloperTerminal />
        </div>
      </div>

      <CommandPalette />
    </div>
  );
}
