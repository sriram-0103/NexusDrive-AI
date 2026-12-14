
import type { FormEvent } from 'react';

import {
  KeyRound,
  Lock,
  ShieldCheck,
  Unlock,
  LoaderCircle,
  RefreshCw,
  AlertTriangle,
} from 'lucide-react';

import { useNexusStore } from '../store/useNexusStore';


export function EncryptedVaultModule() {

  const vault = useNexusStore((s) => s.vault);
  const dataMode = useNexusStore((s) => s.dataMode);

  const vaultBusy = useNexusStore(
    (s) => s.vaultBusy
  );

  const vaultError = useNexusStore(
    (s) => s.vaultError
  );

  const vaultTestMode = useNexusStore(
    (s) => s.vaultTestMode
  );

  const unlockVaultSession = useNexusStore(
    (s) => s.unlockVaultSession
  );

  const lockVaultSession = useNexusStore(
    (s) => s.lockVaultSession
  );

  const refreshVaultSession = useNexusStore(
    (s) => s.refreshVaultSession
  );

  const clearVaultError = useNexusStore(
    (s) => s.clearVaultError
  );

  const updateVaultPolicy = useNexusStore(
    (s) => s.updateVaultPolicy
  );

  const isLive = dataMode === 'live';

  const isUnlocked =
    vault.status === 'unlocked';


  // ======================================
  // AUTHENTICATION
  // ======================================

  const handleUnlock = async (
    e: FormEvent<HTMLFormElement>
  ) => {

    e.preventDefault();

    if (vaultBusy || !isLive) return;

    const form = e.currentTarget;

    const candidate = new FormData(form).get(
      'masterPassword'
    );

    // Clear the visible password immediately.

    form.reset();

    if (
      typeof candidate !== 'string' ||
      candidate.length === 0
    ) {
      return;
    }

    // Zustand manages the API call.
    // No duplicate authentication requests.

    await unlockVaultSession(candidate);
  };


  const handleDemoUnlock = async () => {

    if (isLive || vaultBusy) return;

    // Demo mode does not require a real password.

    await unlockVaultSession('');
  };


  const handleLock = async () => {

    if (vaultBusy) return;

    await lockVaultSession();
  };


  const handleRefresh = async () => {

    if (vaultBusy || !isLive) return;

    await refreshVaultSession();
  };


  // ======================================
  // DASHBOARD INTERFACE
  // ======================================

  return (

    <div className="p-5 sm:p-6 max-w-6xl mx-auto space-y-6">

      {/* HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#383831] pb-4">

        <div>

          <h1 className="font-display text-lg font-semibold text-[#E4E1D9]">
            09. Encrypted Vault
          </h1>

          <p className="text-xs text-[#969891] mt-1">
            Master password authentication,
            session governance, and privacy controls
          </p>

        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">

          <span className="text-[#969891]">

            {isLive
              ? 'LIVE BACKEND'
              : 'SIMULATED MODE'}

          </span>

          <span
            className={
              isUnlocked
                ? 'text-[#D0BA90]'
                : 'text-[#B85B40]'
            }
          >

            STATE: {
              vaultBusy
                ? 'PROCESSING'
                : vault.status.toUpperCase()
            }

          </span>

          {isUnlocked && (

            <button
              type="button"
              disabled={vaultBusy}
              onClick={() => void handleLock()}
              className="px-3 py-1.5 border border-[#B85B40] bg-[#191B1C] text-[#E4E1D9] hover:bg-[#B85B40]/20 disabled:opacity-50 inline-flex items-center gap-1.5"
            >

              <Lock className="w-3.5 h-3.5" />

              Lock Vault

            </button>

          )}

        </div>

      </div>


      {/* SECURITY BOUNDARY */}

      <div className="border border-[#383831] bg-[#191B1C] px-4 py-3 text-xs text-[#E4E1D9] flex items-start gap-3">

        <ShieldCheck
          className="w-4 h-4 text-[#D0BA90] shrink-0 mt-0.5"
          aria-hidden="true"
        />

        <div>

          <div className="font-mono text-[#D0BA90]">

            Security Boundary & Backend Enforcement

          </div>

          <p className="text-[#969891] mt-1">

            {vault.backendEnforcedNote}

          </p>

        </div>

      </div>


      {/* DATA MODE NOTICE */}

      {!isLive && (

        <div className="border border-[#D0BA90]/30 bg-[#191B1C] px-4 py-3 text-xs text-[#D0BA90]">

          SIMULATED MODE — No real vault authentication
          or personal database access is performed.
          Do not enter your actual master password.

        </div>

      )}


      {isLive && vaultTestMode === true && (

        <div className="border border-[#D0BA90]/30 bg-[#191B1C] px-4 py-3 text-xs text-[#D0BA90]">

          DEVELOPMENT TEST MODE — FastAPI is using
          a temporary encrypted vault copy.

        </div>

      )}


      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">


        {/* AUTHENTICATION CARD */}

        <section
          aria-busy={vaultBusy}
          className="lg:col-span-6 border border-[#383831] bg-[#101112] p-5 space-y-5"
        >

          <div className="flex items-center justify-between">

            <h2 className="text-xs font-mono uppercase tracking-wider text-[#D0BA90]">

              {isUnlocked
                ? 'Active Vault Session'
                : 'Master Password Authentication'}

            </h2>

            {vaultBusy ? (

              <LoaderCircle
                className="w-4 h-4 text-[#D0BA90] animate-spin"
                aria-hidden="true"
              />

            ) : isUnlocked ? (

              <Unlock
                className="w-4 h-4 text-[#D0BA90]"
                aria-hidden="true"
              />

            ) : (

              <Lock
                className="w-4 h-4 text-[#B85B40]"
                aria-hidden="true"
              />

            )}

          </div>


          {/* LOCKED STATE */}

          {!isUnlocked && (

            <div className="space-y-4">

              {isLive ? (

                <form
                  onSubmit={handleUnlock}
                  className="space-y-4"
                >

                  <div>

                    <label
                      htmlFor="vault-master-passphrase"
                      className="block text-xs text-[#E4E1D9] mb-1.5"
                    >

                      Master Password

                    </label>

                    <input
                      id="vault-master-passphrase"
                      name="masterPassword"
                      type="password"
                      autoComplete="off"
                      required
                      disabled={vaultBusy}
                      onChange={clearVaultError}
                      placeholder="Enter master password"
                      className="w-full bg-[#090A0B] border border-[#383831] px-3.5 py-2.5 text-sm font-mono text-[#E4E1D9] placeholder:text-[#969891]/60 focus:border-[#D0BA90] disabled:opacity-50"
                    />

                    <p className="mt-2 text-[11px] text-[#969891]">

                      Authentication requests are sent
                      to the local FastAPI backend.

                    </p>

                  </div>


                  <button
                    type="submit"
                    disabled={vaultBusy}
                    className="w-full px-4 py-2.5 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold hover:bg-[#DECBA6] disabled:opacity-50 inline-flex items-center justify-center gap-2"
                  >

                    {vaultBusy ? (

                      <LoaderCircle
                        className="w-4 h-4 animate-spin"
                      />

                    ) : (

                      <KeyRound className="w-4 h-4" />

                    )}

                    {vaultBusy
                      ? 'Processing...'
                      : 'Unlock Encrypted Vault'}

                  </button>

                </form>

              ) : (

                <button
                  type="button"
                  disabled={vaultBusy}
                  onClick={() => void handleDemoUnlock()}
                  className="w-full px-4 py-2.5 bg-[#D0BA90] text-[#090A0B] text-xs font-semibold hover:bg-[#DECBA6] disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >

                  <KeyRound className="w-4 h-4" />

                  Unlock Demo Vault

                </button>

              )}

            </div>

          )}


          {/* AUTHENTICATED STATE */}

          {isUnlocked && (

            <div className="space-y-4">

              <div className="border border-[#D0BA90]/60 bg-[#090A0B] p-4 font-mono text-xs space-y-3">

                <div className="flex justify-between gap-3">

                  <span className="text-[#969891]">
                    Session
                  </span>

                  <span className="text-[#D0BA90]">

                    {isLive
                      ? 'Authenticated'
                      : 'Simulated'}

                  </span>

                </div>


                <div className="flex justify-between gap-3">

                  <span className="text-[#969891]">
                    Unlocked At
                  </span>

                  <span className="text-[#E4E1D9] tabular-nums">

                    {vault.unlockedAt
                      ? new Date(
                          vault.unlockedAt
                        ).toLocaleTimeString()
                      : 'Unavailable'}

                  </span>

                </div>


                <div className="flex justify-between gap-3">

                  <span className="text-[#969891]">
                    Storage Mode
                  </span>

                  <span className="text-[#E4E1D9]">

                    {!isLive
                      ? 'Demonstration'
                      : vaultTestMode
                        ? 'Test Vault'
                        : vaultTestMode === false
                          ? 'Encrypted Vault'
                          : 'Unconfirmed'}

                  </span>

                </div>


                <div className="flex justify-between gap-3">

                  <span className="text-[#969891]">
                    Session Credentials
                  </span>

                  <span className="text-[#E4E1D9]">

                    {isLive
                      ? 'Not displayed'
                      : 'Not required'}

                  </span>

                </div>

              </div>


              <button
                type="button"
                disabled={vaultBusy}
                onClick={() => void handleLock()}
                className="w-full px-4 py-2.5 border border-[#B85B40] bg-[#191B1C] text-xs font-medium text-[#E4E1D9] hover:bg-[#B85B40]/20 disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >

                <Lock
                  className="w-3.5 h-3.5 text-[#B85B40]"
                />

                {vaultBusy
                  ? 'Processing...'
                  : 'Lock Vault & Revoke Session'}

              </button>

            </div>

          )}


          {/* SESSION VERIFICATION */}

          {isLive && (

            <div className="space-y-2">

              <button
                type="button"
                disabled={vaultBusy}
                onClick={() => void handleRefresh()}
                className="w-full px-4 py-2 border border-[#383831] text-[#969891] hover:text-[#D0BA90] disabled:opacity-50 text-xs font-mono inline-flex items-center justify-center gap-2"
              >

                <RefreshCw className="w-3.5 h-3.5" />

                Verify Backend Session

              </button>

              {!isUnlocked && (

                <button
                  type="button"
                  disabled={vaultBusy}
                  onClick={() => void handleLock()}
                  className="w-full px-4 py-2 border border-[#383831] text-[#969891] hover:text-[#D0BA90] disabled:opacity-50 text-xs font-mono inline-flex items-center justify-center gap-2"
                >

                  <Lock className="w-3.5 h-3.5" />

                  Confirm / Retry Backend Lock

                </button>

              )}

            </div>

          )}


          {/* AUTHENTICATION FEEDBACK */}

          {vaultError && (

            <div
              role="alert"
              className="p-3 border border-[#B85B40] bg-[#191B1C] text-xs font-mono text-[#B85B40] flex items-start gap-2"
            >

              <AlertTriangle
                className="w-4 h-4 shrink-0"
              />

              <span>{vaultError}</span>

            </div>

          )}


          {!vaultError && isUnlocked && !vaultBusy && (

            <div
              role="status"
              className="p-3 border border-[#D0BA90]/40 bg-[#090A0B] text-xs font-mono text-[#D0BA90]"
            >

              {isLive
                ? 'Authenticated session established through FastAPI.'
                : 'Demonstration vault session active.'}

            </div>

          )}

        </section>


        {/* PRIVACY AND SESSION GOVERNANCE */}

        <section className="lg:col-span-6 border border-[#383831] bg-[#101112] p-5 space-y-4">

          <h2 className="text-xs font-mono uppercase tracking-wider text-[#D0BA90]">

            Privacy Controls & Session Policy

          </h2>


          <div className="border border-[#383831] bg-[#090A0B] p-3 text-xs text-[#969891]">

            {isLive

              ? 'Policy controls are read-only until backend enforcement is implemented.'

              : 'These controls are demonstration preferences only.'}

          </div>


          <fieldset
            disabled={isLive || vaultBusy}
            className="space-y-3 text-xs disabled:opacity-60"
          >


            {/* SENSITIVE CONTEXT POLICY */}

            <label className="flex items-start justify-between gap-4 border border-[#383831] bg-[#090A0B] p-3.5">

              <div>

                <div className="font-medium text-[#E4E1D9]">

                  Block Sensitive Context on External Transfers

                </div>

                <p className="text-[#969891] mt-1">

                  Proposed policy for excluding
                  sensitive memory from external AI requests.

                </p>

              </div>

              <input
                type="checkbox"
                checked={vault.blockExternalSensitiveContext}
                onChange={(e) =>
                  updateVaultPolicy({
                    blockExternalSensitiveContext:
                      e.target.checked,
                  })
                }
                className="mt-1"
              />

            </label>


            {/* LOCAL-ONLY POLICY */}

            <label className="flex items-start justify-between gap-4 border border-[#383831] bg-[#090A0B] p-3.5">

              <div>

                <div className="font-medium text-[#E4E1D9]">

                  Force Local-Only Mode When Vault Locks

                </div>

                <p className="text-[#969891] mt-1">

                  Local routing preference.
                  Full backend policy enforcement is pending.

                </p>

              </div>

              <input
                type="checkbox"
                checked={vault.enforceLocalOnlyOnLock}
                onChange={(e) =>
                  updateVaultPolicy({
                    enforceLocalOnlyOnLock:
                      e.target.checked,
                  })
                }
                className="mt-1"
              />

            </label>


            {/* TIMEOUT SETTINGS */}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

              <div className="border border-[#383831] bg-[#090A0B] p-3.5">

                <label
                  htmlFor="vault-autolock"
                  className="block text-[#969891] font-mono text-[11px] mb-1.5"
                >

                  Auto-Lock Timeout

                </label>

                <select
                  id="vault-autolock"
                  value={vault.autoLockMinutes}
                  onChange={(e) =>
                    updateVaultPolicy({
                      autoLockMinutes:
                        Number(e.target.value),
                    })
                  }
                  className="w-full bg-[#101112] border border-[#383831] px-2.5 py-1.5 text-xs font-mono text-[#E4E1D9]"
                >

                  <option value={5}>5 minutes</option>
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={60}>60 minutes</option>

                </select>

                <p className="mt-2 text-[10px] text-[#969891]">

                  Enforcement pending

                </p>

              </div>


              <div className="border border-[#383831] bg-[#090A0B] p-3.5">

                <label
                  htmlFor="vault-clipboard"
                  className="block text-[#969891] font-mono text-[11px] mb-1.5"
                >

                  Clipboard Clear Policy

                </label>

                <select
                  id="vault-clipboard"
                  value={vault.clipboardClearSeconds}
                  onChange={(e) =>
                    updateVaultPolicy({
                      clipboardClearSeconds:
                        Number(e.target.value),
                    })
                  }
                  className="w-full bg-[#101112] border border-[#383831] px-2.5 py-1.5 text-xs font-mono text-[#E4E1D9]"
                >

                  <option value={15}>15 seconds</option>
                  <option value={30}>30 seconds</option>
                  <option value={60}>60 seconds</option>

                </select>

                <p className="mt-2 text-[10px] text-[#969891]">

                  Enforcement pending

                </p>

              </div>

            </div>

          </fieldset>

        </section>

      </div>

    </div>
  );
}
