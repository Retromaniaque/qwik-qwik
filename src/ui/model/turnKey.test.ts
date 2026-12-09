import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../../engine/config';
import { createGame } from '../../engine/game';
import { viewFor, type GameView } from '../../engine/view';
import { turnKey } from './turnKey';

function aView(): GameView {
  const game = createGame(DEFAULT_CONFIG, ['a', 'b'], 3);
  if (!game.ok) throw new Error('no game');
  const view = viewFor(game.value, 'a');
  if (!view.ok) throw new Error('no view');
  return view.value;
}

describe('turnKey', () => {
  it('is the same for two equal views', () => {
    expect(turnKey(aView())).toBe(turnKey(aView()));
  });

  it('changes when the turn passes, the hand changes, or a tile is played', () => {
    const view = aView();
    const key = turnKey(view);
    expect(turnKey({ ...view, currentPlayerIndex: view.currentPlayerIndex + 1 })).not.toBe(key);
    expect(turnKey({ ...view, hand: view.hand.slice(1) })).not.toBe(key);
    expect(turnKey({ ...view, bagCount: view.bagCount - 1 })).not.toBe(key);
    expect(turnKey({ ...view, board: { '1,1': { color: 0, shape: 0 } } })).not.toBe(key);
    expect(turnKey({ ...view, phase: 'finished' })).not.toBe(key);
  });
});
