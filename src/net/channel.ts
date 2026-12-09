/**
 * A two-way link to one peer. The game code only knows this interface: PeerJS is one
 * implementation, the in-memory pair below is another (used by the tests).
 * Messages are plain JSON-compatible values.
 */
export interface Channel {
  send(message: unknown): void;
  onMessage(handler: (message: unknown) => void): void;
  onClose(handler: () => void): void;
  close(): void;
}

class MemoryEndpoint implements Channel {
  peer: MemoryEndpoint | undefined;
  closed = false;
  private messageHandler: ((message: unknown) => void) | undefined;
  private closeHandler: (() => void) | undefined;
  private backlog: unknown[] = [];
  private closePending = false;

  constructor(private readonly schedule: (task: () => void) => void) {}

  send(message: unknown): void {
    const peer = this.peer;
    if (this.closed || !peer) return;
    // A JSON round trip, like a real network: no shared references between the two sides.
    const copy: unknown = JSON.parse(JSON.stringify(message));
    this.schedule(() => peer.receive(copy));
  }

  onMessage(handler: (message: unknown) => void): void {
    this.messageHandler = handler;
    const waiting = this.backlog;
    this.backlog = [];
    for (const message of waiting) handler(message);
  }

  onClose(handler: () => void): void {
    this.closeHandler = handler;
    if (this.closePending) {
      this.closePending = false;
      handler();
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    const peer = this.peer;
    if (peer) this.schedule(() => peer.remoteClosed());
  }

  private receive(message: unknown): void {
    if (this.closed) return;
    if (this.messageHandler) this.messageHandler(message);
    else this.backlog.push(message);
  }

  private remoteClosed(): void {
    if (this.closed) return;
    this.closed = true;
    if (this.closeHandler) this.closeHandler();
    else this.closePending = true;
  }
}

/**
 * Two connected in-memory channels. Messages are delivered in order, and never from inside
 * a `send` call: a handler that replies does not re-enter the code that sent the message.
 */
export function createMemoryChannelPair(): [Channel, Channel] {
  const queue: (() => void)[] = [];
  let draining = false;
  const schedule = (task: () => void): void => {
    queue.push(task);
    if (draining) return;
    draining = true;
    try {
      for (let task = queue.shift(); task; task = queue.shift()) task();
    } finally {
      draining = false;
    }
  };
  const a = new MemoryEndpoint(schedule);
  const b = new MemoryEndpoint(schedule);
  a.peer = b;
  b.peer = a;
  return [a, b];
}
