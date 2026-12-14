
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';

import {
  Lock,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react';

import { HardwareBootScreen } from './components/shell/HardwareBootScreen';
import { WorkstationShell } from './components/shell/WorkstationShell';

import { CognitiveCoreModule } from './modules/CognitiveCoreModule';
import { CognitiveStateModule } from './modules/CognitiveStateModule';
import { DeviceControlModule } from './modules/DeviceControlModule';
import { EncryptedVaultModule } from './modules/EncryptedVaultModule';
import { IntelligenceNetworkModule } from './modules/IntelligenceNetworkModule';
import { IntelligenceTransferModule } from './modules/IntelligenceTransferModule';
import { MemoryMatrixModule } from './modules/MemoryMatrixModule';
import { NeuralInterfaceModule } from './modules/NeuralInterfaceModule';
import { ReconstructionLabModule } from './modules/ReconstructionLabModule';
import { SystemDiagnosticsModule } from './modules/SystemDiagnosticsModule';

// Real backend records
import { LiveVaultRecordsModule } from './modules/LiveVaultRecordsModule';

import { LiveNeuralInterfaceModule } from './modules/LiveNeuralInterfaceModule';

import { nexusApi } from './services/apiClient';
import { nexusWs } from './services/wsClient';

import { useNexusStore } from './store/useNexusStore';


export default function App() {

  const booted = useNexusStore(
    (s) => s.booted
  );

  const activeModule = useNexusStore(
    (s) => s.activeModule
  );

  const dataMode = useNexusStore(
    (s) => s.dataMode
  );

  const vault = useNexusStore(
    (s) => s.vault
  );

  const vaultBusy = useNexusStore(
    (s) => s.vaultBusy
  );

  const vaultTestMode = useNexusStore(
    (s) => s.vaultTestMode
  );

  const setActiveModule = useNexusStore(
    (s) => s.setActiveModule
  );

  const returnToBoot = useNexusStore(
    (s) => s.returnToBoot
  );

  const refreshVaultSession = useNexusStore(
    (s) => s.refreshVaultSession
  );

  const pushApiLog = useNexusStore(
    (s) => s.pushApiLog
  );

  const setWsStatus = useNexusStore(
    (s) => s.setWsStatus
  );

  const pushEvent = useNexusStore(
    (s) => s.pushEvent
  );


  const isLive = dataMode === 'live';

  const hasSession = nexusApi.hasSession();

  const liveAuthorized =
    vault.status === 'unlocked' &&
    hasSession &&
    vaultTestMode === true;


  // ==========================================
  // API AND WEBSOCKET EVENT SUBSCRIPTIONS
  // ==========================================

  useEffect(() => {

    const unsubLogs =
      nexusApi.subscribeLogs((entry) => {

        pushApiLog(entry);

        // Verify invalidated authentication sessions.

        if (
          entry.status === 401 &&
          !entry.url.endsWith('/api/vault/unlock')
        ) {

          queueMicrotask(() => {

            const state =
              useNexusStore.getState();

            if (
              state.dataMode === 'live' &&
              state.vault.status === 'unlocked' &&
              !state.vaultBusy &&
              !nexusApi.hasSession()
            ) {

              void state.refreshVaultSession();
            }

          });
        }
      });


    const unsubWsStatus =
      nexusWs.onStatus((status, detail) => {

        setWsStatus(status);

        if (detail) {

          pushEvent({
            module: 'ws',

            level:
              status === 'disconnected'
                ? 'warn'
                : 'info',

            message: `WebSocket ${status}`,
          });
        }
      });


    const unsubWsEvent =
      nexusWs.onEvent((ev) => {

        pushEvent({
          module: 'ws',
          level: 'info',

          message:
            `Backend event received: ${ev.type}`,
        });
      });


    return () => {

      unsubLogs();
      unsubWsStatus();
      unsubWsEvent();

    };

  }, [
    pushApiLog,
    pushEvent,
    setWsStatus,
  ]);


  // ==========================================
  // OPEN VAULT AFTER AUTHENTICATION
  // ==========================================

  useEffect(() => {

    if (
      booted &&
      isLive &&
      liveAuthorized
    ) {

      setActiveModule('encrypted-vault');
    }

  }, [
    booted,
    isLive,
    liveAuthorized,
    setActiveModule,
  ]);


  // ==========================================
  // HARDWARE INITIALIZATION SCREEN
  // ==========================================

  if (!booted) {

    return <HardwareBootScreen />;
  }


  // ==========================================
  // RESTRICTED LIVE WORKSPACE
  // ==========================================

  if (isLive && !liveAuthorized) {

    return (

      <div className="min-h-screen bg-[#090A0B] text-[#E4E1D9] nexus-grid-bg">

        <div className="max-w-6xl mx-auto px-6 pt-8">

          <div className="border border-[#383831] bg-[#101112] p-5 space-y-4">

            <div className="flex items-center gap-3">

              <Lock className="w-6 h-6 text-[#D0BA90]" />

              <div>

                <h1 className="font-display text-lg font-semibold">

                  NEXUSDRIVE / OBSIDIAN

                </h1>

                <p className="text-xs text-[#969891]">

                  Restricted Workspace

                </p>

              </div>

            </div>


            <p className="text-xs text-[#969891]">

              Live workspace access requires a valid
              authenticated vault session.

              Protected dashboard modules remain
              unavailable until authentication succeeds.

            </p>


            {vault.status === 'unlocked' &&
              !hasSession && (

                <button
                  type="button"
                  disabled={vaultBusy}
                  onClick={() =>
                    void refreshVaultSession()
                  }
                  className="px-4 py-2 border border-[#383831] text-xs text-[#D0BA90] disabled:opacity-50"
                >

                  Verify Current Session

                </button>

              )}


            <button
              type="button"
              disabled={
                vaultBusy ||
                hasSession ||
                vault.status === 'unlocked'
              }
              onClick={returnToBoot}
              className="px-4 py-2 border border-[#383831] text-xs text-[#E4E1D9] hover:border-[#D0BA90] disabled:opacity-40"
            >

              Return to Initialization Screen

            </button>

          </div>

        </div>


        <EncryptedVaultModule />

      </div>
    );
  }


  // ==========================================
  // AUTHENTICATED LIVE WORKSPACE
  // ==========================================

  if (isLive) {

    return (

      <WorkstationShell>

        {/* REAL ENCRYPTED VAULT */}

        {activeModule === 'encrypted-vault' ? (

          <EncryptedVaultModule />


        /* REAL MEMORY RECORDS */

        ) : activeModule === 'neural-interface' ? (

          <LiveNeuralInterfaceModule />

        ) : activeModule === 'memory-matrix' ? (

          <LiveVaultRecordsModule
            key="live-memories"
            kind="memories"
          />


        /* REAL TASK CHECKPOINTS */

        ) : activeModule === 'cognitive-state' ? (

          <LiveVaultRecordsModule
            key="live-checkpoints"
            kind="checkpoints"
          />


        /* MODULES AWAITING LIVE INTEGRATION */

        ) : (

          <div className="p-6 max-w-4xl mx-auto">

            <div className="border border-[#383831] bg-[#101112] p-6 space-y-4">

              <ShieldCheck
                className="w-8 h-8 text-[#D0BA90]"
              />

              <h2 className="font-display text-lg text-[#E4E1D9]">

                Live Backend Integration

              </h2>

              <p className="text-sm text-[#969891]">

                Your encrypted vault session is active.

                This dashboard module is awaiting
                live integration validation.

                Simulated results are not presented
                as actual backend results.

              </p>


              <div className="flex flex-wrap gap-3">

                <button
                  type="button"
                  onClick={() =>
                    setActiveModule('encrypted-vault')
                  }
                  className="px-4 py-2.5 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold inline-flex items-center gap-2"
                >

                  Open Encrypted Vault

                  <ArrowRight className="w-4 h-4" />

                </button>


                <button
                  type="button"
                  onClick={() =>
                    setActiveModule('memory-matrix')
                  }
                  className="px-4 py-2.5 border border-[#383831] text-[#D0BA90] text-xs hover:border-[#D0BA90]"
                >

                  Open Memory Matrix

                </button>


                <button
                  type="button"
                  onClick={() =>
                    setActiveModule('cognitive-state')
                  }
                  className="px-4 py-2.5 border border-[#383831] text-[#D0BA90] text-xs hover:border-[#D0BA90]"
                >

                  Open Cognitive State

                </button>

              </div>

            </div>

          </div>

        )}

      </WorkstationShell>
    );
  }


  // ==========================================
  // SIMULATED DEMONSTRATION WORKSPACE
  // ==========================================

  return (

    <WorkstationShell>

      {activeModule === 'cognitive-core' &&
        <CognitiveCoreModule />}

      {activeModule === 'neural-interface' &&
        <NeuralInterfaceModule />}

      {activeModule === 'memory-matrix' &&
        <MemoryMatrixModule />}

      {activeModule === 'intelligence-network' &&
        <IntelligenceNetworkModule />}

      {activeModule === 'cognitive-state' &&
        <CognitiveStateModule />}

      {activeModule === 'intelligence-transfer' &&
        <IntelligenceTransferModule />}

      {activeModule === 'reconstruction-lab' &&
        <ReconstructionLabModule />}

      {activeModule === 'system-diagnostics' &&
        <SystemDiagnosticsModule />}

      {activeModule === 'encrypted-vault' &&
        <EncryptedVaultModule />}

      {activeModule === 'device-control' &&
        <DeviceControlModule />}

    </WorkstationShell>
  );
}
