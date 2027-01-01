// The game, in first person. Its page is index.html.
//
// URL params, mostly for testing: seed, x, y (tiles), yaw, pitch (degrees),
// hour, weather (type and intensity, e.g. rain3), fly (metres up), mpt (metres
// per tile), vs (vertical scale), run (start unpaused, ignoring any save), near
// (a site or feature id such as ruins_0 or leg0_mark0: start beside it;
// near=city before the City's gate, or by something in it with near=city:doorway
// or any other of City.VIEWS (city.ts), and city.html shows it by itself; city2
// for the next city;
// ruins_0:1 in front of that ruins' carving 1, ruins_0:artifact by its artifact),
// away (metres), canoe (start carrying one) and ruin (a kind, such as town:
// every ruins built as that). near=road starts on a good stretch of the nearest
// old road, looking along it; near=road:0.1 where about a tenth of it is left.
// near=bridge, causeway or stones starts before the nearest of those on a road.
// near=village (or homestead, and either with :aurenni, hargan, lethmari or
// brennoi) starts `away` (30) metres outside the nearest one, facing it.
// near=trader (or trader:hargan and so on) does the same, then, once the
// village is built, stands you before its trader's blanket; near=chief before
// its chief, near=hunter before its hunter, and near=elder before the nearest
// homestead's elder. errand=wolves or carry has every chief send you on that
// errand, and errand=meat or fish every hunter (errands.ts). regard=0.5
// sets how every nation regards you, from -1 to 1, and fluency=0.5 how much of
// every tongue you know, from 0 to 1.
// day=16 starts that many days in (16 is early summer, for fireflies; 52 the
// depth of winter). snow=1 starts with snow lying, whatever the season, till
// you next rest; snow=0 without. leaves=turned, bare or green does the same
// for the trees (by default bare with snow=1). frost=1 starts with that much
// frost, which goes as the morning would take it (try hour=7), and mist=1 the
// same for mist in low ground. near=ice starts you `away` (12) metres from thin ice
// on a frozen lake, facing it, on day 52 unless you say, near=flaw the same (20) from
// a weak spot in ice that looks sound, and ice=5 makes sound ice everywhere that many
// cm thick (thinIce.ts; 20 is as thick as it gets). rainbow=1 has a rainbow whenever the sun is out
// and low enough, opposite it, and rainbow=2 a double one (try hour=18&weather=clear, looking east).
// twilight=crimson (or any of PALETTES in twilight.ts) paints sunrise and sunset
// those colours, by themselves. stars=stag (or any of CONSTELLATIONS) starts you
// facing it on a clear night, at the time of year when it's highest: hold still to
// see it joined up.
// A new game opens with the Commodore's briefing (briefing.ts). run, x, y,
// near and fly go without it; brief has it all the same. near=camp starts you
// outside his tent, and near=tent in it, both with your gear. near=citycamp
// starts you before his tent at the City, the expedition having caught up with
// you, still to report to him. To sleep there first, try near=city:avenue&hour=20&camp.
// near=herd (or herd:horse, deer, moose, bison, sheep, goat, wolf, rabbit, bear)
// starts `away` (120, or 40 for rabbits) metres south of the nearest herd or
// warren, facing it. bold=1 sets how bold packs of wolves are about hunting
// you, from 0 to 1 (by default it goes by the season and how weak you are);
// bold=4 sets the nearest pack hunting you within 15 s, so
// near=herd:wolf&hour=18.8&away=70&bold=4 is soon stalked. near=birds (or
// birds:duck, goose, crow, sparrow) `away` (70) metres from a flock, on land.
// rifle starts with it in your hands. kill lays the nearest animal dead just in
// front of you, to harvest; with near=herd:bison, say, a bison. meat=5 puts
// that much in your pack, to cook, and cooked=3 or smoked=3 that much ready to
// eat; likewise fish=3, cookedFish and smokedFish. fishing gives you the line,
// and goods=12 trade goods; near=water starts you on a bank to fish from,
// or with canoe, afloat in one just off it.
// near=meadow, giants, mesas, hoodoos, arch, tors, columns, stacks, falls, whale
// or mammoths starts you `away` metres from the nearest of those rare sights
// (wonders.ts), and whalehouse or bonehut from bones somebody once lived in,
// which whale and mammoths never are.
// near=berries starts you by the nearest thicket of berry bushes (day=25 has
// fruit on them), and berries=40 puts that many in your pack.
// rack=10 puts a smoking rack in front of you with that much raw meat on it.
// traps lays a rabbit trap in each state in front of you, and trap=3 gives you
// that many to set. pelts=20 gives you that many, and likewise hat, boots, trousers, bedroll, coat
// and tent, with worn=0.5 for how worn those are, from 0 to 1. camp makes camp as you start, and
// shelter=leanTo or tent with it puts that over your bed.
// slope=55 starts you at the brow of the nearest slope that steep or steeper,
// facing down it (footing.ts). injury=ankle or wrist starts you with one.
// own=night_lenses,shrieking_coil starts you with those artifacts (artifacts.ts),
// lenses with the Night Lenses on, gem with the Landmark Gem out, and sells=mending_cuff has every trader sell that one.
// hungry=30 starts you that many hours from your last full meal (see hunger.ts),
// and wet=30 soaked (playerStats.ts; 100 is by icy water).
// perf shows a frame profiler (perfProbe.ts): ` copies a report, Shift+` resets it.
// It also shows the seed and where you are on the pause screen.
// pr=2 draws at that pixel ratio (by default 1).
// To see every landmark, open landmarks.html.

import './fonts';
import * as THREE from 'three';
import { SEED } from '../constants';
import { BERRY_HOURS, CAP_HOURS, FISH_HOURS, hungerStage, STEAK_HOURS, weakness } from '../hunger';
import { MILES_PER_TILE, TILES_PER_MILE, WET_FROM } from '../playerStats';
import type { WeatherEvent, WeatherType } from '../weather';
import { DAYS_PER_SEASON, getSeasonLabel, isWinter } from '../weather';
import { createTerrain, drawnGround, drawnHeight, findStart, METRES_PER_TILE, type Terrain, type TerrainSample } from './terrain';
import { freezes, isWarm, snowless } from './snowfall';
import { flawedAt, GO_LIGHTLY, HOLDS, HOLE, Ice, stillOpen, thinnessAt, WAY_OUT, type IceMark } from './thinIce';
import { Settlements, type Site } from './settlements';
import { SettlementModels, type Land } from './settlementModels';
import { Briefing, FAREWELL, PASSAGES, TAKE_THEM, WELCOME } from './briefing';
import { showSpeech } from './speech';
import { Blackout, TitleCard } from './titleCard';
import { GEAR, GIFTS, type Gear } from './commodoresTent';
import { CampInWorld, campTalk } from './expeditionCamp';
import { CampGround, findLanding, type Pitch } from './landing';
import { PITCH_REACH, PitchGround, TETHER, findPitch } from './cityCamp';
import { City } from './city';
import { CityGround, WALL, cityFacing, growthAt, into, isPaved } from './cityPlan';
import { TerrainMesh } from './terrainMesh';
import { SHELTERS, Trees, speciesAt, type SpeciesId } from './trees';
import { Grass, coverAt } from './grass';
import { CROUCH, coverFrom, pastTrunks, presence, type Presence } from './stealth';
import { BERRIES_ON_SPRIG, CAPS_IN_PATCH, Debris, debrisAt, debrisTuning, isBerries, type FruitingBush, type Patch } from './debris';
import { Environment, createGroundMaterial, createWaterMaterial, currentUniform, frostUniform, iceLook, leavesUniform, lensesUniform, lightFrom, mist, rainbow, setTwilight, snowUniform } from './environment';
import { ARTIFACTS, ARTIFACT_IDS, isArtifact, own, traderHas, type ArtifactId } from './artifacts';
import { mistAt } from './mist';
import { isDouble, rainbowAt } from './rainbow';
import { PALETTE_IDS, twilightAt } from './twilight';
import { CONSTELLATIONS } from './constellations';
import { PLACED, axes, toWorld, turned } from './heavens';
import { Shade, castAnimal, type Casters } from './shade';
import { CANOE_WORK_DAYS, Expedition, SECONDS_PER_DAY, type Campfire, type Canoe } from './expedition';
import { adrift, biteRate, Cast, CAST_REACH, FISH_PACE, holdsFish, HOW_TO_FISH, landingSpot, LINE_LONG, type Landed } from './fishing';
import { FishingLine, REEL } from './fishingLine';
import { HeldFish } from './heldFish';
import { LandedFish } from './landedFish';
import { WeatherFx } from './weatherFx';
import { overhead } from './overhead';
import { CampfireSprites } from './campfires';
import { CampModel, SEAT_HEIGHT } from './campModel';
import { findCampSpot, findShelterSpot, spotOn } from './campSite';
import { Repose } from './repose';
import { struggling, washUp } from './undertow';
import { tooSteepForCanoe, CAREFUL_FROM, CATCH_HOLD, Footing, harm, hindrance, INJURED, MENDS, OUT_COLD_FROM, SPLINT_IT, surfaceOf, TAKE_CARE, type Injury, type Mishap } from './footing';
import { markerOf } from './route';
import { isCalm, Striders } from './striders';
import { Climb } from './climb';
import { Dropping } from './dropping';
import { createHud, type Label } from './hud';
import { Journey, isCity, type Arrival, type Place } from './journey';
import { planAhead } from './routesAhead';
import { MESSAGE } from './cityInscriptions';
import { CITY_NAME, randomRuinName } from '../ruins';
import { RUIN_KINDS } from './ruinKinds';
import { RuinSites } from './ruinSites';
import { Crossings } from './crossings';
import { spotAlong } from './roads';
import { RoadModels } from './roadModels';
import { Roadside } from './roadside';
import { RoadCrossings } from './roadCrossings';
import { BOW, MIDDLE, Paddling, STERN } from './paddling';
import { currentAt, footingLost, CURRENT } from './current';
import { FOREST_SIGHT, Landmarks, describe, heightOf, inTrees, kindOf, randomFrom, type Landmark } from './landmarks';
import { isNatural, type NaturalStop } from './features';
import { NaturalFinds } from './naturalFinds';
import { Relations } from './relations';
import { Renown, withRenown, type Sighting } from './renown';
import { greeting, titleOf } from './talk';
import { listed, offer, payment, priceTag, refusal, some, traded, type Part } from './trade';
import { EARSHOT as VILLAGE_EARSHOT, KNOWN_DAYS, MILES_PER_DAY, NEAR_MISS, OFFENCE, SHUNNED, aloof, arrival, fed, gift, giftRegard, isGuest, markup, missed, presented, shrinks, shunning, standing, struck, tellsTheWay, theWay } from './reputation';
import { CARRIED, OTHERS, aboutWhere, accepted, asked as askedFor, brought, bundleTo, delivered, entry, handedOver, honoured, isListed, isRaided, raidOn, raidedBy, reminded, rewardFor, thankedForWolves, wanted, type Errand, type Giver, type Raid, type Task } from './errands';
import { WolfRaids } from './wolfRaids';
import type { Village, Villager } from './village';
import { NATIONS, NATION_IDS, isHead, type NationId } from './peoples';
import { LandmarkModels } from './landmarkModels';
import { WonderModels, dressing, roarAt, tinting } from './wonderModels';
import { OPEN_SEA, WONDERS, Wonders, isLivedIn, isWonder, type Wonder } from './wonders';
import { Headlands, LANDS } from './waterfall';
import { Pins } from './pins';
import { Canoes, DRAUGHT } from './canoes';
import { Gait, exertion } from './gait';
import { WalkingStick } from './walkingStick';
import { Footprints } from './footprints';
import { Sketch, bearings, isLookout } from './sketch';
import { SketchMap } from './mapView';
import { Sound, type Ground, type Surroundings } from './sound';
import { Solids } from './solids';
import { castToGround, canSee, raiseGaze } from './sight';
import { isModalOpen, showModal } from './modal';
import { saveFirstPerson, loadFirstPerson, deleteFirstPerson, lastWorld, type CampStage } from './save';
import { BERRY_SMELL, carcassSmell, CELL as HERD_CELL, HERDS, Herds, livesNear, LIVE as HERDS_LIVE, type Animal, type BearTime, type Herd, WARREN_CELL, herdIn, inRut, packBoldness, rabbitsFeed, warrenIn, warrenLawns } from './herds';
import { Animals } from './animalModels';
import { Eyeshine } from './eyeshine';
import { Wildlife } from './wildlife';
import { HerdSound } from './herdSound';
import { Murmur } from './murmur';
import { BIRDS, Flocks, flockIn } from './birds';
import { Birds } from './birdModels';
import { GOODS, Inventory, isWorn, ITEMS, type Item } from './inventory';
import { insulation, PROJECT_IDS, PROJECTS, WEARS_OUT, Workshop, type ProjectId } from './crafting';
import { NearView } from './nearView';
import { WorkView } from './workView';
import { Rifle, ballPath, misfireChance, rifleTuning } from './rifle';
import { RifleView } from './rifleModel';
import { Gunsmoke } from './gunsmoke';
import { fallenUnder, hitAnimal, middleOf } from './animalHits';
import { doneness } from './cooking';
import { dawnsBy, isBad, lostLine } from './spoilage';
import { TRAP_SMELT, TRAP_WORK_DAYS, type Trap } from './traps';
import { RABBIT_AT, TrapModels } from './trapModels';
import { FIRE_GUARDS, RACK_HOLDS, RACK_WORK_DAYS, rackState, SMOKE_DAYS, smeltFrom, type Rack } from './smoking';
import { Racks } from './smokingRack';
import { atMouth, LEAN_TO_DAYS, PITCH_DAYS, SIZE, swingOut, TENT_NIGHTS, type LeanTo, type Pitched } from './campShelter';
import { CampShelters, type Standing } from './campShelterModels';
import { HARVEST, peltsOf } from './harvest';
import { FallingLeaves } from './fallingLeaves';
import { LITTER_REACH, frostAt, inFruit, litterAt } from './foliage';
import { Remains } from './remains';
import { BearSigns } from './bearSigns';
import { NO_PROBE, PerfProbe, type Probe } from './perfProbe';

const EYE_HEIGHT = 1.7;
const FIRE_DISTANCE = 2.2;  // metres in front of you
const BODY_RADIUS = 0.3;    // metres, for brushing past tree trunks
const SNOW_SINK = 0.2;      // metres your feet sink into snow
const CANOE_PROBE = 0.5; // tiles ahead that you look at how steep it is, carrying one
const CANOE_DISTANCE = 1.6; // metres in front of you, to the middle of a canoe being built or set down, lying across your way
const TRAP_DISTANCE = 1.7;  // and of a trap
const RACK_DISTANCE = 1.9;  // and of a smoking rack
const AUTOSAVE_SECONDS = 20;
const SWIM_EYE   = 0.5; // eye height above the surface when out of depth

const params = new URLSearchParams(location.search);
const num = (key: string, fallback: number) => {
  const raw = params.get(key);
  return raw && Number.isFinite(Number(raw)) ? Number(raw) : fallback;
};
const seed = params.get('seed') ?? lastWorld() ?? SEED;

const settings = {
  metresPerTile: num('mpt', METRES_PER_TILE),
  verticalScale: num('vs', 1),
  walkSpeed: 6,        // m/s before biome, weather and slope
  viewDistance: 3200,  // metres
  weather: params.get('weather') ?? (params.has('stars') ? 'clear' : 'natural'),
  fov: 70,
  trees: true,
  grass: true,
  animals: true,
  // Drawing every pixel of a Retina screen was most of the GPU's work, for little you'd see.
  pixelRatio: num('pr', 1),
};

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(settings.pixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);

const scene   = new THREE.Scene();
// Nothing nearer than NEAR metres is drawn, or things far off would flicker; NEAR_HIM is for
// when the Commodore's hands are right in front of you (`reportToHim`), or you'd see inside them,
// and NEAR_ROOF for when you're in or beside a shelter (`stoopUnder`).
const NEAR = 0.3, NEAR_HIM = 0.05, NEAR_ROOF = 0.1;
const camera  = new THREE.PerspectiveCamera(settings.fov, 1, NEAR, 12000);
camera.rotation.order = 'YXZ';
const world   = new THREE.Group(); // tile units in, metres out
scene.add(world);

// The land as it was before anyone settled it, which the ruins, roads and
// landmarks are placed on; then as it is, with terraces where people live, and
// where the City and the next one stand.
const land = createTerrain(seed);
let cityGrounds: { id: string; ground: CityGround; turn: number }[] = []; // once it's known where they are; turn: which way each faces
const cityAt = (x: number, y: number, margin = 0) => cityGrounds.find(c => c.ground.covers(x, y, margin)); // in tiles
let settlements: Settlements | null = null; // once there are ruins, roads and landmarks for them to keep off
let campGround: CampGround | null = null;    // where the expedition camps, or did (landing.ts)
let pitchGround: PitchGround | null = null;  // where it camps at the City, or will (cityCamp.ts)
const terrain: Terrain = {
  ...land,
  sample(x, y) {
    const s = land.sample(x, y);
    if (settlements) s.height = settlements.eased(x, y, s.height);
    campGround?.ease(x, y, s);
    for (const c of cityGrounds) c.ground.ease(x, y, s);
    pitchGround?.ease(x, y, s);
    return s;
  },
};
// Far off, the ground goes only by the terraces already worked out, as working them all out takes seconds.
const known = {
  sample(x: number, y: number) {
    const s = land.sample(x, y);
    if (settlements) s.height = settlements.eased(x, y, s.height, false);
    campGround?.ease(x, y, s);
    for (const c of cityGrounds) c.ground.ease(x, y, s);
    pitchGround?.ease(x, y, s);
    return s;
  },
};
const ground  = new TerrainMesh(terrain, createGroundMaterial(), createWaterMaterial(), known);
const solids  = new Solids();
const ruins   = new RuinSites(seed, solids, {
  material: createGroundMaterial(), color: (x, z) => ground.groundColor(terrain.sample(x / settings.metresPerTile, z / settings.metresPerTile)),
  snowless: (x, z) => snowlessAt(x, z),
}, {
  drawn: (x, z) => drawnAt(x, z),
  warm: (x, z) => isWarm(terrain, terrain.sample(x / settings.metresPerTile, z / settings.metresPerTile)),
  species: (x, z) => speciesAbout(x / settings.metresPerTile, z / settings.metresPerTile),
});
// The trees that grow about a spot, in tiles, commonest first.
function speciesAbout(x: number, y: number): SpeciesId[] {
  return [...new Set(Array.from({ length: 24 }, (_, i) => {
    const a = i * 2.4, r = 2 + i * 0.7, s = land.sample(x + Math.cos(a) * r, y + Math.sin(a) * r);
    return speciesAt(land.biomeOf(s), s, x + Math.cos(a) * r, y + Math.sin(a) * r, 1, (i * 0.37) % 1);
  }))];
}
// How far a spot, in metres, is from ever holding snow: 1 in water and in the desert.
const snowlessAt = (x: number, z: number) => snowless(terrain, terrain.sample(x / settings.metresPerTile, z / settings.metresPerTile));
// How far a burial mound raises the ground at a spot in tiles, in metres.
const raisedAt = (x: number, y: number) => ruins.raised(x * settings.metresPerTile, y * settings.metresPerTile);
const trees   = new Trees(terrain, world.scale, (x, y) =>
  ruins.covers(x * settings.metresPerTile, y * settings.metresPerTile) || landmarks.clears(x, y) || roads.clears(x, y) || (settlements?.growth(x, y) ?? 1) < 1 || inWonder(x, y)
  || roadside.covers(x, y, 0.3) || !!cityAt(x, y) || !!campGround?.isFelled(x, y) || inCityCamp(x, y), (x, y) => headlandAt(x, y)?.by ?? 0);
// The headlands waterfalls come over (waterfall.ts), and what the one at a spot in tiles, if any, does to the ground.
const headlands = new Headlands(land);
const headlandAt = (x: number, y: number) => { for (const w of wonders?.near(x, y, 14) ?? []) if (w.kind === 'falls') return headlands.raises(w, x, y); return null; };
// Whether a rare sight leaves no room for ordinary trees at a spot: only a few stand among the giants.
const NO_TREES: Partial<Record<Wonder['kind'], number>> = { giants: 0.95, meadow: 0.8, mesas: 0.62, hoodoos: 1, arch: 1.2, tors: 1.7, columns: 3, falls: 0, whale: 1.2, mammoths: 1.1 }; // the share of its radius
function inWonder(x: number, y: number): boolean {
  if (headlandAt(x, y)?.turf === false) return true; // they grow on top of a waterfall's cliff, but not out of it
  return !!wonders?.near(x, y, 30).some(w => Math.hypot(w.x - x, w.y - y) < WONDERS[w.kind].radius * (NO_TREES[w.kind] ?? 0)
    || (w.kind === 'falls' && Math.hypot(w.x + Math.sin(w.rot) * LANDS / METRES_PER_TILE - x, w.y + Math.cos(w.rot) * LANDS / METRES_PER_TILE - y) < 2));
}
let wonders: Wonders | null = null; // once there are ruins, roads and landmarks for them to keep off
const env   = new Environment(scene);
world.add(ground.group, trees.group);
scene.add(ruins.group);

// --- Expedition ---
const autorun = params.has('run');
const save = autorun ? null : loadFirstPerson(seed);
const expedition = new Expedition(terrain, save?.expedition);
// The land and water as they are now, with any ice (expedition.ts `ground`), for what lives there.
const asItIs: Terrain = { ...terrain, sample: (x, y) => expedition.ground(x, y) };
// A canoe needs a few trees within 50 m; with trees turned off, the biome decides.
const CANOE_TREE_REACH = 50; // metres
expedition.treesNear = (x, y) => settings.trees ? trees.countNear(x, y, CANOE_TREE_REACH / settings.metresPerTile) : null;
const toFace = CONSTELLATIONS.find(c => c.id === params.get('stars')); // for testing
const toFlaw = params.get('near') === 'flaw', toIce = toFlaw || params.get('near') === 'ice'; // likewise
if (params.has('day') || toFace || toIce) expedition.stats.daysTraveled = num('day', toFace?.evening ?? (toIce ? 52 : 0)) + expedition.hour / 24;
if (params.has('hour') || toFace) expedition.hour = num('hour', toFace ? 22.5 : 9);
if (params.has('hungry')) expedition.stats.hunger = num('hungry', 24);
if (params.has('wet')) expedition.stats.wetPenalty = num('wet', 30);
if (params.has('snow') || toIce) expedition.snow.lying = num('snow', 1) !== 0;
if (params.has('ice')) expedition.iceOverride = num('ice', 5);
if (params.has('leaves')) expedition.foliage.leaves = (['turned', 'bare'] as const).find(l => l === params.get('leaves')) ?? 'green';
else if ((params.has('snow') || toIce) && expedition.snow.lying) expedition.foliage.leaves = 'bare';
const weatherFx = new WeatherFx(scene);
const fires = new CampfireSprites();
const campModel = new CampModel();
scene.add(fires.group, campModel.group);
const lantern = new THREE.PointLight('#ff6a48', 0, 45, 1.4);
scene.add(lantern);

function applyWeatherSetting() {
  const [, type, intensity] = settings.weather.match(/^([a-z]+)([1-3])?$/) ?? [];
  expedition.weatherOverride = !type || type === 'natural' ? null : {
    type: type as WeatherType, intensity: (type === 'blizzard' ? 3 : Number(intensity ?? 2)) as WeatherEvent['intensity'], durationHours: 1, startDays: 0,
  };
}

if (params.has('canoe')) expedition.stats.canoes = 1;

// --- Player ---
// Position is continuous tile space (y = south).
// A new game starts in the expedition's camp, by the sea. Games from before there
// was one go on without it.
const landing = !save || save.camp ? findLanding(land) : null;
if (landing) campGround = new CampGround(land, landing);
const placed = ['x', 'y', 'near', 'fly', 'slope'].some(p => params.has(p)); // you've asked to start somewhere
let campStage: CampStage | undefined = !landing ? undefined
  : params.has('brief') ? 'briefing'
  : save?.camp && !(placed && save.camp === 'briefing') ? save.camp
  : autorun || placed ? 'standing' : 'briefing';
const start  = save ? { x: save.startX, y: save.startY } : landing ? { x: landing.x, y: landing.y } : findStart(land);
const startTile = { tileX: Math.round(start.x), tileY: Math.round(start.y) }, ruinKind = RUIN_KINDS.find(k => k === params.get('ruin'));
// Working out every route takes seconds, so a new game starts with only the first two, all that's anywhere near
// the camp, while a web worker plans the rest (routesAhead.ts). Until then, anything placed must ask for the
// routes near it (`journey.routesNear`), or a landmark or village could end up where a stop on the way should be.
const FIRST_LEGS = 2;
const planRest = !save && !placed ? planAhead({ seed, start: startTile, kind: ruinKind, camp: campGround?.disc }) : null;
const journey = new Journey(land, expedition.stats, seed, startTile, save?.journey, ruinKind, campGround?.disc);
journey.planLegs(planRest ? FIRST_LEGS : journey.goals.length);
planRest?.(journey);
// Whether a stop the directions name comes within so many tiles of a spot.
const isByStop = (x: number, y: number, within: number) =>
  journey.routesNear(x, y, within).some(route => route?.stops.some(s => Math.hypot(s.x - x, s.y - y) < (isNatural(s) ? s.reach : 0) + within));
const { roads } = journey;
// Whether the expedition has caught up with you at the City, and a spot in tiles is in its camp there.
const isAtCity = () => journey.muster === 'arrived' || journey.muster === 'reported';
const inCityCamp = (x: number, y: number, margin = 0) => isAtCity() && !!pitchGround?.covers(x, y, margin);
// The City (city.ts), its south gate towards the last ruins before it, on ground of
// its own. The next city is a copy of it, till there's one to build in its place.
cityGrounds = journey.cities.map(({ id, tile, from }) => ({ id, ground: new CityGround(land, tile.tileX, tile.tileY), turn: cityFacing(tile, from) }));
const inCityFrame = ({ ground: g, turn }: (typeof cityGrounds)[number], x: number, y: number) => into(g.x * METRES_PER_TILE, g.y * METRES_PER_TILE, turn, x * METRES_PER_TILE, y * METRES_PER_TILE);
// How freely things grow at a spot, in tiles, there: 1 outside it.
const cityGrowth = (x: number, y: number) => { const c = cityAt(x, y); return c ? growthAt(...inCityFrame(c, x, y)) : 1; };
const onCityPaving = (x: number, y: number) => { const c = cityAt(x, y); return !!c && isPaved(...inCityFrame(c, x, y)); };
// Every ruin's ground, known of yet or not, so nothing stands where one appears later.
const ruinGrounds = journey.grounds;
// Cairns, niches, footings and way stations by the roads keep off the ruins,
// landmarks, the stops the directions name, and villages; and a ruin near a
// crossroads takes the place of its way station.
const roadside = new Roadside(land, roads, seed, (x, y, r) => {
  const KEEP_OFF = 3; // tiles
  const ruin = ruinGrounds.some(g => Math.hypot(g.x - x, g.y - y) < g.r + KEEP_OFF + r);
  const stop = isByStop(x, y, KEEP_OFF + r);
  const village = !!settlements?.under(x, y).length; // its ground, terrace and all; the ground as drawn works it out anyway
  return !ruin && !stop && !village && !campGround?.covers(x, y, r + KEEP_OFF) && !pitchGround?.covers(x, y, r + KEEP_OFF) && !landmarks.clears(x, y) && landmarks.near(x, y, r + KEEP_OFF).length === 0;
}, (x, y, within) => ruinGrounds.some(g => Math.hypot(g.x - x, g.y - y) < g.r + within));
const roadModels = new RoadModels(terrain, roads, roadside, solids);
scene.add(roadModels.group);
const lawns = warrenLawns(terrain, seed, () => settings.metresPerTile);
const grass = new Grass(terrain, s => ground.groundColor(s), (x, y, height) =>
  solids.covers(x * settings.metresPerTile, y * settings.metresPerTile, height) ? 0 : Math.min(roads.growth(x, y), lawns(x, y), settlements?.growth(x, y) ?? 1, cityGrowth(x, y), ruins.paves(x * settings.metresPerTile, y * settings.metresPerTile) ? 0.25 : 1, campStage === 'gone' ? 1 : campGround?.growth(x, y) ?? 1, isAtCity() ? pitchGround?.growth(x, y) ?? 1 : 1), (x, y) => raisedAt(x, y) + wonderModels.raised(x, y));
scene.add(grass.group);
solids.onAdd = (x, z, radius) => grass.replant(x / settings.metresPerTile, z / settings.metresPerTile, radius / settings.metresPerTile);
const debris = new Debris(terrain, solids, s => ground.groundColor(s), (x, y, radius) => {
  const m = settings.metresPerTile, campAt = (spots: { x: number; y: number }[], reach: number) =>
    spots.some(c => Math.hypot(c.x - x, c.y - y) < radius + reach / m);
  return !ruins.covers(x * m, y * m) && !wonderModels.covers(x * m, y * m, radius * m) && !landmarks.clears(x, y) && !roads.clears(x, y) && (settlements?.growth(x, y) ?? 1) >= 1 && !trees.blocks(x, y, radius * m, m)
    && !roadside.covers(x, y, radius) && !cityAt(x, y, radius) && !campGround?.covers(x, y, radius) && !inCityCamp(x, y, radius)
    && solids.floorAt(x * m, y * m, Infinity) === null
    && !campAt(expedition.racks, 1.4) && !campAt(expedition.traps, 1) && !campAt(expedition.fires, 1.5) && !campAt(expedition.ashes, 1.5) && !campAt(expedition.canoes, 3.5)
    && !campAt(expedition.camp ? [expedition.camp] : [], 1.6) && !campAt(expedition.leanTos.map(l => l.leanTo), 1.6);
});
debris.isPicked = patch => expedition.isPicked(patch);
scene.add(debris.group);
const herds = new Herds(terrain, seed), animals = new Animals(), remains = new Remains(), bearSigns = new BearSigns(terrain, seed);
// Animals won't set foot in the City, or the expedition's camp while it stands.
const inCamp = (x: number, y: number, margin = 0) => (campStage !== 'gone' && !!campGround?.covers(x, y, margin)) || inCityCamp(x, y, margin); // in tiles
herds.blocked = (x, z, body) => wonderModels.covers(x, z, body) || !!cityAt(x / settings.metresPerTile, z / settings.metresPerTile) || inCamp(x / settings.metresPerTile, z / settings.metresPerTile)
  || (settings.trees && trees.blocks(x / settings.metresPerTile, z / settings.metresPerTile, body, settings.metresPerTile));
herds.shuns = (x, y) => !!cityAt(x, y, 5) || inCamp(x, y, 5);
const eyeshine = new Eyeshine();
scene.add(animals.group, eyeshine.points, remains.group, bearSigns.group);

const fallingLeaves = new FallingLeaves();
scene.add(fallingLeaves.points);
grass.broadleaves = (x, y, radius) => {
  const m = settings.metresPerTile, inRuins = [ruins, ...cities].flatMap(c => c.sheddingNear(x * m, y * m, radius * m)).map(t => ({ x: t.x / m, y: t.z / m, species: t.species }));
  return settings.trees ? [...trees.broadleavesNear(x, y, radius), ...inRuins] : inRuins;
};
// Puts winter's snow (snowfall.ts) on the ground, or takes it off, and turns,
// sheds or brings back the trees' leaves (foliage.ts): before the world is
// first built, then only with your eyes shut.
function showSeason() {
  const { lying } = expedition.snow, { leaves } = expedition.foliage;
  snowUniform.value = lying ? 1 : 0;
  leavesUniform.value = { green: 0, turned: 1, bare: 2 }[leaves];
  trees.setBare(leaves === 'bare');
  fallingLeaves.falling = leaves === 'turned';
  grass.leaves = debris.leaves = leaves;
  ripen();
  grass.snowy = debris.snowy = lying;
  grass.replant(0, 0, Infinity);
  for (const w of wonders?.near(player.x, player.y, 400, false) ?? []) if (w.kind === 'meadow') ground.recolor(w.x, w.y, WONDERS.meadow.radius); // its flowers come and go
  debris.clear();
  bearSigns.group.visible = !lying; // they den all winter, and what they dug is buried
}
// Puts berries on the bushes, or takes them off, in their season: likewise only with your eyes shut.
function ripen() {
  const ripe = inFruit(expedition.stats.daysTraveled, expedition.foliage.leaves);
  if (ripe === debris.inFruit) return;
  debris.inFruit = ripe;
  debris.clear();
}
showSeason();
// Whether snow lies at a spot, in tiles: on the high peaks it always does.
const isSnowy = (s: TerrainSample) => terrain.biomeOf(s) === 'snow' || (expedition.snow.lying && snowless(terrain, s) < 0.5);
const landmarks = new Landmarks(land, seed, (x, y, r) => journey.landmarksNear(x, y, r), journey.reserved, journey.start);
const landmarkModels = new LandmarkModels(landmarks, solids);
scene.add(landmarkModels.group);
// Where the expedition will camp at the City, on ground kept level for it from the start, or as soon as the
// routes are known. Anything placed near it asks for those first, so finds it already there.
const theCity = cityGrounds.find(c => c.id === 'capital')!;
let cityPitch: Pitch | null = null;
journey.whenPlanned(() => {
  cityPitch = findPitch(land, theCity.ground, theCity.turn, (x, y, r) => landmarks.spots(x, y, r + 4).length > 0 || roads.passes(x, y, r)
    || journey.routes.some(route => route?.stops.some(s => Math.hypot(s.x - x, s.y - y) < r + (isNatural(s) && s.wonder ? s.reach : 0))));
  pitchGround = new PitchGround(land, theCity.ground, cityPitch);
});
if (params.get('near') === 'citycamp') { // for testing
  journey.update(theCity.ground.x, theCity.ground.y);
  journey.expeditionCame();
}
// The rare sights (wonders.ts) keep off everything the journey needs, and off the roads, but for those that
// are themselves stops on the way.
{
  const KEEP_OFF = 25; // tiles
  const sites = [...ruinGrounds, { x: journey.start.tileX, y: journey.start.tileY, r: 10 }];
  wonders = new Wonders(land, seed, (x, y, r) => isByStop(x, y, r + KEEP_OFF) || sites.some(s => Math.hypot(s.x - x, s.y - y) < s.r + r + KEEP_OFF)
    || !!cityAt(x, y, r + KEEP_OFF) || !!campGround?.covers(x, y, r + KEEP_OFF) || !!pitchGround?.covers(x, y, r + KEEP_OFF)
    || landmarks.spots(x, y, r + 8).length > 0 || roads.passes(x, y, r + 2), (x, y, r) => journey.wondersNear(x, y, r));
}
const wonderModels = new WonderModels(wonders, land, solids, headlands, { material: ground.material, color: s => ground.groundColor(s) });
scene.add(wonderModels.group);
grass.dressing = (x, y, radius, leaves) => dressing(wonders!, x, y, radius, leaves);
ground.tinting = (x, y, size, far) => tinting(wonders!, x, y, size, expedition.foliage.leaves, !far);
// Villages and homesteads keep off the ruins and the camp you set out from, the
// roads, the landmarks, and the stops the directions name.
{
  const KEEP_OFF = 45, CLEARING = 10; // tiles from ruins and camp, and the most a landmark clears about it
  const sites = ruinGrounds.map(g => ({ ...g, r: g.r + KEEP_OFF })); // known of yet or not
  sites.push({ x: journey.start.tileX, y: journey.start.tileY, r: KEEP_OFF });
  settlements = new Settlements(land, seed, (x, y, r) =>
    isByStop(x, y, r + 15) || sites.some(s => Math.hypot(s.x - x, s.y - y) < s.r + r)
    || roads.passes(x, y, r + 2) || landmarks.spots(x, y, r + CLEARING).length > 0
    || wonders!.near(x, y, r + 40).some(w => w.kind !== 'meadow' && Math.hypot(w.x - x, w.y - y) < r + WONDERS[w.kind].radius + 6),
    (x, y, r) => roads.preparePasses(x, y, r + 2));
}
const landView: Land = {
  height: (x, z) => drawnAt(x, z),
  snowless: snowlessAt,
  freezes: (x, z) => freezes(terrain, terrain.sample(x / settings.metresPerTile, z / settings.metresPerTile)),
  warm: (x, z) => isWarm(terrain, terrain.sample(x / settings.metresPerTile, z / settings.metresPerTile)),
  color: (x, z, into) => into.copy(ground.groundColor(terrain.sample(x / settings.metresPerTile, z / settings.metresPerTile))),
};
const settlementModels = new SettlementModels(settlements!, solids, landView);
scene.add(settlementModels.group);
function raiseCity({ id, ground: { x, y, level }, turn }: (typeof cityGrounds)[number]): City {
  const isFirst = id === 'capital', m = settings.metresPerTile, here = land.sample(x, y);
  const raised = new City(isFirst ? seed : `${seed}:${id}`, x * m, level * settings.verticalScale, y * m, turn, { warm: isWarm(land, here), species: speciesAbout(x, y) }, solids, isFirst); // the trees that would have grown here have
  scene.add(raised.group);
  return raised;
}
const cities = cityGrounds.map(raiseCity); // in the same order
const roadCrossings = new RoadCrossings(terrain, roads, solids, seed);
const crossings = new Crossings(terrain, solids, () => roadCrossings.standing);
scene.add(crossings.group, roadCrossings.group);
const pins = new Pins();
scene.add(pins.group);
const canoes = new Canoes();
scene.add(canoes.group);
const racks = new Racks(solids);
scene.add(racks.group);
const campShelters = new CampShelters<LeanTo | Pitched>(solids);
campShelters.onGone = (x, z) => grass.replant(x / settings.metresPerTile, z / settings.metresPerTile, 3 / settings.metresPerTile);
scene.add(campShelters.group);
const trapModels = new TrapModels();
scene.add(trapModels.group);

