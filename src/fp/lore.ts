// What grown people tell you of themselves, for talk.ts: their history and
// gods, what they make of the other nations, odd things they've seen, and the
// day's small complaints. The words were chosen line by line with the user:
// don't reword them without asking. They're each nation's own view, never the
// plain truth: nations contradict each other (the Hargan are the empire's heirs
// to themselves, and invaders, bandits and marauders to others, above all the
// Oranti), and nothing in the game should settle who's right. None knows how
// long ago the empire fell, either. Each nation has many villages, so a line must be
// true in any of them, and in a homestead. No DOM or Three.js.

import type { NationId } from './peoples';

/** `by` is who says it, if not everyone would. */
export interface Tale { line: string; by?: 'man' | 'woman' }

const HARGAN: (string | Tale)[] = [
  // The empire, as they tell it. The Oranti blame them for its end; they think of themselves as its heirs.
  'The Oranti lie and say we are the empire’s killers. The empire died of hunger, and we fed the survivors.',
  'My great-grandmother’s great-grandmother was born in a city of the empire. She said they fought with wolves over who would sleep in the ruins.',
  'Some of the city people came to us willingly, and some we took. Their children all grew up in the same carts.',
  'When the empire was strong, its soldiers drove us out to the edges, where the grass is poor. Now we go where we like.',
  'Yes, we raided them. They burned our camps, too. The Oranti leave that out when they tell it.',
  'Before the empire built its roads, this was all one pasture. From the hills to the edge of the sea, all one pasture of tall green grass.',
  'The empire paid the Hargan to guard its roads from bandits. When they stopped paying, we stopped guarding.',

  // The other nations.
  'Have you met an Oranti man? They stand in the mud of their goat pens and tell you their blood is the blood of the Emperor himself.',
  'The Oranti took their name from the Aurantines. Anyone can take a name.',
  'The Oranti killed my uncle and took three of his mares.',
  'I met a Brennoi at the edge of the trees once. He talked for an hour about an oak. I gave him some mare’s milk and he went home.',
  'A Brennoi came here last summer to trade honey. He sat under a cart all day because he did not like being away from the trees.',
  'The Brennoi ring a bell at night for soldiers who got lost on the way home from the war. They have been ringing it since their tallest tree was a seed.',
  'The Lethmari are honest traders. They give us smoked eel and glass beads for our felt.',
  'My sister married a Lethmari man and lives in a house on the water. She says the floor moves when the wind blows.',

  // The Hunter, whose herd is the storm, and Yosk, once his groom.
  'When it thunders we blow the horn, so that the Hunter knows we are down here and leads his herd around us.',
  'There is a plain above this one, where the grass is as high as your saddle and the rivers never freeze. The dead ride there with the Hunter, happy and free forever.',
  'The Hunter brings the first storm of spring. We do not move the camp until it has passed over us.',
  'Yosk was the Hunter’s groom until he stole a colt from the herd. Now he has to walk everywhere.',
  'If your horse is gone in the morning and the rope is still tied, that was Yosk.',

  // Seen while traveling. The ribs are one of the rare sights (wonders.ts); the walker may be Yosk, which nobody says.
  'I saw ribs standing up out of the grass, tall as trees. This is the house of Yosk, who steals horses while travelers sleep.',
  'My brother and I followed a man along the old road for most of a day. We were riding and he was walking, and we never caught up with him.',

  // Everyday life.
  'When my brother quarrelled with his wife, she moved the house so that he couldn’t find it.',
  'The wheel on my cart has been squeaking since spring. I have put fat on it twice.',
  'We made felt all day yesterday, and my arms hurt.',
  'The meat was tough last night. We cooked it too fast.',
  'I like mare’s milk best when it is a day old and a little sour.',
  'There is too much onion in the pot again.',
  { line: 'My wife hums when she sews. It is always the same song.', by: 'man' },
  { line: 'My husband never closes the curtain behind him, and the flies get in.', by: 'woman' },
  'All my sons are taller than me now.',
  'The wind blew for five days last week, and there is still dust in the blankets.',
  'Felt takes a long time to dry when the air is damp.',
  'My knee hurts when I ride, and it hurts more when I walk.',
  'I have a sore tooth, so I am chewing on the other side.',
  'I slept on my arm, and two of my fingers are still numb.',
  'My neighbor sold his brother’s saddle, and his brother has been looking for it since this morning.',
  'I fell off my horse in front of everybody, so I have to pretend that my back does not hurt.',
  'My mother has a cure for fever, and you have to be very sick before you will agree to drink it.',
  { line: 'My wife beat me in a race the day we met, and she still tells people about it.', by: 'man' },
  'We had packed up the whole house before anyone noticed that my uncle was still asleep in it.',
  'My brother traded a good saddle for a map, and none of us can read it.',
  'I am going to give my daughter the next foal, but she does not know it yet.',
  { line: 'I would like to camp by the sea next year, but my husband says the grass there is too salty for the horses.', by: 'woman' },
  'I wonder sometimes who slept on this spot before we did.',
  'I have had the same song in my head for three days, and I only know half of it.',

  // What they'd like to know of you.
  'Why do you walk everywhere? Did somebody steal your horse?',
];

