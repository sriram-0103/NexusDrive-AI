import { AlertTriangle, Check, RefreshCw } from 'lucide-react';
import { useNexusStore } from '../store/useNexusStore';
import type { RoutingStrategy } from '../types/nexus';

const STRATEGIES: Array<{ id: RoutingStrategy; label: string; desc: string }> = [
  {
    id: 'local-only',
    label: 'Local-Only',
    desc: 'Strictly binds all inference to on-device Ollama Qwen 2.5 1.5B.',
  },
  {
    id: 'privacy-first',
    label: 'Privacy-First',
    desc: 'Defaults to local Ollama; escalates to OpenRouter only with explicit user approval.',
  },
  {
    id: 'auto-balanced',
    label: 'Auto-Balanced',
    desc: 'Routes lightweight extraction locally and complex synthesis to authorized OpenRouter models.',
  },
  {
    id: 'capability-priority',
    label: 'Capability Priority',
    desc: 'Prefers highest-context external model when authorized and online; falls back to Qwen offline.',
  },
];

export function IntelligenceNetworkModule() {
  const models = useNexusStore((s) => s.models);
  const activeModelId = useNexusStore((s) => s.activeModelId);
  const setActiveModel = useNexusStore((s) => s.setActiveModel);
  const routingStrategy = useNexusStore((s) => s.routingStrategy);
  const setRoutingStrategy = useNexusStore((s) => s.setRoutingStrategy);
  const localOnlyMode = useNexusStore((s) => s.localOnlyMode);
  const setLocalOnlyMode = useNexusStore((s) => s.setLocalOnlyMode);
  const refreshModelsFromBackend = useNexusStore((s) => s.refreshModelsFromBackend);
  const dataMode = useNexusStore((s) => s.dataMode);
  const backendUrl = useNexusStore((s) => s.backendUrl);

  return (
    <div className="p-5 sm:p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#383831] pb-4">
        <div>
          <h1 className="font-display text-lg font-semibold text-[#E4E1D9]">
            04. Intelligence Network
          </h1>
          <p className="text-xs text-[#969891] mt-1">
            Local Ollama & external OpenRouter model inventory · Availability is supplied strictly by the Python backend
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLocalOnlyMode(!localOnlyMode)}
            aria-pressed={localOnlyMode}
            className={`px-3 py-1.5 text-xs font-mono border transition-colors ${
              localOnlyMode
                ? 'border-[#D0BA90] bg-[#191B1C] text-[#D0BA90]'
                : 'border-[#383831] bg-[#101112] text-[#E4E1D9]'
            }`}
          >
            Local-Only Lock: {localOnlyMode ? 'Engaged' : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => void refreshModelsFromBackend()}
            className="px-3 py-1.5 border border-[#383831] bg-[#101112] text-xs text-[#E4E1D9] hover:border-[#D0BA90] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#D0BA90]" aria-hidden="true" />
            Refresh Backend Models
          </button>
        </div>
      </div>

      {/* Mode Notice */}
      <div className="border border-[#383831] bg-[#101112] px-4 py-2.5 text-xs font-mono flex flex-wrap items-center justify-between gap-2">
        <span className="text-[#969891]">
          Source: <span className="text-[#E4E1D9]">GET {backendUrl}/api/models</span>
        </span>
        <span className="text-[#D0BA90]">
          {dataMode === 'simulated'
            ? 'SIMULATED DEMONSTRATION INVENTORY'
            : 'LIVE BACKEND MODE'}
        </span>
      </div>

      {/* Routing Strategy Selection */}
      <section aria-labelledby="routing-heading">
        <h2 id="routing-heading" className="text-xs font-mono uppercase tracking-wider text-[#D0BA90] mb-3">
          Intelligent Routing Policy
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {STRATEGIES.map((s) => {
            const active = routingStrategy === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setRoutingStrategy(s.id)}
                className={`text-left p-4 border transition-colors ${
                  active
                    ? 'border-[#D0BA90] bg-[#191B1C]'
                    : 'border-[#383831] bg-[#101112] hover:border-[#D0BA90]/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold ${active ? 'text-[#D0BA90]' : 'text-[#E4E1D9]'}`}>
                    {s.label}
                  </span>
                  {active && <Check className="w-3.5 h-3.5 text-[#D0BA90]" aria-hidden="true" />}
                </div>
                <p className="text-[11px] text-[#969891] mt-2 leading-relaxed">{s.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Model Inventory */}
      <section aria-labelledby="models-heading">
        <h2 id="models-heading" className="text-xs font-mono uppercase tracking-wider text-[#D0BA90] mb-3">
          Backend-Supplied Models ({models.length})
        </h2>

        {models.length === 0 ? (
          <div className="border border-[#383831] bg-[#101112] p-8 text-center">
            <p className="font-display text-sm text-[#E4E1D9]">No Live Models Reported</p>
            <p className="text-xs text-[#969891] mt-1 max-w-md mx-auto">
              Model availability must be supplied by the Python FastAPI backend. Start the local service at{' '}
              <span className="font-mono text-[#E4E1D9]">{backendUrl}</span> or switch to Simulated Mode via Ctrl+K.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {models.map((model) => {
              const isActive = model.id === activeModelId;
              const blockedByLocal = localOnlyMode && model.location === 'external';
              return (
                <div
                  key={model.id}
                  className={`border p-4 bg-[#101112] flex flex-col justify-between gap-4 ${
                    isActive ? 'border-[#D0BA90]' : 'border-[#383831]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-sm font-semibold text-[#E4E1D9]">
                          {model.name}
                        </h3>
                        <p className="text-[11px] font-mono text-[#969891] mt-0.5">
                          {model.provider} · {model.location} · {model.parameterScale}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-mono whitespace-nowrap ${
                          model.connectionStatus === 'error'
                            ? 'text-[#B85B40]'
                            : model.available
                              ? 'text-[#D0BA90]'
                              : 'text-[#969891]'
                        }`}
                      >
                        {model.connectionStatus}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 text-[11px] font-mono tabular-nums border-t border-[#383831]/60">
                      <div>
                        <span className="text-[#969891] block">Context</span>
                        <span className="text-[#E4E1D9]">{model.contextWindow.toLocaleString()}</span>
                      </div>
                      <div>
                        <span className="text-[#969891] block">Latency</span>
                        <span className="text-[#E4E1D9]">
                          {model.latencyMs !== null ? `${model.latencyMs} ms` : 'Unavailable'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#969891] block">Privacy</span>
                        <span className="text-[#E4E1D9]">{model.privacyTier}</span>
                      </div>
                    </div>

                    {model.errorDetail && (
                      <div className="border border-[#B85B40] bg-[#191B1C] p-2.5 text-[11px] text-[#E4E1D9] flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#B85B40] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{model.errorDetail}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#383831]/60">
                    <span className="text-[11px] font-mono text-[#969891]">
                      {isActive ? 'Currently Active Model' : blockedByLocal ? 'Blocked by Local-Only' : 'Standby'}
                    </span>
                    <button
                      type="button"
                      disabled={!model.available || blockedByLocal || isActive}
                      onClick={() => setActiveModel(model.id)}
                      className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-[#191B1C] text-[#D0BA90] border border-[#D0BA90]'
                          : 'bg-[#D0BA90] text-[#090A0B] hover:bg-[#DECBA6] disabled:bg-[#191B1C] disabled:text-[#969891] disabled:border disabled:border-[#383831]'
                      }`}
                    >
                      {isActive ? 'Active' : 'Set Active'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
