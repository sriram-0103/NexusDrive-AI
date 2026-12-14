import { useState } from 'react';
import { KeyRound, Lock, ShieldCheck, Unlock } from 'lucide-react';
import { nexusApi } from '../services/apiClient';
import { useNexusStore } from '../store/useNexusStore';
import { maskIfPrivate } from '../utils/nexusLogic';

export function EncryptedVaultModule() {
  const vault = useNexusStore((s) => s.vault);
  const dataMode = useNexusStore((s) => s.dataMode);
  const privacyMode = useNexusStore((s) => s.privacyMode);
  const unlockVaultSession = useNexusStore((s) => s.unlockVaultSession);
  const lockVaultSession = useNexusStore((s) => s.lockVaultSession);
  const updateVaultPolicy = useNexusStore((s) => s.updateVaultPolicy);

  // Kept strictly in ephemeral component state; cleared immediately upon submit.
  const [passphrase, setPassphrase] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const candidate = passphrase;
    // Immediately clear input field so passphrase does not linger in React state
    setPassphrase('');

    if (candidate.trim().length < 6) {
      setFeedback({
        kind: 'err',
        text: 'Master passphrase must be at least 6 characters.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    if (dataMode === 'live') {
      try {
        const res = await nexusApi.unlockVault(candidate);
        if (res.unlocked) {
          unlockVaultSession(res.sessionId);
          setFeedback({
            kind: 'ok',
            text: 'Authenticated via Python FastAPI backend. Passphrase discarded from client memory.',
          });
        } else {
          setFeedback({ kind: 'err', text: 'Backend rejected master passphrase.' });
        }
      } catch (err) {
        setFeedback({
          kind: 'err',
          text:
            (err as { message?: string }).message ||
            'Could not reach FastAPI vault authentication endpoint.',
        });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Simulated frontend mode
    window.setTimeout(() => {
      unlockVaultSession(`sim-vault-${Date.now().toString(36)}`);
      setFeedback({
        kind: 'ok',
        text: 'Vault unlocked in Simulated Mode. Real encryption & Argon2id auth execute inside the Python backend.',
      });
      setSubmitting(false);
    }, 180);
  };

  const handleLock = async () => {
    setFeedback(null);
    if (dataMode === 'live') {
      try {
        await nexusApi.lockVault();
      } catch {
        // Still engage client lock state immediately
      }
    }
    lockVaultSession();
    setFeedback({
      kind: 'ok',
      text: 'Vault locked. Active session cleared.',
    });
  };

  return (
    <div className="p-5 sm:p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#383831] pb-4">
        <div>
          <h1 className="font-display text-lg font-semibold text-[#E4E1D9]">
            09. Encrypted Vault
          </h1>
          <p className="text-xs text-[#969891] mt-1">
            Master password authentication, session governance, and privacy controls
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono">
          <span className={vault.status === 'unlocked' ? 'text-[#D0BA90]' : 'text-[#B85B40]'}>
            STATE: {vault.status.toUpperCase()}
          </span>
          {vault.status === 'unlocked' && (
            <button
              type="button"
              onClick={() => void handleLock()}
              className="px-3 py-1.5 border border-[#B85B40] bg-[#191B1C] text-[#E4E1D9] hover:bg-[#B85B40]/20 inline-flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5 text-[#B85B40]" aria-hidden="true" />
              Lock Vault
            </button>
          )}
        </div>
      </div>

      {/* Security Architecture Boundary Notice */}
      <div className="border border-[#383831] bg-[#191B1C] px-4 py-3 text-xs text-[#E4E1D9] flex items-start gap-3">
        <ShieldCheck className="w-4 h-4 text-[#D0BA90] shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <div className="font-mono text-[#D0BA90]">Security Boundary & Backend Enforcement</div>
          <p className="text-[#969891] mt-1">{vault.backendEnforcedNote}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Authentication / Session Card */}
        <section className="lg:col-span-6 border border-[#383831] bg-[#101112] p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#D0BA90]">
              {vault.status === 'unlocked' ? 'Active Vault Session' : 'Master Password Authentication'}
            </h2>
            {vault.status === 'unlocked' ? (
              <Unlock className="w-4 h-4 text-[#D0BA90]" aria-hidden="true" />
            ) : (
              <Lock className="w-4 h-4 text-[#B85B40]" aria-hidden="true" />
            )}
          </div>

          {vault.status === 'locked' ? (
            <form onSubmit={handleUnlock} className="space-y-4">
              <div>
                <label htmlFor="vault-master-passphrase" className="block text-xs text-[#E4E1D9] mb-1.5">
                  Master Password
                </label>
                <input
                  id="vault-master-passphrase"
                  type="password"
                  autoComplete="off"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Enter master password (never saved to localStorage or logs)"
                  className="w-full bg-[#090A0B] border border-[#383831] px-3.5 py-2.5 text-sm font-mono text-[#E4E1D9] placeholder:text-[#969891]/60 focus:border-[#D0BA90]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full px-4 py-2.5 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold hover:bg-[#DECBA6] disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                {submitting ? 'Authenticating with Backend...' : 'Unlock Encrypted Vault'}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="border border-[#D0BA90]/60 bg-[#090A0B] p-4 font-mono text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-[#969891]">Session Identifier</span>
                  <span className="text-[#D0BA90]">
                    {maskIfPrivate(vault.sessionId || 'Unavailable', privacyMode, true)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#969891]">Unlocked At</span>
                  <span className="text-[#E4E1D9] tabular-nums">
                    {vault.unlockedAt ? new Date(vault.unlockedAt).toLocaleTimeString() : 'Unavailable'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#969891]">Cipher Engine</span>
                  <span className="text-[#E4E1D9]">{vault.cipher}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#969891]">Key Derivation</span>
                  <span className="text-[#E4E1D9]">{vault.keyDerivation}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleLock()}
                className="w-full px-4 py-2.5 border border-[#B85B40] bg-[#191B1C] text-xs font-medium text-[#E4E1D9] hover:bg-[#B85B40]/20 inline-flex items-center justify-center gap-2"
              >
                <Lock className="w-3.5 h-3.5 text-[#B85B40]" aria-hidden="true" />
                Lock Vault & Revoke Session
              </button>
            </div>
          )}

          {feedback && (
            <div
              role="status"
              className={`p-3 border text-xs font-mono ${
                feedback.kind === 'err'
                  ? 'border-[#B85B40] text-[#B85B40] bg-[#191B1C]'
                  : 'border-[#383831] text-[#D0BA90] bg-[#090A0B]'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </section>

        {/* Privacy & Session Governance Controls */}
        <section className="lg:col-span-6 border border-[#383831] bg-[#101112] p-5 space-y-4">
          <h2 className="text-xs font-mono uppercase tracking-wider text-[#D0BA90]">
            Privacy Controls & Session Policy
          </h2>

          <div className="space-y-3 text-xs">
            <label className="flex items-start justify-between gap-4 border border-[#383831] bg-[#090A0B] p-3.5 cursor-pointer">
              <div>
                <div className="font-medium text-[#E4E1D9]">
                  Block Sensitive Context on External Transfers
                </div>
                <p className="text-[#969891] mt-1">
                  Automatically excludes memory records marked sensitive during OpenRouter transfers.
                </p>
              </div>
              <input
                type="checkbox"
                checked={vault.blockExternalSensitiveContext}
                onChange={(e) =>
                  updateVaultPolicy({ blockExternalSensitiveContext: e.target.checked })
                }
                className="mt-1"
              />
            </label>

            <label className="flex items-start justify-between gap-4 border border-[#383831] bg-[#090A0B] p-3.5 cursor-pointer">
              <div>
                <div className="font-medium text-[#E4E1D9]">
                  Force Local-Only Mode When Vault Locks
                </div>
                <p className="text-[#969891] mt-1">
                  Prevents external API calls whenever the vault session locks or expires.
                </p>
              </div>
              <input
                type="checkbox"
                checked={vault.enforceLocalOnlyOnLock}
                onChange={(e) =>
                  updateVaultPolicy({ enforceLocalOnlyOnLock: e.target.checked })
                }
                className="mt-1"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="border border-[#383831] bg-[#090A0B] p-3.5">
                <label htmlFor="vault-autolock" className="block text-[#969891] font-mono text-[11px] mb-1.5">
                  Auto-Lock Timeout
                </label>
                <select
                  id="vault-autolock"
                  value={vault.autoLockMinutes}
                  onChange={(e) =>
                    updateVaultPolicy({ autoLockMinutes: Number(e.target.value) })
                  }
                  className="w-full bg-[#101112] border border-[#383831] px-2.5 py-1.5 text-xs font-mono text-[#E4E1D9]"
                >
                  <option value={5}>5 minutes</option>
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={60}>60 minutes</option>
                </select>
              </div>

              <div className="border border-[#383831] bg-[#090A0B] p-3.5">
                <label htmlFor="vault-clipboard" className="block text-[#969891] font-mono text-[11px] mb-1.5">
                  Clipboard Clear Policy
                </label>
                <select
                  id="vault-clipboard"
                  value={vault.clipboardClearSeconds}
                  onChange={(e) =>
                    updateVaultPolicy({ clipboardClearSeconds: Number(e.target.value) })
                  }
                  className="w-full bg-[#101112] border border-[#383831] px-2.5 py-1.5 text-xs font-mono text-[#E4E1D9]"
                >
                  <option value={15}>15 seconds</option>
                  <option value={30}>30 seconds</option>
                  <option value={60}>60 seconds</option>
                </select>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
