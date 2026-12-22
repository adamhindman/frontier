// How a nation's regard for you (relations.ts) is won and lost, and what it
// changes: what its traders ask, whether a chief will deal with you, and
// whether you're welcome to eat and sleep among them. There's no meter: it
// shows in prices, and in how you're treated. No DOM or Three.js.

import type { NationId } from './peoples';
import { saying } from './tongues';
import { listed, paying, some, type Part } from './trade';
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
export const SHUNNED = -0.4;  // below this, traders won't deal with you

// What a trader asks, over what a thing is worth: 1.25 to a stranger, less to a friend, up to twice to an enemy.
export function markup(regard: number): number {
  return regard >= 0 ? 1.25 - 0.25 * regard : 1.25 - 0.75 * regard;
}

// The regard a gift to a village's chief wins, when `before` gifts have been given there already.
export const giftRegard = (before: number) => GIFT_REGARD / 2 ** before;

// What you'd give as a gift from what you can spare, or null if you've nothing worth giving.
export const gift = (spare: (item: Item) => number): Part[] | null => paying(GIFT_WORTH, spare);

// Whether you're a guest in a village: you've given its chief a gift, and its people don't distrust you (`standing`).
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

// The chief takes your gift. `before` is how many you've given here already; `shunned`, if they think ill of you.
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

// At nightfall the chief offers you a place to sleep.
export function bedOffered(chief: Someone, rand: () => number): Done {
  const { He, his } = pronouns(chief), said = says(chief, ['Night is coming. Sleep here with us tonight.', 'Stay. It is cold out there in the dark.', 'You will sleep here tonight, friend.'], rand);
  const line = pick([
    `${He} glances at the darkening sky, lays ${his} cheek on ${his} folded hands, and points at you: “${said}”`,
    `${He} mimes pulling a blanket up to ${his} chin, then sweeps a hand about the village: “${said}”`,
  ], rand);
  return { lines: [line, `Click ${pronouns(chief).him} again to stay the night.`] };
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
