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
import { nexusApi, type ApiRequestLog } from '../services/apiClient';
import { nexusWs, type WsConnectionStatus } from '../services/wsClient';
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
import { canTransitionDeviceState, sanitizePersistedState } from '../utils/nexusLogic';
import { playMechanicalTone } from '../utils/sound';

const STORAGE_KEY = 'nexusdrive_obsidian_workspace_prefs_v1';

const DEFAULT_FLOATING_PANELS: Record<string, FloatingPanelLayout> = {
  'core-diagnostics': { id: 'core-diagnostics', x: 16, y: 16, width: 292, height: 224, visible: true },
  'core-model': { id: 'core-model', x: 16, y: 256, width: 292, height: 196, visible: true },
  'core-events': { id: 'core-events', x: 16, y: 468, width: 292, height: 204, visible: true },
};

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

function loadPersistedPreferences(): Partial<PersistedPreferences> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedPreferences>;
  } catch {
    return {};
  }
}

function savePersistedPreferences(prefs: PersistedPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = sanitizePersistedState(prefs as unknown as Record<string, unknown>);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
}

function nowTimeLabel(): string {
  return new Date().toTimeString().slice(0, 8);
}

interface NexusStore {
  // Boot & workspace shell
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

  // Core domain state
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

  threads: ConversationThread[];
  activeThreadId: string;
  events: SystemEvent[];
  apiLogs: ApiRequestLog[];

  // Actions
  completeBoot: (mode: DataSourceMode) => void;
  returnToBoot: () => void;
  setActiveModule: (moduleId: ModuleId) => void;
  setDataMode: (mode: DataSourceMode) => void;
  setBackendEndpoints: (restUrl: string, wsUrl: string) => void;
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
  updateFloatingPanel: (id: string, patch: Partial<FloatingPanelLayout>) => void;
  resetLayout: () => void;

  // Domain actions
  setActiveModel: (modelId: string) => void;
  setLocalOnlyMode: (val: boolean) => void;
  setAutoRouting: (val: boolean) => void;
  setRoutingStrategy: (strategy: RoutingStrategy) => void;
  refreshModelsFromBackend: () => Promise<void>;

  updateMemory: (
    id: string,
    patch: Partial<Pick<MemoryRecord, 'title' | 'content' | 'category' | 'sensitive'>>
  ) => void;
  deleteMemory: (id: string) => void;
  addMemory: (memory: Omit<MemoryRecord, 'id' | 'extractedAt' | 'updatedAt'>) => void;

  createCheckpoint: (
    payload: Omit<TaskCheckpoint, 'id' | 'createdAt' | 'retentionVerified'>
  ) => void;
  setActiveCheckpoint: (id: string) => void;

  updateMigration: (patch: Partial<MigrationJob>) => void;
  toggleMigrationPacketItem: (itemId: string) => void;
  setMigrationStage: (stage: MigrationStageId) => void;
  resetMigration: () => void;

  // Chat actions
  setActiveThread: (threadId: string) => void;
  createThread: (title?: string) => string;
  appendMessage: (threadId: string, msg: ChatMessage) => void;
  updateMessage: (threadId: string, messageId: string, patch: Partial<ChatMessage>) => void;

  // Vault actions (NEVER stores passphrase)
  unlockVaultSession: (sessionId: string) => void;
  lockVaultSession: () => void;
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

  // Device actions
  transitionDeviceState: (next: DeviceConnectionState, detail?: string) => boolean;
  probeLiveDevice: () => Promise<void>;

  // Logs & events
  pushEvent: (event: Omit<SystemEvent, 'id' | 'timestamp'>) => void;
  pushApiLog: (log: ApiRequestLog) => void;
  clearApiLogs: () => void;
}

const persisted = loadPersistedPreferences();

const initialBackendUrl = persisted.backendUrl || nexusApi.getBaseUrl();
const initialWsUrl = persisted.wsUrl || nexusWs.getUrl();
nexusApi.setBaseUrl(initialBackendUrl);
nexusWs.setUrl(initialWsUrl);

