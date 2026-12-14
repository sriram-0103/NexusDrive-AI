import { useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2 } from 'lucide-react';
import { useNexusStore } from '../store/useNexusStore';
import type { MemoryCategory, MemoryRecord } from '../types/nexus';
import {
  filterMemories,
  groupMemoriesByCategory,
  maskIfPrivate,
} from '../utils/nexusLogic';

const CATEGORIES: Array<MemoryCategory | 'all'> = [
  'all',
  'identity',
  'preference',
  'project',
  'decision',
  'constraint',
  'fact',
];

const CATEGORY_ANGLES: Record<MemoryCategory, number> = {
  identity: -Math.PI / 2,
  preference: -Math.PI / 6,
  project: Math.PI / 6,
  decision: Math.PI / 2,
  constraint: (5 * Math.PI) / 6,
  fact: (-5 * Math.PI) / 6,
};

export function MemoryMatrixModule() {
  const memories = useNexusStore((s) => s.memories);
  const privacyMode = useNexusStore((s) => s.privacyMode);
  const updateMemory = useNexusStore((s) => s.updateMemory);
  const deleteMemory = useNexusStore((s) => s.deleteMemory);
  const addMemory = useNexusStore((s) => s.addMemory);

  const [viewMode, setViewMode] = useState<'graph' | 'table'>('graph');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<MemoryCategory | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(memories[0]?.id ?? null);
  const [editing, setEditing] = useState<MemoryRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<MemoryCategory>('fact');
  const [newSensitive, setNewSensitive] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(
    () => filterMemories(memories, { query, category }),
    [memories, query, category]
  );

  const grouped = useMemo(() => groupMemoriesByCategory(filtered), [filtered]);
  const selectedMemory =
    filtered.find((m) => m.id === selectedId) ?? filtered[0] ?? null;

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.title.trim() || !editing.content.trim()) return;
    updateMemory(editing.id, {
      title: editing.title.trim(),
      content: editing.content.trim(),
      category: editing.category,
      sensitive: editing.sensitive,
    });
    setEditing(null);
  };

  const handleCreateMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) {
      setFormError('Title and memory content are required.');
      return;
    }
    setFormError(null);
    addMemory({
      title: newTitle.trim(),
      content: newContent.trim(),
      category: newCategory,
      semanticScore: 0.9,
      sourceType: 'manual',
      sourceRef: `operator-entry · ${new Date().toISOString().slice(0, 10)}`,
      verified: true,
      sensitive: newSensitive,
      isDemo: true,
    });
    setNewTitle('');
    setNewContent('');
    setShowAddForm(false);
  };

  return (
    <div className="h-full flex flex-col min-h-0 bg-[#090A0B]">
      {/* Header & Filter Controls */}
      <div className="px-5 py-4 border-b border-[#383831] bg-[#101112] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-base font-semibold text-[#E4E1D9]">
              03. Memory Matrix
            </h1>
            <p className="text-xs text-[#969891]">
              SQLite semantic memory store · Nodes anchor strictly to factual categories (no fabricated inter-memory edges)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex border border-[#383831] bg-[#090A0B] p-0.5" role="tablist" aria-label="Memory view mode">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'graph'}
                onClick={() => setViewMode('graph')}
                className={`px-3 py-1 text-xs font-mono transition-colors ${
                  viewMode === 'graph'
                    ? 'bg-[#191B1C] text-[#D0BA90]'
                    : 'text-[#969891] hover:text-[#E4E1D9]'
                }`}
              >
                Graph View
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'table'}
                onClick={() => setViewMode('table')}
                className={`px-3 py-1 text-xs font-mono transition-colors ${
                  viewMode === 'table'
                    ? 'bg-[#191B1C] text-[#D0BA90]'
                    : 'text-[#969891] hover:text-[#E4E1D9]'
                }`}
              >
                Table View
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="px-3 py-1.5 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold hover:bg-[#DECBA6] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add Record
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search
              className="w-3.5 h-3.5 text-[#969891] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <label htmlFor="memory-search" className="sr-only">
              Search memories
            </label>
            <input
              id="memory-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by title, content, or source reference..."
              className="w-full bg-[#090A0B] border border-[#383831] pl-8 pr-3 py-1.5 text-xs text-[#E4E1D9] placeholder:text-[#969891]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter by category">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1 text-[11px] font-mono border transition-colors ${
                  category === cat
                    ? 'border-[#D0BA90] bg-[#191B1C] text-[#D0BA90]'
                    : 'border-[#383831] bg-[#090A0B] text-[#969891] hover:text-[#E4E1D9]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Add Record Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateMemory}
          className="px-5 py-4 border-b border-[#383831] bg-[#191B1C] grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-3">
            <label htmlFor="new-mem-title" className="block text-[11px] font-mono text-[#969891] mb-1">
              Record Title
            </label>
            <input
              id="new-mem-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Inference Quantization Standard"
              className="w-full bg-[#090A0B] border border-[#383831] px-2.5 py-1.5 text-xs text-[#E4E1D9]"
            />
          </div>
          <div className="md:col-span-4">
            <label htmlFor="new-mem-content" className="block text-[11px] font-mono text-[#969891] mb-1">
              Statement
            </label>
            <input
              id="new-mem-content"
              type="text"
              value={newContent}
              onChange={(e) => setNewContent(e.target.value)}
              placeholder="Factual memory statement..."
              className="w-full bg-[#090A0B] border border-[#383831] px-2.5 py-1.5 text-xs text-[#E4E1D9]"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="new-mem-cat" className="block text-[11px] font-mono text-[#969891] mb-1">
              Category
            </label>
            <select
              id="new-mem-cat"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
              className="w-full bg-[#090A0B] border border-[#383831] px-2.5 py-1.5 text-xs font-mono text-[#E4E1D9]"
            >
              {CATEGORIES.filter((c) => c !== 'all').map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3 flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-[#E4E1D9]">
              <input
                type="checkbox"
                checked={newSensitive}
                onChange={(e) => setNewSensitive(e.target.checked)}
              />
              Sensitive
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-2.5 py-1.5 border border-[#383831] text-xs text-[#969891]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold"
              >
                Save
              </button>
            </div>
          </div>
          {formError && (
            <div className="md:col-span-12 text-xs text-[#B85B40] font-mono">{formError}</div>
          )}
        </form>
      )}

      {/* Main Content Split */}
      <div className="flex-1 flex flex-col xl:flex-row min-h-0 overflow-hidden">
        {/* Graph or Table Area */}
        <div className="flex-1 overflow-auto p-5 min-w-0">
          {filtered.length === 0 ? (
            <div className="h-64 border border-[#383831] bg-[#101112] flex flex-col items-center justify-center text-center p-6">
              <p className="font-display text-sm text-[#E4E1D9]">No Matching Memory Records</p>
              <p className="text-xs text-[#969891] mt-1">
                Adjust search filters or add a new record to the local SQLite store.
              </p>
            </div>
          ) : viewMode === 'graph' ? (
            <div className="border border-[#383831] bg-[#101112] nexus-fine-grid p-4">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#969891] mb-3">
                <span>
                  Topological Category Anchors · {filtered.length} records displayed
                </span>
                <span>Strict schema: zero inferred memory-to-memory links</span>
              </div>

              <svg
                viewBox="0 0 820 460"
                className="w-full h-auto max-h-[470px]"
                role="img"
                aria-label="Memory Matrix Category Topology Graph"
              >
                {/* Concentric Engineering Reference Rings */}
                <circle cx="410" cy="230" r="105" fill="none" stroke="#383831" strokeDasharray="3 4" />
                <circle cx="410" cy="230" r="185" fill="none" stroke="#383831" strokeOpacity="0.6" />

                {/* Center SQLite Anchor */}
                <polygon
                  points="410,196 440,213 440,247 410,264 380,247 380,213"
                  fill="#191B1C"
                  stroke="#D0BA90"
                  strokeWidth="1.2"
                />
                <text
                  x="410"
                  y="227"
                  textAnchor="middle"
                  fill="#D0BA90"
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  SQLITE
                </text>
                <text
                  x="410"
                  y="241"
                  textAnchor="middle"
                  fill="#969891"
                  fontSize="9"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  STORE
                </text>

                {/* Category Anchors & Member Nodes */}
                {(Object.keys(grouped) as MemoryCategory[]).map((cat) => {
                  const items = grouped[cat];
                  const angle = CATEGORY_ANGLES[cat];
                  const cx = 410 + Math.cos(angle) * 105;
                  const cy = 230 + Math.sin(angle) * 105;

                  return (
                    <g key={cat}>
                      <line
                        x1="410"
                        y1="230"
                        x2={cx}
                        y2={cy}
                        stroke="#383831"
                        strokeWidth="1"
                      />
                      <rect
                        x={cx - 42}
                        y={cy - 12}
                        width="84"
                        height="24"
                        fill="#090A0B"
                        stroke="#383831"
                      />
                      <text
                        x={cx}
                        y={cy + 3}
                        textAnchor="middle"
                        fill="#E4E1D9"
                        fontSize="10"
                        fontFamily="IBM Plex Mono, monospace"
                      >
                        {cat} ({items.length})
                      </text>

                      {items.map((mem, idx) => {
                        const spread = items.length === 1 ? 0 : (idx - (items.length - 1) / 2) * 0.28;
                        const nodeAngle = angle + spread;
                        const mx = 410 + Math.cos(nodeAngle) * 185;
                        const my = 230 + Math.sin(nodeAngle) * 185;
                        const isSelected = selectedMemory?.id === mem.id;

                        return (
                          <g
                            key={mem.id}
                            onClick={() => setSelectedId(mem.id)}
                            className="cursor-pointer"
                          >
                            <line
                              x1={cx}
                              y1={cy}
                              x2={mx}
                              y2={my}
                              stroke={isSelected ? '#D0BA90' : '#383831'}
                              strokeWidth={isSelected ? 1.5 : 1}
                            />
                            <circle
                              cx={mx}
                              cy={my}
                              r={isSelected ? 11 : 8}
                              fill={isSelected ? '#D0BA90' : '#191B1C'}
                              stroke={mem.sensitive ? '#B85B40' : '#D0BA90'}
                              strokeWidth="1.2"
                            />
                            <text
                              x={mx + (Math.cos(nodeAngle) >= 0 ? 15 : -15)}
                              y={my + 3}
                              textAnchor={Math.cos(nodeAngle) >= 0 ? 'start' : 'end'}
                              fill={isSelected ? '#D0BA90' : '#E4E1D9'}
                              fontSize="10"
                              fontFamily="IBM Plex Mono, monospace"
                            >
                              {mem.id} · {mem.semanticScore.toFixed(2)}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  );
                })}
              </svg>
            </div>
          ) : (
            <div className="border border-[#383831] bg-[#101112] overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#383831] bg-[#191B1C] font-mono text-[11px] text-[#969891]">
                    <th className="py-2.5 px-3 font-medium">ID</th>
                    <th className="py-2.5 px-3 font-medium">Category</th>
                    <th className="py-2.5 px-3 font-medium">Title & Content</th>
                    <th className="py-2.5 px-3 font-medium">Relevance</th>
                    <th className="py-2.5 px-3 font-medium">Source</th>
                    <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#383831]/60">
                  {filtered.map((mem) => (
                    <tr
                      key={mem.id}
                      onClick={() => setSelectedId(mem.id)}
                      className={`cursor-pointer transition-colors ${
                        selectedMemory?.id === mem.id
                          ? 'bg-[#191B1C]'
                          : 'hover:bg-[#191B1C]/40'
                      }`}
                    >
                      <td className="py-2.5 px-3 font-mono text-[#D0BA90] whitespace-nowrap">
                        {mem.id}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#969891] whitespace-nowrap">
                        {mem.category}
                      </td>
                      <td className="py-2.5 px-3 max-w-md">
                        <div className="font-medium text-[#E4E1D9]">{mem.title}</div>
                        <div className="text-[#969891] truncate mt-0.5">
                          {maskIfPrivate(mem.content, privacyMode, mem.sensitive)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[#E4E1D9] whitespace-nowrap">
                        {(mem.semanticScore * 100).toFixed(0)}%
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#969891] whitespace-nowrap">
                        {mem.sourceRef}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          aria-label={`Edit ${mem.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditing({ ...mem });
                          }}
                          className="p-1.5 text-[#969891] hover:text-[#D0BA90]"
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${mem.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(mem.id);
                          }}
                          className="p-1.5 text-[#969891] hover:text-[#B85B40]"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Record Inspector */}
        <aside
          aria-label="Selected Memory Details"
          className="w-full xl:w-96 border-t xl:border-t-0 xl:border-l border-[#383831] bg-[#101112] p-5 overflow-y-auto shrink-0"
        >
          {selectedMemory ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-mono text-[#D0BA90]">
                    {selectedMemory.id} · {selectedMemory.category}
                  </div>
                  <h2 className="font-display text-sm font-semibold text-[#E4E1D9] mt-1">
                    {selectedMemory.title}
                  </h2>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    aria-label={`Edit selected memory ${selectedMemory.title}`}
                    onClick={() => setEditing({ ...selectedMemory })}
                    className="p-1.5 border border-[#383831] bg-[#090A0B] text-[#969891] hover:text-[#D0BA90]"
                  >
                    <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete selected memory ${selectedMemory.title}`}
                    onClick={() => setConfirmDeleteId(selectedMemory.id)}
                    className="p-1.5 border border-[#383831] bg-[#090A0B] text-[#969891] hover:text-[#B85B40]"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="border border-[#383831] bg-[#090A0B] p-3.5 text-xs text-[#E4E1D9] leading-relaxed">
                {maskIfPrivate(selectedMemory.content, privacyMode, selectedMemory.sensitive)}
              </div>

              <dl className="space-y-2 text-xs font-mono border-t border-[#383831] pt-3">
                <div className="flex justify-between">
                  <dt className="text-[#969891]">Semantic Score</dt>
                  <dd className="text-[#D0BA90] tabular-nums">
                    {selectedMemory.semanticScore.toFixed(2)} ({Math.round(selectedMemory.semanticScore * 100)}%)
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#969891]">Source Type</dt>
                  <dd className="text-[#E4E1D9]">{selectedMemory.sourceType}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#969891]">Source Reference</dt>
                  <dd className="text-[#E4E1D9]">{selectedMemory.sourceRef}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#969891]">Sensitivity</dt>
                  <dd className={selectedMemory.sensitive ? 'text-[#B85B40]' : 'text-[#E4E1D9]'}>
                    {selectedMemory.sensitive ? 'Sensitive (Approval Protected)' : 'Standard'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#969891]">Verification</dt>
                  <dd className="text-[#E4E1D9]">
                    {selectedMemory.verified ? 'Verified' : 'Unverified Extraction'}
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <p className="text-xs text-[#969891]">Select a memory node or row to inspect details.</p>
          )}
        </aside>
      </div>

      {/* Edit Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 bg-[#090A0B]/85 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Memory Record"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg bg-[#101112] border border-[#383831] p-5 space-y-4"
          >
            <h2 className="font-display text-sm font-semibold text-[#E4E1D9]">
              Edit Memory {editing.id}
            </h2>
            <div>
              <label htmlFor="edit-mem-title" className="block text-xs text-[#969891] mb-1">
                Title
              </label>
              <input
                id="edit-mem-title"
                type="text"
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="w-full bg-[#090A0B] border border-[#383831] px-3 py-2 text-xs text-[#E4E1D9]"
              />
            </div>
            <div>
              <label htmlFor="edit-mem-content" className="block text-xs text-[#969891] mb-1">
                Content
              </label>
              <textarea
                id="edit-mem-content"
                rows={4}
                value={editing.content}
                onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                className="w-full bg-[#090A0B] border border-[#383831] px-3 py-2 text-xs text-[#E4E1D9]"
              />
            </div>
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs text-[#E4E1D9]">
                <input
                  type="checkbox"
                  checked={editing.sensitive}
                  onChange={(e) => setEditing({ ...editing, sensitive: e.target.checked })}
                />
                Mark as sensitive personal context
              </label>
              <select
                aria-label="Category"
                value={editing.category}
                onChange={(e) =>
                  setEditing({ ...editing, category: e.target.value as MemoryCategory })
                }
                className="bg-[#090A0B] border border-[#383831] px-2.5 py-1.5 text-xs font-mono text-[#E4E1D9]"
              >
                {CATEGORIES.filter((c) => c !== 'all').map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#383831]">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-3.5 py-1.5 border border-[#383831] text-xs text-[#969891]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Explicit Deletion Confirmation Dialog */}
      {confirmDeleteId && (
        <div
          className="fixed inset-0 z-50 bg-[#090A0B]/85 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Memory Deletion"
        >
          <div className="w-full max-w-md bg-[#101112] border border-[#B85B40] p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-[#E4E1D9]">
              Confirm Permanent Memory Deletion
            </h2>
            <p className="text-xs text-[#969891] leading-relaxed">
              Delete record <span className="font-mono text-[#D0BA90]">{confirmDeleteId}</span> from the active SQLite memory matrix? This action removes it from future semantic retrieval.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#383831]">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-3.5 py-1.5 border border-[#383831] text-xs text-[#E4E1D9]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteMemory(confirmDeleteId);
                  setConfirmDeleteId(null);
                }}
                className="px-4 py-1.5 bg-[#B85B40] text-[#E4E1D9] text-xs font-semibold"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
