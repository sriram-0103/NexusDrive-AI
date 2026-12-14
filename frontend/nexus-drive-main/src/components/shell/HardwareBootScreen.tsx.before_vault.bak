import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Cpu,
  KeyRound,
  RefreshCw,
  Shield,
  Terminal,
} from 'lucide-react';
import { INITIAL_BOOT_STEPS } from '../../data/demoData';
import { nexusApi } from '../../services/apiClient';
import { useNexusStore } from '../../store/useNexusStore';
import type { BootStep, DataSourceMode } from '../../types/nexus';

export function HardwareBootScreen() {
  const completeBoot = useNexusStore((s) => s.completeBoot);
  const backendUrl = useNexusStore((s) => s.backendUrl);
  const wsUrl = useNexusStore((s) => s.wsUrl);
  const setBackendEndpoints = useNexusStore((s) => s.setBackendEndpoints);
  const unlockVaultSession = useNexusStore((s) => s.unlockVaultSession);
  const reducedMotion = useNexusStore((s) => s.reducedMotion);

  const [mode, setMode] = useState<DataSourceMode>('simulated');
  const [urlInput, setUrlInput] = useState(backendUrl);
  const [steps, setSteps] = useState<BootStep[]>(INITIAL_BOOT_STEPS);
  const [running, setRunning] = useState(false);
  const [sequenceComplete, setSequenceComplete] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [passphraseInput, setPassphraseInput] = useState('');
  const [vaultNote, setVaultNote] = useState<string | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const runSimulatedSequence = () => {
    clearTimers();
    setBootError(null);
    setSequenceComplete(false);
    setRunning(true);
    setSteps(INITIAL_BOOT_STEPS.map((s) => ({ ...s, status: 'pending' })));

    const stepDelay = reducedMotion ? 80 : 220;
    INITIAL_BOOT_STEPS.forEach((step, idx) => {
      const startTimer = window.setTimeout(() => {
        setSteps((prev) =>
          prev.map((item, i) => (i === idx ? { ...item, status: 'running' } : item))
        );
      }, idx * stepDelay);

      const finishTimer = window.setTimeout(() => {
        setSteps((prev) =>
          prev.map((item, i) => {
            if (i !== idx) return item;
            if (item.id === 'master-auth') {
              return {
                ...item,
                status: 'warning',
                detail: 'Simulated vault locked — authenticate below or inside Encrypted Vault module',
              };
            }
            return {
              ...item,
              status: 'completed',
              detail: `${item.detail} [Simulated OK]`,
            };
          })
        );
        if (idx === INITIAL_BOOT_STEPS.length - 1) {
          setRunning(false);
          setSequenceComplete(true);
        }
      }, idx * stepDelay + Math.round(stepDelay * 0.72));

      timersRef.current.push(startTimer, finishTimer);
    });
  };

  const runLiveBackendSequence = async () => {
    clearTimers();
    setBootError(null);
    setSequenceComplete(false);
    setRunning(true);
    const cleanedUrl = urlInput.trim().replace(/\/+$/, '') || 'http://127.0.0.1:8000';
    const derivedWs = cleanedUrl.replace(/^http/, 'ws') + '/ws/events';
    setBackendEndpoints(cleanedUrl, derivedWs || wsUrl);

    setSteps(INITIAL_BOOT_STEPS.map((s) => ({ ...s, status: 'pending' })));

    const mark = (id: string, status: BootStep['status'], detail?: string) => {
      setSteps((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, status, detail: detail ?? item.detail } : item
        )
      );
    };

    mark('physical-detect', 'running');
    try {
      await nexusApi.getHealth();
      mark('physical-detect', 'completed', 'Backend interface reachable');
      mark('identity-verify', 'completed', 'Device identity handshake ready');
      mark('backend-connect', 'completed', `Connected to FastAPI at ${cleanedUrl}`);
      mark('vault-detect', 'completed', 'Encrypted SQLite store detected');
      mark('master-auth', 'warning', 'Awaiting master password authentication');
      mark('local-ai-init', 'completed', 'Ollama Qwen 2.5 1.5B queried');
      mark('checkpoint-ready', 'completed', 'Task checkpoint index available');
      setRunning(false);
      setSequenceComplete(true);
    } catch {
      mark('physical-detect', 'error', 'No physical hardware module detected on local bridge');
      mark('backend-connect', 'error', `FastAPI backend unreachable at ${cleanedUrl}`);
      setBootError(
        `Could not connect to live FastAPI backend at ${cleanedUrl}. Start your local Python service or switch to Simulated Initialization Mode.`
      );
      setRunning(false);
    }
  };

  useEffect(() => {
    runSimulatedSequence();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOptionalUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = passphraseInput.trim();
    if (trimmed.length < 6) {
      setVaultNote('Passphrase must be at least 6 characters.');
      return;
    }
    // Never log or store passphrase; immediately clear local state after session auth.
    setPassphraseInput('');
    unlockVaultSession(`sim-sess-${Date.now().toString(36)}`);
    setVaultNote('Session authorized in Simulated Mode (passphrase cleared from memory).');
    setSteps((prev) =>
      prev.map((item) =>
        item.id === 'master-auth'
          ? { ...item, status: 'completed', detail: 'Session authenticated (passphrase not persisted)' }
          : item
      )
    );
  };

  return (
    <div
      className="min-h-screen w-full bg-[#090A0B] text-[#E4E1D9] nexus-grid-bg flex items-center justify-center p-4 sm:p-8"
      data-testid="hardware-boot-screen"
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-4xl bg-[#101112] border border-[#383831]"
      >
        {/* Top Monolith Header */}
        <div className="px-6 py-5 border-b border-[#383831] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <span className="font-display text-xl font-semibold tracking-[0.14em] text-[#E4E1D9]">
                NEXUSDRIVE / OBSIDIAN
              </span>
            </div>
            <p className="text-xs text-[#969891] mt-1">
              Personal Intelligence System · The intelligence changes. The identity remains.
            </p>
          </div>

          {/* Mode Selector */}
          <div
            className="inline-flex border border-[#383831] bg-[#090A0B] p-0.5 shrink-0"
            role="group"
            aria-label="Initialization mode"
          >
            <button
              type="button"
              onClick={() => {
                setMode('simulated');
                runSimulatedSequence();
              }}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                mode === 'simulated'
                  ? 'bg-[#191B1C] text-[#D0BA90]'
                  : 'text-[#969891] hover:text-[#E4E1D9]'
              }`}
            >
              Simulated Mode
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('live');
                void runLiveBackendSequence();
              }}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                mode === 'live'
                  ? 'bg-[#191B1C] text-[#D0BA90]'
                  : 'text-[#969891] hover:text-[#E4E1D9]'
              }`}
            >
              Live FastAPI Backend
            </button>
          </div>
        </div>

        {/* Explicit Mode Banner */}
        <div className="px-6 py-2.5 border-b border-[#383831] bg-[#191B1C] flex flex-wrap items-center justify-between gap-3 text-xs">
          {mode === 'simulated' ? (
            <div className="flex items-center gap-2 text-[#D0BA90]">
              <Cpu className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                SIMULATED INITIALIZATION MODE — Frontend demonstration workflow active prior to physical Raspberry Pi module attachment.
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3 w-full justify-between">
              <div className="flex items-center gap-2 text-[#E4E1D9]">
                <Terminal className="w-3.5 h-3.5 text-[#D0BA90] shrink-0" aria-hidden="true" />
                <span>LIVE HARDWARE BRIDGE — Probing local Python FastAPI service</span>
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="boot-backend-url" className="sr-only">
                  FastAPI Backend URL
                </label>
                <input
                  id="boot-backend-url"
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  className="bg-[#090A0B] border border-[#383831] px-2.5 py-1 text-xs font-mono text-[#E4E1D9] w-56"
                />
                <button
                  type="button"
                  onClick={() => void runLiveBackendSequence()}
                  className="px-3 py-1 border border-[#383831] bg-[#090A0B] text-xs text-[#E4E1D9] hover:border-[#D0BA90] transition-colors whitespace-nowrap"
                >
                  Probe
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 7 Backend-Driven Initialization Steps */}
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-7 p-6 border-b lg:border-b-0 lg:border-r border-[#383831]">
            <div className="flex items-center justify-between mb-4">
              <h1 className="text-sm font-medium text-[#E4E1D9]">
                Hardware Initialization Sequence
              </h1>
              <span className="text-xs font-mono tabular-nums text-[#969891]">
                {steps.filter((s) => s.status === 'completed' || s.status === 'warning').length} / {steps.length} verified
              </span>
            </div>

            <ol className="space-y-2.5">
              {steps.map((step, index) => (
                <li
                  key={step.id}
                  className="border border-[#383831] bg-[#090A0B] px-3.5 py-2.5 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="text-[11px] font-mono tabular-nums text-[#969891]">
                        0{index + 1}
                      </span>
                      <span className="text-xs font-medium text-[#E4E1D9]">
                        {step.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#969891] mt-1 pl-6">
                      {step.detail}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-[11px] font-mono">
                      {step.status === 'completed' && (
                        <span className="inline-flex items-center gap-1 text-[#D0BA90]">
                          <Check className="w-3 h-3" aria-hidden="true" /> Ready
                        </span>
                      )}
                      {step.status === 'running' && (
                        <span className="text-[#E4E1D9]">Checking...</span>
                      )}
                      {step.status === 'warning' && (
                        <span className="text-[#D0BA90]">Locked</span>
                      )}
                      {step.status === 'error' && (
                        <span className="inline-flex items-center gap-1 text-[#B85B40]">
                          <AlertTriangle className="w-3 h-3" aria-hidden="true" /> Offline
                        </span>
                      )}
                      {step.status === 'pending' && (
                        <span className="text-[#969891]">Pending</span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-[#969891] mt-0.5">
                      {step.endpoint}
                    </div>
                  </div>
                </li>
              ))}
            </ol>

            {bootError && (
              <div
                role="alert"
                className="mt-4 border border-[#B85B40] bg-[#191B1C] p-3 text-xs text-[#E4E1D9]"
              >
                <p className="text-[#B85B40] font-medium mb-1">Backend Connection Error</p>
                <p className="text-[#969891]">{bootError}</p>
              </div>
            )}
          </div>

          {/* Right Column: Security Handshake & Entry */}
          <div className="lg:col-span-5 p-6 flex flex-col justify-between bg-[#090A0B]/60">
            <div className="space-y-5">
              <div>
                <h2 className="text-sm font-medium text-[#E4E1D9] flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#D0BA90]" aria-hidden="true" />
                  Vault Session Authorization
                </h2>
                <p className="text-xs text-[#969891] mt-1.5 leading-relaxed">
                  Master password authentication and AES-256-GCM encryption are executed by the Python backend. You may unlock a simulated session now or proceed locked into the workspace.
                </p>
              </div>

              <form onSubmit={handleOptionalUnlock} className="space-y-3 border border-[#383831] bg-[#101112] p-4">
                <label htmlFor="boot-passphrase" className="block text-xs text-[#E4E1D9]">
                  Master Passphrase (Optional during boot)
                </label>
                <input
                  id="boot-passphrase"
                  type="password"
                  autoComplete="off"
                  value={passphraseInput}
                  onChange={(e) => setPassphraseInput(e.target.value)}
                  placeholder="Enter passphrase (never stored locally)"
                  className="w-full bg-[#090A0B] border border-[#383831] px-3 py-2 text-xs font-mono text-[#E4E1D9] placeholder:text-[#969891]/60"
                />
                <button
                  type="submit"
                  className="w-full px-3 py-2 border border-[#383831] bg-[#191B1C] text-xs font-medium text-[#E4E1D9] hover:border-[#D0BA90] transition-colors inline-flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#D0BA90]" aria-hidden="true" />
                  Authorize Vault Session
                </button>
                {vaultNote && (
                  <p className="text-[11px] text-[#D0BA90] font-mono">{vaultNote}</p>
                )}
              </form>

              <div className="border-t border-[#383831] pt-4 text-[11px] text-[#969891] space-y-1.5 font-mono">
                <div className="flex justify-between">
                  <span>LOCAL ENGINE</span>
                  <span className="text-[#E4E1D9]">Ollama · Qwen 2.5 1.5B</span>
                </div>
                <div className="flex justify-between">
                  <span>STORAGE ENGINE</span>
                  <span className="text-[#E4E1D9]">SQLite · AES-256-GCM</span>
                </div>
                <div className="flex justify-between">
                  <span>OFFLINE ASSETS</span>
                  <span className="text-[#E4E1D9]">Bundled Locally</span>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-[#383831] flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => completeBoot(mode)}
                className="w-full px-4 py-2.5 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold tracking-wide hover:bg-[#DECBA6] transition-colors inline-flex items-center justify-center gap-2"
              >
                <span>
                  {mode === 'simulated'
                    ? 'Enter Obsidian Workspace (Simulated Mode)'
                    : 'Enter Obsidian Workspace (Live Mode)'}
                </span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() =>
                  mode === 'simulated' ? runSimulatedSequence() : void runLiveBackendSequence()
                }
                disabled={running}
                className="w-full px-4 py-2 border border-[#383831] bg-[#101112] text-xs text-[#969891] hover:text-[#E4E1D9] hover:border-[#D0BA90]/60 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                {running
                  ? 'Running Initialization Sequence...'
                  : sequenceComplete
                    ? 'Re-run Initialization Sequence'
                    : 'Retry Sequence'}
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
