
import { create } from 'zustand';

import {
  CONTROLLED_RECOVERY_DEMO,
  DEMO_CHECKPOINTS,
  DEMO_DEVICE,
  DEMO_DIAGNOSTICS,
  DEMO_MEMORIES,
  DEMO_MIGRATION_JOB,
  DEMO_MODELS,
  DEMO_SYSTEM_EVENTS,
  DEMO_THREADS,
  LIVE_DISCONNECTED_DEVICE,
  UNAVAILABLE_DIAGNOSTICS,
} from '../data/demoData';

import {
  nexusApi,
  type ApiRequestLog,
} from '../services/apiClient';

import {
  nexusWs,
  type WsConnectionStatus,
} from '../services/wsClient';

import type {
  ChatMessage,
  ConversationThread,
  DataSourceMode,
  DeviceConnectionState,
  DeviceInfo,
  FloatingPanelLayout,
  MemoryRecord,
  MigrationJob,
  MigrationStageId,
  ModelInfo,
  ModuleId,
  RecoveryReport,
  RoutingStrategy,
  SystemDiagnosticsSnapshot,
  SystemEvent,
  TaskCheckpoint,
  VaultState,
} from '../types/nexus';

import {
  canTransitionDeviceState,
  sanitizePersistedState,
} from '../utils/nexusLogic';

import { playMechanicalTone } from '../utils/sound';

const STORAGE_KEY =
  'nexusdrive_obsidian_workspace_prefs_v1';

const DEFAULT_FLOATING_PANELS:
  Record<string, FloatingPanelLayout> = {
  'core-diagnostics': {
    id: 'core-diagnostics',
    x: 16,
    y: 16,
    width: 292,
    height: 224,
    visible: true,
  },
  'core-model': {
    id: 'core-model',
    x: 16,
    y: 256,
    width: 292,
    height: 196,
    visible: true,
  },
  'core-events': {
    id: 'core-events',
    x: 16,
    y: 468,
    width: 292,
    height: 204,
    visible: true,
  },
};


// ==========================================
// PERSISTED PREFERENCES
// ==========================================

interface PersistedPreferences {
  backendUrl: string;
  wsUrl: string;
  soundEnabled: boolean;
  reducedMotion: boolean;
  focusMode: boolean;
  privacyMode: boolean;
  researchMode: boolean;
  terminalOpen: boolean;
  terminalHeight: number;
  floatingPanels: Record<string, FloatingPanelLayout>;
}

function loadPersistedPreferences():
  Partial<PersistedPreferences> {

  if (typeof window === 'undefined') return {};

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);

    if (!raw) return {};

    return JSON.parse(raw) as Partial<PersistedPreferences>;
  } catch {
    return {};
  }
}

function savePersistedPreferences(
  prefs: PersistedPreferences
): void {

  if (typeof window === 'undefined') return;

  try {
    const clean = sanitizePersistedState(
      prefs as unknown as Record<string, unknown>
    );

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(clean)
    );
  } catch {
    // Ignore storage quota errors.
  }
}

function nowTimeLabel(): string {
  return new Date().toTimeString().slice(0, 8);
}

function getErrorMessage(error: unknown): string {

  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }

  return 'The local backend operation failed.';
}


// ==========================================
// STORE INTERFACE
// ==========================================

interface NexusStore {

  booted: boolean;
  activeModule: ModuleId;
  dataMode: DataSourceMode;
  backendUrl: string;
  wsUrl: string;
  wsStatus: WsConnectionStatus;

  commandPaletteOpen: boolean;
  focusMode: boolean;
  privacyMode: boolean;
  researchMode: boolean;
  terminalOpen: boolean;
  terminalHeight: number;
  soundEnabled: boolean;
  reducedMotion: boolean;
  sidebarCollapsed: boolean;

  floatingPanels: Record<string, FloatingPanelLayout>;

  device: DeviceInfo;
  models: ModelInfo[];
  activeModelId: string;
  localOnlyMode: boolean;
  autoRouting: boolean;
  routingStrategy: RoutingStrategy;

  memories: MemoryRecord[];
  checkpoints: TaskCheckpoint[];
  activeCheckpointId: string;
  migration: MigrationJob;
  recoveryReport: RecoveryReport;
  diagnostics: SystemDiagnosticsSnapshot;
  vault: VaultState;

  // No passwords or tokens are stored in Zustand.

  vaultBusy: boolean;
  vaultError: string | null;
  vaultTestMode: boolean | null;

  threads: ConversationThread[];
  activeThreadId: string;
  events: SystemEvent[];
  apiLogs: ApiRequestLog[];