const sketch = new Sketch(save?.sketch);
const renown = new Renown(save?.renown);
const inventory = new Inventory(save?.inventory, () => expedition.stats.daysTraveled);
for (const item of ['meat', 'cooked', 'smoked', 'fish', 'cookedFish', 'smokedFish', 'berries', 'fishing', 'goods', 'pelts', 'trap', ...PROJECT_IDS] as const) if (params.has(item)) inventory.add(item, Number(params.get(item)) || 1);
for (const id of (params.get('own') ?? '').split(',')) if (isArtifact(id)) own(expedition.stats, id); // for testing
for (const id of expedition.stats.artifacts) if (isArtifact(id) && !inventory.has(id)) inventory.add(id); // from before they were in your pack
if (params.has('lenses') && expedition.stats.artifacts.includes('night_lenses')) lensesUniform.value = 1;
const workshop = new Workshop(inventory, save?.workshop);
if (params.has('worn')) { workshop.wearFor(num('worn', 0) * WEARS_OUT); workshop.wearTent(num('worn', 0) * TENT_NIGHTS); } // for testing
const relations = new Relations(save?.relations);
settlementModels.artifactFor = site => {
  const sells = params.get('sells') ?? ''; // for testing
  return isArtifact(sells) && !relations.soldArtifact.has(site.id) ? sells : traderHas(seed, site.id, expedition.stats.artifacts, relations.soldArtifact.has(site.id));
};
if (params.has('regard')) for (const n of NATION_IDS) relations.changeRegard(n, num('regard', 0) - relations.regard(n));
if (params.has('fluency')) for (const n of NATION_IDS) relations.learn(n, num('fluency', 0) - relations.fluency(n));
expedition.insulation = (sleepingInCamp, wet) => insulation(item => inventory.has(item), sleepingInCamp, wet, id => workshop.wear(id));
expedition.tentWear = () => workshop.wear('tent');
const knownPlaces = () => journey.places.filter(p => p.known !== 'rumoured');
const sketchMap = new SketchMap(document.getElementById('map') as HTMLCanvasElement, terrain, sketch, knownPlaces,
  () => journey.seenStops.map(({ id, name, x, y, marked }) => ({ id, name, x, y, marked })),
  () => renown.finds.filter(f => f.kind !== 'ruins' && f.kind !== 'capital'), () => relations.villages, () => journey.ahead?.id ?? null,
  () => relations.errands.flatMap(e => e.done === undefined && e.task.kind === 'carry' ? [{ ...aboutWhere(e, e.task.to), name: `${NATIONS[e.task.to.nation].name} ${e.task.to.size}` }] : []));
const hud = createHud(expedition, journey, {
  act: code => { if (player.fly && !['KeyQ', 'KeyM', 'KeyN', 'KeyT', 'KeyI'].includes(code)) hud.say('Land first (F).'); else act(code); },
  pause: () => setPaused(true),
  edit: id => editPin(id),
  // Those still to do first, then what's done, the latest first.
  errands: () => {
    const listed = relations.errands.filter(e => isListed(e, player)), done = listed.filter(e => e.done !== undefined).sort((a, b) => b.done! - a.done!);
    return [...listed.filter(e => e.done === undefined), ...done].map(e => ({ ...entry(e), isDone: e.done !== undefined }));
  },
}, sketch, sketchMap, renown, inventory, workshop, relations);

// Notes in the journal of roughly where the nearest places you know lie,
// taken from high ground or at a place you know (`at`, left out).
function takeBearings(where: string, at: string | null) {
  const places = knownPlaces().filter(p => !p.id.startsWith('pin_')).map(p => ({ id: p.id, name: p.id === 'start' ? 'Where you began' : p.name, x: p.tileX, y: p.tileY }));
  const lines = bearings(player.x, player.y, places, at);
  if (!lines.length) return;
  const day = Math.floor(expedition.stats.daysTraveled) + 1;
  sketch.note(`Day ${day}, ${where}. ${lines.join(' ')}`);
}

// From high ground you judge roughly where to go next, the next stop on your
// directions or the ruins or City they end at, however far off or hidden: a ? on
// your map, a way out for the lost. Never anything beyond that, so it skips no
// stops. While that survey lasts, a triangle over the horizon points that way too.
let pointing: string | null = null;
function reckonAhead() {
  const next = journey.ahead;
  pointing = next?.id ?? null;
  if (!next || !sketch.guess(next.id, player.x, player.y, next.x, next.y)) return;
  const what = next.isStop ? `${next.name} lies` : next.id === 'capital' ? 'the City lies' : isCity(next.id) ? 'the city lies' : 'the ruins lie';
  hud.say(`From up here, you reckon roughly where ${what}, and mark a ? on your map (M).`);
}

// A triangle pointing down at the horizon towards where you reckon the next
// place lies: big when it's near, never smaller than legible.
const pointersEl = document.getElementById('pointers')!;
const POINTER_PX = { min: 14, max: 90, mileScale: 72 }; // height is mileScale / miles, clamped
const POINTER_EDGE = 16; // px from the screen's edge when it's out of view
function updatePointers(surveying: boolean) {
  if (pointing && (!surveying || pointing !== journey.ahead?.id)) pointing = null;
  const guess = pointing ? sketch.guesses.find(g => g.id === pointing) : undefined;
  pointersEl.hidden = !guess;
  if (!guess) return;
  const div = (pointersEl.firstElementChild ?? pointersEl.appendChild(document.createElement('div'))) as HTMLElement;
  const dx = guess.x - player.x, dy = guess.y - player.y, d = Math.hypot(dx, dy) || 1;
  const ahead = camera.position.clone().add(new THREE.Vector3(dx / d * 1000, 0, dy / d * 1000));
  const screen = ahead.clone().project(camera);
  const miles = d * MILES_PER_TILE;
  const h = Math.round(THREE.MathUtils.clamp(POINTER_PX.mileScale / miles, POINTER_PX.min, POINTER_PX.max));
  const w = Math.round(h * 0.4);
  div.style.borderWidth = `${h}px ${w}px 0`;
  if (ahead.applyMatrix4(camera.matrixWorldInverse).z < 0 && Math.abs(screen.x) <= 1) {
    // In view: over the horizon, pointing down at it.
    div.style.transform = '';
    div.style.left = `${(screen.x + 1) / 2 * innerWidth - w}px`;
    div.style.top = `${(1 - screen.y) / 2 * innerHeight - h - 6}px`;
    return;
  }
  // Out of view: at the edge of the screen on the side to turn towards,
  // level with the horizon, pointing that way.
  const right = ahead.x >= 0;
  const level = camera.position.clone().add(camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize().multiplyScalar(1000)).project(camera);
  const centreY = THREE.MathUtils.clamp((1 - level.y) / 2 * innerHeight, h, innerHeight - h);
  const centreX = right ? innerWidth - POINTER_EDGE - h / 2 : POINTER_EDGE + h / 2;
  div.style.transform = `rotate(${right ? -90 : 90}deg)`;
  div.style.left = `${centreX - w}px`;
  div.style.top = `${centreY - h / 2}px`;
}

// The known place you're at, if any, so arriving at one takes your bearings.
// You're there once within its radius, and stay there until well clear of it,
// so wandering about a big site, in and out at its edge, isn't arriving again
// and again.
const AT_PLACE_TILES = { start: 3, ruins: 7 };
const LEAVE_FACTOR = 3;
let atPlace: string | null | undefined;
function arrive() {
  const places = knownPlaces().filter(p => !p.id.startsWith('pin_'));
  const radius = (p: Place) => p.id === 'start' ? AT_PLACE_TILES.start : AT_PLACE_TILES.ruins;
  const tilesTo = (p: Place) => Math.hypot(p.tileX - player.x, p.tileY - player.y);
  const still = places.find(p => p.id === atPlace);
  if (still && tilesTo(still) <= radius(still) * LEAVE_FACTOR) return;
  const here = places.find(p => tilesTo(p) <= radius(p));
  const id = here?.id ?? null;
  if (atPlace !== undefined && id && id !== atPlace) takeBearings(`at ${here!.id === 'start' ? 'where you began' : here!.name}`, id);
  atPlace = id;
}
const player = { x: num('x', save?.x ?? start.x), y: num('y', save?.y ?? start.y), eye: 0, feet: 0, fly: params.has('fly') };
{
  const id = params.get('near');
  const site = id && [
    ...journey.sites.map(s => ({ id: s.id, x: s.tile.tileX, y: s.tile.tileY })), ...journey.routes.flatMap(r => [...r?.stops ?? [], ...r?.landmarks ?? []]),
  ].find(s => s.id === id);
  if (site) { player.x = site.x; player.y = site.y + num('away', 60) / settings.metresPerTile; }
}
let yaw   = params.has('yaw') || !save ? -THREE.MathUtils.degToRad(num('yaw', 0)) : save.yaw; // URL yaw is a compass bearing
let pitch = THREE.MathUtils.degToRad(num('pitch', 0));
if (toFace) {
  const [x, y, z] = toWorld(PLACED.find(p => p.id === toFace.id)!.middle, axes(turned(expedition.hour, expedition.stats.daysTraveled)));
  if (!params.has('yaw')) yaw = Math.atan2(-x, -z);
  if (!params.has('pitch')) pitch = Math.asin(y);
}
// In the City, or before its gate. How high you stand waits till it's built, below.
const cityView = /^(city2?|capital)(:|$)/.test(params.get('near') ?? '') ? City.VIEWS[params.get('near')!.split(':')[1]] ?? City.VIEWS.gate : null;
if (cityView) {
  const city = cities[params.get('near')!.startsWith('city2') ? 1 : 0], [x, z] =city.place(cityView[0], cityView[1]), [tx, tz] = city.place(cityView[2], cityView[3]);
  player.x = x / settings.metresPerTile; player.y = z / settings.metresPerTile;
  if (!params.has('yaw')) yaw = Math.atan2(x - tx, z - tz);
}
if (['bridge', 'causeway', 'stones'].includes(params.get('near') ?? '')) {
  for (let radius = 300, found = false; !found && radius < 4000; radius *= 1.6) {
    const away = (p: { x: number; y: number }) => Math.hypot(p.x - start.x, p.y - start.y);
    const c = roads.near(start.x, start.y, radius).flatMap(r => roadCrossings.on(r))
      .filter(x => x.kind === params.get('near')).sort((p, q) => away(p.a) - away(q.a))[0];
    if (!c) continue;
    found = true;
    const len = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y), back = num('away', 25) / settings.metresPerTile;
    player.x = c.a.x - (c.b.x - c.a.x) / len * back; player.y = c.a.y - (c.b.y - c.a.y) / len * back;
    if (!params.has('yaw')) yaw = Math.atan2(-(c.b.x - c.a.x), -(c.b.y - c.a.y));
  }
}
if (/^herd(:|$)/.test(params.get('near') ?? '')) {
  // The nearest herd (of a kind, if named), `away` metres south of it, facing it.
  const kind = params.get('near')!.split(':')[1], warren = !!(kind && HERDS[kind]?.warren);
  const cell = warren ? WARREN_CELL : HERD_CELL, planIn = warren ? warrenIn : herdIn;
  const pcx = Math.floor(player.x / cell), pcy = Math.floor(player.y / cell);
  let best: { x: number; y: number } | null = null, bestD = Infinity;
  for (let r = 0; r <= 25 * HERD_CELL / cell && !best; r++) for (let cy = pcy - r; cy <= pcy + r; cy++) for (let cx = pcx - r; cx <= pcx + r; cx++) {
    if (Math.max(Math.abs(cx - pcx), Math.abs(cy - pcy)) !== r) continue;
    const plan = planIn(terrain, seed, cx, cy);
    if (!plan || (kind && plan.kind !== kind)) continue;
    const d = Math.hypot(plan.x - player.x, plan.y - player.y);
    if (d < bestD) { bestD = d; best = plan; }
  }
  if (best) {
    player.x = best.x; player.y = best.y + num('away', warren ? 40 : 120) / settings.metresPerTile;
    if (!params.has('yaw')) yaw = 0;
  }
}
if (/^birds(:|$)/.test(params.get('near') ?? '')) {
  // The nearest flock of a kind (duck by default), `away` metres off on dry ground, facing it.
  const kind = params.get('near')!.split(':')[1] || 'duck', k = BIRDS[kind];
  const pcx = Math.floor(player.x / k.cell), pcy = Math.floor(player.y / k.cell);
  let best: { x: number; y: number } | null = null;
  for (let r = 0; r <= 40 && !best; r++) for (let cy = pcy - r; cy <= pcy + r && !best; cy++) for (let cx = pcx - r; cx <= pcx + r && !best; cx++) {
    if (Math.max(Math.abs(cx - pcx), Math.abs(cy - pcy)) !== r) continue;
    best = flockIn(terrain, seed, kind, cx, cy);
  }
  // Out on the water it may be further to the shore.
  for (let away = num('away', 70) / settings.metresPerTile, found = false; best && !found && away < 200; away *= 1.2) {
    for (let a = 0; a < Math.PI * 2; a += 0.2) {
      const x = best.x + Math.sin(a) * away, y = best.y + Math.cos(a) * away;
      if (terrain.sample(x, y).wet > -0.2) continue;
      player.x = x; player.y = y;
      if (!params.has('yaw')) yaw = Math.atan2(-(best.x - x), -(best.y - y));
      found = true;
      break;
    }
  }
}
if (params.get('near') === 'berries') {
  // The nearest thicket of berry bushes, from a few metres south of it, facing it.
  const from = { x: player.x, y: player.y };
  for (let r = 0, found = false; !found && r < 3000; r += 4) for (let a = 0; !found && a < Math.PI * 2; a += 4 / Math.max(4, r)) {
    const x = from.x + Math.cos(a) * r, y = from.y + Math.sin(a) * r;
    if ((debrisAt(terrain, terrain.sample(x, y), x, y, 0).bush ?? 0) < 0.3 * debrisTuning.amount) continue;
    found = true;
    player.x = x; player.y = y + num('away', 8) / settings.metresPerTile;
    if (!params.has('yaw')) yaw = 0;
  }
}
if (/^(meadow|giants|mesas|hoodoos|arch|tors|columns|stacks|falls|whale|whalehouse|mammoths|bonehut)$/.test(params.get('near') ?? '')) {
  // The nearest rare sight of a kind, `away` metres off, facing it.
  const near = params.get('near')!, kind = { whalehouse: 'whale', bonehut: 'mammoths' }[near] ?? near, m = settings.metresPerTile;
  const w = isWonder(kind) ? wonders.nearest(player.x, player.y, kind, w => isLivedIn(w) === (kind !== near)) : null;
  if (w) {
    const usual = { meadow: 60, giants: 170, mesas: 260, hoodoos: 45, arch: 50, tors: 32, columns: 40, stacks: 40, falls: 62, whale: 45, mammoths: 50 }[w.kind], front = w.rot + (w.kind === 'whale' ? 1 : 0); // its head would hide the rest
    // From the front, if it has one, on dry ground, or as near to either as there is.
    let best = Infinity;
    for (let i = 0, far = num('away', usual) / m; i < 30; i++, far *= 1.05) for (let k = -12; k < 12; k++) {
      const turned = k * Math.PI / 12, x = w.x + Math.sin(front + turned) * far, y = w.y + Math.cos(front + turned) * far, miss = i * 0.05 + Math.abs(turned);
      if (miss >= best || terrain.sample(x, y).wet > -0.1 || headlandAt(x, y)) continue;
      best = miss; player.x = x; player.y = y;
    }
    // Not with your face in a tree.
    if (settings.trees) {
      applyScale();
      trees.update(player.x, player.y, Infinity);
      const { x, y } = player;
      for (let i = 0; i < 80; i++) {
        const nx = x + Math.cos(i * 2.4) * i * 0.08, ny = y + Math.sin(i * 2.4) * i * 0.08, dx = w.x - nx, dy = w.y - ny, long = Math.hypot(dx, dy) || 1;
        if (terrain.sample(nx, ny).wet > -0.05 || trees.countNear(nx, ny, 0.9) || trees.countNear(nx + dx / long * 1.5, ny + dy / long * 1.5, 1.2) || trees.countNear(nx + dx / long * 3.5, ny + dy / long * 3.5, 1.2)) continue;
        player.x = nx; player.y = ny;
        break;
      }
    }
    if (!params.has('yaw')) yaw = Math.atan2(player.x - w.x, player.y - w.y);
    if (!params.has('pitch')) pitch = { meadow: -0.12, giants: 0.12, mesas: 0.04, hoodoos: 0.03, arch: 0.08, tors: 0.03, columns: 0.08, stacks: 0.05, falls: 0.08, whale: 0.03, mammoths: -0.02 }[w.kind];
  }
}
if (toIce) {
  // Sound ice or the shore, by the nearest thin ice over deep water, or by a weak spot in what looks sound.
  const away = num('away', toFlaw ? 20 : 12) / settings.metresPerTile, from = { x: player.x, y: player.y };
  const flawed = (x: number, y: number) => flawedAt(x, y, expedition.stats.daysTraveled, 0);
  const thinAt = (x: number, y: number) => { const s = terrain.sample(x, y); return freezes(terrain, s) ? thinnessAt(s, x, y) : null; };
  for (let r = 0, found = false; !found && r < 3000; r += 3) for (let a = 0; !found && a < Math.PI * 2; a += 3 / Math.max(3, r)) {
    const x = from.x + Math.cos(a) * r, y = from.y + Math.sin(a) * r;
    if (toFlaw) {
      if (flawed(x, y) > 5) continue;
      const thin = thinAt(x, y);
      if (thin === null || Math.abs(thin) > 0.05) continue;
    } else if ((thinAt(x, y) ?? 0) < 0.45) continue;
    for (let b = 0; !found && b < Math.PI * 2; b += Math.PI / 8) {
      const dx = Math.cos(b) * away, dy = Math.sin(b) * away, there = thinAt(x + dx, y + dy);
      if (away && (there === null ? terrain.sample(x + dx, y + dy).wet > 0 : there > 0.1 || (toFlaw && flawed(x + dx, y + dy) < HOLDS.running))) continue;
      found = true;
      player.x = x + dx; player.y = y + dy;
      if (!params.has('yaw')) yaw = Math.atan2(dx, dy);
      if (!params.has('pitch')) pitch = -0.2;
    }
  }
}
if (params.get('near') === 'water') {
  // The nearest bank with fish within a cast of it, facing them.
  const m = settings.metresPerTile, fishy = (x: number, y: number) => holdsFish(terrain, x, y, m, settings.verticalScale), from = { x: player.x, y: player.y };
  for (let r = 0, found = false; !found && r < 3000; r += 8) for (let a = 0; !found && a < Math.PI * 2; a += 8 / Math.max(8, r)) {
    const x = from.x + Math.cos(a) * r, y = from.y + Math.sin(a) * r;
    if (!fishy(x, y)) continue;
    for (let b = 0; !found && b < Math.PI * 2; b += Math.PI / 8) for (let d = 0; !found && d < 30; d += 0.2) {
      const dx = Math.cos(b), dy = Math.sin(b);
      if (terrain.sample(x + dx * d, y + dy * d).wet > -0.02) continue;
      if (fishy(x + dx * (d - 6 / m), y + dy * (d - 6 / m))) {
        found = true;
        const from = params.has('canoe') ? d - 6 / m : d; // or out on the water, in it
        player.x = x + dx * from; player.y = y + dy * from;
        if (!params.has('yaw')) yaw = Math.atan2(dx, dy);
        if (!params.has('pitch')) pitch = params.has('canoe') ? -0.1 : -0.27; // past the bow
      }
      break;
    }
  }
}
// Which way the ground falls here, and how steeply, over a stride or two either way.
function hillside(x: number, y: number) {
  const reach = 0.25, h = (a: number, b: number) => expedition.ground(a, b).height * settings.verticalScale;
  const over = 2 * reach * settings.metresPerTile;
  const east = (h(x - reach, y) - h(x + reach, y)) / over, south = (h(x, y - reach) - h(x, y + reach)) / over, steep = Math.hypot(east, south);
  return { steep, downhill: steep > 1e-6 ? { x: east / steep, y: south / steep } : { x: 0, y: 0 } };
}
if (params.has('slope')) {
  // The brow of the nearest slope that steep which goes down 20 m or more.
  const wanted = Math.tan(THREE.MathUtils.degToRad(num('slope', 55))), from = { x: player.x, y: player.y }, dry = (x: number, y: number) => terrain.sample(x, y).wet <= 0;
  // Up (-1) or down (1) the hill from a spot, to where it eases off.
  const follow = (x: number, y: number, way: number) => {
    for (let i = 0; i < 400; i++) {
      const { steep, downhill } = hillside(x, y);
      if (steep < 0.6 || !dry(x, y)) break;
      x += downhill.x * way * 0.2; y += downhill.y * way * 0.2;
    }
    return { x, y, height: terrain.sample(x, y).height };
  };
  for (let r = 0, found = false; !found && r < 3000; r += 8) for (let a = 0; !found && a < Math.PI * 2; a += 8 / Math.max(8, r)) {
    const x = from.x + Math.cos(a) * r, y = from.y + Math.sin(a) * r;
    if (!dry(x, y) || hillside(x, y).steep < wanted) continue;
    const brow = follow(x, y, -1), foot = follow(x, y, 1);
    if (brow.height - foot.height < 20 || !dry(brow.x, brow.y)) continue;
    found = true;
    player.x = brow.x; player.y = brow.y;
    if (!params.has('yaw')) yaw = Math.atan2(brow.x - x, brow.y - y);
    if (!params.has('pitch')) pitch = -0.5;
  }
}
if (/^(ankle|wrist)$/.test(params.get('injury') ?? '')) expedition.injury = { kind: params.get('injury') as Injury['kind'], left: MENDS, splinted: false };
let toStand = /^(trader|chief|hunter|elder)(:|$)/.exec(params.get('near') ?? '')?.[1] as 'trader' | 'chief' | 'hunter' | 'elder' | undefined;
if (/^(village|homestead|trader|chief|hunter|elder)(:|$)/.test(params.get('near') ?? '')) {
  // The nearest village or homestead (of a nation, if named), `away` metres out from it the way its way in faces, facing it.
  const [named, nation] = params.get('near')!.split(':') as ['village' | 'homestead' | 'trader' | 'chief' | 'hunter' | 'elder', string | undefined];
  const size = named === 'homestead' || named === 'elder' ? 'homestead' : 'village';
  for (let radius = 400; radius < (size === 'village' ? 4000 : 1200); radius *= 1.6) {
    const found = settlements!.near(player.x, player.y, radius, [size]).filter(s => !nation || s.nation === nation)
      .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))[0];
    if (!found) continue;
    const away = (found.reach + num('away', 30)) / settings.metresPerTile, ux = Math.sin(found.facing), uy = Math.cos(found.facing);
    player.x = found.x + ux * away; player.y = found.y + uy * away;
    if (!params.has('yaw')) yaw = Math.atan2(ux, uy);
    break;
  }
}
if (/^road(:|$)/.test(params.get('near') ?? '')) {
  const want = Number(params.get('near')!.split(':')[1] ?? 1);
  for (let radius = 200, found = false; !found && radius < 2000; radius *= 1.6) {
    let best = Infinity;
    for (const road of roads.near(player.x, player.y, radius)) for (let s = 20; s < road.along[road.along.length - 1] - 20; s += 4) {
      const miss = Math.abs(roads.kept(road, s) - want);
      if (miss >= best) continue;
      const p = spotAlong(road, s);
      best = miss; found = true;
      [player.x, player.y] = [p.x, p.y];
      if (!params.has('yaw')) yaw = Math.atan2(-p.dx, -p.dy);
    }
  }
}

// Whether you'd be standing on stonework here, such as a ford, rather than in
// whatever's under it. Stones lying underwater don't keep you dry.
const onStone = (x: number, y: number) => {
  const top = player.fly ? null : solids.floorAt(x * settings.metresPerTile, y * settings.metresPerTile, player.feet + 0.3);
  if (top === null) return false;
  const s = terrain.sample(x, y);
  return s.wet <= 0 || top > s.waterLevel * settings.verticalScale - 0.15;
};
// Or dry-shod, running over the water on the Water Striders (striders.ts).
const striders = new Striders();
// Or in midair, having stepped off something over it (dropping.ts).
const dropping = new Dropping();
const isDry = (x: number, y: number) => striders.isUp || dropping.isAirborne || onStone(x, y);
expedition.dryFooting = isDry;
expedition.skimming = () => striders.isUp;

// Where your eyes come to, standing (or swimming, or afloat) here; `bare` is that without any stonework.
function floorHeight(x: number, y: number) {
  const s = expedition.ground(x, y);
  if (expedition.hasCanoe && s.wet > 0 && !onStone(x, y)) {
    const eye = Canoes.waterline(s.waterLevel * settings.verticalScale, s.height * settings.verticalScale) + Canoes.seatedEye;
    return { s, eye, bare: eye };
  }
  const eye = s.wet > 0
    ? Math.max(s.height * settings.verticalScale + EYE_HEIGHT, s.waterLevel * settings.verticalScale + (striders.isUp ? EYE_HEIGHT : SWIM_EYE))
    : s.height * settings.verticalScale + raisedAt(x, y) + EYE_HEIGHT - (isSnowy(s) && !expedition.isIce(x, y) ? SNOW_SINK * (settlements?.growth(x, y) ?? 1) : 0); // trodden hard where people live
  // Standing on stonework, if there's any underfoot within a step's reach.
  const stone = solids.floorAt(x * settings.metresPerTile, y * settings.metresPerTile, player.feet);
  return { s, eye: stone === null ? eye : Math.max(eye, stone + EYE_HEIGHT), bare: eye };
}

let paddleEffort = 0; // 0 to 1, how hard you're paddling
const paddler = Object.assign(new Paddling(), { afloat: false });
const velocity = { x: 0, y: 0 }; // metres per second, east and south
let wedged = 0;                  // seconds you've been pushing against stone you're jammed up against, getting nowhere
const WEDGED = 1.5;              // and how long before you're let through it
const drift = { x: 0, y: 0 };    // and what a river's current adds to it when you're wading or swimming
const gait = new Gait();
const stick = new WalkingStick();
scene.add(stick.group);
const footprints = new Footprints();
scene.add(footprints.mesh);

// Press a print into soft ground under the foot that just landed.
function leavePrint(ground: Ground) {
  const kind = ground === 'snow' || ground === 'sand' || ground === 'mud' ? ground : null;
  if (!kind) return;
  const m = settings.metresPerTile, vs = settings.verticalScale;
  const side = Math.floor(gait.stepsTaken) % 2 ? 1 : -1;
  const x = player.x * m + Math.cos(yaw) * 0.11 * side, z = player.y * m - Math.sin(yaw) * 0.11 * side;
  const h = (dx: number, dz: number) => terrain.sample((x + dx) / m, (z + dz) / m).height * vs + ruins.raised(x + dx, z + dz);
  const normal = new THREE.Vector3(h(-0.3, 0) - h(0.3, 0), 0.6, h(0, -0.3) - h(0, 0.3)).normalize();
  footprints.add(new THREE.Vector3(x, h(0, 0), z), yaw, normal, kind, clock);
}
const sound = new Sound();
sketchMap.hear = (what, amount) => sound.instrument(what, amount);
sketchMap.here = () => ({ x: player.x, y: player.y });
sketchMap.dropPin = (x, y) => { journey.addLandmark(x, y, '', expedition.stats.daysTraveled); persist(); };
sketchMap.deletePin = id => { journey.removePin(id); persist(); };
sketchMap.isCovered = () => isPaused();
const wildlife = new Wildlife(asItIs, seed, sound), herdSound = new HerdSound(sound), murmur = new Murmur(sound);
const flocks = new Flocks(asItIs, seed), birds = new Birds();
scene.add(birds.group);
// A bird's call, heard from where you are: geese carry furthest.
flocks.onCall = (what, x, z) => {
  const m = settings.metresPerTile, dx = x - player.x * m, dz = z - player.y * m, d = Math.hypot(dx, dz) || 1;
  const far = what === 'honk' ? 500 : what === 'flurry' ? 80 : 280;
  sound.call(what, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d * 0.8, Math.max(0, 1 - d / far) ** 1.6);
};
scene.add(wildlife.group);
// Browsers allow sound only after a click or a key.
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => sound.start(), true);

// What a footstep lands on here.
function groundUnderfoot(): Ground {
  const s = terrain.sample(player.x, player.y), m = settings.metresPerTile;
  if (striders.isUp) return 'shallows';
  if (onStone(player.x, player.y)) return 'stone';
  if (expedition.isIce(player.x, player.y)) return 'ice';
  if (s.wet > 0) return (s.waterLevel - s.height) * settings.verticalScale > 0.35 ? 'wading' : 'shallows';
  const biome = terrain.biomeOf(s);
  if (isSnowy(s)) return 'snow';
  if (roads.underfoot(player.x, player.y) > 0.5 || onCityPaving(player.x, player.y) || ruins.paves(player.x * m, player.y * m)) return 'stone';
  // This fall's leaves, crisp unless it's raining.
  if (expedition.foliage.leaves === 'bare' && s.wet < -0.015
    && litterAt(grass.broadleaves(player.x, player.y, LITTER_REACH / m), player.x, player.y, m).thick > 0.35) {
    return expedition.conditions(player.x, player.y).weather.type.match(/rain|storm|snow|blizzard/) ? 'wet leaves' : 'dry leaves';
  }
  if (biome === 'mountains') return 'rock';
  if (biome === 'desert' || biome === 'beach') return 'sand';
  if (biome === 'swamp' || s.wet > -0.15) return 'mud';
  return biome === 'forest' ? 'leaves' : 'grass';
}

// The ambient sound's view of the surroundings: sampled in rings around you a
// few times a second, since it changes slowly.
let heard: Pick<Surroundings, 'river' | 'rapids' | 'still' | 'surf' | 'wooded' | 'barren'> = { river: 0, rapids: 0, still: 0, surf: 0, wooded: 0, barren: false };
let heardAt = 0;
let cover = 0; // how well what grows about you would hide you, crouched: 0 to 1
function listen() {
  let river = 0, rapids = 0, still = 0, surf = 0, total = 0;
  for (const r of [0, 1, 3, 6, 10]) {
    for (let i = 0; i < (r ? 8 : 1); i++) {
      const a = i * Math.PI / 4, x = player.x + Math.cos(a) * r, y = player.y + Math.sin(a) * r;
      const s = expedition.ground(x, y), w = 1 / (1 + r * 0.4); // ice is silent
      total += w;
      if (s.wet <= 0) continue;
      if (s.elev < 0.33) { surf += w; continue; }
      const f = terrain.flow(x, y), flowing = Math.hypot(f.x, f.y);
      river += w * flowing; still += w * (1 - flowing);
      if (flowing) rapids += w * currentAt(terrain, x, y, settings.walkSpeed, settings.metresPerTile, settings.verticalScale).rough;
    }
  }
  const norm = (v: number) => Math.min(1, v / total * 4);
  const falls = expedition.snow.lying ? 0 : roarAt(wonderModels.fallAway(player.x * settings.metresPerTile, player.y * settings.metresPerTile)); // frozen, it's silent
  const at = terrain.sample(player.x, player.y), biome = terrain.biomeOf(at);
  const wooded = { forest: 1, swamp: 0.8, plains: 0.4, hills: 0.3 }[biome as string] ?? 0;
  cover = settings.grass && !onStone(player.x, player.y) && roads.underfoot(player.x, player.y) < 0.5
    ? coverFrom(coverAt(terrain, at, player.x, player.y, 0, expedition.snow.lying, expedition.foliage.leaves)) : 0;
  heard = { river: norm(river), rapids: Math.max(norm(rapids), falls), still: norm(still), surf: norm(surf), wooded,
    barren: !!cityAt(player.x, player.y) || isSnowy(at) || biome === 'desert' || biome === 'mountains' };
}
let strokesHeard = 0;
let winded = 0; // 0 to 1, from exertion()
let runningNow = false;
const windedEl = document.getElementById('winded')!, underEl = document.getElementById('under')!, hurtEl = document.getElementById('hurt')!;
// The distance counter. It counts every move, flying included, unlike the
// expedition's miles traveled, which pause while you fly.
let milesCounted = save?.milesCounted ?? (save ? save.expedition.stats.milesTraveled - (save.countFrom ?? 0) : 0);

// --- Input ---
const keys = new Set<string>();
const overlay = document.getElementById('start')!;
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.target instanceof HTMLInputElement) return;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  if (!e.repeat && e.code === 'KeyP') setPaused(!paused);
  else if (!e.repeat && e.code === 'Escape') {
    if (performance.now() - freedAt < 300) return; // it has freed the mouse and paused already
    if (!paused && seated) standUp();
    else if (!paused && expedition.action) expedition.cancelAction();
    else setPaused(!paused);
  }
  if (isPaused()) return;
  if (e.code === 'Tab' && hud.isJournalOpen() && !isListening()) {
    e.preventDefault(); // or the browser moves its focus along the buttons
    if (!e.repeat) hud.nextJournalTab();
    return;
  }
  // Trying to walk gets you up.
  if (!e.repeat && WALK_KEYS.has(e.code)) { if (seated) standUp(); else if (isResting()) expedition.cancelAction(); }
  if (!e.repeat) act(e.code);
  keys.add(e.code);
});
addEventListener('keyup', e => {
  // macOS never sends keyup for keys released while Cmd is held.
  if (e.key === 'Meta') keys.clear(); else keys.delete(e.code);
});
addEventListener('blur', () => { if (!autorun) setPaused(true); });

function act(code: string) {
  if (swept || isFalling() || isListening() || isHeld()) return;
  if (briefing) {
    if (code === 'Enter' && briefing.isTaking && weatherFx.sheltered) { takeAllGear(); return; } // in the tent
    if (!briefing.allows(code)) return;
  }
  if (striders.isUp && (code === 'KeyC' || code === 'KeyB')) { hud.say('You can’t do that on the water.'); return; }
  if (code === 'KeyQ') { hud.toggleJournal(); syncMouse(); return; }
  if (code === 'KeyN') { hud.toggleCompass(); return; }
  if (code === 'KeyT') { milesCounted = 0; return; }
  if (code === 'KeyL') { toggleLantern(); return; }
  if (code === 'KeyJ') { flyToWaypoint(); return; }
  if (code === 'KeyF') { if (flight) return; player.fly = !player.fly; expedition.cancelAction(); return; }
  if (code === 'KeyM') { hud.toggleMap(); syncMouse(); return; }
  if (code === 'KeyK') { toggleMouseLook(); return; }
  if (code === 'KeyI') { hud.togglePack(); syncMouse(); return; }
  if (code === 'Digit1') { handleRifle(); return; }
  if (code === 'Digit2') { soundCoil(); return; }
  if (code === 'Digit3') { toggleLenses(); return; }
  if (code === 'Digit4') { toggleGem(); return; }
  if (code === 'KeyX') { crouch(); return; }
  if (code === 'KeyE') { eat(); return; }
  if (code === 'KeyG') { giveGift(); return; }
  const ids = { KeyC: ['build_campfire'], KeyV: ['survey'], KeyB: ['build_canoe', 'build_rack', 'build_trap', 'build_shelter', 'pitch_tent'] }[code];
  if (!ids || player.fly) return;
  // The same key or button again stops the action.
  if (expedition.action && ids.includes(expedition.action.id)) { expedition.cancelAction(); return; }
  if (heldFish.isUp) { hud.say('Your hands are busy.'); return; }
  const { x, y } = player;
  let refusal: string | null = null;
  if (code === 'KeyC') refusal = makeCamp();
  if (code === 'KeyB') {
    if (expedition.canoeOption(x, y) !== 'build') refusal = workCanoe();
    else if (camp && inCamp(x, y)) refusal = 'The Commodore won’t have trees cut in his camp.';
    else if (expedition.unfinishedRack(x, y)) refusal = workRack();
    else if (expedition.unfinishedLeanTo(x, y)) refusal = raiseShelter('leanTo');
    else void chooseBuild();
  }
  if (code === 'KeyV') {
    refusal = expedition.startSurvey(x, y);
    if (!refusal) {
      spyglassFov = SPYGLASS_FOV;
      aimGlass();
      sketch.survey(x, y);
      if (isLookout(x, y, (a, b) => { const s = terrain.sample(a, b); return Math.max(s.height, s.waterLevel); })) {
        takeBearings('from high ground', null);
        reckonAhead();
      }
    }
  }
  if (refusal) hud.say(refusal);
}

