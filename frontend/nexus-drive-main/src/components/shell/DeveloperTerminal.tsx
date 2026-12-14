import { useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { nexusApi } from '../../services/apiClient';
import { nexusWs } from '../../services/wsClient';
import { useNexusStore } from '../../store/useNexusStore';

interface TerminalLine {
  id: string;
  time: string;
  kind: 'cmd' | 'out' | 'err';
  text: string;
}

export function DeveloperTerminal() {
  const terminalOpen = useNexusStore((s) => s.terminalOpen);
  const terminalHeight = useNexusStore((s) => s.terminalHeight);
  const setTerminalHeight = useNexusStore((s) => s.setTerminalHeight);
  const toggleTerminal = useNexusStore((s) => s.toggleTerminal);
  const backendUrl = useNexusStore((s) => s.backendUrl);
  const wsUrl = useNexusStore((s) => s.wsUrl);
  const wsStatus = useNexusStore((s) => s.wsStatus);
  const dataMode = useNexusStore((s) => s.dataMode);
  const setDataMode = useNexusStore((s) => s.setDataMode);
  const setBackendEndpoints = useNexusStore((s) => s.setBackendEndpoints);
  const apiLogs = useNexusStore((s) => s.apiLogs);
  const clearApiLogs = useNexusStore((s) => s.clearApiLogs);

  const [tab, setTab] = useState<'console' | 'network' | 'config'>('console');
  const [command, setCommand] = useState('');
  const [restInput, setRestInput] = useState(backendUrl);
  const [wsInput, setWsInput] = useState(wsUrl);
  const [lines, setLines] = useState<TerminalLine[]>([
    {
      id: 'init-1',
      time: new Date().toTimeString().slice(0, 8),
      kind: 'out',
      text: 'NexusDrive Obsidian Developer Terminal ready. Type "help" for available commands.',
    },
  ]);

  const draggingRef = useRef<{ startY: number; startH: number } | null>(null);

  if (!terminalOpen) return null;

  const appendLine = (kind: TerminalLine['kind'], text: string) => {
    setLines((prev) => [
      ...prev.slice(-80),
      {
        id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        time: new Date().toTimeString().slice(0, 8),
        kind,
        text,
      },
    ]);
  };

  const handleCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = command.trim();
    if (!raw) return;
    setCommand('');
    appendLine('cmd', `$ ${raw}`);

    const lower = raw.toLowerCase();
    if (lower === 'help') {
      appendLine(
        'out',
        'Commands: status | ping | ws connect | ws disconnect | mode simulated | mode live | clear'
      );
    } else if (lower === 'clear') {
      setLines([]);
    } else if (lower === 'status') {
      appendLine(
        'out',
        `DataMode=${dataMode} | REST=${backendUrl} | WS=${wsUrl} (${wsStatus})`
      );
    } else if (lower === 'ping') {
      try {
        const res = await nexusApi.getHealth();
        appendLine('out', `HTTP 200 OK — ${JSON.stringify(res)}`);
      } catch (err) {
        appendLine('err', (err as { message?: string }).message || 'FastAPI health check failed.');
      }
    } else if (lower === 'ws connect') {
      nexusWs.connect();
      appendLine('out', `Connecting WebSocket to ${wsUrl}...`);
    } else if (lower === 'ws disconnect') {
      nexusWs.disconnect();
      appendLine('out', 'WebSocket disconnected.');
    } else if (lower === 'mode simulated') {
      setDataMode('simulated');
      appendLine('out', 'Switched to Simulated Demonstration Mode.');
    } else if (lower === 'mode live') {
      setDataMode('live');
      appendLine('out', 'Switched to Live FastAPI Backend Mode.');
    } else {
      appendLine('err', `Unknown command: "${raw}". Type "help" for valid commands.`);
    }
  };

  const onResizeStart = (e: React.PointerEvent) => {
    e.preventDefault();
    draggingRef.current = { startY: e.clientY, startH: terminalHeight };

    const onMove = (ev: PointerEvent) => {
      if (!draggingRef.current) return;
      const delta = draggingRef.current.startY - ev.clientY;
      setTerminalHeight(draggingRef.current.startH + delta);
    };

    const onUp = () => {
      draggingRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <section
      aria-label="Developer Terminal"
      style={{ height: terminalHeight }}
      className="border-t border-[#383831] bg-[#090A0B] flex flex-col shrink-0"
    >
      {/* Drag-to-resize top handle */}
      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize Developer Terminal"
        onPointerDown={onResizeStart}
        className="h-1.5 cursor-ns-resize bg-[#101112] hover:bg-[#D0BA90]/40 transition-colors"
      />

      {/* Header bar */}
      <div className="px-4 py-1.5 border-b border-[#383831] bg-[#101112] flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 text-xs">
          <span className="font-mono text-[#D0BA90] font-medium">Developer Terminal</span>
          <div className="flex items-center gap-1" role="tablist" aria-label="Terminal tabs">
            {(['console', 'network', 'config'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`px-2.5 py-0.5 text-[11px] font-mono transition-colors ${
                  tab === t
                    ? 'bg-[#191B1C] text-[#E4E1D9] border border-[#383831]'
                    : 'text-[#969891] hover:text-[#E4E1D9]'
                }`}
              >
                {t === 'console'
                  ? 'Console'
                  : t === 'network'
                    ? `API Log (${apiLogs.length})`
                    : 'Endpoints'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-mono text-[#969891]">
          <span className="hidden sm:inline">WS: {wsStatus}</span>
          {tab === 'network' && (
            <button
              type="button"
              onClick={clearApiLogs}
              aria-label="Clear API logs"
              className="text-[#969891] hover:text-[#E4E1D9] p-1"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleTerminal}
            aria-label="Close Developer Terminal"
            className="text-[#969891] hover:text-[#E4E1D9] p-1"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-2 font-mono text-xs">
        {tab === 'console' && (
          <div className="space-y-1">
            {lines.map((line) => (
              <div key={line.id} className="flex gap-3">
                <span className="text-[#969891] shrink-0 tabular-nums">{line.time}</span>
                <span
                  className={
                    line.kind === 'cmd'
                      ? 'text-[#D0BA90]'
                      : line.kind === 'err'
                        ? 'text-[#B85B40]'
                        : 'text-[#E4E1D9]'
                  }
                >
                  {line.text}
                </span>
              </div>
            ))}
          </div>
        )}

        {tab === 'network' && (
          <div className="space-y-1">
            {apiLogs.length === 0 ? (
              <p className="text-[#969891]">No FastAPI HTTP requests logged in this session yet.</p>
            ) : (
              apiLogs.map((log) => (
                <div key={log.id} className="flex flex-wrap items-center gap-3 py-0.5 border-b border-[#383831]/40">
                  <span className="text-[#969891] tabular-nums">{log.timestamp}</span>
                  <span className="text-[#D0BA90] w-12">{log.method}</span>
                  <span className="text-[#E4E1D9] flex-1 truncate">{log.url}</span>
                  <span className={log.status === 'ERROR' ? 'text-[#B85B40]' : 'text-[#D0BA90]'}>
                    {log.status}
                  </span>
                  <span className="text-[#969891] tabular-nums">{log.durationMs}ms</span>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'config' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setBackendEndpoints(restInput.trim(), wsInput.trim());
              appendLine('out', `Saved backend endpoints: ${restInput.trim()}`);
              setTab('console');
            }}
            className="grid grid-cols-1 md:grid-cols-3 gap-3 py-2 items-end max-w-4xl"
          >
            <div>
              <label htmlFor="term-rest-url" className="block text-[11px] text-[#969891] mb-1">
                FastAPI REST Base URL
              </label>
              <input
                id="term-rest-url"
                type="url"
                value={restInput}
                onChange={(e) => setRestInput(e.target.value)}
                className="w-full bg-[#101112] border border-[#383831] px-2.5 py-1.5 text-xs text-[#E4E1D9]"
              />
            </div>
            <div>
              <label htmlFor="term-ws-url" className="block text-[11px] text-[#969891] mb-1">
                FastAPI WebSocket URL
              </label>
              <input
                id="term-ws-url"
                type="text"
                value={wsInput}
                onChange={(e) => setWsInput(e.target.value)}
                className="w-full bg-[#101112] border border-[#383831] px-2.5 py-1.5 text-xs text-[#E4E1D9]"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="px-3 py-1.5 bg-[#D0BA90] text-[#090A0B] font-semibold text-xs hover:bg-[#DECBA6] whitespace-nowrap"
              >
                Save Endpoints
              </button>
              <button
                type="button"
                onClick={() => (wsStatus === 'connected' ? nexusWs.disconnect() : nexusWs.connect())}
                className="px-3 py-1.5 border border-[#383831] text-[#E4E1D9] text-xs hover:border-[#D0BA90] whitespace-nowrap"
              >
                {wsStatus === 'connected' ? 'Disconnect WS' : 'Connect WS'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Command Input */}
      {tab === 'console' && (
        <form
          onSubmit={handleCommand}
          className="px-4 py-1.5 border-t border-[#383831] bg-[#101112] flex items-center gap-2 font-mono text-xs"
        >
          <span className="text-[#D0BA90]">$</span>
          <label htmlFor="dev-terminal-input" className="sr-only">
            Developer terminal command
          </label>
          <input
            id="dev-terminal-input"
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="Type command (help, status, ping, ws connect, mode live)..."
            className="flex-1 bg-transparent text-[#E4E1D9] placeholder:text-[#969891]/70 focus:outline-none"
          />
          <button
            type="submit"
            className="px-2.5 py-0.5 border border-[#383831] text-[#E4E1D9] hover:border-[#D0BA90]"
          >
            Run
          </button>
        </form>
      )}
    </section>
  );
}
