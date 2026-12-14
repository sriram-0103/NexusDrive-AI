import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { MODULES } from '../../data/demoData';
import { useNexusStore } from '../../store/useNexusStore';

interface CommandItem {
  id: string;
  group: 'Modules' | 'Workspace' | 'Security & Data';
  label: string;
  meta: string;
  action: () => void;
}

export function CommandPalette() {
  const open = useNexusStore((s) => s.commandPaletteOpen);
  const setOpen = useNexusStore((s) => s.setCommandPaletteOpen);
  const setActiveModule = useNexusStore((s) => s.setActiveModule);
  const toggleFocusMode = useNexusStore((s) => s.toggleFocusMode);
  const togglePrivacyMode = useNexusStore((s) => s.togglePrivacyMode);
  const toggleResearchMode = useNexusStore((s) => s.toggleResearchMode);
  const toggleTerminal = useNexusStore((s) => s.toggleTerminal);
  const toggleSound = useNexusStore((s) => s.toggleSound);
  const toggleReducedMotion = useNexusStore((s) => s.toggleReducedMotion);
  const resetLayout = useNexusStore((s) => s.resetLayout);
  const lockVaultSession = useNexusStore((s) => s.lockVaultSession);
  const setDataMode = useNexusStore((s) => s.setDataMode);
  const returnToBoot = useNexusStore((s) => s.returnToBoot);

  const focusMode = useNexusStore((s) => s.focusMode);
  const privacyMode = useNexusStore((s) => s.privacyMode);
  const researchMode = useNexusStore((s) => s.researchMode);
  const terminalOpen = useNexusStore((s) => s.terminalOpen);
  const soundEnabled = useNexusStore((s) => s.soundEnabled);
  const reducedMotion = useNexusStore((s) => s.reducedMotion);
  const dataMode = useNexusStore((s) => s.dataMode);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const commands = useMemo<CommandItem[]>(() => {
    const moduleItems: CommandItem[] = MODULES.map((m) => ({
      id: `mod-${m.id}`,
      group: 'Modules',
      label: `${m.code} — ${m.name}`,
      meta: m.subtitle,
      action: () => setActiveModule(m.id),
    }));

    const workspaceItems: CommandItem[] = [
      {
        id: 'ws-focus',
        group: 'Workspace',
        label: focusMode ? 'Disable Focus Mode' : 'Enable Focus Mode',
        meta: 'Collapse sidebars for distraction-free operation',
        action: toggleFocusMode,
      },
      {
        id: 'ws-privacy',
        group: 'Workspace',
        label: privacyMode ? 'Disable Privacy Mode' : 'Enable Privacy Mode',
        meta: 'Mask sensitive memory records and vault identifiers',
        action: togglePrivacyMode,
      },
      {
        id: 'ws-research',
        group: 'Workspace',
        label: researchMode ? 'Disable Research Mode' : 'Enable Research Mode',
        meta: 'Expose semantic scores, packet metadata, and verification diagnostics',
        action: toggleResearchMode,
      },
      {
        id: 'ws-terminal',
        group: 'Workspace',
        label: terminalOpen ? 'Close Developer Terminal' : 'Open Developer Terminal',
        meta: 'Inspect FastAPI requests, WebSocket stream, and run commands',
        action: toggleTerminal,
      },
      {
        id: 'ws-fullscreen',
        group: 'Workspace',
        label: 'Toggle Fullscreen Mode',
        meta: 'Expand workstation to full viewport',
        action: () => {
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          } else {
            document.documentElement.requestFullscreen?.().catch(() => {});
          }
        },
      },
      {
        id: 'ws-sound',
        group: 'Workspace',
        label: soundEnabled ? 'Mute Mechanical Sound Effects' : 'Enable Mechanical Sound Effects',
        meta: 'Subtle procedural audio feedback',
        action: toggleSound,
      },
      {
        id: 'ws-motion',
        group: 'Workspace',
        label: reducedMotion ? 'Enable Standard Transitions' : 'Enable Reduced Motion',
        meta: 'Accessibility motion preference',
        action: toggleReducedMotion,
      },
      {
        id: 'ws-reset-layout',
        group: 'Workspace',
        label: 'Reset Workspace Panel Layout',
        meta: 'Restore default panel coordinates and dimensions',
        action: resetLayout,
      },
    ];

    const securityItems: CommandItem[] = [
      {
        id: 'sec-lock',
        group: 'Security & Data',
        label: 'Lock Encrypted Vault Immediately',
        meta: 'Revoke active session token and engage vault lock',
        action: lockVaultSession,
      },
      {
        id: 'sec-mode',
        group: 'Security & Data',
        label:
          dataMode === 'simulated'
            ? 'Switch to Live FastAPI Backend Mode'
            : 'Switch to Simulated Demonstration Mode',
        meta: 'Toggle between live local hardware backend and demonstration dataset',
        action: () => setDataMode(dataMode === 'simulated' ? 'live' : 'simulated'),
      },
      {
        id: 'sec-boot',
        group: 'Security & Data',
        label: 'Re-open Hardware Initialization Sequence',
        meta: 'Run device detection and backend diagnostics screen',
        action: returnToBoot,
      },
    ];

    return [...moduleItems, ...workspaceItems, ...securityItems];
  }, [
    dataMode,
    focusMode,
    lockVaultSession,
    privacyMode,
    reducedMotion,
    researchMode,
    resetLayout,
    returnToBoot,
    setActiveModule,
    setDataMode,
    soundEnabled,
    terminalOpen,
    toggleFocusMode,
    togglePrivacyMode,
    toggleReducedMotion,
    toggleResearchMode,
    toggleSound,
    toggleTerminal,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.meta.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q)
    );
  }, [commands, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    inputRef.current?.focus();

    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [open, setOpen]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const execute = (item: CommandItem) => {
    item.action();
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#090A0B]/85 flex items-start justify-center pt-[12vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl bg-[#101112] border border-[#383831]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#383831]">
          <Search className="w-4 h-4 text-[#D0BA90] shrink-0" aria-hidden="true" />
          <label htmlFor="command-palette-input" className="sr-only">
            Search modules and commands
          </label>
          <input
            ref={inputRef}
            id="command-palette-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setOpen(false);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIndex((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && filtered[selectedIndex]) {
                e.preventDefault();
                execute(filtered[selectedIndex]);
              }
            }}
            placeholder="Jump to module, toggle mode, or run system command..."
            className="w-full bg-transparent text-sm text-[#E4E1D9] placeholder:text-[#969891] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-[11px] font-mono text-[#969891] hover:text-[#E4E1D9] px-1.5 py-0.5 border border-[#383831]"
          >
            ESC
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-[#383831]/60">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#969891]">
              No matching commands found.
            </div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => execute(item)}
                onMouseEnter={() => setSelectedIndex(idx)}
                className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-4 transition-colors ${
                  idx === selectedIndex ? 'bg-[#191B1C]' : 'hover:bg-[#191B1C]/60'
                }`}
              >
                <div className="min-w-0">
                  <div
                    className={`text-xs font-medium ${
                      idx === selectedIndex ? 'text-[#D0BA90]' : 'text-[#E4E1D9]'
                    }`}
                  >
                    {item.label}
                  </div>
                  <div className="text-[11px] text-[#969891] truncate mt-0.5">
                    {item.meta}
                  </div>
                </div>
                <span className="text-[10px] font-mono text-[#969891] shrink-0">
                  {item.group}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="px-4 py-2 border-t border-[#383831] bg-[#090A0B] flex items-center justify-between text-[11px] font-mono text-[#969891]">
          <span>Arrow keys to navigate · Enter to execute</span>
          <span>Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