// --- Building a canoe, a smoking rack or a trap ---
// Where something goes that's built or set down just ahead of you, lying across your way, so you stand at its side.
function justAhead(metres: number) {
  const reach = metres / settings.metresPerTile;
  return { fx: player.x - Math.sin(yaw) * reach, fy: player.y - Math.cos(yaw) * reach };
}
const NO_ROOM = 'There’s no room for it here. Find open, dry ground.';
const isOpen = (fx: number, fy: number) => expedition.ground(fx, fy).wet <= 0 && raisedAt(fx, fy) <= 0.1
  && solids.floorAt(fx * settings.metresPerTile, fy * settings.metresPerTile, Infinity) === null;

// Builds, carries or sets down a canoe. Returns why not, if it can't.
function workCanoe(): string | null {
  const { fx, fy } = justAhead(CANOE_DISTANCE), option = expedition.canoeOption(player.x, player.y);
  if ((option === 'build' || option === 'set_down') && !isOpen(fx, fy)) return NO_ROOM;
  const refusal = expedition.startCanoe(player.x, player.y, fx, fy, yaw + Math.PI / 2);
  if (!refusal) wince('wrist');
  return refusal;
}

function workRack(): string | null {
  const { fx, fy } = justAhead(RACK_DISTANCE), m = settings.metresPerTile, { x, y } = player;
  const near = (spots: { x: number; y: number }[], reach: number) => spots.some(s => Math.hypot(s.x - fx, s.y - fy) * m < reach);
  const begun = expedition.unfinishedRack(x, y), refusal = expedition.rackRefusal(x, y);
  if (refusal) return refusal;
  if (!begun && (!isOpen(fx, fy) || (settings.trees && trees.blocks(fx, fy, 1.1, m)) || near(expedition.fires, 2) || near(expedition.racks, 2.5))) return NO_ROOM;
  const said = expedition.startRack(x, y, fx, fy, yaw);
  if (!said) wince('wrist');
  if (!said && !begun) debris.relay(fx, fy, 1.6 / m);
  return said;
}

// Where a trap would go, and why it can't, if it can't.
function trapSpot() {
  const { fx, fy } = justAhead(TRAP_DISTANCE), m = settings.metresPerTile;
  const near = (spots: { x: number; y: number }[], reach: number) => spots.some(s => Math.hypot(s.x - fx, s.y - fy) * m < reach);
  const full = !isOpen(fx, fy) || expedition.isIce(fx, fy) || (settings.trees && trees.blocks(fx, fy, 0.6, m)) || near(expedition.fires, 2) || near(expedition.racks, 2) || near(expedition.traps, 1.5);
  return { fx, fy, refusal: expedition.setRefusal(fx, fy) ?? (full ? NO_ROOM : null) };
}

function setTrap(): string | null {
  const { fx, fy, refusal } = trapSpot();
  if (refusal) return refusal;
  if (!inventory.take('trap')) return null;
  expedition.setTrap(fx, fy, yaw);
  debris.relay(fx, fy, 1 / settings.metresPerTile);
  sound.barter();
  persist();
  return null;
}

// The trap still set under the pointer (screen position), if in reach.
const trapUnder = (sx: number, sy: number) => player.fly ? null : trapModels.pick(reachFor(sx, sy));

function takeUpTrap(trap: Trap) {
  const refusal = expedition.takeUpTrap(trap, inventory.count('trap'));
  if (refusal) { hud.say(refusal); return; }
  inventory.add('trap');
  sound.barter();
  persist();
}
expedition.rabbitsFeed = (x, y) => rabbitsFeed(terrain, seed, x, y, settings.metresPerTile, herds.shuns);
expedition.onTrapMade = () => { inventory.add('trap'); persist(); };

// Builds a lean-to over your bed, or goes on with one, or pitches your tent there. The bed, pack and
// seat move to suit it. Returns why not, if it can't.
function raiseShelter(kind: 'leanTo' | 'tent'): string | null {
  const { x, y } = player, m = settings.metresPerTile, { camp } = expedition;
  const refusal = kind === 'tent' ? expedition.tentRefusal(x, y) : expedition.leanToRefusal(x, y);
  if (refusal || !camp) return refusal;
  const begun = kind === 'leanTo' ? expedition.unfinishedLeanTo(x, y) : null, own = camp.fire && { x: camp.fire.x * m, z: camp.fire.y * m };
  let said: string | null;
  if (begun) said = expedition.startLeanTo(x, y, begun, begun.open);
  else {
    const spot = findShelterSpot(own, { x: camp.x * m, z: camp.y * m, heading: camp.heading }, { x: x * m, z: y * m }, { height: drawnAt, isClear: clearForCamp(camp.fire) });
    if (!spot) return `There’s no room by your bed for a ${kind === 'tent' ? 'tent' : 'lean-to'}. Camp on flatter, more open ground.`;
    const layout = {
      x: spot.x / m, y: spot.z / m, heading: spot.heading, packX: spot.packX / m, packY: spot.packZ / m, packFacing: spot.packFacing,
      seat: { x: spot.seat!.x / m, y: spot.seat!.z / m, facing: spot.seat!.facing, kind: camp.seat?.kind ?? (expedition.hasFirewood(x, y) ? 'log' as const : 'stone' as const) },
    };
    said = kind === 'tent' ? expedition.pitchTent(x, y, layout, spot.open) : expedition.startLeanTo(x, y, layout, spot.open);
    if (!said) debris.relay(layout.x, layout.y, 2.2 / m);
  }
  if (!said) { wince('wrist'); persist(); }
  return said;
}

// Every shelter there is, for drawing.
function sheltersUp(): Map<LeanTo | Pitched, Standing> {
  const { camp } = expedition, all = new Map<LeanTo | Pitched, Standing>(expedition.leanTos.map(({ leanTo: l }) => [l, { x: l.x, y: l.y, heading: l.heading, open: l.open, built: l.built, kind: 'leanTo' }]));
  if (camp?.tent && camp.tent.built >= 1) all.set(camp.tent, { x: camp.x, y: camp.y, heading: camp.heading, ...camp.tent, kind: 'tent' });
  return all;
}

// The fire or ashes by a finished lean-to under the pointer (screen position), if it's in reach and your camp isn't there already.
function leanToUnder(sx: number, sy: number) {
  if (player.fly || seated || bed) return null;
  const hit = campShelters.pickInside(reachFor(sx, sy)), found = hit && expedition.leanTos.find(l => l.leanTo === hit), own = expedition.camp?.fire;
  return found && found.leanTo.built >= 1 && !(own && own.x === found.ring.x && own.y === found.ring.y) ? found.ring : null;
}

function campInLeanTo(ring: NonNullable<ReturnType<typeof leanToUnder>>) {
  const refusal = expedition.action ? 'Your hands are busy.' : expedition.campIn(player.x, player.y, ring);
  if (refusal) hud.say(refusal);
}

// With nothing beside you to go on with, you choose which to build, or to set a trap you've made.
async function chooseBuild() {
  const { x, y } = player, boat = expedition.canoeRefusal(x, y), rack = expedition.rackRefusal(x, y), inCamp = expedition.isInCamp(x, y);
  const carried = inventory.count('trap'), trap = expedition.trapRefusal(x, y, carried);
  if (boat && rack && trap && !carried && !inCamp) { hud.say(boat.replace('build a canoe', 'build anything')); return; }
  const choice = (id: string, name: string, note: string, days: number, refusal: string | null, share = 0) => {
    const hours = Math.round(days * 24);
    return { id, name, count: '', note, progress: days && days * 24 < 0.75 ? 'Half an hour' : hours ? `${hours} hour${hours === 1 ? '' : 's'}` : '',cost: refusal ?? '', share, unavailable: refusal !== null };
  };
  const chosen = await ask({
    title: 'What will you build?', text: [], cancel: true,
    choices: [
      choice('leanTo', 'Lean-to', 'Goes over your bed, open to the fire, and keeps off rain, snow and wind. You leave it behind, but can come back to it.', expedition.leanToDays(x, y) ?? LEAN_TO_DAYS, expedition.leanToRefusal(x, y)),
      ...(inventory.has('tent') ? [choice('tent', 'Pitch your tent', 'Goes over your bed, and is warmer than a lean-to. It’s packed up with your camp.', PITCH_DAYS, expedition.tentRefusal(x, y))] : []),
      choice('canoe','Canoe', 'For rivers and lakes too deep to wade.', CANOE_WORK_DAYS, boat),
      choice('rack', 'Smoking rack', `Smokes up to ${RACK_HOLDS} pieces of raw meat overnight, to keep for weeks. The smell may draw predators to camp.`, RACK_WORK_DAYS, rack),
      { ...choice('trap', 'Rabbit trap', 'To set near a warren overnight. You can carry three.', TRAP_WORK_DAYS, trap, expedition.trapBegun), count: carried ? `You have ${carried}` : '' },
      ...(carried ? [choice('set', 'Set a trap', 'Just in front of you. While it’s unsprung, you can click it to take it up again.', 0, trapSpot().refusal)] : []),
    ],
  });
  const refusal = chosen === 'leanTo' || chosen === 'tent' ? raiseShelter(chosen) : chosen === 'canoe' ? workCanoe() : chosen === 'rack' ? workRack() : chosen === 'trap' ? expedition.startTrap(player.x, player.y, inventory.count('trap')) : chosen === 'set' ? setTrap() : null;
  if (chosen === 'trap' && !refusal) wince('wrist');
  if (refusal) hud.say(refusal);
  syncMouse();
}

// The finished rack under the pointer (screen position), if in reach.
const rackUnder = (sx: number, sy: number) => player.fly ? null : racks.pick(reachFor(sx, sy));
let rackUsedAt = -Infinity;

// What you'd cook next, if you've anything raw: fish first, as it goes bad sooner.
const rawFood = () => inventory.has('fish') ? 'fish' : inventory.has('meat') ? 'meat' : null;

// Hangs your raw meat and fish on an empty rack, the oldest first, or takes down what's on it.
function useRack(rack: Rack) {
  const now = performance.now();
  if (now - rackUsedAt < DOUBLE_CLICK) return;
  if (rackState(rack) === 'empty') {
    const refusal = rawFood() ? expedition.hangRefusal(rack) : 'You’ve no raw meat to smoke.';
    if (refusal) { hud.say(refusal); return; }
    const fish = inventory.takeOldest('fish', RACK_HOLDS); // first, as it goes bad sooner
    expedition.hang(rack, inventory.takeOldest('meat', RACK_HOLDS - fish.length), fish);
  } else {
    if (expedition.action) { hud.say('Your hands are busy.'); return; }
    const { smoked, raw, fish } = expedition.takeDown(rack);
    if (smoked) inventory.add('smoked', smoked);
    inventory.putBack('meat', raw);
    if (fish?.smoked) inventory.add('smokedFish', fish.smoked);
    if (fish) inventory.putBack('fish', fish.raw);
  }
  rackUsedAt = now;
  sound.barter();
  persist();
}

// What clicking a rack does, and how long what's on it has to go.
function rackLabel(rack: Rack): string {
  const state = rackState(rack), named = (meat: number, fish: number) => !fish ? 'meat' : meat ? 'meat and fish' : 'fish';
  if (state === 'empty') return `Hang ${named(inventory.count('meat'), inventory.count('fish'))} to smoke`;
  const { fish = 0 } = rack, what = named(rack.hung.length - fish, fish);
  if (state === 'done') return `Take smoked ${what}`;
  const hours = Math.max(1, Math.round((SMOKE_DAYS - rack.days) * 24));
  return `Take down ${what}, still raw\nSmoked in about ${hours === 1 ? 'an hour' : `${hours} hours`}`;
}

function toggleLantern() {
  const { stats } = expedition;
  if (stats.worklightLantern > 0) stats.worklightOn = !stats.worklightOn;
}

function toggleLenses() {
  if (!expedition.stats.artifacts.includes('night_lenses')) return;
  lensesUniform.value = lensesUniform.value ? 0 : 1;
  sound.instrument('hinge', 60);
}

// The Shrieking Coil: every animal that can hear it runs, and birds take off.
function soundCoil() {
  if (!expedition.stats.artifacts.includes('shrieking_coil')) return;
  if (!expedition.soundCoil()) { hud.say('The coil is still. It takes a day to gather itself again.'); return; }
  const m = settings.metresPerTile, x = player.x * m, z = player.y * m;
  sound.coil();
  herds.rout(x, z, COIL_HEARD);
  flocks.startle(x, z, COIL_HEARD, m);
  persist();
}

// The Water Striders, if you have them: whether they're holding you up. `fast`: you're getting somewhere.
function stride(dt: number, running: boolean, fast: boolean) {
  const { x, y } = player;
  if (!expedition.stats.artifacts.includes('water_striders') || player.fly || expedition.hasCanoe || climb || swept || knocked || dropping.isAirborne) { striders.drop(); return; }
  const wet = expedition.ground(x, y).wet > 0 && !onStone(x, y);
  const now = striders.update(dt, { wet, calm: wet && isCalm(terrain, x, y, settings.metresPerTile, settings.verticalScale), running, fast });
  if (now === 'sunk') sound.stroke(); // the splash
}

// The Landmark Gem, while it's out: the light in it moves towards the nearest landmark, or peak or lake the
// directions use, that would still earn you renown. With none in reach it sinks to the middle and dims.
const gem = { out: false, x: 0, y: 0, bright: 0, beat: 0, target: null as { x: number; y: number } | null, lookAt: 0 };
const GEM = { reaches: [60, 130, 280], fast: 0.7, slow: 3, far: 70 }; // tiles; seconds to a beat close by, and from `far` tiles off
if (params.has('gem')) gem.out = expedition.stats.artifacts.includes('landmark_gem');
function toggleGem() {
  if (!expedition.stats.artifacts.includes('landmark_gem')) return;
  Object.assign(gem, { out: !gem.out, x: 0, y: 0, bright: 0, beat: 0, lookAt: 0 });
  sound.instrument(gem.out ? 'take' : 'stow');
}
function tendGem(dt: number) {
  if (!gem.out || !dt) return;
  if (clock >= gem.lookAt || clock < gem.lookAt - 1) {
    gem.lookAt = clock + 0.5;
    const off = (l: { x: number; y: number }) => Math.hypot(l.x - player.x, l.y - player.y);
    gem.target = null;
    for (const reach of GEM.reaches) {
      const left = [...landmarks.near(player.x, player.y, reach).map(landmarkFind), ...routeNaturals(player.x, player.y, reach).map(naturalFind).filter(f => off(f) <= reach)]
        .filter(f => !renown.isDiscovered(f.id));
      if (left.length) { gem.target = left.reduce((a, b) => off(a) <= off(b) ? a : b); break; }
    }
  }
  const { target } = gem;
  let x = 0, y = 0, near = 0; // where the light is drawn to, and how near what draws it is, 0 to 1
  if (target) {
    const dx = target.x - player.x, dy = target.y - player.y, far = Math.hypot(dx, dy) || 1;
    x = (dx * Math.cos(yaw) - dy * Math.sin(yaw)) / far;
    y = (dx * Math.sin(yaw) + dy * Math.cos(yaw)) / far;
    near = 1 - Math.min(1, far / GEM.far);
  }
  const ease = 1 - Math.exp(-5 * dt);
  gem.x += (x - gem.x) * ease;
  gem.y += (y - gem.y) * ease;
  gem.bright += ((target ? 1 : 0.35) - gem.bright) * ease;
  gem.beat = (gem.beat + dt / THREE.MathUtils.lerp(GEM.slow, GEM.fast, near)) % 1;
}
const gemLight = () => ({ x: gem.x, y: gem.y, glow: gem.bright * (0.84 + 0.16 * Math.cos(gem.beat * Math.PI * 2)) });

// --- Crouching, and hiding from animals (stealth.ts) ---
// Only the camera comes down: player.eye stays at standing height, so that
// where you can walk is the same.
let crouching = false;
let low = 0; // 0 upright to 1 crouched, easing between

// Why you can't crouch here, or null.
function mustStand(): string | null {
  const s = expedition.ground(player.x, player.y);
  if (expedition.hasCanoe) return 'You can’t crouch with the canoe.';
  if (climb || (s.wet > 0 && !onStone(player.x, player.y) && (s.waterLevel - s.height) * settings.verticalScale > WADING)) return 'You can’t crouch in deep water.';
  return null;
}
function crouch() {
  if (player.fly || isHelpless() || bed || seated) return;
  const refusal = crouching ? null : mustStand();
  if (refusal) hud.say(refusal); else crouching = !crouching;
}

// How plainly animals see and hear you now, whatever's between you.
function myPresence(weather: WeatherEvent): Presence {
  const paddling = paddler.afloat;
  // Which way you're looking, for wolves stalking you; nowhere with your eyes shut.
  // (You look along -z turned by yaw: as a heading, that's yaw turned half round.)
  const facing = isHelpless() || repose.lids > 0.5 ? undefined : Math.atan2(-Math.sin(yaw), -Math.cos(yaw));
  return { facing, ...presence({
    speed: isHelpless() ? 0 : paddling ? paddleEffort * settings.walkSpeed * 0.6 : Math.hypot(velocity.x, velocity.y),
    walk: settings.walkSpeed, running: runningNow, low: bed || seated ? 1 : low, ground: groundUnderfoot(), cover,
    dark: THREE.MathUtils.clamp((1 - env.daylight) / 0.7, 0, 1), lamp: expedition.stats.worklightOn, weather,
    water: Math.max(heard.river, heard.rapids, heard.surf), veiled: expedition.stats.artifacts.includes('hunters_veil'),
  }) };
}
// How much of you shows from an animal's eye: none past a hill or a wall, less past trees.
herds.sight = (x, y, z) => {
  const m = settings.metresPerTile, to = camera.position, from = { x, y, z };
  if (!canSee(from, to, herds.surface!, 2)) return 0;
  const d = Math.hypot(to.x - x, to.y - y, to.z - z) || 1;
  if (solids.strike(from, { x: (to.x - x) / d, y: (to.y - y) / d, z: (to.z - z) / d }, d) !== null) return 0;
  return settings.trees ? pastTrunks(trees.between(to.x / m, to.z / m, x / m, z / m, 0.1, m)) : 1;
};

// --- The rifle ---
const rifle = new Rifle(inventory), rifleView = new RifleView(), smoke = new Gunsmoke();
const workView = new WorkView(), heldFish = new HeldFish(), nearView = new NearView();
scene.add(rifleView.group, workView.group, heldFish.group, smoke.mesh);
nearView.lightWith(scene, lantern);
if (params.has('rifle')) rifle.toggle();
const RIFLE_RANGE = 350, EARSHOT = 300; // metres: how far a ball carries, and the bang puts animals to flight
const COIL_HEARD = 400; // metres off that animals hear the Shrieking Coil
const WADING = 0.6;                     // metres of water you can still shoot from
const LANTERN = lantern.color.clone(), MUZZLE_FLASH = new THREE.Color('#ffc070');
let flash = 0;                          // 1 as it fires, falling to 0

// Why your hands aren't free for it, or null. It's lowered until they are.
function handsFull(): string | null {
  const s = expedition.ground(player.x, player.y);
  if (player.fly) return 'Land first (F).';
  if (expedition.hasCanoe) return 'You need both hands for the canoe.';
  if (climb || (!isDry(player.x, player.y) && s.wet > 0 && (s.waterLevel - s.height) * settings.verticalScale > WADING)) return 'You can’t use the rifle in deep water.';
  return expedition.action || heldFish.isUp || isHelpless() || isFalling() || bed || seated ? 'Your hands are busy.' : null;
}

// Brings it out, or puts it away.
function handleRifle() {
  const refusal = (rifle.out ? null : handsFull()) ?? rifle.toggle();
  if (refusal) hud.say(refusal);
}

// A straight piece of a ball's path (Leg in rifle.ts).
interface ShotLeg { ray: THREE.Ray; start: number; length: number }

// What a ball flying along `legs` meets first, if anything: on which leg, and how far along it.
function strikeAlong(legs: ShotLeg[]) {
  const m = settings.metresPerTile;
  const top = (x: number, z: number) => {
    const s = terrain.sample(x / m, z / m);
    return s.wet > 0 ? s.waterLevel * settings.verticalScale : herds.surface!(x, z);
  };
  for (const leg of legs) {
    const { origin: from, direction: dir } = leg.ray;
    let far = castToGround(from, dir, leg.length, top)?.distance ?? leg.length, wood = false;
    const block = solids.strike(from, dir, far), stone = block !== null;
    far = block ?? far;
    if (settings.trees) for (let d = leg.start ? 0 : 0.5; d < far; d += 0.12) {
      const x = from.x + dir.x * d, z = from.z + dir.z * d;
      if (!trees.blocks(x / m, z / m, 0, m) || from.y + dir.y * d > top(x, z) + 6) continue; // over the top of it
      far = d; wood = true;
    }
    const person = settlementModels.villagerOn(leg.ray, far);
    if (person) far = person.distance;
    const hit = settings.animals ? hitAnimal(herds.live.values(), from, dir, far) : null;
    if (hit) far = hit.distance;
    if (hit || person || far < leg.length) return { leg, far, wood, stone, hit, person: hit ? null : person };
  }
  return null;
}

// Pulls the trigger. The ball gets where it's going at once, but falls on the
// way (ballPath() in rifle.ts), and stops at whatever it meets first: ground,
// water, stone, a tree trunk or an animal.
function fireRifle() {
  const from = camera.position.clone(), aim = camera.getWorldDirection(new THREE.Vector3());
  const legs: ShotLeg[] = ballPath(from, aim, RIFLE_RANGE).map(({ from: a, dir: d, start, length }) =>
    ({ ray: new THREE.Ray(new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(d.x, d.y, d.z)), start, length }));
  if (camp && (inCamp(player.x, player.y) || legs.some(l => camp!.villagerOn(l.ray, l.length)))) {
    hud.say('You can’t shoot here. Those are your own people.');
    return;
  }
  const misfires = Math.random() < misfireChance(expedition.stats.wetPenalty);
  if (!rifle.fire(misfires)) return;
  if (misfires) { fizzle(); return; }
  const m = settings.metresPerTile, struck = strikeAlong(legs), distance = struck ? struck.leg.start + struck.far : Infinity;
  answerForShot(legs, struck?.person ?? null, distance);

  flash = 1;
  smoke.shot(rifleView.muzzle, rifleView.pan, aim);
  sound.shot();
  herds.startle(from.x, from.z, EARSHOT);
  flocks.startle(from.x, from.z, EARSHOT, m);
  if (struck) {
    const { leg, far, wood, stone, hit } = struck, dir = leg.ray.direction, at = leg.ray.at(far, new THREE.Vector3());
    if (hit) {
      herds.wound(hit.herd, hit.animal, hit.zone, dir.x, dir.z, from.x, from.z);
      sound.slap(distance / 340 + 0.08, 0, Math.max(0.15, 1 - distance / 200));
      smoke.kickUp(at, dir, [0.32, 0.2, 0.15], 0.5);
    } else {
      const x = at.x / m, y = at.z / m, s = terrain.sample(x, y), { r, g, b } = ground.groundColor(s);
      const earth: [number, number, number] = [r * 0.8 + 0.08, g * 0.8 + 0.08, b * 0.8 + 0.08];
      if (struck.person) smoke.kickUp(at, dir, earth);
      else if (wood) smoke.plume(at, dir, [0.4, 0.3, 0.2], distance);
      else if (stone) smoke.plume(at, dir, [0.42, 0.42, 0.4], distance);
      else if (s.wet > 0 && !expedition.isIce(x, y)) smoke.plume(at, dir, [0.8, 0.86, 0.9], distance, true);
      else smoke.plume(at, dir, s.wet > 0 || isSnowy(s) ? [0.8, 0.86, 0.9] : earth, distance);
    }
  }
  if (!inventory.has('cartridges')) hud.say('That was your last cartridge.');
  persist();
}

// Your powder was damp, and it didn't go off. No animal minds the click. You're told why at most once a day.
let toldDamp = -Infinity; // the day you last were
function fizzle() {
  smoke.fizzle(rifleView.pan, camera.position);
  sound.misfire();
  const today = expedition.stats.daysTraveled, said: string[] = [];
  if (today - toldDamp >= 1) { toldDamp = today; said.push('A misfire. Your powder’s damp, and won’t be reliable till you’ve dried off.'); }
  if (!inventory.has('cartridges')) said.push('That was your last cartridge.');
  if (said.length) hud.say(said.join(' '));
  persist();
}

// What a shot costs you with the peoples: a little with any within earshot,
// more with those it frightens, and much with those of anyone it hits. far is
// how many metres along `legs` the ball got.
function answerForShot(legs: ShotLeg[], struckDown: ReturnType<typeof settlementModels.villagerOn>, far: number) {
  // (A village plagued by wolves is glad to hear one.)
  const { origin } = legs[0].ray, nations = new Set(settlementModels.within(origin.x, origin.z, VILLAGE_EARSHOT).filter(s => !wolvesAt(s)).map(s => s.nation));
  for (const n of nations) relations.changeRegard(n, OFFENCE.gunfire);
  const someone = (v: Villager, nation: NationId) => ({ nation, woman: v.person.who.woman, child: !!v.person.who.child, role: v.role, as: v.person.who.role, fluency: relations.fluency(nation) });
  if (struckDown) {
    const { village, villager } = struckDown, who = someone(villager, village.nation);
    village.wound(villager);
    relations.changeRegard(village.nation, OFFENCE.wounding);
    sound.outcry(far / 340 + 0.15, Math.max(0.2, 1 - far / 250), who.woman || who.child);
    tell(titleOf(who), struck(who));
    return;
  }
  const passed = legs.filter(l => l.start < far)
    .flatMap(l => settlementModels.passedBy(l.ray, Math.min(l.length, far - l.start), NEAR_MISS).map(p => ({ ...p, along: l.start + p.along })))
    .filter(p => !p.villager.hurt);
  for (const n of new Set(passed.map(p => p.village.nation))) relations.changeRegard(n, OFFENCE.nearMiss);
  const nearest = passed.sort((a, b) => a.along - b.along)[0];
  if (!nearest) return;
  const who = someone(nearest.villager, nearest.village.nation);
  tell(titleOf(who), missed(who, Math.random).lines);
  hearFrom(nearest.village, nearest.site.id, nearest.villager);
}

// --- Harvesting what you've killed ---
const HARVEST_REACH = 3.5; // metres from your eye

// The dead animal under the pointer (screen position), if in reach and you're not at work on one.
function carcassUnder(sx: number, sy: number) {
  if (player.fly || !settings.animals || expedition.action?.id === 'harvest') return null;
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1), camera);
  return fallenUnder([...herds.live.values(), inTraps], ray.ray.origin, ray.ray.direction, HARVEST_REACH);
}

function harvest(animal: Animal) {
  const s = expedition.ground(player.x, player.y);
  const deep = s.wet > 0 && !onStone(player.x, player.y) && (s.waterLevel - s.height) * settings.verticalScale > WADING;
  const refusal = deep ? 'The water’s too deep to work in.' : expedition.startHarvest(player.x, player.y, animal);
  if (refusal) hud.say(refusal);
}

// Done: the meat and pelt go in your pack, and bones and blood are left where it lay.
expedition.onHarvested = carcass => {
  const animal = carcass as Animal, { meat, also = {} } = HARVEST[animal.kind], pelts = peltsOf(animal.kind, expedition.stats.daysTraveled);
  const trap = [...trapped].find(([, a]) => a === animal)?.[0];
  if (trap) {
    if (trap.state !== 'caught') return;
    trap.state = 'broken';
  } else if (!herds.take(animal)) return;
  const { x, z } = middleOf(animal), m = settings.metresPerTile;
  inventory.add('meat', meat);
  inventory.add('pelts', pelts);
  for (const [item, n] of Object.entries(also)) inventory.add(item as Item, n);
  remains.add({ x, z, heading: animal.heading, side: animal.side, size: animal.rig.shoulder, kind: animal.kind, day: expedition.stats.daysTraveled }, herds.surface!, expedition.ground(x / m, z / m).wet > 0);
  persist();
};

// --- Rabbit traps ---
// The rabbits lying in traps near you, drawn and harvested like any other kill.
const trapped = new Map<Trap, Animal>();
const inTraps = { holes: [], animals: [], fallen: [] as Animal[] };
const RABBITS_SEEN = 200, WRECK_SEEN = 5; // metres: of a rabbit in a trap, and from which you make out what became of one

function tendTraps() {
  const m = settings.metresPerTile, metresOff = (t: Trap) => Math.hypot(t.x - player.x, t.y - player.y) * m;
  for (const trap of trapped.keys()) if (trap.state !== 'caught' || !expedition.traps.includes(trap) || metresOff(trap) > RABBITS_SEEN) trapped.delete(trap);
  for (const trap of expedition.traps) {
    if (trap.state !== 'caught' || trapped.has(trap) || metresOff(trap) > RABBITS_SEEN) continue;
    const { x, z } = spotOn(trap.x * m, trap.y * m, trap.heading, RABBIT_AT.x, -RABBIT_AT.z);
    trapped.set(trap, herds.layDead('rabbit', x, z, trap.heading + RABBIT_AT.turned, m, settings.verticalScale));
  }
  inTraps.fallen = [...trapped.values()];
  trapModels.update(expedition.traps, m, drawnAt, player.x * m, player.y * m);
  if (isHelpless() || repose.lids > 0 || player.fly || !expedition.traps.some(t => t.state === 'raided' && !t.told && metresOff(t) < WRECK_SEEN)) return;
  for (const t of expedition.traps) if (t.state === 'raided') t.told = true; // one is enough, if it got at several
  tell('A wrecked trap', ['It looks like a large animal got at this trap. It may still be in the area.']);
  persist();
}

// For testing: a trap in each state.
let toTraps = params.has('traps');
function layTraps() {
  toTraps = false;
  const m = settings.metresPerTile;
  (['set', 'caught', 'broken', 'raided'] as const).forEach((state, i) => {
    const across = (i - 1.5) * 2.6, ahead = 5;
    expedition.traps.push({ x: player.x + (Math.cos(yaw) * across - Math.sin(yaw) * ahead) / m, y: player.y + (-Math.sin(yaw) * across - Math.cos(yaw) * ahead) / m, heading: yaw, state, due: false });
  });
}

// For testing: the nearest animal, dead at your feet.
let toRack = num('rack', 0); // and a smoking rack, with this much meat on it
let toKill = params.has('kill');
function layOneDead() {
  const m = settings.metresPerTile, x = player.x * m, z = player.y * m;
  const all = [...herds.live.values()].flatMap(herd => herd.animals.filter(a => a.under < 0).map(a => ({ herd, a, d: Math.hypot(a.x - x, a.z - z) })));
  const nearest = all.sort((p, q) => p.d - q.d)[0];
  if (!nearest) return;
  toKill = false;
  const { herd, a } = nearest;
  Object.assign(a, { x: x - Math.sin(yaw) * 2, z: z - Math.cos(yaw) * 2, heading: yaw + Math.PI / 2 });
  herds.wound(herd, a, 'head', -Math.sin(yaw), -Math.cos(yaw), x, z);
}

// --- What's written in the City ---
// The inscription on a statue's plinth, or the message on the wall, under the pointer (screen position), if in reach.
function inscriptionUnder(sx: number, sy: number) {
  if (player.fly) return null;
  const { ray, far } = reachFor(sx, sy);
  for (const city of cities) { const found = city.inscriptionUnder(ray, far); if (found) return found; }
  return null;
}

// What the last to leave the City painted there: where they went, and the way to the first ruins after it.
function readMessage() {
  const { from, to, way, first } = journey.readMessage();
  if (first) buildRuins(); // the next ruins are out there now
  persist();
  tell(MESSAGE.title, [
    `“We, the living sons and daughters of ${from}, carry its heart to ${to}. Seek us.`,
    `“${way.join(' ')}”`,
    ...(first ? ['You copy the directions into your journal.'] : []),
  ]);
}

// --- Reaching places on the quest ---
function reachQuestPlace(at: Arrival) {
  const { stats } = expedition;
  const left = journey.carvings(at.id), gained = creditPlace(at.id);
  if (at.isCapital) { // a city speaks for itself
    if (at.id === 'capital') hud.finishQuest(journey.questLog[0].title, journey.questLog[1].title);
    persist();
    return;
  }
  hud.announce(at.name, [
    withRenown(`You’ve reached the ruins of ${at.name}.`, gained),
    ...(at.label ? [`You note it in your journal as ${at.name}, ${at.label}.`] : []),
    `Day ${Math.floor(stats.daysTraveled) + 1}. You’ve traveled ${stats.milesTraveled.toFixed(1)} miles.`,
    ...(left > 0 ? [left > 1 ? `${left} inscriptions among the stones tell the way to the next landmark. Search the ruins for them.` : 'One inscription among the stones tells the way to the next landmark. Search the ruins for it.'] : []),
  ]);
  persist();
}

// --- Carvings and artifacts in the ruins ---
const REACH = 4; // metres from your eye to something you can read or pick up

// The carving or artifact under the pointer (screen position), if in reach.
function ruinThingAt(sx: number, sy: number) {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1), camera);
  ray.far = REACH;
  const hit = ruins.pick(ray);
  return hit && hit.distance <= REACH ? hit : null;
}

// --- Camp ---
const drawn = drawnHeight(terrain);
const drawnAt = (x: number, z: number) => drawn(x / settings.metresPerTile, z / settings.metresPerTile) * settings.verticalScale;
const seeGround = () => { herds.drawn = drawnGround(asItIs, 60_000); }; // animals go everywhere: don't remember it all
seeGround();
herds.surface = (x, z) => herds.drawn!(x / settings.metresPerTile, z / settings.metresPerTile).height * settings.verticalScale;

// --- The expedition's camp, and the Commodore's briefing (expeditionCamp.ts, briefing.ts) ---
let camp: CampInWorld | null = null;
let briefing: Briefing | null = null;
let isBriefed = false; // whether he's begun: he waits for you to come in
/** You're walking in to be briefed: you can look about, but your feet know the way (`walkIn`). */
const isArriving = () => briefing !== null && !isBriefed;
/** The Commodore's talking, in a box that needs the cursor. */
const isListening = () => (briefing !== null && isBriefed && !briefing.isTaking) || isReporting;
let isReporting = false; // the same, when you report to him at the City
let isDecorated = true;  // false while he pins a medal on you
let sentBack: Blackout | null = null; // for straying from the City before you've reported
/** You can't move or look about, for the medal, or while your view's black. */
const isHeld = () => !isDecorated || (sentBack !== null && !sentBack.isLifting);
function raiseCamp() {
  camp?.remove();
  camp = null;
  if (isAtCity()) {
    if (campStage) campStage = 'gone';
    camp = new CampInWorld(cityPitch!, settings.metresPerTile, pitchGround!.level * settings.verticalScale, landView, solids);
    camp.camp.showGear(new Set(GIFTS.map(g => g.id).filter(id => inventory.hasHad(id))));
    camp.camp.showMedal(journey.muster === 'arrived');
    scene.add(camp.group);
    return;
  }
  if (!landing || !campGround || campStage === 'gone') return;
  camp = new CampInWorld(landing, settings.metresPerTile, campGround.level * settings.verticalScale, landView, solids);
  camp.camp.showGear(briefing?.taken ?? null);
  if (isArriving()) camp.camp.turnAway();
  scene.add(camp.group);
}
if (campStage === 'briefing') {
  briefing = new Briefing(GEAR);
  if (!params.has('hour')) expedition.hour = 9; // it's always given in the morning, even in a save from when time passed meanwhile
}
raiseCamp();
if (camp && (briefing || /^(camp|tent|citycamp)$/.test(params.get('near') ?? '') || (!save && !placed))) {
  const at = camp as CampInWorld, { x, z, ...facing } = briefing ? at.start : isAtCity() ? at.atDoor : params.get('near') === 'tent' ? at.briefingSpot : at.outside;
  player.x = x / settings.metresPerTile; player.y = z / settings.metresPerTile;
  if (!params.has('yaw') && !toFace) yaw = facing.yaw;
  if (!params.has('pitch') && !toFace) pitch = facing.pitch;
}

