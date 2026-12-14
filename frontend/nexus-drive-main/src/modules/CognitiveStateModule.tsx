import { useMemo, useState } from 'react';
import { ArrowRight, GitCompare, Plus } from 'lucide-react';
import { useNexusStore } from '../store/useNexusStore';
import { compareCheckpoints } from '../utils/nexusLogic';

export function CognitiveStateModule() {
  const checkpoints = useNexusStore((s) => s.checkpoints);
  const activeCheckpointId = useNexusStore((s) => s.activeCheckpointId);
  const setActiveCheckpoint = useNexusStore((s) => s.setActiveCheckpoint);
  const createCheckpoint = useNexusStore((s) => s.createCheckpoint);
  const setActiveModule = useNexusStore((s) => s.setActiveModule);
  const activeModelId = useNexusStore((s) => s.activeModelId);
  const createThread = useNexusStore((s) => s.createThread);
  const appendMessage = useNexusStore((s) => s.appendMessage);
  const updateMigration = useNexusStore((s) => s.updateMigration);

  const [tab, setTab] = useState<'inspect' | 'compare' | 'create'>('inspect');
  const [compareBaseId, setCompareBaseId] = useState<string>(
    checkpoints[1]?.id ?? checkpoints[0]?.id ?? ''
  );
  const [compareTargetId, setCompareTargetId] = useState<string>(
    checkpoints[0]?.id ?? ''
  );

  // Create form state
  const [projectName, setProjectName] = useState('');
  const [objective, setObjective] = useState('');
  const [decisionsText, setDecisionsText] = useState('');
  const [completedText, setCompletedText] = useState('');
  const [pendingText, setPendingText] = useState('');
  const [constraintsText, setConstraintsText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const activeCheckpoint =
    checkpoints.find((c) => c.id === activeCheckpointId) ?? checkpoints[0] ?? null;

  const diff = useMemo(() => {
    const base = checkpoints.find((c) => c.id === compareBaseId);
    const target = checkpoints.find((c) => c.id === compareTargetId);
    if (!base || !target) return null;
    return compareCheckpoints(base, target);
  }, [checkpoints, compareBaseId, compareTargetId]);

  const parseLines = (raw: string) =>
    raw
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim() || !objective.trim()) {
      setFormError('Project name and objective are required.');
      return;
    }
    setFormError(null);
    createCheckpoint({
      projectName: projectName.trim(),
      objective: objective.trim(),
      establishedDecisions: parseLines(decisionsText),
      completedTasks: parseLines(completedText),
      pendingTasks: parseLines(pendingText),
      constraints: parseLines(constraintsText),
      sourceModel: activeModelId,
    });
    setProjectName('');
    setObjective('');
    setDecisionsText('');
    setCompletedText('');
    setPendingText('');
    setConstraintsText('');
    setTab('inspect');
  };

  const handleContinueInNeural = () => {
    if (!activeCheckpoint) return;
    const threadId = createThread(`Continue: ${activeCheckpoint.projectName}`);
    appendMessage(threadId, {
      id: `msg-sys-${Date.now()}`,
      role: 'system',
      modelId: activeModelId,
      timestamp: new Date().toISOString(),
      content: `Loaded Checkpoint ${activeCheckpoint.id} (${activeCheckpoint.projectName}). Objective: ${activeCheckpoint.objective}. Pending tasks: ${activeCheckpoint.pendingTasks.join('; ') || 'None'}.`,
    });
    setActiveModule('neural-interface');
  };

  const handleMigrateCheckpoint = () => {
    if (!activeCheckpoint) return;
    updateMigration({ checkpointId: activeCheckpoint.id, stage: 'extract' });
    setActiveModule('intelligence-transfer');
  };

  return (
    <div className="p-5 sm:p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#383831] pb-4">
        <div>
          <h1 className="font-display text-lg font-semibold text-[#E4E1D9]">
            05. Cognitive State
          </h1>
          <p className="text-xs text-[#969891] mt-1">
            Structured task checkpoint manager for cross-session and cross-model task continuity
          </p>
        </div>

        <div className="inline-flex border border-[#383831] bg-[#101112] p-0.5" role="tablist" aria-label="Checkpoint actions">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'inspect'}
            onClick={() => setTab('inspect')}
            className={`px-3 py-1.5 text-xs font-mono ${
              tab === 'inspect' ? 'bg-[#191B1C] text-[#D0BA90]' : 'text-[#969891] hover:text-[#E4E1D9]'
            }`}
          >
            Inspect
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'compare'}
            onClick={() => setTab('compare')}
            className={`px-3 py-1.5 text-xs font-mono inline-flex items-center gap-1.5 ${
              tab === 'compare' ? 'bg-[#191B1C] text-[#D0BA90]' : 'text-[#969891] hover:text-[#E4E1D9]'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" aria-hidden="true" />
            Compare
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'create'}
            onClick={() => setTab('create')}
            className={`px-3 py-1.5 text-xs font-mono inline-flex items-center gap-1.5 ${
              tab === 'create' ? 'bg-[#191B1C] text-[#D0BA90]' : 'text-[#969891] hover:text-[#E4E1D9]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            New Checkpoint
          </button>
        </div>
      </div>

      {/* Inspect View */}
      {tab === 'inspect' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Checkpoint List */}
          <div className="lg:col-span-4 space-y-2">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#969891]">
              Stored Checkpoints ({checkpoints.length})
            </h2>
            {checkpoints.map((cp) => {
              const selected = cp.id === activeCheckpoint?.id;
              return (
                <button
                  key={cp.id}
                  type="button"
                  onClick={() => setActiveCheckpoint(cp.id)}
                  className={`w-full text-left p-3.5 border transition-colors ${
                    selected
                      ? 'border-[#D0BA90] bg-[#191B1C]'
                      : 'border-[#383831] bg-[#101112] hover:border-[#D0BA90]/50'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[#D0BA90]">{cp.id}</span>
                    <span className="text-[#969891] tabular-nums">
                      {new Date(cp.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[#E4E1D9] mt-1">
                    {cp.projectName}
                  </div>
                  <div className="text-[11px] font-mono text-[#969891] mt-1">
                    {cp.completedTasks.length} completed · {cp.pendingTasks.length} pending
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Checkpoint Inspector */}
          <div className="lg:col-span-8 border border-[#383831] bg-[#101112] p-5 space-y-5">
            {activeCheckpoint ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#383831] pb-4">
                  <div>
                    <div className="text-xs font-mono text-[#D0BA90]">
                      {activeCheckpoint.id} · Source: {activeCheckpoint.sourceModel}
                    </div>
                    <h2 className="font-display text-base font-semibold text-[#E4E1D9] mt-1">
                      {activeCheckpoint.projectName}
                    </h2>
                    <p className="text-xs text-[#E4E1D9]/90 mt-2 leading-relaxed">
                      {activeCheckpoint.objective}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleMigrateCheckpoint}
                      className="px-3 py-1.5 border border-[#383831] bg-[#090A0B] text-xs text-[#E4E1D9] hover:border-[#D0BA90]"
                    >
                      Transfer to Model
                    </button>
                    <button
                      type="button"
                      onClick={handleContinueInNeural}
                      className="px-3.5 py-1.5 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold hover:bg-[#DECBA6] inline-flex items-center gap-1.5"
                    >
                      Continue Task
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="border border-[#383831] bg-[#090A0B] p-3.5">
                    <h3 className="font-mono text-[11px] uppercase text-[#D0BA90] mb-2">
                      Established Decisions ({activeCheckpoint.establishedDecisions.length})
                    </h3>
                    <ul className="space-y-1.5 text-[#E4E1D9]">
                      {activeCheckpoint.establishedDecisions.map((item, idx) => (
                        <li key={idx} className="leading-snug">
                          · {item}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="border border-[#383831] bg-[#090A0B] p-3.5">
                    <h3 className="font-mono text-[11px] uppercase text-[#B85B40] mb-2">
                      Constraints ({activeCheckpoint.constraints.length})
                    </h3>
                    <ul className="space-y-1.5 text-[#E4E1D9]">
                      {activeCheckpoint.constraints.map((item, idx) => (
                        <li key={idx} className="leading-snug">
                          · {item}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="border border-[#383831] bg-[#090A0B] p-3.5">
                    <h3 className="font-mono text-[11px] uppercase text-[#969891] mb-2">
                      Completed Tasks ({activeCheckpoint.completedTasks.length})
                    </h3>
                    <ul className="space-y-1.5 text-[#969891]">
                      {activeCheckpoint.completedTasks.map((item, idx) => (
                        <li key={idx} className="leading-snug">
                          ✓ {item}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="border border-[#383831] bg-[#090A0B] p-3.5">
                    <h3 className="font-mono text-[11px] uppercase text-[#D0BA90] mb-2">
                      Pending Tasks ({activeCheckpoint.pendingTasks.length})
                    </h3>
                    <ul className="space-y-1.5 text-[#E4E1D9]">
                      {activeCheckpoint.pendingTasks.map((item, idx) => (
                        <li key={idx} className="leading-snug">
                          → {item}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-xs text-[#969891]">No checkpoints stored yet.</p>
            )}
          </div>
        </div>
      )}

      {/* Comparison View */}
      {tab === 'compare' && (
        <div className="border border-[#383831] bg-[#101112] p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cp-base-select" className="block text-xs font-mono text-[#969891] mb-1">
                Baseline Checkpoint
              </label>
              <select
                id="cp-base-select"
                value={compareBaseId}
                onChange={(e) => setCompareBaseId(e.target.value)}
                className="w-full bg-[#090A0B] border border-[#383831] px-3 py-2 text-xs font-mono text-[#E4E1D9]"
              >
                {checkpoints.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} — {c.projectName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cp-target-select" className="block text-xs font-mono text-[#969891] mb-1">
                Target Checkpoint
              </label>
              <select
                id="cp-target-select"
                value={compareTargetId}
                onChange={(e) => setCompareTargetId(e.target.value)}
                className="w-full bg-[#090A0B] border border-[#383831] px-3 py-2 text-xs font-mono text-[#E4E1D9]"
              >
                {checkpoints.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} — {c.projectName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {diff && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="border border-[#383831] bg-[#090A0B] p-4 space-y-2">
                <h3 className="font-mono text-[11px] uppercase text-[#D0BA90]">
                  Decisions Delta
                </h3>
                {diff.decisionsAdded.length === 0 && diff.decisionsRemoved.length === 0 ? (
                  <p className="text-[#969891]">No decision changes between selected checkpoints.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {diff.decisionsAdded.map((d, i) => (
                      <li key={`a-${i}`} className="text-[#D0BA90]">
                        + {d}
                      </li>
                    ))}
                    {diff.decisionsRemoved.map((d, i) => (
                      <li key={`r-${i}`} className="text-[#B85B40]">
                        - {d}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="border border-[#383831] bg-[#090A0B] p-4 space-y-2">
                <h3 className="font-mono text-[11px] uppercase text-[#D0BA90]">
                  Task Progression Delta
                </h3>
                <ul className="space-y-1.5">
                  {diff.completedAdded.map((t, i) => (
                    <li key={`c-${i}`} className="text-[#D0BA90]">
                      ✓ Newly completed: {t}
                    </li>
                  ))}
                  {diff.pendingResolved.map((t, i) => (
                    <li key={`pr-${i}`} className="text-[#E4E1D9]">
                      · Resolved from pending: {t}
                    </li>
                  ))}
                  {diff.pendingAdded.map((t, i) => (
                    <li key={`pa-${i}`} className="text-[#969891]">
                      → Newly queued: {t}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create View */}
      {tab === 'create' && (
        <form
          onSubmit={handleCreate}
          className="border border-[#383831] bg-[#101112] p-5 space-y-4 max-w-3xl"
        >
          <h2 className="font-display text-sm font-semibold text-[#E4E1D9]">
            Create Structured Task Checkpoint
          </h2>
          {formError && (
            <div role="alert" className="text-xs font-mono text-[#B85B40] border border-[#B85B40] p-2.5">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cp-project" className="block text-xs text-[#969891] mb-1">
                Project Name *
              </label>
              <input
                id="cp-project"
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="e.g., Raspberry Pi Hardware Enclosure"
                className="w-full bg-[#090A0B] border border-[#383831] px-3 py-2 text-xs text-[#E4E1D9]"
              />
            </div>
            <div>
              <label htmlFor="cp-objective" className="block text-xs text-[#969891] mb-1">
                Objective *
              </label>
              <input
                id="cp-objective"
                type="text"
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                placeholder="Primary engineering goal..."
                className="w-full bg-[#090A0B] border border-[#383831] px-3 py-2 text-xs text-[#E4E1D9]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cp-decisions" className="block text-xs text-[#969891] mb-1">
                Established Decisions (one per line)
              </label>
              <textarea
                id="cp-decisions"
                rows={3}
                value={decisionsText}
                onChange={(e) => setDecisionsText(e.target.value)}
                className="w-full bg-[#090A0B] border border-[#383831] px-3 py-2 text-xs text-[#E4E1D9]"
              />
            </div>
            <div>
              <label htmlFor="cp-constraints" className="block text-xs text-[#969891] mb-1">
                Constraints (one per line)
              </label>
              <textarea
                id="cp-constraints"
                rows={3}
                value={constraintsText}
                onChange={(e) => setConstraintsText(e.target.value)}
                className="w-full bg-[#090A0B] border border-[#383831] px-3 py-2 text-xs text-[#E4E1D9]"
              />
            </div>
            <div>
              <label htmlFor="cp-completed" className="block text-xs text-[#969891] mb-1">
                Completed Tasks (one per line)
              </label>
              <textarea
                id="cp-completed"
                rows={3}
                value={completedText}
                onChange={(e) => setCompletedText(e.target.value)}
                className="w-full bg-[#090A0B] border border-[#383831] px-3 py-2 text-xs text-[#E4E1D9]"
              />
            </div>
            <div>
              <label htmlFor="cp-pending" className="block text-xs text-[#969891] mb-1">
                Pending Tasks (one per line)
              </label>
              <textarea
                id="cp-pending"
                rows={3}
                value={pendingText}
                onChange={(e) => setPendingText(e.target.value)}
                className="w-full bg-[#090A0B] border border-[#383831] px-3 py-2 text-xs text-[#E4E1D9]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTab('inspect')}
              className="px-4 py-2 border border-[#383831] text-xs text-[#969891]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold"
            >
              Save Checkpoint
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