const AURENNI: (string | Tale)[] = [
  // The flame, lit from city to city since the empire's founder. While one burns, so does the empire.
  'Ormandros carried a flame to light his way when he first came to this land. Every lamp we keep was lit from another, all the way back to his.',
  'When my mother’s people fled their city, they carried its flame in a lantern. They took turns staying awake to watch it.',

  // The empire, which to them is what they are, and what they can still work of it.
  'The old books say Aurantine and we say Oranti. It is the same word.',
  'People will tell you the empire fell. It did not. It is poor now, and it will be great again.',
  'My father kept an old water pipe running for thirty years. He did not know where the water came from, only how to clean it.',

  'We put away one jar of oil in every ten for the children. My father did the same for us.',
  'My daughter is learning to read from the old tombs. She knows all the names now.',
  'The chiefs of the two nearest villages both say they are the Emperor’s heir, and they will not speak to each other.',
  'When the empire is strong again, they will mend the road past here, and there will be carts on it day and night.',

  // What has lasted, and the customs they still keep. Nicaphon Thrayle, who measured the continent, has a statue in the City (cityInscriptions.ts).
  'There is a stone face in the wall of our house. The children say good night to it.',
  'The old stairs are worn down in the middle. It’s good knowing my feet find the same stone where Nicaphon Thrayle himself once stepped.',
  'My house was a judge’s house. We keep the goats in the room where he heard his cases.',
  'When my son was born, we dug up a cup with a man’s name on it, so we gave the boy the name.',
  'On the longest night we say the names of all the emperors, from the beginning of the empire.',
  'We still set aside the Emperor’s tax every autumn. Nobody has come for it since my grandfather’s day, so we eat it in the spring.',
  'We still measure cloth by the marks the old merchants cut in the wall.',
  'When we mend a wall, we put every stone back where it came from, if we can find the place.',

  // The City, which they think cursed. It's a legend: nothing says what really happened there.
  'Do not go into the City. Devils climbed over its walls one night and killed everyone they found, and they live there still.',
  'My grandfather said that when he was a boy, he snuck into the City and saw the lights of the ancients flicker at night!',

  // The other nations.
  'The Hargan took our silver to guard the roads, and then they robbed everyone who used them.',
  'Some Brennoi moved into the old baths across the valley. We told them to leave, and in the end we had to carry out their beds.',
  'A Hargan tried to sell me my own goat last spring.',
  'My grandmother hid in a cistern for two days while the Hargan emptied the storehouse.',
  'Some of the Hargan kept their oath to the Emperor and died defending our walls. We do not speak badly of those.',
  'The Brennoi left the empire to build a city of their own, and then they left that too.',
  'A Brennoi will tell you he wants nothing to do with the empire, yet he’d trade his own daughter for a hatchet of steel.',
  'The Lethmari are citizens of the empire, though they have forgotten it. They carry our oil down the river and we pay them, as we always have.',
  'The Lethmari always come on the same day of the month, and they always stay for supper.',
  'My uncle had a Lethmari friend, a trader in dried eels. They fought like brothers. When uncle died, the boatman said he held a vigil for him like he was a Lethmari man.',

  // Their gods, who are many and petty: Teval, of wine; Maerona, of the weather; Luvessa, of springs; Dorvan, of walls and buildings.
  'We poured the first cup of the new wine to Teval and not to his sister Maerona. The next morning she sent hail onto the vines.',
  'Luvessa dried up the spring on the hill because a girl sang better there than she did.',
  'Dorvan holds up the walls, but he wants to be thanked for it. My uncle forgot, and the roof came down on his goats.',

  // Seen while traveling.
  'I saw a bronze hand lying in a field once, as big as a cart. I looked for the rest of the statue and never found it.',
  'There is a stretch of the old road where the goats will not walk. We have to take them around by the river.',

  // Everyday life.
  'The goats got into the beans again. Somebody did not tie the gate.',
  'My back hurts from carrying stones. The wall is only as high as my knee.',
  'The thatch leaks in the corner where we sleep, so we moved the bed.',
  'I put too much salt in the cheese, and now everyone is thirsty.',
  'My mother-in-law says I press the olives too hard. She says it every year.',
  'The wind comes in between the old stones, no matter how much mud we put there.',
  'I dreamed the old baths were full of hot water, but it was too hot for me to sit in, so I woke up.',
  'Our cat sleeps beside the lamp because it is warm there.',
  'My cousin is building a second room onto his house, and he will not say who it is for.',
  'I found a key in the garden. I have tried it in every door I know of.',
  'Somebody has been drinking the wine we leave out for Teval, and my uncle says it is Teval.',
  'We had no rain all summer, and then my aunt insulted Maerona and it rained for a week.',
  'In hot weather we all end up sitting in the old cellar, and nobody gets any work done.',
  'My father has gout, and he is a little proud of it, because so many of the emperors did.',
  'The old books have a cure for headaches, but nobody knows what half the names of the plants are.',
  'My cousin spent all spring digging for treasure, and now we have somewhere to store the onions.',
  'My eyes are getting bad, so I want to teach my grandson to read this winter.',

  // What they'd like to know of you, taking it that the empire goes on everywhere else, though they know it doesn't here.
  'Who is the emperor where you come from?',
  'How many cities does the empire have now, on your side of the sea?',
  'Does anyone in your part of the empire know that we are still here?',
  'When you go home, will you tell the Emperor that we kept the lamp lit?',
];

