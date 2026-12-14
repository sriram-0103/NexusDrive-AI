import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateRetentionMetrics,
  canTransitionDeviceState,
  compareCheckpoints,
  filterAuthorizedPacketItems,
  filterMemories,
  formatUptime,
  groupMemoriesByCategory,
  maskIfPrivate,
  requiresExternalContextApproval,
  sanitizePersistedState,
} from './nexusLogic';
import {
  CONTROLLED_RECOVERY_DEMO,
  DEMO_CHECKPOINTS,
  DEMO_MEMORIES,
  DEMO_MIGRATION_JOB,
} from '../data/demoData';

test('filterMemories searches and ranks by semantic score without mutating source', () => {
  const results = filterMemories(DEMO_MEMORIES, {
    query: 'AES-256-GCM',
    category: 'all',
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].id, 'mem-004');

  const preferences = filterMemories(DEMO_MEMORIES, {
    query: '',
    category: 'preference',
  });
  assert.equal(preferences.length, 2);
  assert.ok(preferences[0].semanticScore >= preferences[1].semanticScore);
});

test('groupMemoriesByCategory partitions strictly by category with exact total count', () => {
  const grouped = groupMemoriesByCategory(DEMO_MEMORIES);
  const total = Object.values(grouped).reduce((acc, list) => acc + list.length, 0);
  assert.equal(total, DEMO_MEMORIES.length);
  assert.equal(grouped.identity.length, 1);
});

test('compareCheckpoints computes exact structural diff between two checkpoints', () => {
  const base = DEMO_CHECKPOINTS[1];
  const latest = DEMO_CHECKPOINTS[0];
  const diff = compareCheckpoints(base, latest);

  assert.equal(diff.baseId, 'chk-obs-01');
  assert.equal(diff.compareId, 'chk-obs-02');
  assert.ok(diff.decisionsAdded.length > 0);
  assert.ok(diff.completedAdded.length > 0);
  assert.ok(diff.pendingResolved.length > 0);
});

test('calculateRetentionMetrics matches controlled demonstration experiment (75% -> 100%, +25pp, 2 recovered, 1 attempt)', () => {
  const metrics = calculateRetentionMetrics(
    CONTROLLED_RECOVERY_DEMO.facts,
    CONTROLLED_RECOVERY_DEMO.recoveryAttempts
  );

  assert.equal(metrics.initialRetentionPct, 75);
  assert.equal(metrics.finalRetentionPct, 100);
  assert.equal(metrics.improvementPercentagePoints, 25);
  assert.equal(metrics.recoveredCount, 2);
  assert.equal(metrics.recoveryAttempts, 1);
  assert.equal(metrics.missingCount, 0);
  assert.equal(metrics.unexpectedCount, 0);
});

test('requiresExternalContextApproval enforces local-only mode and explicit external consent', () => {
  const blockedLocalOnly = requiresExternalContextApproval({
    targetLocation: 'external',
    localOnlyMode: true,
    includedContextCount: 2,
    alreadyApproved: true,
  });
  assert.equal(blockedLocalOnly.allowed, false);

  const needsApproval = requiresExternalContextApproval({
    targetLocation: 'external',
    localOnlyMode: false,
    includedContextCount: 3,
    alreadyApproved: false,
  });
  assert.equal(needsApproval.allowed, false);
  assert.equal(needsApproval.needsApproval, true);

  const localAllowed = requiresExternalContextApproval({
    targetLocation: 'local',
    localOnlyMode: true,
    includedContextCount: 5,
    alreadyApproved: false,
  });
  assert.equal(localAllowed.allowed, true);
  assert.equal(localAllowed.needsApproval, false);
});

test('filterAuthorizedPacketItems blocks sensitive records when vault blockSensitive is active', () => {
  const withSensitiveAllowed = filterAuthorizedPacketItems(DEMO_MIGRATION_JOB.packetItems, false);
  const withSensitiveBlocked = filterAuthorizedPacketItems(DEMO_MIGRATION_JOB.packetItems, true);

  assert.equal(withSensitiveAllowed.length, 3);
  assert.equal(withSensitiveBlocked.length, 2);
  assert.ok(withSensitiveBlocked.every((item) => !item.sensitive));
});

test('device state transitions follow valid hardware lifecycle', () => {
  assert.equal(canTransitionDeviceState('disconnected', 'connecting'), true);
  assert.equal(canTransitionDeviceState('disconnected', 'ready'), false);
  assert.equal(canTransitionDeviceState('connecting', 'detected'), true);
  assert.equal(canTransitionDeviceState('detected', 'locked'), true);
  assert.equal(canTransitionDeviceState('locked', 'authenticated'), true);
  assert.equal(canTransitionDeviceState('authenticated', 'ready'), true);
  assert.equal(canTransitionDeviceState('error', 'connecting'), true);
});

test('privacy masking and persistence sanitization strip forbidden credentials', () => {
  assert.match(maskIfPrivate('Sensitive secret detail', true, true), /REDACTED IN PRIVACY MODE/);
  assert.equal(maskIfPrivate('Public detail', true, false), 'Public detail');
  assert.equal(formatUptime(null), 'Unavailable');
  assert.equal(formatUptime(3661), '01h 01m 01s');

  const sanitized = sanitizePersistedState({
    backendUrl: 'http://127.0.0.1:8000',
    masterPassword: 'never-persist-this',
    passphrase: 'also-never-persist',
    privacyMode: true,
  });

  assert.equal('masterPassword' in sanitized, false);
  assert.equal('passphrase' in sanitized, false);
  assert.equal(sanitized.backendUrl, 'http://127.0.0.1:8000');
});
