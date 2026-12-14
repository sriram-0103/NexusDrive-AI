import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FlaskConical, Play, RotateCcw } from 'lucide-react';
import { useNexusStore } from '../store/useNexusStore';
import { calculateRetentionMetrics } from '../utils/nexusLogic';

export function ReconstructionLabModule() {
  const report = useNexusStore((s) => s.recoveryReport);
  const researchMode = useNexusStore((s) => s.researchMode);

  // Interactive phase step-through: 'before' shows 75% initial with 2 missing facts; 'after' shows 100% after 1 recovery attempt
  const [phase, setPhase] = useState<'after' | 'before'>('after');

  const computed = useMemo(
    () => calculateRetentionMetrics(report.facts, report.recoveryAttempts),
    [report]
  );

  const displayedFacts = useMemo(() => {
    if (phase === 'after') return report.facts;
    return report.facts.map((f) =>
      f.status === 'recovered' ? { ...f, status: 'missing' as const } : f
    );
  }, [phase, report.facts]);

  const missingFacts = displayedFacts.filter((f) => f.status === 'missing');
  const recoveredFacts = displayedFacts.filter((f) => f.status === 'recovered');
  const unexpectedFacts = displayedFacts.filter((f) => f.status === 'unexpected');

  const chartData = [
    {
      stage: 'Initial Verification',
      retention: computed.initialRetentionPct,
      fill: '#B85B40',
    },
    {
      stage: 'Post-Recovery (Attempt 1)',
      retention: phase === 'after' ? computed.finalRetentionPct : computed.initialRetentionPct,
      fill: '#D0BA90',
    },
  ];

  return (
    <div className="p-5 sm:p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#383831] pb-4">
        <div>
          <h1 className="font-display text-lg font-semibold text-[#E4E1D9]">
            07. Reconstruction Lab
          </h1>
          <p className="text-xs text-[#969891] mt-1">
            Context verification and adaptive recovery research workstation
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPhase('before')}
            className={`px-3 py-1.5 text-xs font-mono border transition-colors ${
              phase === 'before'
                ? 'border-[#B85B40] bg-[#191B1C] text-[#B85B40]'
                : 'border-[#383831] bg-[#101112] text-[#969891] hover:text-[#E4E1D9]'
            }`}
          >
            <RotateCcw className="w-3 h-3 inline mr-1.5" aria-hidden="true" />
            Inspect Pre-Recovery (75%)
          </button>
          <button
            type="button"
            onClick={() => setPhase('after')}
            className={`px-3 py-1.5 text-xs font-mono border transition-colors ${
              phase === 'after'
                ? 'border-[#D0BA90] bg-[#191B1C] text-[#D0BA90]'
                : 'border-[#383831] bg-[#101112] text-[#969891] hover:text-[#E4E1D9]'
            }`}
          >
            <Play className="w-3 h-3 inline mr-1.5" aria-hidden="true" />
            Apply Adaptive Recovery (100%)
          </button>
        </div>
      </div>

      {/* Explicit Controlled Demonstration Disclaimer */}
      <div className="border border-[#D0BA90]/60 bg-[#191B1C] px-4 py-3 flex items-start gap-3">
        <FlaskConical className="w-4 h-4 text-[#D0BA90] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-xs">
          <div className="font-mono text-[#D0BA90] font-medium">
            EXPLICITLY LABELED DEMONSTRATION DATA — {report.experimentLabel}
          </div>
          <p className="text-[#E4E1D9]/90 mt-1">{report.disclaimer}</p>
        </div>
      </div>

      {/* Key Experiment Measurements */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="border border-[#383831] bg-[#101112] p-4">
          <div className="text-[11px] font-mono text-[#969891]">Initial Retention</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-[#B85B40] mt-1">
            {computed.initialRetentionPct}%
          </div>
          <div className="text-[11px] font-mono text-[#969891] mt-1">
            {computed.initialRetainedCount} / {computed.totalExpected} facts
          </div>
        </div>

        <div className="border border-[#383831] bg-[#101112] p-4">
          <div className="text-[11px] font-mono text-[#969891]">Final Retention</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-[#D0BA90] mt-1">
            {phase === 'after' ? computed.finalRetentionPct : computed.initialRetentionPct}%
          </div>
          <div className="text-[11px] font-mono text-[#969891] mt-1">
            {phase === 'after' ? 'Verified complete' : 'Awaiting recovery'}
          </div>
        </div>

        <div className="border border-[#383831] bg-[#101112] p-4">
          <div className="text-[11px] font-mono text-[#969891]">Improvement</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-[#E4E1D9] mt-1">
            +{phase === 'after' ? computed.improvementPercentagePoints : 0} pp
          </div>
          <div className="text-[11px] font-mono text-[#969891] mt-1">percentage points</div>
        </div>

        <div className="border border-[#383831] bg-[#101112] p-4">
          <div className="text-[11px] font-mono text-[#969891]">Recovered Facts</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-[#E4E1D9] mt-1">
            {phase === 'after' ? computed.recoveredCount : 0}
          </div>
          <div className="text-[11px] font-mono text-[#969891] mt-1">
            Missing now: {missingFacts.length}
          </div>
        </div>

        <div className="border border-[#383831] bg-[#101112] p-4 col-span-2 md:col-span-1">
          <div className="text-[11px] font-mono text-[#969891]">Recovery Attempts</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-[#E4E1D9] mt-1">
            {phase === 'after' ? computed.recoveryAttempts : 0}
          </div>
          <div className="text-[11px] font-mono text-[#D0BA90] mt-1">
            {phase === 'after' ? 'Verified' : 'Context Loss Detected'}
          </div>
        </div>
      </div>

      {/* Before/After Retention Chart & Verification Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 border border-[#383831] bg-[#101112] p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#D0BA90]">
              Before vs. After Retention (%)
            </h2>
            <span className="text-[11px] font-mono text-[#969891]">Single Controlled Trial</span>
          </div>

          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                <CartesianGrid stroke="#383831" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="stage"
                  stroke="#969891"
                  tick={{ fill: '#969891', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                />
                <YAxis
                  domain={[0, 100]}
                  stroke="#969891"
                  tick={{ fill: '#969891', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  unit="%"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#101112',
                    border: '1px solid #383831',
                    fontSize: '12px',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Bar dataKey="retention" barSize={48}>
                  {chartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 pt-3 border-t border-[#383831] text-[11px] font-mono text-[#969891] space-y-1">
            <div className="flex justify-between">
              <span>Source Model</span>
              <span className="text-[#E4E1D9]">{report.sourceModel}</span>
            </div>
            <div className="flex justify-between">
              <span>Target Model</span>
              <span className="text-[#E4E1D9]">{report.targetModel}</span>
            </div>
            <div className="flex justify-between">
              <span>Verification Status</span>
              <span className="text-[#D0BA90]">
                {phase === 'after' ? report.verificationStatus : 'context-loss-detected'}
              </span>
            </div>
          </div>
        </div>

        {/* Fact-Level Verification Table */}
        <div className="lg:col-span-7 border border-[#383831] bg-[#101112] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#D0BA90]">
              Fact Verification Audit ({displayedFacts.length} facts)
            </h2>
            <div className="text-[11px] font-mono text-[#969891]">
              Missing: {missingFacts.length} · Recovered: {recoveredFacts.length} · Unexpected:{' '}
              {unexpectedFacts.length}
            </div>
          </div>

          <div className="divide-y divide-[#383831]/60 border border-[#383831] bg-[#090A0B]">
            {displayedFacts.map((fact) => (
              <div key={fact.id} className="p-3 flex items-start justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <div className="text-[#E4E1D9] leading-snug">{fact.statement}</div>
                  {researchMode && (
                    <div className="text-[10px] font-mono text-[#969891] mt-1">
                      ID: {fact.id} · Source Ref: {fact.sourceRef}
                      {fact.attemptRecovered !== null
                        ? ` · Recovered on Attempt #${fact.attemptRecovered}`
                        : ''}
                    </div>
                  )}
                </div>
                <span
                  className={`font-mono text-[11px] shrink-0 ${
                    fact.status === 'missing'
                      ? 'text-[#B85B40]'
                      : fact.status === 'recovered'
                        ? 'text-[#D0BA90]'
                        : fact.status === 'unexpected'
                          ? 'text-[#B85B40]'
                          : 'text-[#969891]'
                  }`}
                >
                  {fact.status}
                </span>
              </div>
            ))}
          </div>

          <div className="border border-[#383831] bg-[#090A0B] p-3 text-xs">
            <span className="font-mono text-[11px] text-[#969891]">Unexpected / Hallucinated Facts: </span>
            <span className="font-mono text-[#E4E1D9]">
              {unexpectedFacts.length === 0
                ? '0 detected in controlled trial exp-ctrl-001'
                : `${unexpectedFacts.length} flagged`}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
