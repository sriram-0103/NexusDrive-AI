
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  Search,
  LoaderCircle,
  AlertTriangle,
} from 'lucide-react';

import { MODULES } from '../../data/demoData';
import { nexusApi } from '../../services/apiClient';
import { useNexusStore } from '../../store/useNexusStore';


interface CommandItem {
  id: string;
  group: 'Modules' | 'Workspace' | 'Security & Data';
  label: string;
  meta: string;
  action: () => void | Promise<void>;
}


// ==========================================
// SECURE COMMAND HELPERS
// ==========================================

function getCommandError(error: unknown): string {

  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }

  return 'The requested command could not be completed.';
}


async function lockVaultSafely(): Promise<void> {

  const state = useNexusStore.getState();

  if (state.vaultBusy) {
    throw new Error(
      'Another vault operation is in progress.'
    );
  }

  const success =
    await state.lockVaultSession();

  if (!success) {

    throw new Error(
      useNexusStore.getState().vaultError ||
      'Vault locking could not be confirmed.'
    );
  }
}


async function returnToBootSafely(): Promise<void> {

  const state = useNexusStore.getState();

  if (state.vaultBusy) {

    throw new Error(
      'Wait for the current authentication operation to finish.'
    );
  }

  // Close any active live session before
  // leaving the current workspace.

  if (
    nexusApi.hasSession() ||
    (
      state.dataMode === 'live' &&
      state.vault.status === 'unlocked'
    )
  ) {

    await lockVaultSafely();
  }

  useNexusStore.getState().returnToBoot();

  if (useNexusStore.getState().booted) {

    throw new Error(
      useNexusStore.getState().vaultError ||
      'Could not return to the initialization screen.'
    );
  }
}


// ==========================================
// COMMAND PALETTE
// ==========================================