const titleCard = isArriving() ? new TitleCard('Chapter I', CITY_NAME, overlay) : null; // you set off as it lifts
const WALK_IN = { pace: 2.4, atMost: 45 }; // metres a second, and seconds, after which you're put there, in case something's in the way
const walkingIn = { next: 1, for: 0 }; // which point of the way you're making for, past the last once you're there, and for how many seconds
// How fast to go, and which way, in metres a second, to follow the way in.
function walkIn(dt: number): { x: number; y: number } {
  if (titleCard && !titleCard.update(dt)) return { x: 0, y: 0 };
  const way = camp?.wayIn ?? [], m = settings.metresPerTile, last = way.length - 1;
  const off = () => { const to = way[walkingIn.next]; return { x: to.x - player.x * m, y: to.z - player.y * m }; };
  if ((walkingIn.for += dt) > WALK_IN.atMost && walkingIn.next <= last) {
    player.x = way[last].x / m; player.y = way[last].z / m;
    walkingIn.next = last + 1;
  }
  while (walkingIn.next <= last && Math.hypot(off().x, off().y) < (walkingIn.next < last ? 0.6 : 0.1)) walkingIn.next++;
  if (walkingIn.next > last) return { x: 0, y: 0 };
  const { x, y } = off(), far = Math.hypot(x, y), pace = walkingIn.next < last ? WALK_IN.pace : Math.min(WALK_IN.pace, 0.25 + far * 2);
  return { x: x / far * pace, y: y / far * pace };
}

function beginBriefing() {
  isBriefed = true;
  keys.clear();
  syncMouse(); // it needs the cursor
  showSpeech(PASSAGES, 'Done', () => {
    sound.hush();
    if (!briefing) return;
    briefing.isTaking = true;
    hud.announce(TAKE_THEM.title, TAKE_THEM.lines, 36_000); // till you take something, or leave
    syncMouse();
  }, overlay, page => sound.orate(page.lines));
}
// Everything's yours, whether you took it or not.
function endBriefing() {
  briefing = null;
  campStage = 'standing';
  camp?.camp.showGear(null);
  persist();
}
function takeAllGear() {
  GEAR.filter(g => !briefing?.taken.has(g.id)).forEach((g, i) => camp?.camp.handOver(g.id, i * 0.12));
  endBriefing();
  tell(FAREWELL.title, FAREWELL.lines);
  sound.orate(FAREWELL.lines);
}

// You have it now, and are told how it's used. The last of it sends you on your way.
function takeGear(gear: Gear) {
  if (!briefing) return;
  briefing.take(gear.id);
  camp?.camp.handOver(gear.id);
  if (!briefing.isDone) { tell(gear.title, gear.lines); return; }
  endBriefing();
  tell(gear.title, [...gear.lines, ...FAREWELL.lines]);
  sound.orate(FAREWELL.lines);
}

// What's under the pointer (screen position) in the camp, if in reach: someone, or something in the commodore's tent.
function campThingUnder(sx: number, sy: number) {
  if (!camp || isArriving() || player.fly || seated || bed || camp.distanceTo(camera.position.x, camera.position.z) > 120) return null;
  const { ray, far } = reachFor(sx, sy), person = camp.villagerOn(ray, far);
  // From inside, you can look at anything in the tent without walking over to it.
  const found = camp.thingOn(ray, person?.distance ?? (camp.isInTent(camera.position.x, camera.position.z) ? 12 : far));
  if (found?.gear) return briefing?.isTaking || journey.muster === 'reported' ? { gear: found.gear } : null;
  return found?.thing ? { thing: found.thing } : person ? { person: person.villager } : null;
}

const spokenTo = new Map<string, number>(); // how often you've spoken to each in the camp, by who they are
// Whether a click had anything to do with the camp.
function clickCamp(sx: number, sy: number): boolean {
  const at = campThingUnder(sx, sy);
  if (at?.gear) { if (briefing) takeGear(at.gear); else takeGift(at.gear); return true; }
  if (at?.thing) { tell('The Commodore’s tent', at.thing.lines); return true; }
  if (!at?.person || !camp) return false;
  if (at.person === camp.camp.commodore && journey.muster === 'arrived') { reportToHim(); return true; }
  const { role } = at.person, times = spokenTo.get(role) ?? 0, said = campTalk(role, times, isAtCity());
  spokenTo.set(role, times + 1);
  camp.camp.attend(at.person);
  tell(said.title, said.lines);
  if (at.person === camp.camp.commodore) sound.orate(said.lines); else sound.hush();
  return true;
}

// --- The end of the first chapter: the expedition catches up with you at the City (cityCamp.ts) ---
let isRoused = true;                    // false from when they come till you wake to hear it
let arrivalIn: number | null = null;    // seconds till you're told they're here, once you've heard reveille
const TOLD_AFTER = { bugle: 4.5, news: 11 }; // seconds after you wake, or if you're told something else first

// They come in the last hour of a night you sleep in the City, while your eyes are shut.
function expectExpedition() {
  const { action } = expedition;
  if (journey.muster !== 'waiting' || action?.id !== 'rest' || cityAt(player.x, player.y)?.id !== 'capital') return;
  if (action.durationDays <= 2 / 24 || action.durationDays - action.progressDays > 1 / 24) return; // a rest by day, or not near dawn yet
  journey.expeditionCame();
  // What you'd left where they now are is moved aside.
  for (const thing of [...expedition.canoes, ...expedition.racks, ...expedition.traps]) Object.assign(thing, pitchGround!.aside(thing.x, thing.y));
  expedition.fires = expedition.fires.filter(f => !inCityCamp(f.x, f.y));
  expedition.ashes = expedition.ashes.filter(a => !inCityCamp(a.x, a.y));
  raiseCamp();
  trees.clear();
  if (settings.trees) trees.update(player.x, player.y, Infinity);
  debris.clear();
  grass.replant(pitchGround!.x, pitchGround!.y, PITCH_REACH + 1);
  isRoused = false;
  persist();
}

