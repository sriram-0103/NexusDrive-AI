import { useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { CognitiveCoreCanvas, CORE_NODES, type CoreNodeSpec } from '../components/core/CognitiveCoreCanvas';
import { FloatingPanel } from '../components/shell/FloatingPanel';
import { useNexusStore } from '../store/useNexusStore';
import { formatUptime } from '../utils/nexusLogic';

export function CognitiveCoreModule() {
  const setActiveModule = useNexusStore((s) => s.setActiveModule);
  const reducedMotion = useNexusStore((s) => s.reducedMotion);
  const models = useNexusStore((s) => s.models);
  const activeModelId = useNexusStore((s) => s.activeModelId);
  const localOnlyMode = useNexusStore((s) => s.localOnlyMode);
  const checkpoints = useNexusStore((s) => s.checkpoints);
  const activeCheckpointId = useNexusStore((s) => s.activeCheckpointId);
  const diagnostics = useNexusStore((s) => s.diagnostics);
  const events = useNexusStore((s) => s.events);
  const dataMode = useNexusStore((s) => s.dataMode);
  const floatingPanels = useNexusStore((s) => s.floatingPanels);
  const updateFloatingPanel = useNexusStore((s) => s.updateFloatingPanel);
  const resetLayout = useNexusStore((s) => s.resetLayout);

  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [floatingMode, setFloatingMode] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  const activeModel = models.find((m) => m.id === activeModelId);
  const activeCheckpoint =
    checkpoints.find((c) => c.id === activeCheckpointId) ?? checkpoints[0];
  const hoveredNode = CORE_NODES.find((n) => n.id === hoveredNodeId) ?? null;

  const handleSelectNode = (node: CoreNodeSpec) => {
    setActiveModule(node.targetModule);
  };

  const renderDiagnosticsBody = () => (
    <div className="space-y-2.5 text-xs">
      <div className="grid grid-cols-2 gap-2 font-mono tabular-nums">
        <div className="border border-[#383831] bg-[#090A0B] p-2">
          <div className="text-[10px] text-[#969891]">CPU</div>
          <div className="text-sm text-[#E4E1D9] mt-0.5">
            {diagnostics.cpuUsage.value !== null
              ? `${diagnostics.cpuUsage.value}${diagnostics.cpuUsage.unit}`
              : 'Unavailable'}
          </div>
        </div>
        <div className="border border-[#383831] bg-[#090A0B] p-2">
          <div className="text-[10px] text-[#969891]">RAM</div>
          <div className="text-sm text-[#E4E1D9] mt-0.5">
            {diagnostics.ramUsage.value !== null
              ? `${diagnostics.ramUsage.value} GB`
              : 'Unavailable'}
          </div>
        </div>
        <div className="border border-[#383831] bg-[#090A0B] p-2">
          <div className="text-[10px] text-[#969891]">TEMP</div>
          <div className="text-sm text-[#969891] mt-0.5">
            {diagnostics.deviceTemp.value !== null
              ? `${diagnostics.deviceTemp.value}${diagnostics.deviceTemp.unit}`
              : 'Unavailable'}
          </div>
        </div>
        <div className="border border-[#383831] bg-[#090A0B] p-2">
          <div className="text-[10px] text-[#969891]">INFERENCE</div>
          <div className="text-sm text-[#D0BA90] mt-0.5">
            {diagnostics.inferenceSpeed.value !== null
              ? `${diagnostics.inferenceSpeed.value} tok/s`
              : 'Unavailable'}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between text-[11px] font-mono text-[#969891] pt-1 border-t border-[#383831]/60">
        <span>Uptime: {formatUptime(diagnostics.uptimeSeconds)}</span>
        <button
          type="button"
          onClick={() => setActiveModule('system-diagnostics')}
          className="text-[#D0BA90] hover:underline inline-flex items-center gap-0.5"
        >
          Inspect <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>
    </div>
  );

  const renderModelAndCheckpointBody = () => (
    <div className="space-y-3 text-xs">
      <div className="border border-[#383831] bg-[#090A0B] p-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono text-[#969891]">Active Intelligence</span>
          <span className="text-[10px] font-mono text-[#D0BA90]">
            {localOnlyMode ? 'Local-Only' : activeModel?.location ?? 'Offline'}
          </span>
        </div>
        <div className="text-xs font-medium text-[#E4E1D9] mt-1">
          {activeModel ? activeModel.name : 'No backend model loaded'}
        </div>
        <div className="text-[11px] font-mono text-[#969891] mt-1">
          {activeModel
            ? `${activeModel.parameterScale} · ${activeModel.contextWindow.toLocaleString()} ctx`
            : 'Configure local FastAPI backend in Module 04'}
        </div>
      </div>

      {activeCheckpoint && (
        <div className="border border-[#383831] bg-[#090A0B] p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono text-[#969891]">Active Checkpoint</span>
            <span className="text-[10px] font-mono text-[#D0BA90]">{activeCheckpoint.id}</span>
          </div>
          <div className="text-xs font-medium text-[#E4E1D9] mt-1">
            {activeCheckpoint.projectName}
          </div>
          <div className="text-[11px] text-[#969891] mt-1 line-clamp-2">
            {activeCheckpoint.objective}
          </div>
          <div className="mt-2 pt-1.5 border-t border-[#383831]/60 flex items-center justify-between text-[11px] font-mono text-[#969891]">
            <span>
              {activeCheckpoint.completedTasks.length} done · {activeCheckpoint.pendingTasks.length} pending
            </span>
            <button
              type="button"
              onClick={() => setActiveModule('cognitive-state')}
              className="text-[#D0BA90] hover:underline"
            >
              Open State
            </button>
          </div>
        </div>
      )}
    </div>
  );

  const renderEventsBody = () => (
    <div className="space-y-2 text-xs">
      {events.slice(0, 5).map((ev) => (
        <div key={ev.id} className="border-b border-[#383831]/50 pb-2 last:border-b-0 last:pb-0">
          <div className="flex items-center justify-between font-mono text-[10px]">
            <span
              className={
                ev.level === 'error' || ev.level === 'warn'
                  ? 'text-[#B85B40]'
                  : ev.level === 'security'
                    ? 'text-[#D0BA90]'
                    : 'text-[#969891]'
              }
            >
              {ev.module}
            </span>
            <span className="text-[#969891] tabular-nums">{ev.timestamp}</span>
          </div>
          <p className="text-[11px] text-[#E4E1D9] mt-0.5 leading-snug">{ev.message}</p>
        </div>
      ))}
    </div>
  );

  return (
    <div className="h-full flex flex-col lg:flex-row min-h-0 bg-[#090A0B]">
      {/* Primary Interactive 3D Topology Stage */}
      <div
        ref={stageRef}
        className="flex-1 relative min-h-[480px] lg:min-h-0 flex flex-col overflow-hidden border-b lg:border-b-0 lg:border-r border-[#383831]"
      >
        {/* Top Stage Bar */}
        <div className="absolute top-3 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="bg-[#101112]/95 border border-[#383831] px-3 py-1.5 pointer-events-auto">
            <h1 className="font-display text-sm font-semibold text-[#E4E1D9]">
              01. Cognitive Core
            </h1>
            <p className="text-[11px] text-[#969891]">
              {hoveredNode
                ? `Selected Node: ${hoveredNode.label} (${hoveredNode.sublabel}) — click to open`
                : 'Drag to orbit topology · Select any orbital node to open its module'}
            </p>
          </div>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={() => {
                const next = !floatingMode;
                setFloatingMode(next);
                if (next) {
                  Object.keys(floatingPanels).forEach((id) =>
                    updateFloatingPanel(id, { visible: true })
                  );
                }
              }}
              className={`hidden xl:inline-flex px-2.5 py-1.5 text-[11px] font-mono border transition-colors ${
                floatingMode
                  ? 'border-[#D0BA90] bg-[#191B1C] text-[#D0BA90]'
                  : 'border-[#383831] bg-[#101112]/95 text-[#969891] hover:text-[#E4E1D9]'
              }`}
            >
              {floatingMode ? 'Dock Panels' : 'Detach Floating Panels'}
            </button>
            {floatingMode && (
              <button
                type="button"
                onClick={resetLayout}
                aria-label="Reset floating panel layout"
                className="hidden xl:inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-mono border border-[#383831] bg-[#101112]/95 text-[#969891] hover:text-[#E4E1D9]"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                Reset Layout
              </button>
            )}
          </div>
        </div>

        {/* 3D Canvas */}
        <div className="flex-1 min-h-0">
          <CognitiveCoreCanvas
            hoveredNodeId={hoveredNodeId}
            onHoverNode={setHoveredNodeId}
            onSelectNode={handleSelectNode}
            reducedMotion={reducedMotion}
          />
        </div>

        {/* Optional Draggable & Resizable Floating Panels (when detached on desktop) */}
        {floatingMode && (
          <>
            <FloatingPanel id="core-diagnostics" title="System Diagnostics" containerRef={stageRef}>
              {renderDiagnosticsBody()}
            </FloatingPanel>
            <FloatingPanel id="core-model" title="Intelligence & Checkpoint" containerRef={stageRef}>
              {renderModelAndCheckpointBody()}
            </FloatingPanel>
            <FloatingPanel id="core-events" title="Recent System Events" containerRef={stageRef}>
              {renderEventsBody()}
            </FloatingPanel>
          </>
        )}

        {/* Collapsible Bottom Orbital Node Navigation Dock (Zero Center Occlusion) */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 w-[calc(100%-24px)] max-w-4xl flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            aria-expanded={!dockCollapsed}
            className="px-3 py-1 bg-[#101112]/95 border border-b-0 border-[#383831] text-[11px] font-mono text-[#969891] hover:text-[#D0BA90] inline-flex items-center gap-1.5"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3 h-3" aria-hidden="true" />
                Show Orbital Nodes
              </>
            ) : (
              <>
                <ChevronDown className="w-3 h-3" aria-hidden="true" />
                Hide Orbital Nodes
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div className="w-full bg-[#101112]/95 border border-[#383831] p-1.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
              {CORE_NODES.map((node) => {
                const isHovered = hoveredNodeId === node.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    onFocus={() => setHoveredNodeId(node.id)}
                    onBlur={() => setHoveredNodeId(null)}
                    onClick={() => handleSelectNode(node)}
                    className={`px-2 py-2 text-left border transition-colors ${
                      isHovered
                        ? 'border-[#D0BA90] bg-[#191B1C] text-[#D0BA90]'
                        : 'border-[#383831] bg-[#090A0B] text-[#E4E1D9] hover:border-[#D0BA90]/70'
                    }`}
                  >
                    <div className="text-[11px] font-medium whitespace-nowrap">
                      {node.label}
                    </div>
                    <div className="text-[10px] font-mono text-[#969891] whitespace-nowrap mt-0.5">
                      {node.sublabel}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Compact Right Telemetry & State Rail (Docked by default; hidden when detached into floating panels) */}
      {!floatingMode && (
        <aside
          aria-label="Cognitive Core Summary"
          className="w-full lg:w-80 xl:w-88 shrink-0 bg-[#101112] overflow-y-auto divide-y divide-[#383831]"
        >
          <section className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-mono text-[#D0BA90] tracking-wider uppercase">
                Compact Diagnostics
              </h2>
              <span className="text-[10px] font-mono text-[#969891]">
                {dataMode === 'simulated' ? 'Demo Snapshot' : 'Live Feed'}
              </span>
            </div>
            {renderDiagnosticsBody()}
          </section>

          <section className="p-4">
            <h2 className="text-xs font-mono text-[#D0BA90] tracking-wider uppercase mb-3">
              Active Model & Checkpoint
            </h2>
            {renderModelAndCheckpointBody()}
          </section>

          <section className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-xs font-mono text-[#D0BA90] tracking-wider uppercase">
                Recent System Events
              </h2>
              <button
                type="button"
                onClick={() => setActiveModule('system-diagnostics')}
                className="text-[11px] font-mono text-[#969891] hover:text-[#E4E1D9]"
              >
                All logs
              </button>
            </div>
            {renderEventsBody()}
          </section>
        </aside>
      )}
    </div>
  );
}
