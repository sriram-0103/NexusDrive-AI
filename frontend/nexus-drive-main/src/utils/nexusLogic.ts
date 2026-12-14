import type {
  CheckpointDiff,
  ContextPacketItem,
  DeviceConnectionState,
  MemoryCategory,
  MemoryRecord,
  RecoveryFactItem,
  TaskCheckpoint,
} from '../types/nexus';

export interface MemoryFilterOptions {
  query: string;
  category: MemoryCategory | 'all';
  minScore?: number;
}

/**
 * Filter and rank memories strictly by lexical match, category, and semantic score.
 * Never fabricates relationships between stored memories.
 */
export function filterMemories(
  memories: MemoryRecord[],
  options: MemoryFilterOptions
): MemoryRecord[] {
  const normalizedQuery = options.query.trim().toLowerCase();
  const minScore = options.minScore ?? 0;

  return memories
    .filter((m) => {
      if (options.category !== 'all' && m.category !== options.category) {
        return false;
      }
      if (m.semanticScore < minScore) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      return (
        m.title.toLowerCase().includes(normalizedQuery) ||
        m.content.toLowerCase().includes(normalizedQuery) ||
        m.sourceRef.toLowerCase().includes(normalizedQuery) ||
        m.category.toLowerCase().includes(normalizedQuery)
      );
    })
    .sort((a, b) => b.semanticScore - a.semanticScore);
}

/**
 * Group memories strictly by their factual category anchor (zero invented memory-to-memory edges).
 */
export function groupMemoriesByCategory(
  memories: MemoryRecord[]
): Record<MemoryCategory, MemoryRecord[]> {
  const grouped: Record<MemoryCategory, MemoryRecord[]> = {
    identity: [],
    preference: [],
    project: [],
    decision: [],
    constraint: [],
    fact: [],
  };

  for (const memory of memories) {
    grouped[memory.category].push(memory);
  }
  return grouped;
}

/**
 * Compare two task checkpoints and produce an exact structural diff.
 */
export function compareCheckpoints(
  base: TaskCheckpoint,
  compare: TaskCheckpoint
): CheckpointDiff {
  const baseDecisions = new Set(base.establishedDecisions);
  const compareDecisions = new Set(compare.establishedDecisions);
  const baseCompleted = new Set(base.completedTasks);
  const basePending = new Set(base.pendingTasks);
  const comparePending = new Set(compare.pendingTasks);
  const baseConstraints = new Set(base.constraints);
  const compareConstraints = new Set(compare.constraints);

  return {
    baseId: base.id,
    compareId: compare.id,
    decisionsAdded: compare.establishedDecisions.filter((d) => !baseDecisions.has(d)),
    decisionsRemoved: base.establishedDecisions.filter((d) => !compareDecisions.has(d)),
    completedAdded: compare.completedTasks.filter((t) => !baseCompleted.has(t)),
    pendingAdded: compare.pendingTasks.filter((t) => !basePending.has(t)),
    pendingResolved: base.pendingTasks.filter((t) => !comparePending.has(t)),
    constraintsAdded: compare.constraints.filter((c) => !baseConstraints.has(c)),
    constraintsRemoved: base.constraints.filter((c) => !compareConstraints.has(c)),
  };
}

/**
 * Calculate retention measurements from verified/recovered facts.
 */
export function calculateRetentionMetrics(
  facts: RecoveryFactItem[],
  recoveryAttempts: number
): {
  totalExpected: number;
  initialRetainedCount: number;
  recoveredCount: number;
  missingCount: number;
  unexpectedCount: number;
  initialRetentionPct: number;
  finalRetentionPct: number;
  improvementPercentagePoints: number;
  recoveryAttempts: number;
} {
  const expectedFacts = facts.filter((f) => f.status !== 'unexpected');
  const totalExpected = expectedFacts.length;
  const initialRetainedCount = expectedFacts.filter((f) => f.status === 'retained').length;
  const recoveredCount = expectedFacts.filter((f) => f.status === 'recovered').length;
  const missingCount = expectedFacts.filter((f) => f.status === 'missing').length;
  const unexpectedCount = facts.filter((f) => f.status === 'unexpected').length;

  const initialRetentionPct =
    totalExpected === 0 ? 0 : Math.round((initialRetainedCount / totalExpected) * 100);
  const finalRetentionPct =
    totalExpected === 0
      ? 0
      : Math.round(((initialRetainedCount + recoveredCount) / totalExpected) * 100);

  return {
    totalExpected,
    initialRetainedCount,
    recoveredCount,
    missingCount,
    unexpectedCount,
    initialRetentionPct,
    finalRetentionPct,
    improvementPercentagePoints: finalRetentionPct - initialRetentionPct,
    recoveryAttempts,
  };
}

