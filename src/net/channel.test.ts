import { describe, expect, it } from 'vitest';
import { createMemoryChannelPair } from './channel';

describe('createMemoryChannelPair', () => {
  it('delivers messages in order, as copies', () => {
    const [a, b] = createMemoryChannelPair();
    const received: unknown[] = [];
    b.onMessage((m) => received.push(m));
    const original = { n: 1 };
    a.send(original);
    a.send({ n: 2 });
    expect(received).toEqual([{ n: 1 }, { n: 2 }]);
    expect(received[0]).not.toBe(original);
  });

  it('keeps messages sent before a handler is set', () => {
    const [a, b] = createMemoryChannelPair();
    a.send('early');
    const received: unknown[] = [];
    b.onMessage((m) => received.push(m));
    expect(received).toEqual(['early']);
  });

  it('does not deliver a reply from inside the send that triggered it', () => {
    const [a, b] = createMemoryChannelPair();
    const events: string[] = [];
    a.onMessage((m) => events.push(`a got ${String(m)}`));
    b.onMessage((m) => {
      events.push(`b got ${String(m)}`);
      b.send('pong');
      events.push('b replied');
    });
    a.send('ping');
    expect(events).toEqual(['b got ping', 'b replied', 'a got pong']);
  });

  it('tells the other side when it closes, and stops delivering', () => {
    const [a, b] = createMemoryChannelPair();
    let closed = 0;
    const received: unknown[] = [];
    b.onClose(() => (closed += 1));
    b.onMessage((m) => received.push(m));
    a.close();
    a.close();
    a.send('too late');
    b.send('nobody listens');
    expect(closed).toBe(1);
    expect(received).toEqual([]);
  });
});
