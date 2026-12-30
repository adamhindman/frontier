// Sound, all of it synthesised: no recordings. Footsteps are short bursts of
// filtered noise shaped for each kind of ground; wind, water, rain and fire
// are looping noise, filtered and swelled; birds and crickets are tones.
// Browsers start audio only after a click or key, so call start() from one.

import type { Method } from './crafting';
import { oration, type Consonant, type Note, type Vowel } from './oration';
import type { Creak } from './thinIce';

export const soundTuning = { volume: 0.7 };

const HOWL_LEVEL = 0.033; // how loud a lone wolf's howl is, close by

const MURMUR = 0.13; // how loud someone talking is, close by
const ORATION = 0.2; // and the Commodore
const LOWEST = 78;   // how low the Commodore's voice sinks, in Hz: most men speak at about 105
// The Commodore's vowels, far back in the mouth: the resonances each starts from, and what it slides to when he drawls it.
const PLUMMY: Record<Vowel, [number[], number[]]> = {
  a: [[640, 1000, 2350], [600, 940, 2350]],  // "rahther"
  e: [[480, 1650, 2350], [440, 1350, 2300]], // "theah"
  i: [[620, 1080, 2350], [350, 1800, 2400]], // "maind"
  o: [[470, 1250, 2250], [330, 800, 2200]],  // "eoh"
  u: [[330, 1000, 2200], [310, 780, 2150]],  // "dooty"
};
// The noise of each consonant: its middle, in Hz, how loud, and how many seconds it lasts.
const CONSONANTS: Record<Consonant, [number, number, number]> = {
  s: [5200, 0.09, 0.075], sh: [2700, 0.1, 0.07], f: [4200, 0.03, 0.05], h: [1200, 0.05, 0.05],
  t: [3800, 0.14, 0.03], k: [1900, 0.13, 0.035], p: [800, 0.13, 0.028],
};
// The first three resonances of each vowel, in Hz, in a man's throat.
const VOWELS = [[700, 1150, 2500], [530, 1750, 2500], [390, 2000, 2600], [480, 900, 2400], [350, 950, 2300], [500, 1450, 2450]];

export type AnimalCall = 'bleat' | 'goat' | 'bellow' | 'grunt' | 'whinny' | 'snort' | 'blow' | 'stamp' | 'thump' | 'woof'
  | 'quack' | 'honk' | 'caw' | 'flurry' | 'whirr' | 'huff' | 'roar' | 'snarl' | 'growl' | 'whine' | 'rut';
// ('leaves' is a wood's own soft floor; the others are fallen in the fall.)
export type Ground = 'grass' | 'leaves' | 'dry leaves' | 'wet leaves' | 'sand' | 'snow' | 'ice' | 'rock' | 'stone' | 'mud' | 'shallows' | 'wading';

// What's around you, for the ambient sound. Levels run from 0 to 1.
export interface Surroundings {
  paused: boolean;
  altitude: number;   // metres above sea level
  wind: number;       // from the weather
  rain: number;
  storm: boolean;     // thunder with the lightning
  flash: number;      // lightning brightness now
  river: number;      // running water nearby
  rapids: number;     // fast, rough water nearby
  still: number;      // lake water nearby
  surf: number;       // the sea nearby
  fire: number;       // a lit campfire nearby
  frying: number;     // meat on its stone
  hour: number;
  tempF: number;
  wooded: number;     // trees about, for birdsong
  barren: boolean;    // snow, desert or bare rock: no birds or crickets
  winded: number;     // how hard you're breathing
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

// Rain, the storm wind's moan and thunder, all together.
const STORM = 0.35;
const RAIN = 0.5;   // rain's hiss, roar and drops, on top of STORM
const RIVERS = 0.5; // running water and rapids

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noise!: AudioBuffer;
  private beds = new Map<string, { gain: GainNode; filter: BiquadFilterNode }>();
  private machines = new Map<string, { gain: GainNode; tones: { osc: OscillatorNode; ratio: number }[] }>(); // see run()
  private nextBird = 0;
  private nextCricket = 0;
  private nextCrackle = 0;
  private flicker = 0;
  private crackles: AudioBuffer[] = [];  // the flames rising and falling, -1 to 1
  private lastFlash = 0;
  // Noise with more weight low down: pink for rain and wind, brown for thunder.
  // White noise alone sounds like static.
  private pink!: AudioBuffer;
  private brown!: AudioBuffer;
  private gust = 0;
  private nextBreath = 0;
  // Where the current breath is, 0 to 1: in, then out. For the view to pulse with.
  breath = 0;
  private breathStart = 0;
  private breathLength = 1;
  private unsaid: Note[] | null = null; // what the Commodore will say once there's sound
  private silence: (() => void) | null = null; // cuts him off

  // Starts without a click or key press, if the browser lets it, as some do when you've just come from another page of the game.
  startIfAllowed() {
    if (this.ctx || !window.AudioContext) return;
    const trial = new AudioContext();
    const allowed = () => { if (trial.state === 'running') this.start(); };
    trial.addEventListener('statechange', allowed, { once: true });
    setTimeout(() => void trial.close(), 2000);
  }

