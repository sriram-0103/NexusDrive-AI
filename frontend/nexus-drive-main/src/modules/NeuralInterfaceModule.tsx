import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Square,
} from 'lucide-react';
import { nexusApi } from '../services/apiClient';
import { useNexusStore } from '../store/useNexusStore';
import type { ChatMessage } from '../types/nexus';
import {
  filterMemories,
  maskIfPrivate,
  requiresExternalContextApproval,
} from '../utils/nexusLogic';

export function NeuralInterfaceModule() {
  const models = useNexusStore((s) => s.models);
  const activeModelId = useNexusStore((s) => s.activeModelId);
  const setActiveModel = useNexusStore((s) => s.setActiveModel);
  const localOnlyMode = useNexusStore((s) => s.localOnlyMode);
  const setLocalOnlyMode = useNexusStore((s) => s.setLocalOnlyMode);
  const autoRouting = useNexusStore((s) => s.autoRouting);
  const setAutoRouting = useNexusStore((s) => s.setAutoRouting);
  const dataMode = useNexusStore((s) => s.dataMode);
  const privacyMode = useNexusStore((s) => s.privacyMode);
  const researchMode = useNexusStore((s) => s.researchMode);
  const memories = useNexusStore((s) => s.memories);
  const threads = useNexusStore((s) => s.threads);
  const activeThreadId = useNexusStore((s) => s.activeThreadId);
  const setActiveThread = useNexusStore((s) => s.setActiveThread);
  const createThread = useNexusStore((s) => s.createThread);
  const appendMessage = useNexusStore((s) => s.appendMessage);
  const updateMessage = useNexusStore((s) => s.updateMessage);
  const pushEvent = useNexusStore((s) => s.pushEvent);

  const [prompt, setPrompt] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [pendingApproval, setPendingApproval] = useState<{
    promptText: string;
    targetModelId: string;
    contextSources: Array<{ id: string; title: string; category: ChatMessage['role'] | string; score: number }>;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const streamIntervalRef = useRef<number | null>(null);

  const activeThread = threads.find((t) => t.id === activeThreadId) ?? threads[0];
  const activeModel = models.find((m) => m.id === activeModelId) ?? models[0];

  const relevantMemories = useMemo(() => {
    const q = prompt.trim();
    const matched = filterMemories(memories, { query: q.split(' ')[0] || '', category: 'all' });
    return (matched.length > 0 ? matched : memories).slice(0, 3);
  }, [memories, prompt]);

  const stopGeneration = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (streamIntervalRef.current !== null) {
      window.clearInterval(streamIntervalRef.current);
      streamIntervalRef.current = null;
    }
    setIsStreaming(false);
    pushEvent({
      module: 'neural-interface',
      level: 'warn',
      message: 'Active generation stream cancelled by user.',
    });
  };

  const executePrompt = async (
    text: string,
    targetModelId: string,
    externalApproved: boolean
  ) => {
    setErrorBanner(null);
    const threadId = activeThread?.id ?? createThread(text.slice(0, 36));
    const chosenModel = models.find((m) => m.id === targetModelId);

    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: text,
      modelId: targetModelId,
      timestamp: new Date().toISOString(),
    };
    appendMessage(threadId, userMsg);

    const assistantId = `msg-a-${Date.now() + 1}`;
    const sources = relevantMemories.map((m) => ({
      id: m.id,
      title: m.title,
      category: m.category,
      score: m.semanticScore,
    }));

    appendMessage(threadId, {
      id: assistantId,
      role: 'assistant',
      content: '',
      modelId: targetModelId,
      timestamp: new Date().toISOString(),
      memorySources: sources,
      externalContextApproved: externalApproved,
    });

    setIsStreaming(true);

    if (dataMode === 'live') {
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const res = await nexusApi.sendChatMessage(
          {
            threadId,
            modelId: targetModelId,
            prompt: text,
            localOnly: localOnlyMode,
            autoRoute: autoRouting,
            approvedContextIds: externalApproved ? sources.map((s) => s.id) : [],
          },
          controller.signal
        );
        updateMessage(threadId, assistantId, {
          content: res.content,
          modelId: res.modelId || targetModelId,
        });
        setIsStreaming(false);
      } catch (err) {
        const msg =
          (err as { message?: string }).message || 'FastAPI inference request failed.';
        updateMessage(threadId, assistantId, {
          content: '',
          error: msg,
        });
        setErrorBanner(msg);
        setIsStreaming(false);
      } finally {
        abortRef.current = null;
      }
      return;
    }

    // Simulated streaming demonstration response (explicitly local demonstration)
    if (chosenModel && !chosenModel.available) {
      updateMessage(threadId, assistantId, {
        error: chosenModel.errorDetail || 'Selected provider is currently unavailable.',
      });
      setErrorBanner(chosenModel.errorDetail || 'Selected provider is currently unavailable.');
      setIsStreaming(false);
      return;
    }

    const simulatedFullText = `[Simulated ${
      chosenModel?.name ?? targetModelId
    } Response]\n\nProcessed query: "${text}"\n\nGrounded against ${
      sources.length
    } retrieved SQLite memory records (${sources
      .map((s) => s.id)
      .join(', ')}). ${
      chosenModel?.location === 'external'
        ? 'External context packet transmitted only after explicit user approval.'
        : 'Executed on-device via local Ollama Qwen 2.5 1.5B without external network egress.'
    }`;

    const chunks = simulatedFullText.split(' ');
    let cursor = 0;

    streamIntervalRef.current = window.setInterval(() => {
      cursor += 3;
      const partial = chunks.slice(0, cursor).join(' ');
      updateMessage(threadId, assistantId, { content: partial });
      if (cursor >= chunks.length) {
        if (streamIntervalRef.current !== null) {
          window.clearInterval(streamIntervalRef.current);
          streamIntervalRef.current = null;
        }
        setIsStreaming(false);
      }
    }, 35);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isStreaming) return;

    const effectiveModel =
      localOnlyMode
        ? models.find((m) => m.location === 'local') ?? activeModel
        : activeModel;

    const targetLocation = effectiveModel?.location ?? 'local';
    const check = requiresExternalContextApproval({
      targetLocation,
      localOnlyMode,
      includedContextCount: relevantMemories.length,
      alreadyApproved: false,
    });

    if (!check.allowed && !check.needsApproval) {
      setErrorBanner(check.reason);
      return;
    }

    if (check.needsApproval && effectiveModel) {
      setPendingApproval({
        promptText: trimmed,
        targetModelId: effectiveModel.id,
        contextSources: relevantMemories.map((m) => ({
          id: m.id,
          title: m.title,
          category: m.category,
          score: m.semanticScore,
        })),
      });
      return;
    }

    setPrompt('');
    void executePrompt(trimmed, effectiveModel?.id ?? activeModelId, false);
  };

  return (
    <div className="h-full flex flex-col lg:flex-row min-h-0 bg-[#090A0B]">
      {/* Left Conversation History Rail */}
      <aside
        aria-label="Conversation History"
        className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-[#383831] bg-[#101112] flex flex-col shrink-0"
      >
        <div className="p-3 border-b border-[#383831] flex items-center justify-between gap-2">
          <h2 className="text-xs font-mono text-[#D0BA90] uppercase tracking-wider">
            Sessions
          </h2>
          <button
            type="button"
            onClick={() => createThread(`Session ${threads.length + 1}`)}
            className="px-2 py-1 border border-[#383831] bg-[#090A0B] text-[11px] text-[#E4E1D9] hover:border-[#D0BA90] inline-flex items-center gap-1"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            New
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#383831]/40 max-h-40 lg:max-h-none">
          {threads.map((thread) => {
            const isCurrent = thread.id === activeThread?.id;
            return (
              <button
                key={thread.id}
                type="button"
                onClick={() => setActiveThread(thread.id)}
                className={`w-full text-left px-3 py-2.5 transition-colors ${
                  isCurrent ? 'bg-[#191B1C] text-[#D0BA90]' : 'text-[#E4E1D9] hover:bg-[#191B1C]/50'
                }`}
              >
                <div className="text-xs font-medium truncate">{thread.title}</div>
                <div className="text-[10px] font-mono text-[#969891] mt-0.5">
                  {thread.messages.length} turns · {thread.activeCheckpointId || 'No checkpoint'}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Conversational Workspace */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Controls Toolbar */}
        <div className="px-5 py-3 border-b border-[#383831] bg-[#101112] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-base font-semibold text-[#E4E1D9]">
              02. Neural Interface
            </h1>
            <p className="text-xs text-[#969891]">
              Multi-model conversational console with semantic memory grounding & external transfer gate
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="ni-model-select" className="sr-only">
              Select AI Model
            </label>
            <select
              id="ni-model-select"
              value={activeModelId}
              onChange={(e) => setActiveModel(e.target.value)}
              disabled={models.length === 0}
              className="bg-[#090A0B] border border-[#383831] px-2.5 py-1.5 text-xs font-mono text-[#E4E1D9] focus:border-[#D0BA90]"
            >
              {models.length === 0 ? (
                <option value="">No backend models available</option>
              ) : (
                models.map((m) => (
                  <option
                    key={m.id}
                    value={m.id}
                    disabled={localOnlyMode && m.location === 'external'}
                  >
                    {m.name} {m.available ? '' : '(Unavailable)'}
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              onClick={() => setLocalOnlyMode(!localOnlyMode)}
              aria-pressed={localOnlyMode}
              className={`px-3 py-1.5 text-xs font-mono border transition-colors whitespace-nowrap ${
                localOnlyMode
                  ? 'border-[#D0BA90] bg-[#191B1C] text-[#D0BA90]'
                  : 'border-[#383831] bg-[#090A0B] text-[#969891] hover:text-[#E4E1D9]'
              }`}
            >
              Local-Only: {localOnlyMode ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={() => setAutoRouting(!autoRouting)}
              aria-pressed={autoRouting}
              className={`px-3 py-1.5 text-xs font-mono border transition-colors whitespace-nowrap ${
                autoRouting
                  ? 'border-[#D0BA90] bg-[#191B1C] text-[#D0BA90]'
                  : 'border-[#383831] bg-[#090A0B] text-[#969891] hover:text-[#E4E1D9]'
              }`}
            >
              Auto-Routing: {autoRouting ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorBanner && (
            <div
              role="alert"
              className="border border-[#B85B40] bg-[#191B1C] px-4 py-3 text-xs flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-[#B85B40] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-medium text-[#B85B40]">Inference Error</div>
                <p className="text-[#E4E1D9] mt-0.5">{errorBanner}</p>
              </div>
            </div>
          )}

          {!activeThread || activeThread.messages.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center border border-[#383831] bg-[#101112]/40 p-8">
              <p className="font-display text-sm text-[#E4E1D9]">Empty Neural Session</p>
              <p className="text-xs text-[#969891] mt-1 max-w-md">
                Enter a prompt below to query local Qwen 2.5 1.5B or an authorized OpenRouter model. Relevant SQLite memories will be cited inline.
              </p>
            </div>
          ) : (
            activeThread.messages.map((msg) => (
              <article
                key={msg.id}
                className={`border p-4 ${
                  msg.role === 'user'
                    ? 'border-[#383831] bg-[#101112] ml-0 lg:ml-12'
                    : 'border-[#383831] bg-[#191B1C]/60 mr-0 lg:mr-12'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#969891] pb-2 mb-2 border-b border-[#383831]/50">
                  <span className={msg.role === 'user' ? 'text-[#E4E1D9]' : 'text-[#D0BA90]'}>
                    {msg.role === 'user' ? 'Operator' : msg.modelId}
                  </span>
                  <div className="flex items-center gap-2">
                    {msg.externalContextApproved && (
                      <span className="text-[#D0BA90]">Context Sharing Approved</span>
                    )}
                    <span className="tabular-nums">
                      {new Date(msg.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                </div>

                {msg.error ? (
                  <p className="text-xs text-[#B85B40] font-mono">{msg.error}</p>
                ) : msg.content ? (
                  <p className="text-sm text-[#E4E1D9] whitespace-pre-wrap leading-relaxed">
                    {maskIfPrivate(msg.content, privacyMode, msg.role === 'assistant')}
                  </p>
                ) : (
                  <p className="text-xs font-mono text-[#D0BA90]">Streaming inference response...</p>
                )}

                {msg.memorySources && msg.memorySources.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-[#383831]/60">
                    <div className="text-[10px] font-mono text-[#969891] mb-1">
                      Memory Sources Referenced
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-[#E4E1D9]">
                      {msg.memorySources.map((src) => (
                        <span key={src.id}>
                          <span className="text-[#D0BA90]">{src.id}</span> · {src.title}
                          {researchMode && (
                            <span className="text-[#969891]"> ({src.score.toFixed(2)})</span>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            ))
          )}
        </div>

        {/* Prompt Input Bar */}
        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-[#383831] bg-[#101112]"
        >
          <div className="flex items-center justify-between text-[11px] font-mono text-[#969891] mb-2">
            <span>
              Routing: {localOnlyMode ? 'Local Ollama Only' : activeModel?.name ?? 'Unavailable'}
              {' · '}
              {relevantMemories.length} candidate memory records
            </span>
            <span>
              {activeModel?.location === 'external' && !localOnlyMode
                ? 'External provider requires approval'
                : 'On-device private execution'}
            </span>
          </div>

          <div className="flex gap-2">
            <label htmlFor="ni-prompt-input" className="sr-only">
              Message prompt
            </label>
            <input
              id="ni-prompt-input"
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Transmit instruction or query persistent memory..."
              className="flex-1 bg-[#090A0B] border border-[#383831] px-3.5 py-2.5 text-sm text-[#E4E1D9] placeholder:text-[#969891] focus:border-[#D0BA90]"
            />
            {isStreaming ? (
              <button
                type="button"
                onClick={stopGeneration}
                className="px-4 py-2.5 border border-[#B85B40] bg-[#191B1C] text-xs font-medium text-[#E4E1D9] hover:bg-[#B85B40]/20 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 text-[#B85B40]" aria-hidden="true" />
                Cancel
              </button>
            ) : (
              <button
                type="submit"
                disabled={!prompt.trim()}
                className="px-4 py-2.5 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold hover:bg-[#DECBA6] disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                Send
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Contextual Information Sharing Approval Modal */}
      {pendingApproval && (
        <div
          className="fixed inset-0 z-50 bg-[#090A0B]/85 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="External Context Sharing Approval"
        >
          <div className="w-full max-w-lg bg-[#101112] border border-[#D0BA90] p-5 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-[#D0BA90] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="font-display text-sm font-semibold text-[#E4E1D9]">
                  Contextual Information Sharing Approval Required
                </h2>
                <p className="text-xs text-[#969891] mt-1">
                  Target model <span className="font-mono text-[#E4E1D9]">{pendingApproval.targetModelId}</span> is hosted externally via OpenRouter. Review the personal memory records prepared for transmission:
                </p>
              </div>
            </div>

            <div className="border border-[#383831] bg-[#090A0B] divide-y divide-[#383831]/50 max-h-48 overflow-y-auto">
              {pendingApproval.contextSources.map((src) => (
                <div key={src.id} className="px-3 py-2 text-xs flex items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-[#D0BA90]">{src.id}</span>
                    <span className="text-[#E4E1D9] ml-2">{src.title}</span>
                  </div>
                  <span className="font-mono text-[11px] text-[#969891]">
                    {src.category} · {src.score.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#383831]">
              <button
                type="button"
                onClick={() => setPendingApproval(null)}
                className="px-3.5 py-2 border border-[#383831] bg-[#090A0B] text-xs text-[#969891] hover:text-[#E4E1D9]"
              >
                Cancel Transfer
              </button>
              <button
                type="button"
                onClick={() => {
                  const text = pendingApproval.promptText;
                  setPendingApproval(null);
                  setPrompt('');
                  setLocalOnlyMode(true);
                  void executePrompt(text, 'ollama/qwen2.5:1.5b', false);
                }}
                className="px-3.5 py-2 border border-[#383831] bg-[#191B1C] text-xs text-[#E4E1D9] hover:border-[#D0BA90]"
              >
                Route to Local Qwen Instead
              </button>
              <button
                type="button"
                onClick={() => {
                  const { promptText, targetModelId } = pendingApproval;
                  setPendingApproval(null);
                  setPrompt('');
                  void executePrompt(promptText, targetModelId, true);
                }}
                className="px-4 py-2 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold hover:bg-[#DECBA6] inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Approve & Transmit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
