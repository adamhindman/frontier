// How a nation's regard for you (relations.ts) is won and lost, and what it
// changes: what its traders ask, whether a chief will deal with you, and
// whether you're welcome to eat and sleep among them. There's no meter: it
// shows in prices, and in how you're treated. No DOM or Three.js.

import { MILES_PER_TILE } from '../playerStats';
import { COMPASS, bearingOf, pointOf } from '../ruins';
import { NATIONS, type NationId } from './peoples';
import { saying } from './tongues';
import { MARKUP, listed, paying, some, type Part } from './trade';
import type { Item } from './inventory';

// What things do to a nation's regard, from -1 to 1.
export const OFFENCE = {
  gunfire: -0.01,   // a shot within earshot of one of their villages or homesteads
  nearMiss: -0.15,  // one that passes close by one of them
  wounding: -0.5,   // one that hits someone
};
export const EARSHOT = 300;   // metres from a settlement's edge within which a shot counts against you
export const NEAR_MISS = 1.5; // metres from someone a ball must pass within to frighten them
export const GIFT_WORTH = 2;  // in pelts (trade.ts `WORTH`)
export const GIFT_REGARD = 0.1; // the first gift to a village's chief; each after it there counts half the last
export const ELDER_GIFT = 0.5;  // what a gift to a homestead's elder counts for, of one to a chief, as homesteads are many
export const GOODS_GIFT = 2;    // how many times more regard a piece of trade goods wins than anything else you'd give
export const SHUNNED = -0.4;  // below this, traders won't deal with you

// What a trader asks, over what a thing is worth: `MARKUP` to a stranger, down to a fifth less to a friend, and up to three fifths more to an enemy.
export function markup(regard: number): number {
  return MARKUP * (1 - (regard >= 0 ? 0.2 : 0.6) * regard);
}

// The regard a gift to a village's chief (or with `elder`, a homestead's) wins, when `before` gifts have been given there already.
// `goods` if it was trade goods.
export const giftRegard = (before: number, elder = false, goods = false) => GIFT_REGARD * (elder ? ELDER_GIFT : 1) * (goods ? GOODS_GIFT : 1) / 2 ** before;

// What you'd give as a gift from what you can spare, or null if you've nothing worth giving: a piece of trade goods, if you have any.
export const gift = (spare: (item: Item) => number): Part[] | null => spare('goods') > 0 ? [{ item: 'goods', count: 1 }] : paying(GIFT_WORTH, spare);

// Whether you're a guest in a village or homestead: you've given its chief or elder a gift, and its people don't distrust you (`standing`).
export const isGuest = (gifted: boolean, regard: number) => gifted && regard >= GUESTS - 1e-9;
const GUESTS = -0.1; // the least regard at which you're taken in: 'A stranger'

// ── Standing ─────────────────────────────────────────────────────────────────

// How a nation's regard is named, from best to worst, and what it means for you. Each is from `least` up.
export const STANDINGS = [
  { name: 'Honoured', least: 0.7, means: 'They treat you as one of their own, and their traders ask only what things are worth.' },
  { name: 'Trusted', least: 0.35, means: 'They’re glad to see you, and their traders ask a little less of you.' },
  { name: 'Welcome', least: 0.1, means: 'They’re friendly enough.' },
  { name: 'A stranger', least: -0.1, means: 'They don’t know what to make of you yet.' },
  { name: 'Distrusted', least: SHUNNED, means: 'They’re wary of you, their traders ask more of you, and nobody will take you in.' },
  { name: 'Shunned', least: -0.7, means: 'Their traders won’t deal with you, and nobody will take you in.' },
  { name: 'Hated', least: -Infinity, means: 'Their traders won’t deal with you, and nobody will take you in.' },
] as const;
export type Standing = typeof STANDINGS[number]['name'];

export const standing = (regard: number) => STANDINGS.find(s => regard >= s.least - 1e-9)!;

