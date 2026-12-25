// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { isPanelKey } from '../panel-keys';

afterEach(() => {
  document.body.innerHTML = '';
});

/** What `isPanelKey` says to a window handler, as a page's shortcuts ask it. */
function ask(target: Element, key: string): boolean {
  let answer = false;
  const listen = (event: KeyboardEvent) => {
    answer = isPanelKey(event);
  };
  window.addEventListener('keydown', listen);
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  window.removeEventListener('keydown', listen);
  return answer;
}

it('takes the keys pressed in the panel', () => {
  document.body.innerHTML = '<div data-sidebar="sidebar"><a href="/">Player</a></div><button>Frame</button>';
  expect(ask(document.querySelector('a')!, 'ArrowRight')).toBe(true);
  expect(ask(document.querySelector('button')!, 'ArrowRight')).toBe(false);
});

it('takes the Escape that closes the panel over the page', () => {
  document.body.innerHTML = '<div data-peek="true" data-panel-visible="true"></div><button>Frame</button>';
  expect(ask(document.querySelector('button')!, 'Escape')).toBe(true);
  expect(ask(document.querySelector('button')!, 'n')).toBe(false);
});

it('leaves Escape to the page beside a docked or closed panel', () => {
  document.body.innerHTML = '<div data-peek="false" data-panel-visible="true"></div><button>Frame</button>';
  expect(ask(document.querySelector('button')!, 'Escape')).toBe(false);
});