  completeBoot: (mode: DataSourceMode) => void;
  returnToBoot: () => void;
  setActiveModule: (moduleId: ModuleId) => void;
  setDataMode: (mode: DataSourceMode) => void;

  setBackendEndpoints: (
    restUrl: string,
    wsUrl: string
  ) => void;

  setWsStatus: (status: WsConnectionStatus) => void;
  setCommandPaletteOpen: (open: boolean) => void;

  toggleFocusMode: () => void;
  togglePrivacyMode: () => void;
  toggleResearchMode: () => void;
  toggleTerminal: () => void;
  setTerminalHeight: (height: number) => void;

  toggleSound: () => void;
  toggleReducedMotion: () => void;
  toggleSidebar: () => void;

  updateFloatingPanel: (
    id: string,
    patch: Partial<FloatingPanelLayout>
  ) => void;

  resetLayout: () => void;

  setActiveModel: (modelId: string) => void;
  setLocalOnlyMode: (val: boolean) => void;
  setAutoRouting: (val: boolean) => void;

  setRoutingStrategy: (
    strategy: RoutingStrategy
  ) => void;

  refreshModelsFromBackend: () => Promise<void>;

  updateMemory: (
    id: string,
    patch: Partial<
      Pick<
        MemoryRecord,
        'title' | 'content' | 'category' | 'sensitive'
      >
    >
  ) => void;

  deleteMemory: (id: string) => void;

  addMemory: (
    memory: Omit<
      MemoryRecord,
      'id' | 'extractedAt' | 'updatedAt'
    >
  ) => void;

  createCheckpoint: (
    payload: Omit<
      TaskCheckpoint,
      'id' | 'createdAt' | 'retentionVerified'
    >
  ) => void;

  setActiveCheckpoint: (id: string) => void;

  updateMigration: (patch: Partial<MigrationJob>) => void;
  toggleMigrationPacketItem: (itemId: string) => void;
  setMigrationStage: (stage: MigrationStageId) => void;
  resetMigration: () => void;

  setActiveThread: (threadId: string) => void;
  createThread: (title?: string) => string;

  appendMessage: (
    threadId: string,
    msg: ChatMessage
  ) => void;

  updateMessage: (
    threadId: string,
    messageId: string,
    patch: Partial<ChatMessage>
  ) => void;

  // Real authentication and recovery actions.

  unlockVaultSession: (
    passphrase: string,
    recoverExisting?: boolean
  ) => Promise<boolean>;

  recoverVaultSession: (
    passphrase: string
  ) => Promise<boolean>;

  lockVaultSession: () => Promise<boolean>;
  refreshVaultSession: () => Promise<boolean>;
  clearVaultError: () => void;

  updateVaultPolicy: (
    patch: Partial<
      Pick<
        VaultState,
        | 'autoLockMinutes'
        | 'blockExternalSensitiveContext'
        | 'enforceLocalOnlyOnLock'
        | 'clipboardClearSeconds'
      >
    >
  ) => void;

  transitionDeviceState: (
    next: DeviceConnectionState,
    detail?: string
  ) => boolean;

  probeLiveDevice: () => Promise<void>;

  pushEvent: (
    event: Omit<SystemEvent, 'id' | 'timestamp'>
  ) => void;

  pushApiLog: (log: ApiRequestLog) => void;
  clearApiLogs: () => void;
}


// ==========================================
// INITIAL PREFERENCES
// ==========================================

const persisted = loadPersistedPreferences();

const initialBackendUrl =
  persisted.backendUrl || nexusApi.getBaseUrl();

const initialWsUrl =
  persisted.wsUrl || nexusWs.getUrl();

nexusApi.setBaseUrl(initialBackendUrl);
nexusWs.setUrl(initialWsUrl);

const prefersReducedMotion =
  typeof window !== 'undefined' &&
  window.matchMedia?.(
    '(prefers-reduced-motion: reduce)'
  ).matches;

const hasAutostart =
  typeof window !== 'undefined' &&
  new URLSearchParams(
    window.location.search
  ).get('autostart') === '1';


// ==========================================
// ZUSTAND STORE
// ==========================================