// How people take it when you walk into one of their villages.
const RECEIVED: Record<Standing, string[]> = {
  Honoured: ['Children run out to meet you, and people call to you from their doorways.', 'People leave what they’re doing to come and clasp your hands.'],
  Trusted: ['People look up and raise a hand to you as you come in.', 'Someone calls out at the sight of you, and others smile and wave.'],
  Welcome: ['A few people nod to you as you come in.', 'People glance up from their work, and one or two smile.'],
  'A stranger': ['People stop what they’re doing and watch you come.', 'Talk falls quiet, and people turn to look at you.'],
  Distrusted: ['Talk dies away as you come in. A woman calls her children indoors.', 'People watch you warily, and nobody comes near.'],
  Shunned: ['People turn their backs as you pass. Someone spits in the dirt.', 'Doors are shut as you come in, and nobody will meet your eye.'],
  Hated: ['Men come out with clubs and stand watching you, and nobody goes about their work.', 'A child throws a stone at you, and nobody stops it.'],
};

// What you're told on walking into a village of `nation`'s: how you're received, and where you stand with them.
export function arrival(nationName: string, regard: number, rand: () => number): string[] {
  const s = standing(regard);
  return [pick(RECEIVED[s.name], rand), `Your standing with the ${nationName}: ${s.name}. ${s.means}`];
}

// ── What people do ───────────────────────────────────────────────────────────

// `fluency` is how much of their tongue you know (tongues.ts).
export interface Someone { nation: NationId; woman: boolean; fluency?: number }
export interface Done { lines: string[] }

const pronouns = (p: Someone) => p.woman ? { He: 'She', he: 'she', his: 'her', him: 'her' } : { He: 'He', he: 'he', his: 'his', him: 'him' };
const pick = <T>(list: T[], rand: () => number) => list[Math.floor(rand() * list.length)];
// One of `lines`, said by `p` (or someone of their people), as you hear it.
const says = (p: Someone, lines: string[], rand: () => number) => saying(p.nation, lines, p.fluency ?? 0, rand);

// A chief you haven't given a gift to won't speak to you; those near make it plain what's wanted.
export function aloof(chief: Someone, rand: () => number): Done {
  const { He, his, him } = pronouns(chief);
  const said = says(chief, ['A gift first.', 'Give something to the chief.', 'You come with nothing? Give a gift.', 'The chief waits. Where is your gift?'], rand);
  const line = pick([
    `${He} looks past you as though you weren’t there. A man at ${his} side glances at your pack, then at ${him}, and says, “${said}”`,
    `${He} doesn’t answer. Someone nearby nudges you, nods at your pack and then at ${him}: “${said}”`,
    `${He} raises a hand, not in greeting, and waits. A woman nearby mimes holding something out to ${him}: “${said}”`,
  ], rand);
  return { lines: [line, 'G offers the chief a gift.'] };
}

// The chief (or a homestead's elder) takes your gift. `before` is how many you've given here already; `shunned`, if they think ill of you.
export function presented(chief: Someone, give: Part[], before: number, shunned: boolean, rand: () => number): Done {
  const { He, his, him } = pronouns(chief), what = listed(give.map(p => some(p.item, p.count)));
  const them = give.length === 1 && give[0].count === 1 ? 'it' : 'them';
  if (shunned) return { lines: [`You hold out ${what}. ${He} has ${them} taken from you without a word or a look.`] };
  const line = before === 0
    ? `You hold out ${what}. ${He} takes ${them}, turns ${them} over in ${his} hands, and nods: “${says(chief, ['This is a fine gift. You are welcome among us.', 'Good. Now we can talk, you and I.', 'You know our ways, stranger. Sit, and be welcome.'], rand)}”`
    : pick([`You hold out ${what}. ${He} takes ${them} with a smile: “{say}”`, `You hold out ${what}. ${He} passes ${them} to someone behind ${him}, and touches your shoulder: “{say}”`], rand)
      .replace('{say}', () => says(chief, ['You are kind, friend.', 'Again you honour us.', 'Our friend does not forget us.'], rand));
  return { lines: [line] };
}

// Someone sees you're hungry, and feeds you.
export function fed(host: Someone, rand: () => number): Done {
  const { He, his } = pronouns(host), said = says(host, ['Eat, eat. You are too thin.', 'Eat. Nobody goes hungry here.', 'Good? There is more.', 'Eat it all, friend.'], rand);
  const line = pick([
    `${He} looks you over, presses a hand to ${his} own stomach, and fetches you a bowl of stew and a flat loaf. ${He} watches you eat every bite: “${said}”`,
    `${He} takes you by the arm, sits you down, and brings you smoked meat and a cup of something sour: “${said}”`,
    `${He} calls to someone, and soon you’re handed a bowl of porridge with fat in it, which you eat standing: “${said}”`,
  ], rand);
  return { lines: [line] };
}

