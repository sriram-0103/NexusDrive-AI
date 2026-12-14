
import { useEffect, useRef, useState } from 'react';
import { Database, Check, X, ScanSearch } from 'lucide-react';

import { nexusApi } from '../services/apiClient';
import { useNexusStore } from '../store/useNexusStore';

interface MemoryProposal {
  proposalId: string;
  key: string;
  value: string;
  expiresInSeconds: number;
}

interface ProposalResponse {
  proposals: MemoryProposal[];
  skipped: Array<{
    key: string;
    reason: string;
  }>;
  approvalRequired: boolean;
}

export function LiveMemoryApproval({
  statement,
}: {
  statement: string;
}) {
  const vault = useNexusStore((s) => s.vault);
  const privacyMode = useNexusStore((s) => s.privacyMode);
  const vaultBusy = useNexusStore((s) => s.vaultBusy);

  const [proposals, setProposals] =
    useState<MemoryProposal[]>([]);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  const requestRef =
    useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      requestRef.current?.abort();
      requestRef.current = null;
    };
  }, []);

  const authorized = () => {
    const state = useNexusStore.getState();

    return (
      state.dataMode === 'live' &&
      state.vault.status === 'unlocked' &&
      state.vaultTestMode === true &&
      !state.vaultBusy &&
      nexusApi.hasSession()
    );
  };

  const execute = async (
    action: 'propose' | 'approve' | 'reject',
    proposalId?: string
  ) => {
    if (
      requestRef.current ||
      !authorized() ||
      useNexusStore.getState().privacyMode
    ) {
      return;
    }

    const controller = new AbortController();
    const sessionStartedAt = vault.unlockedAt;

    requestRef.current = controller;

    setBusy(true);
    setFeedback('');

    const canAcceptResponse = () => {
      return (
        requestRef.current === controller &&
        !controller.signal.aborted &&
        authorized() &&
        useNexusStore.getState().vault.unlockedAt ===
          sessionStartedAt
      );
    };

    try {
      if (action === 'propose') {
        const result =
          await nexusApi.request<ProposalResponse>(
            '/api/memories/propose',
            {
              method: 'POST',
              authenticated: true,
              timeoutMs: 150000,
              signal: controller.signal,
              body: JSON.stringify({ statement }),
            }
          );

        if (!canAcceptResponse()) return;

        setProposals(result.proposals);

        if (result.proposals.length > 0) {
          setFeedback(
            'Review the proposed memories before saving.'
          );
        } else if (result.skipped.length > 0) {
          setFeedback(
            'No new proposal. Memory already exists, is pending, or conflicts with an existing record.'
          );
        } else {
          setFeedback(
            'No eligible new personal memory detected.'
          );
        }
      } else {
        const result = await nexusApi.request<{
          saved?: boolean;
          rejected?: boolean;
        }>(
          `/api/memories/${action}`,
          {
            method: 'POST',
            authenticated: true,
            timeoutMs: 30000,
            signal: controller.signal,
            body: JSON.stringify({ proposalId }),
          }
        );

        if (!canAcceptResponse()) return;

        const successful =
          action === 'approve'
            ? result.saved === true
            : result.rejected === true;

        if (!successful) {
          throw new Error('Decision not confirmed.');
        }

        setProposals((previous) =>
          previous.filter(
            (item) => item.proposalId !== proposalId
          )
        );

        setFeedback(
          action === 'approve'
            ? 'Approved memory saved to the encrypted test vault.'
            : 'Memory rejected. No record was saved.'
        );
      }
    } catch (error) {
      if (!canAcceptResponse()) return;

      const status =
        typeof error === 'object' &&
        error !== null &&
        'status' in error
          ? error.status
          : null;

      if (status === 404 && proposalId) {
        setProposals((previous) =>
          previous.filter(
            (item) => item.proposalId !== proposalId
          )
        );

        setFeedback(
          'Proposal expired or is no longer available.'
        );
      } else {
        setFeedback(
          'Memory operation could not be confirmed. Verify your session and refresh the Memory Matrix before retrying.'
        );
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setBusy(false);
      }
    }
  };

  if (
    privacyMode ||
    vault.status !== 'unlocked' ||
    vaultBusy ||
    !authorized()
  ) {
    return null;
  }

  return (
    <section className="mt-4 border border-[#383831] bg-[#101112] p-4 space-y-4">
      <div className="flex items-center gap-2 text-xs font-mono text-[#D0BA90]">
        <Database className="w-4 h-4" />
        ADAPTIVE PERSONAL MEMORY
      </div>

      <p className="text-xs text-[#969891]">
        Extract reusable personal information.
        Nothing is saved without your approval.
      </p>

      {proposals.length === 0 && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void execute('propose')}
          className="px-3 py-2 border border-[#383831] text-xs text-[#D0BA90] inline-flex items-center gap-2 disabled:opacity-50"
        >
          <ScanSearch className="w-4 h-4" />
          {busy
            ? 'Checking memories...'
            : 'Check for New Memories'}
        </button>
      )}

      {proposals.map((proposal) => (
        <article
          key={proposal.proposalId}
          className="border border-[#514A38] bg-[#090A0B] p-4 space-y-3"
        >
          <div className="text-[11px] font-mono text-[#969891]">
            PROPOSED MEMORY
          </div>

          <div className="text-xs text-[#D0BA90] break-all">
            {proposal.key}
          </div>

          <div className="text-sm text-[#E4E1D9] break-words">
            {proposal.value}
          </div>

          <div className="border-t border-[#383831] pt-3">
            <p className="text-[11px] text-[#969891]">
              SOURCE STATEMENT
            </p>

            <p className="text-xs text-[#E4E1D9] mt-1 break-words">
              {statement}
            </p>
          </div>

          <p className="text-[11px] text-[#969891]">
            Proposal lifetime: {proposal.expiresInSeconds}
            {' '}seconds from creation.
          </p>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void execute(
                  'approve',
                  proposal.proposalId
                )
              }
              className="px-3 py-2 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              Approve Memory
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void execute(
                  'reject',
                  proposal.proposalId
                )
              }
              className="px-3 py-2 border border-[#B85B40] text-[#B85B40] text-xs inline-flex items-center gap-2 disabled:opacity-50"
            >
              <X className="w-4 h-4" />
              Reject Memory
            </button>
          </div>
        </article>
      ))}

      {feedback && (
        <p
          role="status"
          className="text-xs text-[#D0BA90] border-t border-[#383831] pt-3"
        >
          {feedback}
        </p>
      )}
    </section>
  );
}