export const useNexusStore =
  create<NexusStore>((set, get) => {

  const persistCurrent = () => {

    const s = get();

    savePersistedPreferences({
      backendUrl: s.backendUrl,
      wsUrl: s.wsUrl,
      soundEnabled: s.soundEnabled,
      reducedMotion: s.reducedMotion,
      focusMode: s.focusMode,
      privacyMode: s.privacyMode,
      researchMode: s.researchMode,
      terminalOpen: s.terminalOpen,
      terminalHeight: s.terminalHeight,
      floatingPanels: s.floatingPanels,
    });
  };


  // Clear protected frontend data.

  const clearLiveData = () => {

    if (get().dataMode !== 'live') return;

    set({
      memories: [],
      checkpoints: [],
      activeCheckpointId: '',
      threads: [],
      activeThreadId: '',
      events: [],
      apiLogs: [],
    });
  };


  const markVaultLocked = () => {

    clearLiveData();

    set((s) => ({
      vault: {
        ...s.vault,
        status: 'locked',
        sessionId: null,
        unlockedAt: null,
      },

      localOnlyMode:
        s.vault.enforceLocalOnlyOnLock
          ? true
          : s.localOnlyMode,

      routingStrategy:
        s.vault.enforceLocalOnlyOnLock
          ? 'local-only'
          : s.routingStrategy,

      activeModelId:
        s.vault.enforceLocalOnlyOnLock
          ? 'ollama/qwen2.5:1.5b'
          : s.activeModelId,
    }));
  };


  const reportVaultError = (message: string) => {

    set({ vaultError: message });

    get().pushEvent({
      module: 'encrypted-vault',
      level: 'error',
      message,
    });

    playMechanicalTone('warn', get().soundEnabled);
  };


  const demoWriteAllowed = (): boolean => {

    if (get().dataMode === 'simulated') {
      return true;
    }

    get().pushEvent({
      module: 'api',
      level: 'warn',
      message:
        'Live write operation is not implemented yet. No backend records were modified.',
    });

    return false;
  };


  return {

    booted: hasAutostart,
    activeModule: 'cognitive-core',
    dataMode: 'simulated',

    backendUrl: initialBackendUrl,
    wsUrl: initialWsUrl,
    wsStatus: 'disconnected',

    commandPaletteOpen: false,
    focusMode: persisted.focusMode ?? false,
    privacyMode: persisted.privacyMode ?? false,
    researchMode: persisted.researchMode ?? false,
    terminalOpen: persisted.terminalOpen ?? false,
    terminalHeight: persisted.terminalHeight ?? 220,
    soundEnabled: persisted.soundEnabled ?? false,

    reducedMotion:
      persisted.reducedMotion ??
      prefersReducedMotion ??
      false,

    sidebarCollapsed: false,

    floatingPanels:
      persisted.floatingPanels ??
      DEFAULT_FLOATING_PANELS,

    device: DEMO_DEVICE,
    models: DEMO_MODELS,
    activeModelId: 'ollama/qwen2.5:1.5b',

    localOnlyMode: false,
    autoRouting: true,
    routingStrategy: 'privacy-first',

    memories: DEMO_MEMORIES,
    checkpoints: DEMO_CHECKPOINTS,
    activeCheckpointId: DEMO_CHECKPOINTS[0].id,

    migration: DEMO_MIGRATION_JOB,
    recoveryReport: CONTROLLED_RECOVERY_DEMO,
    diagnostics: DEMO_DIAGNOSTICS,

    vault: {
      status: 'locked',
      cipher: 'AES-256-GCM',
      keyDerivation: 'Argon2id (Backend Managed)',
      sessionId: null,
      unlockedAt: null,
      autoLockMinutes: 15,
      blockExternalSensitiveContext: true,
      enforceLocalOnlyOnLock: true,
      clipboardClearSeconds: 30,

      backendEnforcedNote:
        'Live authentication is handled by FastAPI. Passwords and session tokens are never persisted by this store. Automatic session expiration and other policy enforcement remain pending.',
    },

    vaultBusy: false,
    vaultError: null,
    vaultTestMode: null,

    threads: DEMO_THREADS,
    activeThreadId: DEMO_THREADS[0].id,
    events: DEMO_SYSTEM_EVENTS,
    apiLogs: [],


    // ======================================
    // WORKSPACE & BOOT
    // ======================================

    completeBoot: (mode) => {

      playMechanicalTone(
        'confirm',
        get().soundEnabled
      );

      get().setDataMode(mode);

      set({ booted: true });
    },


    returnToBoot: () => {

      if (
        get().vaultBusy ||
        nexusApi.hasSession() ||
        (
          get().dataMode === 'live' &&
          get().vault.status === 'unlocked'
        )
      ) {

        reportVaultError(
          'Lock the live vault before returning to boot.'
        );

        return;
      }

      playMechanicalTone('click', get().soundEnabled);

      set({ booted: false });
    },


    setActiveModule: (moduleId) => {

      playMechanicalTone('click', get().soundEnabled);

      set({ activeModule: moduleId });
    },


    setDataMode: (mode) => {

      if (mode === get().dataMode) return;

      if (
        get().vaultBusy ||
        nexusApi.hasSession() ||
        (
          get().dataMode === 'live' &&
          get().vault.status === 'unlocked'
        )
      ) {

        reportVaultError(
          'Lock the live vault before switching data modes.'
        );

        return;
      }

      playMechanicalTone('relay', get().soundEnabled);

      nexusWs.disconnect();

      markVaultLocked();

      set({
        vaultError: null,
        vaultTestMode: null,
        wsStatus: 'disconnected',
        apiLogs: [],
      });

      if (mode === 'simulated') {

        set({
          dataMode: 'simulated',
          device: DEMO_DEVICE,
          models: DEMO_MODELS,
          memories: DEMO_MEMORIES,
          checkpoints: DEMO_CHECKPOINTS,
          activeCheckpointId: DEMO_CHECKPOINTS[0].id,

          migration: DEMO_MIGRATION_JOB,
          recoveryReport: CONTROLLED_RECOVERY_DEMO,
          diagnostics: DEMO_DIAGNOSTICS,

          threads: DEMO_THREADS,
          activeThreadId: DEMO_THREADS[0].id,
          events: DEMO_SYSTEM_EVENTS,
        });

        get().pushEvent({
          module: 'device-control',
          level: 'info',
          message:
            'Switched to Simulated Demonstration Mode.',
        });

        return;
      }

      // Never carry demo memories into live mode.

      set({
        dataMode: 'live',

        device: {
          ...LIVE_DISCONNECTED_DEVICE,
          endpointUrl: get().backendUrl,
        },

        models: [],
        memories: [],
        checkpoints: [],
        activeCheckpointId: '',
        threads: [],
        activeThreadId: '',
        events: [],

        migration: DEMO_MIGRATION_JOB,
        recoveryReport: CONTROLLED_RECOVERY_DEMO,

        diagnostics: UNAVAILABLE_DIAGNOSTICS,

        localOnlyMode: true,
        routingStrategy: 'local-only',
        activeModelId: 'ollama/qwen2.5:1.5b',
      });

      get().pushEvent({
        module: 'api',
        level: 'info',
        message:
          'Live Backend Mode enabled. Vault authentication required.',
      });

      void get().probeLiveDevice();
    },


    setBackendEndpoints: (restUrl, wsUrl) => {

      if (
        get().vaultBusy ||
        nexusApi.hasSession() ||
        (
          get().dataMode === 'live' &&
          get().vault.status === 'unlocked'
        )
      ) {

        reportVaultError(
          'Lock the vault before changing backend endpoints.'
        );

        return;
      }

      nexusApi.setBaseUrl(restUrl);
      nexusWs.setUrl(wsUrl);

      set((state) => ({
        backendUrl: restUrl,
        wsUrl,

        device: {
          ...state.device,
          endpointUrl: restUrl,
        },
      }));

      persistCurrent();

      get().pushEvent({
        module: 'api',
        level: 'info',
        message: 'Backend endpoints updated.',
      });
    },


    setWsStatus: (wsStatus) => set({ wsStatus }),


    setCommandPaletteOpen: (open) => {

      playMechanicalTone('click', get().soundEnabled);

      set({ commandPaletteOpen: open });
    },


    toggleFocusMode: () => {

      playMechanicalTone('click', get().soundEnabled);

      set((s) => ({ focusMode: !s.focusMode }));

      persistCurrent();
    },


    togglePrivacyMode: () => {

      playMechanicalTone('relay', get().soundEnabled);

      set((s) => ({ privacyMode: !s.privacyMode }));

      persistCurrent();
    },


    toggleResearchMode: () => {

      playMechanicalTone('click', get().soundEnabled);

      set((s) => ({ researchMode: !s.researchMode }));

      persistCurrent();
    },


    toggleTerminal: () => {

      playMechanicalTone('click', get().soundEnabled);

      set((s) => ({ terminalOpen: !s.terminalOpen }));

      persistCurrent();
    },


    setTerminalHeight: (height) => {

      const clamped = Math.max(
        140,
        Math.min(460, Math.round(height))
      );

      set({ terminalHeight: clamped });

      persistCurrent();
    },


    toggleSound: () => {

      const next = !get().soundEnabled;

      set({ soundEnabled: next });

      persistCurrent();

      if (next) {
        playMechanicalTone('confirm', true);
      }
    },


    toggleReducedMotion: () => {

      set((s) => ({
        reducedMotion: !s.reducedMotion,
      }));

      persistCurrent();
    },


    toggleSidebar: () => {

      playMechanicalTone('click', get().soundEnabled);

      set((s) => ({
        sidebarCollapsed: !s.sidebarCollapsed,
      }));
    },


    updateFloatingPanel: (id, patch) => {

      set((s) => ({
        floatingPanels: {
          ...s.floatingPanels,

          [id]: {
            ...(
              s.floatingPanels[id] || {
                id,
                x: 16,
                y: 16,
                width: 292,
                height: 200,
                visible: true,
              }
            ),

            ...patch,
          },
        },
      }));

      persistCurrent();
    },


    resetLayout: () => {

      playMechanicalTone('relay', get().soundEnabled);

      set({
        floatingPanels: DEFAULT_FLOATING_PANELS,
        focusMode: false,
        sidebarCollapsed: false,
        terminalHeight: 220,
      });

      persistCurrent();
    },


    // ======================================
    // MODEL MANAGEMENT
    // ======================================

    setActiveModel: (modelId) => {

      playMechanicalTone('click', get().soundEnabled);

      set({ activeModelId: modelId });

      get().pushEvent({
        module: 'intelligence-network',
        level: 'info',
        message: `Active model switched to ${modelId}.`,
      });
    },


    setLocalOnlyMode: (val) => {

      playMechanicalTone('relay', get().soundEnabled);

      set((s) => ({
        localOnlyMode: val,

        routingStrategy: val
          ? 'local-only'
          : s.routingStrategy === 'local-only'
            ? 'privacy-first'
            : s.routingStrategy,

        activeModelId: val
          ? 'ollama/qwen2.5:1.5b'
          : s.activeModelId,
      }));

      get().pushEvent({
        module: 'intelligence-network',
        level: 'security',
        message: val
          ? 'Local-only routing preference enabled.'
          : 'Local-only routing preference disabled.',
      });
    },


    setAutoRouting: (val) => {

      playMechanicalTone('click', get().soundEnabled);

      set({ autoRouting: val });
    },


    setRoutingStrategy: (strategy) => {

      playMechanicalTone('click', get().soundEnabled);

      set({
        routingStrategy: strategy,
        localOnlyMode: strategy === 'local-only',
      });
    },


    refreshModelsFromBackend: async () => {

      if (get().dataMode === 'simulated') {

        set({ models: DEMO_MODELS });

        get().pushEvent({
          module: 'intelligence-network',
          level: 'info',
          message:
            'Model inventory refreshed from demonstration data.',
        });

        return;
      }

      try {

        const res = await nexusApi.getModels();

        if (get().dataMode !== 'live') return;

        set({ models: res.models });

        get().pushEvent({
          module: 'intelligence-network',
          level: 'info',
          message:
            `Loaded ${res.models.length} backend-supplied models.`,
        });

      } catch {

        if (get().dataMode !== 'live') return;

        set({ models: [] });

        get().pushEvent({
          module: 'intelligence-network',
          level: 'error',
          message:
            'Model availability could not be fetched from FastAPI.',
        });
      }
    },


    // ======================================
    // MEMORY ACTIONS
    // General live editing remains disabled.
    // ======================================

    updateMemory: (id, patch) => {

      if (!demoWriteAllowed()) return;

      playMechanicalTone('confirm', get().soundEnabled);

      const updatedAt = new Date().toISOString();

      set((s) => ({
        memories: s.memories.map((m) =>
          m.id === id
            ? { ...m, ...patch, updatedAt }
            : m
        ),
      }));

      get().pushEvent({
        module: 'memory-matrix',
        level: 'info',
        message: `Demo memory ${id} updated.`,
      });
    },


    deleteMemory: (id) => {

      if (!demoWriteAllowed()) return;

      playMechanicalTone('warn', get().soundEnabled);

      set((s) => ({
        memories: s.memories.filter(
          (m) => m.id !== id
        ),
      }));

      get().pushEvent({
        module: 'memory-matrix',
        level: 'warn',
        message: `Demo memory ${id} removed.`,
      });
    },


    addMemory: (memory) => {

      if (!demoWriteAllowed()) return;

      playMechanicalTone('confirm', get().soundEnabled);

      const now = new Date().toISOString();

      const id =
        `mem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

      set((s) => ({
        memories: [
          {
            ...memory,
            id,
            extractedAt: now,
            updatedAt: now,
          },
          ...s.memories,
        ],
      }));

      get().pushEvent({
        module: 'memory-matrix',
        level: 'info',
        message: `Added demo memory ${id}.`,
      });
    },


    // ======================================
    // CHECKPOINT ACTIONS
    // ======================================

    createCheckpoint: (payload) => {

      if (!demoWriteAllowed()) return;

      playMechanicalTone('confirm', get().soundEnabled);

      const id =
        `chk-obs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

      const created: TaskCheckpoint = {
        ...payload,
        id,
        createdAt: new Date().toISOString(),
        retentionVerified: null,
        isDemo: true,
      };

      set((s) => ({
        checkpoints: [
          created,
          ...s.checkpoints,
        ],
        activeCheckpointId: id,
      }));

      get().pushEvent({
        module: 'cognitive-state',
        level: 'info',
        message: `Created demo checkpoint ${id}.`,
      });
    },


    setActiveCheckpoint: (id) => {

      playMechanicalTone('click', get().soundEnabled);

      set({ activeCheckpointId: id });
    },


    // ======================================
    // MIGRATION ACTIONS
    // ======================================

    updateMigration: (patch) => {

      if (!demoWriteAllowed()) return;

      set((s) => ({
        migration: {
          ...s.migration,
          ...patch,
        },
      }));
    },


    toggleMigrationPacketItem: (itemId) => {

      if (!demoWriteAllowed()) return;

      playMechanicalTone('click', get().soundEnabled);

      set((s) => ({
        migration: {
          ...s.migration,

          packetItems: s.migration.packetItems.map(
            (item) =>
              item.id === itemId
                ? { ...item, included: !item.included }
                : item
          ),
        },
      }));
    },


    setMigrationStage: (stage) => {

      if (!demoWriteAllowed()) return;

      playMechanicalTone('relay', get().soundEnabled);

      set((s) => ({
        migration: {
          ...s.migration,
          stage,
        },
      }));
    },


    resetMigration: () => {

      if (!demoWriteAllowed()) return;

      playMechanicalTone('click', get().soundEnabled);

      set({
        migration: { ...DEMO_MIGRATION_JOB },
      });
    },


    // ======================================
    // CHAT ACTIONS
    // ======================================

    setActiveThread: (threadId) => {

      playMechanicalTone('click', get().soundEnabled);

      set({ activeThreadId: threadId });
    },


    createThread: (title) => {

      if (
        get().dataMode === 'live' &&
        (
          get().vault.status !== 'unlocked' ||
          !nexusApi.hasSession() ||
          get().vaultBusy
        )
      ) {
        return '';
      }

      const id =
        `thread-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

      const thread: ConversationThread = {
        id,

        title:
          title ||
          `Session ${get().threads.length + 1}`,

        updatedAt: new Date().toISOString(),
        activeCheckpointId: get().activeCheckpointId,
        messages: [],
      };

      set((s) => ({
        threads: [
          thread,
          ...s.threads,
        ],
        activeThreadId: id,
      }));

      return id;
    },


    appendMessage: (threadId, msg) => {

      if (
        get().dataMode === 'live' &&
        (
          get().vault.status !== 'unlocked' ||
          !nexusApi.hasSession() ||
          get().vaultBusy
        )
      ) return;

      set((s) => ({
        threads: s.threads.map((t) =>
          t.id === threadId
            ? {
                ...t,
                updatedAt: new Date().toISOString(),
                messages: [...t.messages, msg],
              }
            : t
        ),
      }));
    },


    updateMessage: (
      threadId,
      messageId,
      patch
    ) => {

      if (
        get().dataMode === 'live' &&
        (
          get().vault.status !== 'unlocked' ||
          !nexusApi.hasSession() ||
          get().vaultBusy
        )
      ) return;

      set((s) => ({
        threads: s.threads.map((t) =>
          t.id === threadId
            ? {
                ...t,

                messages: t.messages.map((m) =>
                  m.id === messageId
                    ? { ...m, ...patch }
                    : m
                ),
              }
            : t
        ),
      }));
    },


    // ======================================
    // REAL VAULT AUTHENTICATION
    // ======================================

    unlockVaultSession: async (
      passphrase,
      recoverExisting = false
    ) => {

      if (get().vaultBusy) return false;

      set({ vaultError: null });


      // Simulated mode never contacts the
      // real authentication backend.

      if (get().dataMode === 'simulated') {

        if (recoverExisting) {

          reportVaultError(
            'Session recovery requires Live Backend Mode.'
          );

          return false;
        }

        set((s) => ({
          vault: {
            ...s.vault,
            status: 'unlocked',
            sessionId: null,
            unlockedAt: new Date().toISOString(),
          },

          vaultTestMode: null,
        }));

        get().pushEvent({
          module: 'encrypted-vault',
          level: 'info',
          message:
            'Simulated vault unlocked. No real authentication performed.',
        });

        return true;
      }


      // Validate authentication request.

      if (!passphrase.length) {

        reportVaultError(
          'Enter your master password.'
        );

        return false;
      }


      // Do not replace a session already
      // held by this API client.

      if (nexusApi.hasSession()) {

        reportVaultError(
          'An authenticated session is already active. Verify or lock the current session first.'
        );

        return false;
      }


      set({
        vaultBusy: true,
        vaultError: null,
      });


      try {

        // Verify actual backend state.

        const status =
          await nexusApi.getVaultStatus();


        if (status.testMode !== true) {

          throw new Error(
            'Authentication is restricted to the development test vault.'
          );
        }


        if (
          recoverExisting &&
          !status.unlocked
        ) {

          throw new Error(
            'The backend vault is locked. Use normal authentication.'
          );
        }


        if (
          !recoverExisting &&
          status.unlocked
        ) {

          throw new Error(
            'An existing backend session was detected. Recover the session using your master password.'
          );
        }


        // Authenticate normally or recover
        // an existing backend session.

        const result = recoverExisting

          ? await nexusApi.recoverVault(passphrase)

          : await nexusApi.unlockVault(passphrase);


        if (
          result.unlocked !== true ||
          result.testMode !== true ||
          !nexusApi.hasSession()
        ) {

          throw new Error(
            'Backend authentication was not confirmed.'
          );
        }


        // Public unlocked status alone is
        // not sufficient. Verify the token.

        const summary =
          await nexusApi.getVaultSummary();


        if (summary.unlocked !== true) {

          throw new Error(
            'Authenticated session could not be verified.'
          );
        }


        // Clear previous frontend session data.

        clearLiveData();


        // Store only non-secret metadata.

        set((s) => ({
          vault: {
            ...s.vault,
            status: 'unlocked',
            sessionId: null,
            unlockedAt: new Date().toISOString(),
          },

          vaultTestMode: result.testMode,
          vaultError: null,

          localOnlyMode: true,
          autoRouting: false,
          routingStrategy: 'local-only',
          activeModelId: 'ollama/qwen2.5:1.5b',
        }));


        playMechanicalTone(
          'confirm',
          get().soundEnabled
        );


        get().pushEvent({
          module: 'encrypted-vault',
          level: 'security',

          message: recoverExisting
            ? 'Vault session recovered successfully. Previous session revoked.'
            : 'Master password authenticated by FastAPI.',
        });


        return true;


      } catch (error) {

        markVaultLocked();

        reportVaultError(
          getErrorMessage(error)
        );

        return false;


      } finally {

        set({ vaultBusy: false });
      }
    },


    // ======================================
    // SECURE SESSION RECOVERY
    // ======================================

    recoverVaultSession: async (passphrase) => {

      if (get().dataMode !== 'live') {

        reportVaultError(
          'Session recovery requires Live Backend Mode.'
        );

        return false;
      }

      return await get().unlockVaultSession(
        passphrase,
        true
      );
    },


    // ======================================
    // REAL VAULT LOCKING
    // ======================================

    lockVaultSession: async () => {

      if (get().vaultBusy) return false;

      set({
        vaultBusy: true,
        vaultError: null,
      });

      try {

        if (get().dataMode === 'live') {

          if (nexusApi.hasSession()) {

            const result =
              await nexusApi.lockVault();

            if (result.unlocked !== false) {

              throw new Error(
                'Backend locking was not confirmed.'
              );
            }

          } else {

            const status =
              await nexusApi.getVaultStatus();

            if (status.unlocked) {

              throw new Error(
                'Backend is unlocked but this browser has no valid session. Recover the session using your master password before locking the vault.'
              );
            }
          }
        }

        markVaultLocked();

        playMechanicalTone(
          'relay',
          get().soundEnabled
        );

        get().pushEvent({
          module: 'encrypted-vault',
          level: 'security',

          message:
            get().dataMode === 'live'
              ? 'Backend vault locked. Session access revoked.'
              : 'Simulated vault locked.',
        });

        return true;

      } catch (error) {

        // Hide protected records without
        // claiming backend locking succeeded.

        markVaultLocked();

        reportVaultError(
          'Backend locking not confirmed. ' +
          getErrorMessage(error)
        );

        return false;

      } finally {

        set({ vaultBusy: false });
      }
    },


    // ======================================
    // VERIFY CURRENT SESSION
    // ======================================

    refreshVaultSession: async () => {

      if (get().dataMode !== 'live') {

        return get().vault.status === 'unlocked';
      }

      if (get().vaultBusy) return false;

      set({
        vaultBusy: true,
        vaultError: null,
      });

      try {

        const status =
          await nexusApi.getVaultStatus();

        set({
          vaultTestMode: status.testMode,
        });


        if (!status.unlocked) {

          // Protected HTTP 401 clears
          // stale API client tokens.

          if (nexusApi.hasSession()) {

            try {

              await nexusApi.getVaultSummary();

            } catch {

              // Backend reports a locked vault.
            }
          }

          markVaultLocked();

          return false;
        }


        if (!nexusApi.hasSession()) {

          markVaultLocked();

          reportVaultError(
            'An existing backend session was detected. Re-enter your master password to securely recover access without restarting FastAPI.'
          );

          return false;
        }


        // Verify actual authenticated access.

        const summary =
          await nexusApi.getVaultSummary();

        if (summary.unlocked !== true) {

          throw new Error(
            'Authenticated session could not be verified.'
          );
        }


        set((s) => ({
          vault: {
            ...s.vault,
            status: 'unlocked',
            sessionId: null,

            unlockedAt:
              s.vault.unlockedAt ||
              new Date().toISOString(),
          },
        }));

        return true;


      } catch (error) {

        markVaultLocked();

        reportVaultError(
          getErrorMessage(error)
        );

        return false;


      } finally {

        set({ vaultBusy: false });
      }
    },


    clearVaultError: () => {

      set({ vaultError: null });
    },


    updateVaultPolicy: (patch) => {

      playMechanicalTone(
        'click',
        get().soundEnabled
      );

      set((s) => ({
        vault: {
          ...s.vault,
          ...patch,
        },
      }));
    },


    // ======================================
    // DEVICE MANAGEMENT
    // ======================================

    transitionDeviceState: (next, detail) => {

      const current = get().device.state;

      if (
        !canTransitionDeviceState(
          current,
          next
        )
      ) {
        return false;
      }

      playMechanicalTone(
        next === 'error' ? 'warn' : 'relay',
        get().soundEnabled
      );

      set((s) => ({
        device: {
          ...s.device,
          state: next,

          lastHeartbeat:
            next === 'ready' ||
            next === 'authenticated' ||
            next === 'detected'
              ? new Date().toISOString()
              : s.device.lastHeartbeat,

          errorMessage:
            next === 'error'
              ? detail || 'Hardware interface fault.'
              : null,
        },
      }));

      get().pushEvent({
        module: 'device-control',

        level:
          next === 'error'
            ? 'error'
            : 'info',

        message:
          `Device state transitioned: ${current} -> ${next}.`,

        detail,
      });

      return true;
    },


    probeLiveDevice: async () => {

      if (get().dataMode !== 'live') return;

      set((s) => ({
        device: {
          ...s.device,
          state: 'connecting',
          errorMessage: null,
        },
      }));

      try {

        const info =
          await nexusApi.getDeviceStatus();

        if (get().dataMode !== 'live') return;

        set({
          device: {
            ...info,
            isDemo: false,
          },
        });


        // WebSocket integration remains on hold.
        // No private vault events are transmitted.

        await get().refreshModelsFromBackend();

        if (get().dataMode !== 'live') return;


        try {

          const diag =
            await nexusApi.getDiagnostics();

          if (get().dataMode !== 'live') return;

          set({
            diagnostics: {
              ...diag,
              isDemo: false,
            },
          });

        } catch {

          if (get().dataMode !== 'live') return;

          set({
            diagnostics: UNAVAILABLE_DIAGNOSTICS,
          });
        }


        if (get().dataMode === 'live') {

          await get().refreshVaultSession();
        }


      } catch {

        if (get().dataMode !== 'live') return;

        set((s) => ({
          device: {
            ...LIVE_DISCONNECTED_DEVICE,
            endpointUrl: s.backendUrl,
            state: 'disconnected',

            errorMessage:
              'Local FastAPI hardware service unavailable.',
          },

          diagnostics: UNAVAILABLE_DIAGNOSTICS,
        }));
      }
    },


    // ======================================
    // EVENTS AND API LOGS
    // ======================================

    pushEvent: (event) => {

      const entry: SystemEvent = {
        ...event,

        id:
          `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,

        timestamp: nowTimeLabel(),
      };

      set((s) => ({
        events: [
          entry,
          ...s.events,
        ].slice(0, 80),
      }));
    },


    pushApiLog: (log) => {

      set((s) => ({
        apiLogs: [
          log,
          ...s.apiLogs,
        ].slice(0, 60),
      }));
    },


    clearApiLogs: () => set({
      apiLogs: [],
    }),
  };
});
