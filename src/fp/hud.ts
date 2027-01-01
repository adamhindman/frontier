// First-person HUD: vitals, clock and weather, prompts and messages. Markup and
// styles live in index.html.

import { hungerStage } from '../hunger';
import { getWarmthLabel, SOAKED_FROM, WET_FROM, WET_PENALTY_SOAKED } from '../playerStats';
import { formatTime } from '../survival';
import { getSeasonLabel, weatherLabel } from '../weather';
import { ARTIFACT_IDS, ARTIFACTS, type ArtifactId } from './artifacts';
import type { ProjectId, Workshop } from './crafting';
import type { CanoeOption, Expedition } from './expedition';
import { ITEMS, type Inventory } from './inventory';
import { UNREAD, type Journey } from './journey';
import { type Sketch } from './sketch';
import { type SketchMap } from './mapView';
import { prose } from './prose';
import { type Renown } from './renown';
import type { Relations } from './relations';
import { standing } from './reputation';
import { NATIONS, NATION_IDS, type NationId } from './peoples';

const $ = (id: string) => document.getElementById(id)!;
const MESSAGE_SECONDS = 4;
const NOTICE = { fadeIn: 0.25, fadeOut: 2, dismissed: 0.4 }; // seconds
const NAMED = 5; // seconds a condition's icon has its name beside it
const ICONS = {
  wet: '<path fill-rule="evenodd" d="M8 1.5L1 5.5L3.5 11.5L5.5 10.7V22.5H18.5V10.7L20.5 11.5L23 5.5L16 1.5C15 4 9 4 8 1.5ZM12 7C12 7 8 12.6 8 15.5a4 4 0 0 0 8 0C16 12.6 12 7 12 7Z"/>',
  bowl: '<path d="M1.5 10h21c0 5-2.6 8.3-6.5 9.6V22H8v-2.4C4.1 18.3 1.5 15 1.5 10Z"/><ellipse cx="12" cy="8" rx="10.5" ry="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  // A hand and a foot, with pain shooting from the joint.
  wrist: '<path d="M7.6 9.5h8.8v4.2c0 1.6-1.4 2.4-1.4 4V23H9v-5.3c0-1.6-1.4-2.4-1.4-4Z"/><path d="M8.7 10V4.6M11 10V2.3M13.2 10V2.3M15.4 10V4.2M8.8 13.6L4.6 9.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M5.8 17.6L2 16.4M6 20.6L2.6 22.2M18.2 17.6L22 16.4M18 20.6L21.4 22.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  ankle: '<path d="M4 1h7.2l-.6 10.6c0 2 1.4 3 3.6 3.8l5 1.7c2 .7 2.8 2 2.8 4.4H3.6c-.9-2.6-.6-4.6.2-6.4.5-1.2.7-2.3.7-3.6Z"/><path d="M14 10.4L16.2 6.6M16.2 12.6L20.4 10.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
};
const CANOE_LABELS: Record<CanoeOption, string> = {
  build: 'Build', resume: 'Keep building', carry: 'Carry canoe', set_down: 'Set canoe down', paddling: 'Canoe',
};

export interface HudState {
  x: number; y: number;
  headingDeg: number;
  milesCounted: number; // since the counter was last reset
  flying: boolean;
  lenses: boolean; // you have the Night Lenses on
  gem: { x: number; y: number; glow: number } | null; // while the Landmark Gem's out: where the light is in it, from -1 to 1 (y downward, up being the way you're facing), and how bright
  fps: number;
  paused: boolean;
  surveying: string | null; // while looking through the spyglass: a line to show under the crosshair, if any
  rifle: 'away' | 'ready' | 'aiming';
  crouching: boolean;
  among: NationId | null; // the nation whose village or homestead you're in, if you're in one
  lacks(code: string): boolean; // whether you've yet to be given what a key is for (briefing.ts), so its button isn't there
}

