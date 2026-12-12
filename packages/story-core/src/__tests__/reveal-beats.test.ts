import { describe, expect, it } from 'vitest';
import { revealBeats, type Arrival } from '../verbs/reveal-beats';

const arrival = (owner: string, fields: Partial<Arrival> = {}): Arrival => ({ owner, isNew: true, children: [], ...fields });
const joining = (owner: string): Arrival => arrival(owner, { canJoinNext: true });

describe('an arrival that can join the next one', () => {
  it('has a beat of its own, or comes with the next when there is one line fewer', () => {
    const arrivals = [arrival('in'), joining('app'), arrival('out'), arrival('more')];
    expect(revealBeats(arrivals, 4)).toEqual([['in'], ['app'], ['out'], ['more']]);
    expect(revealBeats(arrivals, 3)).toEqual([['in'], ['app', 'out'], ['more']]);
    expect(revealBeats(arrivals, 2)).toBeUndefined();
  });

  it('keeps its beat when nothing comes after it', () => {
    expect(revealBeats([arrival('in'), joining('app')], 1)).toBeUndefined();
    expect(revealBeats([arrival('in'), joining('app'), arrival('out', { isNew: false })], 1)).toBeUndefined();
  });

  it('counts for nothing when it is on screen already', () => {
    const arrivals = [arrival('in'), { ...joining('app'), isNew: false }, arrival('out')];
    expect(revealBeats(arrivals, 2)).toEqual([['in'], ['out']]);
    expect(revealBeats(arrivals, 1)).toBeUndefined();
  });

  it('never takes the place of the ways a box can be told', () => {
    const arrivals = [arrival('box', { children: ['a', 'b'] }), joining('app'), arrival('out')];
    expect(revealBeats(arrivals, 3)).toEqual([['box', 'a', 'b'], ['app'], ['out']]);
    expect(revealBeats(arrivals, 5)).toEqual([['box'], ['a'], ['b'], ['app'], ['out']]);
    expect(revealBeats(arrivals, 4)).toEqual([['box', 'a'], ['b'], ['app'], ['out']]);
    expect(revealBeats(arrivals, 2)).toEqual([['box', 'a', 'b'], ['app', 'out']]);
  });
});
