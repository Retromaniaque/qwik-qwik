import type { Channel } from './channel';

/** The few things of a PeerJS data connection that the adapter uses (so tests can fake it). */
export interface DataConnectionLike {
  send(data: unknown): void | Promise<void>;
  close(): void;
  onData(handler: (data: unknown) => void): void;
  onClose(handler: () => void): void;
}

/** A `Channel` on top of one WebRTC data connection. */
export class PeerChannel implements Channel {
  private closed = false;
  private closeHandlers: (() => void)[] = [];

  constructor(
    private readonly connection: DataConnectionLike,
    /** Called once when the link ends, to free what belongs to it (for example a peer). */
    private readonly dispose?: () => void,
  ) {
    connection.onClose(() => this.finish());
  }

  send(message: unknown): void {
    if (this.closed) return;
    try {
      void Promise.resolve(this.connection.send(message)).catch(() => this.finish());
    } catch {
      this.finish();
    }
  }

  onMessage(handler: (message: unknown) => void): void {
    this.connection.onData((data) => {
      if (!this.closed) handler(data);
    });
  }

  onClose(handler: () => void): void {
    if (this.closed) handler();
    else this.closeHandlers.push(handler);
  }

  close(): void {
    if (this.closed) return;
    try {
      this.connection.close();
    } finally {
      this.finish();
    }
  }

  private finish(): void {
    if (this.closed) return;
    this.closed = true;
    this.dispose?.();
    const handlers = this.closeHandlers;
    this.closeHandlers = [];
    for (const handler of handlers) handler();
  }
}