const fluencyLabel = (fluency: number) => `Fluency: ${Math.round(fluency * 100)}%`;

// A name floating over a place in the world.
export interface Label { id: string; text: string; x: number; y: number; editable: boolean }

export interface HudControls {
  act(code: string): void; // same codes as the keyboard
  pause(): void;
  edit(pinId: string): void;
  errands(): { title: string; detail: string; isDone: boolean }[]; // those to list under the quests (errands.ts)
}

// A compass card: N, E, S, W and ticks, drawn around (0, 0).
function compassCard(): string {
  let out = '<circle r="96" class="face"/>';
  for (let a = 0; a < 360; a += 7.5) {
    const len = a % 90 === 0 ? 0 : a % 45 === 0 ? 16 : a % 22.5 === 0 ? 11 : 5;
    if (len) out += `<line y1="-92" y2="${-92 + len}" transform="rotate(${a})"/>`;
  }
  ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].forEach((t, i) => {
    out += `<text y="${i % 2 ? -60 : -70}" class="${i % 2 ? 'minor' : t === 'N' ? 'north' : ''}" transform="rotate(${i * 45})">${t}</text>`;
  });
  return `${out}<path d="M0 -50 L7 0 L-7 0 Z" class="needle"/><path d="M0 50 L7 0 L-7 0 Z"/>`;
}