export function CommandPalette() {

  const open = useNexusStore(
    (s) => s.commandPaletteOpen
  );

  const setOpen = useNexusStore(
    (s) => s.setCommandPaletteOpen
  );

  const setActiveModule = useNexusStore(
    (s) => s.setActiveModule
  );

  const toggleFocusMode = useNexusStore(
    (s) => s.toggleFocusMode
  );

  const togglePrivacyMode = useNexusStore(
    (s) => s.togglePrivacyMode
  );

  const toggleResearchMode = useNexusStore(
    (s) => s.toggleResearchMode
  );

  const toggleTerminal = useNexusStore(
    (s) => s.toggleTerminal
  );

  const toggleSound = useNexusStore(
    (s) => s.toggleSound
  );

  const toggleReducedMotion = useNexusStore(
    (s) => s.toggleReducedMotion
  );

  const resetLayout = useNexusStore(
    (s) => s.resetLayout
  );

  const focusMode = useNexusStore(
    (s) => s.focusMode
  );

  const privacyMode = useNexusStore(
    (s) => s.privacyMode
  );

  const researchMode = useNexusStore(
    (s) => s.researchMode
  );

  const terminalOpen = useNexusStore(
    (s) => s.terminalOpen
  );

  const soundEnabled = useNexusStore(
    (s) => s.soundEnabled
  );

  const reducedMotion = useNexusStore(
    (s) => s.reducedMotion
  );

  const dataMode = useNexusStore(
    (s) => s.dataMode
  );

  const vaultBusy = useNexusStore(
    (s) => s.vaultBusy
  );


  const [query, setQuery] = useState('');

  const [selectedIndex, setSelectedIndex] =
    useState(0);

  const [executing, setExecuting] =
    useState(false);

  const [commandError, setCommandError] =
    useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  const executingRef = useRef(false);


  // ======================================
  // COMMAND DEFINITIONS
  // ======================================

  const commands = useMemo<CommandItem[]>(() => {

    const moduleItems: CommandItem[] =
      MODULES.map((m) => ({

        id: `mod-${m.id}`,
        group: 'Modules',
        label: `${m.code} - ${m.name}`,
        meta: m.subtitle,

        action: () =>
          setActiveModule(m.id),
      }));


    const workspaceItems: CommandItem[] = [

      {
        id: 'ws-focus',
        group: 'Workspace',

        label: focusMode
          ? 'Disable Focus Mode'
          : 'Enable Focus Mode',

        meta: 'Collapse sidebars for distraction-free operation',

        action: toggleFocusMode,
      },

      {
        id: 'ws-privacy',
        group: 'Workspace',

        label: privacyMode
          ? 'Disable Privacy Mode'
          : 'Enable Privacy Mode',

        meta: 'Toggle frontend privacy masking preferences',

        action: togglePrivacyMode,
      },

      {
        id: 'ws-research',
        group: 'Workspace',

        label: researchMode
          ? 'Disable Research Mode'
          : 'Enable Research Mode',

        meta: 'Display available research and verification diagnostics',

        action: toggleResearchMode,
      },

      {
        id: 'ws-terminal',
        group: 'Workspace',

        label: terminalOpen
          ? 'Close Developer Terminal'
          : 'Open Developer Terminal',

        meta: 'Inspect available API requests and system events',

        action: toggleTerminal,
      },

      {
        id: 'ws-fullscreen',
        group: 'Workspace',

        label: 'Toggle Fullscreen Mode',

        meta: 'Expand workstation to full viewport',

        action: async () => {

          if (document.fullscreenElement) {

            await document.exitFullscreen();

          } else if (
            document.documentElement.requestFullscreen
          ) {

            await document.documentElement.requestFullscreen();

          } else {

            throw new Error(
              'Fullscreen mode is unavailable.'
            );
          }
        },
      },

      {
        id: 'ws-sound',
        group: 'Workspace',

        label: soundEnabled
          ? 'Mute Mechanical Sound Effects'
          : 'Enable Mechanical Sound Effects',

        meta: 'Subtle procedural audio feedback',

        action: toggleSound,
      },

      {
        id: 'ws-motion',
        group: 'Workspace',

        label: reducedMotion
          ? 'Enable Standard Transitions'
          : 'Enable Reduced Motion',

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


    // ====================================
    // SECURITY COMMANDS
    // ====================================

    const securityItems: CommandItem[] = [

      {
        id: 'sec-lock',
        group: 'Security & Data',

        label: dataMode === 'live'
          ? 'Lock Encrypted Vault'
          : 'Lock Demonstration Vault',

        meta: dataMode === 'live'
          ? 'Request backend locking and revoke session access'
          : 'Close the simulated vault session',

        action: async () => {

          await lockVaultSafely();

          setActiveModule('encrypted-vault');
        },
      },

      {
        id: 'sec-mode',
        group: 'Security & Data',

        label: dataMode === 'simulated'
          ? 'Choose Live FastAPI Mode at Boot'
          : 'Choose Simulated Mode at Boot',

        meta:
          'Close any active live session and select a mode on the initialization screen',

        // Never switch directly into live mode
        // from the command palette.

        action: returnToBootSafely,
      },

      {
        id: 'sec-boot',
        group: 'Security & Data',

        label: 'Re-open Hardware Initialization Sequence',

        meta: 'Close any active live session and return to boot',

        action: returnToBootSafely,
      },
    ];


    return [
      ...moduleItems,
      ...workspaceItems,
      ...securityItems,
    ];

  }, [
    dataMode,
    focusMode,
    privacyMode,
    reducedMotion,
    researchMode,
    resetLayout,
    setActiveModule,
    soundEnabled,
    terminalOpen,
    toggleFocusMode,
    togglePrivacyMode,
    toggleReducedMotion,
    toggleResearchMode,
    toggleSound,
    toggleTerminal,
  ]);


  // ======================================
  // SEARCH AND NAVIGATION
  // ======================================

  const filtered = useMemo(() => {

    const q = query.trim().toLowerCase();

    if (!q) return commands;

    return commands.filter(
      (command) =>
        command.label.toLowerCase().includes(q) ||
        command.meta.toLowerCase().includes(q) ||
        command.group.toLowerCase().includes(q)
    );

  }, [commands, query]);


  const closePalette = () => {

    if (executingRef.current) return;

    setOpen(false);
  };


  useEffect(() => {

    if (!open) return;

    setQuery('');
    setSelectedIndex(0);
    setCommandError(null);

    inputRef.current?.focus();

    const onWindowKeyDown = (
      e: KeyboardEvent
    ) => {

      if (e.key === 'Escape') {

        e.preventDefault();

        if (!executingRef.current) {
          setOpen(false);
        }
      }
    };

    window.addEventListener(
      'keydown',
      onWindowKeyDown
    );

    return () => {

      window.removeEventListener(
        'keydown',
        onWindowKeyDown
      );
    };

  }, [open, setOpen]);


  useEffect(() => {

    setSelectedIndex(0);

  }, [query]);


  useEffect(() => {

    setSelectedIndex((index) =>
      Math.max(
        0,
        Math.min(
          index,
          filtered.length - 1
        )
      )
    );

  }, [filtered.length]);


  // ======================================
  // SAFE COMMAND EXECUTION
  // ======================================

  const execute = async (item: CommandItem) => {

    if (executingRef.current) return;

    if (
      item.group === 'Security & Data' &&
      useNexusStore.getState().vaultBusy
    ) {

      setCommandError(
        'Another vault operation is in progress.'
      );

      return;
    }

    executingRef.current = true;

    setExecuting(true);
    setCommandError(null);

    try {

      await item.action();

      // Close only after successful execution.

      setOpen(false);

    } catch (error) {

      // Keep the palette open when a command fails.

      setCommandError(
        getCommandError(error)
      );

    } finally {

      executingRef.current = false;

      setExecuting(false);
    }
  };


  if (!open) return null;


  // ======================================
  // OBSIDIAN COMMAND INTERFACE
  // ======================================

  return (

    <div
      className="fixed inset-0 z-50 bg-[#090A0B]/85 flex items-start justify-center pt-[12vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      aria-busy={executing}
      onClick={closePalette}
    >

      <div
        className="w-full max-w-xl bg-[#101112] border border-[#383831]"
        onClick={(e) => e.stopPropagation()}
      >

        {/* SEARCH INPUT */}

        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#383831]">

          {executing ? (

            <LoaderCircle
              className="w-4 h-4 text-[#D0BA90] shrink-0 animate-spin"
              aria-hidden="true"
            />

          ) : (

            <Search
              className="w-4 h-4 text-[#D0BA90] shrink-0"
              aria-hidden="true"
            />

          )}

          <label
            htmlFor="command-palette-input"
            className="sr-only"
          >

            Search modules and commands

          </label>

          <input
            ref={inputRef}
            id="command-palette-input"
            type="text"
            value={query}
            disabled={executing}
            onChange={(e) => {

              setQuery(e.target.value);
              setCommandError(null);

            }}
            onKeyDown={(e) => {

              if (e.key === 'Escape') {

                e.preventDefault();

                closePalette();

              } else if (e.key === 'ArrowDown') {

                e.preventDefault();

                setSelectedIndex((index) =>
                  Math.max(
                    0,
                    Math.min(
                      filtered.length - 1,
                      index + 1
                    )
                  )
                );

              } else if (e.key === 'ArrowUp') {

                e.preventDefault();

                setSelectedIndex((index) =>
                  Math.max(0, index - 1)
                );

              } else if (
                e.key === 'Enter' &&
                filtered[selectedIndex]
              ) {

                e.preventDefault();

                void execute(
                  filtered[selectedIndex]
                );
              }
            }}
            placeholder="Jump to module or run system command..."
            className="w-full bg-transparent text-sm text-[#E4E1D9] placeholder:text-[#969891] focus:outline-none disabled:opacity-50"
          />

          <button
            type="button"
            disabled={executing}
            onClick={closePalette}
            className="text-[11px] font-mono text-[#969891] hover:text-[#E4E1D9] px-1.5 py-0.5 border border-[#383831] disabled:opacity-50"
          >

            ESC

          </button>

        </div>


        {/* ERROR MESSAGE */}

        {commandError && (

          <div
            role="alert"
            className="flex items-start gap-2 border-b border-[#B85B40]/40 bg-[#191B1C] px-4 py-3 text-xs text-[#B85B40]"
          >

            <AlertTriangle className="w-4 h-4 shrink-0" />

            <span>{commandError}</span>

          </div>

        )}


        {/* EXECUTION STATUS */}

        {executing && (

          <div
            role="status"
            className="px-4 py-2 border-b border-[#383831] text-xs font-mono text-[#D0BA90]"
          >

            Executing command...

          </div>

        )}


        {/* COMMAND RESULTS */}

        <div className="max-h-80 overflow-y-auto divide-y divide-[#383831]/60">

          {filtered.length === 0 ? (

            <div className="px-4 py-8 text-center text-xs text-[#969891]">

              No matching commands found.

            </div>

          ) : (

            filtered.map((item, idx) => {

              const disabled =
                executing ||
                (
                  item.group === 'Security & Data' &&
                  vaultBusy
                );

              return (

                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => void execute(item)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-4 transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                    idx === selectedIndex
                      ? 'bg-[#191B1C]'
                      : 'hover:bg-[#191B1C]/60'
                  }`}
                >

                  <div className="min-w-0">

                    <div
                      className={`text-xs font-medium ${
                        idx === selectedIndex
                          ? 'text-[#D0BA90]'
                          : 'text-[#E4E1D9]'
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
              );
            })
          )}

        </div>


        {/* FOOTER */}

        <div className="px-4 py-2 border-t border-[#383831] bg-[#090A0B] flex items-center justify-between text-[11px] font-mono text-[#969891]">

          <span>

            Arrow keys to navigate - Enter to execute

          </span>

          <span>

            Ctrl+K

          </span>

        </div>

      </div>

    </div>
  );
}