// You wake to a bugle outside the walls, and soon after you're told why. `isTold` if you're being told something else meanwhile.
function rouse(isTold: boolean) {
  isRoused = true;
  const m = settings.metresPerTile, dx = pitchGround!.x * m - camera.position.x, dz = pitchGround!.y * m - camera.position.z;
  sound.reveille((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.hypot(dx, dz) * 0.7);
  arrivalIn = isTold ? TOLD_AFTER.news : TOLD_AFTER.bugle;
}

function reportToHim() {
  if (!camp) return;
  isReporting = true;
  camp.camp.attend(camp.camp.commodore);
  keys.clear();
  syncMouse(); // it needs the cursor
  showSpeech(WELCOME, 'Done', () => {
    sound.hush();
    isReporting = isDecorated = crouching = false; // you stand up straight for it
    camera.near = NEAR_HIM;
    camera.updateProjectionMatrix();
    camp?.pinMedal(new THREE.Vector3(camera.position.x, player.eye, camera.position.z));
    syncMouse();
  }, overlay, page => sound.orate(page.lines));
}

// Holds your eyes on him while he pins it on, and then you have it.
function watchHim(dt: number) {
  if (isDecorated) return;
  const at = camp?.watching;
  if (at) {
    const to = at.sub(camera.position), off = Math.atan2(-to.x, -to.z) - yaw, k = 1 - Math.exp(-dt * 4);
    yaw += Math.atan2(Math.sin(off), Math.cos(off)) * k;
    pitch += (Math.max(-0.65, Math.atan2(to.y, Math.hypot(to.x, to.z))) - pitch) * k;
    return;
  }
  isDecorated = true;
  camera.near = NEAR;
  camera.updateProjectionMatrix();
  journey.report();
  inventory.add('medal');
  camp?.camp.showMedal(false);
  persist();
}

function takeGift({ id, title, lines }: Gear) {
  const gift = GIFTS.find(g => g.id === id);
  if (!gift || inventory.hasHad(gift.id)) return; // even once the goods are all gone
  inventory.add(gift.id, gift.id === 'goods' ? GOODS : 1);
  camp?.camp.handOver(id);
  tell(title, lines);
  persist();
}

// Till you've reported, you can't go far from the City: your view goes black, and you're back where you should be.
let isTethered = false; // once you've been within reach of it, so that an old game far away goes on from there
function keepToCity(dt: number) {
  sentBack?.update(dt);
  if (sentBack?.isGone) sentBack = null;
  const { muster } = journey;
  if (sentBack || !muster || muster === 'reported') return;
  if (Math.hypot(player.x - theCity.ground.x, player.y - theCity.ground.y) <= TETHER) { isTethered = true; return; }
  if (!isTethered || !dt || dead || player.fly || isHelpless() || isFalling() || climb || bed || seated) return;
  expedition.cancelAction();
  keys.clear();
  sentBack = new Blackout(muster === 'arrived' ? 'Reporting for duty, sir!' : 'My orders are to await the expedition’s arrival within the city.', overlay, goBack);
}

function goBack() {
  const m = settings.metresPerTile, x = player.x * m, z = player.y * m;
  for (const herd of [...herds.live.values()]) if (herd.mode === 'stalk') herds.sendOff(herd, x, z, m, 260);
  // A canoe you're out in is left on the nearest shore.
  if (expedition.hasCanoe && terrain.sample(player.x, player.y).wet > 0 && !onStone(player.x, player.y)) {
    const shore = washUp(terrain, player.x, player.y, (a, b) => solids.floorAt(a * m, b * m, Infinity) === null && !(settings.trees && trees.blocks(a, b, 1, m))) ?? lastAshore;
    expedition.beach(shore.x, shore.y, paddler.heading);
    paddler.afloat = false;
  }
  const city = cities[cityGrounds.indexOf(theCity)], [inX, inZ] = city.place(0, 86); // just inside the south gate
  const to = camp && isAtCity() ? camp.atDoor : { x: inX, z: inZ, yaw: theCity.turn, pitch: 0 };
  player.x = to.x / m; player.y = to.z / m;
  yaw = to.yaw; pitch = to.pitch;
  velocity.x = velocity.y = drift.x = drift.y = struggle = winded = 0;
  player.feet = groundAt(to.x, to.z);
  player.eye = floorHeight(player.x, player.y).eye;
  lastAshore.x = player.x; lastAshore.y = player.y;
  sketch.startAfresh(player.x, player.y);
  persist();
}

// Everyone in it goes about their day. Once you've come to the first waypoint it's struck, when you can't see it go.
function tendCamp(dt: number) {
  if (arrivalIn !== null && !isResting() && (arrivalIn -= dt) <= 0) {
    arrivalIn = null;
    if (journey.muster === 'arrived') tell('The expedition has arrived', ['Report to the Commodore’s tent.']);
  }
  if (!camp) return;
  const m = settings.metresPerTile, x = player.x * m, z = player.y * m;
  if (briefing) {
    if (isArriving() && !isPaused() && walkingIn.next >= camp.wayIn.length && camp.camp.turnToYou(dt)) beginBriefing();
    camp.camp.commodore.person.act = isListening() ? 'talk' : 'stand';
  }
  camp.update(dt, clock, env.daylight, player.fly ? null : camera.position, x, z);
  watchHim(dt);
  const wasInTent = weatherFx.sheltered;
  weatherFx.sheltered = camp.isInTent(camera.position.x, camera.position.z);
  if (briefing?.isTaking && wasInTent && !weatherFx.sheltered) {
    const { title, lines } = briefing.forgotten;
    tell(title, lines);
    sound.orate(lines);
  }
  // Out of camp without it all, you find you have it after all, and nobody says a word.
  if (briefing?.isTaking && !inCamp(player.x, player.y)) endBriefing();
  if (isAtCity()) return; // that one stays
  if (briefing || !journey.isUnderWay || !(repose.lids === 1 || (camp.distanceTo(x, z) > 150 && !camp.isInView(camera)))) return;
  camp.remove();
  camp = null;
  campStage = 'gone';
  weatherFx.sheltered = false;
  grass.replant(landing!.x, landing!.y, 8);
  persist();
}

// Whether a spot, in metres, is clear ground to lay camp out on: off anything standing, in the water or
// built, and off every other fire and its lean-to. `own` is the fire you're camping by.
function clearForCamp(own: { x: number; y: number } | null) {
  const m = settings.metresPerTile, others = <T extends { x: number; y: number }>(all: T[]) => all.filter(a => !own || a.x !== own.x || a.y !== own.y);
  const taken = [
    ...others([...expedition.fires, ...expedition.ashes]).map(f => ({ x: f.x * m, z: f.y * m, r: 0.95 })),
    ...expedition.racks.map(r => ({ x: r.x * m, z: r.y * m, r: 1.5 })),
    ...expedition.canoes.flatMap(c => [-1.8, -0.9, 0, 0.9, 1.8].map(along => ({ ...spotOn(c.x * m, c.y * m, c.heading, 0, along), r: 0.9 }))),
    ...expedition.leanTos.filter(l => others([l.ring]).length).flatMap(({ leanTo: l }) => [-0.8, 0, 0.8].map(along => ({ ...spotOn(l.x * m, l.y * m, l.heading, 0, along), r: 1.1 }))),
  ];
  return (px: number, pz: number) => terrain.sample(px / m, pz / m).wet <= 0 && solids.floorAt(px, pz, Infinity) === null && ruins.raised(px, pz) < 0.1
    && !(settings.trees && trees.blocks(px / m, pz / m, 0.25, m)) && !taken.some(t => Math.hypot(t.x - px, t.z - pz) < t.r);
}

// Makes camp just ahead: a fire if there's wood, with your bedroll and pack
// on clear ground round it. By a fire already lit, you only lay those out, the
// way they were before if nothing's in the way. In a camp whose fire has burned
// out, you only light that again. Returns why not, or null.
function makeCamp(): string | null {
  const { x, y } = player, m = settings.metresPerTile, reach = FIRE_DISTANCE / m;
  const refusal = camp && inCamp(x, y) ? 'You’re in camp already. Set out first.' : expedition.campRefusal(x, y);
  if (refusal) return refusal;
  if (expedition.canRelight(x, y)) {
    const own = expedition.camp!.fire!;
    return solids.floorAt(own.x * m, own.y * m, Infinity) !== null ? 'There’s something in the way of the fire.' : expedition.relight(x, y);
  }
  const lit = expedition.fireToCampBy(x, y);
  const hasFire = lit !== null || expedition.hasFirewood(x, y);
  let fx = x - Math.sin(yaw) * reach, fy = y - Math.cos(yaw) * reach;
  // Near where a fire burned before, you build on it, and from anywhere about a lean-to, on the one it's by.
  const byLeanTo = expedition.ashes.find(a => a.leanTo && Math.min(Math.hypot(a.x - x, a.y - y), Math.hypot(a.leanTo.x - x, a.leanTo.y - y)) * m < REACH);
  const old = hasFire && !lit ? byLeanTo ?? expedition.ashesNear(fx, fy) : null;
  const at = lit ?? old;
  if (at) ({ x: fx, y: fy } = at);
  if (solids.floorAt(x * m, y * m, player.feet) !== null
    || (hasFire && !lit && (solids.floorAt(fx * m, fy * m, Infinity) !== null || raisedAt(fx, fy) > 0.1))) {
    return 'There’s something in the way. Make camp on open ground.';
  }
  // Where there's a lean-to, the bed goes back in it.
  if (at?.leanTo) return expedition.startCamp(x, y, fx, fy, at.leanTo);
  const isClear = clearForCamp(at), before = lit?.layout;
  if (before?.seat && isClear(before.seat.x * m, before.seat.y * m) && isClear(before.packX * m, before.packY * m) && [-0.9, 0, 0.9].every(along => {
    const p = spotOn(before.x * m, before.y * m, before.heading, 0, along);
    return isClear(p.x, p.z);
  })) return expedition.startCamp(x, y, fx, fy, before);
  const spot = findCampSpot({ x: fx * m, z: fy * m }, { x: x * m, z: y * m }, hasFire, { height: drawnAt, isClear, cover: (px, pz) => rainKeptOff({ x: px / m, y: pz / m }) });
  if (!spot) return 'There’s no room here to lay out your bedroll. Find flatter, more open ground.';
  const said = expedition.startCamp(x, y, fx, fy, {
    x: spot.x / m, y: spot.z / m, heading: spot.heading, packX: spot.packX / m, packY: spot.packZ / m, packFacing: spot.packFacing,
    ...(spot.seat && { seat: { x: spot.seat.x / m, y: spot.seat.z / m, facing: spot.seat.facing, kind: expedition.hasFirewood(x, y) ? 'log' : 'stone' } }),
  });
  if (!said) debris.relay(spot.x / m, spot.z / m, 2 / m); // nothing lies under your bed
  return said;
}

// --- Sitting down to make something (crafting.ts) ---
// You click the seat in camp, sit, and choose what to work on. Only the camera
// goes to the seat: you get up where you stood. The clock keeps its own pace,
// and you can look about. Esc or a walking key gets you up.
const SITTING = { eye: SEAT_HEIGHT + 0.72, down: 1.3, up: 0.8, pitch: -0.3 }; // metres above the ground, seconds, and radians down to your work
let seated: { eye: THREE.Vector3; aside: THREE.Vector3; yaw: number; from: { yaw: number; pitch: number }; now: 'sitting' | 'choosing' | 'working' | 'rising' } | null = null;
let satDown = 0; // 0 standing to 1 seated
let toCamp = params.has('camp') && !expedition.camp; // for testing
let toShelter = (['leanTo', 'tent'] as const).find(kind => kind === params.get('shelter')) ?? null; // likewise
if (toShelter === 'tent' && !inventory.has('tent')) inventory.add('tent');

// The open side of the lean-to or tent over your bed, or of the frame of one you've begun.
const mouthOfCamp = () => expedition.bedOpens ?? (expedition.camp && expedition.unfinishedLeanTo(expedition.camp.x, expedition.camp.y)?.open) ?? null;

// How far aside you swing on the way from a spot, in metres, to one in your camp's shelter, to keep off the post at its corner (`swingOut`).
function roundThePost(from: THREE.Vector3, to: { x: number; z: number }): THREE.Vector3 {
  const { camp } = expedition, open = mouthOfCamp(), m = settings.metresPerTile;
  if (!camp || !open) return new THREE.Vector3();
  const out = new THREE.Vector3(Math.cos(camp.heading) * open, 0, -Math.sin(camp.heading) * open);
  const place = (p: { x: number; z: number }) => {
    const dx = p.x - camp.x * m, dz = p.z - camp.y * m;
    return { across: dx * out.x + dz * out.z, along: dz * out.x - dx * out.z };
  };
  return out.multiplyScalar(swingOut(place(from), place(to)));
}

// Keeps your eyes under the roof of a shelter you're in, so that you stoop to get in and out, and
// lets things be nearer them there without being cut away.
let stoop = 0; // metres
function stoopUnder(dt: number) {
  const most = player.fly ? null : campShelters.eyesAt(camera.position, !!(bed || seated));
  stoop = Math.max(most === null ? 0 : camera.position.y - most, stoop * Math.exp(-dt * 8));
  if (stoop < 0.001) stoop = 0;
  camera.position.y -= stoop;
  const near = most === null ? NEAR : NEAR_ROOF;
  if (camera.near === near || camera.near === NEAR_HIM) return;
  camera.near = near;
  camera.updateProjectionMatrix();
}

// Your bed, seat or pack under the pointer (screen position), if in reach.
const campUnder = (sx: number, sy: number) => {
  if (player.fly || seated || bed) return null;
  const ray = reachFor(sx, sy);
  ray.far = Math.min(ray.far, campShelters.pick(ray)?.distance ?? Infinity); // not through the roof over it
  return campModel.pick(ray);
};

function sitDown() {
  const seat = expedition.camp?.seat, m = settings.metresPerTile;
  if (!seat || seated) return;
  const refusal = expedition.action ? 'Your hands are busy.' : expedition.craftRefusal(player.x, player.y);
  if (refusal) { hud.say(refusal); return; }
  const x = seat.x * m, z = seat.y * m;
  velocity.x = velocity.y = 0;
  seated = { eye: new THREE.Vector3(x, drawnAt(x, z) + SITTING.eye, z), aside: roundThePost(camera.position, { x, z }), yaw: seat.facing, from: { yaw, pitch }, now: 'sitting' };
}

function standUp() {
  if (!seated || seated.now === 'rising') return;
  seated.now = 'rising';
  if (expedition.craft) { expedition.cancelAction(); persist(); }
}

async function chooseWork() {
  if (!seated) return;
  seated.now = 'choosing';
  const pelts = inventory.count('pelts'), plural = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
  const picked = await ask({
    title: 'What will you work on?', cancel: 'Get up',
    text: [pelts ? `You have ${plural(pelts, 'pelt')}.` : 'You have no pelts. Hunt, and harvest what you kill.'],
    // What you can make, and your clothes, whether or not they want mending. A bedroll you have never does.
    choices: PROJECT_IDS.filter(id => id === 'splint' ? (expedition.injury && !expedition.injury.splinted) || workshop.progress(id).used : workshop.task(id) || workshop.condition(id)).map(id => {
      const task = workshop.task(id), { hours, used } = workshop.progress(id), count = workshop.condition(id) ?? '';
      if (!task) return { id, ...ITEMS[id], count, share: 0, unavailable: true, progress: 'Needs no mending', cost: '' };
      const todo = used ? `${Math.floor(hours + 1e-6)} of ${task.hours} hours done` : `${task.hours} hours`;
      return {
        id, ...ITEMS[id], count, share: workshop.share(id), unavailable: workshop.isShort(id),
        progress: task.mending ? `Mending: ${todo}` : todo,
        cost: used ? `${used} of ${plural(task.count, 'pelt')} used` : plural(task.count, 'pelt'),
        discard: used && !task.mending ? { id: `abandon:${id}`, label: `Abandon the ${ITEMS[id].name.toLowerCase()}` } : undefined,
      };
    }),
  });
  if (!seated || seated.now !== 'choosing') return;
  const abandoned = PROJECT_IDS.find(id => picked === `abandon:${id}`);
  if (abandoned) {
    const { hours, used } = workshop.progress(abandoned), done = Math.floor(hours + 1e-6);
    const sure = await ask({
      title: `Abandon the ${ITEMS[abandoned].name.toLowerCase()}?`, confirm: 'Abandon it', cancel: 'Keep it',
      text: [`You’ll get back ${plural(used, 'pelt')}${done ? `, but lose ${plural(done, 'hour')} of work` : ''}.`],
    });
    if (sure !== null) { workshop.abandon(abandoned); persist(); }
    return chooseWork();
  }
  const chosen = picked as ProjectId | null;
  const refusal = chosen && expedition.startCraft(player.x, player.y, chosen, workshop);
  if (refusal) hud.say(refusal);
  if (chosen && !refusal) seated.now = 'working'; else standUp();
  syncMouse();
}
// Finished, or out of pelts: you choose again, and the list shows why.
expedition.onWorkStopped = () => { putOnSplint(); persist(); if (seated) void chooseWork(); };
function putOnSplint() {
  const { injury } = expedition;
  if (injury && !injury.splinted && inventory.take('splint')) injury.splinted = true;
}

// Moves the camera between standing and the seat.
function sit(dt: number) {
  if (!seated) return;
  if (seated.now === 'working' && !expedition.craft) seated.now = 'rising';
  if (seated.now === 'sitting' && (!expedition.camp?.seat || expedition.action || player.fly)) seated.now = 'rising';
  satDown = Math.min(1, Math.max(0, satDown + (seated.now === 'rising' ? -dt / SITTING.up : dt / SITTING.down)));
  const share = satDown * satDown * (3 - 2 * satDown);
  if (seated.now === 'sitting') {
    const { from } = seated, turned = Math.atan2(Math.sin(seated.yaw - from.yaw), Math.cos(seated.yaw - from.yaw));
    yaw = from.yaw + turned * share;
    pitch = from.pitch + (SITTING.pitch - from.pitch) * share;
    camera.rotation.x = pitch; camera.rotation.y = yaw;
    if (satDown === 1) void chooseWork();
  }
  camera.position.lerp(seated.eye, share).addScaledVector(seated.aside, 2 * share * (1 - share));
  if (satDown === 0) seated = null;
}

// Resting. You click your bedroll, lie down in it and your eyes close. You get
// up from the bed, so that's where you stand. Esc or a walking key wakes you.
const LYING = { eye: 0.42, pitch: 0.62, fromMiddle: 0.72 }; // metres above the bed, radians up, metres towards its head
const WALK_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const repose = new Repose();
const cameFrom = new THREE.Vector3(); // from the bedside to where your eyes were when you turned in, in metres
let aside = new THREE.Vector3();      // and how far aside of the straight way you swing (`roundThePost`)
let bed: { eye: THREE.Vector3; yaw: number } | null = null; // where you lie, until you're up again
const asleepEl = document.getElementById('asleep')!;
const isResting = () => expedition.action?.id === 'rest';
const isHelpless = () => isResting() || swept !== null || knocked !== null || fell !== null;

// Swept under by a river (undertow.ts): your eyes close, and you come round on
// the bank downstream.
const OUT_COLD = 2.5; // seconds of darkness
let struggle = 0;     // 0 to 1, when you go under
let swept: { dark: number; ashore: boolean } | null = null;
const lastAshore = { x: player.x, y: player.y };

function goUnder() {
  expedition.cancelAction();
  swept = { dark: 0, ashore: false };
  repose.start(false);
}

function comeAshore() {
  const m = settings.metresPerTile;
  const spot = washUp(terrain, player.x, player.y, (x, y) => solids.floorAt(x * m, y * m, Infinity) === null
    && !(settings.trees && trees.blocks(x, y, 1, m))) ?? { ...lastAshore, yaw };
  player.x = spot.x; player.y = spot.y;
  yaw = spot.yaw; pitch = 0;
  velocity.x = velocity.y = drift.x = drift.y = struggle = winded = 0;
  player.eye = floorHeight(player.x, player.y).eye;
  player.feet = player.eye - EYE_HEIGHT;
  expedition.sweepUnder();
  sketch.startAfresh(player.x, player.y); // you don't know the way you came
  bed = { eye: new THREE.Vector3(player.x * m, drawnAt(player.x * m, player.y * m) + LYING.eye, player.y * m), yaw };
  repose.comeRound();
  persist();
}

// Struck by a bear or moose (herds.ts): it throws you back across the ground, if
// there's room, and you lie there while it stands over you, till your eyes
// close. You come round where you fell, badly hurt (expedition.maul), and it's
// gone. It never kills you outright.
const THROWN = { speed: 10, slowing: 3.5, seconds: 0.7 }; // m/s, how fast that falls away, and how long till you're down
const LIE_THERE = 1.8; // seconds you see it over you before your eyes close
let knocked: {
  t: number; by: Herd;
  throw: { x: number; y: number }; // m/s
  yaw: number; face: number;      // which way you looked as it struck, and which way you end up looking: at it
  spin: number;                   // which way you tumble, 1 or -1
  out: boolean; dark: number;     // out cold, and for how long
} | null = null;
let hurt = 0; // 1 as you're struck, fading

// Losing your footing on steep ground (footing.ts): you skid, slide and maybe
// tumble. A bad tumble leaves you out cold where you stop, as a bear does, and
// you come round with an ankle or wrist hurt. A huge one kills you.
const footing = new Footing();
const isFalling = () => footing.isOff;
let fell: { t: number; out: boolean; dark: number; headlong: boolean; injury: Injury | null } | null = null; // knocked out by a tumble
let underfoot = { surface: surfaceOf('grass', false), ground: 'grass' as Ground, safe: true, braced: false, at: -Infinity }; // looked at a few times a second
let hill = { steep: 0, downhill: { x: 0, y: 0 } }; // the slope you're on
let rush = 0;            // 0 to 1: how far running downhill has carried you away
let sunk = 0, lurch = 0; // how far your fall shows in the view: how low you are, and a jolt, fading
// Tumbling, you go head over heels down the slope, but twist and spin as you
// go, differently after each time you hit it, and end up facing any way.
let rolling = false, rolled = 0; // and how far head over heels, in radians
const spun = new THREE.Quaternion(), UPRIGHT = new THREE.Quaternion(); // how you're turned from upright, till you're the right way up again
const rollAbout = new THREE.Vector3(1, 0, 0); // level, and across the way you're falling
const spin = { flat: 0, over: 0, toFlat: 0, toOver: 0 }; // radians a second, like a top and like a log, and what they're heading for
const ROLL = { least: 4.5, most: 8, settling: 5, flat: [1.5, 4], over: [1, 3.5] }; // radians a second: head over heels, by how fast you're falling; coming to rest; and the other two
function respin() {
  const some = ([least, most]: number[]) => (least + (most - least) * Math.random()) * (Math.random() < 0.5 ? -1 : 1);
  spin.toFlat = some(ROLL.flat); spin.toOver = some(ROLL.over);
}
const facedownEl = document.getElementById('facedown')!;
let nextScrape = 0;
let toldCanoe = -Infinity, toldCare = false, winced = -Infinity;
let hasGrabbed = false; // you've clicked to stop a tumble, so needn't be told that you can

// Whether you're picking your way down with your stick: crouched on a steep slope, with a hand free.
const isCareful = () => crouching && hill.steep > CAREFUL_FROM && rifle.raised === 0 && !(rifle.out && !rifle.isLoaded);

// What's under you, and whether you could slip on it: not on stonework, a road, or where people live.
function lookUnderfoot() {
  const { x, y } = player;
  if (clock - underfoot.at < 0.2 && clock >= underfoot.at) return;
  if (hill.steep < 0.5 && !footing.isOff) { underfoot.safe = true; return; }
  const ground = groundUnderfoot(), { weather } = expedition.conditions(x, y);
  underfoot = {
    ground, surface: surfaceOf(ground, /rain|storm/.test(weather.type)), at: clock,
    safe: onStone(x, y) || roads.underfoot(x, y) > 0.5 || !!cityAt(x, y) || inCamp(x, y) || (settlements?.growth(x, y) ?? 1) < 0.5,
    braced: settings.trees && trees.blocks(x, y, 1.2, settings.metresPerTile),
  };
}

// What's just become of your footing, as you hear, see and feel it.
function mishaps(all: Mishap[]) {
  for (const what of all) {
    if (what === 'pebbles') sound.pebbles(0.8);
    if (what === 'scrape') { sound.scrape(underfoot.ground); sound.pebbles(); lurch = Math.max(lurch, 0.5); }
    if (what === 'skid') {
      expedition.cancelAction();
      crouching = false;
      sound.scrape(underfoot.ground, 0.8, 1.3); sound.pebbles(1.3);
      lurch = 1;
    }
    if (what === 'slide') nextScrape = 0;
    if (what === 'tumble') {
      // The way you were going, or if something stopped you dead, down the hill.
      const { x, y } = Math.hypot(footing.v.x, footing.v.y) > 1 ? footing.v : hill.downhill;
      if (x || y) rollAbout.set(y, 0, -x).normalize();
      rolling = true;
      rolled = spin.flat = spin.over = 0;
      spun.identity();
      respin();
      thump(1);
      if (!hasGrabbed) hud.say(CATCH_HOLD);
      hurt = Math.max(hurt, 0.4);
    }
    if (what === 'landed') landHard();
  }
}

// You hit the ground, tumbling, and lose what you've rolled since the last time
// is worth, so you can watch your health go as you roll.
function thump(loud: number, landed = false) {
  sound.tumbled(loud);
  footing.paid += expedition.thump(footing.owed, landed);
}

function landHard() {
  const { drop, blow, headlong, caught } = footing, lost = harm(drop, blow);
  hurt = Math.max(hurt, Math.min(1, 0.3 + lost / 40));
  thump(1.3, !caught);
  rush = 0;
  if (expedition.dead) return; // move() sees to it
  // If you stopped yourself you keep your wits, though you may still be hurt.
  if (lost >= OUT_COLD_FROM && caught) {
    const injury = expedition.injure(headlong);
    putOnSplint(); // if you've one by you
    hud.say(INJURED[injury.kind]);
    if (!injury.splinted) hud.say(SPLINT_IT);
  } else if (lost >= OUT_COLD_FROM) { fell = { t: 0, out: false, dark: 0, headlong, injury: null }; return; }
  sound.gasp();
  if (!toldCare) hud.say(TAKE_CARE);
  toldCare = true;
}

// Out cold: time passes, and you come round lying where you stopped.
function comeRoundFallen() {
  if (!fell) return;
  const m = settings.metresPerTile;
  fell.injury = expedition.knockOut(fell.headlong);
  putOnSplint(); // if you've one by you
  footing.reset();
  velocity.x = velocity.y = sunk = 0;
  rolling = false;
  spun.identity();
  pitch = 0;
  bed = { eye: new THREE.Vector3(player.x * m, drawnAt(player.x * m, player.y * m) + LYING.eye, player.y * m), yaw };
  repose.comeRound();
  fell.out = true;
  persist();
}

// You've tried something with what you've hurt: a gasp and a flinch, and at most once a day you're told why.
function wince(kind: Injury['kind']) {
  const { injury, stats: { daysTraveled } } = expedition;
  if (!hindrance(injury, kind) || clock - winced < 12) return;
  winced = clock;
  sound.gasp();
  lurch = Math.max(lurch, 0.5); hurt = Math.max(hurt, 0.3);
  if (injury!.splinted || daysTraveled - (injury!.told ?? -Infinity) < 1) return;
  injury!.told = daysTraveled;
  hud.say(INJURED[kind]);
}

// How a fall looks and sounds: sitting low as you slide, and head over heels
// as you tumble, dark whenever your face is to the ground.
function stagger(dt: number) {
  const { state } = footing, towards = (from: number, to: number, rate: number) => from + (to - from) * (1 - Math.exp(-dt * rate));
  sunk = towards(sunk, state === 'slide' ? 0.95 : state === 'tumble' || state === 'down' || (fell && !fell.out) ? 1.2 : 0, state === 'sure' ? 4 : 7);
  lurch *= Math.exp(-dt * 3);
  const speed = Math.hypot(footing.v.x, footing.v.y);
  const upright = new THREE.Vector3(hill.downhill.x * hill.steep, 1, hill.downhill.y * hill.steep).normalize(); // square to the slope
  if (dt && state === 'slide' && (nextScrape -= dt) <= 0) {
    sound.scrape(underfoot.ground, 0.45, 0.5 + Math.min(0.5, speed / 12));
    nextScrape = 0.25;
  }
  camera.position.y -= sunk;
  camera.rotation.x -= 0.07 * lurch;
  camera.rotation.z += 0.05 * lurch;
  if (state === 'tumble' && rolling) {
    const before = rolled, over = Math.min(ROLL.most, ROLL.least + speed * 0.35);
    rolled += over * dt;
    // You hit the ground twice each time over, on your hands, then your back, and it sets you spinning some other way.
    if (Math.floor((rolled + 1.5) / Math.PI) > Math.floor((before + 1.5) / Math.PI)) { thump(0.6 + Math.random() * 0.4); footing.hitGround(); respin(); }
    spin.flat = towards(spin.flat, spin.toFlat, 5);
    spin.over = towards(spin.over, spin.toOver, 5);
    const going = new THREE.Vector3().crossVectors(rollAbout, upright).normalize();
    const about = rollAbout.clone().multiplyScalar(over).addScaledVector(upright, spin.flat).addScaledVector(going, spin.over), rate = about.length();
    spun.premultiply(new THREE.Quaternion().setFromAxisAngle(about.divideScalar(rate), rate * dt)).normalize();
  } else if (rolling) {
    // Come to rest, you right yourself, facing whichever way you ended up.
    rolling = false;
    const now = camera.quaternion.clone().premultiply(spun), look = new THREE.Vector3(0, 0, -1).applyQuaternion(now);
    // Flat on your face or your back, that's the way the top of your head points, or your feet.
    if (Math.abs(look.y) > 0.9) look.set(0, look.y > 0 ? -1 : 1, 0).applyQuaternion(now);
    yaw = Math.atan2(-look.x, -look.z); pitch = 0;
    camera.rotation.set(0, yaw, 0);
    spun.copy(now).multiply(camera.quaternion.clone().invert());
  } else spun.rotateTowards(UPRIGHT, ROLL.settling * dt);
  let dark = 0;
  if (rolling || spun.angleTo(UPRIGHT) > 0.001) {
    camera.quaternion.premultiply(spun);
    const look = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    dark = THREE.MathUtils.smoothstep(-look.dot(upright), 0.35, 0.85);
  }
  facedownEl.style.opacity = String(dark);
}

herds.strike = (herd, a) => {
  if (knocked || isHelpless() || isFalling() || sentBack || bed || seated || player.fly || paddler.afloat || climb) return false;
  const m = settings.metresPerTile, dx = player.x * m - a.x, dz = player.y * m - a.z, d = Math.hypot(dx, dz) || 1;
  expedition.cancelAction();
  crouching = false;
  velocity.x = velocity.y = 0;
  knocked = {
    t: 0, by: herd, throw: { x: dx / d * THROWN.speed, y: dz / d * THROWN.speed },
    yaw, face: Math.atan2(dx, dz), spin: Math.random() < 0.5 ? 1 : -1, out: false, dark: 0,
  };
  hurt = 1;
  sound.mauled(!!herd.kind.bear);
  return true;
};

// Bears smell meat and fish on you, from further off the more you carry, but not by a
// burning fire. One that eats a carcass leaves only its bones.
const SMELT = { least: 40, each: 12, most: 350, fire: FIRE_GUARDS }; // metres: of any meat, more for each piece, at most; and a fire's reach
herds.scents = () => {
  const m = settings.metresPerTile, count = (...items: Item[]) => items.reduce((n, i) => n + inventory.count(i), 0);
  const pieces = count('meat', 'fish') + count('cooked', 'smoked', 'cookedFish', 'smokedFish') * 0.5;
  const byFire = expedition.fires.some(f => f.litDays !== null && Math.hypot(f.x - player.x, f.y - player.y) * m < SMELT.fire);
  if (!pieces || byFire || player.fly) return [];
  return [{ x: player.x * m, z: player.y * m, reach: Math.min(SMELT.most, SMELT.least + SMELT.each * pieces) }];
};
// They and wolves will raid a smoking rack, or a trap with a rabbit in it, or pick over the bones and blood of
// what you've harvested, in the same way, or prowl round it while a fire burns there, till it goes out; and while
// you're far off, or asleep, expedition.ts says whether any that live near enough have found a rack or trap.
herds.larders = () => {
  const m = settings.metresPerTile;
  const meat = [
    ...expedition.racks.filter(r => r.hung.length).map(r => ({ at: r, reach: smeltFrom(r) })),
    ...expedition.traps.filter(t => t.state === 'caught').map(t => ({ at: t, reach: TRAP_SMELT })),
  ];
  return [
    ...meat.map(({ at, reach }) => ({ x: at.x * m, z: at.y * m, reach, key: at, guarded: expedition.isGuarded(at, m) })),
    ...remains.smelly(expedition.stats.daysTraveled).map(left => ({
      x: left.x, z: left.z, reach: carcassSmell(left.kind), key: left, bones: left.kind, guarded: expedition.isGuarded({ x: left.x / m, y: left.z / m }, m),
    })),
    // And the bushes with berries on them, of those near enough you to be there (debris.ts).
    ...[...debris.fruiting.values()].map(bush => ({ x: bush.x, z: bush.z, reach: BERRY_SMELL, key: bush, berries: true, guarded: expedition.isGuarded({ x: bush.x / m, y: bush.z / m }, m) })),
  ];
};
herds.raided = ({ key }, by) => {
  if ('picked' in key) { key.picked = true; return; } // (not saved)
  if ('sprigs' in key) debris.strip(key as FruitingBush).forEach(sprig => expedition.pick(sprig));
  else if ('hung' in key) expedition.raid(key as Rack, by);
  else expedition.raidTrap(key as Trap, by);
  persist();
};
const STRAYS = { bear: 150, wolf: 250 }; // metres from home that they're likely to be, out of how far they go (herds.ts)
expedition.raidersAbout = (who, { x, y }, reach) => {
  const kind = who === 'bear' ? 'bear' : 'wolf';
  return settings.animals && livesNear(kind, terrain, seed, x, y, settings.metresPerTile, reach + STRAYS[kind]);
};

// A kill is gone after a day (CARCASS_DAYS), but never while you're looking, or at work on one.
const OUT_OF_SIGHT = 500; // metres
function clearOldKills() {
  if (expedition.action?.id === 'harvest') return;
  const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  herds.clearOld(a => {
    const at = new THREE.Vector3(a.x, a.y, a.z);
    return repose.lids === 1 || at.distanceTo(camera.position) > OUT_OF_SIGHT || !view.intersectsSphere(new THREE.Sphere(at, 3));
  });
}

herds.eaten = a => {
  const { x, z } = middleOf(a), m = settings.metresPerTile;
  remains.add({ x, z, heading: a.heading, side: a.side, size: a.rig.shoulder, kind: a.kind, day: expedition.stats.daysTraveled, picked: true }, herds.surface!, expedition.ground(x / m, z / m).wet > 0);
};

// Wolves hunting you (herds.ts): boldest in winter and when you're weak, kept
// off by a burning fire. A bite stops whatever you were doing, sleep too.
const boldParam = params.get('bold');
herds.boldness = () => {
  if (boldParam !== null) return Number(boldParam);
  const { daysTraveled, health, hunger } = expedition.stats;
  return packBoldness(Math.floor(daysTraveled % (DAYS_PER_SEASON * 4) / DAYS_PER_SEASON), health, hunger);
};
herds.fires = () => {
  const m = settings.metresPerTile;
  return expedition.fires.filter(f => f.litDays !== null).map(f => ({ x: f.x * m, z: f.y * m }));
};
herds.bite = () => {
  if (knocked || swept || fell || isFalling() || sentBack || player.fly || paddler.afloat || climb) return false;
  expedition.bitten();
  crouching = false;
  hurt = Math.max(hurt, 0.75);
  sound.bitten();
  return true;
};

// Bears through the year: asleep in their dens all winter, and hungry when
// they wake in spring (not the first, when they're long up) and fattening
// late in the fall.
function bearTime(days: number): BearTime {
  const day = days % (DAYS_PER_SEASON * 4), season = Math.floor(day / DAYS_PER_SEASON), into = day % DAYS_PER_SEASON;
  if (season === 3) return 'denned';
  if ((season === 0 && into < 5 && days > DAYS_PER_SEASON * 4) || (season === 2 && into >= 10)) return 'hungry';
  return 'about';
}

// A bear about your camp wakes you.
const WOKEN = 30; // metres
function wokenByBear() {
  if (!isResting()) return;
  const m = settings.metresPerTile, x = player.x * m, z = player.y * m;
  const bear = [...herds.live.values()].some(h => h.kind.bear && h.animals.some(a => Math.hypot(a.x - x, a.z - z) < WOKEN));
  if (!bear) return;
  expedition.cancelAction();
  hud.say('Something heavy is moving about the camp.');
}

// Out cold: time passes, the animal goes, and you come round lying where you fell.
function comeRoundMauled() {
  if (!knocked) return;
  const m = settings.metresPerTile;
  expedition.maul();
  herds.sendOff(knocked.by, player.x * m, player.y * m, m, 260);
  yaw = knocked.face; pitch = 0;
  bed = { eye: new THREE.Vector3(player.x * m, herds.surface!(player.x * m, player.y * m) + LYING.eye, player.y * m), yaw }; // maybe out on the ice
  repose.comeRound();
  persist();
}

// While you're knocked flying and lying there: you fall, tumbling, and end up looking at what struck you.
function tumble() {
  if (!knocked || knocked.out) return;
  const fall = THREE.MathUtils.smoothstep(knocked.t, 0, THROWN.seconds);
  const turned = Math.atan2(Math.sin(knocked.face - knocked.yaw), Math.cos(knocked.face - knocked.yaw));
  yaw = knocked.yaw + turned * fall;
  pitch += (0.18 - pitch) * fall;
  camera.position.y -= (EYE_HEIGHT - LYING.eye) * fall;
  camera.rotation.set(pitch - 0.9 * Math.sin(Math.PI * fall) * (1 - fall * 0.5), yaw + knocked.spin * 0.5 * Math.sin(Math.PI * fall), knocked.spin * (1.1 * Math.sin(Math.PI * fall) + 0.22 * fall));
}

// Rolls up the bed and shoulders the pack, leaving any fire burning: as walking off does.
function packUpCamp() {
  if (expedition.action) { hud.say('Your hands are busy.'); return; }
  expedition.packUp();
  sound.instrument('stow');
  persist();
}

function turnIn() {
  const { camp } = expedition, m = settings.metresPerTile;
  if (!camp?.made) return;
  // Once the camp's fire is out, the bedroll is only waiting to be rolled up, unless there's a shelter over it.
  if (expedition.campFireOut() && !expedition.bedOpens) { packUpCamp(); return; }
  const refusal = expedition.action ? 'Your hands are busy.' : expedition.startRest(camp.x, camp.y);
  if (refusal) { hud.say(refusal); return; }
  cameFrom.set(player.x * m, player.eye, player.y * m);
  // You get up from it where there's room to stand.
  const open = mouthOfCamp();
  Object.assign(player, open ? atMouth(camp, open) : { x: camp.x, y: camp.y });
  player.eye = floorHeight(player.x, player.y).eye;
  const bedside = new THREE.Vector3(player.x * m, player.eye, player.y * m);
  aside = roundThePost(cameFrom, bedside);
  cameFrom.sub(bedside);
  velocity.x = velocity.y = 0;
  const head = spotOn(camp.x * m, camp.y * m, camp.heading, 0, LYING.fromMiddle);
  bed = { eye: new THREE.Vector3(head.x, drawnAt(head.x, head.z) + LYING.eye, head.z), yaw: camp.heading + Math.PI };
  // Under a roof, you go round to the open side before you lie down.
  repose.start(true, open ? THREE.MathUtils.clamp((cameFrom.length() + aside.length() / 2) / 1.6, 0.4, 1.8) : 0);
}

// The ice has gone from the lakes: whatever was out on it is found on the
// nearest shore. You too, if you were out on it.
function thaw(left: Canoe[], you: boolean) {
  const m = settings.metresPerTile, isClear = (x: number, y: number) => solids.floorAt(x * m, y * m, Infinity) === null
    && !(settings.trees && trees.blocks(x, y, 1, m));
  for (const c of left) {
    const shore = washUp(terrain, c.x, c.y, isClear);
    if (shore) { c.x = shore.x; c.y = shore.y; }
  }
  const shore = you ? washUp(terrain, player.x, player.y, isClear) : null;
  if (shore) {
    expedition.carried(shore.x - player.x, shore.y - player.y); // you sleep on
    player.x = shore.x; player.y = shore.y;
    player.eye = floorHeight(player.x, player.y).eye;
    player.feet = player.eye - EYE_HEIGHT;
    bed?.eye.set(player.x * m, player.feet + LYING.eye, player.y * m);
  }
  remains.clear(); // some lay on the ice
}

// What the season has done to the land since you shut your eyes, told as they
// open on it, or so much changed at once is a jolt.
let overnight: (() => [title: string, lines: string[]]) | null = null;

// At each dawn, food past its time is gone from your pack (spoilage.ts), and you're told once you're awake.
let dawns = dawnsBy(expedition.stats.daysTraveled), wentBad: string | null = null;
function spoilMeat() {
  const now = dawnsBy(expedition.stats.daysTraveled);
  if (now === dawns) return;
  dawns = now;
  const line = lostLine(inventory.spoil());
  if (line) { wentBad = line; persist(); }
}

// Your clothes wear out as the days go by, however they do (crafting.ts), and you're told when some are
// threadbare, once you're awake.
const NIGHT_HOURS = 10; // about how long you sleep
let dressedAt = expedition.stats.daysTraveled, threadbare: string[] = [], tentLeaks = false;
function wearClothes() {
  const now = expedition.stats.daysTraveled;
  const days = Math.max(0, now - dressedAt);
  threadbare.push(...workshop.wearFor(days).map(id => ITEMS[id].name.toLowerCase()));
  // Your tent, by the nights you sleep in it.
  if (days && isResting() && expedition.shelterAt(player.x, player.y)?.kind === 'tent' && workshop.wearTent(days * 24 / NIGHT_HOURS).length) tentLeaks = true;
  dressedAt = now;
  if (isHelpless() || dead || repose.lids === 1) return;
  if (tentLeaks) {
    tentLeaks = false;
    hud.say('Your tent is threadbare, and has begun to let the rain in. Sit down in camp to mend it.');
  }
  if (!threadbare.length) return;
  const one = threadbare.length === 1 && !threadbare[0].endsWith('s');
  hud.say(`Your ${listed(threadbare)} ${one ? 'is' : 'are'} threadbare, and not as warm. Sit down in camp to mend ${one ? 'it' : 'them'}.`);
  threadbare = [];
}

const winterCame = (): [string, string[]] => {
  const lines = ['While you slept, winter laid a blanket of snow over the land.'];
  const clothes = PROJECT_IDS.filter(id => 'warms' in PROJECTS[id] && !('inBed' in PROJECTS[id]) && inventory.has(id)).length;
  if (clothes < 2) lines.push(`The weather will be harsh. Make or trade for fur clothing${inventory.has('bedroll') ? '' : ' or a fur bedroll'}.`);
  return ['Winter', lines];
};
const SPRING = 'While you slept, spring came to the land, and the trees are green again.';

// The frost on the ground now, and when it was last seen to: as if it had been there all morning, to begin with.
frostUniform.value = num('frost', 0);
let frostedAt = params.has('frost') ? expedition.stats.daysTraveled : -1;
mist.amount = num('mist', 0); // and the same for mist
let mistedAt = params.has('mist') ? expedition.stats.daysTraveled : -1;

// The colours of the sunrise till noon, and then of the sunset, worked out once for each.
const onlyTwilight = PALETTE_IDS.find(p => p === params.get('twilight'));
let twilitFor = '';
function paintTwilight() {
  const { daysTraveled } = expedition.stats, now = `${Math.floor(daysTraveled * 2)} ${expedition.weatherOverride?.type}`;
  if (now === twilitFor) return;
  twilitFor = now;
  setTwilight(onlyTwilight ? { main: onlyTwilight, other: onlyTwilight, share: 0 } : twilightAt(seed, daysTraveled, expedition.weatherAt));
}

// Moves the camera between standing and lying, and shuts your eyes.
function settle(dt: number) {
  if (swept && repose.lids === 1) {
    if (!swept.ashore) { comeAshore(); swept.ashore = true; }
    swept.dark += dt;
    if (swept.dark > OUT_COLD) {
      swept = null;
      hud.say('The river swept you under, and has left you on its bank somewhere downstream.');
    }
  }
  if (knocked) {
    knocked.t += dt;
    if (knocked.out) knocked.dark += dt;
    else if (repose.lids === 1) { comeRoundMauled(); knocked.out = true; }
    if (knocked.dark > OUT_COLD) {
      const did = knocked.by.kind.bear ? 'bear mauled' : 'moose trampled';
      knocked = null;
      hud.say(`The ${did} you and left you lying. You come round some while later, badly hurt.`);
    }
  }
  if (fell) {
    fell.t += dt;
    if (fell.out) fell.dark += dt;
    else if (repose.lids === 1) comeRoundFallen();
    if (fell.dark > OUT_COLD) {
      const { injury } = fell;
      fell = null;
      hud.say(`You fell, and come round some while later.${injury ? ` ${INJURED[injury.kind]}` : ''}`);
      if (injury && !injury.splinted) hud.say(SPLINT_IT);
      if (!toldCare) hud.say(TAKE_CARE);
      toldCare = true;
    }
  }
  // Asleep, you never see the leaves turn or fall, the snow settle or melt, or the lakes freeze or thaw.
  if (!isResting()) expedition.foliage.wake();
  else if (repose.lids === 1) {
    const onIce = expedition.isIce(player.x, player.y) && !onStone(player.x, player.y);
    const canoesOnIce = expedition.canoes.filter(c => expedition.isIce(c.x, c.y));
    const { snow, foliage, stats: { daysTraveled } } = expedition;
    const leaves = foliage.settle(daysTraveled), snowed = snow.settle(daysTraveled);
    if (leaves || snowed) showSeason(); else ripen();
    if (leaves) overnight = () => foliage.leaves === 'turned' ? ['Fall', ['While you slept, fall came to the land. The leaves have turned red and gold.']]
      : foliage.leaves === 'green' ? ['Spring', [SPRING]]
      : [isWinter(daysTraveled) ? 'Winter' : 'Fall', [foliage.stormed ? 'While you slept, the storm stripped the trees.' : 'While you slept, the last of the leaves came down.']];
    if (snowed) {
      footprints.clear();
      seeGround();
      flocks.clear(); // ducks find open water, or come back to the lakes
      if (!snow.lying) thaw(canoesOnIce, onIce);
      overnight = snow.lying ? winterCame : () => ['Spring', [SPRING, 'The snow has melted, and the lakes are open water.']];
    }
    if (leaves || snowed) persist();
    expectExpedition();
  }
  const resting = isHelpless();
  spoilMeat();
  wearClothes();
  if (!isRoused && !resting && !dead && repose.lids < 1) rouse(!!(overnight || wentBad));
  if ((overnight || wentBad) && !resting && !dead && repose.lids < 1) {
    const [title, lines] = overnight?.() ?? ['Spoiled food', []];
    tell(title, wentBad ? [...lines, wentBad] : lines);
    overnight = wentBad = null;
  }
  // Knocked down, you see the animal over you a moment before your eyes close.
  const closing = resting && !(knocked && !knocked.out && knocked.t < THROWN.seconds + LIE_THERE) && !(fell && fell.t < 0.8);
  repose.update(dt, closing, held('KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown') > 0);
  repose.drowse(dt, expedition.stats.energy, !resting && !swept && !dead && !player.fly && repose.lids === 0);
  asleepEl.hidden = repose.shown === 0;
  asleepEl.style.setProperty('--open', String(1 - repose.shown));
  if (!bed) return;
  // With your eyes shut you turn, so as to get up facing the way you lay.
  if (resting && repose.lids === 1) { yaw = bed.yaw; pitch = 0; }
  const { down, away } = repose;
  camera.position.addScaledVector(cameFrom, away).addScaledVector(aside, 2 * away * (1 - away)).lerp(bed.eye, down);
  const turned = Math.atan2(Math.sin(bed.yaw - yaw), Math.cos(bed.yaw - yaw));
  camera.rotation.y += turned * down;
  // You look to where you're lying down on the way, and up at the sky once there.
  camera.rotation.x += (LYING.pitch - camera.rotation.x) * down - 0.5 * Math.sin(Math.PI * down) * (resting ? 1 : 0.4);
  if (!resting && down === 0 && away === 0) bed = null;
}

// --- People in villages ---
// Whoever's under the pointer (screen position), if in reach.
function villagerUnder(sx: number, sy: number) {
  if (player.fly || seated || bed) return null;
  const ray = reachFor(sx, sy);
  return settlementModels.villagerOn(ray.ray, ray.far);
}

// They stop and attend to you, and say something, in their own tongue. A chief
// won't, till you've given them a gift (`giveGift`) or done them a service; a
// homestead's elder will, and lets you know a gift is welcome. Once you've
// given one, you're a guest there (reputation.ts `isGuest`): anyone grown will
// feed you if you're hungry, once a day, and a chief sends you on an errand, as
// a hunter does without a gift (`errandWith`). An elder whose people think well
// of you tells you the way to their nearest village. They raise one thing at a
// time, the first of these that applies.
const fedIn = new Map<string, number>(); // village ids, and the day you were last fed there
const loreHeard = new Set<string>();     // what people have told you of themselves this session (lore.ts)
function speakWith({ village, site, villager }: NonNullable<ReturnType<typeof villagerUnder>>) {
  const { who } = villager.person, nation = village.nation, fluency = relations.fluency(nation), p = { nation, woman: !!who.woman, fluency };
  const speaker = { role: villager.role, nation, woman: !!who.woman, child: !!who.child, as: who.role, fluency }, title = titleOf(speaker);
  const say = (said: { lines: string[] }) => { tell(title, said.lines); hearFrom(village, site.id, villager); };
  if (villager.hurt) { tell(title, shrinks(p)); return; }
  village.attend(villager);
  const head = isHead(who.role), { stats } = expedition, day = Math.floor(stats.daysTraveled);
  if (who.role === 'chief' && honourYou(p, say)) return;
  const bundle = head ? relations.bundleFor(site.id) : undefined;
  if (bundle) {
    inventory.take('bundle');
    const won = finishErrand(bundle, nation);
    const said = delivered(p, bundle.nation, Math.random);
    say({ lines: [...said.lines, ...won] });
    sound.barter();
    persist();
    return;
  }
  const by: Giver | null = who.role === 'chief' || who.role === 'hunter' ? who.role : null, errand = by ? relations.errand(site.id, by) : undefined;
  if (errand?.task.kind === 'wolves' && errand.done !== undefined && !errand.thanked) {
    errand.thanked = true;
    say({ lines: [...thankedForWolves(p, errand.task.coat, Math.random).lines, standingWith(nation)] });
    persist();
    return;
  }
  if (errand && errand.done === undefined && (errand.task.kind === 'meat' || errand.task.kind === 'fish')) {
    const give = handedOver(errand.task, spare);
    if (give) {
      for (const { item, count } of give) inventory.take(item, count);
      const won = finishErrand(errand);
      say({ lines: [...brought(p, give, Math.random).lines, ...won] });
      sound.barter();
      persist();
      return;
    }
  }
  const gifted = relations.gifts(site.id) > 0 || relations.hasServed(site.id), guest = isGuest(gifted, relations.regard(nation));
  if (who.role === 'chief' && !gifted) { say(aloof(p, Math.random)); return; }
  if (guest && !who.child && hungerStage(stats.hunger) !== 'fed' && fedIn.get(site.id) !== day && !expedition.action) {
    fedIn.set(site.id, day);
    expedition.beFed();
    sound.eat();
    say(fed(p, Math.random));
    persist();
    return;
  }
  if (by && (by === 'chief' ? guest : isGuest(true, relations.regard(nation)))) {
    const said = errandWith(p, site, villager, by, errand);
    if (said) { say(said); return; }
  }
  if (who.role === 'elder' && tellsTheWay(gifted, relations.regard(nation))) { say(wayFrom(site, p)); return; }
  const said = greeting(speaker, Math.random, relations.regard(nation), loreHeard);
  if (head && !gifted) said.lines.push('`G` offers a gift.');
  relations.meet(nation);
  say(said);
}

// --- Errands (errands.ts) ---
const errandParam = params.get('errand'); // for testing
const raidsOn = new Map<string, Raid | null>(); // by village, worked out once
const wolfRaids = new WolfRaids();
scene.add(wolfRaids.group);

// The wolves troubling a village, unless you've seen to them.
function wolvesAt(site: Site): Raid | null {
  if (site.size !== 'village' || relations.errand(site.id, 'chief')?.done !== undefined) return null;
  if (!(errandParam === 'wolves' || (errandParam !== 'carry' && isRaided(site, seed)))) return null;
  let raid = raidsOn.get(site.id);
  if (raid === undefined) {
    raid = raidOn(site, seed, terrain, (x, y) => !!cityAt(x, y, 10) || !!campGround?.covers(x, y, 10) || !!pitchGround?.covers(x, y, 10) || landmarks.clears(x, y) || settlements!.under(x, y).some(s => s.id !== site.id));
    raidsOn.set(site.id, raid);
  }
  return raid;
}

// Where a chief's bundles may go: every village and homestead in reach (errands.ts CARRIED).
const CARRY_REACH = { village: CARRIED.village / MILES_PER_TILE, homestead: CARRIED.homestead / MILES_PER_TILE }; // tiles
const bundlesReach = (site: Site) => (['village', 'homestead'] as const).flatMap(size => settlements!.near(site.x, site.y, CARRY_REACH[size], [size]));

// What a chief or hunter would ask of you, if anything.
function taskOf(site: Site, by: Giver): Task | null {
  if (by === 'hunter') {
    const task = wanted(site, seed, inventory.has('fishing') || errandParam === 'fish');
    return errandParam === 'meat' || errandParam === 'fish' ? { ...task, kind: errandParam } : task;
  }
  const raid = wolvesAt(site);
  return raid ? { kind: 'wolves', coat: raid.coat, lair: raid.lair, bait: raid.bait } : bundleTo(site, seed, bundlesReach(site));
}

// They ask it of you, and if you speak to them again within OFFER_STANDS, you've taken it on.
// Once you have, they remind you of it. Null once it's done, or if they've nothing to ask.
let errandOffer: { villager: Villager; task: Task; at: number } | null = null;
function errandWith(p: Parameters<typeof askedFor>[0], site: Site, villager: Villager, by: Giver, errand: Errand | undefined): { lines: string[] } | null {
  if (errand) return errand.done === undefined ? reminded(p, errand.task, site, Math.random) : null;
  if (errandOffer?.villager === villager && performance.now() - errandOffer.at < OFFER_STANDS) {
    const { task } = errandOffer;
    errandOffer = null;
    relations.takeErrand(site, by, task, expedition.stats.daysTraveled);
    if (task.kind === 'carry') inventory.add('bundle');
    persist();
    return accepted(p, task, site, Math.random);
  }
  const task = taskOf(site, by);
  if (!task) return null;
  errandOffer = { villager, task, at: performance.now() };
  return askedFor(p, task, site, Math.random);
}

const standingWith = (nation: NationId) => `Your standing with the ${NATIONS[nation].name}: ${standing(relations.regard(nation)).name}.`;

// It's done: what it wins you with those who sent you, and with those you took a bundle to
// (`them`), if they're others. Says where you stand with whoever you're speaking to.
function finishErrand(errand: Errand, them: NationId = errand.nation): string[] {
  if (!relations.finishErrand(errand, expedition.stats.daysTraveled)) return [];
  const won = rewardFor(errand);
  relations.changeRegard(errand.nation, won);
  if (them !== errand.nation) relations.changeRegard(them, won * OTHERS);
  return [...new Set([them, errand.nation])].map(standingWith);
}

// The leader of a pack that raids a village has died. Word gets about, so you needn't go back to be the better
// thought of for it, and nobody need have asked you.
herds.fell = (herd, a) => {
  const id = a.kind === 'alpha' ? raidedBy(herd.plan.id) : null;
  if (!id) return;
  const site = settlementModels.built.find(s => s.id === id), raid = site && wolvesAt(site);
  const errand = relations.errand(id, 'chief') ?? (raid ? relations.takeErrand(site, 'chief', { kind: 'wolves', coat: raid.coat, lair: raid.lair, bait: raid.bait }, expedition.stats.daysTraveled) : null);
  if (errand?.task.kind !== 'wolves') return;
  finishErrand(errand);
  persist();
};
herds.raids = () => wolfRaids.packs;

function tendRaids() {
  const m = settings.metresPerTile, raids = settlementModels.built.flatMap(site => { const raid = wolvesAt(site); return raid ? [{ site, raid }] : []; });
  wolfRaids.update(raids, player.x * m, player.y * m, m, expedition.stats.daysTraveled, {
    surface: herds.surface!,
    isDry: (x, z) => terrain.sample(x / m, z / m).wet < -0.2,
    isClear: (x, z) => solids.floorAt(x, z, Infinity) === null && !(settings.trees && trees.blocks(x / m, z / m, 1.2, m)),
    layDead: (kind, x, z, heading) => herds.layDead(kind, x, z, heading, m, settings.verticalScale),
    leaveBones: bones => remains.add(bones, herds.surface!, false),
  });
}

// Once you're Honoured by a nation, the next of its chiefs you speak to gives you an artifact you haven't got, once.
function honourYou(p: Parameters<typeof honoured>[0], say: (said: { lines: string[] }) => void): boolean {
  if (standing(relations.regard(p.nation)).name !== 'Honoured' || relations.honouredBy.has(p.nation)) return false;
  const left = ARTIFACT_IDS.filter(id => !expedition.stats.artifacts.includes(id)), id = left[Math.floor(Math.random() * left.length)];
  if (!id) return false; // you have them all: it waits
  relations.honouredBy.add(p.nation);
  gainArtifact(id);
  say({ lines: [...honoured(p, ITEMS[id].name, Math.random).lines, ARTIFACTS[id].use] });
  sound.barter();
  persist();
  return true;
}

// A homestead's elder tells you the way to the nearest village of their people,
// or failing that of anyone's (reputation.ts `theWay`). The villages within what
// they know of are worked out a little each frame once a homestead's built near
// you (`knowTheWay`), so that asking seldom has to wait on any; and so is
// everywhere the nearest village's chief might send a bundle.
const KNOWN_REACH = (KNOWN_DAYS + 0.5) * MILES_PER_DAY / MILES_PER_TILE; // tiles
const WAY_MS = 2; // a frame's time for working them out
function wayFrom(site: Site, elder: Parameters<typeof theWay>[0]) {
  const villages = settlements!.near(site.x, site.y, KNOWN_REACH, ['village'])
    .sort((a, b) => Math.hypot(a.x - site.x, a.y - site.y) - Math.hypot(b.x - site.x, b.y - site.y));
  const village = villages.find(s => s.nation === site.nation) ?? villages[0];
  return theWay(elder, village ? { dx: village.x - site.x, dy: village.y - site.y, nation: village.nation } : null, Math.random);
}
function knowTheWay() {
  const sites = [...settlementModels.built].sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
  const homestead = sites.find(s => s.size === 'homestead'), village = sites.find(s => s.size === 'village');
  if (homestead) settlements!.settleNear(homestead.x, homestead.y, KNOWN_REACH, WAY_MS, ['village']);
  if (village && !relations.errand(village.id, 'chief') && !wolvesAt(village)) {
    for (const size of ['village', 'homestead'] as const) if (settlements!.settleNear(village.x, village.y, CARRY_REACH[size], WAY_MS, [size])) break;
  }
}

// Each person you hear speak teaches you a little of their people's tongue
// (tongues.ts), once a day. They're known by village id and where they come in
// its people.
function hearFrom(village: Village, site: string, villager: Villager) {
  if (relations.hear(village.nation, `${site} ${village.people.indexOf(villager)}`, Math.floor(expedition.stats.daysTraveled))) persist();
}

// The village you're in, if any: not a homestead.
function villageAround() {
  return settlementAround('village');
}

// The village or homestead you're in, if any; with `size`, only one of that size.
function settlementAround(size?: 'village' | 'homestead') {
  if (player.fly) return undefined;
  const m = settings.metresPerTile;
  return settlementModels.within(player.x * m, player.y * m, 0).find(s => !size || s.size === size);
}

// Walking into a village, the first time this session: how you're received,
// and where you stand with its people. Not for homesteads, which are many.
const arrivedAt = new Set<string>();
function noticeArrival() {
  const site = villageAround();
  if (!site || arrivedAt.has(site.id)) return;
  arrivedAt.add(site.id);
  relations.meet(site.nation);
  relations.visitVillage(site.id, site.nation, site.x, site.y, expedition.stats.daysTraveled);
  const { name } = NATIONS[site.nation];
  tell(`${/^[AEIOU]/.test(name) ? 'An' : 'A'} ${name} village`, arrival(name, relations.regard(site.nation), Math.random));
  persist();
}

// G, looking at a village's chief or a homestead's elder: you give them
// something you can spare, trade goods if you have any, which wins their
// people's regard, twice as much for those, the more for the first in each place, and half as much in a homestead. Until you have, a chief
// won't speak to you.
function giveGift() {
  const person = villagerUnder(innerWidth / 2, innerHeight / 2);
  if (!person) return;
  const { village, site, villager } = person, { who } = villager.person;
  if (!isHead(who.role)) { hud.say('Only a chief or an elder takes gifts.'); return; }
  if (villager.hurt) return;
  const give = gift(spare);
  if (!give) { hud.say('You’ve nothing worth giving.'); return; }
  village.attend(villager);
  const before = relations.gifts(site.id), shunned = relations.regard(village.nation) < SHUNNED;
  for (const { item, count } of give) inventory.take(item, count);
  relations.gave(site.id);
  relations.changeRegard(village.nation, giftRegard(before, who.role === 'elder', give.some(p => p.item === 'goods')));
  const giver = { nation: village.nation, woman: !!who.woman, fluency: relations.fluency(village.nation) };
  const said = presented(giver, give, before, shunned, Math.random);
  if (who.role === 'elder' && !shunned && tellsTheWay(true, relations.regard(village.nation))) said.lines.push(...wayFrom(site, giver).lines);
  tell(titleOf({ role: villager.role, nation: village.nation, woman: !!who.woman, child: false, as: who.role }), said.lines);
  if (!shunned) hearFrom(village, site.id, villager);
  sound.barter();
  persist();
}

// How many of a thing you carry: not what you're wearing.
const spare = (item: Item) => inventory.contents.find(c => c.item === item)?.count ?? 0;

// What's on a trader's blanket under the pointer, if in reach.
function wareUnder(sx: number, sy: number) {
  if (player.fly || seated || bed) return null;
  const ray = reachFor(sx, sy);
  return settlementModels.wareOn(ray.ray, ray.far);
}

// Clothes you have already, which you can't buy more of, as you wear only one of each.
const isDressedIn = (item: Item) => isWorn(item) && inventory.has(item);

// What a lot is and what it costs you, or only what it is if the trader won't or can't deal.
function wareLabel({ village, ware }: NonNullable<ReturnType<typeof wareUnder>>): string {
  if (isDressedIn(ware.item)) return `${priceTag(ware.called, ware.item, ware.count, spare, null)}\nYou’re wearing your own`;
  const regard = relations.regard(village.nation), deals = village.trader && !village.trader.hurt && regard >= SHUNNED;
  return priceTag(ware.called, ware.item, ware.count, spare, deals ? markup(regard) : null);
}

// The first click on a lot asks the trader for it; another soon after, before
// anything you carry has changed, makes the trade.
const OFFER_STANDS = 30000; // ms
let asked: { village: object; ware: object; give: Part[]; at: number } | null = null;
function barter({ village, site, ware }: NonNullable<ReturnType<typeof wareUnder>>) {
  const trader = village.trader;
  if (!trader) return;
  if (trader.hurt) return;
  if (isDressedIn(ware.item)) {
    const name = ITEMS[ware.item].name.toLowerCase();
    hud.say(name.endsWith('s') ? `You already have ${name}. When they wear thin, you can mend them in camp.` : `You already have a ${name}. When it wears thin, you can mend it in camp.`);
    return;
  }
  village.attend(trader);
  const { who } = trader.person, t = { nation: village.nation, woman: !!who.woman, fluency: relations.fluency(village.nation) }, regard = relations.regard(village.nation);
  const title = titleOf({ role: trader.role, nation: village.nation, woman: !!who.woman, child: false, as: 'trader' });
  const say = (said: { lines: string[] }) => { tell(title, said.lines); hearFrom(village, site.id, trader); };
  if (regard < SHUNNED) { asked = null; say(shunning(t, Math.random)); return; }
  const give = payment(ware.item, ware.count, spare, markup(regard)), same = (a: Part[], b: Part[]) => JSON.stringify(a) === JSON.stringify(b);
  if (give && asked && asked.village === village && asked.ware === ware && performance.now() - asked.at < OFFER_STANDS && same(asked.give, give)) {
    const howTo = isArtifact(ware.item) ? [ARTIFACTS[ware.item].use] : ware.item === 'fishing' && !inventory.hasHad('fishing') ? [...HOW_TO_FISH] : [];
    for (const { item, count } of give) inventory.take(item, count);
    // One of your own that you'd begun is no use now.
    const begun = PROJECT_IDS.find(id => id === ware.item), unpicked = begun ? workshop.progress(begun).used : 0;
    if (begun) workshop.abandon(begun);
    if (unpicked) howTo.push(`You unpick what you’d sewn of your own, and get back ${some('pelts', unpicked)}.`);
    if (isArtifact(ware.item)) {
      relations.soldArtifact.add(site.id);
      gainArtifact(ware.item); // which takes it off the blanket
    } else {
      inventory.add(ware.item, ware.count);
      village.sell(ware.item);
    }
    asked = null;
    sound.barter();
    tell(title, [...traded(t, ware.called, ware.item, ware.count, give), ...howTo]);
    persist();
    return;
  }
  const said = give ? offer(t, ware.called, ware.item, give, inventory.has(ware.item), Math.random) : refusal(t, ware.called, Math.random);
  asked = give ? { village, ware, give, at: performance.now() } : null;
  say(said);
}

// --- Campfires ---
// The lit campfire under the pointer (screen position), if in reach. Not while
// you sit facing it, where a stray click would put it out, nor through your bed.
function fireAt(sx: number, sy: number) {
  if (player.fly || seated) return null;
  const ray = reachFor(sx, sy);
  ray.far = Math.min(ray.far, campModel.pick(ray)?.distance ?? Infinity, campShelters.pick(ray)?.distance ?? Infinity);
  return fires.pick(ray);
}

function reachFor(sx: number, sy: number): THREE.Raycaster {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1), camera);
  ray.far = REACH;
  return ray;
}