const prefersReducedMotion =
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const hasAutostart =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('autostart') === '1';

export const useNexusStore = create<NexusStore>((set, get) => {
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
    reducedMotion: persisted.reducedMotion ?? prefersReducedMotion ?? false,
    sidebarCollapsed: false,
    floatingPanels: persisted.floatingPanels ?? DEFAULT_FLOATING_PANELS,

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
        'Master password authentication and live encrypted storage integration are executed by the Python FastAPI backend. Frontend never persists passphrases.',
    },

    threads: DEMO_THREADS,
    activeThreadId: DEMO_THREADS[0].id,
    events: DEMO_SYSTEM_EVENTS,
    apiLogs: [],

    completeBoot: (mode) => {
      playMechanicalTone('confirm', get().soundEnabled);
      set({ booted: true });
      get().setDataMode(mode);
    },

    returnToBoot: () => {
      playMechanicalTone('click', get().soundEnabled);
      set({ booted: false });
    },

    setActiveModule: (moduleId) => {
      playMechanicalTone('click', get().soundEnabled);
      set({ activeModule: moduleId });
    },

    setDataMode: (mode) => {
      playMechanicalTone('relay', get().soundEnabled);
      if (mode === 'simulated') {
        nexusWs.disconnect();
        set({
          dataMode: 'simulated',
          device: DEMO_DEVICE,
          models: DEMO_MODELS,
          memories: DEMO_MEMORIES,
          checkpoints: DEMO_CHECKPOINTS,
          diagnostics: DEMO_DIAGNOSTICS,
        });
        get().pushEvent({
          module: 'device-control',
          level: 'info',
          message: 'Switched to Simulated Demonstration Mode (explicitly labeled demo data).',
        });
      } else {
        set({
          dataMode: 'live',
          device: {
            ...LIVE_DISCONNECTED_DEVICE,
            endpointUrl: get().backendUrl,
          },
          models: [],
          diagnostics: UNAVAILABLE_DIAGNOSTICS,
        });
        get().pushEvent({
          module: 'api',
          level: 'warn',
          message: `Switched to Live Backend Mode (${get().backendUrl}). Probing FastAPI endpoints...`,
        });
        void get().probeLiveDevice();
      }
    },

    setBackendEndpoints: (restUrl, wsUrl) => {
      nexusApi.setBaseUrl(restUrl);
      nexusWs.setUrl(wsUrl);
      set((state) => ({
        backendUrl: restUrl,
        wsUrl,
        device: { ...state.device, endpointUrl: restUrl },
      }));
      persistCurrent();
      get().pushEvent({
        module: 'api',
        level: 'info',
        message: `Updated backend endpoints: REST ${restUrl}, WS ${wsUrl}`,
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
      const clamped = Math.max(140, Math.min(460, Math.round(height)));
      set({ terminalHeight: clamped });
      persistCurrent();
    },

    toggleSound: () => {
      const next = !get().soundEnabled;
      set({ soundEnabled: next });
      persistCurrent();
      if (next) playMechanicalTone('confirm', true);
    },

    toggleReducedMotion: () => {
      set((s) => ({ reducedMotion: !s.reducedMotion }));
      persistCurrent();
    },

    toggleSidebar: () => {
      playMechanicalTone('click', get().soundEnabled);
      set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed }));
    },

    updateFloatingPanel: (id, patch) => {
      set((s) => ({
        floatingPanels: {
          ...s.floatingPanels,
          [id]: {
            ...(s.floatingPanels[id] || { id, x: 16, y: 16, width: 292, height: 200, visible: true }),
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
        routingStrategy: val ? 'local-only' : s.routingStrategy === 'local-only' ? 'privacy-first' : s.routingStrategy,
        activeModelId: val ? 'ollama/qwen2.5:1.5b' : s.activeModelId,
      }));
      get().pushEvent({
        module: 'intelligence-network',
        level: 'security',
        message: val
          ? 'Local-Only Mode enabled. All external providers blocked.'
          : 'Local-Only Mode disabled. External providers require explicit transfer approval.',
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
          message: 'Model inventory refreshed from Simulated Demonstration Dataset.',
        });
        return;
      }
      try {
        const res = await nexusApi.getModels();
        set({ models: res.models });
        get().pushEvent({
          module: 'intelligence-network',
          level: 'info',
          message: `Loaded ${res.models.length} backend-supplied models.`,
        });
      } catch {
        set({ models: [] });
        get().pushEvent({
          module: 'intelligence-network',
          level: 'error',
          message: 'Model availability could not be fetched from local FastAPI backend.',
        });
      }
    },

    updateMemory: (id, patch) => {
      playMechanicalTone('confirm', get().soundEnabled);
      const updatedAt = new Date().toISOString();
      set((s) => ({
        memories: s.memories.map((m) =>
          m.id === id ? { ...m, ...patch, updatedAt } : m
        ),
      }));
      get().pushEvent({
        module: 'memory-matrix',
        level: 'info',
        message: `Memory ${id} updated.`,
      });
    },

    deleteMemory: (id) => {
      playMechanicalTone('warn', get().soundEnabled);
      set((s) => ({
        memories: s.memories.filter((m) => m.id !== id),
      }));
      get().pushEvent({
        module: 'memory-matrix',
        level: 'warn',
        message: `Memory ${id} removed from active matrix.`,
      });
    },

    addMemory: (memory) => {
      playMechanicalTone('confirm', get().soundEnabled);
      const now = new Date().toISOString();
      const id = `mem-${String(get().memories.length + 1).padStart(3, '0')}`;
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
        message: `Added memory record ${id} (${memory.category}).`,
      });
    },

    createCheckpoint: (payload) => {
      playMechanicalTone('confirm', get().soundEnabled);
      const id = `chk-obs-${String(get().checkpoints.length + 1).padStart(2, '0')}`;
      const created: TaskCheckpoint = {
        ...payload,
        id,
        createdAt: new Date().toISOString(),
        retentionVerified: null,
        isDemo: get().dataMode === 'simulated',
      };
      set((s) => ({
        checkpoints: [created, ...s.checkpoints],
        activeCheckpointId: id,
      }));
      get().pushEvent({
        module: 'cognitive-state',
        level: 'info',
        message: `Created task checkpoint ${id} for "${payload.projectName}".`,
      });
    },

    setActiveCheckpoint: (id) => {
      playMechanicalTone('click', get().soundEnabled);
      set({ activeCheckpointId: id });
    },

    updateMigration: (patch) => {
      set((s) => ({ migration: { ...s.migration, ...patch } }));
    },

    toggleMigrationPacketItem: (itemId) => {
      playMechanicalTone('click', get().soundEnabled);
      set((s) => ({
        migration: {
          ...s.migration,
          packetItems: s.migration.packetItems.map((item) =>
            item.id === itemId ? { ...item, included: !item.included } : item
          ),
        },
      }));
    },

    setMigrationStage: (stage) => {
      playMechanicalTone('relay', get().soundEnabled);
      set((s) => ({ migration: { ...s.migration, stage } }));
    },

    resetMigration: () => {
      playMechanicalTone('click', get().soundEnabled);
      set({ migration: { ...DEMO_MIGRATION_JOB } });
    },

    setActiveThread: (threadId) => {
      playMechanicalTone('click', get().soundEnabled);
      set({ activeThreadId: threadId });
    },

    createThread: (title) => {
      const id = `thread-${Date.now().toString(36)}`;
      const thread: ConversationThread = {
        id,
        title: title || `Session ${get().threads.length + 1}`,
        updatedAt: new Date().toISOString(),
        activeCheckpointId: get().activeCheckpointId,
        messages: [],
      };
      set((s) => ({
        threads: [thread, ...s.threads],
        activeThreadId: id,
      }));
      return id;
    },

    appendMessage: (threadId, msg) => {
      set((s) => ({
        threads: s.threads.map((t) =>
          t.id === threadId
            ? { ...t, updatedAt: new Date().toISOString(), messages: [...t.messages, msg] }
            : t
        ),
      }));
    },

    updateMessage: (threadId, messageId, patch) => {
      set((s) => ({
        threads: s.threads.map((t) =>
          t.id === threadId
            ? {
                ...t,
                messages: t.messages.map((m) =>
                  m.id === messageId ? { ...m, ...patch } : m
                ),
              }
            : t
        ),
      }));
    },

    unlockVaultSession: (sessionId) => {
      playMechanicalTone('confirm', get().soundEnabled);
      set((s) => ({
        vault: {
          ...s.vault,
          status: 'unlocked',
          sessionId,
          unlockedAt: new Date().toISOString(),
        },
      }));
      get().pushEvent({
        module: 'encrypted-vault',
        level: 'security',
        message: 'Encrypted Vault unlocked for active session (passphrase cleared from memory).',
      });
    },

    lockVaultSession: () => {
      playMechanicalTone('relay', get().soundEnabled);
      set((s) => ({
        vault: {
          ...s.vault,
          status: 'locked',
          sessionId: null,
          unlockedAt: null,
        },
        localOnlyMode: s.vault.enforceLocalOnlyOnLock ? true : s.localOnlyMode,
      }));
      get().pushEvent({
        module: 'encrypted-vault',
        level: 'security',
        message: 'Encrypted Vault locked and session token revoked.',
      });
    },

    updateVaultPolicy: (patch) => {
      playMechanicalTone('click', get().soundEnabled);
      set((s) => ({
        vault: { ...s.vault, ...patch },
      }));
    },

    transitionDeviceState: (next, detail) => {
      const current = get().device.state;
      if (!canTransitionDeviceState(current, next)) {
        return false;
      }
      playMechanicalTone(next === 'error' ? 'warn' : 'relay', get().soundEnabled);
      set((s) => ({
        device: {
          ...s.device,
          state: next,
          lastHeartbeat:
            next === 'ready' || next === 'authenticated' || next === 'detected'
              ? new Date().toISOString()
              : s.device.lastHeartbeat,
          errorMessage: next === 'error' ? detail || 'Hardware interface fault reported.' : null,
        },
      }));
      get().pushEvent({
        module: 'device-control',
        level: next === 'error' ? 'error' : 'info',
        message: `Device state transitioned: ${current} → ${next}.`,
        detail,
      });
      return true;
    },

    probeLiveDevice: async () => {
      set((s) => ({
        device: { ...s.device, state: 'connecting', errorMessage: null },
      }));
      try {
        const info = await nexusApi.getDeviceStatus();
        set({ device: { ...info, isDemo: false } });
        nexusWs.connect();
        await get().refreshModelsFromBackend();
        try {
          const diag = await nexusApi.getDiagnostics();
          set({ diagnostics: { ...diag, isDemo: false } });
        } catch {
          set({ diagnostics: UNAVAILABLE_DIAGNOSTICS });
        }
      } catch {
        set((s) => ({
          device: {
            ...LIVE_DISCONNECTED_DEVICE,
            endpointUrl: s.backendUrl,
            state: 'disconnected',
            errorMessage: `No FastAPI hardware service reachable at ${s.backendUrl}. Switch to Simulated Mode to test offline workflows.`,
          },
          diagnostics: UNAVAILABLE_DIAGNOSTICS,
        }));
      }
    },

    pushEvent: (event) => {
      const entry: SystemEvent = {
        ...event,
        id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowTimeLabel(),
      };
      set((s) => ({
        events: [entry, ...s.events].slice(0, 80),
      }));
    },

    pushApiLog: (log) => {
      set((s) => ({
        apiLogs: [log, ...s.apiLogs].slice(0, 60),
      }));
    },

    clearApiLogs: () => set({ apiLogs: [] }),
  };
});
