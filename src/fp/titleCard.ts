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
