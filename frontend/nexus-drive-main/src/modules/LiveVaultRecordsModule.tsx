
import { useEffect, useState } from 'react';

import {
  Database,
  Layers,
  Lock,
  RefreshCw,
  LoaderCircle,
  AlertTriangle,
} from 'lucide-react';

import {
  nexusApi,
  type BackendMemoryRecord,
  type BackendCheckpoint,
} from '../services/apiClient';

import { useNexusStore } from '../store/useNexusStore';


type RecordKind = 'memories' | 'checkpoints';

type LiveRecords =
  | {
      kind: 'memories';
      rows: BackendMemoryRecord[];
    }
  | {
      kind: 'checkpoints';
      rows: BackendCheckpoint[];
    };


export function LiveVaultRecordsModule({
  kind,
}: {
  kind: RecordKind;
}) {

  const vault = useNexusStore((s) => s.vault);

  const dataMode = useNexusStore(
    (s) => s.dataMode
  );

  const vaultBusy = useNexusStore(
    (s) => s.vaultBusy
  );

  const vaultTestMode = useNexusStore(
    (s) => s.vaultTestMode
  );

  const privacyMode = useNexusStore(
    (s) => s.privacyMode
  );

  const [records, setRecords] =
    useState<LiveRecords | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState<string | null>(null);

  const [refresh, setRefresh] =
    useState(0);


  const authorized =
    dataMode === 'live' &&
    vault.status === 'unlocked' &&
    vaultTestMode === true &&
    nexusApi.hasSession();

  const isMemory = kind === 'memories';

  const Icon = isMemory ? Database : Layers;


  // ======================================
  // AUTHENTICATED DATA RETRIEVAL
  // ======================================

  useEffect(() => {

    setRecords(null);
    setError(null);

    if (!authorized || vaultBusy) {

      setLoading(false);

      return;
    }

    const controller =
      new AbortController();

    const canAcceptResponse = () => {

      const state =
        useNexusStore.getState();

      return (
        !controller.signal.aborted &&
        state.dataMode === 'live' &&
        state.vault.status === 'unlocked' &&
        state.vaultTestMode === true &&
        !state.vaultBusy &&
        nexusApi.hasSession()
      );
    };

    setLoading(true);

    const loadRecords = async () => {

      try {

        if (kind === 'memories') {

          const result =
            await nexusApi.getMemories(
              controller.signal
            );

          if (canAcceptResponse()) {

            setRecords({
              kind: 'memories',
              rows: result.memories,
            });
          }

        } else {

          const result =
            await nexusApi.getCheckpoints(
              controller.signal
            );

          if (canAcceptResponse()) {

            setRecords({
              kind: 'checkpoints',
              rows: result.checkpoints,
            });
          }
        }

      } catch (err) {

        if (!controller.signal.aborted) {

          setRecords(null);

          setError(
            typeof err === 'object' &&
            err !== null &&
            'status' in err &&
            err.status === 401

              ? 'Vault access denied. Verify your session.'

              : 'Unable to retrieve encrypted vault records.'
          );
        }

      } finally {

        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadRecords();

    return () => {

      controller.abort();
    };

  }, [
    kind,
    authorized,
    vaultBusy,
    vault.unlockedAt,
    refresh,
  ]);


  // ======================================
  // REFRESH RECORDS
  // ======================================

  const refreshRecords = () => {

    if (!authorized || vaultBusy) return;

    setRecords(null);
    setError(null);
    setLoading(true);

    setRefresh((value) => value + 1);
  };


  // ======================================
  // ACCESS RESTRICTION
  // ======================================

  if (!authorized || vaultBusy) {

    return (

      <div className="p-6">

        <div className="border border-[#383831] bg-[#101112] p-6">

          <Lock className="w-6 h-6 text-[#D0BA90] mb-3" />

          <h2 className="text-sm text-[#E4E1D9]">

            Protected Vault Records

          </h2>

          <p className="text-xs text-[#969891] mt-2">

            A verified vault session is required.

          </p>

        </div>

      </div>
    );
  }


  const visibleRecords =
    records?.kind === kind
      ? records
      : null;


  // ======================================
  // OBSIDIAN LIVE RECORDS INTERFACE
  // ======================================

  return (

    <div className="p-5 sm:p-6 max-w-6xl mx-auto space-y-6">

      {/* HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#383831] pb-4">

        <div>

          <h1 className="font-display text-lg font-semibold text-[#E4E1D9] flex items-center gap-3">

            <Icon className="w-5 h-5 text-[#D0BA90]" />

            {isMemory
              ? '03. Memory Matrix'
              : '05. Cognitive State'}

          </h1>

          <p className="text-xs text-[#969891] mt-2">

            {isMemory

              ? 'Persistent personal memory records'

              : 'Stored cognitive task checkpoints'}

          </p>

        </div>

        <button
          type="button"
          onClick={refreshRecords}
          disabled={loading}
          className="px-3 py-2 border border-[#383831] text-xs text-[#D0BA90] inline-flex items-center gap-2 hover:border-[#D0BA90] disabled:opacity-50"
        >

          <RefreshCw
            className={`w-3.5 h-3.5 ${
              loading ? 'animate-spin' : ''
            }`}
          />

          Refresh Records

        </button>

      </div>


      {/* DATA SOURCE NOTICE */}

      <div className="border border-[#D0BA90]/30 bg-[#191B1C] px-4 py-3 text-xs text-[#D0BA90]">

        LIVE BACKEND DATA - TEMPORARY ENCRYPTED VAULT

        <p className="text-[#969891] mt-2">

          Read-only access. Records are retrieved
          from the authenticated Python backend.

          No demonstration data is substituted.

        </p>

      </div>


      {/* RECORD COUNT */}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">

        <div className="border border-[#383831] bg-[#101112] p-4">

          <p className="text-xs font-mono text-[#969891]">

            {isMemory
              ? 'MEMORY RECORDS'
              : 'CHECKPOINT RECORDS'}

          </p>

          <div className="text-3xl font-mono text-[#D0BA90] mt-2">

            {loading
              ? '...'
              : visibleRecords
                ? visibleRecords.rows.length
                : '--'}

          </div>

        </div>


        <div className="border border-[#383831] bg-[#101112] p-4">

          <p className="text-xs font-mono text-[#969891]">

            ACCESS MODE

          </p>

          <div className="text-lg text-[#E4E1D9] mt-2">

            Read Only

          </div>

        </div>


        <div className="border border-[#383831] bg-[#101112] p-4">

          <p className="text-xs font-mono text-[#969891]">

            DATA SOURCE

          </p>

          <div className="text-lg text-[#D0BA90] mt-2">

            FastAPI

          </div>

        </div>

      </div>


      {/* LOADING */}

      {loading && (

        <div
          role="status"
          className="border border-[#383831] bg-[#101112] p-6 flex items-center gap-3 text-xs text-[#969891]"
        >

          <LoaderCircle className="w-4 h-4 animate-spin text-[#D0BA90]" />

          Retrieving encrypted vault records...

        </div>

      )}


      {/* ERROR */}

      {error && (

        <div
          role="alert"
          className="border border-[#B85B40] bg-[#191B1C] p-4 text-xs text-[#B85B40] flex gap-2"
        >

          <AlertTriangle className="w-4 h-4 shrink-0" />

          {error}

        </div>

      )}


      {/* EMPTY STATE */}

      {!loading &&
        !error &&
        visibleRecords?.rows.length === 0 && (

          <div className="border border-[#383831] bg-[#101112] p-6 text-sm text-[#969891]">

            No records available in this vault.

          </div>

        )}


      {/* MEMORY RECORDS */}

      {!loading &&
        visibleRecords?.kind === 'memories' && (

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

            {visibleRecords.rows.map((memory, index) => (

              <article
                key={memory.key}
                className="border border-[#383831] bg-[#101112] p-5 space-y-3 min-w-0"
              >

                <div className="flex items-center justify-between gap-3">

                  <span className="text-[11px] font-mono text-[#969891]">

                    MEMORY {String(index + 1).padStart(2, '0')}

                  </span>

                  <span className="text-[10px] font-mono text-[#D0BA90]">

                    VAULT RECORD

                  </span>

                </div>


                <h2 className="text-sm font-medium text-[#E4E1D9] break-words">

                  {privacyMode
                    ? 'Hidden by privacy mode'
                    : memory.key}

                </h2>


                <p className="text-xs text-[#969891] leading-relaxed whitespace-pre-wrap break-words">

                  {privacyMode
                    ? 'Content hidden'
                    : memory.value}

                </p>

              </article>

            ))}

          </div>

        )}


      {/* CHECKPOINT RECORDS */}

      {!loading &&
        visibleRecords?.kind === 'checkpoints' && (

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

            {visibleRecords.rows.map((checkpoint) => (

              <article
                key={checkpoint.id}
                className="border border-[#383831] bg-[#101112] p-5 space-y-4 min-w-0"
              >

                <div className="flex items-center justify-between gap-2">

                  <span className="text-[11px] font-mono text-[#969891]">

                    CHECKPOINT #{checkpoint.id}

                  </span>

                  <Layers className="w-4 h-4 text-[#D0BA90]" />

                </div>


                <h2 className="text-sm font-medium text-[#E4E1D9] break-words">

                  {privacyMode
                    ? 'Hidden by privacy mode'
                    : checkpoint.projectName}

                </h2>


                <div className="border-t border-[#383831] pt-3 space-y-2">

                  <p className="text-xs text-[#969891]">

                    Created At

                  </p>

                  <p className="text-xs font-mono text-[#E4E1D9]">

                    {privacyMode
                      ? 'Hidden'
                      : checkpoint.createdAt}

                  </p>

                </div>


                <p className="text-[11px] text-[#969891]">

                  Full task details and retention
                  verification integration pending.

                </p>

              </article>

            ))}

          </div>

        )}


      {/* RESEARCH ACCURACY NOTICE */}

      <div className="border-t border-[#383831] pt-4 text-[11px] text-[#969891]">

        {isMemory

          ? 'Semantic scores, categories, source timestamps and verification metadata are not supplied by the current memory endpoint.'

          : 'The current checkpoint endpoint provides an index of stored checkpoints. Full checkpoint contents will be integrated separately.'}

      </div>

    </div>
  );
}
