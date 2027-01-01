// What someone in a village says when you speak to them, told in the box at
// the top of the screen: what they do, in prose, and what they say, in their
// own tongue (tongues.ts), of which you follow as much as you've learned. No
// DOM or Three.js.

import { tale } from './lore';
import { NATIONS, type NationId, type Role } from './peoples';
import { saying } from './tongues';

// `role` is what the village calls them (village.ts `Villager`), and `as` what
// they're there to do, if anything. `fluency` is how much of their tongue you know.
export interface Speaker { role: string; nation: NationId; woman: boolean; child: boolean; as?: Role; fluency?: number }

export interface Said { title: string; lines: string[] }

// What each does as they speak. {he} and {his} are filled in, and {say} with what they say.
const MANNER: Record<Role | 'child' | 'anyone', string[]> = {
  trader: ['{He} sweeps a hand over the goods laid out and says, “{say}”', '{He} holds up something from the goods for you to see: “{say}”', '{He} looks at your pack, then at you: “{say}”'],
  chief: ['{He} looks you up and down, then speaks at some length: “{say}”', '{He} raises a hand to you: “{say}”', '{He} speaks slowly, as if to someone hard of hearing: “{say}”'],
  elder: ['{He} looks up at you from under {his} brows: “{say}”', '{He} beckons you nearer, and peers at your face: “{say}”', '{He} pulls the shawl closer round {his} shoulders: “{say}”'],
  hunter: ['{He} glances up from the work: “{say}”', '{He} jerks {his} chin towards the far country and says, “{say}”', '{He} looks at your boots, and the dust on them: “{say}”'],
  keeper: ['{He} nods to you gravely: “{say}”', '{He} takes no notice of you at first, then says, “{say}”'],
  child: ['{He} stares at you, then giggles: “{say}”', '{He} hides {his} face, and whispers, “{say}”', '{He} points at your walking stick and shouts, “{say}”'],
  anyone: ['{He} stops what {he}’s doing: “{say}”', '{He} gives you a long look, and says, “{say}”', '{He} smiles and says, “{say}”', '{He} points at you, then at {his} own chest: “{say}”', '{He} calls to someone you can’t see: “{say}”'],
};

// What strangers say, by what they do.
const SAYS: Record<Role | 'child' | 'anyone', string[]> = {
  trader: ['Come, look. Good things here, stranger.', 'What do you have to trade?', 'Fine work, all of it. You will find nothing better this side of the river.', 'You want something? Show me what you carry.', 'Look all you like, but touch with care.'],
  chief: [
    'So you are the one who walks alone. We heard of you before you came. Speak, if you have something to say to us.',
    'Few come to us from the far country. You may sit at our fires, for now.',
    'I know what you look for, stranger. The old roads lead many to the dead stones, and few come back.',
    'Our people were here before the old stones fell, and we will be here when you are gone. Be careful with your fire stick.',
  ],
  elder: [
    'Not many come this way. Sit, if you like, but we have little.',
    'This is my house, and these are my people. What brings you to us?',
    'My knees are old, stranger, but my eyes are not. Mind how you walk here.',
    'You follow the old roads? My grandmother told of people like you.',
  ],
  hunter: ['Many deer to the north this year.', 'You walk too loud. The game hears you a long way off.', 'Where did you come from, with boots like those?', 'Wolves in the hills. Keep your fire high at night.', 'The river is too fast to cross below the falls.'],
  keeper: ['The light must not go out.', 'Mind the old stones, stranger.', 'Quiet. This is a holy place.', 'The old ones watch us still.'],
  child: ['Who are you?', 'Look, look!', 'Stranger!', 'Is that a stick?', 'Where are you going?', 'Mother, come and see!'],
  anyone: ['Good day to you.', 'Who are you, then?', 'A stranger! Come and see!', 'You are far from home.', 'Rain coming, I think.', 'Are you hungry?', 'Mind the dogs.', 'Where are you going?', 'Another one from the old roads.'],
};

// What those whose people like you, distrust you or can't abide you say instead.
const SAYS_TONED: Record<Exclude<Tone, 'neutral'>, { grown: string[]; child: string[] }> = {
  warm: {
    grown: ['Friend! Good to see you again.', 'Come, sit with us, friend. Eat something.', 'You are one of us here. Rest as long as you like.', 'Our friend from the far country!'],
    child: ['Friend! Friend! Come and see!', 'Look what I found!', 'Will you tell us where you have been?'],
  },
  wary: {
    grown: ['What do you want here?', 'Keep your hands where I can see them.', 'We have nothing for you.', 'Say what you want, and go.'],
    child: ['Mother!', 'Go away.', 'I am not to talk to you.'],
  },
  hostile: {
    grown: ['Go. You are not wanted here.', 'Leave, or we will make you.', 'We know what you did. Get out.', 'Not one more step.'],
    child: ['Go away! Go away!', 'Leave us alone!', 'We hate you!'],
  },
};

