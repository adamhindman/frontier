// What's written in the City: the ancients' letters, and whose statues stood
// there. Each letter of ours has one of theirs, so a name is cut the same way
// wherever it's found. No Three.js or DOM.

import { AVENUE, COLOSSUS, NORTH } from './cityPlan';

// ── The letters ───────────────────────────────────────────────────────────────

// Each letter hangs from a bar along its top, and each numeral stands on one, all
// of a size. Strokes are "x0 y0 x1 y1" without the spaces, upright or level, on a
// grid 2 wide and 4 high.
const LETTERS: Record<string, string[]> = {
  A: ['0400', '2422'], B: ['1410', '0020'], C: ['0400', '1412'], D: ['2420', '1222'], E: ['1410', '0222'],
  F: ['0400', '2420', '0222'], G: ['2420', '0020', '0002'], H: ['0400', '2422', '0020'], I: ['1412', '0222', '0020'], J: ['0400', '2420', '1412'],
  K: ['2420', '0402'], L: ['0400', '0020', '2022'], M: ['0402', '2422', '0222', '1210'], N: ['0400', '2420', '1012'], O: ['0400', '2420', '0020', '1113'],
  P: ['1412', '0222', '0200', '2220'], Q: ['1410', '0010', '0002'], R: ['1410', '0212', '0402'], S: ['0400', '1412', '0020'], T: ['0400', '0212', '1210'],
  U: ['2420', '1412', '0020'], V: ['1410', '0402'], W: ['0402', '1410', '2422'], X: ['0402', '0222', '1210', '0020'], Y: ['1410', '0121'], Z: ['0400', '0212', '0020'],
};
// They counted in fours: up to three ticks, and a bar above for each four.
const numeral = (n: number) => ['0020', ...['', '1', '02', '012'][n % 4].split('').map(x => `${x}0${x}2`), ...['0323', '0424'].slice(0, Math.floor(n / 4))];

export interface Stroke { x: number; y: number; w: number; h: number } // its middle and size
const ADVANCE = 0.74, THICK = 0.11; // from one letter to the next, and how broad a stroke is, for letters 1 high

/** How wide a line of letters `high` tall is. */
export const lineWidth = (text: string, high: number) => ((text.length - 1) * ADVANCE + 0.5 + THICK) * high;

/** The strokes of a line of letters `high` tall, about its middle. */
export function strokesOf(text: string, high: number): Stroke[] {
  const unit = (1 - THICK) / 4, wide = 0.5 / 2;
  return [...text.toUpperCase()].flatMap((c, i) => {
    const strokes = /\d/.test(c) ? numeral(Number(c)) : c === '-' ? ['0222'] : LETTERS[c] ? ['0424', ...LETTERS[c]] : [], from = (i - (text.length - 1) / 2) * ADVANCE - 0.25;
    return strokes.map(s => {
      const [x0, y0, x1, y1] = [...s].map(Number);
      return {
        x: (from + (x0 + x1) / 2 * wide) * high, y: ((y0 + y1) / 2 - 2) * unit * high,
        w: (Math.abs(x1 - x0) * wide + THICK) * high, h: (Math.abs(y1 - y0) * unit + THICK) * high,
      };
    });
  });
}

// ── Whose statues they were ───────────────────────────────────────────────────

// A tablet on a plinth: its middle, which way it faces, its size, the lines cut
// in it with how tall each is, and what you make of it.
export interface Inscription {
  x: number; y: number; z: number; facing: number; w: number; h: number;
  cut: [text: string, high: number][];
  title: string; lines: string[];
}

