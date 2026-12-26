// A chapter's title on black, which lifts on what's behind it. It goes by the
// game's time, so it waits while the game's paused, and brings its own markup
// and styles.

const APPEARED = 1.2, LIFTS = 4, GONE = 6.5; // seconds: when the words are all there, when it starts to fade, and when it's gone

const STYLE = `
  #title-card { position: fixed; inset: 0; display: grid; place-content: center; gap: 14px; text-align: center; background: #000; color: #f1e8d4; pointer-events: none; }
  #title-card p, #title-card h1 { margin: 0; font-family: Cinzel, Alegreya, Georgia, serif; font-weight: 600; opacity: var(--words); }
  #title-card p { font-size: clamp(18px, 2.4vw, 26px); letter-spacing: 0.2em; color: #ffd98a; }
  #title-card h1 { font-size: clamp(38px, 7.5vw, 92px); line-height: 1.1; letter-spacing: 0.08em; }
`;

const DARK = 0.7, READ = 3.6, LIFTED = 4.8; // seconds: when a blackout is all black, when it starts to lift, and when it's gone

/** Your view goes black, with a line of words, then lifts on somewhere else. Like the title card, it goes by the game's time. */
export class Blackout {
  private readonly root = document.createElement('div');
  private shown = 0; // seconds
  private isMoved = false;

  /** `onDark` is called once nothing can be seen. `below` is what it's drawn beneath. */
  constructor(words: string, below: Element, private readonly onDark: () => void) {
    this.root.setAttribute('role', 'status');
    this.root.style.cssText = 'position: fixed; inset: 0; display: grid; place-content: center; padding: 0 8vw; text-align: center; background: #000; color: #f1e8d4; font: 500 clamp(20px, 2.6vw, 30px)/1.4 Alegreya, Georgia, serif; opacity: 0; pointer-events: none;';
    this.root.textContent = words;
    below.before(this.root);
  }

  update(dt: number) {
    this.shown += dt;
    this.root.style.opacity = String(ease(this.shown / DARK) * (1 - ease((this.shown - READ) / (LIFTED - READ))));
    if (this.shown >= DARK && !this.isMoved) { this.isMoved = true; this.onDark(); }
    if (this.shown >= LIFTED) this.root.remove();
  }
  get isLifting(): boolean { return this.shown >= READ; }
  get isGone(): boolean { return this.shown >= LIFTED; }
}

const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

export class TitleCard {
  private readonly root = document.createElement('div');
  private shown = 0; // seconds

  /** Black at once, with no words till it's first updated. `below` is what it's drawn beneath. */
  constructor(chapter: string, title: string, below: Element) {
    this.root.id = 'title-card';
    const words = (tag: string, textContent: string) => Object.assign(document.createElement(tag), { textContent });
    this.root.append(words('style', STYLE), words('p', chapter), words('h1', title));
    this.root.style.setProperty('--words', '0');
    below.before(this.root);
  }

  /** Moves it on, and says whether it has begun to lift. */
  update(dt: number): boolean {
    this.shown += dt;
    this.root.style.setProperty('--words', String(ease(this.shown / APPEARED)));
    this.root.style.opacity = String(1 - ease((this.shown - LIFTS) / (GONE - LIFTS)));
    if (this.shown >= GONE) this.root.remove();
    return this.shown >= LIFTS;
  }
}