// --- Cooking ---
const DOUBLE_CLICK = 700;     // ms after laying or taking a steak: a second click there mustn't lay another, or, once it's taken, put the fire out
const FRYING_EARSHOT = 12;    // metres
let steakTakenAt = -Infinity, laid = { place: -1, at: -Infinity };
const steakUnder = (sx: number, sy: number) => player.fly ? null : fires.pickSteak(reachFor(sx, sy));
const stoneUnder = (sx: number, sy: number) => player.fly ? null : fires.pickStone(reachFor(sx, sy));
const cookRefusal = (fire: Campfire) => rawFood() ? expedition.cookRefusal(fire) : 'You’ve no raw meat to cook.';

// Lays a steak, or a fish, on the flat stone by a fire, where you clicked it.
function cook({ fire, place }: NonNullable<ReturnType<typeof stoneUnder>>) {
  const now = performance.now();
  if (now - steakTakenAt < DOUBLE_CLICK || (place === laid.place && now - laid.at < DOUBLE_CLICK)) return;
  const refusal = cookRefusal(fire), raw = rawFood();
  if (refusal || !raw) { if (refusal) hud.say(refusal); return; }
  laid = { place, at: now };
  expedition.cook(fire, place, inventory.takeOldest(raw, 1)[0], raw === 'fish');
  sound.sear();
  persist();
}

// Done, it goes in your pack. Burnt, it's thrown away. Raw, it's left to cook.
function takeSteak({ fire, steak }: NonNullable<ReturnType<typeof steakUnder>>) {
  const done = expedition.takeSteak(fire, steak);
  if (done === null || done === 'raw') return;
  steakTakenAt = performance.now();
  if (done === 'cooked') inventory.add(steak.fish ? 'cookedFish' : 'cooked');
  persist();
}

expedition.onStoneCleared = ({ raw, cooked, fish }) => {
  inventory.putBack('meat', raw);
  if (cooked) inventory.add('cooked', cooked);
  inventory.putBack('fish', fish.raw);
  if (fish.cooked) inventory.add('cookedFish', fish.cooked);
  persist();
};

// --- Fishing (fishing.ts) ---
const fishingLine = new FishingLine(), landedFish = new LandedFish();
scene.add(fishingLine.group, landedFish.group);
let cast: Cast | null = null; // while your line's out
let castAt = { x: 0, z: 0 };  // metres
let landedAt = -Infinity;     // when you last caught one, or picked one up: a second click then mustn't cast again

// Whether you're paddling, or finishing a stroke, rather than drifting.
const isPaddling = () => paddler.afloat && (paddler.stroking || held('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown', 'KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight') > 0);
// Whether you could catch anything at a spot, in metres.
const isFishy = (x: number, z: number) => holdsFish(terrain, x / settings.metresPerTile, z / settings.metresPerTile, settings.metresPerTile, settings.verticalScale) && !expedition.isIce(x / settings.metresPerTile, z / settings.metresPerTile);

// The water under the pointer (screen position) where you could cast, if in
// reach, and if there's nothing else to click there. A lake or stop you haven't
// discovered or marked yet comes first.
function castUnder(sx: number, sy: number) {
  if (player.fly || seated || bed || briefing || !inventory.has('fishing') || (expedition.hasCanoe && !paddler.afloat) || isPaddling() || heldFish.isUp || expedition.action) return null;
  const reach = reachFor(sx, sy), { origin, direction } = reach.ray;
  const hit = castToGround(origin, direction, CAST_REACH, waterOrGround);
  if (!hit || !isFishy(hit.x, hit.z) || canoes.hides(reach)) return null;
  if (solids.strike(origin, direction, hit.distance) !== null) return null;
  if (inscriptionUnder(sx, sy) || carcassUnder(sx, sy) || patchUnder(sx, sy)) return null;
  const stop = stopUnder(sx, sy);
  if (stop && !journey.seenStops.some(s => s.id === stop.id && s.marked)) return null;
  return findUnder(sx, sy) ? null : hit;
}

function castLine(at: NonNullable<ReturnType<typeof castUnder>>) {
  if (performance.now() - landedAt < DOUBLE_CLICK) return;
  const refusal = rifle.out ? 'Put the rifle away first (1).' : expedition.startFishing(player.x, player.y);
  if (refusal) { hud.say(refusal); return; }
  cast = new Cast();
  castAt = { x: at.x, z: at.z };
  fishingLine.cast(at.x, at.y, at.z);
}

// Your eyes follow a fish to where it drops, as the bank's mostly beside or
// behind you, unless you look away yourself (`look`): at, for how many seconds
// more, and how far you've moved the mouse since, in radians.
let following: { at: THREE.Vector3; left: number; fought: number } | null = null;
function followFish(dt: number) {
  if (!following) return;
  const to = following.at.clone().sub(camera.position), off = Math.atan2(-to.x, -to.z) - yaw, k = 1 - Math.exp(-dt * 4.5);
  yaw += Math.atan2(Math.sin(off), Math.cos(off)) * k;
  pitch += (Math.atan2(to.y, Math.hypot(to.x, to.z)) - pitch) * k;
  if ((following.left -= dt) <= 0 || isHelpless()) following = null;
}

// The height of dry footing at a spot in metres, for a fish to lie on, and
// whether that's stonework or planks. Null if it's water, or there's something in the way.
function bankAt(x: number, z: number): { height: number; built: boolean } | null {
  const m = settings.metresPerTile, floor = solids.floorAt(x, z, player.feet), s = terrain.sample(x / m, z / m), water = s.waterLevel * settings.verticalScale;
  if (solids.blocked(x, z, player.feet, 0.2) || (settings.trees && trees.blocks(x / m, z / m, 0.2, m))) return null;
  const ground = drawnAt(x, z) + raisedAt(x / m, z / m), built = floor !== null && floor > ground;
  const height = built ? floor : ground;
  if (Math.abs(height - player.feet) > 1.5) return null;
  return (built || s.wet <= 0) && (height > water + 0.08 || s.wet < -3) ? { height, built } : null; // clear of the ripples
}

// Where a fish you've just caught drops, or null if there's only water round you.
function landFish(): Landed | null {
  const m = settings.metresPerTile, metres = (p: { x: number; y: number }) => ({ x: p.x * m, z: p.y * m });
  // With room for all of it, if there is any.
  const clear = (x: number, z: number) => [[0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].every(([dx, dz]) => bankAt(x + dx, z + dz));
  const find = (roomy: boolean) => landingSpot(metres(player), -Math.sin(yaw), -Math.cos(yaw), (x, z) => (!roomy || clear(x, z) ? bankAt(x, z)?.height : null) ?? null, expedition.landed.map(metres));
  const spot = find(true) ?? find(false);
  if (!spot) return null;
  const { built } = bankAt(spot.x, spot.z)!, raised = raisedAt(spot.x / m, spot.z / m) > 0;
  const fish: Landed = {
    x: spot.x / m, y: spot.z / m, got: expedition.stats.daysTraveled,
    heading: Math.atan2(spot.z - player.y * m, player.x * m - spot.x) + (Math.random() - 0.5) * 0.8, // across your view, its silver belly to you
    ...(built || raised) && { top: spot.top },
  };
  following = { at: new THREE.Vector3(spot.x, spot.top, spot.z), left: 1.6, fought: 0 };
  expedition.landed.push(fish);
  landedFish.swing(fish);
  fishingLine.reel(true, new THREE.Vector3(spot.x, spot.top, spot.z));
  return fish;
}

// You click with the line out: lands the fish, frightens it off, or pulls in the line.
function strikeLine() {
  const struck = cast?.strike();
  if (struck === 'early') { fishingLine.ripple(); sound.plop(0, 0.5); return; }
  if (struck === 'caught') {
    if (paddler.afloat || !landFish()) { // nowhere to put it down
      heldFish.raise(REEL);
      heldSince = expedition.stats.daysTraveled;
    }
    landedAt = performance.now();
    sound.stroke();
  }
  fishingLine.reel(struck === 'caught'); // unless it's already on its way in
  expedition.cancelAction();
  cast = null;
  persist();
}

// The fish you're holding up goes in your pack.
let heldSince = 0; // the day you caught it
function stowFish() {
  inventory.putBack('fish', [heldSince]);
  landedAt = performance.now();
  sound.barter();
  persist();
}

// From a canoe, the cork drifts as you do. It lodges where the fishing water
// ends, and comes in once the line won't reach it there.
function driftCork(dt: number) {
  const m = settings.metresPerTile, you = { x: player.x * m, z: player.y * m };
  const next = adrift(castAt, currentAt(terrain, castAt.x / m, castAt.z / m, settings.walkSpeed, m, settings.verticalScale), dt, you, paddler.heading);
  if (isFishy(next.x, next.z)) {
    castAt = next;
    fishingLine.drift(next.x, waterOrGround(next.x, next.z), next.z);
  } else if (Math.hypot(castAt.x - you.x, castAt.z - you.z) > LINE_LONG + 1) expedition.cancelAction();
}

function tendLine(dt: number) {
  if (cast && dt && paddler.afloat && cast.state !== 'flying') driftCork(dt);
  if (cast && !expedition.isFishing) { cast = null; fishingLine.reel(false); } // you walked off or paddled, or something stopped you
  if (cast && dt) {
    const { weather } = expedition.conditions(player.x, player.y);
    const rate = biteRate({ hour: expedition.hour, weather: weather.type, winter: isWinter(expedition.stats.daysTraveled), rising: wildlife.hasRisen(castAt.x, castAt.z) });
    const event = cast.update(dt, dt * FISH_PACE * 24 / SECONDS_PER_DAY, rate);
    if (event === 'landed') { fishingLine.ripple(); sound.plop(0, 0.6); }
    if (event === 'twitch') { fishingLine.twitch(); sound.plop(0, 0.25); }
    if (event === 'under') { fishingLine.ripple(); sound.plop(0, 1); }
  }
  followFish(dt);
  fishingLine.update(dt, clock, cast, camera);
  // Those left lying till they've gone bad are gone too, but never while you're looking.
  const m = settings.metresPerTile, off = (f: Landed) => Math.hypot(f.x - player.x, f.y - player.y) * m;
  if (expedition.landed.some(f => isBad('fish', f.got, expedition.stats.daysTraveled) && (repose.lids === 1 || off(f) > FISH_SEEN))) {
    expedition.landed = expedition.landed.filter(f => !isBad('fish', f.got, expedition.stats.daysTraveled));
    persist();
  }
  const slap = landedFish.update(dt, expedition.landed, m, drawnAt, player.x * m, player.y * m);
  if (slap) sound.slap(0, 0, 0.35 * slap);
}
const FISH_SEEN = 60; // metres

// The fish on the bank under the pointer (screen position), if in reach.
const fishUnder = (sx: number, sy: number) => player.fly || seated || bed ? null : landedFish.pick(reachFor(sx, sy));
function pickUpFish(fish: Landed) {
  if (!expedition.takeLanded(fish)) return;
  inventory.putBack('fish', [fish.got]);
  landedAt = performance.now();
  sound.barter();
  persist();
}

// --- Mushrooms and berries ---
// The brown caps, or bush with berries on it, under the pointer (screen position), if in reach. They have no label, which would be a distraction in the woods.
const patchUnder = (sx: number, sy: number) => player.fly || seated ? null : debris.patchUnder(reachFor(sx, sy).ray, REACH);
function pickPatch(patch: Patch) {
  if (isBerries(patch)) inventory.add('berries', BERRIES_ON_SPRIG);
  else inventory.add('caps', CAPS_IN_PATCH);
  expedition.pick(debris.pick(patch));
  sound.pluck();
  persist();
}

// Eats something from your pack, on the move if you like: the first you have of
// these, those that go bad soonest coming first, and mushrooms, which never do,
// last. Of mushrooms and berries you eat as many as make a meal.
const FOODS = [['cookedFish', FISH_HOURS], ['berries', BERRY_HOURS], ['cooked', STEAK_HOURS], ['smokedFish', FISH_HOURS], ['smoked', STEAK_HOURS], ['caps', CAP_HOURS]] as const;
function eat() {
  if (player.fly) return;
  const food = FOODS.find(([item]) => inventory.has(item)), raw = rawFood();
  const refusal = expedition.eatRefusal() ?? (food ? null
    : raw ? `Your ${raw} is raw. Cook it on the stone by a campfire first.` : 'You’ve nothing to eat.');
  if (refusal || !food) { if (refusal) hud.say(refusal); return; }
  const [item, hours] = food;
  if (item === 'berries' || item === 'caps') inventory.take(item, expedition.eatSnacks(inventory.count(item), hours));
  else { inventory.take(item); expedition.eat(hours); }
  sound.eat();
  persist();
}
expedition.onStomach = noise => hud.stomachNoise(sound.stomach(noise));

// The fires in villages and homesteads warm and dry you as your own do.
expedition.hearthNear = (x, y, reach) => { const m = settings.metresPerTile; return settlementModels.isByFire(x * m, y * m, reach * m); };

// --- Rain, and being wet (playerStats.ts) ---
let keptOff = 0; // how much of the rain and snow is kept off you: 0 to 1
let coverAsked = 0;
expedition.rainCover = at => at ? rainKeptOff(at) : keptOff;
// What a roof and what trees keep off a spot in tiles, by what's over `eye` (standing there, unless it's given).
function coverOver(x: number, y: number, eye = new THREE.Vector3(x * settings.metresPerTile, floorHeight(x, y).eye, y * settings.metresPerTile)) {
  const { roof, leaves } = overhead([ruins.group, settlementModels.group, landmarkModels.group, wonderModels.group, roadModels.group,
    ...cities.map(c => c.group), ...(camp ? [camp.group] : [])], eye, expedition.foliage.leaves === 'bare');
  return { roof, trees: Math.max(leaves * SHELTERS,settings.trees ? trees.rainCover(x, y) : 0) };
}
function rainKeptOff({ x, y }: { x: number; y: number }): number {
  const over = coverOver(x, y);
  return Math.max(over.roof, over.trees);
}
// What's over your head, looked at a few times a second while anything's falling.
function takeCover(now: number, weather: WeatherEvent) {
  if (!/rain|storm|snow|blizzard/.test(weather.type) || player.fly) { keptOff = weatherFx.roofed = weatherFx.wooded = 0; return; }
  if (now - coverAsked < 400) return;
  coverAsked = now;
  const over = coverOver(player.x, player.y, camera.position), roof = weatherFx.sheltered ? 1 : over.roof, m = settings.metresPerTile;
  // Your own shelter only thins what you see: expedition.ts counts it for itself.
  weatherFx.roofed = Math.max(roof, expedition.shelterAt(camera.position.x / m, camera.position.z / m)?.keepsOff ?? 0);
  weatherFx.wooded = over.trees;
  keptOff = Math.max(roof, over.trees);
}

// You shiver, wet through and cold enough for it to be costing you your health, till you begin to warm up.
const SHIVERS_FROM = 50; // warmth
let shiverIn = 2, warmthWas = 100; // seconds till the next, and your warmth last frame
function tendShivers(dt: number) {
  const { warmth, wetPenalty } = expedition.stats, falling = warmth < warmthWas || warmth === 0;
  warmthWas = warmth;
  if (wetPenalty < WET_FROM || warmth >= SHIVERS_FROM || !falling || dead || isHelpless() || player.fly) return;
  if ((shiverIn -= dt) > 0) return;
  const cold = 1 - warmth / SHIVERS_FROM;
  shiverIn = THREE.MathUtils.lerp(22, 9, cold) * (0.7 + Math.random() * 0.6);
  sound.shiver(cold);
}

// Smoke off what's burnt. Returns how loud the rest is cooking, 0 to 1.
function tendSteaks(dt: number): number {
  let loud = 0;
  for (const f of expedition.fires) for (const s of f.steaks ?? []) {
    const at = fires.steakAt(s);
    if (!at) continue;
    if (doneness(s) === 'burnt') { if (Math.random() < dt * 7) smoke.wisp(at); }
    else loud += 0.5 * Math.max(0, 1 - at.distanceTo(camera.position) / FRYING_EARSHOT);
  }
  return Math.min(1, loud);
}

// --- Stops on the way ---
const STOP_REACH = 30; // metres from your eye to a stop you can touch: a landmark, or the ground on a summit or shore

const isWater = (x: number, y: number) => terrain.sample(x, y).wet > 0;

// The stop you're at, if the pointer (screen position) is on it.
function stopUnder(sx: number, sy: number) {
  const stop = player.fly ? null : journey.stopAt(player.x, player.y, isWater);
  if (!stop) return null;
  if (!stop.natural || stop.natural === 'bridge') {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1), camera);
    ray.far = STOP_REACH;
    if (stop.natural) return roadCrossings.isUnder(ray) ? stop : null;
    return landmarkModels.pick(ray)?.id === stop.id ? stop : null;
  }
  if (stop.natural === 'wonder') {
    const ray = new THREE.Raycaster(), m = settings.metresPerTile;
    ray.setFromCamera(new THREE.Vector2(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1), camera);
    ray.far = stop.wonder === 'stacks' ? (stop.reach + OPEN_SEA.shore) * m : STOP_REACH; // you can't walk out to the stacks
    const hit = wonderModels.pick(ray), ground = groundUnder(sx, sy);
    return hit?.wonder.id === stop.id && !(ground && ground.distance < hit.distance) ? stop : null;
  }
  if (stop.natural === 'peak') {
    // What stands on the summit is part of it.
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1), camera);
    ray.far = STOP_REACH;
    if (landmarkModels.pick(ray)?.id === markerOf(stop)) return stop;
  }
  const hit = groundUnder(sx, sy);
  if (!hit || hit.distance > STOP_REACH) return null;
  return stop.natural === 'peak' || isWater(hit.x / settings.metresPerTile, hit.z / settings.metresPerTile) ? stop : null;
}

// Coming up to a stop sketches it on the map.
let stopsCheckedAt = 0;
function noticeStops(now: number) {
  if (now - stopsCheckedAt < 500 || player.fly) return;
  stopsCheckedAt = now;
  const stop = journey.stopAt(player.x, player.y, isWater);
  if (stop && journey.see(stop.id)) {
    hud.say(`You’ve come to ${stop.name}, ${stop.words}. You sketch it on your map.`);
    persist();
  }
}

function touchStop(stop: { id: string; name: string }) {
  const marked = journey.mark(stop.id), find = findOfStop(stop.id);
  const gained = find ? renown.discover({ ...find, name: stop.name }, expedition.stats.daysTraveled) : 0;
  if (gained) hud.say(withRenown(`Discovered ${stop.name}`, gained));
  else hud.say(marked ? `You mark ${stop.name} on your map.` : `You’ve marked ${stop.name} already.`);
  persist();
}

// --- Renown: finds sighted through the spyglass, and discovered up close ---
const DISCOVER_REACH = 15; // metres from your eye to a landmark you can discover
const SIGHT_RADIUS = 33;   // pixels from the middle of the glass a find may be: a circle three times as wide as the crosshair (#spyglass in index.html)
const SIGHT_SIZE = 0.04;   // of the view's height: how big a landmark must look to make out
const GUESS = 0.08;        // of the distance: how far out you may judge where a sighting lies

// The peaks, lakes and rare sights the directions use, with any within so many tiles of a spot among them.
const naturalsOf = (routes: typeof journey.routesSoFar) => routes.flatMap(r => r?.stops ?? []).filter(isNatural).filter(s => s.natural !== 'bridge');
const routeNaturals = (x: number, y: number, within: number) => naturalsOf(journey.routesNear(x, y, within));
const naturals = new NaturalFinds(terrain, (x, y) => routeNaturals(x, y, 60));

// A rare sight, which is worth finding, but for the meadows: they're only for looking at.
const wonderFind = (w: Wonder): Sighting => ({ id: w.id, kind: 'wonder', what: WONDERS[w.kind].words, x: w.x, y: w.y });
const naturalFind = (s: NaturalStop): Sighting => s.wonder ? wonderFind(s.wonder) : ({
  id: s.id, kind: s.natural === 'peak' ? 'peak' : 'lake', x: s.x, y: s.y,
  what: s.natural !== 'peak' ? s.words : s.marker ? `${s.look} crowned with ${kindOf('summit').variants[s.marker]}` : s.look!,
});
// What stands on a peak the directions use is part of the peak.
function landmarkFind(l: Landmark): Sighting {
  const peak = l.kind === 'summit' ? routeNaturals(l.x, l.y, 60).find(s => markerOf(s) === l.id) : undefined;
  return peak ? naturalFind(peak) : { id: l.id, kind: 'landmark', what: describe(l), x: l.x, y: l.y };
}
function findOfStop(id: string): Sighting | null {
  const routes = journey.routesSoFar; // you've come to it, so its route is planned
  const landmark = routes.flatMap(r => r?.landmarks ?? []).find(l => l.id === id), natural = naturalsOf(routes).find(s => s.id === id);
  return landmark ? landmarkFind(landmark) : natural ? naturalFind(natural) : null;
}

// A stop keeps the name the directions give it. Anything else gets its own.
function nameOfFind(id: string): string {
  const asStop = journey.stopName({ id });
  if (asStop) return asStop;
  const taken = new Set([...journey.places.map(p => p.name), ...renown.finds.map(f => f.name)]);
  for (let n = 0; ; n++) {
    const name = randomRuinName(randomFrom(`${seed}:${id}:name:${n}`));
    if (!taken.has(name)) return name;
  }
}

// Ruins and the City count once spotted, and again once reached.
function creditPlace(id: string): number {
  const p = journey.find(id), kind = isCity(id) ? 'capital' : id.startsWith('ruins_') ? 'ruins' : null;
  if (!p || !kind || p.known === 'rumoured') return 0;
  const find = { id, kind, what: id === 'capital' ? 'the City' : kind === 'capital' ? 'a city' : p.label ? `ruins ${p.label}` : 'ruins', x: p.tileX, y: p.tileY } as const;
  const day = expedition.stats.daysTraveled;
  return p.known === 'found' ? renown.discover({ ...find, name: p.name }, day) : renown.sight(find, day);
}
for (const p of journey.places) creditPlace(p.id); // what was found before there was renown

// Seen from `metres` off: marked on the map about where you judge it lies.
function sight(find: Sighting, metres: number) {
  const rand = randomFrom(`${seed}:${find.id}:guess`), off = metres / settings.metresPerTile * GUESS * rand(), a = rand() * Math.PI * 2;
  const gained = renown.sight({ ...find, x: find.x + Math.cos(a) * off, y: find.y + Math.sin(a) * off }, expedition.stats.daysTraveled);
  if (!gained) return;
  hud.say(withRenown(`Sighted ${find.what}`, gained));
  persist();
}

function discover(find: Sighting) {
  const name = nameOfFind(find.id);
  const gained = renown.discover({ ...find, name }, expedition.stats.daysTraveled);
  if (!gained) return;
  hud.say(withRenown(`Discovered ${name}`, gained));
  persist();
}

// Whether you're up on a lone peak, near enough its top: a cheap look round
// first, as this is asked all the time.
function peakHere(): NaturalStop | null {
  const { x, y } = player, h = terrain.sample(x, y).height;
  for (let a = 0; a < 8; a++) if (terrain.sample(x + Math.cos(a * Math.PI / 4) * 40, y + Math.sin(a * Math.PI / 4) * 40).height >= h) return null;
  const peak = naturals.peakAt(x, y);
  return peak && Math.hypot(peak.x - x, peak.y - y) <= peak.reach ? peak : null;
}

// The find under the pointer (screen position) that you're near enough to
// discover, if any and not discovered yet: a landmark, the peak you stand on,
// or the lake on whose shore you stand.
function findUnder(sx: number, sy: number): Sighting | null {
  if (player.fly) return null;
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1), camera);
  ray.far = STOP_REACH;
  const fresh = (f: Sighting | null) => f && !renown.isDiscovered(f.id) ? f : null;
  const hit = landmarkModels.pick(ray), l = hit && landmarkModels.shownNow.find(m => m.id === hit.id);
  if (l) {
    const find = landmarkFind(l);
    return fresh(find.kind === 'peak' ? (peakHere()?.id === find.id ? find : null) : hit!.distance <= DISCOVER_REACH ? find : null);
  }
  const ground = groundUnder(sx, sy), wonder = wonderModels.pick(ray);
  if (wonder && wonder.distance <= DISCOVER_REACH && !(ground && ground.distance < wonder.distance)) return fresh(wonderFind(wonder.wonder));
  if (!ground || ground.distance > STOP_REACH) return null;
  const gx = ground.x / settings.metresPerTile, gy = ground.z / settings.metresPerTile;
  if (isWater(gx, gy)) { const lake = naturals.lakeAt(gx, gy); return fresh(lake && naturalFind(lake)); }
  const peak = peakHere();
  return fresh(peak && naturalFind(peak));
}

// Landmarks and peaks by the crosshair, landmarks big enough to make out, and
// the lake under it.
function sightFinds() {
  const m = settings.metresPerTile, forward = camera.getWorldDirection(new THREE.Vector3()), fov = THREE.MathUtils.degToRad(camera.fov);
  const aimedAt = landmarkModels.pick(crosshairRay())?.id;
  for (const l of landmarkModels.shownNow) {
    const find = landmarkFind(l);
    if (renown.find(find.id)) continue;
    const h = heightOf(l), foot = new THREE.Vector3(l.x * m, waterOrGround(l.x * m, l.y * m), l.y * m);
    const at = foot.clone().setY(foot.y + h * 0.6), top = foot.clone().setY(foot.y + h);
    const d = at.distanceTo(camera.position);
    if (d > sightRange() || h / d < SIGHT_SIZE * fov) continue;
    if (d > FOREST_SIGHT * m && inTrees(terrain, l)) continue; // the trees hide it
    if (l.id !== aimedAt && !(isByCrosshair(foot, top) && canSee(camera.position, at, groundAt))) continue;
    sight(find, d);
  }
  const hit = groundUnder(), wonder = wonderModels.pick(crosshairRay());
  if (wonder && wonder.distance < sightRange() && !(hit && hit.distance < wonder.distance) && !renown.find(wonder.wonder.id)) sight(wonderFind(wonder.wonder), wonder.distance);
  if (hit && isWater(hit.x / m, hit.z / m)) {
    const lake = naturals.lakeAt(hit.x / m, hit.z / m);
    if (lake && !renown.find(lake.id)) sight(naturalFind(lake), hit.distance);
    return;
  }
  // A peak, with its top by the crosshair and in sight. The
  // crosshair often falls on the foothills before it, so look beyond them too.
  const range = sightRange(), flat = forward.clone().setY(0).normalize();
  const probes = hit ? [1, 1.3, 1.7, 2.2, 3].map(k => hit.distance * k) : [0.2, 0.35, 0.5, 0.7, 0.9].map(k => k * range);
  let worked = 0; // new ground to work out: one spot per look, so panning stays smooth
  for (const d of probes.filter(d => d <= range)) {
    const x = (camera.position.x + flat.x * d) / m, y = (camera.position.z + flat.z * d) / m;
    if (!naturals.knowsPeak(x, y) && worked++) break;
    const peak = naturals.peakAt(x, y);
    if (!peak || renown.find(peak.id)) continue;
    const top = groundPoint(peak.x, peak.y);
    top.y += 3;
    if (!isByCrosshair(top) || !canSee(camera.position, top, groundAt)) continue;
    sight(naturalFind(peak), top.distanceTo(camera.position));
    return;
  }
}

function readCarving(ruinsId: string, stage: number) {
  const already = journey.isRead(ruinsId, stage);
  const r = journey.readCarving(ruinsId, stage);
  if (!r) return;
  if (r.first) buildRuins(); // the next ruins are out there now
  persist();
  tell('Painted on the stone', [
    already ? 'You’ve copied this one already. Your rendering of it:' : 'You copy the inscription into your journal and puzzle out its meaning:',
    `“${r.text}”`,
    ...(r.first ? [r.leadsTo === 'capital' ? 'It seems to tell the way to the City itself.' : r.leadsTo === 'capital_2' ? `It seems to tell the way to ${r.goal} itself.` : 'It seems to tell the way to more ruins.'] : []),
    `${r.found} of ${r.total} inscriptions found here.${r.found < r.total ? ' There must be more among the stones.' : ' That’s all of them.'}`,
  ]);
}

function takeArtifact(ruinsId: string) {
  const id = journey.takeArtifact(ruinsId);
  if (!id) return;
  gainArtifact(id);
  persist();
  const { emoji, flavor, use } = ARTIFACTS[id];
  tell(`${emoji} ${ITEMS[id].name}`, [flavor, use]);
}

// An artifact is yours, found or bought: nobody else has one like it now.
function gainArtifact(id: ArtifactId) {
  own(expedition.stats, id);
  if (!inventory.has(id)) inventory.add(id);
  for (const s of journey.sites) if (!s.isCapital) ruins.changeArtifact(s.id, journey.artifactIn(s.id));
  settlementModels.withdraw(id);
}

// Announces something longer, for as long as it takes to read.
const WORDS_PER_SECOND = 4;
const tell = (title: string, lines: string[]) =>
  hud.announce(title, lines, Math.max(5, lines.join(' ').split(' ').length / WORDS_PER_SECOND));

// Shows a dialog with the mouse free and no keys stuck down.
function ask(options: Parameters<typeof showModal>[0]) {
  keys.clear();
  document.exitPointerLock();
  return showModal(options);
}

// Deletes a pin, on a second click while the notice about it is up.
let doomedPin = { id: '', until: 0 };
function editPin(id: string) {
  if (!journey.find(id) || !id.startsWith('pin_')) return;
  if (doomedPin.id !== id || performance.now() > doomedPin.until) {
    const seconds = 5;
    doomedPin = { id, until: performance.now() + seconds * 1000 };
    hud.announce('Delete this pin?', ['Click it again to delete it.'], seconds);
    return;
  }
  doomedPin.id = '';
  journey.removePin(id);
  persist();
  hud.announce('Pin deleted', [], 1);
}

// The pin at a screen point, if one is there and nothing stands in the way.
function pinAt(screenX: number, screenY: number): string | null {
  const hit = pins.pick(screenX, screenY, camera, innerWidth, innerHeight);
  if (!hit) return null;
  return canSee(camera.position, hit.point.clone().setY(hit.point.y + 2), groundAt) ? hit.id : null;
}

// --- Surveying ---
const SPYGLASS_FOV = 18, SPYGLASS_FOV_MIN = 5, SPYGLASS_FOV_MAX = 45;
let spyglassFov = SPYGLASS_FOV;
const pointer = { x: 0, y: 0 }; // where the mouse was last pressed
const isSurveying = () => expedition.action?.id === 'survey';
// Sight stops where the haze swallows everything.
const sightRange = () => settings.viewDistance * weatherFx.sky.visibility * 0.95;

// The ground a screen position points at. Defaults to the crosshair.
function groundUnder(screenX = innerWidth / 2, screenY = innerHeight / 2) {
  const dir = new THREE.Vector3(screenX / innerWidth * 2 - 1, 1 - screenY / innerHeight * 2, 0.5)
    .unproject(camera).sub(camera.position).normalize();
  return castToGround(camera.position, dir, sightRange(), groundAt);
}

// The glass goes to whatever is in the middle of your view. Only if that's bare
// ground close by is it raised, just enough to look past it: walking along, the
// middle of the view is often a patch of grass below what you're looking at.
const GLASS_NEAR = 60; // metres
function aimGlass() {
  const things = [...ruins.outlines, landmarkModels.group, roadCrossings.group, canoes.group, fires.group];
  const ray = crosshairRay();
  if (!cityUnder(ray) && ray.intersectObjects(things, true).length === 0) pitch = raiseGaze(camera.position, yaw, pitch, GLASS_NEAR, groundAt);
}

// The id of the city a ray meets, if any: goes by a box about its walls, as it's too much to try every stone.
function cityUnder({ ray, far }: THREE.Raycaster): string | null {
  const HIGH = 9, i = cities.findIndex(city => {
    if (!city.isBuilt) return false;
    const met = ray.intersectBox(new THREE.Box3(new THREE.Vector3(city.x - WALL, city.y, city.z - WALL), new THREE.Vector3(city.x + WALL, city.y + HIGH, city.z + WALL)), new THREE.Vector3());
    return !!met && met.distanceTo(ray.origin) <= far;
  });
  return i < 0 ? null : cityGrounds[i].id;
}

// Along the crosshair, as far as the ground it falls on.
function crosshairRay(): THREE.Raycaster {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(0, 0), camera);
  ray.far = groundUnder()?.distance ?? sightRange();
  return ray;
}

// Whether a point, or any of an upright line from foot to top, is drawn within
// SIGHT_RADIUS of the crosshair.
function isByCrosshair(foot: THREE.Vector3, top = foot): boolean {
  const ends = [foot, top].map(p => p.clone().applyMatrix4(camera.matrixWorldInverse));
  if (ends.some(p => p.z > -camera.near)) return false; // behind you
  const [a, b] = ends.map(p => p.applyMatrix4(camera.projectionMatrix)).map(p => new THREE.Vector3(p.x * innerWidth / 2, p.y * innerHeight / 2, 0));
  const middle = new THREE.Vector3();
  return new THREE.Line3(a, b).closestPointToPoint(middle, true, new THREE.Vector3()).length() <= SIGHT_RADIUS;
}

const peakOf = (id: string) => isCity(id) ? cities[cityGrounds.findIndex(c => c.id === id)].peak : ruins.peak(id);

// Anything notable by the crosshair, with nothing in the way?
function lookForSites() {
  const ray = crosshairRay(), aimedAt = ruins.siteUnder(ray) ?? cityUnder(ray);
  for (const { id } of journey.sites) {
    const peak = peakOf(id);
    if (!peak || peak.distanceTo(camera.position) > sightRange()) continue;
    const foot = peak.clone().setY(Math.min(peak.y, groundAt(peak.x, peak.z)));
    if (id !== aimedAt && !(isByCrosshair(foot, peak) && canSee(camera.position, peak, groundAt))) continue;
    const message = journey.spot(id);
    if (message) hud.say(withRenown(message, creditPlace(id)));
  }
  sightFinds();
  surveyVillages();
}

// Villages by the crosshair and in sight, of those already worked out: marked
// on the map (relations.ts `KnownVillage`) about where you judge they lie.
// Homesteads, which are many, aren't.
const ROOFS = 8; // metres up a village you need to see
function surveyVillages() {
  if (!settlements) return;
  const m = settings.metresPerTile, range = sightRange();
  for (const s of settlements.near(player.x, player.y, range / m, ['village'], false)) {
    if (relations.village(s.id)) continue;
    const foot = new THREE.Vector3(s.x * m, waterOrGround(s.x * m, s.y * m), s.y * m), top = foot.clone().setY(foot.y + ROOFS * 2);
    const at = foot.clone().setY(foot.y + ROOFS), d = at.distanceTo(camera.position);
    if (d > range || d < s.reach || !isByCrosshair(foot, top) || !canSee(camera.position, at, groundAt)) continue;
    const rand = randomFrom(`${seed}:${s.id}:guess`), off = d / m * GUESS * rand(), a = rand() * Math.PI * 2;
    relations.surveyVillage(s.id, s.nation, s.x + Math.cos(a) * off, s.y + Math.sin(a) * off, expedition.stats.daysTraveled);
    persist();
  }
}

// What the crosshair falls on first, in metres: a landmark, ruins, the City, anything else that's built, or the
// ground. By what you'd bump into, and by what's drawn where that's only roughly the same.
const ON_FACE = 1; // metres this side of a wall that a pin stands, so its column isn't half sunk in it
function markUnder(): { x: number; z: number } | null {
  const ray = crosshairRay(), { origin, direction } = ray.ray;
  const struck = solids.strike(origin, direction, ray.far);
  ray.far = struck ?? ray.far;
  const drawn = ray.intersectObjects([...ruins.outlines, landmarkModels.group, roadCrossings.group, ...cities.filter(c => c.isBuilt).map(c => c.group)], true)[0];
  const distance = drawn?.distance ?? struck;
  return distance === null ? groundUnder() : ray.ray.at(Math.max(0, distance - ON_FACE), new THREE.Vector3());
}

// The pin the crosshair is on, if any, unless a landmark or a wall hides it.
function pinInGlass(): string | null {
  const id = pinAt(innerWidth / 2, innerHeight / 2), pin = id && journey.find(id);
  if (!pin) return null;
  const mark = markUnder(), m = settings.metresPerTile, off = (x: number, z: number) => Math.hypot(x - camera.position.x, z - camera.position.z);
  return !mark || off(pin.tileX * m, pin.tileY * m) <= off(mark.x, mark.z) + ON_FACE ? id : null;
}

