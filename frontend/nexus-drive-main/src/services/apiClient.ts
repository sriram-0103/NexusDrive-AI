
import type {
  DeviceInfo,
  MemoryRecord,
  MigrationJob,
  ModelInfo,
  RecoveryReport,
  SystemDiagnosticsSnapshot,
  TaskCheckpoint,
} from '../types/nexus';


// ==========================================
// API TYPES
// ==========================================

export interface ApiRequestLog {
  id: string;
  timestamp: string;
  method: string;
  url: string;
  status: number | 'ERROR' | 'SIMULATED';
  durationMs: number;
  note?: string;
}

export interface ApiClientError {
  status: number | null;
  message: string;
  endpoint: string;
}

export interface VaultStatus {
  unlocked: boolean;
  testMode: boolean;
}

export interface VaultSummary {
  unlocked: boolean;
  counts: {
    memories: number;
    checkpoints: number;
    migrations: number;
    recovery_runs: number;
  };
}

export interface BackendMemoryRecord {
  key: string;
  value: string;
}

export interface BackendCheckpoint {
  id: number;
  projectName: string;
  createdAt: string;
}

interface VaultUnlockResponse {
  unlocked: boolean;
  sessionToken: string;
  testMode: boolean;
}

interface VaultRecoveryResponse
  extends VaultUnlockResponse {
  recovered: boolean;
}

type LogListener = (entry: ApiRequestLog) => void;

type RequestOptions = RequestInit & {
  timeoutMs?: number;
  authenticated?: boolean;
  localOnly?: boolean;
};


// ==========================================
// BACKEND CONFIGURATION
// ==========================================

const LOCAL_BACKEND_URL =
  'http://127.0.0.1:8000';

const DEFAULT_BACKEND_URL =
  (
    import.meta as unknown as {
      env?: Record<string, string>;
    }
  ).env?.VITE_NEXUS_BACKEND_URL ||
  LOCAL_BACKEND_URL;

const ALLOWED_VAULT_BACKENDS = new Set([
  'http://127.0.0.1:8000',
  'http://localhost:8000',
]);


// ==========================================
// CENTRALIZED FASTAPI CLIENT
// ==========================================

class NexusApiClient {

  private baseUrl: string =
    DEFAULT_BACKEND_URL.replace(/\/+$/, '');

  private listeners: Set<LogListener> =
    new Set();

  // Session token exists only in memory.
  // Never persist it in browser storage.

  private sessionToken: string | null = null;

  private authBusy = false;


  // ========================================
  // BACKEND CONNECTION MANAGEMENT
  // ========================================

  setBaseUrl(url: string): void {

    const nextUrl = url.replace(/\/+$/, '');

    if (
      nextUrl !== this.baseUrl &&
      (this.sessionToken || this.authBusy)
    ) {

      throw new Error(
        'Lock the vault before changing the backend.'
      );
    }

    this.baseUrl = nextUrl;
  }


  getBaseUrl(): string {

    return this.baseUrl;
  }


  hasSession(): boolean {

    return this.sessionToken !== null;
  }


  subscribeLogs(
    listener: LogListener
  ): () => void {

    this.listeners.add(listener);

    return () => {

      this.listeners.delete(listener);
    };
  }


  private emitLog(
    entry: ApiRequestLog
  ): void {

    for (const listener of this.listeners) {

      try {

        listener(entry);

      } catch {

        // Logging failures must not interrupt requests.
      }
    }
  }


  private assertLocalBackend(): void {

    if (!ALLOWED_VAULT_BACKENDS.has(this.baseUrl)) {

      throw {
        status: null,
        message:
          'Vault authentication requires the local backend on port 8000.',
        endpoint: '/api/vault',
      } satisfies ApiClientError;
    }
  }


  // ========================================
  // SAFE HTTP ERROR MESSAGES
  // ========================================

  private getHttpErrorMessage(
    status: number,
    path: string
  ): string {

    if (status === 401) {

      if (path === '/api/vault/recover') {

        return 'Incorrect master password.';
      }

      if (path === '/api/vault/unlock') {

        return 'Incorrect master password or unavailable vault.';
      }

      return 'Vault locked or session unauthorized.';
    }


    if (status === 403) {

      return 'Access forbidden.';
    }


    if (status === 404) {

      return 'This backend endpoint is not available yet.';
    }


    if (status === 405) {

      return 'This backend operation is not implemented yet.';
    }


    if (status === 409) {

      if (path === '/api/vault/recover') {

        return 'Vault is locked. Use normal authentication.';
      }

      if (path === '/api/vault/unlock') {

        return 'The vault is already unlocked.';
      }

      return 'The requested operation conflicts with the current backend state.';
    }


    if (status === 422) {

      return 'Invalid request data.';
    }


    if (status === 429) {

      return 'Too many attempts. Please retry shortly.';
    }


    return `Backend responded with HTTP ${status}.`;
  }


