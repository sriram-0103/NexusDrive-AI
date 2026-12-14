
import { useEffect, useRef, useState } from 'react';

import {
  Brain,
  Send,
  Plus,
  Square,
  ShieldCheck,
  AlertTriangle,
  Database,
  LoaderCircle,
  Lock,
  Layers,
} from 'lucide-react';

import { nexusApi } from '../services/apiClient';
import { LiveMemoryApproval } from './LiveMemoryApproval';
import { useNexusStore } from '../store/useNexusStore';


// ==========================================
// CONFIGURATION
// ==========================================

const LOCAL_MODEL_ID = 'ollama/qwen2.5:1.5b';

const MAX_HISTORY_TURNS = 3;

const MAX_HISTORY_MESSAGE_CHARS = 500;


// ==========================================
// DATA STRUCTURES
// ==========================================

interface MemorySource {
  id: string;
  title: string;
  score: number;
}

interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ContextMetadata {
  historyTurnsUsed: number;
  contextAwareRetrieval: boolean;
  retrievedMemoryCount: number;
  localOnly: boolean;
}

interface ChatTurn {
  id: string;
  prompt: string;
  answer: string;
  sources: MemorySource[];

  status:
    | 'pending'
    | 'completed'
    | 'error'
    | 'cancelled';

  error?: string;
  durationMs?: number;
  contextMetadata?: ContextMetadata;
}

interface ChatResponse {
  content: string;
  modelId: string;
  memorySources: MemorySource[];
  contextMetadata: ContextMetadata;
}


// ==========================================
// CONVERSATION HISTORY CONSTRUCTION
// ==========================================

function limitHistoryMessage(content: string): string {

  return Array.from(content.trim())
    .slice(0, MAX_HISTORY_MESSAGE_CHARS)
    .join('');
}


function buildConversationHistory(
  turns: ChatTurn[]
): HistoryMessage[] {

  const completedTurns = turns
    .filter(
      (turn) =>
        turn.status === 'completed' &&
        turn.prompt.trim() &&
        turn.answer.trim()
    )
    .slice(-MAX_HISTORY_TURNS);

  const history: HistoryMessage[] = [];

  for (const turn of completedTurns) {

    history.push({
      role: 'user',
      content: limitHistoryMessage(turn.prompt),
    });

    history.push({
      role: 'assistant',
      content: limitHistoryMessage(turn.answer),
    });
  }

  return history;
}


// ==========================================
// ERROR HANDLING
// ==========================================

function getErrorMessage(error: unknown): string {

  if (typeof error === 'object' && error !== null) {

    if ('status' in error && error.status === 409) {

      return 'Local AI is busy. Please retry shortly.';
    }

    if ('status' in error && error.status === 503) {

      return 'Local Qwen or embedding service unavailable.';
    }

    if ('status' in error && error.status === 401) {

      return 'Vault authentication is no longer valid.';
    }

    if ('status' in error && error.status === 422) {

      return 'Invalid prompt or conversation history.';
    }

    if (
      'message' in error &&
      typeof error.message === 'string'
    ) {
      return error.message;
    }
  }

  return 'Local inference request failed.';
}


// ==========================================
// LIVE NEURAL INTERFACE
// ==========================================