// Drops a pin where the crosshair points.
async function dropPin() {
  const hit = markUnder();
  if (!hit) { hud.say('That’s too far away to make out.'); return; }
  const x = hit.x / settings.metresPerTile, y = hit.z / settings.metresPerTile;
  journey.addLandmark(x, y, '', expedition.stats.daysTraveled); // pins go by colour, unnamed
  hud.say('You mark the spot with a pin. Click its column to delete it.');
  persist();
}

// Names over the places in sight through the spyglass. No distances, and nothing
// while walking, so they don't do the navigating.
function labelsInView(): Label[] {
  if (!isSurveying()) return [];
  const labels: Label[] = [];
  for (const p of journey.places) {
    if (p.known === 'rumoured' || p.id.startsWith('pin_')) continue;
    const at = peakOf(p.id) ?? groundPoint(p.tileX, p.tileY);
    at.y += 5;
    const distance = at.distanceTo(camera.position);
    if (distance > sightRange() || distance < 12) continue;
    const screen = at.clone().project(camera);
    if (screen.z > 1 || Math.abs(screen.x) > 1 || Math.abs(screen.y) > 1 || !canSee(camera.position, at, groundAt)) continue;
    labels.push({
      id: p.id, text: p.name, editable: false,
      x: (screen.x + 1) / 2 * innerWidth, y: (1 - screen.y) / 2 * innerHeight,
    });
  }
  return labels;
}

// Where a pin's column of light stands: on the ground, or on the water over it.
// Pins are mostly miles off, where working out the settlements froze the game for a moment, and a
// beam into the sky doesn't show a terrace's few metres: so only those already worked out count.
function pinFoot(p: { tileX: number; tileY: number }) {
  const { height, waterLevel } = known.sample(p.tileX, p.tileY);
  return new THREE.Vector3(p.tileX * settings.metresPerTile, Math.max(height, waterLevel) * settings.verticalScale, p.tileY * settings.metresPerTile);
}

let dead = false;
let paused = !autorun;
const isPaused = () => dead || paused || isModalOpen();

function setPaused(on: boolean) {
  if (dead) return;
  paused = on;
  overlay.hidden = !on;
  hud.holdNotice(on);
  syncMouse();
  if (!on) return;
  keys.clear();
  endFlight();
  persist();
}
overlay.addEventListener('click', begin); // anywhere on it, its Resume button included
function begin() { setPaused(false); }

// --- Flying to the next waypoint, for testing ---
// For as long as J is held down.
const TO_WAYPOINT = { pace: 25, height: 40, ahead: 25 }; // times walking speed (as F with Shift), metres above the ground, tiles looked ahead for hills
let flight: NonNullable<Journey['nextWaypoint']> | null = null;

function flyToWaypoint() {
  if (flight || knocked || fell || climb) return;
  noticeStops(performance.now()); // so that pressing again at once goes on to the next
  const next = journey.nextWaypoint;
  if (!next) { hud.say('You’ve read no directions beyond here to fly by.'); return; }
  flight = next;
  player.fly = true;
  expedition.cancelAction();
  yaw = Math.atan2(player.x - next.x, player.y - next.y);
}

// Your velocity on the way, in metres a second: none once you're just within reach.
function flightVelocity(dt: number, to: NonNullable<typeof flight>) {
  const dx = to.x - player.x, dy = to.y - player.y, off = Math.hypot(dx, dy);
  const isThere = off < 0.5 || (to.isStop ? journey.stopAt(player.x, player.y, isWater)?.id === to.id : off <= to.reach);
  if (isThere) return { x: 0, y: 0 };
  const speed = Math.min(settings.walkSpeed * TO_WAYPOINT.pace, off * settings.metresPerTile / dt);
  return { x: dx / off * speed, y: dy / off * speed };
}

function endFlight() {
  if (!flight) return;
  flight = null;
  player.fly = false;
  velocity.x = velocity.y = 0;
  stopsCheckedAt = -Infinity;
}

// --- New game ---
// The button's on the pause screen, where a click anywhere else goes back to the game.
const newGameButton = document.getElementById('new-game')!;
newGameButton.addEventListener('click', e => { e.stopPropagation(); void newGame(); });
let leaving = false; // stops the save on the way out from bringing the old game back
async function newGame() {
  const world = await ask({
    title: 'New game', confirm: 'Start',
    text: [
      `Name a world to explore. The same name always makes the same world. You’re in “${seed}” now.`,
      'You’ll start from scratch. There is only one save, so this game’s progress will be erased.',
    ],
    input: { value: randomRuinName(), random: randomRuinName },
  });
  if (!world) return;
  leaving = true;
  deleteFirstPerson();
  location.href = `${location.pathname}?seed=${encodeURIComponent(world)}`;
}

// Looking around: the game captures the mouse, so moving it looks and a click
// acts on whatever the reticle is on. You get the cursor back while paused (Esc)
// or with the journal or map open. K frees it for good, until K again: then you
// look by dragging, and click things where the cursor is.
const view = renderer.domElement;
const DRAG_LOOK = 0.004, FREE_LOOK = 0.0022; // radians per pixel
const TURN_SPEED = 1.9;                       // radians per second, arrow keys

function look(e: MouseEvent, sensitivity: number) {
  if (isHelpless() || isHeld()) return;
  sensitivity *= camera.fov / settings.fov; // steadier through the spyglass
  if (following && (following.fought += Math.hypot(e.movementX, e.movementY) * sensitivity) > 0.2) following = null;
  yaw  -= e.movementX * sensitivity;
  pitch =THREE.MathUtils.clamp(pitch - e.movementY * sensitivity, -1.55, 1.55);
}
let freeMouse = !view.requestPointerLock || matchMedia('(pointer: coarse)').matches; // dragging, by choice or for want of a mouse
let freedAt = -Infinity; // when Esc last took the mouse back
let capturePending = false;
const isCaptured = () => document.pointerLockElement === view;
const wantsCapture = () => !freeMouse && !isPaused() && !hud.isPanelOpen() && !isListening();

// Captures or frees the mouse, whichever suits what's on the screen. Call it
// from a key or click: browsers won't capture the mouse otherwise.
function syncMouse(clicked = false) {
  if (!wantsCapture()) { if (document.pointerLockElement) document.exitPointerLock(); return; }
  if (isCaptured() || capturePending) return; // asking twice can make the browser let go again, which reads as Esc
  const capture = async () => {
    if (!wantsCapture() || isCaptured()) return;
    capturePending = true;
    try { await view.requestPointerLock(); } finally { capturePending = false; }
  };
  // Browsers refuse for about a second after Esc, so try once more after that.
  capture().catch(() => setTimeout(() => capture().catch(() => {
    if (isArriving()) return; // a new game opens without a click: you look about without it (pointermove), and the next click gets it
    if (!clicked) { hud.say('Click to look around.'); return; }
    freeMouse = true;
    hud.say('Your browser won’t let the game have the mouse. Drag to look around instead.');
  }), 1300));
}
function toggleMouseLook() {
  freeMouse = !freeMouse;
  hud.say(freeMouse ? 'Drag to look around. Press K to look by moving the mouse.' : 'Move the mouse to look around.');
  syncMouse();
}
// Just after the mouse is captured, browsers may report the whole way from
// where the cursor was to the middle of the screen as one movement, which would
// swing the view, so the first movements after capture don't count.
const SETTLING = 100; // ms
let capturedAt = -Infinity, settled = true;
// Freed without our asking: that was Esc, which pauses.
document.addEventListener('pointerlockchange', () => {
  if (isCaptured()) { capturedAt = performance.now(); settled = false; return; }
  if (!wantsCapture()) return;
  freedAt = performance.now();
  // From your work or your bed, it only gets you up. Browsers want a click before the mouse can be had again.
  if (seated || isResting()) {
    if (seated) standUp(); else expedition.cancelAction();
    hud.say('Click to look around.');
    return;
  }
  setPaused(true);
});

// Whether a click at a screen point would do something.
const isClickable = (x: number, y: number) => {
  if (cast) return true; // it's for your line, wherever it is
  if (campThingUnder(x, y)) return true;
  if (pinAt(x, y) !== null || (!player.fly && ruinThingAt(x, y) !== null)) return true;
  const steak = steakUnder(x, y);
  if (steak) return doneness(steak.steak) !== 'raw';
  const stone = stoneUnder(x, y);
  if (stone) return cookRefusal(stone.fire) === null;
  const rack = rackUnder(x, y);
  if (rack) return rack.hung.length > 0 || !!rawFood();
  if (trapUnder(x, y) || fishUnder(x, y)) return true;
  return inscriptionUnder(x, y) !== null || wareUnder(x, y) !== null || villagerUnder(x, y) !== null || fireAt(x, y) !== null || campUnder(x, y) !== null || leanToUnder(x, y) !== null || carcassUnder(x, y) !== null || patchUnder(x, y) !== null || stopUnder(x, y) !== null || findUnder(x, y) !== null || castUnder(x, y) !== null;
};

// What to say of what's under the screen position, in the order a click looks
// for them: what a click would do to things in camp, or what something on a
// trader's blanket is and costs. Null if it's something else.
function labelAt(x: number, y: number): string | null {
  if (cast) return 'Pull in your line';
  const inTent = campThingUnder(x, y);
  if (inTent) return (inTent.gear ?? inTent.thing)?.label ?? null;
  if (pinAt(x, y) !== null || (!player.fly && ruinThingAt(x, y) !== null)) return null;
  const steak = steakUnder(x, y);
  if (steak) return `${doneness(steak.steak) === 'burnt' ? 'Throw away' : 'Take'} ${steak.steak.fish ? 'fish' : 'steak'}`;
  if (stoneUnder(x, y)) return rawFood() === 'fish' ? 'Cook fish' : 'Cook steak';
  const rack = rackUnder(x, y);
  if (rack) return rackLabel(rack);
  if (trapUnder(x, y)) return 'Take up trap';
  if (fishUnder(x, y)) return 'Take fish';
  const ware = wareUnder(x, y);
  if (ware) return wareLabel(ware);
  if (villagerUnder(x, y)) return null;
  const fire = fireAt(x, y), own = expedition.camp?.fire;
  if (fire) return own && own.x === fire.x && own.y === fire.y ? 'Douse fire and pack up camp' : 'Douse fire';
  const thing = campUnder(x, y);
  if (!thing) return leanToUnder(x, y) ? 'Lay out your bed' : castUnder(x, y) ? 'Cast your line' : null;
  if (thing.what === 'seat') return 'Sit and work';
  return thing.what === 'pack' || (expedition.campFireOut() && !expedition.bedOpens) ? 'Pack up camp' : 'Sleep';
}

// The reticle: a dot that opens into a ring over anything you can click, with
// a word on what clicking does to things in camp, or on what's for trade.
const reticle = document.getElementById('reticle')!;
const reticleLabel = document.getElementById('reticle-label')!;
let aimedAt = 0;
function updateReticle(now: number) {
  reticle.hidden = !isCaptured() || isPaused() || isHelpless() || isHeld() || isSurveying() || rifle.isAiming || heldFish.isUp; // the spyglass has crosshairs of its own, and the rifle its sights
  if (reticle.hidden) reticleLabel.hidden = true;
  if (reticle.hidden || now - aimedAt < 100) return;
  aimedAt = now;
  const on = isClickable(innerWidth / 2, innerHeight / 2);
  reticle.classList.toggle('on', on);
  const label = on ? labelAt(innerWidth / 2, innerHeight / 2) : null;
  reticleLabel.hidden = !label;
  if (label) reticleLabel.textContent = label;
}

// Whether a click there is the second one a message asked for: to delete a pin, take a trader's offer, or take on an errand. Or it's for your line, which won't wait, or the fish you're holding up.
function isAnswer(sx: number, sy: number): boolean {
  const now = performance.now();
  if (isHelpless()) return false;
  if (isSurveying()) return !!doomedPin.id && now < doomedPin.until && pinInGlass() === doomedPin.id;
  if (cast || heldFish.isUp) return true;
  if (doomedPin.id && now < doomedPin.until && pinAt(sx, sy) === doomedPin.id) return true;
  if (errandOffer && now - errandOffer.at < OFFER_STANDS && villagerUnder(sx, sy)?.villager === errandOffer.villager) return true;
  return !!asked && now - asked.at < OFFER_STANDS && wareUnder(sx, sy)?.ware === asked.ware;
}

let capturing = false; // this press is only to capture the mouse
let spent = false;     // this press was for the rifle
const aims = (e: PointerEvent) => e.button === 2 || (e.button === 0 && e.ctrlKey);
view.addEventListener('pointerdown', e => {
  capturing = wantsCapture() && (!isCaptured() || capturePending);
  if (capturing) { syncMouse(true); return; }
  // Off your feet, a click does nothing but snatch at the ground.
  if (isFalling() && !isPaused() && !isHelpless()) {
    spent = true;
    if (footing.state === 'tumble' && e.button === 0) {
      footing.grab();
      hasGrabbed = true;
      sound.scrape(underfoot.ground, 0.15, 0.6);
    }
    return;
  }
  // Right button (or two fingers on a trackpad, or Ctrl) aims; then a press fires.
  spent = !isPaused() && !isHelpless() && !isHeld() && !isSurveying() && rifle.out && (aims(e) || (isCaptured() && rifle.isAiming));
  if (spent) {
    if (!aims(e)) fireRifle();
    else { rifle.toggleAim(); if (rifle.isAiming) wince('wrist'); }
    return;
  }
  if (isCaptured()) return;
  view.setPointerCapture(e.pointerId);
  view.classList.add('dragging');
  Object.assign(pointer, { x: e.clientX, y: e.clientY });
});
view.addEventListener('pointerup', e => {
  view.classList.remove('dragging');
  if (capturing || spent) { capturing = spent = false; return; }
  const locked = isCaptured();
  // A click rather than a drag, though a hasty one for your line may slip further.
  const still = locked || Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) < (cast ? 25 : 5);
  if (!still || e.button !== 0 || isPaused()) return;
  const sx = locked ? innerWidth / 2 : e.clientX, sy = locked ? innerHeight / 2 : e.clientY;
  // With a message up, a click only fades it out, unless you're being briefed, shooting, or it asked for the click.
  if (!briefing && !rifle.isAiming && !isAnswer(sx, sy) && hud.dismissNotice()) { sound.hush(); return; } // the Commodore stops with his words
  if (isHelpless() || isHeld()) return;
  if (rifle.isAiming) { fireRifle(); return; } // looking by dragging, only a click that didn't drag
  if (isSurveying()) { const pin = pinInGlass(); if (pin) editPin(pin); else void dropPin(); return; } // where the crosshair points, wherever the click was
  if (cast) { strikeLine(); return; } // wherever the click was
  if (heldFish.isUp) { // likewise, and it's away at once; but not while it's still swinging in, from a second click as you caught it
    if (heldFish.group.visible) { heldFish.discard(); stowFish(); }
    return;
  }
  if (clickCamp(sx, sy)) return;
  const id = pinAt(sx, sy);
  if (id) { editPin(id); return; }
  const thing = player.fly ? null : ruinThingAt(sx, sy);
  if (thing?.stage !== undefined) readCarving(thing.ruinsId, thing.stage);
  else if (thing?.artifact) takeArtifact(thing.ruinsId);
  else {
    // Steaks, then the stone they're on, before the fire right beside them.
    const steak = steakUnder(sx, sy), stone = steak ? null : stoneUnder(sx, sy);
    if (steak) { takeSteak(steak); return; }
    if (stone) { cook(stone); return; }
    const rack = rackUnder(sx, sy);
    if (rack) { useRack(rack); return; }
    const trap = trapUnder(sx, sy);
    if (trap) { takeUpTrap(trap); return; }
    const fish = fishUnder(sx, sy);
    if (fish) { pickUpFish(fish); return; }
    // What's on the blanket, before the trader sitting behind it.
    const ware = wareUnder(sx, sy);
    if (ware) { barter(ware); return; }
    const person = villagerUnder(sx, sy);
    if (person) { speakWith(person); return; }
    const again = performance.now() - steakTakenAt < DOUBLE_CLICK;
    const fire = fireAt(sx, sy);
    const inCamp = fire ? null : campUnder(sx, sy);
    if (inCamp) { if (inCamp.what === 'seat') sitDown(); else if (inCamp.what === 'pack') packUpCamp(); else turnIn(); return; }
    const ring = fire ? null : leanToUnder(sx, sy);
    if (ring) { campInLeanTo(ring); return; }
    const inscription = fire ? null : inscriptionUnder(sx, sy);
    if (inscription === MESSAGE) { readMessage(); return; }
    if (inscription) { tell(inscription.title, inscription.lines); return; }
    const carcass = fire ? null : carcassUnder(sx, sy), patch = fire || carcass ? null : patchUnder(sx, sy);
    if (patch) { pickPatch(patch); return; }
    const water = fire ? null : castUnder(sx, sy);
    if (water) { castLine(water); return; }
    const stop = fire || carcass ? null : stopUnder(sx, sy), find = fire || carcass || stop ? null : findUnder(sx, sy);
    if (fire && !again && expedition.douse(fire)) { sound.douse(); persist(); }
    if (carcass) harvest(carcass);
    if (stop) touchStop(stop);
    if (find) discover(find);
  }
});
view.addEventListener('pointercancel', () => view.classList.remove('dragging'));
view.addEventListener('wheel', e => {
  if (!isSurveying()) return;
  spyglassFov = THREE.MathUtils.clamp(spyglassFov * Math.exp(e.deltaY * 0.0015), SPYGLASS_FOV_MIN, SPYGLASS_FOV_MAX);
}, { passive: true });
view.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointermove', e => {
  if (isPaused()) return;
  if (isCaptured()) {
    if (!settled) { settled = performance.now() - capturedAt > SETTLING; return; } // at least the first, and any within SETTLING
    look(e, FREE_LOOK);
    return;
  }
  const following = isArriving() && !freeMouse; // before your first click, the mouse can't be captured
  view.style.cursor = following ? 'none' : '';
  if (following) { look(e, FREE_LOOK); return; }
  if (view.classList.contains('dragging')) look(e, DRAG_LOOK);
  // A pointer over a pin says it can be clicked.
  const overPin = e.target === view && !view.classList.contains('dragging') && !isSurveying() && isClickable(e.clientX, e.clientY);
  view.classList.toggle('over-pin', overPin);
});

function applyScale() {
  world.scale.set(settings.metresPerTile, settings.verticalScale, settings.metresPerTile);
  ground.viewTiles = settings.viewDistance / settings.metresPerTile;
}

function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.fov = settings.fov;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);

const groundAt = (x: number, z: number) =>
  terrain.sample(x / settings.metresPerTile, z / settings.metresPerTile).height * settings.verticalScale;
const surfaceAt = (x: number, z: number, onWater: boolean) => {
  const { height, waterLevel } = terrain.sample(x / settings.metresPerTile, z / settings.metresPerTile);
  return (onWater ? waterLevel : height) * settings.verticalScale;
};
// The water's surface where there's water, else the ground.
const waterOrGround = (x: number, z: number) => {
  const { height, waterLevel, wet } = terrain.sample(x / settings.metresPerTile, z / settings.metresPerTile);
  return (wet > 0 ? waterLevel : height) * settings.verticalScale;
};
function buildRuins() {
  ruins.sync(journey.sites.filter(s => !s.isCapital).map(s => ({ ...s, artifact: journey.artifactIn(s.id), kind: journey.kindOf(s.id) })),settings.metresPerTile, groundAt);
}

// Mostly for things far off (old ashes, peaks, places through the spyglass), so it goes by the
// terraces already worked out, as pinFoot does: working out a far cell freezes the game. Near you
// they're worked out anyway, and fires are placed afresh each frame.
const groundPoint = (x: number, y: number) => new THREE.Vector3(
  x * settings.metresPerTile, known.sample(x, y).height * settings.verticalScale, y * settings.metresPerTile);

// --- Loop ---
const held = (...codes: string[]) => (codes.some(c => keys.has(c)) ? 1 : 0);

let climb: Climb | null = null; // out of the water onto stonework, or up onto something low, while it lasts
let stopAfterClimb = true; // whether you stop at the top, as there may be nothing beyond it to walk on
let justClimbed = false; // till you let go of the keys that brought you, or you'd walk straight off the far side

// Whether you're in water with your feet too far down to step up onto ice at its edge.
const ICE_STEP = 0.6, ONTO_ICE = { reach: 0.5, over: 1.1 }; // metres: that far down, how near the ice you must be, and how far onto it you haul yourself
function underIce() {
  const s = expedition.ground(player.x, player.y);
  return expedition.snow.lying && s.wet > 0 && (s.waterLevel - s.height) * settings.verticalScale > ICE_STEP && !onStone(player.x, player.y);
}

// Thin ice (thinIce.ts): what you've put on it, and the cracks that has left, which go as you move on.
const tread = new Ice();
const MOST_CRACKS = 6, CANOE_BACK = 6; // and how many metres back your canoe lands if you go through with it
const BETWEEN_TRIES = 0.9; // seconds between one piece of the edge breaking off as you climb out and the next
let iceCracks: IceMark[] = [], edgeBroke = -Infinity, toldLightly = false, toldWayOut = false;
function treadIce(dt: number, running: boolean) {
  const { x, y } = player, m = settings.metresPerTile;
  if (climb || player.fly || isHelpless() || bed || seated || dropping.isAirborne || expedition.inHole(x, y)) return;
  const onIce = expedition.isIce(x, y) && !onStone(x, y);
  const creak = tread.update(dt, onIce ? { thick: expedition.iceThickness(x, y), flawed: expedition.iceFlawed(x, y), crouched: crouching, running, canoe: expedition.hasCanoe } : null);
  if (!creak) return;
  sound.ice(creak);
  if (creak === 'groan' && !toldLightly) { toldLightly = true; hud.say(GO_LIGHTLY); }
  if (creak === 'crack' || creak === 'split') iceCracks = [...iceCracks, { x: x * m, z: y * m, hole: 0, cracks: creak === 'crack' ? 2 : 3.5 }].slice(-MOST_CRACKS);
  if (creak === 'split') lurch = Math.max(lurch, 0.4);
  if (creak === 'through') goThrough();
}

function goThrough() {
  const m = settings.metresPerTile, { x, y } = player;
  expedition.cancelAction();
  if (expedition.hasCanoe) {
    // It goes down flat on the ice behind you, or wherever else there's room, clear of the hole.
    const back = Math.hypot(velocity.x, velocity.y) > 0.5 ? Math.atan2(-velocity.y, -velocity.x) : Math.atan2(Math.cos(yaw), Math.sin(yaw));
    const ways = [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI].map(turn => ({ a: back + turn, x: x + Math.cos(back + turn) * CANOE_BACK / m, y: y + Math.sin(back + turn) * CANOE_BACK / m }));
    const way = ways.find(w => isOpen(w.x, w.y)) ?? ways[0];
    expedition.beach(way.x, way.y, -way.a); // lying across the way to it
  }
  expedition.breakIce(x, y, HOLE.r / m);
  tread.reset();
  striders.drop();
  velocity.x *= 0.1; velocity.y *= 0.1;
  crouching = false;
  lurch = 1;
  hurt = Math.max(hurt, 0.3);
  sound.splash(1);
  sound.gasp();
  const level = expedition.ground(x, y).waterLevel * settings.verticalScale;
  smoke.plume(new THREE.Vector3(x * m, level, y * m), new THREE.Vector3(0, -1, 0), [0.8, 0.86, 0.9], 0, true);
  if (!toldWayOut) { toldWayOut = true; hud.say(WAY_OUT); }
}

// The holes and cracks round you, as the ice is drawn.
function showIce() {
  const m = settings.metresPerTile;
  if (!expedition.snow.lying) iceCracks = [];
  iceLook.sound = expedition.soundIce;
  iceLook.marks = [...stillOpen(expedition.holes, expedition.stats.daysTraveled).map(h => ({ x: h.x * m, z: h.y * m, hole: h.r * m, cracks: h.r * m * 2.2 })), ...iceCracks];
}

// Starts you climbing, if you're in the water heading for ice, or stones you can climb.
function climbOut(heading: { x: number; y: number }) {
  const m = settings.metresPerTile, vs = settings.verticalScale, s = expedition.ground(player.x, player.y);
  const speed = Math.hypot(heading.x, heading.y);
  if (!speed || player.fly || s.wet <= 0 || onStone(player.x, player.y)) return;
  const level = s.waterLevel * vs, on = (d: number) => ({ x: player.x * m + heading.x / speed * d, z: player.y * m + heading.y / speed * d, top: level });
  const ice = (p: { x: number; z: number }) => expedition.isIce(p.x / m, p.z / m) && !solids.blocked(p.x, p.z, level);
  const edge = on(ONTO_ICE.reach), over = on(ONTO_ICE.over), iceAhead = underIce() && ice(edge);
  if (iceAhead && clock - edgeBroke < BETWEEN_TRIES && clock >= edgeBroke) return;
  const spot = iceAhead ? (ice(over) ? over : edge)
    : solids.ledge(player.x * m, player.y * m, heading.x / speed, heading.y / speed, player.feet, level);
  if (!spot) return;
  if (iceAhead && !tread.haul(expedition.iceThickness(spot.x / m, spot.z / m))) {
    edgeBroke = clock;
    expedition.breakIce(edge.x / m, edge.z / m, HOLE.edge / m);
    velocity.x = velocity.y = 0;
    lurch = Math.max(lurch, 0.6);
    sound.ice('through'); sound.stroke();
    return;
  }
  climb = new Climb({ x: player.x, y: player.y, eye: player.eye }, { x: spot.x / m, y: spot.z / m, eye: spot.top + EYE_HEIGHT });
  stopAfterClimb = true;
  velocity.x = velocity.y = drift.x = drift.y = 0;
  sound.stroke(); // the splash
}

// Starts you climbing onto something low, such as a deck or a broken wall, once
// you've walked straight at it for a moment and got nowhere, so that brushing
// past it doesn't. Not while you're crouched behind it, aiming over it or
// carrying a canoe, nor onto the furniture in the expedition's camp.
const MANTLE_AFTER = 0.25; // seconds
let pushing = 0;           // how long you've been walking at it
function mantle(dt: number, heading: { x: number; y: number }, moved: number) {
  const m = settings.metresPerTile, speed = Math.hypot(heading.x, heading.y);
  const stopped = speed > 0 && moved * m < speed * dt * 0.5;
  if (!stopped || player.fly || crouching || rifle.isAiming || expedition.hasCanoe || expedition.action || inCamp(player.x, player.y)) { pushing = 0; return; }
  pushing += dt;
  if (pushing < MANTLE_AFTER) return;
  const spot = solids.mantle(player.x * m, player.y * m, heading.x / speed, heading.y / speed, player.feet);
  if (!spot || (settings.trees && trees.blocks(spot.x / m, spot.z / m, BODY_RADIUS, m))) return;
  pushing = 0;
  climb = new Climb({ x: player.x, y: player.y, eye: player.eye }, { x: spot.x / m, y: spot.z / m, eye: spot.top + EYE_HEIGHT });
  stopAfterClimb = !spot.beyond;
  velocity.x = velocity.y = drift.x = drift.y = 0;
}

// Walking into a finished canoe with one end in the water puts you in it,
// facing the water, ready to paddle off. Not the one you've just stepped out
// of, until you've walked clear of it.
const HULL_HALF = 2.4, HULL_BEAM = 0.9; // metres from the middle: along it, and across
const STEP_IN = 1.7; // metres from its middle line from which stepping towards it puts you in
const CLEAR = 1.5;   // metres further you must walk from the one you've stepped out of
let landedFrom: Canoe | null = null;
function stepAboard() {
  if (expedition.hasCanoe || expedition.action || expedition.inHole(player.x, player.y)) return;
  const m = settings.metresPerTile;
  for (const c of expedition.canoes) {
    const ahead = { x: -Math.sin(c.heading), y: -Math.cos(c.heading) }; // towards the bow
    const dx = (player.x - c.x) * m, dz = (player.y - c.y) * m;
    const along = dx * ahead.x + dz * ahead.y, across = dx * ahead.y - dz * ahead.x;
    const inside = Math.abs(along) < HULL_HALF && Math.abs(across) < HULL_BEAM;
    if (c === landedFrom) {
      // Well clear of it, out of reach of stepping back in, before it'll take you again.
      if (Math.abs(along) > HULL_HALF + CLEAR || Math.abs(across) > STEP_IN + CLEAR) landedFrom = null;
      continue;
    }
    // Beside it, stepping towards it or into the water.
    const towards = -Math.sign(across) * (velocity.x * ahead.y - velocity.y * ahead.x) > 0.3; // m/s
    const beside = Math.abs(along) < HULL_HALF + 0.5 && Math.abs(across) < STEP_IN;
    if (!(inside || (beside && (towards || expedition.ground(player.x, player.y).wet > 0))) || c.built < 1) continue;
    const at = (d: number) => ({ x: c.x + ahead.x * d / m, y: c.y + ahead.y * d / m });
    const wetAt = (d: number) => { const p = at(d); return expedition.ground(p.x, p.y).wet; }; // none on ice
    const way = wetAt(HULL_HALF) >= wetAt(-HULL_HALF) ? 1 : -1; // the end afloat
    if (wetAt(way * HULL_HALF) <= 0) continue; // on dry ground: B picks it up
    // You sit in the stern, pushing off a little if it's aground there.
    let seat: { x: number; y: number } | null = null;
    for (let d = -MIDDLE; d <= HULL_HALF + 1.5 && !seat; d += 0.25) if (wetAt(way * d) > 0.02) seat = at(way * d);
    if (!seat || onStone(seat.x, seat.y)) continue;
    expedition.board(c);
    player.x = seat.x; player.y = seat.y;
    yaw = c.heading + (way > 0 ? 0 : Math.PI);
    velocity.x = 0; velocity.y = 0;
    paddler.afloat = false; // launched afresh, facing the way the canoe points
    return;
  }
}

// You've come down off something, at so many m/s: about 4 from a table's height, 10 from a roof's.
function touchDown(speed: number) {
  const s = expedition.ground(player.x, player.y), ground = groundUnderfoot();
  if (s.wet > 0 && !isDry(player.x, player.y)) sound.splash(Math.min(1, speed / 10));
  else sound.footstep(ground, 1 + Math.min(1, speed / 8));
  if (speed > 4 && ground !== 'wading') sound.tumbled(Math.min(1, speed / 14));
  // It takes the run out of you.
  const keeps = Math.max(0.15, 1 - speed / 12);
  velocity.x *= keeps; velocity.y *= keeps;
}