  // ========================================
  // SECURE HTTP REQUEST HANDLER
  // ========================================

  async request<T>(
    path: string,
    options: RequestOptions = {}
  ): Promise<T> {

    const {
      timeoutMs = 4500,
      authenticated = false,
      localOnly = false,
      ...fetchOpts
    } = options;


    if (authenticated || localOnly) {

      this.assertLocalBackend();
    }


    const requestToken =
      authenticated ? this.sessionToken : null;


    if (authenticated && !requestToken) {

      throw {
        status: 401,
        message: 'Authentication required.',
        endpoint: path,
      } satisfies ApiClientError;
    }


    const url =
      `${this.baseUrl}${
        path.startsWith('/') ? path : `/${path}`
      }`;


    const method =
      (fetchOpts.method || 'GET').toUpperCase();


    const start = performance.now();

    const controller = new AbortController();

    const externalSignal = fetchOpts.signal;


    const onExternalAbort = () => {

      controller.abort();
    };


    if (externalSignal) {

      if (externalSignal.aborted) {

        controller.abort();

      } else {

        externalSignal.addEventListener(
          'abort',
          onExternalAbort,
          { once: true }
        );
      }
    }


    const timer = window.setTimeout(
      () => controller.abort(),
      timeoutMs
    );


    const headers = new Headers(
      fetchOpts.headers
    );


    headers.set(
      'Content-Type',
      'application/json'
    );


    // Prevent accidental authorization header reuse.

    headers.delete('Authorization');


    if (authenticated && requestToken) {

      headers.set(
        'Authorization',
        `Bearer ${requestToken}`
      );
    }


    let response: Response | undefined;


    try {

      response = await fetch(url, {

        ...fetchOpts,

        headers,

        signal: controller.signal,

        cache: 'no-store',

        credentials: 'omit',

        redirect: 'error',
      });


      const durationMs = Math.round(
        performance.now() - start
      );


      // Never log passwords, session tokens,
      // or request bodies.

      this.emitLog({

        id: `req-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 6)}`,

        timestamp: new Date()
          .toTimeString()
          .slice(0, 8),

        method,

        url: url.split('?')[0],

        status: response.status,

        durationMs,
      });


      if (!response.ok) {

        // Invalidate only the affected session.

        if (
          response.status === 401 &&
          authenticated &&
          this.sessionToken === requestToken
        ) {

          this.sessionToken = null;
        }


        throw {

          status: response.status,

          message: this.getHttpErrorMessage(
            response.status,
            path
          ),

          endpoint: path,

        } satisfies ApiClientError;
      }


      const data = (await response.json()) as T;


      // Reject stale protected responses after
      // logout or session replacement.

      if (
        authenticated &&
        this.sessionToken !== requestToken
      ) {

        throw {

          status: 401,

          message: 'Session changed during request.',

          endpoint: path,

        } satisfies ApiClientError;
      }


      return data;


    } catch (error) {

      // Preserve genuine HTTP errors.

      if (
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        'message' in error &&
        'endpoint' in error
      ) {

        throw error;
      }


      const isAbort =
        error instanceof DOMException &&
        error.name === 'AbortError';


      if (!response) {

        this.emitLog({

          id: `req-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 6)}`,

          timestamp: new Date()
            .toTimeString()
            .slice(0, 8),

          method,

          url: url.split('?')[0],

          status: 'ERROR',

          durationMs: Math.round(
            performance.now() - start
          ),

          note: isAbort
            ? 'Request aborted or timed out'
            : 'Backend unreachable',
        });
      }


      throw {

        status: response?.status ?? null,

        message: isAbort
          ? 'Request aborted or timed out.'
          : response
            ? 'Invalid backend response.'
            : 'Unable to reach local FastAPI backend.',

        endpoint: path,

      } satisfies ApiClientError;


    } finally {

      window.clearTimeout(timer);


      if (externalSignal) {

        externalSignal.removeEventListener(
          'abort',
          onExternalAbort
        );
      }
    }
  }