export function LiveNeuralInterfaceModule() {

  const vault = useNexusStore((s) => s.vault);

  const dataMode = useNexusStore((s) => s.dataMode);

  const vaultBusy = useNexusStore((s) => s.vaultBusy);

  const vaultTestMode = useNexusStore(
    (s) => s.vaultTestMode
  );

  const privacyMode = useNexusStore(
    (s) => s.privacyMode
  );

  const researchMode = useNexusStore(
    (s) => s.researchMode
  );


  const [prompt, setPrompt] = useState('');

  const [turns, setTurns] = useState<ChatTurn[]>([]);

  const [busy, setBusy] = useState(false);

  const [threadId, setThreadId] = useState(
    () => crypto.randomUUID()
  );


  const requestRef = useRef<{
    id: string;
    controller: AbortController;
  } | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);


  const authorized =
    dataMode === 'live' &&
    vault.status === 'unlocked' &&
    vaultTestMode === true &&
    nexusApi.hasSession();


  const availableHistoryTurns =
    buildConversationHistory(turns).length / 2;


  // ========================================
  // SESSION SECURITY
  // ========================================

  useEffect(() => {

    setTurns([]);
    setPrompt('');
    setBusy(false);
    setThreadId(crypto.randomUUID());

    return () => {

      requestRef.current?.controller.abort();
      requestRef.current = null;
    };

  }, [vault.unlockedAt, authorized]);


  useEffect(() => {

    bottomRef.current?.scrollIntoView({
      behavior: 'auto',
      block: 'end',
    });

  }, [turns]);


  const updateTurn = (
    id: string,
    patch: Partial<ChatTurn>
  ) => {

    setTurns((previous) =>
      previous.map((turn) =>
        turn.id === id
          ? { ...turn, ...patch }
          : turn
      )
    );
  };


  // ========================================
  // CONTEXT-AWARE LOCAL AI REQUEST
  // ========================================

  const sendPrompt = async () => {

    const text = prompt.trim();

    if (
      !text ||
      text.length > 4000 ||
      !authorized ||
      vaultBusy ||
      requestRef.current
    ) {
      return;
    }

    // Capture completed previous turns
    // before adding the current question.

    const history =
      buildConversationHistory(turns);


    const id = crypto.randomUUID();

    const controller = new AbortController();

    const sessionStartedAt = vault.unlockedAt;

    const started = performance.now();


    requestRef.current = {
      id,
      controller,
    };


    setBusy(true);
    setPrompt('');

    setTurns((previous) => [
      ...previous,
      {
        id,
        prompt: text,
        answer: '',
        sources: [],
        status: 'pending',
      },
    ]);


    const canAcceptResponse = () => {

      const state = useNexusStore.getState();

      return (
        requestRef.current?.id === id &&
        !controller.signal.aborted &&
        state.dataMode === 'live' &&
        state.vault.status === 'unlocked' &&
        state.vault.unlockedAt === sessionStartedAt &&
        state.vaultTestMode === true &&
        nexusApi.hasSession()
      );
    };


    try {

      const result =
        await nexusApi.request<ChatResponse>(
          '/api/chat/completions',
          {
            method: 'POST',

            authenticated: true,

            timeoutMs: 240000,

            signal: controller.signal,

            body: JSON.stringify({

              threadId,

              modelId: LOCAL_MODEL_ID,

              prompt: text,

              localOnly: true,

              autoRoute: false,

              approvedContextIds: [],

              // NEW: Send recent conversation context.

              history,
            }),
          }
        );


      if (!canAcceptResponse()) return;


      if (
        result.modelId !== LOCAL_MODEL_ID ||
        typeof result.content !== 'string' ||
        !result.content.trim() ||
        !Array.isArray(result.memorySources)
      ) {

        throw new Error(
          'Invalid local inference response.'
        );
      }


      // Verify actual backend context metadata.
      // Do not invent continuity results.

      const metadata = result.contextMetadata;

      if (
        !metadata ||
        metadata.localOnly !== true ||
        metadata.historyTurnsUsed !== history.length / 2 ||
        typeof metadata.contextAwareRetrieval !== 'boolean' ||
        metadata.retrievedMemoryCount !== result.memorySources.length
      ) {

        throw new Error(
          'Backend conversation context could not be verified.'
        );
      }


      updateTurn(id, {

        answer: result.content,

        sources: result.memorySources,

        contextMetadata: metadata,

        status: 'completed',

        durationMs: Math.round(
          performance.now() - started
        ),
      });


    } catch (error) {

      if (!canAcceptResponse()) return;

      updateTurn(id, {
        status: 'error',
        error: getErrorMessage(error),
      });


    } finally {

      if (requestRef.current?.id === id) {

        requestRef.current = null;

        setBusy(false);
      }
    }
  };


  // ========================================
  // CANCEL CURRENT REQUEST
  // ========================================

  const cancelRequest = () => {

    const current = requestRef.current;

    if (!current) return;

    requestRef.current = null;

    current.controller.abort();

    updateTurn(current.id, {
      status: 'cancelled',
      error:
        'Browser request cancelled. Local inference may still be finishing.',
    });

    setBusy(false);
  };


  // ========================================
  // RESET CONVERSATION
  // ========================================

  const newSession = () => {

    if (requestRef.current || vaultBusy) return;

    setTurns([]);
    setPrompt('');
    setThreadId(crypto.randomUUID());
  };


  // ========================================
  // AUTHENTICATION BOUNDARY
  // ========================================

  if (!authorized || vaultBusy) {

    return (
      <div className="p-6">

        <div className="border border-[#383831] bg-[#101112] p-6">

          <Lock className="w-6 h-6 text-[#D0BA90] mb-3" />

          <h2 className="text-sm text-[#E4E1D9]">
            Neural Interface Restricted
          </h2>

          <p className="text-xs text-[#969891] mt-2">
            An authenticated vault session is required.
          </p>

        </div>

      </div>
    );
  }


  // ========================================
  // OBSIDIAN INTERFACE
  // ========================================

  return (

    <div className="h-full min-h-0 flex flex-col bg-[#090A0B]">

      {/* HEADER */}

      <div className="px-5 py-4 border-b border-[#383831] bg-[#101112] flex flex-wrap justify-between items-center gap-4">

        <div>

          <h1 className="font-display text-base font-semibold text-[#E4E1D9] flex items-center gap-2">

            <Brain className="w-5 h-5 text-[#D0BA90]" />

            02. Neural Interface

          </h1>

          <p className="text-xs text-[#969891] mt-1">

            Personalized local AI with conversational
            continuity and semantic memory retrieval

          </p>

        </div>


        <button
          type="button"
          disabled={busy}
          onClick={newSession}
          className="px-3 py-2 border border-[#383831] text-xs text-[#D0BA90] inline-flex items-center gap-2 hover:border-[#D0BA90] disabled:opacity-40"
        >

          <Plus className="w-4 h-4" />

          New Session

        </button>

      </div>


      {/* MODEL STATUS */}

      <div className="px-5 py-3 border-b border-[#383831] bg-[#101112] flex flex-wrap items-center gap-3 text-[11px] font-mono">

        <span className="border border-[#383831] px-3 py-2 text-[#E4E1D9]">
          Qwen 2.5 1.5B
        </span>

        <span className="border border-[#514A38] px-3 py-2 text-[#D0BA90]">
          LOCAL-ONLY: ON
        </span>

        <span className="border border-[#383831] px-3 py-2 text-[#969891]">
          AUTO-ROUTING: OFF
        </span>

        <span className="border border-[#514A38] px-3 py-2 text-[#D0BA90]">
          CONTEXT: {availableHistoryTurns}/3 TURNS
        </span>

        <span className="flex items-center gap-2 text-[#D0BA90]">

          <ShieldCheck className="w-4 h-4" />

          AUTHENTICATED

        </span>

      </div>


      {/* CONTINUITY NOTICE */}

      <div className="px-5 py-3 border-b border-[#383831] text-xs text-[#969891]">

        LIVE BACKEND - Temporary encrypted vault.
        Up to three previous completed conversation
        turns are supplied with each prompt.
        Online providers and automatic memory saving
        remain disabled.

      </div>


      {/* MESSAGE AREA */}

      <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">


        {turns.length === 0 && (

          <div className="min-h-[300px] flex flex-col justify-center items-center text-center border border-[#383831] bg-[#101112] p-8">

            <Brain className="w-12 h-12 text-[#D0BA90] mb-5" />

            <h2 className="font-display text-lg text-[#E4E1D9]">

              NexusDrive Intelligence Core

            </h2>

            <p className="text-xs text-[#969891] mt-3 max-w-md">

              Start a conversation with your personalized
              local AI. NexusDrive combines recent
              conversation history with relevant
              long-term memory records.

            </p>

          </div>

        )}


        {turns.map((turn) => (

          <div key={turn.id} className="space-y-4">


            {/* USER MESSAGE */}

            <article className="border border-[#383831] bg-[#101112] p-4 lg:ml-12">

              <div className="text-[11px] font-mono text-[#969891] border-b border-[#383831] pb-2 mb-3">

                OPERATOR

              </div>

              <p className="text-sm text-[#E4E1D9] whitespace-pre-wrap break-words">

                {privacyMode
                  ? 'Message hidden by privacy mode'
                  : turn.prompt}

              </p>

            </article>


            {/* AI RESPONSE */}

            <article className="border border-[#383831] bg-[#191B1C]/60 p-4 lg:mr-12">

              <div className="flex items-center justify-between gap-3 border-b border-[#383831] pb-2 mb-3">

                <span className="text-[11px] font-mono text-[#D0BA90]">

                  NEXUSDRIVE / LOCAL QWEN

                </span>

                {turn.durationMs !== undefined && (

                  <span className="text-[11px] font-mono text-[#969891]">

                    {(turn.durationMs / 1000).toFixed(2)} s

                  </span>

                )}

              </div>


              {turn.status === 'pending' && (

                <div className="flex items-center gap-3 text-xs text-[#D0BA90]">

                  <LoaderCircle className="w-4 h-4 animate-spin" />

                  Retrieving context and generating response...

                </div>

              )}


              {turn.error && (

                <div className="flex items-start gap-2 text-xs text-[#B85B40]">

                  <AlertTriangle className="w-4 h-4 shrink-0" />

                  {turn.error}

                </div>

              )}


              {turn.status === 'completed' && (

                <>

                  <p className="text-sm text-[#E4E1D9] whitespace-pre-wrap break-words leading-relaxed">

                    {privacyMode
                      ? 'Response hidden by privacy mode'
                      : turn.answer}

                  </p>


                  {/* CONTEXT METADATA */}

                  {turn.contextMetadata && (

                    <div className="mt-4 pt-4 border-t border-[#383831] space-y-3">

                      <div className="flex items-center gap-2 text-[11px] font-mono text-[#D0BA90]">

                        <Layers className="w-3.5 h-3.5" />

                        CONVERSATION CONTEXT

                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">


                        <div className="border border-[#383831] bg-[#090A0B] p-3">

                          <div className="text-[10px] text-[#969891] font-mono">
                            HISTORY TURNS
                          </div>

                          <div className="text-sm text-[#D0BA90] mt-1">
                            {turn.contextMetadata.historyTurnsUsed}
                          </div>

                        </div>


                        <div className="border border-[#383831] bg-[#090A0B] p-3">

                          <div className="text-[10px] text-[#969891] font-mono">
                            CONTEXT-AWARE RETRIEVAL
                          </div>

                          <div className="text-sm text-[#D0BA90] mt-1">

                            {turn.contextMetadata.contextAwareRetrieval
                              ? 'Enabled'
                              : 'Not needed'}

                          </div>

                        </div>


                        <div className="border border-[#383831] bg-[#090A0B] p-3">

                          <div className="text-[10px] text-[#969891] font-mono">
                            RETRIEVED MEMORIES
                          </div>

                          <div className="text-sm text-[#D0BA90] mt-1">

                            {turn.contextMetadata.retrievedMemoryCount}

                          </div>

                        </div>

                      </div>

                    </div>

                  )}


                  {/* LONG-TERM MEMORY SOURCES */}

                  <div className="mt-4 pt-4 border-t border-[#383831] space-y-2">

                    <div className="flex items-center gap-2 text-[11px] font-mono text-[#D0BA90]">

                      <Database className="w-3.5 h-3.5" />

                      RETRIEVED MEMORY CONTEXT

                    </div>


                    {turn.sources.length === 0 && (

                      <p className="text-xs text-[#969891]">

                        No memory exceeded the
                        retrieval threshold.

                      </p>

                    )}


                    {turn.sources.map((source, index) => (

                      <div
                        key={source.id}
                        className="border border-[#383831] bg-[#090A0B] px-3 py-2 flex items-center justify-between gap-3"
                      >

                        <span className="text-xs text-[#E4E1D9] break-all">

                          {privacyMode
                            ? `Memory ${index + 1}`
                            : source.title}

                        </span>


                        {researchMode && (

                          <span className="text-xs font-mono text-[#D0BA90]">

                            {source.score.toFixed(4)}

                          </span>

                        )}

                      </div>

                    ))}

                  </div>

                </>

              )}

            </article>

            {turn.status === 'completed' && (
              <LiveMemoryApproval
                key={turn.id}
                statement={turn.prompt}
              />
            )}

          </div>

        ))}

        <div ref={bottomRef} />

      </div>


      {/* PROMPT INPUT */}

      <form
        onSubmit={(event) => {

          event.preventDefault();

          void sendPrompt();

        }}
        className="p-4 border-t border-[#383831] bg-[#101112]"
      >

        <div className="flex justify-between gap-3 text-[11px] font-mono text-[#969891] mb-2">

          <span>

            Local Ollama inference |
            {' '}
            {availableHistoryTurns} previous turns available

          </span>

          <span>

            {prompt.length}/4000

          </span>

        </div>


        <div className="flex gap-2">

          <input
            type="text"
            aria-label="Message prompt"
            value={prompt}
            maxLength={4000}
            disabled={busy}
            onChange={(event) =>
              setPrompt(event.target.value)
            }
            placeholder="Ask NexusDrive AI or continue your conversation..."
            className="flex-1 min-w-0 bg-[#090A0B] border border-[#383831] px-3.5 py-2.5 text-sm text-[#E4E1D9] focus:border-[#D0BA90] disabled:opacity-50"
          />


          {busy ? (

            <button
              type="button"
              onClick={cancelRequest}
              className="px-4 py-2.5 border border-[#B85B40] text-xs text-[#E4E1D9] inline-flex items-center gap-2"
            >

              <Square className="w-3.5 h-3.5 text-[#B85B40]" />

              Cancel

            </button>

          ) : (

            <button
              type="submit"
              disabled={!prompt.trim()}
              className="px-4 py-2.5 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-40"
            >

              <Send className="w-4 h-4" />

              Send

            </button>

          )}

        </div>

      </form>

    </div>
  );
}
