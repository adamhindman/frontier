// Barter with a village's trader. You click a lot on the blanket, and the
// trader asks for it from what you carry, by gesture, since you may not follow
// their tongue; you click it again to take it. What things are worth is
// counted in pelts, which nobody ever says. No DOM or Three.js.

import { ARTIFACT_IDS, ARTIFACTS } from './artifacts';
import { ITEMS, type Item } from './inventory';
import type { NationId } from './peoples';
import { saying } from './tongues';

// What each thing is worth, in pelts. Clothes are worth what they take to make (crafting.ts), and
// artifacts are given theirs below, from what a trader asks for them (artifacts.ts).
export const WORTH: Partial<Record<Item, number>> = { pelts: 1, meat: 0.25, cooked: 0.4, smoked: 0.5, fish: 0.12, cookedFish: 0.2, smokedFish: 0.25, cartridges: 0.1, hat: 2, boots: 3, trousers: 5, bedroll: 8, coat: 10, fishing: 2, goods: 3 };
export const MARKUP = 3.75;   // what a trader asks of a stranger, over what a thing is worth (reputation.ts `markup()`)
for (const id of ARTIFACT_IDS) WORTH[id] = ARTIFACTS[id].price / MARKUP;
// What they'll take, in the order they'd rather have it. Never your rifle, your cartridges or your
// medal. Trade goods come last, only to make up what you're short, as you can't get more.
const TAKES: Item[] = ['pelts', 'meat', 'cooked', 'smoked', 'fish', 'cookedFish', 'smokedFish', 'hat', 'boots', 'trousers', 'bedroll', 'coat', 'goods'];

export interface Part { item: Item; count: number }

// What a trader asks for `count` of `item`, in pelts, at `markup` over its worth (reputation.ts `markup()`).
export const asking = (item: Item, count: number, markup = MARKUP) => (WORTH[item] ?? 0) * count * markup;

// What they'd take for `count` of `item` from what you can spare (what you carry, less what you wear), or null if not enough.
export const payment = (item: Item, count: number, spare: (item: Item) => number, markup = MARKUP) => paying(asking(item, count, markup), spare, item);

// What makes up `worth` pelts from what you can spare, other than `except`, or null if not enough.
// As much as they can of what they'd rather have, without going over, and then the least that makes it up.
export function paying(worth: number, spare: (item: Item) => number, except?: Item): Part[] | null {
  const give = new Map<Item, number>(), left = (i: Item) => (i === except ? 0 : spare(i)) - (give.get(i) ?? 0);
  const takeSome = (i: Item, n: number) => { give.set(i, (give.get(i) ?? 0) + n); owed -= n * WORTH[i]!; };
  let owed = worth - 1e-9;
  for (const i of TAKES) takeSome(i, Math.min(left(i), Math.floor(owed / WORTH[i]! + 1e-6)));
  if (owed > 0) {
    // One more of the cheapest thing that covers it, or failing that, the cheapest things until it's covered.
    const covers = TAKES.filter(i => left(i) > 0 && WORTH[i]! >= owed).sort((a, b) => WORTH[a]! - WORTH[b]!)[0];
    if (covers) takeSome(covers, 1);
    else for (const i of [...TAKES].sort((a, b) => WORTH[a]! - WORTH[b]!)) if (owed > 0) takeSome(i, Math.min(left(i), Math.ceil(owed / WORTH[i]!)));
  }
  if (owed > 0) return null;
  // Whatever that last thing makes needless, you keep.
  for (const i of TAKES) {
    const over = Math.min(give.get(i) ?? 0, Math.floor(-owed / WORTH[i]! + 1e-9));
    if (over > 0) takeSome(i, -over);
  }
  return TAKES.filter(i => (give.get(i) ?? 0) > 0).map(i => ({ item: i, count: give.get(i)! }));
}

// ── What the trader does ──────────────────────────────────────────────────────

// `fluency` is how much of their tongue you know (tongues.ts).
export interface Trader { nation: NationId; woman: boolean; fluency?: number }

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const number = (n: number) => NUMBERS[n] ?? (n < 100 ? TENS[Math.floor(n / 10) - 2] + (n % 10 ? `-${NUMBERS[n % 10]}` : '') : String(n));
const yours: Partial<Record<Item, string>> = { pelts: 'your pelts', meat: 'your raw meat', cooked: 'your cooked meat', smoked: 'your smoked meat', fish: 'your raw fish', cookedFish: 'your cooked fish', smokedFish: 'your smoked fish', goods: 'your trade goods' };