// The avenue's, from the south gate in, so the latest first. The years they lived
// are by a count that's explained nowhere: it means nothing to anyone now.
type State = 'whole' | 'headless' | 'shins';
const HONOURED: { side: number; row: number; state: State; name: string; was: string; lived: [number, number] }[] = [
  { side: -1, row: 0, state: 'whole', name: 'Ilvara Sethane', was: 'Astronomer, who turned the great glass from the stars to the far country.', lived: [802, 869] },
  { side: 1, row: 0, state: 'headless', name: 'Marcovan Iustes', was: 'General, who opened the road into the heart of the continent.', lived: [771, 836] },
  { side: -1, row: 1, state: 'headless', name: 'Ennodia Varsane', was: 'Engineer, who made the Twelve, and taught them to kneel.', lived: [610, 684] },
  { side: 1, row: 1, state: 'shins', name: 'Kallistane Orimbe', was: 'Poet, whose verses were sung when the lamps were first lit.', lived: [455, 489] },
  { side: 1, row: 2, state: 'whole', name: 'Basilor Amanthes', was: 'Governor, who brought the water down from the hills.', lived: [322, 390] },
  { side: -1, row: 3, state: 'shins', name: 'Nicaphon Thrayle', was: 'Geometer, who measured the continent from shore to shore.', lived: [204, 271] },
  { side: 1, row: 3, state: 'headless', name: 'Severan Monthare', was: 'Judge, who held his own sons to the law.', lived: [139, 205] },
];

/** The avenue's statues: where each stands, how much of it is left, and what's on its plinth. */
export const STATUES = HONOURED.map(({ side, row, state, name, was, lived }) => {
  const x = side * 4.5, z = AVENUE.z1 - 14 - row * 11.5, [first, last] = name.split(' '), out = 0.9;
  const inscription: Inscription = {
    x: x - side * out, y: 0.92, z, facing: -side * Math.PI / 2, w: 1.52, h: 0.98,
    cut: [[first, 0.19], [last, 0.19], [lived.join('-'), 0.14]],
    title: name, lines: [was, lived.join('–')],
  };
  return { x, z, facing: inscription.facing, state, inscription };
});

/** The colossus's: the one who founded the City. */
export const FOUNDER: Inscription = {
  x: COLOSSUS.x, y: 1.75, z: COLOSSUS.z + 3.25, facing: 0, w: 5.6, h: 1.7,
  cut: [['Ormandros', 0.72], ['Navigator', 0.4]],
  title: 'Ormandros the Navigator',
  lines: ['Cities grew like gardens in your footsteps.'],
};

export const INSCRIPTIONS: Inscription[] = [FOUNDER, ...STATUES.map(s => s.inscription)];

/** What the last to leave painted on the tower beside the north gate. The marks are
 * the same in every game, and spell nothing: `Journey.readMessage` has what it says. */
export const MESSAGE: Inscription = {
  x: -14.4, y: 2.2, z: NORTH.z + 5.05, facing: 0, w: 4.4, h: 2.2,
  cut: [['Vethan or sulima', 0.31], ['dureth-kai omaren', 0.29], ['ishto velun arakh', 0.3], ['thume', 0.37], ['nor kelath 7 isume', 0.25], ['parovi enth 12', 0.26]],
  title: 'Painted on the wall', lines: [],
};

// Too high or too broken to make out, but in the same letters.
export const OVER_GATE = 'Ormandros Navigator', OVER_DOORWAY = 'Ormandros';

/** The inscription a ray meets within `far`, in the City's own frame, if it comes at it from the front. */
export function inscriptionOn(from: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, far: number, among = INSCRIPTIONS): Inscription | null {
  return among.find(i => {
    const nx = Math.sin(i.facing), nz = Math.cos(i.facing), towards = dir.x * nx + dir.z * nz;
    if (towards > -0.05) return false;
    const t = ((i.x - from.x) * nx + (i.z - from.z) * nz) / towards;
    if (t < 0 || t > far) return false;
    const x = from.x + dir.x * t - i.x, z = from.z + dir.z * t - i.z;
    return Math.abs(x * nz - z * nx) < i.w / 2 && Math.abs(from.y + dir.y * t - i.y) < i.h / 2;
  }) ?? null;
}