function move(dt: number) {
  if (flight && !held('KeyJ')) endFlight();
  // A key still held from before you lay down or went under doesn't move you.
  const arriving = isArriving(), still = arriving || isHelpless() || isFalling() || isHeld() || climb !== null || seated !== null || isListening();
  if (!climb && !held('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown', 'KeyA', 'KeyD')) justClimbed = false;
  const forward = still || justClimbed ? 0 : held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown');
  const strafe  = still || justClimbed ? 0 : held('KeyD') - held('KeyA');
  const from = { x: player.x, y: player.y };
  let rise = 0, running = false;
  const midair = dropping.isAirborne;
  const paddling = !player.fly && !midair && expedition.hasCanoe && expedition.ground(player.x, player.y).wet > 0 && !onStone(player.x, player.y);

  if (paddling) {
    // In a canoe, left and right steer it, and your view turns with it.
    if (!paddler.afloat) paddler.launch(yaw, velocity.x, velocity.y);
    paddler.afloat = true;
    const turn = held('ArrowLeft', 'KeyA') - held('ArrowRight', 'KeyD');
    if (expedition.isFishing && (forward || turn)) expedition.cancelAction(); // which pulls the line in
    const busy = !!expedition.action;
    const topSpeed = settings.walkSpeed * expedition.travel(player.x, player.y, 0, false).speed * (1 - 0.45 * hindrance(expedition.injury, 'wrist'));
    // The current under the bow, middle and stern. It carries you on while you
    // survey; you just don't paddle.
    const m = settings.metresPerTile, hx = -Math.sin(paddler.heading), hy = -Math.cos(paddler.heading);
    const flowAt = (d: number) =>
      currentAt(terrain, player.x + hx * d / m, player.y + hy * d / m, settings.walkSpeed, m, settings.verticalScale);
    const wanted = paddler.update(dt, busy ? 0 : forward, busy ? 0 : turn, topSpeed, { bow: flowAt(BOW), mid: flowAt(MIDDLE), stern: flowAt(STERN) });
    // Ice in the way, which no canoe goes over, or stonework: a causeway, a
    // bridge's pier, or a slab just under the surface. You fit under an arch,
    // and can step out onto low stones.
    const moved = paddler.fend(player.x * m, player.y * m, wanted, (px, pz) => {
      if (expedition.isIce(px / m, pz / m)) return true;
      const level = terrain.sample(px / m, pz / m).waterLevel * settings.verticalScale;
      if (solids.blocked(px, pz, level - 0.35)) return true;
      const top = solids.floorAt(px, pz, level - 0.35);
      return top !== null && top > level - 0.25 && top <= level - 0.15;
    });
    yaw += moved.turned;
    const x = player.x + moved.dx / m, y = player.y + moved.dy / m;
    // Drifting, the water won't put you ashore: you lodge against the bank.
    // Paddle into it to land.
    if (terrain.sample(x, y).wet > 0.05 || forward > 0) {
      expedition.carried(x - player.x, y - player.y);
      player.x = x; player.y = y;
    } else { paddler.vx = 0; paddler.vy = 0; }
    velocity.x = paddler.vx; velocity.y = paddler.vy;
  } else {
    paddler.afloat = false;
    if (!still || arriving) yaw += (held('ArrowLeft') - held('ArrowRight')) * TURN_SPEED * dt;
  }
  paddleEffort = paddling && paddler.stroking ? 1 : 0;

  hill = paddling || player.fly ? { steep: 0, downhill: { x: 0, y: 0 } } : hillside(player.x, player.y);
  lookUnderfoot();

  // Where you're trying to go, and how fast.
  const want = { x: 0, y: 0 };
  if (!paddling && (forward || strafe)) {
    const len = Math.hypot(forward, strafe);
    const dx = (-Math.sin(yaw) * forward + Math.cos(yaw) * strafe) / len;
    const dy = (-Math.cos(yaw) * forward - Math.sin(yaw) * strafe) / len;
    const wantsToRun = held('ShiftLeft', 'ShiftRight') > 0 && !rifle.isAiming;
    if (wantsToRun) crouching = false;
    let speed = settings.walkSpeed * (1 - 0.6 * rifle.aimed) * (1 - (1 - CROUCH.pace) * low); // you creep while you aim
    if (player.fly) {
      speed *= wantsToRun ? 25 : 10;
    } else {
      const probe = paddling ? 0 : 0.5; // tiles; on the water the bed's slope doesn't matter
      if (probe && !striders.isUp) rise = (expedition.ground(player.x + dx * probe, player.y + dy * probe).height - expedition.ground(player.x, player.y).height)
        * settings.verticalScale / (probe * settings.metresPerTile);
      const travel = expedition.travel(player.x, player.y, rise, wantsToRun);
      running = travel.running;
      speed *= travel.speed;
      if (wantsToRun && !running) wince('ankle');
      // Running down a slope, you go faster and faster; with care, creeping down it, a little quicker than you'd creep on the flat.
      if (running && rise < -0.2) rush = Math.min(1, rush + dt / 2.5);
      if (running) speed *= 1 + 0.4 * rush;
      else if (rise < 0 && isCareful()) speed *= 1.4;
      if (expedition.hasCanoe && !underfoot.safe && tooSteepForCanoe(expedition.ground(player.x, player.y), expedition.ground(player.x + dx * CANOE_PROBE, player.y + dy * CANOE_PROBE), CANOE_PROBE * settings.metresPerTile / settings.verticalScale)) {
        speed = velocity.x = velocity.y = 0;
        if (clock - toldCanoe > 6) { toldCanoe = clock; hud.say('It’s too steep to carry the canoe down here. Go round, or zigzag.'); }
      }
    }
    want.x = dx * speed; want.y = dy * speed;
  }
  if (arriving) Object.assign(want, walkIn(dt));
  if (!running || rise > -0.2) rush = Math.max(0, rush - dt);
  // You take a moment to get going and to stop: longer if you've been running downhill, unless you pull back.
  const carriedOn = !player.fly && !underfoot.safe && Footing.grade(velocity, hill) > 0.35 && Math.hypot(velocity.x, velocity.y) > settings.walkSpeed * 1.1;
  const pickUp = player.fly ? 4 : forward || strafe ? (carriedOn && forward >= 0 ? 3 : 6) : carriedOn ? 1.5 : 9;
  // In midair you go on as you were going, and can hardly change it.
  const ease = midair && !(forward || strafe) ? 0 : 1 - Math.exp(-dt * (midair ? 0.8 : pickUp));
  if (player.fly || paddling || swept || knocked || climb || seated || bed || sentBack) footing.reset();
  else {
    mishaps(footing.update(dt, velocity, {
      ...hill, height: expedition.ground(player.x, player.y).height * settings.verticalScale, surface: underfoot.surface, braced: underfoot.braced,
      safe: underfoot.safe || midair || expedition.hasCanoe || expedition.ground(player.x, player.y).wet > 0, wet: expedition.ground(player.x, player.y).wet > 0,
      walk: settings.walkSpeed, running, careful: isCareful(),
      unsteady: Math.min(1, (expedition.stats.energy < 25 ? 0.6 : 0) + hindrance(expedition.injury, 'ankle')),
      digging: held('KeyS', 'ArrowDown') > 0, balanced: expedition.stats.artifacts.includes('balance_wheel'),
    }));
  }
  const falling = isFalling();
  if (falling) { velocity.x = footing.v.x; velocity.y = footing.v.y; running = false; }
  else if (!paddling) {
    velocity.x += (want.x - velocity.x) * ease;
    velocity.y += (want.y - velocity.y) * ease;
  }
  if (flight) Object.assign(velocity, flightVelocity(dt, flight));
  // Moves you at v, sliding along whatever's in the way.
  const go = (v: { x: number; y: number }) => {
    if (Math.hypot(v.x, v.y) <= 0.01) { v.x = 0; v.y = 0; return; }
    const stepX = v.x * dt / settings.metresPerTile, stepY = v.y * dt / settings.metresPerTile;
    const below = underIce(); // you climb out onto it (climbOut), or are held against its edge by the current
    const meets = (x: number, y: number, body: number) => !player.fly &&
      ((below && expedition.isIce(x, y)) || solids.blocked(x * settings.metresPerTile, y * settings.metresPerTile, player.feet, body) ||
       (settings.trees && trees.blocks(x, y, body, settings.metresPerTile)));
    // Up against something, as when you've just dropped off it, you can go any way but into it. Never
    // trap someone already inside one, or wedged where there isn't room for them.
    const against = meets(player.x, player.y, BODY_RADIUS);
    if (!against) wedged = 0;
    const free = against && (wedged > WEDGED || meets(player.x, player.y, 0)), body = against ? 0 : BODY_RADIUS;
    const blocked = (x: number, y: number) => !free && meets(x, y, body);
    // Slide along walls by trying each axis alone.
    if (!blocked(player.x + stepX, player.y + stepY)) { player.x += stepX; player.y += stepY; }
    else if (!blocked(player.x + stepX, player.y)) { player.x += stepX; v.y = 0; }
    else if (!blocked(player.x, player.y + stepY)) { player.y += stepY; v.x = 0; }
    else { v.x = 0; v.y = 0; if (against) wedged += dt; }
  };
  if (!paddling) go(velocity); // the canoe has moved you already
  stride(dt, running, Math.hypot(player.x - from.x, player.y - from.y) * settings.metresPerTile > settings.walkSpeed * 0.8 * dt);
  if (falling) {
    // Whatever's in the way of a slide or a tumble takes the speed off you, and may hurt.
    const lost = Math.hypot(footing.v.x, footing.v.y) - Math.hypot(velocity.x, velocity.y);
    footing.v.x = velocity.x; footing.v.y = velocity.y;
    mishaps(footing.struck(lost, expedition.ground(player.x, player.y).height * settings.verticalScale));
  }
  if (!paddling && !climb && !midair && !player.fly && (forward || strafe)) stepAboard();
  if (!paddling && !climb && !midair) climbOut(want);
  const own = falling || midair ? 0 : Math.hypot(player.x - from.x, player.y - from.y); // tiles, by your own effort or the canoe's way
  if (!paddling && !climb && !midair) mantle(dt, want, own);

  // Out of your depth, the current takes you with it. Not while you're busy.
  {
    const m = settings.metresPerTile, here = expedition.ground(player.x, player.y);
    const onFoot = !paddling && !player.fly && here.wet > 0 && !expedition.action && !climb && !isDry(player.x, player.y);
    const lost = onFoot ? footingLost((here.waterLevel - here.height) * settings.verticalScale) : 0;
    const c = lost ? currentAt(terrain, player.x, player.y, settings.walkSpeed, m, settings.verticalScale) : { x: 0, y: 0 };
    const catching = 1 - Math.exp(-dt * 3);
    drift.x += (c.x * lost - drift.x) * catching;
    drift.y += (c.y * lost - drift.y) * catching;
    if (!onFoot) { drift.x = 0; drift.y = 0; }
    go(drift);
    // Knocked flying by a bear, sliding to a stop, or against whatever's in the way.
    if (knocked && !knocked.out) {
      go(knocked.throw);
      const slowing = Math.exp(-dt * THROWN.slowing);
      knocked.throw.x *= slowing; knocked.throw.y *= slowing;
    }

    if (here.wet <= 0 && !player.fly && !expedition.isIce(player.x, player.y)) { lastAshore.x = player.x; lastAshore.y = player.y; }
    if (!swept && !knocked && !expedition.action) {
      const { stats } = expedition, { weather } = expedition.conditions(player.x, player.y);
      struggle = THREE.MathUtils.clamp(struggle + dt * struggling({
        current: Math.hypot(c.x, c.y) / settings.walkSpeed, lost, energy: stats.energy, warmth: stats.warmth,
        storm: weather.type === 'thunderstorm' || (weather.type === 'rain' && weather.intensity === 3),
      }), 0, 1);
      if (struggle >= 1) goUnder();
    }
  }

  if (!paddling) treadIce(dt, running);

  if (climb) {
    const at = climb.update(dt);
    player.x = at.x; player.y = at.y; player.eye = at.eye;
    player.feet = at.eye - EYE_HEIGHT;
    struggle *= Math.exp(-dt * 5); // out of the river's grip
    if (climb.done) {
      const ice = expedition.isIce(player.x, player.y) && !onStone(player.x, player.y);
      climb = null;
      if (ice && Math.min(expedition.iceThickness(player.x, player.y), expedition.iceFlawed(player.x, player.y)) < HOLDS.walking) crouching = true; // you know better than to stand
      justClimbed = stopAfterClimb && !ice; // there's a whole lake of it to walk across
      sound.footstep(ice ? 'ice' : 'stone', 1);
    }
  }

  if (paddling) {
    if (terrain.sample(player.x, player.y).wet <= 0) {
      // Run aground: step out, and the canoe stays at the water's edge.
      expedition.beach(from.x, from.y, paddler.heading);
      landedFrom = expedition.canoes[expedition.canoes.length - 1] ?? null;
    }
  }

  milesCounted += Math.hypot(player.x - from.x, player.y - from.y) * MILES_PER_TILE;

  // Your stride, on foot. Drifting with a current isn't walking.
  const walked = paddling || player.fly ? 0 : own * settings.metresPerTile;
  if (!player.fly) {
    const here = expedition.ground(player.x, player.y);
    winded = exertion(winded, dt, {
      running, rise, moving: walked > 0.001 || paddleEffort > 0,
      wading: !paddling && here.wet > 0 && !isDry(player.x, player.y) && (here.waterLevel - here.height) * settings.verticalScale > 0.6,
    });
  }
  runningNow = running && walked > 0.001;
  const footfalls = gait.update(dt, walked, paddling || player.fly ? null : {
    running, tired: expedition.stats.energy < 25 || winded > 0.7, burdened: expedition.hasCanoe, limp: hindrance(expedition.injury, 'ankle'),
  });
  if (footfalls) {
    const ground = groundUnderfoot();
    sound.footstep(ground, (running ? 1.4 : 1) * (expedition.hasCanoe ? 1.2 : 1) * (1 - (1 - CROUCH.tread) * low));
    leavePrint(ground);
  }
  if (paddler.strokes !== strokesHeard) { strokesHeard = paddler.strokes; if (paddling) { sound.stroke(); wince('wrist'); } }

  const { eye: floor, bare } = floorHeight(player.x, player.y);
  if (player.fly || paddling || climb || swept || bed || seated || sentBack) dropping.reset();
  if (player.fly) {
    if (flight) {
      const off = Math.hypot(flight.x - player.x, flight.y - player.y), ahead = Math.min(1, TO_WAYPOINT.ahead / Math.max(off, 0.001));
      const hill = groundAt((player.x + (flight.x - player.x) * ahead) * settings.metresPerTile, (player.y + (flight.y - player.y) * ahead) * settings.metresPerTile);
      player.eye += (Math.max(floor, hill) + TO_WAYPOINT.height - player.eye) * (1 - Math.exp(-dt * 3));
    } else player.eye += (held('Space') - held('KeyC')) * 80 * dt;
    player.eye = Math.max(player.eye, floor);
    player.feet = player.eye - EYE_HEIGHT;
  } else {
    if (!climb) {
      const moved = Math.hypot(player.x - from.x, player.y - from.y) * settings.metresPerTile, before = player.feet;
      const { feet, landed } = dropping.update(dt, before, floor - EYE_HEIGHT, bare - EYE_HEIGHT, moved);
      player.feet = feet;
      if (dropping.isAirborne || landed) player.eye += feet - before; // your eyes fall with you
      player.eye += (feet + EYE_HEIGHT - player.eye) * (1 - Math.exp(-dt * 14));
      if (landed) touchDown(landed);
    }
    const tilesMoved = own; // being carried along doesn't tire you
    // No time passes while you're still lying down to sleep, or out cold: sweepUnder() sees to that.
    // Nor till you've been briefed and have your gear, so you've the whole day ahead of you.
    expedition.update(briefing || sentBack || swept || knocked?.out || fell?.out || repose.isSettling(isResting()) ? 0 : dt, player.x, player.y, tilesMoved, rise, running).forEach(hud.say);
    const reached = journey.update(player.x, player.y);
    for (const { id, text } of reached.said) hud.say(withRenown(text, creditPlace(id)));
    if (reached.arrived) reachQuestPlace(reached.arrived);
    sketch.record(player.x, player.y);
    arrive();
    noticeStops(performance.now());
    if (expedition.dead) die();
  }
}

function persist() {
  if (dead || leaving || autorun || isFalling() || (fell && !fell.out)) return; // never mid-fall: the last save is from before it
  if (expedition.isPastSaving(player.x, player.y)) return; // nor when you're as good as dead, likewise
  saveFirstPerson(seed, {
    survivable: true, x: player.x, y: player.y, startX: start.x, startY: start.y, tilesPerMile: TILES_PER_MILE, camp: campStage, yaw, milesCounted, expedition: expedition.toSave(),
    journey: journey.toSave(), sketch: sketch.toSave(), renown: renown.toSave(), inventory: inventory.toSave(), workshop: workshop.toSave(),
    relations: relations.toSave(),
  });
}
setInterval(() => { if (!isPaused()) persist(); }, AUTOSAVE_SECONDS * 1000);
addEventListener('pagehide', () => {
  if (heldFish.isUp) { heldFish.discard(); stowFish(); } // or it would be lost
  else persist();
});

function die() {
  dead = true; // also stops persist(), so the last autosave survives
  document.exitPointerLock();
  keys.clear();
  const restart = () => { deleteFirstPerson(); location.reload(); };
  hud.showDeath(loadFirstPerson(seed) ? () => location.reload() : null, restart);
}

// Where you are and how fast it draws: on the pause screen only with perf, but
// scripts/fp-screenshot.mjs reads it, hidden or not, in games begun with run.
const debug = document.getElementById('debug')!;
debug.hidden = !params.has('perf');
let fps = 60;
function updateDebug() {
  if (!autorun && (debug.hidden || overlay.hidden)) return;
  const s = terrain.sample(player.x, player.y);
  debug.textContent =
    `${terrain.biomeOf(s)} · ${Math.round(s.height * settings.verticalScale)} m · tile ${Math.floor(player.x)}, ${Math.floor(player.y)}\n` +
    `seed ${seed} · ${Math.round(fps)} fps · ${renderer.info.render.triangles.toLocaleString()} triangles`;
}

// Grass around you, flattened underfoot, and none through your camp, campfires, canoes or what's left of a kill.
function updateGrass(wind: number, budgetMs: number) {
  const m = settings.metresPerTile;
  const bare = [...expedition.fires, ...expedition.ashes].map(f => ({ x: f.x * m, z: f.y * m, r: 1 }));
  bare.push(...remains.bare);
  for (const r of expedition.racks) for (const across of [-0.6, 0.6]) bare.push({ ...spotOn(r.x * m, r.y * m, r.heading, across, 0), r: 0.7 });
  for (const t of expedition.traps) bare.push({ x: t.x * m, z: t.y * m, r: 0.45 });
  for (const c of expedition.canoes) for (const along of [-1.8, -0.9, 0, 0.9, 1.8]) {
    bare.push({ x: c.x * m - Math.sin(c.heading) * along, z: c.y * m - Math.cos(c.heading) * along, r: 0.6 });
  }
  const { camp } = expedition;
  const shelters = sheltersUp();
  for (const s of shelters.values()) for (const along of [-0.8, 0, 0.8]) bare.push({ ...spotOn(s.x * m, s.y * m, s.heading, 0.1 * s.open, along), r: 0.95 });
  if (camp) {
    if (![...shelters.values()].some(s => s.x === camp.x && s.y === camp.y)) for (const along of [-0.8, -0.27, 0.27, 0.8]) bare.push({ ...spotOn(camp.x * m, camp.y * m, camp.heading, 0, along), r: 0.45 });
    bare.push({ x: camp.packX * m, z: camp.packY * m, r: 0.3 });
    const { seat } = camp;
    if (seat) for (const along of [-0.45, 0, 0.45]) bare.push({ x: seat.x * m + Math.cos(seat.facing) * along, z: seat.y * m - Math.sin(seat.facing) * along, r: 0.45 });
  }
  grass.update(player.x, player.y, m, settings.verticalScale, budgetMs,
    new THREE.Vector3(player.x * m, player.eye - EYE_HEIGHT, player.y * m), bare, Math.min(1, 0.15 + wind));
}

// What the profiler's report says of where you are and what's about.
const probe: Probe = !params.has('perf') ? NO_PROBE : new PerfProbe(renderer, () => {
  const s = terrain.sample(player.x, player.y), { weather } = expedition.conditions(player.x, player.y);
  const pace = Math.hypot(velocity.x, velocity.y) / settings.walkSpeed;
  return {
    where: `seed ${seed} · tile ${Math.floor(player.x)}, ${Math.floor(player.y)} · ${terrain.biomeOf(s)} · ${Math.round(s.height * settings.verticalScale)} m`,
    doing: `${isPaused() ? 'paused · ' : ''}${player.fly ? `flying ${Math.round(player.eye - floorHeight(player.x, player.y).eye)} m up` : runningNow ? 'running' : pace > 0.05 ? 'walking' : 'standing'} · ${(pace).toFixed(2)}× walking speed`,
    when: `day ${expedition.stats.daysTraveled.toFixed(1)} · hour ${expedition.hour.toFixed(1)} · ${weather.type}${weather.intensity ? ` ${weather.intensity}` : ''}`,
    settings: `view ${settings.viewDistance} m · trees ${settings.trees} · grass ${settings.grass} · animals ${settings.animals} · fov ${settings.fov}`,
    world: `terrain ${ground.patchCount} patches (${ground.pending} queued) · grass ${grass.planted} cells · herds ${herds.live.size} live · flocks ${flocks.live.size} live`,
  };
});

settlementModels.probe = probe;

// What has a soft shadow on the ground (shade.ts): what stays put, and what moves.
const shade = new Shade();
const castStill = (out: Casters, x: number, z: number, reach: number) => {
  if (settings.trees) trees.cast(out, x, z, reach);
  wonderModels.cast(out, x, z, reach);
  debris.cast(out, x, z, reach);
};
const castMoving = (out: Casters, x: number, z: number, reach: number) => {
  if (settings.animals) for (const herd of [...herds.live.values(), inTraps, wolfRaids.dead]) {
    for (const a of herd.animals) if (a.under < 0 && Math.hypot(a.x - x, a.z - z) < reach) castAnimal(out, a.x, a.z, a.heading, a.rig, a.m);
    for (const a of herd.fallen) if (Math.hypot(a.x - x, a.z - z) < reach) castAnimal(out, a.x, a.z, a.heading, a.rig, a.m, true);
  }
  settlementModels.cast(out, x, z, reach);
  camp?.cast(out, x, z, reach);
};

let last = performance.now(), clock = 0, surveyedAt = 0;
function tick(now: number) {
  requestAnimationFrame(tick);
  probe.start(now);
  const raw = Math.max(0.001, (now - last) / 1000);
  last = now;
  fps += (1 / raw - fps) * 0.05;
  const dt = isPaused() ? 0 : Math.min(raw, 0.1);
  if (dt) move(dt);
  clock += dt;
  probe.lap('move');

  ground.update(player.x, player.y, 5);
  probe.lap('terrain');
  if (settings.trees) trees.update(player.x, player.y, 2);
  probe.lap('trees');
  landmarkModels.update(player.x, player.y, settings.viewDistance / settings.metresPerTile, settings.metresPerTile, (x, z, onWater) => onWater ? surfaceAt(x, z, true) : drawnAt(x, z));
  wonderModels.update(player.x, player.y, settings.viewDistance / settings.metresPerTile, settings.metresPerTile, surfaceAt);
  probe.lap('landmarks');
  settlementModels.update(player.x, player.y, settings.metresPerTile, dt, clock, env.daylight,
    player.fly ? null : new THREE.Vector3(player.x * settings.metresPerTile, player.eye, player.y * settings.metresPerTile),
    { hour: expedition.hour, unseen: repose.lids === 1 });
  if (toStand) {
    const m = settings.metresPerTile, stand = toStand === 'trader' ? settlementModels.traderStand(player.x * m, player.y * m) : settlementModels.headStand(player.x * m, player.y * m, toStand === 'hunter');
    if (stand) {
      player.x = stand.x / m; player.y = stand.z / m;
      yaw = Math.atan2(stand.x - stand.towards[0], stand.z - stand.towards[1]);
      pitch = toStand === 'trader' ? -0.6 : toStand === 'elder' ? -0.35 : -0.1;
      toStand = undefined;
    }
  }
  noticeArrival();
  knowTheWay();
  probe.lap('settlements');
  for (const c of cities) c.update(player.x * settings.metresPerTile, player.y * settings.metresPerTile, settings.viewDistance);
  probe.lap('city');
  ruins.update(player.x * settings.metresPerTile, player.y * settings.metresPerTile);
  probe.lap('ruins');
  crossings.update(player.x, player.y, settings.metresPerTile, waterOrGround, groundAt);
  roadModels.update(player.x, player.y, settings.metresPerTile, settings.verticalScale);
  roadCrossings.update(player.x, player.y, settings.metresPerTile, waterOrGround, groundAt);
  probe.lap('roads');
  {
    const walk = settings.walkSpeed;
    currentUniform.set(walk * CURRENT.base, walk * CURRENT.perSlope * settings.verticalScale / settings.metresPerTile, walk * CURRENT.most, walk);
  }

  if (crouching && (player.fly || swept || knocked || isFalling() || bed || seated || mustStand())) crouching = false;
  low += ((crouching ? 1 : 0) - low) * (1 - Math.exp(-dt * 8));
  if (Math.abs(low - (crouching ? 1 : 0)) < 0.001) low = crouching ? 1 : 0;
  camera.position.set(player.x * settings.metresPerTile, player.eye - CROUCH.drop * low, player.y * settings.metresPerTile);
  const here = expedition.ground(player.x, player.y);
  const boat = player.fly || !expedition.hasCanoe ? 'none' : here.wet > 0 ? 'paddling' : 'carrying';
  // Your head moves with your stride; afloat, you rock with the canoe.
  const step = gait.offsets;
  const rock = boat === 'paddling' ? 1 : 0;
  camera.position.x += Math.cos(yaw) * step.right;
  camera.position.z -= Math.sin(yaw) * step.right;
  camera.position.y += step.up + rock * Math.sin(clock * 1.3) * 0.015;
  camera.rotation.set(pitch + step.pitch + rock * Math.sin(clock * 0.8) * 0.01, yaw, step.roll + rock * Math.sin(clock * 1.1) * 0.02);
  if (dt) {
    const heard = rifle.update(dt, handsFull() !== null, hindrance(expedition.injury, 'wrist'));
    if (heard) sound[heard]();
  }
  if (rifle.raised > 0) {
    const [left, up] = rifle.wander(clock, {
      winded, tired: expedition.stats.energy < 25, weak: weakness(expedition.stats.hunger), moving: Math.min(1, Math.hypot(velocity.x, velocity.y) / settings.walkSpeed), crouched: low,
      hurt: hindrance(expedition.injury, 'wrist'),
    });
    camera.rotation.y += left;
    camera.rotation.x += up + rifle.kick * 0.03;
  }
  sit(dt);
  settle(dt);
  tumble();
  stagger(dt);
  stoopUnder(dt);
  hurt *=Math.exp(-dt * 0.9);
  hurtEl.style.opacity = String(Math.min(1, hurt * 1.3));
  if (climb) { camera.rotation.x -= climb.stoop * 0.35; camera.rotation.z += climb.stoop * 0.07; }
  {
    // Struggling, you bob lower and lower, till the water closes over you.
    // And landing from a drop, you bend at the knees, or go under for a moment.
    const sinking = dropping.dip + (swept ? (swept.ashore ? 0 : 0.6 + repose.lids) : struggle ** 1.5 * (0.4 + 0.35 * Math.sin(clock * 2.6)));
    camera.position.y -= sinking;
    camera.rotation.z += struggle * 0.06 * Math.sin(clock * 1.7);
    const covered = sinking > 0 && here.wet > 0 ? here.waterLevel * settings.verticalScale + 0.27 - camera.position.y : 0; // before the near plane cuts the surface
    underEl.style.opacity = String(THREE.MathUtils.clamp(covered / 0.2, 0, 0.85));
  }
  {
    const feetY = player.eye - EYE_HEIGHT;
    // No stick with your hands full, in camp or crouched, unless you're picking your way down a slope.
    const careful = isCareful(), facing = -Math.sin(yaw) * hill.downhill.x - Math.cos(yaw) * hill.downhill.y;
    const inHand = !(player.fly || isFalling() || fell || isArriving() || isListening() || weatherFx.sheltered || bed || seated || swept || knocked || climb || boat !== 'none' || isSurveying()
      || rifle.raised > 0 || (rifle.out && !rifle.isLoaded) || expedition.isInCamp(player.x, player.y) || (low > 0.3 && !careful));
    const feet = new THREE.Vector3(player.x * settings.metresPerTile, feetY, player.y * settings.metresPerTile);
    if (stick.update(feet, camera.position.y - feetY, yaw, gait.stepsTaken, gait.stepLength, gait.strength, runningNow, dt, inHand, {
      left: hindrance(expedition.injury, 'wrist') > 0, often: careful || hindrance(expedition.injury, 'ankle') > 0, downhill: careful ? Math.max(0, hill.steep * facing) : 0,
    })) {
      sound.tap(groundUnderfoot());
    }
  }
  canoes.update(expedition.canoes, settings.metresPerTile,
    (x, z) => {
      const m = settings.metresPerTile, s = terrain.sample(x / m, z / m), land = drawnAt(x, z);
      return s.wet <= 0 ? land : Math.max(land, s.waterLevel * settings.verticalScale - (expedition.isIce(x / m, z / m) ? 0 : DRAUGHT));
    },
    boat, camera.position, boat === 'paddling' ? paddler.heading : yaw, Canoes.waterline(here.waterLevel * settings.verticalScale, here.height * settings.verticalScale),
    paddler, dt, clock);
  probe.lap('player');
  const surveying = isSurveying();
  const fov = surveying ? spyglassFov : THREE.MathUtils.lerp(settings.fov, rifleTuning.fov, rifle.aimed);
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov += (fov - camera.fov) * (1 - Math.exp(-raw * 12));
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
  keepToCity(dt);
  tendCamp(dt);
  if (surveying && now - surveyedAt > 150) {
    surveyedAt = now;
    lookForSites();
  }
  probe.lap('spyglass');
  lantern.position.copy(camera.position);
  flash *= Math.exp(-dt * 22);
  lantern.intensity = (expedition.stats.worklightOn ? 30 : 0) + (flash > 0.02 ? flash * 220 : 0); // the muzzle's flash lights up what's near
  lantern.color.copy(LANTERN).lerp(MUZZLE_FLASH, flash);
  rifleView.update(dt, camera, rifle, lantern.color, (expedition.stats.worklightOn ? 1 : 0) + flash * 3, step);
  {
    const { craft } = expedition, method = craft && PROJECTS[craft].method;
    const heard = workView.update(dt, camera, method, craft ? workshop.share(craft) : 0, lantern.color, expedition.stats.worklightOn ? 1 : 0);
    if (heard && method) sound.work(method);
  }
  if (isPaddling() || isHelpless() || player.fly) heldFish.stow();
  if (heldFish.update(dt, camera, lantern.color, expedition.stats.worklightOn ? 1 : 0, env.daylight)) stowFish();
  probe.lap('hands');

  const { weather, tempF } = expedition.conditions(player.x, player.y);
  takeCover(now, weather);
  if (dt) tendShivers(dt);
  weatherFx.update(dt, clock, weather, camera.position, env.daylight);
  probe.lap('weather');
  if (now - heardAt > 250) { heardAt = now; listen(); }
  probe.lap('listen');
  const i = weather.intensity;
  const wind = ({ overcast: 0.1, rain: 0.1 * i, thunderstorm: 0.25 * i, snow: 0.03 * i, blizzard: 1 } as Record<string, number>)[weather.type] ?? 0;
  smoke.update(dt, wind, env.daylight);
  probe.lap('weather');
  const { daysTraveled } = expedition.stats, feet = { x: player.x * settings.metresPerTile, z: player.y * settings.metresPerTile };
  // Frost comes and goes over an hour or more of the day, whatever the weather does, and so does mist.
  const about = terrain.sample(player.x, player.y), drifts = Math.abs(daysTraveled - mistedAt) * 24;
  mist.amount += THREE.MathUtils.clamp(mistAt(daysTraveled, weather, about.moist) - mist.amount, -drifts, drifts);
  mist.foot = about.waterLevel * settings.verticalScale; // that of the rivers and lakes hereabouts, even up in the hills
  mistedAt = daysTraveled;
  const bow = num('rainbow', 0);
  rainbow.amount = Math.max(Math.min(1, bow), rainbowAt(daysTraveled, weather, expedition.weatherBefore(tempF)));
  rainbow.double = bow ? bow === 2 : isDouble(weather);
  const frosty = isWarm(terrain, about) ? 0 : frostAt(daysTraveled, weather, tempF), slowly = Math.abs(daysTraveled - frostedAt) * 24;
  frostUniform.value += THREE.MathUtils.clamp(frosty - frostUniform.value, -slowly, slowly);
  frostedAt = daysTraveled;
  showIce();
  fallingLeaves.update(clock, feet.x, feet.z, settings.metresPerTile, wind, env.daylight, innerHeight * renderer.getPixelRatio() / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), grass.broadleaves, drawnAt);
  const unseen = repose.lids === 1; // more time to lay things out afresh, when snow or leaves have come or gone
  debris.update(player.x, player.y, settings.metresPerTile, settings.verticalScale, unseen ? 12 : 1.5);
  probe.lap('debris');
  if (settings.grass) updateGrass(wind, unseen ? 16 : 3);
  probe.lap('grass');
  if (settings.animals) {
    const m = settings.metresPerTile, feetY = player.y * m, feetX = player.x * m;
    herds.day = expedition.stats.daysTraveled;
    clearOldKills();
    herds.bearTime(bearTime(expedition.stats.daysTraveled));
    herds.rut = inRut(expedition.stats.daysTraveled);
    tendRaids();
    herds.update(dt, feetX, feetY, m, settings.verticalScale, expedition.hour, myPresence(weather));
    wokenByBear();
    bearSigns.update(clock, feetX, feetY, m, herds.surface!);
    if (toKill) layOneDead();
    probe.lap('herds');
    animals.update([...herds.live.values(), inTraps, wolfRaids.dead], feetX, feetY, Math.min(settings.viewDistance, HERDS_LIVE), expedition.stats.daysTraveled);
    eyeshine.update(herds.live.values(), camera.position, herds.fires(), THREE.MathUtils.clamp((0.6 - env.daylight) / 0.25, 0, 1), clock,
      innerHeight * renderer.getPixelRatio() / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), renderer.getPixelRatio());
    probe.lap('animal models');
    herdSound.update(dt, herds, feetX, feetY, yaw, m, expedition.hour);
    probe.lap('herd sound');
    flocks.update(dt, feetX, feetY, m, settings.verticalScale, getSeasonLabel(expedition.stats.daysTraveled).includes('Winter'));
    birds.update(flocks.live.values(), feetX, feetY, Math.min(settings.viewDistance, 600));
    probe.lap('birds');
    wildlife.update(dt, clock, { x: feetX, z: feetY, yaw, m, vs: settings.verticalScale, hour: expedition.hour, season: getSeasonLabel(expedition.stats.daysTraveled), weather: weather.type });
    probe.lap('wildlife');
  }
  murmur.update(dt, () => [...settlementModels.speakers(feet.x, feet.z, 100), ...camp?.speakers ?? []], feet.x, feet.z, yaw, expedition.hour, weatherFx.sheltered);
  const nearestFire = Math.min(Infinity, ...expedition.fires.filter(f => f.litDays !== null)
    .map(f => Math.hypot(f.x - player.x, f.y - player.y) * settings.metresPerTile));
  const gasping = player.fly || swept ? 0 : Math.max(winded, struggle); // for breath, run out or struggling in a river
  sound.update(dt, {
    ...heard,
    paused: isPaused() || dead,
    altitude: here.height * settings.verticalScale + (player.fly ? player.eye - floorHeight(player.x, player.y).eye : 0),
    wind,
    rain: weather.type === 'rain' ? i / 3 : weather.type === 'thunderstorm' ? Math.min(1, i / 3 + 0.2) : 0,
    storm: weather.type === 'thunderstorm',
    flash: weatherFx.sky.flash,
    fire: Math.max(0, 1 - nearestFire / 25),
    frying: tendSteaks(dt),
    hour: expedition.hour,
    tempF,
    winded: gasping,
  });
  const quiet = isPaused() || dead;
  sound.run('wheel', quiet ? 0 : footing.whir);
  sound.run('plates', !quiet && striders.isUp ? 0.4 + 0.6 * striders.charge : 0); // sinking lower as they give out
  tendGem(dt);
  probe.lap('sound');
  // Winded, the edges of the view darken and lift with each breath.
  const heave = gasping > 0.2 ? Math.sin(Math.PI * sound.breath) : 0;
  windedEl.style.opacity = String(Math.min(1, Math.max(0, (swept && !swept.ashore ? 1 : gasping) - 0.25) * 1.4) * (0.75 + 0.25 * heave));
  paintTwilight();
  env.update(camera, expedition.hour, settings.viewDistance, clock, weatherFx.sky, expedition.stats.daysTraveled);
  probe.lap('sky');
  fires.update(expedition.fires, expedition.ashes, clock, camera.position, groundPoint);
  campModel.update(expedition.camp, settings.metresPerTile, drawnAt, inventory.has('bedroll'));
  campShelters.update(sheltersUp(), settings.metresPerTile, drawnAt);
  if (toShelter && expedition.camp?.made && !expedition.action) { // for testing
    const refusal = raiseShelter(toShelter);
    if (refusal) hud.say(refusal);
    toShelter = null;
  }
  if (toRack) { // for testing
    const { fx, fy } = justAhead(3);
    expedition.racks.push({ x: fx, y: fy, heading: yaw, built: 1, hung: Array<number>(Math.min(RACK_HOLDS, toRack)).fill(expedition.stats.daysTraveled), days: 0 });
    toRack = 0;
  }
  if (toTraps) layTraps();
  tendTraps();
  tendLine(dt);
  racks.update(expedition.racks, settings.metresPerTile, drawnAt, clock, env.daylight, expedition.stats.daysTraveled);
  footprints.update(clock);
  pins.update(journey.places, pinFoot, camera.position, sightRange());
  probe.lap('camp & pins');
  renderer.info.reset(); // it counts all the passes
  probe.gpuBegin();
  shade.update(renderer, camera.position.x, camera.position.z, lightFrom(), `${settings.trees && trees.version},${debris.version},${wonderModels.version}`, castStill, castMoving);
  probe.lap('shadows');
  renderer.render(scene, camera);
  probe.lap('render');
  if (rifleView.group.visible || workView.group.visible || heldFish.group.visible) nearView.draw(renderer, scene, camera);
  probe.gpuEnd();
  probe.lap('near view');
  if (toCamp && !isPaused()) { // for testing
    toCamp = false;
    const refusal = makeCamp();
    if (refusal) hud.say(refusal);
  }
  hud.update(now, {
    rifle: !rifle.out ? 'away' : rifle.isAiming || !rifle.isLoaded ? 'aiming' : 'ready', crouching,
    x: player.x, y: player.y, headingDeg: -THREE.MathUtils.radToDeg(yaw), flying: player.fly, lenses: lensesUniform.value > 0, gem: gem.out ? gemLight() : null, paused: isPaused(),
    milesCounted, fps,
    surveying: surveying ? '' : null,
    among: settlementAround()?.nation ?? null,
    lacks: code => briefing !== null && !briefing.allows(code),
  });
  hud.updateLabels(labelsInView());
  updatePointers(surveying);
  updateReticle(now);
  updateDebug();
  probe.lap('hud');
  probe.end(now);
}

overlay.hidden = autorun;
applyWeatherSetting();
weatherFx.snapTo(expedition.conditions(player.x, player.y).weather);
applyScale();
resize();
buildRuins();
{
  // Starting in front of a carving or an artifact, facing it.
  const [, id, which] = params.get('near')?.match(/^(ruins_\d+):(\d+|artifact)$/) ?? [];
  if (id && !journey.find(id)) hud.say(`${id} isn’t known yet in this game.`);
  const thing = !id ? null : which === 'artifact' ? ruins.artifactOf(id) : ruins.carvingsOf(id)[Number(which)];
  if (thing) {
    const out = new THREE.Vector3(0, 0, 1).applyQuaternion(thing.quaternion);
    if (out.y > 0.9 || which === 'artifact') out.set(Math.sin(thing.rotation.y), 0, Math.cos(thing.rotation.y));
    const at = thing.position.clone().addScaledVector(out, 2.4);
    player.x = at.x / settings.metresPerTile; player.y = at.z / settings.metresPerTile;
    yaw = Math.atan2(out.x, out.z);
  }
}
const CITY_AT_ONCE = 500; // metres from its walls: starting this near, you find it already whole
for (const c of cities) c.update(player.x * settings.metresPerTile, player.y * settings.metresPerTile, CITY_AT_ONCE, Infinity);
ruins.update(player.x * settings.metresPerTile, player.y * settings.metresPerTile, Infinity); // and so with ruins
player.feet = groundAt(player.x * settings.metresPerTile, player.y * settings.metresPerTile);
{
  // Up on something, such as the observatory's floor, when you left off: you stand on the lowest thing here there's room on.
  const x = player.x * settings.metresPerTile, z = player.y * settings.metresPerTile, from = player.feet;
  for (let up = 0.5; up < 15 && solids.blocked(x, z, player.feet); up += 0.5) player.feet = Math.max(from, solids.floorAt(x, z, from + up) ?? -Infinity);
}
player.eye =floorHeight(player.x, player.y).eye + num('fly', 0);
if (save && !save.survivable && expedition.isPastSaving(player.x, player.y)) expedition.reprieve();
settlementModels.prepare(player.x, player.y);
ground.update(player.x, player.y, Infinity);
trees.update(player.x, player.y, Infinity);
debris.update(player.x, player.y, settings.metresPerTile, settings.verticalScale, Infinity);
updateGrass(0, Infinity);
// The loading screen becomes the pause screen.
function readyToPause() {
  overlay.querySelector('h1')!.textContent = 'Paused';
  document.getElementById('resume')!.hidden = newGameButton.hidden = false;
}
// The shaders compile side by side before the first frame, rather than one by one in it, which froze it.
// What's only added later (animals, villages, fires) still compiles as it first appears.
const firstFrame = () => requestAnimationFrame(now => {
  // A new game opens by itself, once the tab's in view.
  if (isArriving() && !autorun) { sound.startIfAllowed(); begin(); }
  readyToPause(); // for whenever it next is
  tick(now);
});
Promise.all([renderer.compileAsync(scene, camera), nearView.compile(renderer, scene, rifleView.group, workView.group, heldFish.group)])
  .then(firstFrame, firstFrame);
if (!isArriving()) {
  readyToPause();
  if ('clicked' in overlay.dataset && !autorun) begin(); // you clicked while it was still loading
}