  // ========================================
  // VAULT STATUS
  // ========================================

  getVaultStatus(signal?: AbortSignal) {

    return this.request<VaultStatus>(
      '/api/vault/status',
      {
        signal,
        localOnly: true,
      }
    );
  }


  // ========================================
  // NORMAL VAULT AUTHENTICATION
  // ========================================

  async unlockVault(
    passphrase: string
  ): Promise<VaultStatus> {

    this.assertLocalBackend();


    if (this.authBusy || this.sessionToken) {

      throw {

        status: 409,

        message:
          'An authentication operation or session is already active.',

        endpoint: '/api/vault/unlock',

      } satisfies ApiClientError;
    }


    if (!passphrase.length) {

      throw {

        status: 422,

        message: 'Enter your master password.',

        endpoint: '/api/vault/unlock',

      } satisfies ApiClientError;
    }


    this.authBusy = true;


    try {

      const result =
        await this.request<VaultUnlockResponse>(
          '/api/vault/unlock',
          {
            method: 'POST',

            body: JSON.stringify({
              password: passphrase,
            }),

            timeoutMs: 60000,

            localOnly: true,
          }
        );


      if (
        result.unlocked !== true ||
        typeof result.sessionToken !== 'string' ||
        result.sessionToken.length < 32
      ) {

        throw {

          status: null,

          message: 'Invalid authentication response.',

          endpoint: '/api/vault/unlock',

        } satisfies ApiClientError;
      }


      // Keep the authentication token private.

      this.sessionToken = result.sessionToken;


      return {

        unlocked: true,

        testMode: result.testMode,
      };


    } finally {

      this.authBusy = false;
    }
  }


  // ========================================
  // NEW: SECURE SESSION RECOVERY
  // ========================================

  async recoverVault(
    passphrase: string
  ): Promise<VaultStatus> {

    // Password must only be transmitted
    // to the approved local FastAPI backend.

    this.assertLocalBackend();


    if (this.authBusy || this.sessionToken) {

      throw {

        status: 409,

        message:
          'An authentication operation or session is already active.',

        endpoint: '/api/vault/recover',

      } satisfies ApiClientError;
    }


    if (!passphrase.length) {

      throw {

        status: 422,

        message: 'Enter your master password.',

        endpoint: '/api/vault/recover',

      } satisfies ApiClientError;
    }


    this.authBusy = true;


    try {

      const result =
        await this.request<VaultRecoveryResponse>(
          '/api/vault/recover',
          {

            method: 'POST',

            body: JSON.stringify({
              password: passphrase,
            }),

            timeoutMs: 60000,

            localOnly: true,
          }
        );


      // Validate the actual backend response.
      // Recovery is restricted to the test vault.

      if (
        result.unlocked !== true ||
        result.recovered !== true ||
        result.testMode !== true ||
        typeof result.sessionToken !== 'string' ||
        result.sessionToken.length < 32
      ) {

        throw {

          status: null,

          message:
            'Invalid session recovery response.',

          endpoint: '/api/vault/recover',

        } satisfies ApiClientError;
      }


      // Store only the replacement token.
      // Never expose it to the UI or localStorage.

      this.sessionToken = result.sessionToken;


      return {

        unlocked: true,

        testMode: result.testMode,
      };


    } finally {

      this.authBusy = false;
    }
  }


  // ========================================
  // VAULT LOCKING AND TOKEN REVOCATION
  // ========================================

  async lockVault() {

    if (this.authBusy) {

      throw {

        status: 409,

        message:
          'Authentication operation in progress.',

        endpoint: '/api/vault/lock',

      } satisfies ApiClientError;
    }


    this.authBusy = true;


    try {

      const result =
        await this.request<{
          unlocked: boolean;
        }>(
          '/api/vault/lock',
          {

            method: 'POST',

            authenticated: true,

            timeoutMs: 10000,
          }
        );


      if (result.unlocked !== false) {

        throw {

          status: null,

          message:
            'Vault locking was not confirmed.',

          endpoint: '/api/vault/lock',

        } satisfies ApiClientError;
      }


      this.sessionToken = null;


      return {

        unlocked: false,
      };


    } finally {

      this.authBusy = false;
    }
  }


