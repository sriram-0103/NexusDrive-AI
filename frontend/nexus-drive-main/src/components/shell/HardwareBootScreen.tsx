
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';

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
  Lock,
  LoaderCircle,
} from 'lucide-react';

import { INITIAL_BOOT_STEPS } from '../../data/demoData';
import { nexusApi } from '../../services/apiClient';
import { useNexusStore } from '../../store/useNexusStore';

import type {
  BootStep,
  DataSourceMode,
} from '../../types/nexus';


const LOCAL_BACKENDS = new Set([
  'http://127.0.0.1:8000',
  'http://localhost:8000',
]);


function errorMessage(error: unknown): string {

  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }

  return 'Local backend operation failed.';
}


export function HardwareBootScreen() {

  const completeBoot = useNexusStore(
    (s) => s.completeBoot
  );

  const setDataMode = useNexusStore(
    (s) => s.setDataMode
  );

  const dataMode = useNexusStore(
    (s) => s.dataMode
  );

  const backendUrl = useNexusStore(
    (s) => s.backendUrl
  );

  const setBackendEndpoints = useNexusStore(
    (s) => s.setBackendEndpoints
  );

  const unlockVaultSession = useNexusStore(
    (s) => s.unlockVaultSession
  );

  const recoverVaultSession = useNexusStore(
    (s) => s.recoverVaultSession
  );

  const lockVaultSession = useNexusStore(
    (s) => s.lockVaultSession
  );

  const vault = useNexusStore(
    (s) => s.vault
  );

  const vaultBusy = useNexusStore(
    (s) => s.vaultBusy
  );

  const vaultError = useNexusStore(
    (s) => s.vaultError
  );

  const vaultTestMode = useNexusStore(
    (s) => s.vaultTestMode
  );

  const clearVaultError = useNexusStore(
    (s) => s.clearVaultError
  );

  const reducedMotion = useNexusStore(
    (s) => s.reducedMotion
  );


  // ======================================
  // LOCAL COMPONENT STATE
  // ======================================

  const [mode, setMode] =
    useState<DataSourceMode>(dataMode);

  const [urlInput, setUrlInput] =
    useState(backendUrl);

  const [steps, setSteps] =
    useState<BootStep[]>(INITIAL_BOOT_STEPS);

  const [running, setRunning] =
    useState(false);

  const [sequenceComplete, setSequenceComplete] =
    useState(false);

  const [bootError, setBootError] =
    useState<string | null>(null);

  const [vaultNote, setVaultNote] =
    useState<string | null>(null);

  const [orphanedSession, setOrphanedSession] =
    useState(false);

  const [authRunning, setAuthRunning] =
    useState(false);

  const timersRef = useRef<number[]>([]);

  const operationRef = useRef(false);


  // ======================================
  // AUTHENTICATION STATE
  // ======================================

  const isUnlocked =
    vault.status === 'unlocked';

  const isLive =
    mode === 'live';

  const hasSession =
    nexusApi.hasSession();

  const busy =
    running || vaultBusy || authRunning;

  const checkpointReady =
    steps.some(
      (step) =>
        step.id === 'checkpoint-ready' &&
        step.status === 'completed'
    );

  const liveSessionActive =
    hasSession ||
    (
      dataMode === 'live' &&
      isUnlocked
    );

  const authenticated =
    isUnlocked &&
    (
      !isLive ||
      (
        hasSession &&
        vaultTestMode === true &&
        !orphanedSession
      )
    );

  const canEnter =
    !busy &&
    sequenceComplete &&
    (
      !isLive ||
      (
        authenticated &&
        checkpointReady &&
        dataMode === 'live'
      )
    );


  // ======================================
  // INITIALIZATION HELPERS
  // ======================================

  const clearTimers = () => {

    for (const id of timersRef.current) {

      window.clearTimeout(id);
    }

    timersRef.current = [];
  };


  const mark = (
    id: string,
    status: BootStep['status'],
    detail?: string
  ) => {

    setSteps((prev) =>
      prev.map((item) =>
        item.id === id

          ? {
              ...item,
              status,
              detail: detail ?? item.detail,
            }

          : item
      )
    );
  };


  const resetSteps = () => {

    setSteps(
      INITIAL_BOOT_STEPS.map((step) => ({
        ...step,
        status: 'pending',
      }))
    );
  };


  // ======================================
  // SESSION STATUS DETECTION
  // ======================================

  const detectRecoveryRequirement = async () => {

    const status =
      await nexusApi.getVaultStatus();

    if (status.testMode !== true) {

      throw new Error(
        'Development test vault could not be confirmed.'
      );
    }

    const recoveryRequired =
      status.unlocked &&
      !nexusApi.hasSession();

    setOrphanedSession(recoveryRequired);

    return recoveryRequired;
  };


  // ======================================
  // SIMULATED BOOT
  // ======================================

  const runSimulatedSequence = () => {

    if (
      operationRef.current ||
      nexusApi.hasSession() ||
      useNexusStore.getState().vaultBusy
    ) {
      return;
    }

    setDataMode('simulated');

    if (
      useNexusStore.getState().dataMode !==
      'simulated'
    ) {
      return;
    }

    clearTimers();
    clearVaultError();

    setMode('simulated');

    setBootError(null);
    setVaultNote(null);
    setOrphanedSession(false);
    setSequenceComplete(false);
    setRunning(true);

    resetSteps();

    const stepDelay =
      reducedMotion ? 80 : 220;

    INITIAL_BOOT_STEPS.forEach(
      (step, idx) => {

        const startTimer =
          window.setTimeout(() => {

            mark(step.id, 'running');

          }, idx * stepDelay);


        const finishTimer =
          window.setTimeout(() => {

            if (step.id === 'master-auth') {

              const demoUnlocked =
                useNexusStore.getState()
                  .vault.status === 'unlocked';

              mark(
                step.id,

                demoUnlocked
                  ? 'completed'
                  : 'warning',

                demoUnlocked
                  ? 'Demo session active'
                  : 'Optional demo authorization'
              );

            } else {

              mark(
                step.id,
                'completed',
                'Simulated initialization only'
              );
            }

            if (
              idx ===
              INITIAL_BOOT_STEPS.length - 1
            ) {

              setRunning(false);
              setSequenceComplete(true);
            }

          },
          idx * stepDelay +
            Math.round(stepDelay * 0.72)
        );

        timersRef.current.push(
          startTimer,
          finishTimer
        );
      }
    );
  };


  // ======================================
  // ACTUAL LIVE BACKEND BOOT
  // ======================================

  const runLiveBackendSequence = async () => {

    if (
      operationRef.current ||
      nexusApi.hasSession() ||
      useNexusStore.getState().vaultBusy
    ) {
      return;
    }

    clearTimers();
    clearVaultError();

    setMode('live');
    setBootError(null);
    setVaultNote(null);
    setOrphanedSession(false);
    setSequenceComplete(false);

    resetSteps();

    const cleanedUrl =
      urlInput.trim().replace(/\/+$/, '') ||
      'http://127.0.0.1:8000';


    // Password authentication is restricted
    // to the approved local backend.

    if (!LOCAL_BACKENDS.has(cleanedUrl)) {

      setRunning(false);

      setBootError(
        'Use http://127.0.0.1:8000 or http://localhost:8000 for local vault authentication.'
      );

      return;
    }

    operationRef.current = true;
    setRunning(true);

    try {

      const derivedWs =
        cleanedUrl.replace(/^http/, 'ws') +
        '/ws/events';

      setBackendEndpoints(
        cleanedUrl,
        derivedWs
      );

      setDataMode('live');

      if (
        useNexusStore.getState().dataMode !==
          'live' ||
        nexusApi.getBaseUrl() !== cleanedUrl
      ) {

        throw new Error(
          'Live backend configuration was not accepted.'
        );
      }


      // STEP 1: Backend connectivity

      mark('backend-connect', 'running');

      const health =
        await nexusApi.getHealth();

      if (health.status !== 'ok') {

        throw new Error(
          'Backend health check failed.'
        );
      }

      mark(
        'backend-connect',
        'completed',
        `FastAPI connected - version ${health.version}`
      );


      // STEP 2: Actual hardware availability

      mark('physical-detect', 'running');

      try {

        const device =
          await nexusApi.getDeviceStatus();

        if (
          device.hardwareId &&
          device.state !== 'disconnected' &&
          device.state !== 'error'
        ) {

          mark(
            'physical-detect',
            'completed',
            'Backend reports a connected device'
          );

        } else {

          mark(
            'physical-detect',
            'warning',
            'Physical hardware not connected. Laptop development mode.'
          );
        }

      } catch {

        mark(
          'physical-detect',
          'warning',
          'Hardware status unavailable'
        );
      }


      // STEP 3: Hardware identity verification

      mark(
        'identity-verify',
        'warning',
        'Physical device identity verification pending'
      );


      // STEP 4: Encrypted vault status

      mark('vault-detect', 'running');

      const status =
        await nexusApi.getVaultStatus();

      if (status.testMode !== true) {

        mark(
          'vault-detect',
          'error',
          'Temporary vault mode not confirmed'
        );

        throw new Error(
          'For safety, this boot screen currently requires the backend test vault.'
        );
      }

      mark(
        'vault-detect',
        'completed',
        'Temporary encrypted vault service available'
      );


      // STEP 5: Normal authentication
      // or secure session recovery.

      if (
        status.unlocked &&
        !nexusApi.hasSession()
      ) {

        setOrphanedSession(true);

        mark(
          'master-auth',
          'warning',
          'Existing backend session detected. Password reverification required.'
        );

        setVaultNote(
          'Re-enter your master password to recover the existing vault session. No backend restart is required.'
        );

      } else {

        setOrphanedSession(false);

        mark(
          'master-auth',
          'warning',
          'Master password authentication required'
        );
      }


      // STEP 6: Local AI availability

      mark('local-ai-init', 'running');

      try {

        const result =
          await nexusApi.getModels();

        const localModel =
          result.models.find(
            (model) =>
              model.id ===
              'ollama/qwen2.5:1.5b'
          );

        if (localModel?.available) {

          mark(
            'local-ai-init',
            'completed',
            'Local Qwen 2.5 1.5B available'
          );

        } else {

          mark(
            'local-ai-init',
            'warning',
            'Local Qwen unavailable. Vault access remains possible.'
          );
        }

      } catch {

        mark(
          'local-ai-init',
          'warning',
          'Local model detection unavailable'
        );
      }


      // STEP 7: Checkpoint access

      mark(
        'checkpoint-ready',
        'warning',
        'Awaiting authenticated database access'
      );

      setSequenceComplete(true);

    } catch (error) {

      setBootError(errorMessage(error));
      setSequenceComplete(false);

    } finally {

      operationRef.current = false;
      setRunning(false);
    }
  };


  // ======================================
  // INITIAL SCREEN
  // ======================================

  useEffect(() => {

    if (
      useNexusStore.getState().dataMode ===
      'simulated'
    ) {

      runSimulatedSequence();

    } else {

      void runLiveBackendSequence();
    }

    return () => clearTimers();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  // ======================================
  // MASTER PASSWORD AUTHENTICATION
  // AND SECURE SESSION RECOVERY
  // ======================================

  const handleLiveUnlock = async (
    e: FormEvent<HTMLFormElement>
  ) => {

    e.preventDefault();

    if (
      busy ||
      operationRef.current ||
      !isLive ||
      !sequenceComplete ||
      nexusApi.hasSession() ||
      useNexusStore.getState().dataMode !== 'live'
    ) {
      return;
    }

    const form = e.currentTarget;

    const candidate =
      new FormData(form).get('masterPassword');


    // Clear visible password input immediately.

    form.reset();

    if (
      typeof candidate !== 'string' ||
      candidate.length === 0
    ) {
      return;
    }


    // Capture the operation explicitly
    // selected by the user.

    const recovering = orphanedSession;

    operationRef.current = true;

    setAuthRunning(true);
    setVaultNote(null);

    clearVaultError();

    mark(
      'master-auth',
      'running',

      recovering

        ? 'Reverifying master password'

        : 'Verifying master password'
    );

    try {

      // Recovery always requires the password.
      // Public vault status grants no access.

      const success = recovering

        ? await recoverVaultSession(candidate)

        : await unlockVaultSession(candidate);


      if (!success) {

        mark(
          'master-auth',
          'error',

          recovering

            ? 'Session recovery failed'

            : 'Authentication failed'
        );


        // Recheck backend status in case it
        // changed since the previous probe.

        if (!nexusApi.hasSession()) {

          try {

            const recoveryRequired =
              await detectRecoveryRequirement();

            setVaultNote(
              recoveryRequired

                ? 'Existing backend session detected. Enter the correct master password to recover access.'

                : 'Vault is locked. Use normal authentication.'
            );

          } catch {

            setSequenceComplete(false);

            setVaultNote(
              'Backend status unavailable. Probe again before authenticating.'
            );
          }
        }

        return;
      }


      // Confirm that the new token grants
      // access to protected database records.

      const summary =
        await nexusApi.getVaultSummary();

      if (
        summary.unlocked !== true ||
        !nexusApi.hasSession() ||
        useNexusStore.getState().vaultTestMode
          !== true
      ) {

        throw new Error(
          'Authorized vault access was not confirmed.'
        );
      }


      // Recovery succeeded.
      // Clear the orphaned-session condition.

      setOrphanedSession(false);

      mark(
        'master-auth',
        'completed',

        recovering

          ? 'Session recovered. Previous token revoked.'

          : 'Master password verified by FastAPI'
      );

      mark(
        'checkpoint-ready',
        'completed',
        `${summary.counts.checkpoints} encrypted checkpoints available`
      );

      setVaultNote(

        recovering

          ? 'Session recovered successfully. Existing encrypted memories preserved.'

          : 'Authentication successful. Encrypted workspace access authorized.'
      );

    } catch (error) {

      mark(
        'checkpoint-ready',
        'error',
        'Authorized database verification failed'
      );

      mark(
        'master-auth',
        'error',
        'Session verification failed'
      );

      setVaultNote(errorMessage(error));

      if (!nexusApi.hasSession()) {

        try {

          await detectRecoveryRequirement();

        } catch {

          setSequenceComplete(false);
        }

      } else {

        // A token exists, but workspace access
        // has not been confirmed.

        setOrphanedSession(false);
      }

    } finally {

      operationRef.current = false;
      setAuthRunning(false);
    }
  };


  // ======================================
  // DEMONSTRATION AUTHORIZATION
  // ======================================

  const handleDemoUnlock = async () => {

    if (
      busy ||
      operationRef.current ||
      isLive ||
      useNexusStore.getState().dataMode !==
        'simulated'
    ) {
      return;
    }

    operationRef.current = true;

    setAuthRunning(true);

    try {

      const success =
        await unlockVaultSession('');

      if (success) {

        mark(
          'master-auth',
          'completed',
          'Demonstration session authorized'
        );

        setVaultNote(
          'Demo vault unlocked. No real password or encrypted records accessed.'
        );
      }

    } finally {

      operationRef.current = false;
      setAuthRunning(false);
    }
  };


  // ======================================
  // SESSION LOCKING
  // ======================================

  const handleLock = async () => {

    if (
      busy ||
      operationRef.current
    ) {
      return;
    }

    operationRef.current = true;
    setAuthRunning(true);

    try {

      const success =
        await lockVaultSession();

      if (success) {

        setOrphanedSession(false);

        mark(
          'master-auth',
          'warning',
          'Vault locked'
        );

        if (isLive) {

          mark(
            'checkpoint-ready',
            'warning',
            'Authentication required'
          );
        }

        setVaultNote(

          isLive

            ? 'Backend vault locked successfully.'

            : 'Demonstration vault locked.'
        );

      } else {

        if (
          isLive &&
          !nexusApi.hasSession()
        ) {

          try {

            const recoveryRequired =
              await detectRecoveryRequirement();

            setVaultNote(

              recoveryRequired

                ? 'Recover the existing session using your master password before locking.'

                : 'Backend reports a locked vault. Probe again to verify.'
            );

            if (!recoveryRequired) {

              setSequenceComplete(false);
            }

          } catch {

            setSequenceComplete(false);

            setVaultNote(
              'Vault status unavailable. Probe the backend again.'
            );
          }

        } else {

          setVaultNote(
            'Vault locking could not be confirmed. Retry the backend lock.'
          );
        }
      }

    } finally {

      operationRef.current = false;
      setAuthRunning(false);
    }
  };


  // ======================================
  // WORKSPACE ENTRY
  // ======================================

  const handleEnterWorkspace = () => {

    if (!canEnter) return;

    if (isLive) {

      const state =
        useNexusStore.getState();

      if (
        state.dataMode !== 'live' ||
        state.vault.status !== 'unlocked' ||
        state.vaultTestMode !== true ||
        state.vaultBusy ||
        !nexusApi.hasSession() ||
        orphanedSession ||
        !checkpointReady
      ) {

        setVaultNote(
          'A valid authenticated session is required.'
        );

        return;
      }
    }

    completeBoot(mode);
  };


  // ======================================
  // OBSIDIAN INTERFACE
  // ======================================

  return (

    <div
      className="min-h-screen w-full bg-[#090A0B] text-[#E4E1D9] nexus-grid-bg flex items-center justify-center p-4 sm:p-8"
      data-testid="hardware-boot-screen"
    >

      <motion.div
        initial={
          reducedMotion

            ? false

            : { opacity: 0, y: 8 }
        }
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-4xl bg-[#101112] border border-[#383831]"
      >

        {/* HEADER */}

        <div className="px-6 py-5 border-b border-[#383831] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">

          <div>

            <span className="font-display text-xl font-semibold tracking-[0.14em] text-[#E4E1D9]">

              NEXUSDRIVE / OBSIDIAN

            </span>

            <p className="text-xs text-[#969891] mt-1">

              Personal Intelligence System.
              The intelligence changes.
              The identity remains.

            </p>

          </div>


          {/* MODE SELECTOR */}

          <div
            className="inline-flex border border-[#383831] bg-[#090A0B] p-0.5 shrink-0"
            role="group"
            aria-label="Initialization mode"
          >

            <button
              type="button"
              disabled={busy || liveSessionActive}
              onClick={runSimulatedSequence}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap disabled:opacity-50 ${
                !isLive
                  ? 'bg-[#191B1C] text-[#D0BA90]'
                  : 'text-[#969891]'
              }`}
            >

              Simulated Mode

            </button>

            <button
              type="button"
              disabled={busy || liveSessionActive}
              onClick={() =>
                void runLiveBackendSequence()
              }
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap disabled:opacity-50 ${
                isLive
                  ? 'bg-[#191B1C] text-[#D0BA90]'
                  : 'text-[#969891]'
              }`}
            >

              Live FastAPI Backend

            </button>

          </div>

        </div>


        {/* MODE BANNER */}

        <div className="px-6 py-3 border-b border-[#383831] bg-[#191B1C] text-xs">

          {!isLive ? (

            <div className="flex items-center gap-2 text-[#D0BA90]">

              <Cpu className="w-3.5 h-3.5 shrink-0" />

              SIMULATED INITIALIZATION MODE -
              Demonstration data only.

            </div>

          ) : (

            <div className="flex flex-wrap items-center justify-between gap-3">

              <div className="flex items-center gap-2">

                <Terminal className="w-3.5 h-3.5 text-[#D0BA90]" />

                LOCAL BACKEND BRIDGE

              </div>

              <div className="flex flex-wrap items-center gap-2">

                <input
                  id="boot-backend-url"
                  aria-label="FastAPI backend URL"
                  type="url"
                  value={urlInput}
                  disabled={busy || liveSessionActive}
                  onChange={(e) => {

                    setUrlInput(e.target.value);
                    setSequenceComplete(false);
                    setOrphanedSession(false);

                  }}
                  className="bg-[#090A0B] border border-[#383831] px-2.5 py-1 text-xs font-mono text-[#E4E1D9] w-56 disabled:opacity-50"
                />

                <button
                  type="button"
                  disabled={busy || liveSessionActive}
                  onClick={() =>
                    void runLiveBackendSequence()
                  }
                  className="px-3 py-1 border border-[#383831] bg-[#090A0B] text-xs hover:border-[#D0BA90] disabled:opacity-50"
                >

                  Probe

                </button>

              </div>

            </div>

          )}

        </div>


        <div className="grid grid-cols-1 lg:grid-cols-12">


          {/* INITIALIZATION STEPS */}

          <div className="lg:col-span-7 p-6 border-b lg:border-b-0 lg:border-r border-[#383831]">

            <div className="flex items-center justify-between mb-4 gap-3">

              <h1 className="text-sm font-medium">

                System Initialization Sequence

              </h1>

              <span className="text-xs font-mono text-[#969891]">

                {
                  steps.filter(
                    (s) =>
                      s.status === 'completed'
                  ).length
                }

                {' / '}

                {steps.length}

                {' completed'}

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

                      <span className="text-[11px] font-mono text-[#969891]">

                        {String(index + 1).padStart(2, '0')}

                      </span>

                      <span className="text-xs font-medium">

                        {step.label}

                      </span>

                    </div>

                    <p className="text-[11px] text-[#969891] mt-1 pl-6">

                      {step.status === 'pending'

                        ? 'Awaiting verification'

                        : step.detail}

                    </p>

                  </div>


                  <div className="shrink-0 text-right">

                    <div className="text-[11px] font-mono">

                      {step.status === 'completed' && (

                        <span className="inline-flex items-center gap-1 text-[#D0BA90]">

                          <Check className="w-3 h-3" />

                          {isLive ? 'Ready' : 'Demo'}

                        </span>

                      )}

                      {step.status === 'running' && (

                        <span className="text-[#E4E1D9]">

                          Checking...

                        </span>

                      )}

                      {step.status === 'warning' && (

                        <span className="text-[#D0BA90]">

                          Pending

                        </span>

                      )}

                      {step.status === 'error' && (

                        <span className="inline-flex items-center gap-1 text-[#B85B40]">

                          <AlertTriangle className="w-3 h-3" />

                          Failed

                        </span>

                      )}

                      {step.status === 'pending' && (

                        <span className="text-[#969891]">

                          Waiting

                        </span>

                      )}

                    </div>

                    <div className="text-[10px] font-mono text-[#969891] mt-0.5">

                      {step.id === 'master-auth' &&
                        isLive &&
                        orphanedSession

                        ? '/api/vault/recover'

                        : step.endpoint}

                    </div>

                  </div>

                </li>

              ))}

            </ol>


            {bootError && (

              <div
                role="alert"
                className="mt-4 border border-[#B85B40] bg-[#191B1C] p-3 text-xs"
              >

                <p className="text-[#B85B40] font-medium mb-1">

                  Initialization Error

                </p>

                <p className="text-[#969891]">

                  {bootError}

                </p>

              </div>

            )}

          </div>


          {/* SECURITY AND WORKSPACE ENTRY */}

          <div className="lg:col-span-5 p-6 flex flex-col justify-between bg-[#090A0B]/60">

            <div className="space-y-5">

              <div>

                <h2 className="text-sm font-medium flex items-center gap-2">

                  <Shield className="w-4 h-4 text-[#D0BA90]" />

                  {isLive && orphanedSession

                    ? 'Secure Vault Session Recovery'

                    : 'Vault Session Authorization'}

                </h2>

                <p className="text-xs text-[#969891] mt-1.5 leading-relaxed">

                  {!isLive

                    ? 'Explore the demonstration workspace without accessing personal data.'

                    : orphanedSession

                      ? 'Re-enter your master password to recover access to the existing encrypted vault.'

                      : 'Authenticate with your master password to access the temporary encrypted vault.'}

                </p>

              </div>


              {/* SECURE SESSION RECOVERY NOTICE */}

              {isLive && orphanedSession && (

                <div className="border border-[#D0BA90]/60 bg-[#191B1C] p-3 space-y-2">

                  <div className="flex items-center gap-2 text-xs font-medium text-[#D0BA90]">

                    <RefreshCw className="w-4 h-4" />

                    Existing Backend Session Detected

                  </div>

                  <p className="text-[11px] text-[#969891] leading-relaxed">

                    The encrypted vault is already unlocked,
                    but this browser does not possess its
                    authentication token.

                  </p>

                  <p className="text-[11px] text-[#E4E1D9]">

                    Successful password reverification
                    replaces the previous session token
                    without restarting FastAPI.

                  </p>

                  <p className="text-[11px] text-[#969891]">

                    Saved memories are preserved.
                    Previous pending memory proposals
                    will be invalidated.

                  </p>

                </div>

              )}


              {/* VAULT AUTHENTICATION PANEL */}

              <div className="space-y-3 border border-[#383831] bg-[#101112] p-4">

                {authenticated ? (

                  <div className="space-y-3">

                    <div className="flex items-center gap-2 text-xs text-[#D0BA90]">

                      <Check className="w-4 h-4" />

                      {isLive

                        ? 'Authenticated Session'

                        : 'Demo Session Active'}

                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleLock()
                      }
                      className="w-full px-3 py-2 border border-[#B85B40] bg-[#191B1C] text-xs inline-flex items-center justify-center gap-2 disabled:opacity-50"
                    >

                      <Lock className="w-3.5 h-3.5" />

                      Lock Vault

                    </button>

                  </div>

                ) : isLive ? (

                  <form
                    onSubmit={handleLiveUnlock}
                    className="space-y-3"
                  >

                    <label
                      htmlFor="boot-passphrase"
                      className="block text-xs"
                    >

                      Master Password

                    </label>

                    <input
                      id="boot-passphrase"
                      name="masterPassword"
                      type="password"
                      autoComplete="off"
                      required
                      disabled={
                        busy ||
                        !sequenceComplete ||
                        liveSessionActive
                      }
                      onChange={clearVaultError}
                      placeholder={

                        orphanedSession

                          ? 'Re-enter your master password'

                          : 'Enter master password'
                      }
                      className="w-full bg-[#090A0B] border border-[#383831] px-3 py-2 text-xs font-mono text-[#E4E1D9] disabled:opacity-50"
                    />

                    <button
                      type="submit"
                      disabled={
                        busy ||
                        !sequenceComplete ||
                        liveSessionActive
                      }
                      className={`w-full px-3 py-2 border text-xs font-medium inline-flex items-center justify-center gap-2 disabled:opacity-50 ${
                        orphanedSession

                          ? 'border-[#D0BA90] bg-[#D0BA90] text-[#090A0B] hover:bg-[#DECBA6]'

                          : 'border-[#383831] bg-[#191B1C] text-[#E4E1D9] hover:border-[#D0BA90]'
                      }`}
                    >

                      {vaultBusy || authRunning ? (

                        <LoaderCircle className="w-3.5 h-3.5 animate-spin" />

                      ) : orphanedSession ? (

                        <RefreshCw className="w-3.5 h-3.5" />

                      ) : (

                        <KeyRound className="w-3.5 h-3.5 text-[#D0BA90]" />

                      )}

                      {vaultBusy || authRunning

                        ? orphanedSession

                          ? 'Recovering Session...'

                          : 'Authenticating...'

                        : orphanedSession

                          ? 'Recover Vault Session'

                          : 'Authorize Vault Session'}

                    </button>

                  </form>

                ) : (

                  <button
                    type="button"
                    disabled={busy || !sequenceComplete}
                    onClick={() =>
                      void handleDemoUnlock()
                    }
                    className="w-full px-3 py-2 border border-[#383831] bg-[#191B1C] text-xs inline-flex items-center justify-center gap-2 disabled:opacity-50"
                  >

                    <KeyRound className="w-3.5 h-3.5 text-[#D0BA90]" />

                    Unlock Demo Vault

                  </button>

                )}


                {isLive &&
                  !authenticated &&
                  liveSessionActive && (

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleLock()
                      }
                      className="w-full px-3 py-2 border border-[#B85B40] text-xs disabled:opacity-50"
                    >

                      Retry Backend Lock

                    </button>

                  )}


                {vaultNote && (

                  <p
                    role="status"
                    className="text-[11px] text-[#D0BA90] font-mono"
                  >

                    {vaultNote}

                  </p>

                )}


                {vaultError && (

                  <p
                    role="alert"
                    className="text-[11px] text-[#B85B40] font-mono"
                  >

                    {vaultError}

                  </p>

                )}

              </div>


              {/* SYSTEM INFORMATION */}

              <div className="border-t border-[#383831] pt-4 text-[11px] text-[#969891] space-y-2 font-mono">

                <div className="flex justify-between gap-2">

                  <span>LOCAL ENGINE</span>

                  <span className="text-[#E4E1D9]">

                    Qwen 2.5 1.5B

                  </span>

                </div>

                <div className="flex justify-between gap-2">

                  <span>STORAGE MODE</span>

                  <span className="text-[#E4E1D9]">

                    {isLive

                      ? 'Encrypted Test Vault'

                      : 'Demonstration'}

                  </span>

                </div>

                <div className="flex justify-between gap-2">

                  <span>KEY DERIVATION</span>

                  <span className="text-[#E4E1D9]">

                    Scrypt

                  </span>

                </div>

                <div className="flex justify-between gap-2">

                  <span>SESSION RECOVERY</span>

                  <span className="text-[#D0BA90]">

                    {isLive

                      ? 'Password Required'

                      : 'Not Applicable'}

                  </span>

                </div>

                <div className="flex justify-between gap-2">

                  <span>HARDWARE DEPLOYMENT</span>

                  <span className="text-[#D0BA90]">

                    Pending

                  </span>

                </div>

              </div>

            </div>


            {/* WORKSPACE ENTRY */}

            <div className="mt-6 pt-5 border-t border-[#383831] flex flex-col gap-2.5">

              <button
                type="button"
                disabled={!canEnter}
                onClick={handleEnterWorkspace}
                className="w-full px-4 py-2.5 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold tracking-wide hover:bg-[#DECBA6] inline-flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              >

                <span>

                  {isLive

                    ? 'Enter Authenticated Workspace'

                    : 'Enter Simulated Workspace'}

                </span>

                <ArrowRight className="w-4 h-4" />

              </button>


              <button
                type="button"
                disabled={busy || liveSessionActive}
                onClick={() => {

                  if (isLive) {

                    void runLiveBackendSequence();

                  } else {

                    runSimulatedSequence();
                  }
                }}
                className="w-full px-4 py-2 border border-[#383831] bg-[#101112] text-xs text-[#969891] hover:text-[#E4E1D9] inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >

                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    running ? 'animate-spin' : ''
                  }`}
                />

                {running

                  ? 'Running Initialization...'

                  : 'Re-run Initialization Sequence'}

              </button>

            </div>

          </div>

        </div>

      </motion.div>

    </div>
  );
}
