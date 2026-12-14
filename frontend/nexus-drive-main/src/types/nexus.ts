export type ModuleId =
  | 'cognitive-core'
  | 'neural-interface'
  | 'memory-matrix'
  | 'intelligence-network'
  | 'cognitive-state'
  | 'intelligence-transfer'
  | 'reconstruction-lab'
  | 'system-diagnostics'
  | 'encrypted-vault'
  | 'device-control';

export interface ModuleDefinition {
  id: ModuleId;
  code: string;
  name: string;
  shortName: string;
  subtitle: string;
  nodeLabel?: string;
}

export type DataSourceMode = 'simulated' | 'live';

export type DeviceConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'detected'
  | 'authenticated'
  | 'locked'
  | 'ready'
  | 'error';

export interface DeviceInfo {
  state: DeviceConnectionState;
  hardwareId: string | null;
  model: string | null;
  firmwareVersion: string | null;
  transport: 'USB-C Serial' | 'Local LAN' | 'Loopback' | 'Unavailable';
  endpointUrl: string;
  lastHeartbeat: string | null;
  errorMessage: string | null;
  isDemo: boolean;
}

export type MemoryCategory =
  | 'preference'
  | 'project'
  | 'decision'
  | 'constraint'
  | 'identity'
  | 'fact';

export interface MemoryRecord {
  id: string;
  category: MemoryCategory;
  title: string;
  content: string;
  semanticScore: number; // 0.00 - 1.00
  sourceType: 'conversation' | 'checkpoint' | 'manual' | 'extraction';
  sourceRef: string;
  extractedAt: string;
  updatedAt: string;
  verified: boolean;
  sensitive: boolean;
  isDemo?: boolean;
}

export type ModelProvider = 'ollama-local' | 'openrouter';

export type RoutingStrategy =
  | 'local-only'
  | 'auto-balanced'
  | 'privacy-first'
  | 'capability-priority';

export interface ModelInfo {
  id: string;
  name: string;
  provider: ModelProvider;
  location: 'local' | 'external';
  parameterScale: string;
  contextWindow: number;
  available: boolean;
  connectionStatus: 'ready' | 'standby' | 'offline' | 'error';
  latencyMs: number | null;
  errorDetail: string | null;
  privacyTier: 'on-device' | 'external-authorized';
  isDemo?: boolean;
}

export interface TaskCheckpoint {
  id: string;
  projectName: string;
  objective: string;
  establishedDecisions: string[];
  completedTasks: string[];
  pendingTasks: string[];
  constraints: string[];
  sourceModel: string;
  createdAt: string;
  retentionVerified: boolean | null;
  isDemo?: boolean;
}

export interface CheckpointDiff {
  baseId: string;
  compareId: string;
  decisionsAdded: string[];
  decisionsRemoved: string[];
  completedAdded: string[];
  pendingAdded: string[];
  pendingResolved: string[];
  constraintsAdded: string[];
  constraintsRemoved: string[];
}

export type MigrationStageId =
  | 'extract'
  | 'prepare'
  | 'approve'
  | 'verify'
  | 'recover';

export interface ContextPacketItem {
  id: string;
  label: string;
  category: MemoryCategory | 'checkpoint';
  preview: string;
  sensitive: boolean;
  included: boolean;
}

export interface MigrationJob {
  id: string;
  sourceModelId: string;
  targetModelId: string;
  checkpointId: string;
  stage: MigrationStageId;
  externalApprovalGranted: boolean;
  packetItems: ContextPacketItem[];
  verificationStatus: 'pending' | 'partial-loss' | 'verified' | 'recovered';
  initialRetentionPct: number | null;
  finalRetentionPct: number | null;
  startedAt: string;
  completedAt: string | null;
  isDemo?: boolean;
}

export interface RecoveryFactItem {
  id: string;
  statement: string;
  status: 'retained' | 'missing' | 'recovered' | 'unexpected';
  attemptRecovered: number | null;
  sourceRef: string;
}

export interface RecoveryReport {
  id: string;
  experimentLabel: string;
  disclaimer: string;
  isDemo: boolean;
  sourceModel: string;
  targetModel: string;
  checkpointRef: string;
  initialRetentionPct: number;
  finalRetentionPct: number;
  improvementPercentagePoints: number;
  recoveredFactsCount: number;
  recoveryAttempts: number;
  verificationStatus: 'verified-after-recovery' | 'pending' | 'failed';
  facts: RecoveryFactItem[];
  executedAt: string;
}

export interface VaultState {
  status: 'locked' | 'unlocked' | 'unavailable';
  cipher: 'AES-256-GCM';
  keyDerivation: 'Argon2id (Backend Managed)';
  sessionId: string | null;
  unlockedAt: string | null;
  autoLockMinutes: number;
  blockExternalSensitiveContext: boolean;
  enforceLocalOnlyOnLock: boolean;
  clipboardClearSeconds: number;
  backendEnforcedNote: string;
}

export interface TelemetryMetric {
  value: number | null;
  unit: string;
  status: 'nominal' | 'elevated' | 'critical' | 'unavailable';
  note?: string;
}

export interface SystemDiagnosticsSnapshot {
  isDemo: boolean;
  sampledAt: string | null;
  cpuUsage: TelemetryMetric;
  ramUsage: TelemetryMetric;
  storageUsage: TelemetryMetric;
  deviceTemp: TelemetryMetric;
  inferenceSpeed: TelemetryMetric;
  connectivity: {
    backendHttp: 'connected' | 'offline' | 'simulated';
    backendWs: 'connected' | 'disconnected' | 'reconnecting' | 'simulated';
    ollamaLocal: 'available' | 'unavailable' | 'simulated';
    openRouter: 'configured' | 'unavailable' | 'simulated';
  };
  uptimeSeconds: number | null;
  history: Array<{
    timestamp: string;
    cpuPct: number | null;
    ramPct: number | null;
    tokPerSec: number | null;
  }>;
}

export type SystemEventLevel = 'info' | 'warn' | 'error' | 'security';

export interface SystemEvent {
  id: string;
  timestamp: string;
  module: ModuleId | 'boot' | 'ws' | 'api';
  level: SystemEventLevel;
  message: string;
  detail?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  modelId: string;
  timestamp: string;
  memorySources?: Array<{
    id: string;
    title: string;
    category: MemoryCategory;
    score: number;
  }>;
  externalContextApproved?: boolean;
  cancelled?: boolean;
  error?: string;
}

export interface ConversationThread {
  id: string;
  title: string;
  updatedAt: string;
  activeCheckpointId: string | null;
  messages: ChatMessage[];
}

export interface BootStep {
  id: string;
  label: string;
  endpoint: string;
  status: 'pending' | 'running' | 'completed' | 'warning' | 'error';
  detail: string;
}

export interface FloatingPanelLayout {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
}
