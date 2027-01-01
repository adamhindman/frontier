// What someone has to say at length, in a box in the middle of the screen: a
// page at a time, with Back and Next, and a dot for each page. The world goes
// on behind it. It brings its own markup and styles, as the village gallery
// shows it too.

import type { Passage } from './briefing';
import { prose } from './prose';

const STYLE = `
  #speech { position: fixed; inset: 0; display: grid; place-content: center; background: #0004; color: #fff; font: 500 19px/1.45 Alegreya, Georgia, serif; font-variant-numeric: lining-nums; }
  #speech * { margin: 0; box-sizing: border-box; }
  #speech > div { width: min(600px, 92vw); max-height: 92vh; overflow: auto; padding: 24px 38px 30px; border-radius: 4px; background: #000c; outline: none; }
  /* The same rim and keys as a notice's, in index.html. */
  #speech > div { border: 7px solid #ffe2a830; box-shadow: inset 2px 2px 1px #000c, inset -1px -1px #ffd98a99, -1px -1px #ffe9c070, 1px 1px #000b, 0 4px 18px #0006; }
  #speech kbd { display: inline-block; min-width: 1.65em; margin: 0 2px; padding: 0 0.45em; border-radius: 4px; background: linear-gradient(#fffaf0, #dccfb4); box-shadow: inset 0 1px #fff, 0 2px #8d7f62, 0 3px 4px #000a; color: #2c2418; font: 600 0.76em/1.6 system-ui, sans-serif; text-align: center; vertical-align: 0.14em; opacity: 1; }
  #speech .pages { display: grid; }
  /* All in one place, so the box is as tall as the longest and the buttons keep still. */
  #speech section { grid-area: 1 / 1; }
  #speech section:not(.on), #speech .away { visibility: hidden; }
  #speech h2 { font: 600 23px/1.3 Cinzel, Alegreya, Georgia, serif; letter-spacing: 0.03em; color: #ffd98a; }
  #speech p { margin-top: 12px; }
  #speech nav { display: grid; grid-template-columns: 1fr auto 1fr; gap: 12px; align-items: center; margin-top: 24px; }
  #speech nav div { display: flex; gap: 8px; }
  #speech nav div:last-child { justify-content: flex-end; }
  #speech button { font: inherit; font-size: 17px; line-height: 1.4; color: inherit; padding: 8px 18px; border: 1px solid #fff5; border-radius: 6px; background: #fff1; cursor: pointer; white-space: nowrap; }
  #speech button:hover { background: #fff3; }
  #speech button.next { min-width: 78px; background: #f1e8d4; color: #222; border-color: #f1e8d4; }
  #speech button.next:hover { background: #fff; }
  #speech button.skip { border-color: transparent; background: none; padding-left: 0; opacity: 0.7; }
  #speech button.skip:hover { opacity: 1; }
  #speech button.dot { width: 18px; height: 18px; padding: 4px; border: 0; background: #fff6 content-box; border-radius: 50%; background-clip: content-box; }
  #speech button.dot.on { background-color: #ffd98a; }
  #speech .dots { gap: 2px; }
`;

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', textContent = '') =>
  Object.assign(document.createElement(tag), { className, textContent });

/**
 * Shows the pages, then calls `onEnd` once they've been read or skipped. `done` is what
 * the last page's button says. Enter and the arrow keys turn the pages; every
 * other key is left to the page behind. `below` is what it's drawn beneath.
 * `onPage` is called with each page as it's shown, to say it aloud.
 */
export function showSpeech(pages: Passage[], done: string, onEnd: () => void, below: Element | null = null, onPage: (page: Passage) => void = () => {}) {
  const root = make('div'), box = make('div'), leaves = make('div', 'pages'), nav = make('nav');
  root.id = 'speech';
  box.tabIndex = -1;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', pages[0].title);
  const sections = pages.map(({ title, lines }) => {
    const el = make('section');
    el.append(make('h2', '', title), ...lines.map(line => { const p = make('p'); p.append(...prose(line)); return p; }));
    return el;
  });
  leaves.append(...sections);
  leaves.setAttribute('aria-live', 'polite');

  const button = (className: string, text: string, onclick: () => void) => Object.assign(make('button', className, text), { onclick });
  const skip = button('skip', 'Skip', () => close()), back = button('back', 'Back', () => turn(-1)), next = button('next', 'Next', () => turn(1));
  const dots = pages.map((_, i) => {
    const el = button('dot', '', () => show(i));
    el.setAttribute('aria-label', `Page ${i + 1} of ${pages.length}`);
    return el;
  });
  const left = make('div'), middle = make('div', 'dots'), right = make('div');
  left.append(skip);
  middle.append(...pages.length > 1 ? dots : []);
  right.append(back, next);
  nav.append(left, middle, right);
  box.append(leaves, nav);
  root.append(make('style', '', STYLE), box);

  let at = 0;
  function show(page: number) {
    at = page;
    [sections, dots].forEach(all => all.forEach((el, i) => el.classList.toggle('on', i === at)));
    const isLast = at === pages.length - 1;
    skip.classList.toggle('away', isLast);
    back.classList.toggle('away', at === 0);
    next.textContent = isLast ? done : 'Next';
    onPage(pages[at]);
  }
  function turn(by: number) {
    if (at + by >= pages.length) close(); else show(Math.max(0, at + by));
  }
  function close() {
    removeEventListener('keydown', onKey, true);
    root.remove();
    onEnd();
  }
  function onKey(e: KeyboardEvent) {
    // Not while something's over it, such as the pause screen.
    const { x, y, width, height } = box.getBoundingClientRect();
    if (e.metaKey || e.ctrlKey || !root.contains(document.elementFromPoint(x + width / 2, y + height / 2))) return;
    const pressing = e.target instanceof HTMLButtonElement && root.contains(e.target) && !e.target.classList.contains('away') && (e.code === 'Enter' || e.code === 'Space');
    const by = { Enter: 1, Space: 1, ArrowRight: 1, ArrowLeft: -1 }[e.code];
    if (by === undefined) return;
    e.stopPropagation(); // the game must not see it
    if (pressing) return; // the button in focus takes it
    e.preventDefault();
    if (!e.repeat && !(e.code === 'ArrowRight' && at === pages.length - 1)) turn(by);
  }
  show(0);
  document.body.insertBefore(root, below);
  box.focus();
  addEventListener('keydown', onKey, true);
}