const BRENNOI: (string | Tale)[] = [
  // Where they come from: a faction that left the empire and built a second capital, whose army and the first's walked away together.
  'The night before the battle, both armies hung their weapons in the trees and walked into the forest together.',
  'My grandmother set out a bowl of soup every night for anyone still on the way home from the war.',

  // Their gods: Duthen, who's antlered, and the sisters in every spring, who are given things to sway them.
  'Duthen drops his antlers at midwinter, and he is only a man until they grow back.',
  'I dropped my best knife into the spring, so that the three sisters who live there would let the baby come easily.',
  'On the first night of winter the dead are allowed home until morning, so we move the furniture back to where they remember it.',
  'You must ask an oak three times before you cut it, and wait a day after each.',

  // How a village that has outgrown itself splits, as an oak drops acorns, and goes where the gods guide it.
  'When a village gets too big, we let a hind loose and build the new one wherever she lies down. Last time she lay down in the middle of an Oranti vineyard, and we have had trouble with them ever since.',
  'My sister left with the new village last year, and took an acorn from our oak to plant there.',
  'There were so many of us one winter that we had to sleep in turns.',

  // What lives in the forest, by the sounds it makes at night. Nothing says what they really are.
  'My uncle followed the Wethern into the trees because he liked their singing, and he was gone for three days.',
  'The Wethern like to carry a little light like ours and walk away from you with it.',
  'If you smell wet fur and onions, stand behind a tree until the Grull has gone by.',
  'When you hear a baby crying out past the thicket, it is a Dreel, and you must not go and look for it.',
  'Never count the trees around your house, because a Gant will stand among them and wait for you to get the number wrong.',
  'There were handprints in the mud by the stream this morning, all of them left hands, so there is a Stobb about.',
  'The fortune teller told my sister she would marry a man with a red beard, so she has turned down two good men with black ones.',

  // Plays, poems and the Great Gathering, where those of a region meet to trade, marry and swap them.
  'In our play this year, my brother has to climb out of his neighbor’s wife’s window with no trousers on.',
  'I cried again at the end of The Miller’s Three Weddings, even though we all know the goose comes back.',
  'My sister is playing the widow in The Ram and the Ladder this year, so you can imagine how her husband feels about the second act.',
  'I want to play the miller next year, but they always give me the goose.',
  'We won the autumn contest with a poem about a goat.',
  'My parents met at the Great Gathering, when my mother’s father came to trade honey.',

  // The other nations.
  'The Oranti threw us out of a ruin that was mostly trees.',
  'An Oranti man once spent a whole evening explaining to my father what a door was.',
  'On the longest night, if the wind is right, we can hear the Oranti reciting all the names of their ancestors.',
  'The Hargan who come to trade will not walk under the trees, so we carry everything out to them.',
  'My aunt married a Hargan and gets seasick in her own house.',
  'The Lethmari want our straightest trees for their boats, so we tell them those ones are haunted.',
  'We fought with the Lethmari over a stretch of riverbank when I was young. Those were bad times.',

  // Village life.
  'We all decide things together, which is why we still have not chosen where to dig the new well.',
  'Everyone takes a turn scrubbing the big pot, and my neighbor’s back always hurts when it is his.',
  'The dyer’s daughter and the beekeeper’s son think nobody knows about them.',

  // A hint, and true: right under a tree in leaf you dry out, though not in a blizzard (KEEPS_DRY in playerStats.ts).
  'If the rain catches you, stand close in under a tree with its leaves on, and you will be dry by the time it stops.',

  // Everyday life.
  'I have a splinter in my thumb that I cannot get out.',
  'The turf on our roof needs cutting, but the deer will only eat the low side.',
  'The honey is dark this year because the lindens did not flower.',
  { line: 'My husband smells of charcoal all year round.', by: 'woman' },
  'The bark comes off easily in spring, so that is when we do it.',
  'My cousin courted the wrong twin for a whole summer because nobody wanted to be the one to tell him.',
  'The mushrooms all came up at once this year, and we are sick of eating them.',
  'My brother and my neighbor’s sister came home yesterday with nettle stings in all the same places.',
  { line: 'When the wind is strong the acorns hit our roof all night, and my husband keeps getting up to see who is knocking.', by: 'woman' },
  'Last winter the snow came off the roof onto my father just as he was telling us it was safe to go out.',
  'I sneezed seven times this morning, so I am not allowed near the bees until tomorrow.',
  { line: 'I made up a poem for a girl and her grandmother thought it was for her, so now I have supper there every night.', by: 'man' },
  'We had to get married twice, because the first time a crow landed on the table.',
  'My uncle spent half the night up a tree hiding from a bear, and it was my aunt in her fur cape.',
  'My son wants to make bells when he grows up, so he has been hitting everything in the house to hear what it sounds like.',
  'I have been wondering all day who first thought of eating a mushroom.',

  // What they'd like to know of you. The singing would be the Wethern's.
  'Did you hear anyone singing on your way here?',
  'Do you know any stories that we would not have heard?',
];

