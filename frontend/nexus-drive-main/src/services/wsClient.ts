export type WsConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface BackendWsEvent {
  type:
    | 'device.state'
    | 'memory.extracted'
    | 'checkpoint.created'
    | 'diagnostics.tick'
    | 'vault.locked'
    | 'migration.progress'
    | 'system.log';
  timestamp: string;
  payload: Record<string, unknown>;
}

type EventHandler = (event: BackendWsEvent) => void;
type StatusHandler = (status: WsConnectionStatus, detail?: string) => void;

const DEFAULT_WS_URL =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_NEXUS_WS_URL ||
  'ws://127.0.0.1:8000/ws/events';

/**
 * WebSocket event bridge for future real-time Python FastAPI backend events.
 * Uses controlled reconnect backoff and clean teardown for Electron/offline usage.
 */
class NexusWsClient {
  private url: string = DEFAULT_WS_URL;
  private socket: WebSocket | null = null;
  private status: WsConnectionStatus = 'disconnected';
  private eventHandlers: Set<EventHandler> = new Set();
  private statusHandlers: Set<StatusHandler> = new Set();
  private reconnectTimer: number | null = null;
  private shouldReconnect = false;
  private retryAttempt = 0;

  setUrl(url: string): void {
    this.url = url;
  }

  getUrl(): string {
    return this.url;
  }

  getStatus(): WsConnectionStatus {
    return this.status;
  }

  onEvent(handler: EventHandler): () => void {
    this.eventHandlers.add(handler);
    return () => this.eventHandlers.delete(handler);
  }

  onStatus(handler: StatusHandler): () => void {
    this.statusHandlers.add(handler);
    return () => this.statusHandlers.delete(handler);
  }

  private setStatus(next: WsConnectionStatus, detail?: string): void {
    this.status = next;
    for (const h of this.statusHandlers) {
      h(next, detail);
    }
  }

  connect(): void {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
    this.disconnect();
    this.shouldReconnect = true;
    this.retryAttempt = 0;
    this.openSocket();
  }

  private openSocket(): void {
    this.setStatus(this.retryAttempt > 0 ? 'reconnecting' : 'connecting', this.url);
    try {
      const ws = new WebSocket(this.url);
      this.socket = ws;

      ws.onopen = () => {
        this.retryAttempt = 0;
        this.setStatus('connected', 'WebSocket stream active');
      };

      ws.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(String(msg.data)) as BackendWsEvent;
          for (const h of this.eventHandlers) {
            h(parsed);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        // Error detail handled in onclose
      };

      ws.onclose = () => {
        this.socket = null;
        if (!this.shouldReconnect) {
          this.setStatus('disconnected', 'Disconnected cleanly');
          return;
        }
        if (this.retryAttempt >= 3) {
          this.shouldReconnect = false;
          this.setStatus('disconnected', 'Backend WebSocket unavailable after 3 attempts');
          return;
        }
        this.retryAttempt += 1;
        const delayMs = Math.min(1000 * 2 ** this.retryAttempt, 8000);
        this.setStatus('reconnecting', `Retry ${this.retryAttempt}/3 in ${delayMs / 1000}s`);
        this.reconnectTimer = window.setTimeout(() => {
          if (this.shouldReconnect) this.openSocket();
        }, delayMs);
      };
    } catch {
      this.setStatus('disconnected', 'WebSocket initialization failed');
    }
  }

  disconnect(): void {
    this.shouldReconnect = false;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        // ignore
      }
      this.socket = null;
    }
    this.setStatus('disconnected');
  }
}

export const nexusWs = new NexusWsClient();