  getVaultSummary(signal?: AbortSignal) {

    return this.request<VaultSummary>(
      '/api/vault/summary',
      {

        signal,

        authenticated: true,
      }
    );
  }


  // ========================================
  // SYSTEM ENDPOINTS
  // ========================================

  getHealth(signal?: AbortSignal) {

    return this.request<{

      status: string;

      version: string;

    }>(
      '/api/health',
      { signal }
    );
  }


  getDeviceStatus(signal?: AbortSignal) {

    return this.request<DeviceInfo>(
      '/api/device/status',
      { signal }
    );
  }


  disconnectDevice() {

    return this.request<{
      disconnected: boolean;
    }>(
      '/api/device/disconnect',
      {
        method: 'POST',
      }
    );
  }


  getModels(signal?: AbortSignal) {

    return this.request<{
      models: ModelInfo[];
    }>(
      '/api/models',
      { signal }
    );
  }


  getDiagnostics(signal?: AbortSignal) {

    return this.request<SystemDiagnosticsSnapshot>(
      '/api/diagnostics',
      { signal }
    );
  }


  // ========================================
  // PROTECTED MEMORY ENDPOINTS
  // ========================================

  getMemories(signal?: AbortSignal) {

    return this.request<{
      memories: BackendMemoryRecord[];
    }>(
      '/api/memories',
      {

        signal,

        authenticated: true,
      }
    );
  }


  // Pending backend implementation.

  updateMemory(
    id: string,
    patch: Partial<
      Pick<
        MemoryRecord,
        'title' | 'content' | 'category' | 'sensitive'
      >
    >
  ) {

    return this.request<MemoryRecord>(
      `/api/memories/${encodeURIComponent(id)}`,
      {

        method: 'PATCH',

        body: JSON.stringify(patch),

        authenticated: true,
      }
    );
  }


  deleteMemory(id: string) {

    return this.request<{
      deleted: boolean;
    }>(
      `/api/memories/${encodeURIComponent(id)}`,
      {

        method: 'DELETE',

        authenticated: true,
      }
    );
  }


  // ========================================
  // PROTECTED CHECKPOINT ENDPOINTS
  // ========================================

  getCheckpoints(signal?: AbortSignal) {

    return this.request<{
      checkpoints: BackendCheckpoint[];
    }>(
      '/api/checkpoints',
      {

        signal,

        authenticated: true,
      }
    );
  }


  // Pending backend implementation.

  createCheckpoint(
    payload: Omit<
      TaskCheckpoint,
      'id' | 'createdAt' | 'retentionVerified'
    >
  ) {

    return this.request<TaskCheckpoint>(
      '/api/checkpoints',
      {

        method: 'POST',

        body: JSON.stringify(payload),

        authenticated: true,
      }
    );
  }


  // ========================================
  // AI CHAT ENDPOINT
  // ========================================

  sendChatMessage(
    payload: {

      threadId: string;

      modelId: string;

      prompt: string;

      localOnly: boolean;

      autoRoute: boolean;

      approvedContextIds: string[];
    },

    signal?: AbortSignal
  ) {

    return this.request<{

      content: string;

      modelId: string;

      memorySources?: Array<{

        id: string;

        title: string;

        category: string;

        score: number;
      }>;

    }>(
      '/api/chat/completions',
      {

        method: 'POST',

        body: JSON.stringify(payload),

        signal,

        timeoutMs: 30000,

        authenticated: true,
      }
    );
  }


  // ========================================
  // MIGRATION - PENDING BACKEND INTEGRATION
  // ========================================

  executeMigration(payload: {

    sourceModelId: string;

    targetModelId: string;

    checkpointId: string;

    approvedPacketIds: string[];

    externalApprovalGranted: boolean;
  }) {

    return this.request<MigrationJob>(
      '/api/migrations/execute',
      {

        method: 'POST',

        body: JSON.stringify(payload),

        timeoutMs: 25000,

        authenticated: true,
      }
    );
  }


  // ========================================
  // RECOVERY REPORTS - PENDING INTEGRATION
  // ========================================

  getRecoveryReports(signal?: AbortSignal) {

    return this.request<{
      reports: RecoveryReport[];
    }>(
      '/api/recovery/reports',
      {

        signal,

        authenticated: true,
      }
    );
  }
}


// ==========================================
// EXPORTED API CLIENT
// ==========================================

export const nexusApi = new NexusApiClient();