const LETHMARI: (string | Tale)[] = [
  // Where they come from, as they'd mention it. The Selmari are those of them who, in legend, left across the sea; whether the player's people are theirs, nothing says.
  'Some of our people went out over the sea and never came back. Have you met any Selmari, where you come from?',
  'My grandmother had a box of the Emperor’s coins, and we used them to weigh down the nets.',
  'My uncle tore his net on the roof of an old customs house.',
  'An Oranti man showed me a bill from the empire for a lost load of oil. I asked him did he expect me to pay for it?',

  // The river, which they worship, and which they drift down for years and then must haul back up.
  'These are floating years, but my father says to keep my arms strong for the hauling years.',
  'I told my father I had made a bad trade, and he said what he always says, that the current runs downstream.',
  'We let the first salmon of the year go by before we put the nets out.',
  'The river gave us eels, clay, reeds and a drowned cow this week.',
  'Whatever falls in the water belongs to it. Maybe the river will return it to you someday.',
  'Every child learns the upstream songs, but we make up the downstream ones as we go.',
  'Moving our village upstream always feels like the salmon returning to where it was born.',
  'My father wants to be buried at the top of the river, and he has started to apologize to us for how far it is.',

  // Slack Water, when those of many rivers meet on a lake or sea they all run into.
  'At Slack Water the elders lay all the beads side by side and argue about what happened.',
  'My sister went home from Slack Water on the wrong raft, and we did not see her until the next year.',
  'If a man owes you something, wait for Slack Water, because everybody comes.',

  // The beads, which are their history, in patterns only elders can read.
  'My daughter’s bead is the small green one, next to the year of the flood.',
  'One of our bead strings tells the way to a lake that nobody living has seen.',
  'My grandmother says she can read the beads, but she tells it differently every time.',

  // The other nations.
  'The Oranti keep inviting us to come and live on land, and they have already decided who will do the work.',
  'An Oranti chief offered us a field, and my uncle asked him how deep it was.',
  'We fought the Hargan the summer my brother was born, and now he is married to one of them.',
  'We made a bridge of boats for the Hargan to ride across, and they proposed to pay us in horses!',
  { line: 'A Hargan trader found my wife for me, on a river I had never heard of.', by: 'man' },
  'I got two bales of felt for one basket of eels yesterday from a half-asleep trader of the Hargan.',
  'The Brennoi say we took a deer that belonged to them, but we were gone before they could show us which one.',

  // Everyday life.
  'If a man is rude to me, I sell him the eels from the bottom of the barrel.',
  { line: 'When I was a boy, my feet were almost never dry.', by: 'man' },
  'We lost a good ladle through the floorboards this morning.',
  'My youngest fell in four times before breakfast.',
  'The ducks have started sleeping in my boat.',
  'There is a leak in our roof directly over my bed and nowhere else.',
  'I carried a full barrel of pitch up the bank by myself yesterday, and nobody was there to see it.',
  'My neighbor says he is only visiting his cousin upriver, but he took his good hat.',
  'The fog was so thick last week that my brother tied up at the wrong house and sat down to supper.',
  'When the wind gets up, the whole house creaks and nobody sleeps.',
  'I have had a cough for a month, and my aunt keeps making me drink something with bark in it.',
  { line: 'My husband was so nervous when he asked me to marry him that he fell in the river.', by: 'woman' },
  'We have one boat with a hole in it and one boat with a goat in it, and we need to be across by tomorrow.',
  'My cousin married a man who cannot swim, cannot row and is afraid of ducks.',
  { line: 'My wife wants to paint the door yellow, and I have run out of reasons not to.', by: 'man' },
  'I wonder sometimes whether the fish can hear us walking about.',
  'I have been trying to remember my grandfather’s face, and all I can remember is his hat.',

  // What they'd like to know of you.
  'Is it true that where you come from, people live their whole lives in one house?',
  'How big was the boat you came in, and who did the rowing?',
];

const tales = (lines: (string | Tale)[]): Tale[] => lines.map(t => typeof t === 'string' ? { line: t } : t);

export const LORE: Record<NationId, Tale[]> = { hargan: tales(HARGAN), aurenni: tales(AURENNI), brennoi: tales(BRENNOI), lethmari: tales(LETHMARI) };

/**
 * One this person would tell that isn't in `heard`, which it's then added to.
 * Once you've heard all they could tell you, those start again.
 */
export function tale(nation: NationId, woman: boolean, heard: Set<string>, rand: () => number): string {
  const theirs = LORE[nation].filter(t => !t.by || t.by === (woman ? 'woman' : 'man')).map(t => t.line);
  let fresh = theirs.filter(l => !heard.has(l));
  if (!fresh.length) {
    for (const l of theirs) heard.delete(l);
    fresh = theirs;
  }
  const line = fresh[Math.floor(rand() * fresh.length)];
  heard.add(line);
  return line;
}
