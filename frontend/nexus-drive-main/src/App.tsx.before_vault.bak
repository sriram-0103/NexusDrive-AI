/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';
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
import { nexusApi } from './services/apiClient';
import { nexusWs } from './services/wsClient';
import { useNexusStore } from './store/useNexusStore';

export default function App() {
  const booted = useNexusStore((s) => s.booted);
  const activeModule = useNexusStore((s) => s.activeModule);
  const pushApiLog = useNexusStore((s) => s.pushApiLog);
  const setWsStatus = useNexusStore((s) => s.setWsStatus);
  const pushEvent = useNexusStore((s) => s.pushEvent);

  useEffect(() => {
    const unsubLogs = nexusApi.subscribeLogs((entry) => {
      pushApiLog(entry);
    });
    const unsubWsStatus = nexusWs.onStatus((status, detail) => {
      setWsStatus(status);
      if (detail) {
        pushEvent({
          module: 'ws',
          level: status === 'disconnected' ? 'warn' : 'info',
          message: `WebSocket ${status}: ${detail}`,
        });
      }
    });
    const unsubWsEvent = nexusWs.onEvent((ev) => {
      pushEvent({
        module: 'ws',
        level: 'info',
        message: `Backend event received: ${ev.type}`,
      });
    });

    return () => {
      unsubLogs();
      unsubWsStatus();
      unsubWsEvent();
    };
  }, [pushApiLog, pushEvent, setWsStatus]);

  if (!booted) {
    return <HardwareBootScreen />;
  }

  return (
    <WorkstationShell>
      {activeModule === 'cognitive-core' && <CognitiveCoreModule />}
      {activeModule === 'neural-interface' && <NeuralInterfaceModule />}
      {activeModule === 'memory-matrix' && <MemoryMatrixModule />}
      {activeModule === 'intelligence-network' && <IntelligenceNetworkModule />}
      {activeModule === 'cognitive-state' && <CognitiveStateModule />}
      {activeModule === 'intelligence-transfer' && <IntelligenceTransferModule />}
      {activeModule === 'reconstruction-lab' && <ReconstructionLabModule />}
      {activeModule === 'system-diagnostics' && <SystemDiagnosticsModule />}
      {activeModule === 'encrypted-vault' && <EncryptedVaultModule />}
      {activeModule === 'device-control' && <DeviceControlModule />}
    </WorkstationShell>
  );
}
