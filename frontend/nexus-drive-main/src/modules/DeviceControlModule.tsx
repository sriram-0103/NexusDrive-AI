import { useState } from 'react';
import { AlertTriangle, Cpu, Power, RefreshCw, Unplug } from 'lucide-react';
import { useNexusStore } from '../store/useNexusStore';
import type { DeviceConnectionState } from '../types/nexus';
import { canTransitionDeviceState, maskIfPrivate } from '../utils/nexusLogic';

const DEVICE_STATES: DeviceConnectionState[] = [
  'disconnected',
  'connecting',
  'detected',
  'locked',
  'authenticated',
  'ready',
  'error',
];

export function DeviceControlModule() {
  const device = useNexusStore((s) => s.device);
  const dataMode = useNexusStore((s) => s.dataMode);
  const privacyMode = useNexusStore((s) => s.privacyMode);
  const backendUrl = useNexusStore((s) => s.backendUrl);
  const wsUrl = useNexusStore((s) => s.wsUrl);
  const wsStatus = useNexusStore((s) => s.wsStatus);
  const transitionDeviceState = useNexusStore((s) => s.transitionDeviceState);
  const probeLiveDevice = useNexusStore((s) => s.probeLiveDevice);
  const setBackendEndpoints = useNexusStore((s) => s.setBackendEndpoints);
  const setDataMode = useNexusStore((s) => s.setDataMode);
  const returnToBoot = useNexusStore((s) => s.returnToBoot);

  const [restInput, setRestInput] = useState(backendUrl);
  const [wsInput, setWsInput] = useState(wsUrl);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const handleReconnect = () => {
    if (dataMode === 'live') {
      void probeLiveDevice();
      return;
    }
    transitionDeviceState('connecting');
    window.setTimeout(() => {
      transitionDeviceState('detected');
      window.setTimeout(() => {
        transitionDeviceState('authenticated');
        window.setTimeout(() => {
          transitionDeviceState('ready');
        }, 200);
      }, 200);
    }, 220);
  };

  return (
    <div className="p-5 sm:p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#383831] pb-4">
        <div>
          <h1 className="font-display text-lg font-semibold text-[#E4E1D9]">
            10. Device Control
          </h1>
          <p className="text-xs text-[#969891] mt-1">
            Raspberry Pi physical hardware module lifecycle, identification, diagnostics, and safe disconnection
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={returnToBoot}
            className="px-3 py-1.5 border border-[#383831] bg-[#101112] text-xs text-[#E4E1D9] hover:border-[#D0BA90]"
          >
            Run Hardware Boot Sequence
          </button>
          <button
            type="button"
            onClick={handleReconnect}
            className="px-3.5 py-1.5 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold hover:bg-[#DECBA6] inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Reconnect Module
          </button>
        </div>
      </div>

      {/* Device Lifecycle State Strip (All 7 Required States) */}
      <section className="border border-[#383831] bg-[#101112] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-mono uppercase tracking-wider text-[#D0BA90]">
            Hardware Connection Lifecycle
          </h2>
          <span className="text-xs font-mono text-[#E4E1D9]">
            Active State:{' '}
            <strong className={device.state === 'error' ? 'text-[#B85B40]' : 'text-[#D0BA90]'}>
              {device.state.toUpperCase()}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {DEVICE_STATES.map((st) => {
            const isCurrent = device.state === st;
            const canMove = dataMode === 'simulated' && canTransitionDeviceState(device.state, st);
            return (
              <button
                key={st}
                type="button"
                disabled={!canMove && !isCurrent}
                onClick={() => {
                  if (dataMode === 'simulated' && !isCurrent) {
                    transitionDeviceState(
                      st,
                      st === 'error'
                        ? 'Simulated USB-C serial checksum mismatch on device bus.'
                        : undefined
                    );
                  }
                }}
                className={`px-2.5 py-2.5 border text-center font-mono text-[11px] transition-colors ${
                  isCurrent
                    ? st === 'error'
                      ? 'border-[#B85B40] bg-[#191B1C] text-[#B85B40]'
                      : 'border-[#D0BA90] bg-[#191B1C] text-[#D0BA90]'
                    : canMove
                      ? 'border-[#383831] bg-[#090A0B] text-[#E4E1D9] hover:border-[#D0BA90]/70'
                      : 'border-[#383831]/40 bg-[#090A0B]/50 text-[#969891]/60 cursor-not-allowed'
                }`}
              >
                {st}
              </button>
            );
          })}
        </div>

        <p className="text-[11px] font-mono text-[#969891]">
          {dataMode === 'simulated'
            ? 'Simulated Hardware Mode: Click any valid adjacent lifecycle state above to test state-machine handling.'
            : 'Live Hardware Mode: State transitions are driven strictly by local FastAPI backend responses.'}
        </p>

        {device.errorMessage && (
          <div
            role="alert"
            className="border border-[#B85B40] bg-[#191B1C] p-3 text-xs flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 text-[#B85B40] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <div className="font-medium text-[#B85B40]">Device Diagnostic Notice</div>
              <p className="text-[#E4E1D9] mt-0.5">{device.errorMessage}</p>
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Hardware Identification */}
        <section className="lg:col-span-6 border border-[#383831] bg-[#101112] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#D0BA90]">
              Device Identification
            </h2>
            <Cpu className="w-4 h-4 text-[#D0BA90]" aria-hidden="true" />
          </div>

          <dl className="space-y-2.5 text-xs font-mono">
            <div className="flex justify-between border-b border-[#383831]/50 pb-2">
              <dt className="text-[#969891]">Hardware ID</dt>
              <dd className="text-[#E4E1D9]">
                {device.hardwareId
                  ? maskIfPrivate(device.hardwareId, privacyMode, true)
                  : 'Unavailable'}
              </dd>
            </div>
            <div className="flex justify-between border-b border-[#383831]/50 pb-2">
              <dt className="text-[#969891]">Module Model</dt>
              <dd className="text-[#E4E1D9]">{device.model ?? 'Unavailable'}</dd>
            </div>
            <div className="flex justify-between border-b border-[#383831]/50 pb-2">
              <dt className="text-[#969891]">Firmware Build</dt>
              <dd className="text-[#E4E1D9]">{device.firmwareVersion ?? 'Unavailable'}</dd>
            </div>
            <div className="flex justify-between border-b border-[#383831]/50 pb-2">
              <dt className="text-[#969891]">Physical Transport</dt>
              <dd className="text-[#E4E1D9]">{device.transport}</dd>
            </div>
            <div className="flex justify-between border-b border-[#383831]/50 pb-2">
              <dt className="text-[#969891]">WebSocket Stream</dt>
              <dd className="text-[#D0BA90]">{wsStatus}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#969891]">Last Heartbeat</dt>
              <dd className="text-[#E4E1D9] tabular-nums">
                {device.lastHeartbeat
                  ? new Date(device.lastHeartbeat).toLocaleTimeString()
                  : 'Unavailable'}
              </dd>
            </div>
          </dl>

          <div className="pt-3 border-t border-[#383831] flex flex-wrap gap-2">
            {!confirmDisconnect ? (
              <button
                type="button"
                disabled={device.state === 'disconnected'}
                onClick={() => setConfirmDisconnect(true)}
                className="px-3.5 py-2 border border-[#B85B40] bg-[#090A0B] text-xs text-[#E4E1D9] hover:bg-[#B85B40]/20 disabled:opacity-40 inline-flex items-center gap-1.5"
              >
                <Unplug className="w-3.5 h-3.5 text-[#B85B40]" aria-hidden="true" />
                Safe Disconnect Hardware
              </button>
            ) : (
              <div className="w-full border border-[#B85B40] bg-[#191B1C] p-3 space-y-2">
                <p className="text-xs text-[#E4E1D9]">
                  Flush SQLite write-ahead log and safely unmount NexusDrive module?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      transitionDeviceState('disconnected', 'Safely unmounted by operator.');
                      setConfirmDisconnect(false);
                    }}
                    className="px-3 py-1.5 bg-[#B85B40] text-[#E4E1D9] text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Power className="w-3.5 h-3.5" aria-hidden="true" />
                    Confirm Safe Disconnect
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnect(false)}
                    className="px-3 py-1.5 border border-[#383831] text-xs text-[#969891]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Backend Endpoint Configuration */}
        <section className="lg:col-span-6 border border-[#383831] bg-[#101112] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#D0BA90]">
              FastAPI & WebSocket Bridge Configuration
            </h2>
            <span className="text-[11px] font-mono text-[#969891]">
              {dataMode === 'simulated' ? 'Simulated Mode' : 'Live Mode'}
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setBackendEndpoints(restInput.trim(), wsInput.trim());
            }}
            className="space-y-3"
          >
            <div>
              <label htmlFor="dc-rest-url" className="block text-xs text-[#969891] mb-1">
                FastAPI REST Base URL
              </label>
              <input
                id="dc-rest-url"
                type="url"
                value={restInput}
                onChange={(e) => setRestInput(e.target.value)}
                className="w-full bg-[#090A0B] border border-[#383831] px-3 py-2 text-xs font-mono text-[#E4E1D9]"
              />
            </div>

            <div>
              <label htmlFor="dc-ws-url" className="block text-xs text-[#969891] mb-1">
                WebSocket Events Endpoint
              </label>
              <input
                id="dc-ws-url"
                type="text"
                value={wsInput}
                onChange={(e) => setWsInput(e.target.value)}
                className="w-full bg-[#090A0B] border border-[#383831] px-3 py-2 text-xs font-mono text-[#E4E1D9]"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="submit"
                className="px-4 py-2 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold hover:bg-[#DECBA6]"
              >
                Save Endpoints
              </button>
              <button
                type="button"
                onClick={() => setDataMode(dataMode === 'simulated' ? 'live' : 'simulated')}
                className="px-3.5 py-2 border border-[#383831] bg-[#090A0B] text-xs text-[#E4E1D9] hover:border-[#D0BA90]"
              >
                Switch to {dataMode === 'simulated' ? 'Live FastAPI Mode' : 'Simulated Demo Mode'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