// How they show how many of a thing they want.
function showing(n: number, his: string): string {
  if (n === 1) return 'holds up one finger';
  if (n <= 10) return `holds up ${number(n)} fingers`;
  return `counts ${number(n)} on ${his} fingers`;
}

// What they ask, pointing at what you'd give, and in their tongue; and, if
// you've none of the thing yourself, what it is.
export function offer(t: Trader, called: string, item: Item, give: Part[], youHave: boolean, rand: () => number): { lines: string[] } {
  const [He, his] = t.woman ? ['She', 'her'] : ['He', 'his'];
  const said = saying(t.nation, ['This for that. A fair trade.', 'Give me those, and it is yours.', 'That much, and no less.', 'Good work, this. It is worth what I ask.'], t.fluency ?? 0, rand);
  const asks = give.map(({ item: i, count }, k) => {
    const at = yours[i] ?? `your spare ${ITEMS[i].name.toLowerCase()}`;
    const what = count === 1 && !yours[i] ? `at ${at}` : `at ${at}, and ${showing(count, his)}`;
    return k === 0 ? `points ${what}` : `then ${what}`;
  });
  const lines = [`${He} lays a hand on ${called}, ${asks.join(', ')}: “${said}”`];
  if (!youHave) lines.push(`${ITEMS[item].name}: ${ITEMS[item].note}`);
  lines.push('Click it again to make the trade.');
  return { lines };
}

// So many of a thing, in words: "a pelt", "three pieces of raw meat", "your spare fur hat".
export function some(item: Item, n: number): string {
  if (item === 'pelts') return n === 1 ? 'a pelt' : `${number(n)} pelts`;
  if (item === 'cartridges') return `${number(n)} cartridges`;
  const name = ITEMS[item].name.toLowerCase();
  if (item === 'fish' || item === 'cookedFish' || item === 'smokedFish') return `${n === 1 ? 'a' : number(n)} ${name}`;
  if (item === 'goods') return `${n === 1 ? 'a piece' : `${number(n)} pieces`} of your trade goods`;
  if (item === 'meat' || item === 'cooked' || item === 'smoked') return n === 1 ? `a piece of ${name}` : `${number(n)} pieces of ${name}`;
  return n === 1 ? `your spare ${name}` : `${number(n)} spare ${name}s`;
}
export const listed = (parts: string[]) => parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;

// Once the trade's made: what went from your pack, and what came into it.
export function traded(t: Trader, called: string, item: Item, count: number, give: Part[]): string[] {
  const He = t.woman ? 'She' : 'He', name = ITEMS[item].name.toLowerCase();
  const got = called.toLowerCase().includes(name) ? called : `${called} (${some(item, count)})`;
  return [`You hand over ${listed(give.map(p => some(p.item, p.count)))}. ${He} nods, and you put ${got} in your pack.`];
}

// The label on a lot as you look at it: what it is, and under that what the
// trader would take for it, just as they'd ask, or if you haven't enough, what
// it comes to in pelts. Without a markup they aren't dealing, so there's no price.
export function priceTag(called: string, item: Item, count: number, spare: (item: Item) => number, markup: number | null): string {
  const bare = called.replace(/^(an?|the) /, ''), name = bare.charAt(0).toUpperCase() + bare.slice(1);
  const what = count === 1 || bare.includes(ITEMS[item].name.toLowerCase()) ? name : `${name} (${some(item, count)})`;
  if (markup === null) return what;
  const give = payment(item, count, spare, markup);
  if (give) return `${what}\nCosts ${listed(give.map(p => some(p.item, p.count)))}`;
  return `${what}\nCosts ${some('pelts', Math.ceil(asking(item, count, markup) - 1e-9))}, or their worth: more than you have`;
}

// When you've nothing they'd take enough of.
export function refusal(t: Trader, called: string, rand: () => number): { lines: string[] } {
  const [He, his] = t.woman ? ['She', 'her'] : ['He', 'his'];
  const said = saying(t.nation, ['No. That is not enough.', 'You have nothing I want.', 'For that? No.'], t.fluency ?? 0, rand);
  return { lines: [`${He} looks at ${called}, then over what you carry, and shakes ${his} head: “${said}”`] };
}