// How those whose people like you, distrust you or can't abide you greet you
// instead, whoever they are. Strangers get the manners above.
export type Tone = 'warm' | 'neutral' | 'wary' | 'hostile';
const TONED: Record<Exclude<Tone, 'neutral'>, { grown: string[]; child: string[] }> = {
  warm: {
    grown: ['{He} breaks into a smile and grips your arm: “{say}”', '{He} calls out to you before you’ve said a thing: “{say}”', '{He} lays a hand on {his} heart, then on your shoulder: “{say}”'],
    child: ['{He} runs up and tugs at your sleeve: “{say}”', '{He} grins and holds up something to show you: “{say}”'],
  },
  wary: {
    grown: ['{He} steps back from you, and answers shortly: “{say}”', '{He} looks you over without a smile: “{say}”', '{He} keeps {his} eyes on your rifle as {he} speaks: “{say}”'],
    child: ['{He} hides behind someone grown, and peers round at you: “{say}”', '{He} is pulled away from you by the arm before {he} can say more than “{say}”'],
  },
  hostile: {
    grown: ['{He} turns {his} back on you, and says over {his} shoulder, “{say}”', '{He} spits at your feet: “{say}”', '{He} squares up to you and points the way out of the village: “{say}”'],
    child: ['{He} runs from you, shouting, “{say}”', '{He} throws a handful of dirt at you: “{say}”'],
  },
};
export function toneOf(regard: number): Tone {
  return regard >= 0.35 ? 'warm' : regard >= -0.1 ? 'neutral' : regard >= -0.4 ? 'wary' : 'hostile';
}

// How often someone grown who has nothing against you tells you something of
// their people's (lore.ts) in place of a greeting: less if they have a part to play.
const TELLS = { anyone: 2 / 3, role: 1 / 3 };
// What they do as they tell it, which must suit a joke, a grudge or a sore tooth.
const TELLING: Partial<Record<Role, string[]>> & { anyone: string[] } = {
  anyone: ['{He} stops what {he}’s doing: “{say}”', '{He} gives you a long look, and says, “{say}”', '{He} nods to you: “{say}”', '{He} turns to you and says, “{say}”'],
  chief: MANNER.chief, elder: MANNER.elder,
};

// `regard` is how their people regard you (relations.ts), which sets their
// manner. `heard` is what you've been told of their lore, which this adds to.
export function greeting(s: Speaker, rand: () => number, regard = 0, heard = new Set<string>()): Said {
  const kind = s.as ?? (s.child ? 'child' : 'anyone'), tone = toneOf(regard), age = s.child ? 'child' : 'grown';
  const tells = !s.child && (tone === 'neutral' || tone === 'warm') && rand() < (s.as ? TELLS.role : TELLS.anyone);
  const told = tells ? tale(s.nation, s.woman, heard, rand) : null;
  const manners = told ? (s.as && TELLING[s.as]) || TELLING.anyone : tone === 'neutral' ? MANNER[kind] : TONED[tone][age];
  const manner = manners[Math.floor(rand() * manners.length)];
  const said = saying(s.nation, told ? [told] : tone === 'neutral' ? SAYS[kind] : SAYS_TONED[tone][age], s.fluency ?? 0, rand);
  const he = s.woman ? 'she' : 'he', his = s.woman ? 'her' : 'his';
  const line = manner.replace(/\{He\}/g, he[0].toUpperCase() + he.slice(1)).replace(/\{he\}/g, he).replace(/\{his\}/g, his)
    .replace('{say}', () => said);
  return { title: titleOf(s), lines: [line] };
}

// "A Hargan trader", "An Oranti lampkeeper", "A Brennoi woman".
export function titleOf(s: Speaker): string {
  const noun = s.as === 'keeper' ? s.role.replace(/^(the|a|an) /, '') : s.as ?? (s.child ? (s.woman ? 'girl' : 'boy') : s.woman ? 'woman' : 'man');
  const name = NATIONS[s.nation].name;
  return `${/^[AEIOU]/.test(name) ? 'An' : 'A'} ${name} ${noun}`;
}
