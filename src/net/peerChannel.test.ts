import { describe, expect, it } from 'vitest';
import { PeerChannel, type DataConnectionLike } from './peerChannel';

class FakeConnection implements DataConnectionLike {
  sent: unknown[] = [];
  closeCalls = 0;
  failSend = false;
  private dataHandler: ((data: unknown) => void) | undefined;
  private closeHandler: (() => void) | undefined;

  send(data: unknown): void {
    if (this.failSend) throw new Error('not open');
    this.sent.push(data);
  }
  close(): void {
    this.closeCalls += 1;
  }
  onData(handler: (data: unknown) => void): void {
    this.dataHandler = handler;
  }
  onClose(handler: () => void): void {
    this.closeHandler = handler;
  }
  receive(data: unknown): void {
    this.dataHandler?.(data);
  }
  remoteClose(): void {
    this.closeHandler?.();
  }
}

describe('PeerChannel', () => {
  it('sends and receives messages', () => {
    const connection = new FakeConnection();
    const channel = new PeerChannel(connection);
    const received: unknown[] = [];
    channel.onMessage((m) => received.push(m));
    channel.send({ a: 1 });
    connection.receive({ b: 2 });
    expect(connection.sent).toEqual([{ a: 1 }]);
    expect(received).toEqual([{ b: 2 }]);
  });

  it('tells its listeners when the remote side closes, and disposes once', () => {
    const connection = new FakeConnection();
    let disposed = 0;
    let closed = 0;
    const channel = new PeerChannel(connection, () => (disposed += 1));
    channel.onClose(() => (closed += 1));
    connection.remoteClose();
    connection.remoteClose();
    expect(closed).toBe(1);
    expect(disposed).toBe(1);
  });

  it('closes the connection on purpose and stops delivering', () => {
    const connection = new FakeConnection();
    const channel = new PeerChannel(connection);
    const received: unknown[] = [];
    channel.onMessage((m) => received.push(m));
    let closed = 0;
    channel.onClose(() => (closed += 1));
    channel.close();
    channel.close();
    channel.send('late');
    connection.receive('late');
    expect(connection.closeCalls).toBe(1);
    expect(connection.sent).toEqual([]);
    expect(received).toEqual([]);
    expect(closed).toBe(1);
  });

  it('calls a close listener added after the end right away', () => {
    const channel = new PeerChannel(new FakeConnection());
    channel.close();
    let closed = 0;
    channel.onClose(() => (closed += 1));
    expect(closed).toBe(1);
  });

  it('treats a failing send as the end of the link', () => {
    const connection = new FakeConnection();
    connection.failSend = true;
    const channel = new PeerChannel(connection);
    let closed = 0;
    channel.onClose(() => (closed += 1));
    channel.send('x');
    expect(closed).toBe(1);
  });
});
