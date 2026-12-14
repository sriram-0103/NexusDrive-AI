import { useRef, type ReactNode } from 'react';
import { GripHorizontal, Minimize2 } from 'lucide-react';
import { useNexusStore } from '../../store/useNexusStore';

interface FloatingPanelProps {
  id: string;
  title: string;
  children: ReactNode;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

/**
 * Draggable and resizable desktop-inspired workstation panel.
 * Persists layout coordinates in Zustand/localStorage.
 * Uses solid/rgba surfaces (zero backdrop-blur over WebGL).
 */
export function FloatingPanel({
  id,
  title,
  children,
  containerRef,
}: FloatingPanelProps) {
  const panel = useNexusStore((s) => s.floatingPanels[id]);
  const updateFloatingPanel = useNexusStore((s) => s.updateFloatingPanel);
  const dragRef = useRef<{
    mode: 'drag' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  if (!panel || !panel.visible) return null;

  const startInteraction = (mode: 'drag' | 'resize', e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: panel.x,
      origY: panel.y,
      origW: panel.width,
      origH: panel.height,
    };

    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      const bounds = containerRef.current?.getBoundingClientRect();
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;

      if (dragRef.current.mode === 'drag') {
        const maxX = bounds ? Math.max(12, bounds.width - dragRef.current.origW - 12) : 900;
        const maxY = bounds ? Math.max(12, bounds.height - dragRef.current.origH - 12) : 600;
        updateFloatingPanel(id, {
          x: Math.max(8, Math.min(maxX, Math.round(dragRef.current.origX + dx))),
          y: Math.max(8, Math.min(maxY, Math.round(dragRef.current.origY + dy))),
        });
      } else {
        const nextW = Math.max(240, Math.min(440, Math.round(dragRef.current.origW + dx)));
        const nextH = Math.max(150, Math.min(420, Math.round(dragRef.current.origH + dy)));
        updateFloatingPanel(id, { width: nextW, height: nextH });
      }
    };

    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      style={{
        left: panel.x,
        top: panel.y,
        width: panel.width,
        height: panel.height,
      }}
      className="hidden xl:flex flex-col absolute z-20 bg-[#101112]/95 border border-[#383831]"
    >
      <div
        onPointerDown={(e) => startInteraction('drag', e)}
        className="px-3 py-2 border-b border-[#383831] bg-[#191B1C] flex items-center justify-between gap-2 cursor-move select-none shrink-0"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-[#969891] shrink-0" aria-hidden="true" />
          <span className="text-[11px] font-mono text-[#E4E1D9] truncate">{title}</span>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            updateFloatingPanel(id, { visible: false });
          }}
          aria-label={`Hide ${title} panel`}
          className="text-[#969891] hover:text-[#D0BA90] p-0.5"
        >
          <Minimize2 className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3">{children}</div>

      <div
        role="separator"
        aria-label={`Resize ${title} panel`}
        onPointerDown={(e) => startInteraction('resize', e)}
        className="w-3.5 h-3.5 absolute right-0 bottom-0 cursor-nwse-resize flex items-end justify-end p-0.5"
      >
        <span className="block w-2 h-2 border-r border-b border-[#D0BA90]/60" />
      </div>
    </div>
  );
}