// At nightfall the chief (or a homestead's elder) offers you a place to sleep.
export function bedOffered(chief: Someone, rand: () => number): Done {
  const { He, his } = pronouns(chief), said = says(chief, ['Night is coming. Sleep here with us tonight.', 'Stay. It is cold out there in the dark.', 'You will sleep here tonight, friend.'], rand);
  const line = pick([
    `${He} glances at the darkening sky, lays ${his} cheek on ${his} folded hands, and points at you: “${said}”`,
    `${He} mimes pulling a blanket up to ${his} chin, then sweeps a hand about the place: “${said}”`,
  ], rand);
  return { lines: [line, `Click ${pronouns(chief).him} again to stay the night.`] };
}

// ── The way to a village ─────────────────────────────────────────────────────

// A homestead's elder who's had a gift from you, if their people think well of
// you, tells you the way to the nearest village of their own (or, if there's
// none they know of, of anyone's): in words, of
// which you may follow little, and by pointing and counting days on their fingers.
export const MILES_PER_DAY = 4;
export const KNOWN_DAYS = 5; // the furthest an elder knows of a village, in days

// How an elder puts `tiles`: half a day, or so many whole days, or null if it's past what they know.
export function daysOff(tiles: number): number | null {
  const days = tiles * MILES_PER_TILE / MILES_PER_DAY;
  if (days >= KNOWN_DAYS + 0.5) return null;
  return days < 0.75 ? 0.5 : Math.round(days);
}

// Whether an elder will tell you the way: you've given them a gift, and their people think well of you.
export const tellsTheWay = (gifted: boolean, regard: number) => gifted && regard > 0;

const COUNT = ['', 'One', 'Two', 'Three', 'Four', 'Five'];
const FINGERS = ['', 'one finger', 'two fingers', 'three fingers', 'four fingers', 'all five fingers of one hand'];

// The way from a homestead to the nearest village, `dx` and `dy` tiles off, of `nation` (the elder's own, if not given), or none in reach.
export function theWay(elder: Someone, to: { dx: number; dy: number; nation?: NationId } | null, rand: () => number): Done {
  const { He, he, his } = pronouns(elder), { name } = NATIONS[to?.nation ?? elder.nation];
  const days = to && daysOff(Math.hypot(to.dx, to.dy));
  if (!to || days === null) {
    const said = says(elder, ['There are no more of us near here.', 'Our people are far from here. Many days.'], rand);
    return { lines: [`${He} shakes ${his} head slowly, and waves a hand at the far country all round: “${said}”`] };
  }
  const way = COMPASS[pointOf(bearingOf(to.dx, to.dy))];
  const spoken = `${days === 0.5 ? 'Half a day' : `${COUNT[days]} day${days > 1 ? 's' : ''}`} ${way} of here. Many ${name} live there.`;
  const count = days === 0.5 ? 'one finger, bent halfway down' : FINGERS[days];
  const many = pick([`sweeps ${his} hand wide, as if over a great crowd of ${name}`, `opens and closes both hands again and again, as if counting more ${name} than ${he} could`], rand);
  return { lines: [`${He} points ${way}, holds up ${count}, then ${many}: “${says(elder, [spoken], rand)}”`] };
}

// The trader won't deal with someone their people think ill of.
export function shunning(t: Someone, rand: () => number): Done {
  const { He, his } = pronouns(t), said = says(t, ['No. Not to you.', 'Nothing here for you.', 'I do not trade with you.'], rand);
  return { lines: [`${He} spreads ${his} hands over the goods and shakes ${his} head at you: “${said}”`] };
}

// Someone you've shot.
export function struck(p: Someone): string[] {
  const { He, his } = pronouns(p);
  return [`${He} cries out and falls, clutching ${his} side. Everywhere, people stop and stare at you.`];
}

// Someone a ball has only just missed.
export function missed(p: Someone, rand: () => number): Done {
  const { He } = pronouns(p), said = says(p, ['Stop! Do you want to kill us?', 'Fool! Put that down!', 'Are you mad? There are children here!', 'Not here! Never here!'], rand);
  return { lines: [`The ball cracks past. ${He} ducks, and shouts at you: “${said}”`] };
}

// Someone you've shot, if you speak to them.
export function shrinks(p: Someone): string[] {
  const { He, his } = pronouns(p);
  return [`${He} clutches ${his} wound and turns ${his} face from you.`];
}