/**
 * Determine whether an external transmission requires explicit user approval.
 */
export function requiresExternalContextApproval(params: {
  targetLocation: 'local' | 'external';
  localOnlyMode: boolean;
  includedContextCount: number;
  alreadyApproved: boolean;
}): {
  allowed: boolean;
  needsApproval: boolean;
  reason: string;
} {
  if (params.localOnlyMode && params.targetLocation === 'external') {
    return {
      allowed: false,
      needsApproval: false,
      reason: 'Local-Only Mode is active. External providers are blocked.',
    };
  }
  if (params.targetLocation === 'local') {
    return {
      allowed: true,
      needsApproval: false,
      reason: 'On-device Ollama inference requires no external context transfer.',
    };
  }
  if (params.includedContextCount > 0 && !params.alreadyApproved) {
    return {
      allowed: false,
      needsApproval: true,
      reason: 'User approval is required before sending personal context to an external provider.',
    };
  }
  return {
    allowed: true,
    needsApproval: false,
    reason: 'External context transfer authorized by user.',
  };
}

/**
 * Filter context packet items honoring privacy controls.
 */
export function filterAuthorizedPacketItems(
  items: ContextPacketItem[],
  blockSensitive: boolean
): ContextPacketItem[] {
  return items.filter((item) => item.included && (!blockSensitive || !item.sensitive));
}

/**
 * Mask sensitive text when Privacy Mode is enabled.
 */
export function maskIfPrivate(
  value: string,
  privacyMode: boolean,
  isSensitive = true
): string {
  if (!privacyMode || !isSensitive) {
    return value;
  }
  if (value.length <= 8) {
    return '••••••••';
  }
  return `${value.slice(0, 4)} •••••••• [REDACTED IN PRIVACY MODE]`;
}

/**
 * Valid device lifecycle state transitions for Raspberry Pi hardware control.
 */
const ALLOWED_DEVICE_TRANSITIONS: Record<DeviceConnectionState, DeviceConnectionState[]> = {
  disconnected: ['connecting', 'error'],
  connecting: ['detected', 'disconnected', 'error'],
  detected: ['locked', 'authenticated', 'disconnected', 'error'],
  locked: ['authenticated', 'disconnected', 'error'],
  authenticated: ['ready', 'locked', 'disconnected', 'error'],
  ready: ['locked', 'disconnected', 'error'],
  error: ['connecting', 'disconnected'],
};

export function canTransitionDeviceState(
  from: DeviceConnectionState,
  to: DeviceConnectionState
): boolean {
  if (from === to) return true;
  return ALLOWED_DEVICE_TRANSITIONS[from].includes(to);
}

/**
 * Format uptime seconds into precision tabular duration string.
 */
export function formatUptime(seconds: number | null): string {
  if (seconds === null || seconds < 0) {
    return 'Unavailable';
  }
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

/**
 * Sanitize workspace preferences before persisting to localStorage.
 * Guarantees no master passwords or sensitive secrets can ever be written.
 */
export function sanitizePersistedState<T extends Record<string, unknown>>(
  state: T
): Omit<T, 'masterPassword' | 'passphrase' | 'secret' | 'sessionToken'> {
  const forbidden = new Set(['masterPassword', 'passphrase', 'secret', 'sessionToken']);
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(state)) {
    if (!forbidden.has(key)) {
      clean[key] = val;
    }
  }
  return clean as Omit<T, 'masterPassword' | 'passphrase' | 'secret' | 'sessionToken'>;
}