export function createHud(expedition: Expedition, journey: Journey, controls: HudControls, sketch: Sketch, map: SketchMap, renown: Renown, inventory: Inventory, workshop: Workshop, relations: Relations) {
  const buttons: [code: string, el: HTMLElement][] = [];
  const button = (key: string, ...ids: string[]) => {
    const el = document.createElement('button');
    buttons.push([`Key${key}`, el]);
    el.innerHTML = `<kbd>${key}</kbd><span></span>`;
    // Keep focus off the button, or Space would press it again.
    el.addEventListener('mousedown', e => e.preventDefault());
    el.addEventListener('click', () => controls.act(`Key${key}`));
    $('actions').append(el);
    const text = el.querySelector('span')!;
    return (label: string, refusal: string | null) => {
      const active = !!expedition.action && ids.includes(expedition.action.id);
      text.textContent = active ? 'Stop' : label;
      el.classList.toggle('active', active);
      // Dimmed but still clickable: clicking explains why not.
      el.classList.toggle('unavailable', !active && refusal !== null);
      el.title = refusal ?? '';
    };
  };
  const camp = button('C', 'build_campfire');
  const survey = button('V', 'survey'), build = button('B', 'build_canoe', 'build_rack', 'build_trap', 'build_shelter', 'pitch_tent');
  for (const [id, code] of [['journal-button', 'KeyQ'], ['map-button', 'KeyM'], ['compass-button', 'KeyN'], ['counter', 'KeyT'], ['pack-button', 'KeyI'], ['rifle-button', 'Digit1'], ['crouch-button', 'KeyX']]) {
    $(id).addEventListener('mousedown', e => e.preventDefault());
    $(id).addEventListener('click', () => controls.act(code));
    buttons.push([code, $(id)]);
  }
  $('pause').addEventListener('click', controls.pause);

  // The tabs of the journal (directions, quests, places, renown, reputation) and the pack (gear, artifacts).
  for (const nav of document.querySelectorAll('#hud .tabs')) {
    const tabs = nav.querySelectorAll('button');
    for (const tab of tabs) {
      tab.addEventListener('mousedown', e => e.preventDefault());
      tab.addEventListener('click', () => {
        for (const t of tabs) {
          t.classList.toggle('active', t === tab);
          $(t.dataset.tab!).hidden = t !== tab;
        }
        nav.parentElement!.scrollTop = 0; // each is read from its top
      });
    }
  }

  $('compass-card').innerHTML = compassCard();

  const vitals = $('vitals');
  const bar = (label: string) => {
    const row = document.createElement('div');
    row.innerHTML = `<span>${label}</span><i><b></b></i><em></em>`;
    vitals.append(row);
    const fill = row.querySelector('b')!, text = row.querySelector('em')!;
    return (fraction: number, value: string) => {
      fill.style.width = `${Math.max(0, Math.min(1, fraction)) * 100}%`;
      row.classList.toggle('low', fraction < 0.25);
      text.textContent = value;
    };
  };
  const health = bar('Health'), energy = bar('Energy'), warmth = bar('Warmth');

  // What ails you, as icons that stack from the top. Wet and an injury are named as they come.
  // Hunger waits for your stomach: its icon comes, or turns yellow, then red, once the first
  // noise of its stage has ended, and it's named after every noise.
  const hungerLevel = () => ({ fed: 0, hungry: 1, famished: 2, starving: 3, wasting: 3 })[hungerStage(expedition.stats.hunger)];
  let ailing = '', hungerShown = hungerLevel();
  let noiseEndsIn: number | null = null; // seconds, not counting while paused
  let amongShown = ''; // what the village labels last showed
  function nameCondition(el: Element) {
    const span = el.querySelector('span')!;
    span.getAnimations().forEach(a => a.cancel());
    span.animate([{ opacity: 0 }, { opacity: 1, offset: 0.05 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], NAMED * 1000);
  }
  type Condition = [kind: string, icon: keyof typeof ICONS, name: string];
  const WETTER: Record<string, string[]> = { wet: ['soaked', 'icy'], soaked: ['icy'], icy: [] };
  function showConditions(now: Condition[]) {
    const kinds = now.map(([kind]) => kind).join();
    if (kinds === ailing) return;
    ailing = kinds;
    const old = new Map([...$('conditions').children].map(el => [(el as HTMLElement).dataset.kind!, el]));
    $('conditions').replaceChildren(...now.map(([kind, icon, name]) => {
      const had = old.get(kind);
      if (had) return had;
      const el = document.createElement('div');
      el.className = `condition ${kind}`;
      el.dataset.kind = kind;
      const hint = icon === 'bowl' ? '<small>Press E to eat</small>' : kind === 'icy' ? '<small>Get to a fire, quickly</small>' : '';
      el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[icon]}</svg><span>${name}${hint}</span>`;
      if (kind === 'injured' || (icon === 'wet' && !WETTER[kind].some(k => old.has(k)))) nameCondition(el); // not as you dry out
      return el;
    }));
  }

  const messages: { el: HTMLElement; until: number }[] = [];
  let updatedAt = -1;
  const labels = new Map<string, HTMLElement>();

  let journalShows = '';
  function fillJournal() {
    // Rebuilt only when something changed, or opened directions would snap shut.
    const directions = journey.directions, errands = controls.errands();
    const contents = JSON.stringify([directions, journey.places, journey.activeQuests, journey.questLog, errands, renown.finds, relations.toSave()]);
    if (contents === journalShows) return;
    journalShows = contents;
    $('directions').replaceChildren(...directions.map(l => {
      const el = document.createElement('details');
      el.className = 'directions';
      el.open = !l.isDone;
      el.append(...[l.title, ...l.text].map((t, i) => Object.assign(document.createElement(i ? 'p' : 'summary'), {
        textContent: t, className: [t === UNREAD ? 'unread' : '', i > 0 && i <= l.struck ? 'struck' : ''].join(' ').trim(),
      })));
      if (l.carvings) {
        const { found, total, at } = l.carvings;
        el.append(Object.assign(document.createElement('p'), {
          className: 'carvings', textContent: `Pieced together from ${found} of ${total} inscriptions at ${at}.`,
        }));
      }
      return el;
    }));
    const line = (title: string, detail: string) => {
      const el = document.createElement('div');
      el.append(Object.assign(document.createElement('strong'), { textContent: title }), Object.assign(document.createElement('span'), { textContent: detail }));
      return el;
    };
    $('quests').replaceChildren(...[...journey.questLog.map(q => ({ ...q, detail: '' })), ...errands].map(q => {
      const el = line(q.title, q.isDone ? '' : q.detail);
      el.classList.toggle('struck', q.isDone);
      return el;
    }));
    $('places').replaceChildren(...journey.places.filter(p => p.known !== 'rumoured' && !p.id.startsWith('pin_')).map(p =>
      line(p.label ? `${p.name}, ${p.label}` : p.name, p.id === 'start' ? 'where you began' : p.biome.replace('_', ' ')
        + (p.known === 'found' && p.id.startsWith('ruins_') ? `, ${journey.foundAt(p.id)} of ${journey.carvings(p.id)} inscriptions read` : ''))));

    // Renown, and what earned it, newest first.
    const day = (d: number) => `day ${Math.floor(d) + 1}`;
    const finds = [...renown.finds].reverse();
    const discovered = finds.filter(f => f.discovered !== undefined).sort((a, b) => b.discovered! - a.discovered!);
    const sighted = finds.filter(f => f.discovered === undefined);
    $('renown-total').textContent = `${renown.total} renown`;
    $('discovered').replaceChildren(...discovered.map(f => line(f.name!, `${f.what}, ${day(f.discovered!)} · +${f.earned}`)));
    $('sighted-heading').hidden = !sighted.length;
    $('sighted').replaceChildren(...sighted.map(f => line(f.what.replace(/^./, c => c.toUpperCase()), `${day(f.sighted!)} · +${f.earned}`)));

    // Where you stand with each of the four nations, in words (there's no number to it), and how much of their tongue you follow.
    $('reputation').replaceChildren(...NATION_IDS.map(n => {
      const met = relations.met(n), s = standing(relations.regard(n)), el = line(NATIONS[n].name, met ? s.means : 'You haven’t met them yet.');
      if (met) {
        el.firstChild!.appendChild(Object.assign(document.createElement('em'), { textContent: ` · ${s.name}` }));
        el.append(Object.assign(document.createElement('span'), { textContent: fluencyLabel(relations.fluency(n)) }));
      }
      return el;
    }));
  }

  // The sketch map, and under it your bearings.
  let notesShown = '';
  function fillMap() {
    map.draw();
    const notes = JSON.stringify(sketch.notes);
    if (notes === notesShown) return;
    notesShown = notes;
    $('bearings-section').hidden = !sketch.notes.length; // closed until you open it
    $('bearings').replaceChildren(...sketch.notes.map(n => Object.assign(document.createElement('p'), { textContent: n })));
  }

  // Whether an artifact is in use, for those that aren't always: null for the rest, which work by themselves.
  let lensesOn = false, gemOut = false; // as of the last update
  function artifactUse(id: ArtifactId): { on: boolean; text: string } | null {
    const inUse = (on: boolean) => ({ on, text: on ? 'In use' : 'Not in use' });
    switch (id) {
      case 'worklight_lantern': return inUse(expedition.stats.worklightOn);
      case 'night_lenses': return inUse(lensesOn);
      case 'landmark_gem': return inUse(gemOut);
      case 'mending_cuff': return inUse(!!expedition.injury);
      case 'shrieking_coil': {
        if (expedition.isCoilReady) return { on: true, text: 'Ready' };
        const hours = Math.ceil((expedition.stats.coilReady - expedition.stats.daysTraveled) * 24);
        return { on: false, text: `Ready in ${hours} hour${hours === 1 ? '' : 's'}` };
      }
      default: return null;
    }
  }

  let packShows = '';
  function fillPack() {
    // Rebuilt only when something changed.
    const worn = inventory.worn.map(({ item, name }) => ({ name, condition: workshop.condition(item as ProjectId) ?? '' })), contents =inventory.contents.filter(({ item }) => !(item in ARTIFACTS));
    const artifacts = ARTIFACT_IDS.filter(id => inventory.has(id)).map(id => ({ id, use: artifactUse(id) }));
    const tent = workshop.condition('tent'), shows = JSON.stringify([contents, worn, artifacts, tent]);
    if (shows === packShows) return;
    packShows = shows;
    $('artifacts').replaceChildren(...artifacts.map(({ id, use }) => {
      const make = (tag: string, textContent: string) => Object.assign(document.createElement(tag), { textContent });
      const el = document.createElement('div'), name = make('strong', ITEMS[id].name), state = make('em', use?.text ?? ''), { key } = ARTIFACTS[id];
      if (key) name.append(make('kbd', key));
      state.classList.toggle('idle', !use?.on);
      el.append(name, state, make('span', ITEMS[id].note));
      return el;
    }));
    if (!artifacts.length) $('artifacts').textContent = 'You haven’t found any yet.';
    const heading = (text: string) => Object.assign(document.createElement('h2'), { textContent: text });
    const row = (name: string, aside: string) => {
      const el = document.createElement('div');
      el.append(...[['strong', name], ['em', aside]].map(([tag, textContent]) => Object.assign(document.createElement(tag), { textContent })));
      return el;
    };
    const wearing = worn.map(({ name, condition }) => row(name, condition));
    // You only ever have the one rifle and tent, so they go uncounted.
    const carrying = contents.map(({ item, name, count }) => row(name, item === 'rifle' ? '' : item === 'tent' ? tent ?? '' : `${count}`));
    $('gear').replaceChildren(...(worn.length ? [heading('Worn'), ...wearing, heading('Carried')] : []), ...carrying);
  }

  // The journal, map and pack take turns: opening one closes the others.
  const PANELS = ['journal', 'map-panel', 'pack'];
  function togglePanel(id: string) {
    const opening = $(id).hidden;
    for (const p of PANELS) $(p).hidden = p !== id || !opening;
    setNoticeAside(opening);
    return opening;
  }

  // A notice gets out of the way of the journal or map when you open one, and
  // comes back if you close it in time. A new one shows over either.
  function setNoticeAside(aside: boolean) { $('notice').style.visibility = aside ? 'hidden' : ''; }

  function showNotice(contents: HTMLElement[], stay: number) {
    const el = $('notice'), { fadeIn, fadeOut } = NOTICE, total = fadeIn + stay + fadeOut;
    el.replaceChildren(...contents);
    // Text that wraps leaves its box wider than its longest line: draw it in.
    el.style.width = '';
    const range = document.createRange(), widths = [...el.children].map(c => { range.selectNodeContents(c); return range.getBoundingClientRect().width; });
    const { paddingLeft, paddingRight } = getComputedStyle(el);
    el.style.width = `${Math.ceil(Math.max(...widths) + parseFloat(paddingLeft) + parseFloat(paddingRight)) + el.offsetWidth - el.clientWidth + 1}px`; // with its rim
    setNoticeAside(false);
    el.getAnimations().forEach(a => a.cancel());
    const showing = el.animate([
      { opacity: 0 },
      { opacity: 1, offset: fadeIn / total },
      { opacity: 1, offset: (fadeIn + stay) / total },
      { opacity: 0 },
    ], total * 1000);
    notice = { showing, fades: (fadeIn + stay) * 1000 };
  }
  let notice: { showing: Animation; fades: number } | null = null; // the one that's up, and when it starts to fade, in ms

  return {
    /** Fades out the notice that's up, if there is one that isn't fading already. Returns whether there was. */
    dismissNotice(): boolean {
      const el = $('notice');
      if (!notice || notice.showing.playState !== 'running' || Number(notice.showing.currentTime) >= notice.fades || el.style.visibility === 'hidden') return false;
      const { opacity } = getComputedStyle(el);
      notice.showing.cancel();
      notice = null;
      el.animate([{ opacity }, { opacity: 0 }], NOTICE.dismissed * 1000);
      return true;
    },

    say(text: string) {
      const el = document.createElement('div');
      el.textContent = text;
      $('messages').append(el);
      messages.push({ el, until: performance.now() + MESSAGE_SECONDS * 1000 });
      if (messages.length > 4) messages.shift()!.el.remove();
    },

    // Something bigger, in a box at the top of the screen that comes and goes
    // by itself while you carry on. stay: seconds before it starts to fade.
    // Lines may have a people's tongue and keys marked in them (prose.ts).
    announce(title: string, lines: string[], stay = 5) {
      const line = (text: string) => {
        const p = document.createElement('p');
        p.append(...prose(text));
        return p;
      };
      showNotice([Object.assign(document.createElement('h2'), { textContent: title }), ...lines.map(line)], stay);
    },
    // A quest is done: its title is struck through as you watch, and the next one comes up under it.
    finishQuest(done: string, next: string) {
      const title = document.createElement('h2'), struck = Object.assign(document.createElement('span'), { className: 'striking', textContent: done });
      const after = Object.assign(document.createElement('p'), { className: 'next-quest', textContent: next });
      title.append(struck);
      showNotice([title, after], 8);
      struck.animate([{ backgroundSize: '0% 2px' }, { backgroundSize: '100% 2px' }], { delay: 1300, duration: 1100, easing: 'ease-in-out', fill: 'both' });
      struck.animate([{ opacity: 1 }, { opacity: 0.6 }], { delay: 2400, duration: 600, fill: 'both' });
      after.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 3200, duration: 800, fill: 'both' });
    },
    // Keeps the notice, and the names of conditions, from running out while the game is paused.
    holdNotice(on: boolean) {
      for (const a of [$('notice'), $('conditions')].flatMap(el => el.getAnimations({ subtree: true }))) {
        if (on && a.playState === 'running') a.pause(); // one that's finished would start again
        if (!on && a.playState === 'paused') a.play();
      }
    },

    update(now: number, s: HudState) {
      while (messages.length && messages[0].until < now) messages.shift()!.el.remove();

      const { stats, action } = expedition;
      const progress = $('action');
      progress.hidden = !action;
      if (action) {
        const finite = Number.isFinite(action.durationDays);
        progress.hidden = action.id === 'survey' || action.id === 'fish'; // the spyglass says it, or the cork does
        const hours = (days: number) => Math.floor(days * 24 + 1e-6);
        progress.querySelector('span')!.textContent = action.id === 'craft'
          ? `${action.label}, ${hours(action.progressDays)} of ${hours(action.durationDays)} hours` : `${action.label}…`;
        (progress.querySelector('i') as HTMLElement).hidden = !finite;
        if (finite) progress.querySelector('b')!.style.width = `${100 * action.progressDays / action.durationDays}%`;
      }

      $('spyglass').hidden = s.surveying === null;
      $('target').textContent = s.surveying ?? '';

      $('compass-card').setAttribute('transform', `rotate(${-s.headingDeg})`);
      $('gem').toggleAttribute('hidden', !s.gem); // an SVG has no `hidden` of its own
      if (s.gem) {
        const { x, y, glow } = s.gem;
        $('gem-light').setAttribute('transform', `translate(${(x * 54).toFixed(1)} ${(y * 54).toFixed(1)}) scale(${(0.75 + 0.25 * glow).toFixed(3)})`);
        $('gem-light').setAttribute('opacity', glow.toFixed(3));
      }

      lensesOn = s.lenses;
      gemOut = !!s.gem;
      if (now - updatedAt < 150) return;
      const passed = (now - updatedAt) / 1000;
      updatedAt = now;
      $('fps').textContent = `${Math.round(s.fps)} FPS`;
      health(stats.health / 100, `${Math.round(stats.health)}`);
      energy(stats.energy / 100, `${Math.round(stats.energy)}`);
      warmth(stats.warmth / 100, getWarmthLabel(stats.warmth));
      if (!s.paused) {
        const heard = noiseEndsIn !== null && (noiseEndsIn -= passed) <= 0;
        if (heard) noiseEndsIn = null;
        hungerShown = heard ? hungerLevel() : Math.min(hungerShown, hungerLevel()); // eating shows at once
        const conditions: Condition[] = [];
        if (stats.wetPenalty > WET_PENALTY_SOAKED) conditions.push(['icy', 'wet', 'Soaked in icy water']);
        else if (stats.wetPenalty >= SOAKED_FROM) conditions.push(['soaked', 'wet', 'Soaked']);
        else if (stats.wetPenalty >= WET_FROM) conditions.push(['wet', 'wet', 'Wet']);
        if (hungerShown === 1) conditions.push(['hungry', 'bowl', 'Hungry']);
        if (hungerShown === 2) conditions.push(['famished', 'bowl', 'Very hungry']);
        if (hungerShown === 3) conditions.push(['starving', 'bowl', 'Starving']);
        const { injury } = expedition;
        if (injury) conditions.push([injury.splinted ? 'splinted' : 'injured', injury.kind, `Injured ${injury.kind}`]);
        showConditions(conditions);
        const hunger = $('conditions').querySelector('.hungry, .famished, .starving');
        if (heard && hunger) nameCondition(hunger);
      }

      const grounded = s.flying ? 'Land first (F).' : null;
      camp(expedition.canRelight(s.x, s.y) ? 'Light fire' : 'Make camp', grounded ?? expedition.campRefusal(s.x, s.y));
      survey('Survey', grounded ?? expedition.surveyRefusal());
      const option = expedition.canoeOption(s.x, s.y);
      // With nothing to go on with, it's a canoe, a shelter, a smoking rack or a trap, or setting one, whichever you can.
      const rack = option === 'build' && expedition.unfinishedRack(s.x, s.y) !== null, leanTo = option === 'build' && expedition.unfinishedLeanTo(s.x, s.y) !== null;
      const resuming = rack || leanTo;
      const cant = rack ? expedition.rackRefusal(s.x, s.y) : leanTo ? expedition.leanToRefusal(s.x, s.y) : expedition.canoeRefusal(s.x, s.y);
      const other = option === 'build' && (inventory.has('trap') || !expedition.rackRefusal(s.x, s.y) || !expedition.trapRefusal(s.x, s.y, 0)
        || !expedition.leanToRefusal(s.x, s.y) || (inventory.has('tent') && !expedition.tentRefusal(s.x, s.y)));
      build(resuming ? 'Keep building' : CANOE_LABELS[option], grounded ?? (!resuming && other ? null : cant));
      for (const [code, el] of buttons) el.hidden = s.lacks(code);
      $('hud').style.setProperty('--under-menu', `${$('menu').offsetHeight + 10}px`); // the panels open below it, on one row or two
      if (!$('journal').hidden) fillJournal();
      if (!$('map-panel').hidden) fillMap();
      $('journal-button').classList.toggle('active', !$('journal').hidden);
      $('map-button').classList.toggle('active', !$('map-panel').hidden);
      if (!$('pack').hidden) fillPack();
      $('pack-button').classList.toggle('active', !$('pack').hidden);
      $('crouch-button').classList.toggle('active', s.crouching);
      if (!inventory.has('rifle')) $('rifle-button').hidden = true;
      $('rifle-button').classList.toggle('active', s.rifle !== 'away');
      $('rifle-button').classList.toggle('unavailable', !inventory.has('cartridges'));
      const left = inventory.count('cartridges');
      $('cartridges').hidden = s.rifle === 'away';
      $('cartridges').textContent = `${left} cartridge${left === 1 ? '' : 's'}${left && stats.wetPenalty >= WET_FROM ? ' · damp' : ''}${s.rifle === 'ready' ? ' · right-click to aim' : ''}`;

      const { tempF, weather } = expedition.conditions(s.x, s.y);
      $('counter-miles').textContent = `${s.milesCounted.toFixed(1)} mi`;
      $('compass-button').classList.toggle('active', !$('compass').hidden);
      $('clock').textContent = `${formatTime(stats.daysTraveled)} · ${getSeasonLabel(stats.daysTraveled)}`;
      $('sky').textContent = `${Math.round(tempF)}°F · ${weatherLabel(weather)} · next: ${weatherLabel(expedition.forecast(tempF))}`;
      $('place').textContent = s.flying ? 'Flying, survival paused' : option === 'set_down' ? 'Carrying the canoe' : '';
      // In a village: where you stand with its people, and how much of their tongue you follow.
      const among = s.among && [NATIONS[s.among].name, standing(relations.regard(s.among)).name, fluencyLabel(relations.fluency(s.among))];
      if (JSON.stringify(among) !== amongShown) {
        amongShown = JSON.stringify(among);
        $('among').hidden = !among;
        if (among) {
          const [nation, name, fluency] = among, div = (...parts: (string | Node)[]) => { const d = document.createElement('div'); d.append(...parts); return d; };
          $('among').replaceChildren(div(`${nation}: `, Object.assign(document.createElement('em'), { textContent: name })), div(fluency));
        }
      }

      // Edges redden as health fails and frost over as you freeze.
      const hurt = Math.max(0, 1 - stats.health / 40), cold = Math.max(0, 1 - stats.warmth / 40);
      $('edges').style.boxShadow = `inset 0 0 18vmin rgba(150,10,10,${hurt * 0.7}), inset 0 0 24vmin rgba(190,220,255,${cold * 0.65})`;
    },

    // Your stomach has begun a noise this long. When it ends, the hunger icon is brought up to date and named.
    stomachNoise(seconds: number) { noiseEndsIn = seconds; },

    toggleCompass() { $('compass').hidden = !$('compass').hidden; },
    // Whether something that needs the cursor is up.
    isPanelOpen: () => PANELS.some(p => !$(p).hidden),
    toggleJournal() { togglePanel('journal'); },
    isJournalOpen: () => !$('journal').hidden,
    // Opens the journal's next tab, or its first after the last.
    nextJournalTab() {
      const tabs = [...$('journal').querySelectorAll<HTMLButtonElement>('.tabs button')];
      tabs[(tabs.findIndex(t => t.classList.contains('active')) + 1) % tabs.length].click();
    },
    togglePack() { if (togglePanel('pack')) fillPack(); },
    toggleMap() {
      if (!togglePanel('map-panel')) return;
      map.centre();
      fillMap();
    },

    // Called every frame with the labels now in view.
    updateLabels(visible: Label[]) {
      for (const [id, el] of labels) if (!visible.some(l => l.id === id)) { el.remove(); labels.delete(id); }
      for (const l of visible) {
        let el = labels.get(l.id);
        if (!el) {
          el = document.createElement(l.editable ? 'button' : 'div');
          el.className = 'label';
          if (l.editable) { el.title = 'Delete'; el.addEventListener('click', () => controls.edit(l.id)); }
          $('labels').append(el);
          labels.set(l.id, el);
        }
        if (el.textContent !== l.text) el.textContent = l.text;
        el.style.transform = `translate(-50%, -100%) translate(${l.x}px, ${l.y}px)`;
      }
    },

    showDeath(onContinue: (() => void) | null, onRestart: () => void) {
      const { stats } = expedition;
      $('epitaph').textContent = `Day ${Math.floor(stats.daysTraveled) + 1} · ${stats.milesTraveled.toFixed(1)} miles traveled`;
      $('continue').hidden = !onContinue;
      $('continue').onclick = onContinue;
      $('restart').onclick = onRestart;
      $('death').hidden = false;
    },
  };
}
