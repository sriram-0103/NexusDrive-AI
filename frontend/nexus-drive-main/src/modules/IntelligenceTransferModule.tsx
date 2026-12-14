import { ArrowRight, Check, RotateCcw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useNexusStore } from '../store/useNexusStore';
import type { MigrationStageId } from '../types/nexus';
import { filterAuthorizedPacketItems, maskIfPrivate } from '../utils/nexusLogic';

const STAGES: Array<{ id: MigrationStageId; num: string; label: string }> = [
  { id: 'extract', num: '01', label: 'Checkpoint Extraction' },
  { id: 'prepare', num: '02', label: 'Authorized Context Prep' },
  { id: 'approve', num: '03', label: 'External Provider Approval' },
  { id: 'verify', num: '04', label: 'Verification' },
  { id: 'recover', num: '05', label: 'Recovery & Continuation' },
];

export function IntelligenceTransferModule() {
  const models = useNexusStore((s) => s.models);
  const checkpoints = useNexusStore((s) => s.checkpoints);
  const migration = useNexusStore((s) => s.migration);
  const vault = useNexusStore((s) => s.vault);
  const privacyMode = useNexusStore((s) => s.privacyMode);
  const localOnlyMode = useNexusStore((s) => s.localOnlyMode);
  const updateMigration = useNexusStore((s) => s.updateMigration);
  const toggleMigrationPacketItem = useNexusStore((s) => s.toggleMigrationPacketItem);
  const setMigrationStage = useNexusStore((s) => s.setMigrationStage);
  const resetMigration = useNexusStore((s) => s.resetMigration);
  const setActiveModule = useNexusStore((s) => s.setActiveModule);
  const pushEvent = useNexusStore((s) => s.pushEvent);

  const sourceModel = models.find((m) => m.id === migration.sourceModelId);
  const targetModel = models.find((m) => m.id === migration.targetModelId);
  const isTargetExternal = targetModel?.location === 'external';

  const authorizedItems = filterAuthorizedPacketItems(
    migration.packetItems,
    vault.blockExternalSensitiveContext && isTargetExternal
  );

  const stageIdx = STAGES.findIndex((s) => s.id === migration.stage);

  const advanceWorkflow = () => {
    if (migration.stage === 'extract') {
      setMigrationStage('prepare');
    } else if (migration.stage === 'prepare') {
      setMigrationStage('approve');
    } else if (migration.stage === 'approve') {
      if (isTargetExternal && !migration.externalApprovalGranted) {
        return;
      }
      updateMigration({
        stage: 'verify',
        verificationStatus: 'partial-loss',
        initialRetentionPct: 75,
      });
      pushEvent({
        module: 'intelligence-transfer',
        level: 'info',
        message: `Context packet (${authorizedItems.length} items) verified on ${migration.targetModelId}: 75% initial retention.`,
      });
    } else if (migration.stage === 'verify') {
      updateMigration({
        stage: 'recover',
        verificationStatus: 'recovered',
        finalRetentionPct: 100,
        completedAt: new Date().toISOString(),
      });
      pushEvent({
        module: 'intelligence-transfer',
        level: 'info',
        message: `Adaptive context recovery completed for ${migration.id}: 100% verified retention.`,
      });
    }
  };

  return (
    <div className="p-5 sm:p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#383831] pb-4">
        <div>
          <h1 className="font-display text-lg font-semibold text-[#E4E1D9]">
            06. Intelligence Transfer
          </h1>
          <p className="text-xs text-[#969891] mt-1">
            Controlled context migration pipeline from Source AI through NexusDrive Vault to Target AI
          </p>
        </div>

        <button
          type="button"
          onClick={resetMigration}
          className="px-3 py-1.5 border border-[#383831] bg-[#101112] text-xs text-[#E4E1D9] hover:border-[#D0BA90] inline-flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#D0BA90]" aria-hidden="true" />
          Reset Transfer Workflow
        </button>
      </div>

      {/* Topology Flow Visual: Source AI -> NexusDrive -> Target AI */}
      <div className="border border-[#383831] bg-[#101112] p-5">
        <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-center">
          {/* Source AI */}
          <div className="md:col-span-3 border border-[#383831] bg-[#090A0B] p-4 space-y-2">
            <div className="text-[10px] font-mono uppercase text-[#969891]">Source AI</div>
            <label htmlFor="mig-source-model" className="sr-only">
              Source Model
            </label>
            <select
              id="mig-source-model"
              value={migration.sourceModelId}
              onChange={(e) => updateMigration({ sourceModelId: e.target.value })}
              className="w-full bg-[#101112] border border-[#383831] px-2.5 py-1.5 text-xs font-mono text-[#E4E1D9]"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <div className="text-[11px] font-mono text-[#969891]">
              {sourceModel?.location === 'local' ? 'On-Device Ollama' : 'External OpenRouter'}
            </div>
          </div>

          <div className="md:col-span-1 flex justify-center text-[#D0BA90]" aria-hidden="true">
            <ArrowRight className="w-5 h-5" />
          </div>

          {/* NexusDrive Core Relay */}
          <div className="md:col-span-3 border border-[#D0BA90] bg-[#191B1C] p-4 space-y-2">
            <div className="text-[10px] font-mono uppercase text-[#D0BA90]">
              NexusDrive Identity Core
            </div>
            <label htmlFor="mig-checkpoint" className="sr-only">
              Checkpoint Source
            </label>
            <select
              id="mig-checkpoint"
              value={migration.checkpointId}
              onChange={(e) => updateMigration({ checkpointId: e.target.value })}
              className="w-full bg-[#090A0B] border border-[#383831] px-2.5 py-1.5 text-xs font-mono text-[#E4E1D9]"
            >
              {checkpoints.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id} · {c.projectName}
                </option>
              ))}
            </select>
            <div className="text-[11px] font-mono text-[#E4E1D9]">
              {authorizedItems.length} authorized packet items
            </div>
          </div>

          <div className="md:col-span-1 flex justify-center text-[#D0BA90]" aria-hidden="true">
            <ArrowRight className="w-5 h-5" />
          </div>

          {/* Target AI */}
          <div className="md:col-span-3 border border-[#383831] bg-[#090A0B] p-4 space-y-2">
            <div className="text-[10px] font-mono uppercase text-[#969891]">Target AI</div>
            <label htmlFor="mig-target-model" className="sr-only">
              Target Model
            </label>
            <select
              id="mig-target-model"
              value={migration.targetModelId}
              onChange={(e) =>
                updateMigration({
                  targetModelId: e.target.value,
                  externalApprovalGranted: false,
                })
              }
              className="w-full bg-[#101112] border border-[#383831] px-2.5 py-1.5 text-xs font-mono text-[#E4E1D9]"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <div className="text-[11px] font-mono text-[#D0BA90]">
              {isTargetExternal ? 'External Provider (Approval Required)' : 'Local On-Device'}
            </div>
          </div>
        </div>

        {/* 5-Stage Pipeline Stepper */}
        <ol className="grid grid-cols-1 sm:grid-cols-5 gap-2 mt-6 pt-5 border-t border-[#383831]">
          {STAGES.map((st, idx) => {
            const done = idx < stageIdx;
            const active = idx === stageIdx;
            return (
              <li key={st.id}>
                <button
                  type="button"
                  onClick={() => setMigrationStage(st.id)}
                  className={`w-full text-left p-2.5 border transition-colors ${
                    active
                      ? 'border-[#D0BA90] bg-[#191B1C] text-[#D0BA90]'
                      : done
                        ? 'border-[#383831] bg-[#090A0B] text-[#E4E1D9]'
                        : 'border-[#383831]/60 bg-[#090A0B] text-[#969891]'
                  }`}
                >
                  <div className="text-[10px] font-mono flex items-center justify-between">
                    <span>{st.num}</span>
                    {done && <Check className="w-3 h-3 text-[#D0BA90]" aria-hidden="true" />}
                  </div>
                  <div className="text-xs font-medium mt-1 leading-tight">{st.label}</div>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Stage Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Context Packet Selection */}
        <div className="lg:col-span-7 border border-[#383831] bg-[#101112] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#D0BA90]">
              Prepared Context Packet
            </h2>
            <span className="text-[11px] font-mono text-[#969891]">
              {vault.blockExternalSensitiveContext && isTargetExternal
                ? 'Vault Policy: Sensitive items excluded from external transfer'
                : 'Manual packet selection active'}
            </span>
          </div>

          <div className="space-y-2">
            {migration.packetItems.map((item) => {
              const blockedByVault =
                vault.blockExternalSensitiveContext && isTargetExternal && item.sensitive;
              return (
                <label
                  key={item.id}
                  className={`flex items-start gap-3 p-3 border cursor-pointer ${
                    blockedByVault
                      ? 'border-[#383831]/60 bg-[#090A0B]/60 opacity-60'
                      : item.included
                        ? 'border-[#D0BA90]/60 bg-[#090A0B]'
                        : 'border-[#383831] bg-[#090A0B]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={item.included && !blockedByVault}
                    disabled={blockedByVault}
                    onChange={() => toggleMigrationPacketItem(item.id)}
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#E4E1D9]">{item.label}</span>
                      <span className="text-[10px] font-mono text-[#969891]">
                        {item.category}
                        {item.sensitive ? ' · sensitive' : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#969891] mt-1">
                      {maskIfPrivate(item.preview, privacyMode, item.sensitive)}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* Approval & Execution Gate */}
        <div className="lg:col-span-5 border border-[#383831] bg-[#101112] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#D0BA90]">
              Stage Control & Authorization
            </h2>

            {localOnlyMode && isTargetExternal && (
              <div className="border border-[#B85B40] bg-[#191B1C] p-3 text-xs text-[#E4E1D9]">
                Local-Only Mode is active. Switch Target AI to Local Qwen or disable Local-Only Mode to approve external migration.
              </div>
            )}

            {isTargetExternal && (
              <div className="border border-[#383831] bg-[#090A0B] p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  {migration.externalApprovalGranted ? (
                    <ShieldCheck className="w-4 h-4 text-[#D0BA90] shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-[#B85B40] shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <div className="text-xs">
                    <div className="font-medium text-[#E4E1D9]">
                      External Provider Consent Gate
                    </div>
                    <p className="text-[#969891] mt-1">
                      Explicit user approval is required before transmitting {authorizedItems.length} context items to{' '}
                      <span className="font-mono text-[#E4E1D9]">{migration.targetModelId}</span>.
                    </p>
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-[#E4E1D9] pt-2 border-t border-[#383831]">
                  <input
                    type="checkbox"
                    checked={migration.externalApprovalGranted}
                    disabled={localOnlyMode}
                    onChange={(e) =>
                      updateMigration({ externalApprovalGranted: e.target.checked })
                    }
                  />
                  I authorize transmitting the selected context packet externally
                </label>
              </div>
            )}

            <div className="border border-[#383831] bg-[#090A0B] p-3.5 font-mono text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-[#969891]">Verification Status</span>
                <span className="text-[#D0BA90]">{migration.verificationStatus}</span>
              </div>
              <div className="flex justify-between tabular-nums">
                <span className="text-[#969891]">Initial Retention</span>
                <span className="text-[#E4E1D9]">
                  {migration.initialRetentionPct !== null ? `${migration.initialRetentionPct}%` : 'Pending'}
                </span>
              </div>
              <div className="flex justify-between tabular-nums">
                <span className="text-[#969891]">Post-Recovery Retention</span>
                <span className="text-[#D0BA90]">
                  {migration.finalRetentionPct !== null ? `${migration.finalRetentionPct}%` : 'Pending'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-3 border-t border-[#383831]">
            {migration.stage !== 'recover' ? (
              <button
                type="button"
                disabled={
                  (localOnlyMode && isTargetExternal) ||
                  (migration.stage === 'approve' &&
                    isTargetExternal &&
                    !migration.externalApprovalGranted)
                }
                onClick={advanceWorkflow}
                className="w-full px-4 py-2.5 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold hover:bg-[#DECBA6] disabled:opacity-40"
              >
                {migration.stage === 'extract' && 'Proceed to Context Preparation'}
                {migration.stage === 'prepare' && 'Proceed to Authorization Gate'}
                {migration.stage === 'approve' && 'Dispatch Packet & Verify Recall'}
                {migration.stage === 'verify' && 'Run Adaptive Context Recovery'}
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveModule('reconstruction-lab')}
                  className="px-3 py-2 border border-[#383831] bg-[#090A0B] text-xs text-[#E4E1D9] hover:border-[#D0BA90]"
                >
                  Open Recovery Lab
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModule('neural-interface')}
                  className="px-3 py-2 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold"
                >
                  Continue in Chat
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