  // Call from a click or key press.
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = this.ctx = new Ctx();
    this.master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    this.master.connect(limiter).connect(ctx.destination);
    // Two seconds of white noise, the raw material for most of it.
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.pink = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    this.brown = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const pink = this.pink.getChannelData(0), brown = this.brown.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < pink.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
      pink[i] = b0 + b1 + b2 + w * 0.1848;
      last = (last + 0.02 * w) / 1.02;
      brown[i] = last;
    }
    for (const d of [pink, brown]) {
      let peak = 0;
      for (const v of d) peak = Math.max(peak, Math.abs(v));
      for (let i = 0; i < d.length; i++) d[i] /= peak;
    }
    // Crackles, made sample by sample: a train of sharp clicks at uneven
    // gaps, a loud snap or two among many tiny ticks. Filtered noise with
    // any fade-in comes out as a soft blip instead.
    for (let v = 0; v < 16; v++) {
      const length = Math.floor(ctx.sampleRate * rand(0.06, 0.45));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate), d = buffer.getChannelData(0);
      const clicks = 3 + Math.floor(Math.random() * 30);
      let t = 0;
      for (let c = 0; c < clicks && t < length; c++) {
        const big = c === 0 || Math.random() < 0.08;
        const amp = big ? rand(0.6, 1) : Math.random() ** 2 * 0.5;
        const tail = Math.floor(ctx.sampleRate * rand(0.0002, big ? 0.003 : 0.0012));
        const sign = Math.random() < 0.5 ? -1 : 1;
        for (let i = 0; i < tail * 4 && t + i < length; i++) {
          d[t + i] += sign * amp * Math.exp(-i / tail) * (i === 0 ? 1 : rand(-1, 1));
        }
        t += Math.floor(ctx.sampleRate * -Math.log(1 - Math.random()) * rand(0.004, 0.025));
      }
      this.crackles.push(buffer);
    }
    // Looping beds of noise, each through its own filter, faded in and out by update().
    this.bed('wind', 'bandpass', 400, 0.8, this.pink);
    this.bed('howl', 'bandpass', 450, 6, this.pink);       // a storm wind's moan
    this.bed('river', 'lowpass', 1100, 0.5);
    this.bed('rapids', 'bandpass', 1500, 0.45);              // white water's hiss
    this.bed('roar', 'lowpass', 260, 0.7, this.pink);        // and its deep rush
    this.bed('still', 'lowpass', 500, 0.7);
    this.bed('surf', 'lowpass', 700, 0.6);
    this.bed('rain', 'bandpass', 2200, 0.35, this.pink);   // the hiss of rain all around
    this.bed('downpour', 'lowpass', 900, 0.5, this.pink);  // heavy rain's roar
    this.bed('fire', 'lowpass', 320, 0.6, this.pink);        // the flames' soft roar
    this.bed('sizzle', 'bandpass', 2600, 0.8, this.pink);    // sap hissing in the wood
    this.bed('frying', 'highpass', 3800, 0.5);
    ctx.addEventListener('statechange', () => {
      if (ctx.state !== 'running' || !this.unsaid) return;
      this.utter(this.unsaid);
      this.unsaid = null;
    });
  }

  private bed(name: string, type: BiquadFilterType, frequency: number, Q: number, buffer = this.noise) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.playbackRate.value = rand(0.9, 1.1); // so beds sharing the buffer don't comb together
    const filter = ctx.createBiquadFilter();
    filter.type = type; filter.frequency.value = frequency; filter.Q.value = Q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(ctx.currentTime + Math.random());
    this.beds.set(name, { gain, filter });
  }

  private fade(name: string, level: number, seconds = 0.4) {
    const bed = this.beds.get(name)!;
    bed.gain.gain.setTargetAtTime(level, this.ctx!.currentTime, seconds);
  }

  // A burst of filtered noise: the building block of footsteps, crackles and splashes.
  private burst(at: number, length: number, type: BiquadFilterType, frequency: number, level: number,
    opts: { Q?: number; attack?: number; sweepTo?: number; pan?: number; buffer?: AudioBuffer } = {}) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = opts.buffer ?? this.noise;
    src.loop = true; // a long burst would run off the end of the noise
    const filter = ctx.createBiquadFilter();
    filter.type = type; filter.Q.value = opts.Q ?? 0.8;
    filter.frequency.setValueAtTime(frequency, at);
    if (opts.sweepTo) filter.frequency.exponentialRampToValueAtTime(opts.sweepTo, at + length);
    const gain = ctx.createGain();
    const attack = opts.attack ?? 0.004;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    let out: AudioNode = src.connect(filter).connect(gain);
    if (opts.pan) { const p = ctx.createStereoPanner(); p.pan.value = opts.pan; out = out.connect(p); }
    out.connect(this.master);
    src.start(at, Math.random() * 1.5, length + 0.05);
  }

  // One of the crackle trains, sped up or slowed a little. A pop is a slowed,
  // darker one: a knot of sap bursting.
  private crackle(at: number, level: number, pan: number, pop: boolean) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.crackles[Math.floor(Math.random() * this.crackles.length)];
    src.playbackRate.value = pop ? rand(0.35, 0.5) : rand(0.8, 1.3);
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass'; filter.frequency.value = pop ? 250 : rand(700, 1400); filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = level;
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    src.connect(filter).connect(gain).connect(panner).connect(this.master);
    src.start(at);
  }

  // A breath in or out: air through an open mouth, so noise shaped by the
  // throat's resonances (formants) like a whispered vowel: a "haah" out, a
  // thinner, higher "hhih" in. Each breath varies a little.
  private breathe(at: number, length: number, level: number, out: boolean) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const gain = ctx.createGain();
    const shift = rand(0.92, 1.08);
    const formants: [number, number, number][] = out
      ? [[650, 5, 1], [1150, 6, 0.55], [2500, 8, 0.2]]   // Hz, Q, loudness
      : [[480, 5, 0.5], [1900, 7, 0.8], [2900, 9, 0.35]];
    for (const [f, Q, g] of formants) {
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass'; band.Q.value = Q;
      band.frequency.setValueAtTime(f * shift, at);
      // Out-breaths sag as the lungs empty; in-breaths rise a little.
      band.frequency.linearRampToValueAtTime(f * shift * (out ? 0.9 : 1.05), at + length);
      const bandGain = ctx.createGain();
      bandGain.gain.value = g * 2.5;
      src.connect(band).connect(bandGain).connect(gain);
    }
    // Out: a quick push, then tailing off. In: drawn in, then cut short.
    gain.gain.setValueAtTime(0, at);
    if (out) {
      gain.gain.linearRampToValueAtTime(level, at + 0.07);
      gain.gain.setTargetAtTime(0, at + length * 0.3, length * 0.2);
    } else {
      gain.gain.linearRampToValueAtTime(level, at + length * 0.7);
      gain.gain.linearRampToValueAtTime(0, at + length);
    }
    gain.connect(this.master);
    src.loop = true; // a long breath would run off the end of the noise
    src.start(at, Math.random() * 1.5);
    src.stop(at + length * 1.3);
  }

  // A short falling tone: the thud of a foot on hard ground.
  private thud(at: number, from: number, to: number, length: number, level: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(this.master);
    osc.start(at); osc.stop(at + length + 0.02);
  }

  // A foot landing. weight: 1 walking, more running or laden.
  footstep(ground: Ground, weight = 1) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005, v = 0.08 * weight * rand(0.8, 1.15), p = rand(0.85, 1.2);
    switch (ground) {
      case 'grass': // a soft brush, heel then toe
        this.burst(t, 0.09, 'bandpass', 1100 * p, v * 0.7, { Q: 0.6, attack: 0.012 });
        this.burst(t + 0.05, 0.07, 'bandpass', 1600 * p, v * 0.4, { Q: 0.6, attack: 0.01 });
        break;
      case 'leaves': // a deep bed of needles and duff: a muffled, cushioned hush
        this.burst(t, 0.15, 'lowpass', 380 * p, v * 0.65, { attack: 0.025, sweepTo: 170 });
        this.burst(t + 0.01, 0.18, 'bandpass', 850 * p, v * 0.28, { Q: 0.5, attack: 0.04, sweepTo: 550 });
        this.burst(t + 0.08, 0.1, 'lowpass', 650 * p, v * 0.22, { attack: 0.025 });
        // Now and then a faint tick of a needle or twig, well down in the hush.
        if (Math.random() < 0.3) this.burst(t + rand(0.03, 0.12), 0.03, 'bandpass', 1700 * p, v * 0.1, { Q: 1.2, attack: 0.006 });
        break;
      case 'dry leaves': // crisp: a crackle as the foot comes down, and a rustle as it pushes through
        for (let i = 0; i < 11; i++) this.burst(t + i * 0.017 + rand(0, 0.012), 0.018, 'bandpass', rand(2400, 5200), v * rand(0.35, 0.95), { Q: 1.1, attack: 0.002 });
        this.burst(t, 0.12, 'lowpass', 500 * p, v * 0.4, { attack: 0.02 });
        this.burst(t + 0.07, 0.2, 'bandpass', 3000 * p, v * 0.35, { Q: 0.6, attack: 0.05, sweepTo: 4200 });
        break;
      case 'wet leaves': // limp: a soft, damp press
        this.burst(t, 0.13, 'lowpass', 520 * p, v * 0.5, { attack: 0.025, sweepTo: 220 });
        this.burst(t + 0.04, 0.09, 'bandpass', 1300 * p, v * 0.12, { Q: 0.7, attack: 0.03 });
        break;
      case 'sand': // a dry hiss
        this.burst(t, 0.14, 'bandpass', 2800 * p, v * 0.6, { Q: 0.5, attack: 0.03 });
        break;
      case 'snow': // packing crunch
        for (let i = 0; i < 9; i++) this.burst(t + i * 0.013 + rand(0, 0.006), 0.02, 'lowpass', 1900 * p, v * rand(0.5, 0.9));
        this.burst(t, 0.12, 'lowpass', 400, v * 0.4, { attack: 0.02 });
        break;
      case 'ice': // a hollow knock through a dusting of snow, and now and then the ice complaining
        this.thud(t, 95 * p, 48, 0.12, v * 0.7);
        for (let i = 0; i < 4; i++) this.burst(t + i * 0.014 + rand(0, 0.006), 0.015, 'bandpass', 3000 * p, v * rand(0.2, 0.4), { Q: 1.5 });
        if (Math.random() < 0.04) this.thud(t + rand(0.1, 0.5), 420 * p, 90, 0.35, v * 0.5);
        break;
      case 'rock': // gritty scuff on bare rock
        this.thud(t, 110 * p, 60, 0.07, v * 0.5);
        this.burst(t, 0.06, 'bandpass', 2200 * p, v * 0.5, { Q: 1.2 });
        break;
      case 'stone': // a hard click on dressed stone
        this.thud(t, 140 * p, 70, 0.06, v * 0.6);
        this.burst(t, 0.025, 'highpass', 3200 * p, v * 0.6);
        break;
      case 'mud': // a squelch
        this.burst(t, 0.16, 'lowpass', 900 * p, v * 0.7, { attack: 0.02, sweepTo: 250 });
        break;
      case 'shallows': // a splash
        this.burst(t, 0.22, 'bandpass', 1800 * p, v * 0.8, { Q: 0.7, sweepTo: 500 });
        break;
      case 'wading': // a heavy slosh
        this.burst(t, 0.4, 'lowpass', 900 * p, v * 1.1, { attack: 0.06, sweepTo: 300 });
        this.burst(t + 0.08, 0.25, 'bandpass', 1400 * p, v * 0.4, { sweepTo: 600 });
        break;
    }
  }

  // The walking stick planted.
  tap(ground: Ground) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || ground === 'wading') return;
    const t = ctx.currentTime + 0.005, v = rand(0.08, 0.12);
    if (ground === 'stone' || ground === 'rock' || ground === 'ice') {
      this.burst(t, 0.02, 'highpass', 3500, v * 1.4);
      this.thud(t, 260, 150, 0.04, v);
    } else if (ground === 'shallows' || ground === 'mud') {
      this.burst(t, 0.1, 'bandpass', 1500, v, { sweepTo: 600 });
    } else if (ground === 'leaves' || ground === 'wet leaves' || ground === 'dry leaves') { // sunk into the duff
      if (ground === 'dry leaves') for (let i = 0; i < 3; i++) this.burst(t + i * 0.015, 0.015, 'bandpass', rand(2600, 4800), v * 0.5, { Q: 1.1, attack: 0.002 });
      this.thud(t, 140, 70, 0.05, v * 0.5);
      this.burst(t, 0.06, 'lowpass', 500, v * 0.4, { attack: 0.01 });
    } else {
      this.thud(t, 180, 90, 0.05, v * 0.8);
      this.burst(t, 0.03, 'bandpass', 1800, v * 0.5);
    }
  }

  // A paddle stroke pulling through the water.
  stroke() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    this.burst(t, 0.5, 'lowpass', 700, 0.25, { attack: 0.12, sweepTo: 250, pan: rand(-0.4, 0.4) });
  }

  // You dropping into water: a slap, the deep gulp of it closing over, and drops falling back.
  splash(level = 1) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005, v = 0.3 + 0.7 * level;
    this.burst(t, 0.3, 'bandpass', 1400, 0.4 * v, { Q: 0.5, attack: 0.004, sweepTo: 600 });
    this.burst(t + 0.03, 0.7, 'lowpass', 800, 0.5 * v, { attack: 0.05, sweepTo: 180 });
    for (let i = 0; i < 6; i++) this.burst(t + rand(0.25, 0.9), rand(0.03, 0.07), 'bandpass', rand(1200, 2600), rand(0.03, 0.07) * v, { Q: 2 });
  }

  // Ice under you that's too thin (thinIce.ts): a long, low groan, then a sharp
  // crack, then cracks running off all round, and then it gives.
  ice(what: Creak) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005, snap = (at: number, v: number, pan = 0) => {
      this.burst(at, 0.05, 'highpass', rand(2200, 3800), v, { attack: 0.001, pan });
      this.thud(at, rand(520, 800), 110, 0.11, v * 0.8);
    };
    if (what === 'groan') {
      this.thud(t, rand(130, 160), 62, 1.3, 0.3);
      this.thud(t + 0.18, rand(240, 300), 95, 0.8, 0.12);
      snap(t + 0.05, 0.08, rand(-0.5, 0.5));
    } else if (what === 'crack') {
      snap(t, 0.4);
      this.thud(t + 0.02, 700, 70, 0.55, 0.25); // singing away through the sheet
      snap(t + rand(0.12, 0.25), 0.18, rand(-0.6, 0.6));
    } else if (what === 'split') {
      let at = t;
      for (let i = 0; i < 7; i++) { snap(at, 0.45 * (1 - i / 10), rand(-0.8, 0.8)); at += rand(0.04, 0.13); }
      this.thud(t, 170, 50, 1, 0.4);
    } else {
      for (let i = 0; i < 9; i++) snap(t + rand(0, 0.22), rand(0.2, 0.5), rand(-0.6, 0.6));
      this.burst(t, 0.35, 'lowpass', 900, 0.6, { attack: 0.003, sweepTo: 160, buffer: this.brown });
    }
  }

  // A fire put out: a rush of steam dying away, with a few last spits.
  douse() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    this.burst(t, 2.2, 'highpass', 2600, 0.16, { attack: 0.05, sweepTo: 5000 });
    this.burst(t, 0.7, 'bandpass', 900, 0.12, { attack: 0.04, sweepTo: 400 });
    for (let i = 0; i < 7; i++) this.burst(t + rand(0.2, 1.8), rand(0.02, 0.06), 'highpass', rand(2500, 5000), rand(0.03, 0.08));
  }

  // A trade made: what you give handed over, a rustle of skins, and what you get taken up.
  barter() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    this.burst(t, 0.35, 'bandpass', 1400, 0.14, { Q: 0.8, attack: 0.08, sweepTo: 800, pan: rand(-0.3, 0.3) });
    this.burst(t + 0.3, 0.25, 'bandpass', 1900, 0.1, { Q: 0.8, attack: 0.05, sweepTo: 1100, pan: rand(-0.3, 0.3) });
    this.burst(t + 0.62, 0.09, 'bandpass', 480, 0.22, { Q: 3, attack: 0.01 });
  }

  // The Shrieking Coil going off, as far as you can hear it: a hum that swells
  // and sinks, beating against itself, with a tick as it catches.
  coil() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005, length = 2.6;
    this.burst(t, 0.02, 'bandpass', 3000, 0.45, { Q: 3, attack: 0.001 });
    for (const [hz, loud] of [[87, 0.4], [89.5, 0.4], [174, 0.24], [263, 0.14]]) { // the higher ones are all that small speakers play
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz * 0.8, t);
      osc.frequency.exponentialRampToValueAtTime(hz, t + 0.5);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(loud, t + 0.45);
      gain.gain.setTargetAtTime(0, t + 1.3, 0.35);
      osc.connect(gain).connect(this.master);
      osc.start(t); osc.stop(t + length);
    }
  }

  // The ancients' machines that run on while you use them, `level` 0 to 1, given every frame. wheel: the Balance
  // Wheel's whir, climbing as it works harder. plates: the Water Striders buzzing on the water.
  run(what: 'wheel' | 'plates', level: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    let machine = this.machines.get(what);
    if (!machine) {
      if (level <= 0) return;
      const gain = ctx.createGain(), filter = ctx.createBiquadFilter();
      gain.gain.value = 0;
      filter.type = 'lowpass'; filter.frequency.value = what === 'wheel' ? 1400 : 900;
      const tones = (what === 'wheel' ? [1, 2.01, 3.02] : [1, 1.03]).map(ratio => {
        const osc = ctx.createOscillator();
        osc.type = what === 'wheel' ? 'triangle' : 'sawtooth';
        osc.frequency.value = (what === 'wheel' ? 110 : 125) * ratio;
        osc.connect(filter);
        osc.start();
        return { osc, ratio };
      });
      filter.connect(gain).connect(this.master);
      this.machines.set(what, machine = { gain, tones });
    }
    const t = ctx.currentTime, loud = what === 'wheel' ? 0.012 + 0.05 * level : 0.05 * level;
    machine.gain.gain.setTargetAtTime(level > 0 ? loud : 0, t, 0.08);
    const hz = what === 'wheel' ? 110 * 4 ** level : 100 + 25 * level;
    if (level > 0) for (const { osc, ratio } of machine.tones) osc.frequency.setTargetAtTime(hz * ratio, t, 0.12);
  }

  // The map's instruments (mapView.ts). take: one picked up from the case;
  // stow: put back. prick: the dividers' point, or a pin, set into the paper. hinge: the
  // dividers opened or closed a notch, wider a little lower. pin: the string
  // pinned at a new point and drawn taut, a little higher the longer it is.
  // unpin: a pin drawn out, and the string, if it held one, let slack. rub: a circle
  // rubbed out, a few quick strokes of bread crumb over the paper.
  instrument(what: 'take' | 'stow' | 'prick' | 'hinge' | 'pin' | 'unpin' | 'rub', amount = 0) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    if (what === 'take') {
      this.burst(t, 0.03, 'bandpass', 2600, 0.1, { Q: 2 });
      this.burst(t + 0.02, 0.18, 'bandpass', 1500, 0.05, { attack: 0.04, sweepTo: 2400 });
    } else if (what === 'stow') {
      this.burst(t, 0.16, 'bandpass', 1800, 0.05, { attack: 0.03, sweepTo: 1100 });
      this.burst(t + 0.15, 0.03, 'bandpass', 1900, 0.12, { Q: 2 });
      this.thud(t + 0.15, 340, 200, 0.04, 0.05);
    } else if (what === 'prick') {
      this.burst(t, 0.015, 'highpass', 4200, 0.12);
      this.thud(t, 700, 420, 0.03, 0.04);
    } else if (what === 'hinge') {
      const open = Math.min(1, amount / 100);
      this.burst(t, 0.02, 'bandpass', 3400 - open * 1400, 0.07, { Q: 4 });
      this.burst(t + 0.01, 0.05, 'bandpass', 2200 - open * 900, 0.025, { Q: 6 });
    } else if (what === 'pin') {
      this.burst(t, 0.015, 'highpass', 4200, 0.1);
      const pitch = 180 * 2 ** Math.min(1, amount / 30);
      this.thud(t + 0.03, pitch * 1.02, pitch, 0.35, 0.05);
      this.thud(t + 0.03, pitch * 2.04, pitch * 2, 0.18, 0.02);
    } else if (what === 'rub') {
      for (let i = 0; i < 4; i++) {
        this.burst(t + i * 0.09, 0.08, 'bandpass', i % 2 ? 1500 : 1900, 0.06, { Q: 1.2, attack: 0.03, pan: i % 2 ? 0.15 : -0.15 });
      }
    } else {
      this.thud(t, 160, 110, 0.12, 0.04);
      this.burst(t + 0.02, 0.12, 'bandpass', 1600, 0.04, { attack: 0.02, sweepTo: 900 });
    }
  }

  // Someone crying out, `delay` seconds off (sound takes time to come) and
  // quieter with distance: a buzzing voice rising and falling away, through
  // two vowel formants. Higher for a woman or child.
  outcry(delay: number, level: number, high: boolean) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay + 0.01, pitch = (high ? 330 : 190) * rand(0.92, 1.08), lasts = rand(0.55, 0.8);
    const osc = ctx.createOscillator(), g = ctx.createGain(), out = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(pitch * 1.25, t);
    osc.frequency.linearRampToValueAtTime(pitch * 1.6, t + 0.12);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.8, t + lasts);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level * 0.5, t + 0.04);
    g.gain.setValueAtTime(level * 0.5, t + lasts * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + lasts);
    osc.connect(g);
    for (const [f, q, l] of [[high ? 850 : 700, 6, 1], [high ? 1350 : 1150, 8, 0.6]]) {
      const filter = ctx.createBiquadFilter(), fg = ctx.createGain();
      filter.type = 'bandpass'; filter.frequency.value = f; filter.Q.value = q; fg.gain.value = l;
      g.connect(filter).connect(fg).connect(out);
    }
    out.gain.value = 3; // the narrow formants pass little of it
    out.connect(this.master);
    osc.start(t);
    osc.stop(t + lasts + 0.05);
  }

  // A few words from someone talking nearby, but not to you, and in no
  // language: a buzzing voice sliding from vowel to vowel, closing between
  // syllables, with a little hiss for some of the consonants. The pitch is in
  // Hz; `throat` scales the vowels, over 1 for smaller people; `dull`, 0 to 1,
  // takes the edge off with distance. How many seconds it lasts, or 0 if there's no sound.
  murmur(who: { pitch: number; throat: number }, pan: number, level: number, dull: number): number {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return 0;
    const start = ctx.currentTime + 0.02, syllables = 3 + Math.floor(Math.random() * 9), pace = rand(0.85, 1.2);
    const osc = ctx.createOscillator(), env = ctx.createGain(), edge = ctx.createBiquadFilter(), out = ctx.createGain(), panner = ctx.createStereoPanner();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(who.pitch * 1.1, start);
    env.gain.setValueAtTime(0, start);
    edge.type = 'lowpass'; edge.frequency.value = 2600 - 1900 * dull; edge.Q.value = 0.5;
    out.gain.value = level * MURMUR; panner.pan.value = pan;
    osc.connect(env);
    const formants = [[5, 1], [8, 0.5], [9, 0.18]].map(([q, loud]) => {
      const band = ctx.createBiquadFilter(), g = ctx.createGain();
      band.type = 'bandpass'; band.Q.value = q; g.gain.value = loud;
      env.connect(band).connect(g).connect(edge);
      return band.frequency;
    });
    edge.connect(out).connect(panner).connect(this.master);
    const asks = Math.random() < 0.2; // its pitch rises at the end, rather than falling
    let t = start;
    for (let i = 0; i < syllables; i++) {
      const last = i === syllables - 1, stressed = Math.random() < 0.35;
      const long = rand(0.11, 0.19) * pace * (stressed ? 1.25 : 1) * (last ? 1.5 : 1);
      const vowel = VOWELS[Math.floor(Math.random() * VOWELS.length)];
      formants.forEach((f, k) => {
        if (i) f.setTargetAtTime(vowel[k] * who.throat, t, 0.025); else f.setValueAtTime(vowel[k] * who.throat, t);
      });
      const drift = 1.1 - 0.2 * i / syllables;
      osc.frequency.setTargetAtTime(who.pitch * drift * (last ? (asks ? 1.3 : 0.85) : stressed ? 1.14 : rand(0.96, 1.04)), t, 0.045);
      env.gain.setTargetAtTime(stressed ? 1 : rand(0.55, 0.8), t, 0.018);
      env.gain.setTargetAtTime(last ? 0 : rand(0.05, 0.35), t + long * 0.72, last ? 0.05 : 0.016);
      if (dull < 0.5 && Math.random() < 0.25) {
        this.burst(t - 0.015, rand(0.04, 0.08), 'bandpass', rand(2200, 3800), level * MURMUR * 0.05, { Q: 1.5, attack: 0.015, pan });
      }
      t += long;
      if (!last && Math.random() < 0.1) t += rand(0.1, 0.3); // a pause for thought
    }
    osc.start(start); osc.stop(t + 0.3);
    return t - start;
  }

  // Reveille on a bugle a good way off, over the walls: softened by the
  // distance, with an echo from the stones. `pan` is where it is, from -1 (left) to 1.
  reveille(pan: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const HZ = { G: 392, C: 523.25, E: 659.26 } as Record<string, number>, EIGHTH = 0.17;
    // Notes and how many eighths each lasts: “I can’t get ’em up”, twice, “…this morning”, and round again to end on C.
    const call = 'E1 C1 E.5 C.5 G1', tune = [call, call, call, 'C1 E2 C2 G1', call, call, 'E1 C1 E.5 C.5 G1 E1 C4'].join(' ').split(' ');
    const osc = ctx.createOscillator(), breath = ctx.createGain(), air = ctx.createBiquadFilter(), out = ctx.createGain(), side = ctx.createStereoPanner();
    osc.type = 'sawtooth';
    breath.gain.value = 0;
    air.type = 'lowpass'; air.Q.value = 0.7; air.frequency.value = 900;
    out.gain.value = 0.075;
    side.pan.value = pan;
    osc.connect(breath).connect(air).connect(out).connect(side).connect(this.master);
    const echo = ctx.createDelay(1), again = ctx.createGain();
    echo.delayTime.value = 0.31; again.gain.value = 0.3;
    out.connect(echo).connect(again).connect(echo);
    again.connect(side);
    const start = ctx.currentTime + 0.05;
    let t = start;
    for (const note of tune) {
      const lasts = Number(note.slice(1)) * EIGHTH;
      osc.frequency.setValueAtTime(HZ[note[0]] * 0.985, t);
      osc.frequency.setTargetAtTime(HZ[note[0]], t, 0.012); // up into each note
      breath.gain.setTargetAtTime(1, t, 0.012);
      breath.gain.setTargetAtTime(0.7, t + 0.06, 0.08);
      breath.gain.setTargetAtTime(0, t + lasts * 0.82, 0.014);
      air.frequency.setTargetAtTime(2100, t, 0.02); // brighter as it's blown
      air.frequency.setTargetAtTime(1200, t + 0.06, 0.1);
      t += lasts;
    }
    osc.start(start); osc.stop(t + 0.2);
    osc.onended = () => setTimeout(() => side.disconnect(), 3000); // once the echo has died away
  }

  // The Commodore speaking (oration.ts), an old aristocrat with a deep chest.
  // It cuts off whatever he was saying. Said before there's any sound, it
  // waits until there is.
  orate(lines: string[]) {
    this.hush();
    const notes = oration(lines);
    if (!notes.length) return;
    if (this.ctx?.state === 'running') this.utter(notes); else this.unsaid = notes;
  }

  /** The Commodore stops where he is. */
  hush() {
    this.unsaid = null;
    this.silence?.();
    this.silence = null;
  }

  private utter(notes: Note[]) {
    const ctx = this.ctx!, start = ctx.currentTime + 0.05, end = notes[notes.length - 1].at + notes[notes.length - 1].lasts;
    const osc = ctx.createOscillator(), air = ctx.createBufferSource(), out = ctx.createGain();
    out.gain.value = ORATION;
    out.connect(this.master);
    osc.type = 'sawtooth';
    osc.frequency.value = LOWEST * 1.3;
    air.buffer = this.noise; air.loop = true;
    // His age: an unsteadiness too uneven and slight to be a vibrato, and some breath in the voice.
    const tremor = [[4.3, 13], [6.7, 9]].map(([hz, cents]) => {
      const lfo = ctx.createOscillator(), depth = ctx.createGain();
      lfo.frequency.value = hz; depth.gain.value = cents;
      lfo.connect(depth).connect(osc.detune);
      return lfo;
    });
    const voice = ctx.createGain(), husk = ctx.createGain();
    voice.gain.value = 0; husk.gain.value = 0.05;
    osc.connect(voice);
    air.connect(husk).connect(voice);
    const formants = [[5, 1], [9, 0.6], [12, 0.22]].map(([q, loud]) => {
      const band = ctx.createBiquadFilter(), g = ctx.createGain();
      band.type = 'bandpass'; band.Q.value = q; g.gain.value = loud;
      voice.connect(band).connect(g).connect(out);
      return band.frequency;
    });
    const chest = ctx.createBiquadFilter(), resonance = ctx.createGain();
    chest.type = 'lowpass'; chest.frequency.value = 230; resonance.gain.value = 0.25;
    voice.connect(chest).connect(resonance).connect(out);
    // Consonants: the same air, hissed past the teeth or let go in a puff.
    const mouth = ctx.createBiquadFilter(), puff = ctx.createGain();
    mouth.type = 'bandpass'; mouth.Q.value = 1.3; puff.gain.value = 0;
    air.connect(mouth).connect(puff).connect(out);
    const consonant = (which: Consonant, t: number) => {
      const [hz, loud, lasts] = CONSONANTS[which];
      mouth.frequency.setValueAtTime(hz, t);
      puff.gain.setTargetAtTime(loud, t, 0.006);
      puff.gain.setTargetAtTime(0, t + lasts * 0.7, 0.01);
      return lasts;
    };
    const hz = (semitones: number) => LOWEST * 2 ** (semitones / 12);
    notes.forEach(({ at, lasts, from, to, vowel, onset, coda, loud, drawled }, i) => {
      const t = start + at, opens = t + (onset ? consonant(onset, t) * 0.8 : 0), closes = t + lasts;
      const next = notes[i + 1], pausing = !next || next.at > at + lasts + 0.05;
      osc.frequency.setTargetAtTime(hz(from), t, 0.03);
      osc.frequency.setTargetAtTime(hz(to), t + lasts * 0.4, lasts * 0.25);
      const [first, second] = PLUMMY[vowel];
      first.forEach((f, k) => formants[k].setTargetAtTime(f, t, 0.02));
      if (drawled) second.forEach((f, k) => formants[k].setTargetAtTime(f, t + lasts * 0.45, lasts * 0.18));
      voice.gain.setTargetAtTime(loud, opens, 0.015);
      if (coda) consonant(coda, closes - CONSONANTS[coda][2] * 0.5);
      // Sentences trail away; words run together unless a consonant stops them.
      if (pausing) voice.gain.setTargetAtTime(0, closes - lasts * 0.25, 0.06);
      else voice.gain.setTargetAtTime(coda || next.onset ? 0.04 : loud * 0.45, closes - 0.03, 0.012);
    });
    const sources = [osc, air, ...tremor];
    for (const s of sources) { s.start(start); s.stop(start + end + 0.5); }
    this.silence = () => {
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      for (const s of sources) s.stop(ctx.currentTime + 0.25);
    };
    osc.onended = () => out.disconnect();
  }

  // Your stomach. Recordings of real ones aren't tones but small bubbles
  // popping in a hollow, 20 to 50 a second at uneven gaps, each ringing for a
  // moment and coming in heaves. (A steady tone sounds like a motor, a low buzz
  // like the other end, and high or rising bubbles like you're ill.) A growl is
  // a louder rumble. Returns how many seconds it lasts, even if there's no
  // sound to hear it by.
  stomach(noise: 'rumble' | 'growl'): number {
    const lasts = 1.3, from = 190, to = 150; // seconds, and what it rings at as it sinks away, in Hz
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return lasts;
    const rate = 12000, buffer = ctx.createBuffer(1, Math.ceil((lasts + 0.2) * rate), rate), d = buffer.getChannelData(0);
    const wave = rand(0, 6), tune = rand(0.92, 1.08);
    for (let t = 0.01; t < lasts;) {
      const p = t / lasts, heave = 0.5 + 0.5 * Math.sin(wave + 17 * t + 2 * Math.sin(7 * t));
      const swell = Math.min(1, p * 8) * Math.min(1, (1 - p) * 3) * (0.45 + 0.55 * heave);
      const turn = 2 * Math.PI * tune * (from + (to - from) * p) * rand(0.82, 1.2), deep = rand(0.33, 0.42);
      const ring = 0.024 * rand(0.7, 1.4), size = swell * (0.25 + 0.75 * Math.random() ** 1.5), at = Math.floor(t * rate);
      for (let i = 0; i < ring * 6 * rate && at + i < d.length; i++) {
        const s = i / rate;
        d[at + i] += size * Math.min(1, s / 0.003) * Math.exp(-s / ring) * (Math.sin(turn * s) + Math.sin(turn * s * deep));
      }
      t += 0.007 - Math.log(1 - Math.random()) / (26 * (0.6 + 0.8 * heave));
    }
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buffer;
    gain.gain.value = (noise === 'growl' ? 0.28 : 0.16) / d.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
    src.connect(gain).connect(this.master);
    src.start();
    return lasts;
  }

  // You, shivering: a breath sucked in, and let go in a shudder with a little
  // voice in it. Each is one breath, shaken 8 or 9 times a second but never quite
  // stopped: puffs with gaps between them sound like a machine. No chattering
  // teeth, on purpose. `cold` (0 to 1) makes it longer and louder.
  shiver(cold: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.02, drawn = rand(0.45, 0.6) + 0.15 * cold;
    this.shudder(t, drawn, 0.2 + 0.12 * cold, false);
    this.shudder(t + drawn + rand(0.12, 0.22), rand(0.75, 0.95) + 0.35 * cold, 0.24 + 0.14 * cold, true);
  }

  // One breath, in or out, shaken by shivering. Going out it has some voice in
  // it, low and unsteady, that each shake jolts upwards.
  private shudder(at: number, length: number, level: number, out: boolean) {
    const ctx = this.ctx!, air = ctx.createBufferSource(), husk = ctx.createGain(), shaken = ctx.createGain(), end = at + length + 0.25;
    air.buffer = this.noise; air.loop = true;
    air.connect(husk).connect(shaken);
    const osc = out ? ctx.createOscillator() : null, throat = ctx.createGain(), pitch = rand(128, 142);
    if (osc) {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(pitch, at);
      throat.gain.setValueAtTime(0, at);
      throat.gain.linearRampToValueAtTime(0.3, at + length * 0.2);
      throat.gain.setTargetAtTime(0, at + length * 0.55, length * 0.14); // only breath by the end
      osc.connect(throat).connect(shaken);
      osc.start(at); osc.stop(end);
    }
    // In through the teeth, or out through a mouth held half shut.
    const formants: [number, number, number][] = out ? [[520, 4, 1], [1350, 6, 0.4], [2450, 7, 0.18]] : [[620, 3, 0.25], [2100, 4, 0.6], [3700, 4, 0.5]];
    const size = rand(0.96, 1.05);
    for (const [f, Q, loud] of formants) {
      const band = ctx.createBiquadFilter(), g = ctx.createGain();
      band.type = 'bandpass'; band.Q.value = Q; g.gain.value = loud * 2.5;
      band.frequency.setValueAtTime(f * size, at);
      band.frequency.linearRampToValueAtTime(f * size * (out ? 0.88 : 1.08), at + length);
      shaken.connect(band).connect(g).connect(this.master);
    }
    shaken.gain.setValueAtTime(0, at);
    for (let s = 0; s < length;) {
      const p = s / length, gap = rand(0.095, 0.135) * (1 + 0.25 * p);
      const swell = level * (out ? Math.min(1, 0.5 + p * 4) * (1 - 0.75 * p) : 0.45 + 0.55 * p) * rand(0.75, 1);
      shaken.gain.setTargetAtTime(swell, at + s, 0.016);
      shaken.gain.setTargetAtTime(swell * rand(0.25, 0.45), at + s + gap * 0.45, 0.022);
      if (osc) {
        const falls = pitch * (1 - 0.18 * p);
        osc.frequency.setTargetAtTime(falls * rand(1.05, 1.13), at + s, 0.014);
        osc.frequency.setTargetAtTime(falls * 0.97, at + s + gap * 0.4, 0.025);
      }
      s += gap;
    }
    shaken.gain.setTargetAtTime(0, at + length, 0.035);
    air.start(at, Math.random() * 1.5); air.stop(end);
  }

  // Mushrooms picked: a brush of leaves, and a few soft stems snapped.
  pluck() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    this.burst(t, 0.3, 'bandpass', 2200, 0.07, { Q: 0.8, attack: 0.08, sweepTo: 1400 });
    for (let i = 0; i < 3; i++) this.burst(t + 0.08 + i * 0.11 + rand(0, 0.04), 0.04, 'bandpass', rand(600, 950), 0.16, { Q: 3, attack: 0.005 });
  }

  // A few mouthfuls, chewed and swallowed.
  eat() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005, bites = 6;
    for (let i = 0; i < bites; i++) {
      const at = t + i * 0.27 + rand(0, 0.04);
      this.burst(at, 0.12, 'bandpass', rand(700, 1100), 0.3, { Q: 1.2, attack: 0.02, sweepTo: 350 });
      this.burst(at + 0.11, 0.06, 'bandpass', rand(1500, 2300), 0.09, { Q: 2, attack: 0.01 });
    }
    this.burst(t + bites * 0.27 + 0.15, 0.16, 'bandpass', 260, 0.4, { Q: 5, attack: 0.03, sweepTo: 520 });
  }

  // A moment of making something. Sewing: the needle pops through the skin, and
  // the thread is drawn after it.
  work(method: Method) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    if (method === 'sewing') {
      this.burst(t, 0.035, 'bandpass', rand(1300, 1700), 0.09, { Q: 1.5 });
      this.burst(t + 0.06, rand(0.45, 0.6), 'bandpass', rand(2300, 2800), 0.035, { Q: 1.1, attack: 0.16, sweepTo: 4200 });
    }
  }

  // Raw meat laid on hot stone.
  sear() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    this.burst(t, 0.07, 'lowpass', 500, 0.2);
    this.burst(t + 0.03, 1.3, 'highpass', 3600, 0.08, { attack: 0.06 });
  }

  // The rifle fired: the snap of the lock, the crack and boom of the charge,
  // and the report rolling back off the country.
  shot() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005, go = t + 0.03;
    this.burst(t, 0.03, 'highpass', 3000, 0.3);
    this.burst(go, 0.09, 'highpass', 900, 1.6, { attack: 0.001 });
    this.burst(go, 0.35, 'lowpass', 2400, 1.8, { attack: 0.001, sweepTo: 180 });
    this.thud(go, 130, 34, 0.5, 1.5);
    this.burst(go + 0.02, 1.3, 'lowpass', 420, 1.6, { attack: 0.01, sweepTo: 70, buffer: this.brown });
    for (const [after, level] of [[0.28, 0.34], [0.55, 0.22], [0.95, 0.13], [1.5, 0.07]]) {
      this.burst(go + after + rand(0, 0.08), 1.1, 'lowpass', 650, level, { attack: 0.07, sweepTo: 130, pan: rand(-0.7, 0.7), buffer: this.pink });
    }
  }

  // A misfire: the snap of the lock, and damp powder fizzling out in the pan.
  misfire() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    this.burst(t, 0.03, 'highpass', 3000, 0.3);
    this.thud(t, 480, 260, 0.04, 0.12);
    this.burst(t + 0.05, 0.55, 'highpass', 3800, 0.09, { attack: 0.03 });
    for (let i = 0; i < 4; i++) this.burst(t + 0.08 + rand(0, 0.35), 0.02, 'bandpass', rand(2600, 4200), 0.07, { Q: 2, attack: 0.001 });
  }

  // Loading it: the ramrod driven home, then the cock drawn back, ready.
  ram() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    for (const after of [0, 0.32]) {
      this.burst(t + after, 0.2, 'bandpass', 2300, 0.05, { Q: 3, attack: 0.06, sweepTo: 3400 });
      this.thud(t + after + 0.2, 300, 170, 0.05, 0.07);
    }
  }
  cock() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    for (const after of [0, 0.09]) {
      this.burst(t + after, 0.02, 'bandpass', 3600, 0.22, { Q: 2, attack: 0.001 });
      this.thud(t + after, 520, 300, 0.03, 0.07);
    }
  }

  // A ball striking home in an animal `delay` seconds from now: a flat slap. pan -1 to 1, level 0 to 1.
  slap(delay: number, pan: number, level: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005 + delay;
    this.burst(t, 0.09, 'lowpass', 1100, 0.9 * level, { attack: 0.002, sweepTo: 300, pan });
    this.burst(t, 0.03, 'bandpass', 1900, 0.4 * level, { attack: 0.001, pan });
  }

  // A bear's or moose's blow landing on you: a heavy, deep thump, a tearing rasp if it has claws, and you hitting the ground.
  mauled(claws: boolean) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    this.thud(t, 110, 38, 0.35, 1.4);
    this.burst(t, 0.18, 'lowpass', 900, 1.1, { attack: 0.002, sweepTo: 160, buffer: this.brown });
    if (claws) this.burst(t + 0.02, 0.22, 'bandpass', 2600, 0.25, { Q: 1.2, attack: 0.01, sweepTo: 1200 });
    this.thud(t + 0.55, 90, 40, 0.25, 0.9);
    this.burst(t + 0.55, 0.3, 'lowpass', 600, 0.6, { attack: 0.004, sweepTo: 120, buffer: this.brown });
  }

  // Small stones knocked loose and rattling away down the slope below you.
  pebbles(level = 1) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    let at = ctx.currentTime + 0.005;
    for (let i = 0; i < 9; i++) {
      const v = level * rand(0.05, 0.12) * (1 - i / 11);
      this.burst(at, 0.018, 'bandpass', rand(1900, 3800), v * 1.6, { Q: 2.5, attack: 0.001, pan: rand(-0.4, 0.4) });
      this.thud(at, rand(300, 480), 180, 0.03, v * 0.5);
      at += rand(0.05, 0.16);
    }
  }

  // Your boot, or all of you, sliding over the ground.
  scrape(ground: Ground, length = 0.4, level = 1) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005, soft = ground === 'snow' ? 1400 : ground === 'rock' || ground === 'stone' ? 2300 : ground === 'sand' ? 2800 : 1000;
    this.burst(t, length, 'bandpass', soft * rand(0.85, 1.15), 0.3 * level, { Q: 0.7, attack: length * 0.2, sweepTo: soft * 0.6 });
    this.burst(t, length * 0.8, 'lowpass', 420, 0.3 * level, { attack: length * 0.15, sweepTo: 160 });
  }

  // You hitting the ground as you tumble over it.
  tumbled(level = 1) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    this.thud(t, 100 * rand(0.85, 1.15), 40, 0.22, 0.9 * level);
    this.burst(t, 0.25, 'lowpass', 750, 0.7 * level, { attack: 0.003, sweepTo: 140, buffer: this.brown });
  }

  // A sharp breath in through the teeth, and out again: something hurts.
  gasp() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    this.breathe(t, 0.28, 0.5, false);
    this.breathe(t + 0.36, 0.5, 0.35, true);
  }

  // A wolf's bite: the snap of its jaws, a tearing rasp, and a growl as it pulls away.
  bitten() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    this.burst(t, 0.03, 'bandpass', 1700, 0.7, { Q: 2.5, attack: 0.001 });
    this.thud(t, 260, 120, 0.06, 0.5);
    this.burst(t + 0.03, 0.2, 'bandpass', 2200, 0.3, { Q: 1, attack: 0.01, sweepTo: 900 });
    this.call('snarl', 0, 0.8);
  }

  // A fish rising: a small hollow plop and a splash. pan -1 to 1, level 0 to 1.
  plop(pan: number, level: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || level < 0.01) return;
    const t = ctx.currentTime + 0.005, panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(this.master);
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.frequency.setValueAtTime(rand(500, 800), t);
    osc.frequency.exponentialRampToValueAtTime(rand(1100, 1500), t + 0.05);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.18 * level, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    osc.connect(g).connect(panner);
    osc.start(t); osc.stop(t + 0.12);
    this.burst(t + 0.01, 0.18, 'bandpass', 2600, 0.06 * level, { sweepTo: 1200, pan });
  }

  // A hawk's or eagle's cry, far off: a high, harsh scream falling away
  // (kee-eeer), the eagle's thinner and more broken.
  cry(eagle: boolean, pan: number, level: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || level < 0.01) return;
    const t0 = ctx.currentTime + 0.005, panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(this.master);
    const calls = eagle ? 3 + Math.floor(rand(0, 3)) : 1;
    for (let i = 0; i < calls; i++) {
      const t = t0 + i * (eagle ? 0.16 : 0), len = eagle ? 0.12 : rand(1.4, 2);
      const top = eagle ? rand(2800, 3200) : rand(3000, 3400), bottom = eagle ? top * 0.85 : rand(1800, 2200);
      // A rough edge: two detuned tones and a buzz of noise.
      for (const detune of [0, 18]) {
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.detune.value = detune;
        osc.frequency.setValueAtTime(top * 0.92, t);
        osc.frequency.linearRampToValueAtTime(top, t + len * 0.15);
        osc.frequency.exponentialRampToValueAtTime(bottom, t + len);
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass'; f.frequency.value = top; f.Q.value = 2;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.03 * level, t + len * 0.1);
        g.gain.setValueAtTime(0.03 * level, t + len * 0.5);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len);
        osc.connect(f).connect(g).connect(panner);
        osc.start(t); osc.stop(t + len + 0.05);
      }
    }
  }

  // A hoof striking the ground some way off: a dull knock and a scuff of
  // earth. heavy: 0 for a goat's light tread to 1 for a bison's.
  hoof(pan: number, level: number, heavy: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || level < 0.004) return;
    const t = ctx.currentTime + 0.005 + Math.random() * 0.03, panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(this.master);
    const osc = ctx.createOscillator(), g = ctx.createGain(), f = (150 - 95 * heavy) * rand(0.85, 1.15);
    osc.frequency.setValueAtTime(f, t);
    osc.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.09);
    g.gain.setValueAtTime((0.07 + 0.11 * heavy) * level, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1 + heavy * 0.05);
    osc.connect(g).connect(panner);
    osc.start(t); osc.stop(t + 0.18);
    this.burst(t, 0.05, 'lowpass', 1000 - 500 * heavy, 0.05 * level, { pan });
  }

  // Wolves howling, one joining after another on its own pitch (howlOne),
  // ringing off the hills. `far`, 0 to 1, is how far off: the further, the
  // more muffled, and the more of it is what comes back off the hills.
  howl(wolves: number, pan: number, level: number, far = 0) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || level < 0.005) return;
    const t0 = ctx.currentTime + 0.02, panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(this.master);
    const muffle = ctx.createBiquadFilter();
    muffle.type = 'lowpass';
    muffle.frequency.value = 3600 - 2400 * far;
    const straight = ctx.createGain(), hills = ctx.createConvolver(), back = ctx.createGain();
    straight.gain.value = 1 - 0.55 * far;
    back.gain.value = 0.14 + 1.3 * far; // (more, close by, and the note wavers)
    hills.buffer = this.hills ??= this.ringing(1.6); // (longer, or a deeper fall in howlOne, and the note's own echo is left ringing above its end, like an uptick)
    muffle.connect(straight).connect(panner);
    muffle.connect(hills).connect(back).connect(panner);
    let t = t0, end = t0;
    for (let i = 0; i < wolves; i++) {
      const len = rand(2.8, 5.2);
      this.howlOne(t, len, HOWL_LEVEL * level / Math.sqrt(wolves), i > 0 && Math.random() < 0.35, muffle);
      end = Math.max(end, t + len);
      t += rand(0.6, 1.9);
    }
    // Once the hills have fallen quiet, let it all go.
    setTimeout(() => { for (const n of [muffle, straight, hills, back, panner]) n.disconnect(); }, (end - ctx.currentTime + 4) * 1000);
  }

  // What comes back off hills and trees from a sound: a smooth wash, dying away
  // over `seconds`, different in each ear. (Separate echoes sounded like a machine.)
  private hills: AudioBuffer | null = null;
  private ringing(seconds: number): AudioBuffer {
    const ctx = this.ctx!, n = Math.floor(seconds * ctx.sampleRate), buffer = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buffer.getChannelData(c);
      let low = 0;
      for (let i = 0; i < n; i++) {
        const s = i / ctx.sampleRate;
        low += (rand(-1, 1) - low) * (0.12 + 0.3 * Math.exp(-s * 2)); // duller as it dies
        d[i] = low * Math.min(1, s / 0.04) * Math.exp(-s * 6.9 / seconds);
      }
    }
    return buffer;
  }

  // One wolf's howl, "arooooo", to measurements of a clip of a pack: it scoops up
  // in a quarter of a second, a little over the note, then sags slowly along
  // it, may slip a step down partway, and falls away at the end, fading as it
  // goes. Its first few overtones are heard as it opens (the "a"), for a tenth
  // of a second; after that only the first is, coming and going by itself, and
  // outlasting the note a little. (Overtones that last through the scoop, or
  // swell in the fall, mew like a kitten.) No hiss, flutter or vibrato: those
  // sounded like a bad recording, or a theremin. `deep` is a lower voice.
  private howlOne(t: number, len: number, loud: number, deep: boolean, into: AudioNode) {
    const ctx = this.ctx!, note = deep ? rand(400, 480) : rand(590, 780), n = Math.ceil(len * 100);
    const up = rand(0.2, 0.34), from = rand(0.52, 0.64), sag = rand(0.05, 0.1), drop = len - rand(0.9, 1.4), to = rand(0.8, 0.9);
    const slips = Math.random() < 0.35 ? len * rand(0.3, 0.5) : len * 2, slip = rand(0.05, 0.08), full = rand(0.25, 0.45) * len;
    const pitch = new Float32Array(n), parts = [1, 2, 3, 4].map(() => new Float32Array(n));
    const HELD = [1, 0.18, 0.004, 0.002], OPENS = [0.9, 0.5, 0.18, 0.07]; // each overtone's loudness
    const waver = parts.map(() => 0);
    let drift = 0;
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1) * len, ease = (a: number, b: number) => { const u = Math.min(1, Math.max(0, (s - a) / (b - a))); return u * u * (3 - 2 * u); };
      drift += rand(-0.0014, 0.0014) - drift * 0.05;
      pitch[i] = note * (from + (1.04 - from) * ease(-up * 0.4, up) - 0.04 * ease(up, up + 0.35)) * (1 - sag * Math.max(0, s - up) / len)
        * (1 - slip * ease(slips, slips + 0.06)) * (1 - (1 - to) * ease(drop, len)) * (1 + drift);
      const swell = ease(0, 0.12) * (0.65 + 0.35 * ease(up, full)) * Math.exp(-1.5 * Math.max(0, s - full) / (len - full));
      const opening = 1 - ease(0.04, 0.17), fade = 1 - 0.85 * ease(drop - 0.2, len - 0.1), close = 1 - ease(len - 0.2, len);
      parts.forEach((p, k) => {
        waver[k] += rand(-0.06, 0.06) * (k ? 1.6 : 0.4) - waver[k] * 0.08;
        p[i] = loud * swell * close * (k ? fade ** 0.7 : fade) * (HELD[k] + (OPENS[k] - HELD[k]) * opening) * Math.max(0.2, 1 + waver[k]);
      });
    }
    parts.forEach((p, k) => {
      p[n - 1] = 0;
      const osc = ctx.createOscillator(), g = ctx.createGain(), course = pitch.map(f => f * (k + 1));
      osc.frequency.value = course[0];
      osc.frequency.setValueCurveAtTime(course, t, len);
      g.gain.value = 0;
      g.gain.setValueCurveAtTime(p, t, len);
      osc.connect(g).connect(into);
      osc.start(t); osc.stop(t + len + 0.05);
    });
  }

  // A wolf's footfall close by, unseen: a soft pad and a swish of grass; now
  // and then a twig snaps under it.
  pad(pan: number, level: number, twig = false) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || level < 0.01) return;
    const t = ctx.currentTime + 0.005 + Math.random() * 0.02;
    this.burst(t, 0.07, 'lowpass', rand(260, 380), 0.3 * level, { attack: 0.008, pan });
    this.burst(t + 0.02, rand(0.1, 0.2), 'bandpass', rand(2400, 3600), 0.1 * level, { attack: 0.03, Q: 0.7, pan });
    if (twig) {
      this.burst(t, 0.018, 'bandpass', rand(1500, 2200), 0.6 * level, { Q: 2, attack: 0.001, pan });
      this.burst(t + rand(0.03, 0.06), 0.012, 'bandpass', rand(2200, 3000), 0.3 * level, { Q: 2, attack: 0.001, pan });
    }
  }

  // An animal's call. Voices are a buzz (a sawtooth, as from the throat)
  // gliding in pitch, wavering and pulsing, through the mouth's resonances.
  call(what: AnimalCall, pan: number, level: number) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || level < 0.01) return;
    const t = ctx.currentTime + 0.01, v = level, p = rand(0.92, 1.08);
    switch (what) {
      case 'bleat':  // a sheep's baa: trembling, open-mouthed
        this.voice(t, rand(0.55, 0.85), 330 * p, 290 * p, 0.13 * v, pan, { pulse: 0.7, beat: 21, wobble: 0.015, rate: 5, formants: [[780, 5], [1250, 6], [2600, 7]] });
        break;
      case 'goat':   // higher, more nasal, more broken
        this.voice(t, rand(0.4, 0.6), 480 * p, 430 * p, 0.12 * v, pan, { pulse: 0.85, beat: 27, formants: [[650, 5], [1700, 6], [2900, 7]] });
        break;
      case 'bellow': // a bison's low, rolling growl
        this.voice(t, rand(1.1, 1.6), 72 * p, 58 * p, 0.085 * v, pan, { pulse: 0.8, beat: 31, attack: 0.15, noise: 0.25, formants: [[260, 2.5], [520, 3], [900, 4]] });
        break;
      case 'rut': {  // a stag in the fall: a long, hoarse, hollow roar that swells and sinks, then a grunt or two
        const long = rand(1.6, 2.3), n = 1 + Math.floor(Math.random() * 3);
        this.voice(t, 0.35, 105 * p, 165 * p, 0.09 * v, pan, { pulse: 0.5, beat: 33, attack: 0.12, noise: 0.2, formants: [[330, 3], [760, 4], [1500, 5]] });
        this.voice(t + 0.3, long, 165 * p, 98 * p, 0.12 * v, pan, { pulse: 0.55, beat: 29, attack: 0.1, wobble: 0.02, rate: 5, noise: 0.2, formants: [[380, 3], [820, 4], [1600, 5]] });
        for (let i = 0; i < n; i++) this.voice(t + 0.6 + long + i * 0.5, 0.3, 120 * p, 92 * p, 0.09 * v, pan, { pulse: 0.6, beat: 27, attack: 0.03, noise: 0.25, formants: [[340, 3], [740, 4]] });
        break;
      }
      case 'grunt':  // a moose's short, deep grunt
        this.voice(t, 0.28, 118 * p, 92 * p, 0.1 * v, pan, { pulse: 0.4, beat: 24, attack: 0.03, formants: [[320, 2.5], [720, 3]] });
        break;
      case 'whinny': // a neigh: high and shaking, falling, then a few lower breaths
        this.voice(t, 1.2, 980 * p, 520 * p, 0.13 * v, pan, { wobble: 0.07, rate: 11, pulse: 0.3, beat: 11, attack: 0.08, formants: [[1250, 4], [2500, 5]] });
        for (let i = 0; i < 3; i++) this.voice(t + 1.15 + i * 0.16, 0.13, 420 * p, 360 * p, 0.1 * v * (1 - i * 0.25), pan, { formants: [[900, 4], [1900, 5]] });
        break;
      case 'snort':  // a horse blowing through its nose: fluttering air
        for (let i = 0; i < 12; i++) this.burst(t + i * 0.038, 0.05, 'bandpass', rand(600, 900), 0.16 * v * (1 - i / 14), { Q: 1.2, pan });
        break;
      case 'blow':   // a deer's alarm: one sharp whoosh through the nose
        this.burst(t, 0.32, 'bandpass', 1600 * p, 0.2 * v, { Q: 0.9, attack: 0.008, sweepTo: 850, pan });
        this.burst(t, 0.12, 'highpass', 3000, 0.05 * v, { pan });
        break;
      case 'stamp':  // a forefoot struck down, to warn
        this.hoof(pan, v * 1.5, 0.35);
        break;
      case 'thump':  // a rabbit drumming a hind foot, small but deep: once, or twice
        this.hoof(pan, v * 0.6, 0.75);
        if (Math.random() < 0.4) setTimeout(() => this.hoof(pan, v * 0.45, 0.75), 160);
        break;
      case 'quack':  // a mallard: one to five nasal quacks, each a little lower and softer
        for (let i = 0, n = 1 + Math.floor(rand(0, 5)); i < n; i++) {
          const fall = 1 - i * 0.05;
          this.voice(t + i * rand(0.2, 0.26), rand(0.12, 0.16), 310 * p * fall, 250 * p * fall, 0.1 * v * (1 - i * 0.13), pan,
            { pulse: 0.5, beat: 55, attack: 0.015, formants: [[1050, 4], [2300, 5], [3300, 6]] });
        }
        break;
      case 'honk':   // a Canada goose: ha-onk, rising then falling, once or a few times
        for (let i = 0, n = 1 + Math.floor(rand(0, 3)); i < n; i++) {
          const at = t + i * rand(0.38, 0.5), q = p * rand(0.94, 1.06);
          this.voice(at, 0.08, 330 * q, 440 * q, 0.09 * v, pan, { attack: 0.02, pulse: 0.3, beat: 45, formants: [[820, 4], [1650, 5], [2700, 6]] });
          this.voice(at + 0.07, 0.2, 440 * q, 320 * q, 0.11 * v, pan, { attack: 0.01, pulse: 0.3, beat: 45, formants: [[820, 4], [1650, 5], [2700, 6]] });
        }
        break;
      case 'caw':    // a crow: two to four harsh, falling caws
        for (let i = 0, n = 2 + Math.floor(rand(0, 3)); i < n; i++)
          this.voice(t + i * rand(0.45, 0.6), rand(0.28, 0.36), 580 * p, 440 * p, 0.09 * v, pan,
            { pulse: 0.6, beat: 70, attack: 0.02, noise: 0.5, formants: [[1150, 3], [1900, 4], [2900, 5]] });
        break;
      case 'flurry': // a flock of small birds bursting up: a whirr of wings and a few sharp chips
        for (let i = 0; i < 22; i++) this.burst(t + i * 0.022 + rand(0, 0.015), 0.03, 'bandpass', rand(1800, 3200), 0.05 * v * (1 - i / 26), { Q: 0.8, pan });
        for (let i = 0; i < 4; i++) this.voice(t + rand(0, 0.6), 0.035, rand(4600, 5400), rand(3800, 4400), 0.04 * v, pan, { attack: 0.004, formants: [[4800, 2]] });
        break;
      case 'woof':   // a wolf's alarm: a low, gruff huff, once or twice
        for (let i = 0, n = 1 + Math.floor(rand(0, 2)); i < n; i++)
          this.voice(t + i * rand(0.35, 0.5), 0.14, 230 * p, 170 * p, 0.12 * v, pan, { attack: 0.01, noise: 1.2, formants: [[420, 3], [900, 4]] });
        break;
      case 'huff':   // a bear warning you: two or three explosive blows, and its jaws popping
        for (let i = 0, n = 2 + Math.floor(rand(0, 2)); i < n; i++) {
          const at = t + i * rand(0.42, 0.55);
          this.burst(at, 0.26, 'bandpass', 380 * p, 0.42 * v, { Q: 0.8, attack: 0.006, sweepTo: 220, pan, buffer: this.brown });
          this.voice(at, 0.2, 105 * p, 80 * p, 0.07 * v, pan, { attack: 0.01, noise: 1.5, formants: [[300, 2.5], [650, 3]] });
        }
        for (let i = 0, n = 2 + Math.floor(rand(0, 3)); i < n; i++) { // the clack of teeth
          const at = t + 0.2 + i * rand(0.16, 0.26);
          this.burst(at, 0.025, 'bandpass', rand(1400, 1900), 0.35 * v, { Q: 3, attack: 0.001, pan });
          this.thud(at, 420, 220, 0.03, 0.12 * v);
        }
        break;
      case 'roar':   // a bear charging: a deep, ragged, open-mouthed roar
        this.voice(t, rand(1.1, 1.5), 140 * p, 75 * p, 0.16 * v, pan, { pulse: 0.7, beat: 17, wobble: 0.04, rate: 7, attack: 0.05, noise: 1.6, formants: [[340, 2], [780, 2.5], [1500, 3]] });
        this.voice(t + 0.04, rand(1, 1.3), 72 * p, 50 * p, 0.12 * v, pan, { pulse: 0.8, beat: 23, attack: 0.08, formants: [[220, 2], [500, 2.5]] });
        break;
      case 'snarl':  // a wolf rushing in: a rough, rising snarl, through bared teeth
        this.voice(t, rand(0.5, 0.7), 150 * p, 210 * p, 0.13 * v, pan, { pulse: 0.9, beat: 38, wobble: 0.05, rate: 9, attack: 0.03, noise: 1.4, formants: [[520, 2.5], [1300, 3], [2600, 4]] });
        break;
      case 'growl':  // a wolf stalking you: long, low and rattling, swelling and dying away
        this.voice(t, rand(1.3, 2.2), 88 * p, 72 * p, 0.2 * v, pan, { pulse: 0.85, beat: rand(22, 29), wobble: 0.06, rate: rand(3, 5), attack: 0.4, noise: 0.8, formants: [[340, 2.5], [780, 3], [1500, 4]] });
        break;
      case 'whine':  // wolves to each other as they spread round you: one to three thin, falling whimpers
        for (let i = 0, n = 1 + Math.floor(rand(0, 3)); i < n; i++)
          this.voice(t + i * rand(0.28, 0.4), rand(0.16, 0.26), 880 * p, 620 * p, 0.1 * v * (1 - i * 0.2), pan, { wobble: 0.03, rate: 13, attack: 0.04, noise: 0.5, formants: [[950, 3], [1900, 4]] });
        break;
      case 'whirr':  // ducks' wings beating hard as they rise off the water
        for (let i = 0; i < 12; i++) this.burst(t + i * 0.13 + rand(0, 0.02), 0.08, 'lowpass', 1100, 0.09 * v * (1 - i / 13), { attack: 0.02, pan });
        this.burst(t, 0.3, 'bandpass', 1500, 0.06 * v, { Q: 0.6, sweepTo: 700, pan }); // the splash of the take-off
        break;
    }
  }

  private voice(at: number, length: number, from: number, to: number, level: number, pan: number,
    o: { formants: [number, number][]; wobble?: number; rate?: number; pulse?: number; beat?: number; attack?: number; noise?: number }) {
    const ctx = this.ctx!;
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(this.master);
    const end = at + length + 0.05;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    const lfo = (rate: number, depth: number, into: AudioParam) => {
      const l = ctx.createOscillator(), d = ctx.createGain();
      l.frequency.value = rate; d.gain.value = depth;
      l.connect(d).connect(into);
      l.start(at); l.stop(end);
    };
    if (o.wobble) lfo(o.rate ?? 6, from * o.wobble, osc.frequency);
    // Pulsing: the loudness beating at `beat` Hz, by `pulse` of it.
    const trem = ctx.createGain();
    trem.gain.value = 1 - (o.pulse ?? 0) / 2;
    if (o.pulse) lfo(o.beat ?? 20, o.pulse / 2, trem.gain);
    const env = ctx.createGain(), attack = o.attack ?? 0.04;
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(level, at + attack);
    env.gain.setValueAtTime(level, at + Math.max(attack, length * 0.65));
    env.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(trem).connect(env);
    for (const [f, q] of o.formants) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      env.connect(bp).connect(panner);
    }
    osc.start(at); osc.stop(end);
    if (o.noise) this.burst(at, length, 'bandpass', o.formants[0][0], level * o.noise * 0.3, { pan, attack });
  }

  // Called every frame with what's around you.
  update(dt: number, s: Surroundings) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (s.paused) {
      if (ctx.state === 'running') void ctx.suspend();
      return;
    }
    if (ctx.state === 'suspended') void ctx.resume();
    this.master.gain.setTargetAtTime(soundTuning.volume, ctx.currentTime, 0.1);
    const now = ctx.currentTime;

    // Wind: stronger high up and in storms, gusting.
    this.gust += (rand(-1, 1) * 1.5 - this.gust * 0.6) * dt;
    const wind = Math.min(1, 0.12 + s.altitude / 900 + s.wind) * (1 + this.gust * 0.5);
    this.fade('wind', Math.max(0, wind) * 0.22, 0.8);
    this.beds.get('wind')!.filter.frequency.setTargetAtTime(300 + 500 * Math.max(0, wind) + this.gust * 150, now, 0.5);
    // Water: a river's rush, a lake's lapping, the sea's surf rolling in.
    this.fade('river', s.river * 0.25 * RIVERS);
    // Rapids: a hissing roar, and water gulping and splashing over stones.
    this.fade('rapids', s.rapids * 0.22 * RIVERS, 0.6);
    this.fade('roar', s.rapids * 0.3 * RIVERS, 0.6);
    for (let n = Math.floor(s.rapids * 30 * dt + Math.random()); n > 0; n--) {
      const at = now + Math.random() * dt, f = rand(250, 900);
      this.burst(at, rand(0.03, 0.09), 'bandpass', f, rand(0.03, 0.08) * s.rapids * RIVERS, { Q: rand(5, 12), sweepTo: f * rand(1.3, 2), pan: rand(-0.8, 0.8) });
    }
    const lap = 0.6 + 0.4 * Math.sin(now * 2.1) * Math.sin(now * 0.7);
    this.fade('still', s.still * 0.12 * lap, 0.15);
    const swell = Math.max(0, Math.sin(now * 2 * Math.PI / 7)) ** 2;
    this.fade('surf', s.surf * (0.08 + 0.3 * swell), 0.3);
    // Rain. Past a steady fall (2/3) it's held back, down to 0.6 at its heaviest,
    // which is still louder than light rain.
    const rainLevel = RAIN * STORM * (1 - 0.4 * Math.max(0, s.rain * 3 - 2));
    this.fade('rain', s.rain * 0.5 * rainLevel, 1);
    this.fade('downpour', s.rain * s.rain * 0.4 * rainLevel, 1);
    // In a storm the wind moans, its pitch wandering with the gusts.
    this.fade('howl', s.wind > 0.15 ? (s.wind - 0.15) * 0.25 * STORM * (0.6 + 0.4 * Math.max(0, this.gust)) : 0, 0.8);
    this.beds.get('howl')!.filter.frequency.setTargetAtTime(380 + 160 * Math.sin(now * 0.31) + 120 * this.gust, now, 0.6);
    // Raindrops, each its own tick on leaves and ground, all around you.
    for (let n = Math.floor(s.rain * 80 * dt + Math.random()); n > 0; n--) {
      const at = now + Math.random() * dt;
      if (Math.random() < 0.15) {
        this.burst(at, rand(0.02, 0.05), 'bandpass', rand(500, 1200), rand(0.04, 0.1) * rainLevel, { Q: 6, pan: rand(-0.9, 0.9) });
      } else {
        this.burst(at, rand(0.005, 0.025), 'bandpass', rand(1800, 6000), rand(0.02, 0.07) * rainLevel, { Q: rand(4, 10), pan: rand(-0.9, 0.9) });
      }
    }
    // A campfire: flames that swell and settle, a faint hiss, crackles below.
    this.flicker = Math.max(-1, Math.min(1, this.flicker + (rand(-1, 1) * 3 - this.flicker * 1.2) * dt));
    this.fade('fire', s.fire * 0.06 * (1 + 0.35 * this.flicker), 0.12);
    this.beds.get('fire')!.filter.frequency.setTargetAtTime(280 + 90 * this.flicker, now, 0.15);
    this.fade('sizzle', s.fire * 0.06 * (1 + 0.5 * Math.sin(now * 0.37) * Math.sin(now * 1.3)), 0.5);

    // Meat on the stone: a thin, wavering sizzle, with spits of fat.
    this.fade('frying', s.frying * 0.018 * (1 + 0.3 * Math.sin(now * 2.3) * Math.sin(now * 0.9)), 0.25);
    if (Math.random() < s.frying * 9 * dt) {
      this.burst(now + Math.random() * dt, rand(0.01, 0.04), 'highpass', rand(3000, 6500), s.frying * rand(0.02, 0.07), { pan: rand(-0.2, 0.2) });
    }

    // Thunder, a moment after each flash.
    if (s.storm && s.flash > 0.5 && this.lastFlash <= 0.5) {
      // Near strikes come sooner and crack first; all of it rolls, a few
      // rumbles overlapping and dying away.
      const delay = rand(0.3, 3), near = delay < 1;
      let at = now + delay;
      if (near) this.burst(at, rand(0.3, 0.6), 'lowpass', 2500, 0.25 * STORM, { attack: 0.005, sweepTo: 300 });
      const rolls = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < rolls; i++) {
        const level = (near ? 0.3 : 0.2) * STORM * (1 - i / (rolls + 1)) * rand(0.7, 1);
        this.burst(at, rand(1.5, 3.5), 'lowpass', rand(140, 260), level,
          { attack: rand(0.05, 0.3), Q: 0.5, sweepTo: 50, buffer: this.brown, pan: rand(-0.4, 0.4) });
        at += rand(0.25, 0.9);
      }
    }
    this.lastFlash = s.flash;

    // A campfire's crackle.
    // Crackles come in little clusters: a snap, then a few tiny ticks after it.
    // Now and then a knot of sap pops, louder and lower.
    if (s.fire > 0.05 && now > this.nextCrackle) {
      this.nextCrackle = now + rand(0.08, 0.9) * (Math.random() < 0.25 ? 2.5 : 1);
      const pan = rand(-0.25, 0.25);
      this.crackle(now + 0.01, s.fire * rand(0.15, 0.4), pan, false);
      if (Math.random() < 0.06) this.crackle(now + rand(0.05, 0.3), s.fire * rand(0.3, 0.5), pan, true);
    }

    // Breathing: faster and louder the more winded you are; unheard when calm.
    if (s.winded > 0.2 && now > this.nextBreath) {
      this.breathLength = 1.9 - 1.2 * s.winded; // panting when you're spent
      this.breathStart = now;
      this.nextBreath = now + this.breathLength;
      const level = (s.winded - 0.2) * 0.3, inhale = this.breathLength * 0.4;
      this.breathe(now, inhale, level * 0.5, false);
      this.breathe(now + inhale, this.breathLength * 0.5, level, true);
    }
    this.breath = Math.min(1, (now - this.breathStart) / this.breathLength);

    const day = s.hour >= 5 && s.hour < 20;
    const quiet = s.barren || s.rain > 0.3 || s.wind > 0.5;
    // Birdsong by day, most at dawn and among trees.
    if (day && !quiet && now > this.nextBird) {
      const dawn = s.hour < 9 ? 2 : 1;
      this.nextBird = now + rand(1.5, 7) / (dawn * (0.4 + s.wooded));
      this.bird(now + 0.05, rand(-0.8, 0.8), 0.04 + 0.05 * s.wooded);
    }
    // Crickets on warm nights.
    if (!day && !s.barren && s.tempF > 50 && s.rain < 0.3 && now > this.nextCricket) {
      this.nextCricket = now + rand(0.35, 0.8);
      this.cricket(now + 0.02, rand(-0.7, 0.7), Math.min(1, (s.tempF - 50) / 20) * 0.05);
    }
  }

  // A short phrase of chirps, each a quick sweep.
  private bird(at: number, pan: number, level: number) {
    const ctx = this.ctx!;
    const notes = 1 + Math.floor(rand(1, 5)), base = rand(2200, 4200), rise = Math.random() < 0.5 ? 1.4 : 0.7;
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(this.master);
    for (let i = 0; i < notes; i++) {
      const t = at + i * rand(0.09, 0.16), len = rand(0.04, 0.09);
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(base * rand(0.9, 1.1), t);
      osc.frequency.exponentialRampToValueAtTime(base * rise, t + len);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      osc.connect(g).connect(panner);
      osc.start(t); osc.stop(t + len + 0.02);
    }
  }

  // Three quick pulses of a high tone.
  private cricket(at: number, pan: number, level: number) {
    const ctx = this.ctx!;
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(this.master);
    const pitch = rand(4200, 4800);
    for (let i = 0; i < 3; i++) {
      const t = at + i * 0.045;
      const osc = ctx.createOscillator();
      osc.frequency.value = pitch;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + 0.005);
      g.gain.linearRampToValueAtTime(0, t + 0.03);
      osc.connect(g).connect(panner);
      osc.start(t); osc.stop(t + 0.04);
    }
  }
}
