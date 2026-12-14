import type {
  DeviceInfo,
  MemoryRecord,
  MigrationJob,
  ModelInfo,
  RecoveryReport,
  SystemDiagnosticsSnapshot,
  TaskCheckpoint,
} from '../types/nexus';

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

type LogListener = (entry: ApiRequestLog) => void;

const DEFAULT_BACKEND_URL =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_NEXUS_BACKEND_URL ||
  'http://127.0.0.1:8000';

/**
 * Centralized FastAPI REST client for NexusDrive Obsidian.
 * Never embeds API keys, passwords, or secrets. All encryption and auth
 * happen on the paired Python FastAPI backend.
 */
class NexusApiClient {
  private baseUrl: string = DEFAULT_BACKEND_URL;
  private listeners: Set<LogListener> = new Set();

  setBaseUrl(url: string): void {
    this.baseUrl = url.replace(/\/+$/, '');
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  subscribeLogs(listener: LogListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitLog(entry: ApiRequestLog): void {
    for (const listener of this.listeners) {
      listener(entry);
    }
  }

  async request<T>(
    path: string,
    options: RequestInit & { timeoutMs?: number } = {}
  ): Promise<T> {
    const { timeoutMs = 4500, ...fetchOpts } = options;
    const url = `${this.baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
    const method = (fetchOpts.method || 'GET').toUpperCase();
    const start = performance.now();

    const controller = new AbortController();
    const externalSignal = fetchOpts.signal;
    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...fetchOpts,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...(fetchOpts.headers || {}),
        },
      });

      const durationMs = Math.round(performance.now() - start);
      this.emitLog({
        id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toTimeString().slice(0, 8),
        method,
        url,
        status: response.status,
        durationMs,
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        const err: ApiClientError = {
          status: response.status,
          message: text || `Backend responded with HTTP ${response.status}`,
          endpoint: path,
        };
        throw err;
      }

      return (await response.json()) as T;
    } catch (error) {
      const durationMs = Math.round(performance.now() - start);
      const isAbort = error instanceof DOMException && error.name === 'AbortError';
      this.emitLog({
        id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toTimeString().slice(0, 8),
        method,
        url,
        status: 'ERROR',
        durationMs,
        note: isAbort ? 'Request aborted or timed out' : 'Backend unreachable',
      });
      throw {
        status: null,
        message: isAbort
          ? 'Request aborted or timed out contacting FastAPI backend.'
          : 'Unable to reach local FastAPI backend at ' + this.baseUrl,
        endpoint: path,
      } satisfies ApiClientError;
    } finally {
      window.clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  // Documented FastAPI integration endpoints
  getHealth(signal?: AbortSignal) {
    return this.request<{ status: string; version: string }>('/api/health', { signal });
  }

  getDeviceStatus(signal?: AbortSignal) {
    return this.request<DeviceInfo>('/api/device/status', { signal });
  }

  disconnectDevice() {
    return this.request<{ disconnected: boolean }>('/api/device/disconnect', {
      method: 'POST',
    });
  }

  getModels(signal?: AbortSignal) {
    return this.request<{ models: ModelInfo[] }>('/api/models', { signal });
  }

  getMemories(signal?: AbortSignal) {
    return this.request<{ memories: MemoryRecord[] }>('/api/memories', { signal });
  }

  updateMemory(id: string, patch: Partial<Pick<MemoryRecord, 'title' | 'content' | 'category' | 'sensitive'>>) {
    return this.request<MemoryRecord>(`/api/memories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  deleteMemory(id: string) {
    return this.request<{ deleted: boolean }>(`/api/memories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  }

  getCheckpoints(signal?: AbortSignal) {
    return this.request<{ checkpoints: TaskCheckpoint[] }>('/api/checkpoints', { signal });
  }

  createCheckpoint(payload: Omit<TaskCheckpoint, 'id' | 'createdAt' | 'retentionVerified'>) {
    return this.request<TaskCheckpoint>('/api/checkpoints', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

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
      memorySources?: Array<{ id: string; title: string; category: string; score: number }>;
    }>('/api/chat/completions', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
      timeoutMs: 30000,
    });
  }

  executeMigration(payload: {
    sourceModelId: string;
    targetModelId: string;
    checkpointId: string;
    approvedPacketIds: string[];
    externalApprovalGranted: boolean;
  }) {
    return this.request<MigrationJob>('/api/migrations/execute', {
      method: 'POST',
      body: JSON.stringify(payload),
      timeoutMs: 25000,
    });
  }

  getRecoveryReports(signal?: AbortSignal) {
    return this.request<{ reports: RecoveryReport[] }>('/api/recovery/reports', { signal });
  }

  getDiagnostics(signal?: AbortSignal) {
    return this.request<SystemDiagnosticsSnapshot>('/api/diagnostics', { signal });
  }

  /**
   * Transmits master password directly over local FastAPI TLS/loopback channel.
   * Never logged, never stored in browser storage.
   */
  unlockVault(passphrase: string) {
    return this.request<{ unlocked: boolean; sessionId: string }>('/api/vault/unlock', {
      method: 'POST',
      body: JSON.stringify({ passphrase }),
    });
  }

  lockVault() {
    return this.request<{ locked: boolean }>('/api/vault/lock', {
      method: 'POST',
    });
  }
}

export const nexusApi = new NexusApiClient();
