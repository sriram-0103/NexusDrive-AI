import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RefreshCw } from 'lucide-react';
import { useNexusStore } from '../store/useNexusStore';
import { formatUptime } from '../utils/nexusLogic';

export function SystemDiagnosticsModule() {
  const diagnostics = useNexusStore((s) => s.diagnostics);
  const dataMode = useNexusStore((s) => s.dataMode);
  const setDataMode = useNexusStore((s) => s.setDataMode);
  const probeLiveDevice = useNexusStore((s) => s.probeLiveDevice);
  const events = useNexusStore((s) => s.events);

  const metricCards = [
    { label: 'CPU Usage', metric: diagnostics.cpuUsage },
    { label: 'RAM Allocation', metric: diagnostics.ramUsage },
    { label: 'Storage', metric: diagnostics.storageUsage },
    { label: 'Device Temperature', metric: diagnostics.deviceTemp },
    { label: 'Inference Speed', metric: diagnostics.inferenceSpeed },
  ];

  return (
    <div className="p-5 sm:p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#383831] pb-4">
        <div>
          <h1 className="font-display text-lg font-semibold text-[#E4E1D9]">
            08. System Diagnostics
          </h1>
          <p className="text-xs text-[#969891] mt-1">
            Hardware sensors, inference telemetry, connectivity status, and operation logs · Unavailable sensors display Unavailable without fabrication
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex border border-[#383831] bg-[#101112] p-0.5">
            <button
              type="button"
              onClick={() => setDataMode('simulated')}
              className={`px-3 py-1.5 text-xs font-mono ${
                dataMode === 'simulated'
                  ? 'bg-[#191B1C] text-[#D0BA90]'
                  : 'text-[#969891] hover:text-[#E4E1D9]'
              }`}
            >
              Simulated Snapshot
            </button>
            <button
              type="button"
              onClick={() => setDataMode('live')}
              className={`px-3 py-1.5 text-xs font-mono ${
                dataMode === 'live'
                  ? 'bg-[#191B1C] text-[#D0BA90]'
                  : 'text-[#969891] hover:text-[#E4E1D9]'
              }`}
            >
              Live Backend Feed
            </button>
          </div>
          {dataMode === 'live' && (
            <button
              type="button"
              onClick={() => void probeLiveDevice()}
              className="px-3 py-1.5 border border-[#383831] bg-[#101112] text-xs text-[#E4E1D9] hover:border-[#D0BA90] inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#D0BA90]" aria-hidden="true" />
              Poll
            </button>
          )}
        </div>
      </div>

      {/* Telemetry Readouts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {metricCards.map(({ label, metric }) => {
          const isUnavailable = metric.value === null || metric.status === 'unavailable';
          return (
            <div key={label} className="border border-[#383831] bg-[#101112] p-4 flex flex-col justify-between">
              <div className="text-[11px] font-mono text-[#969891]">{label}</div>
              <div className="mt-2">
                {isUnavailable ? (
                  <span className="text-lg font-mono text-[#969891]">Unavailable</span>
                ) : (
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-mono tabular-nums font-semibold text-[#E4E1D9]">
                      {metric.value}
                    </span>
                    <span className="text-xs font-mono text-[#D0BA90]">{metric.unit}</span>
                  </div>
                )}
              </div>
              <div className="text-[10px] font-mono text-[#969891] mt-2 pt-2 border-t border-[#383831]/60">
                {metric.note || (isUnavailable ? 'Sensor unavailable' : 'Nominal')}
              </div>
            </div>
          );
        })}
      </div>

      {/* Connectivity & Uptime + Telemetry Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 border border-[#383831] bg-[#101112] p-5 space-y-4">
          <h2 className="text-xs font-mono uppercase tracking-wider text-[#D0BA90]">
            Connectivity & Uptime
          </h2>
          <dl className="space-y-2.5 text-xs font-mono">
            <div className="flex justify-between border-b border-[#383831]/50 pb-2">
              <dt className="text-[#969891]">FastAPI REST</dt>
              <dd className={diagnostics.connectivity.backendHttp === 'offline' ? 'text-[#B85B40]' : 'text-[#D0BA90]'}>
                {diagnostics.connectivity.backendHttp}
              </dd>
            </div>
            <div className="flex justify-between border-b border-[#383831]/50 pb-2">
              <dt className="text-[#969891]">WebSocket Bus</dt>
              <dd className={diagnostics.connectivity.backendWs === 'disconnected' ? 'text-[#B85B40]' : 'text-[#D0BA90]'}>
                {diagnostics.connectivity.backendWs}
              </dd>
            </div>
            <div className="flex justify-between border-b border-[#383831]/50 pb-2">
              <dt className="text-[#969891]">Ollama Local</dt>
              <dd className="text-[#E4E1D9]">{diagnostics.connectivity.ollamaLocal}</dd>
            </div>
            <div className="flex justify-between border-b border-[#383831]/50 pb-2">
              <dt className="text-[#969891]">OpenRouter Bridge</dt>
              <dd className="text-[#E4E1D9]">{diagnostics.connectivity.openRouter}</dd>
            </div>
            <div className="flex justify-between pt-1">
              <dt className="text-[#969891]">System Uptime</dt>
              <dd className="text-[#E4E1D9] tabular-nums">{formatUptime(diagnostics.uptimeSeconds)}</dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-8 border border-[#383831] bg-[#101112] p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#D0BA90]">
              Resource & Inference Timeline
            </h2>
            <span className="text-[11px] font-mono text-[#969891]">
              {diagnostics.isDemo ? 'Simulated Demonstration Series' : 'Live Telemetry Stream'}
            </span>
          </div>

          {diagnostics.history.length === 0 ? (
            <div className="h-52 border border-[#383831] bg-[#090A0B] flex flex-col items-center justify-center text-center p-6">
              <p className="text-xs font-mono text-[#969891]">Telemetry Series Unavailable</p>
              <p className="text-[11px] text-[#969891]/80 mt-1">
                No live telemetry samples received from local FastAPI diagnostics endpoint.
              </p>
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={diagnostics.history} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid stroke="#383831" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="timestamp"
                    stroke="#969891"
                    tick={{ fill: '#969891', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  />
                  <YAxis
                    stroke="#969891"
                    tick={{ fill: '#969891', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#101112',
                      border: '1px solid #383831',
                      fontSize: '12px',
                      fontFamily: 'IBM Plex Mono',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="cpuPct"
                    name="CPU %"
                    stroke="#D0BA90"
                    strokeWidth={1.75}
                    dot={{ r: 2.5, fill: '#D0BA90' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="tokPerSec"
                    name="Inference tok/s"
                    stroke="#E4E1D9"
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                    dot={{ r: 2, fill: '#E4E1D9' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Operation Logs */}
      <section className="border border-[#383831] bg-[#101112] p-5 space-y-3">
        <h2 className="text-xs font-mono uppercase tracking-wider text-[#D0BA90]">
          Operation Logs ({events.length})
        </h2>
        <div className="border border-[#383831] bg-[#090A0B] max-h-64 overflow-y-auto divide-y divide-[#383831]/50 font-mono text-xs">
          {events.map((ev) => (
            <div key={ev.id} className="px-3.5 py-2 flex flex-wrap items-baseline gap-3">
              <span className="text-[#969891] tabular-nums shrink-0">{ev.timestamp}</span>
              <span
                className={`w-16 shrink-0 ${
                  ev.level === 'error' || ev.level === 'warn'
                    ? 'text-[#B85B40]'
                    : ev.level === 'security'
                      ? 'text-[#D0BA90]'
                      : 'text-[#969891]'
                }`}
              >
                {ev.level.toUpperCase()}
              </span>
              <span className="text-[#D0BA90] w-36 shrink-0 truncate">{ev.module}</span>
              <span className="text-[#E4E1D9] flex-1">{ev.message}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
