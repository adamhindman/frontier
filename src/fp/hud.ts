// First-person HUD: vitals, clock and weather, prompts and messages. Markup and
// styles live in first-person.html.

import { isDaylight, getMoraleLabel, getWarmthLabel, FOOD_CAPACITY_LBS, WATER_CAPACITY_GAL } from '../playerStats';
import { formatTime } from '../survival';
import { compassLabel, formatApproxLocationCompact, formatElapsedGameTime } from '../worldQueries';
import { getSeasonLabel, weatherLabel } from '../weather';
import type { Expedition } from './expedition';
import type { Journey } from './journey';

const $ = (id: string) => document.getElementById(id)!;
const MESSAGE_SECONDS = 4;

export interface HudState {
  x: number; y: number;
  headingDeg: number;
  milesCounted: number; // since the counter was last reset
  flying: boolean;
  // While surveying: the bearing taken, and what's under the crosshair.
  survey: { reading: string; target: string } | null;
}

// A name floating over a place in the world.
export interface Label { id: string; text: string; x: number; y: number; editable: boolean }

export interface HudControls {
  act(code: string): void; // same codes as the keyboard
  pause(): void;
  rename(placeId: string): void;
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

export function createHud(expedition: Expedition, journey: Journey, controls: HudControls) {
  const button = (key: string, id: string) => {
    const el = document.createElement('button');
    el.innerHTML = `<kbd>${key}</kbd><span></span>`;
    // Keep focus off the button, or Space would press it again.
    el.addEventListener('mousedown', e => e.preventDefault());
    el.addEventListener('click', () => controls.act(`Key${key}`));
    $('actions').append(el);
    const text = el.querySelector('span')!;
    return (label: string, refusal: string | null) => {
      const active = expedition.action?.id === id;
      text.textContent = active ? 'Stop' : label;
      el.classList.toggle('active', active);
      // Dimmed but still clickable: clicking explains why not.
      el.classList.toggle('unavailable', !active && refusal !== null);
      el.title = refusal ?? '';
    };
  };
  const forage = button('G', 'forage'), campfire = button('C', 'build_campfire');
  const rest = button('R', 'rest'), survey = button('V', 'survey');
  for (const [id, code] of [['journal-button', 'KeyQ'], ['compass-button', 'KeyN'], ['counter', 'KeyT'], ['lantern', 'KeyL'], ['name', 'KeyE']]) {
    $(id).addEventListener('mousedown', e => e.preventDefault());
    $(id).addEventListener('click', () => controls.act(code));
  }
  $('pause').addEventListener('click', controls.pause);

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
  const food = bar('Food'), water = bar('Water'), morale = bar('Morale');

  const messages: { el: HTMLElement; until: number }[] = [];
  let updatedAt = -1;
  const labels = new Map<string, HTMLElement>();

  function fillJournal(x: number, y: number) {
    const line = (title: string, detail: string) => {
      const el = document.createElement('div');
      el.append(Object.assign(document.createElement('strong'), { textContent: title }), Object.assign(document.createElement('span'), { textContent: detail }));
      return el;
    };
    const letter = journey.directions;
    $('letter').hidden = !letter;
    if (letter) $('letter').replaceChildren(...letter.map(t => Object.assign(document.createElement('p'), { textContent: t })));
    const goals = journey.activeQuests.map(q => line(q.title, letter ? '' : q.description));
    if (journey.capitalUnlocked && !journey.find('capital')) goals.push(line('Find the ancient capital', journey.lodestoneReading(x, y) ?? ''));
    if (!goals.length) goals.push(line('The capital is named', 'Your expedition is complete.'));
    $('goals').replaceChildren(...goals);
    $('clues').textContent = `${journey.namedRuins} of 4 ruins named`;
    $('places').replaceChildren(...journey.places.filter(p => p.known !== 'rumoured').map(p =>
      line(p.name, p.id === 'start' ? 'where you began' : letter ? p.biome.replace('_', ' ') : `${p.bearing} of camp · ${p.elevationFt.toLocaleString()} ft · ${p.biome.replace('_', ' ')}`)));
  }

  return {
    say(text: string) {
      const el = document.createElement('div');
      el.textContent = text;
      $('messages').append(el);
      messages.push({ el, until: performance.now() + MESSAGE_SECONDS * 1000 });
      if (messages.length > 4) messages.shift()!.el.remove();
    },

    update(now: number, s: HudState) {
      while (messages.length && messages[0].until < now) messages.shift()!.el.remove();

      const { stats, action } = expedition;
      const progress = $('action');
      progress.hidden = !action;
      if (action) {
        const finite = Number.isFinite(action.durationDays);
        progress.hidden = action.id === 'survey'; // the spyglass says it
        progress.querySelector('span')!.textContent = `${action.label}…`;
        (progress.querySelector('i') as HTMLElement).hidden = !finite;
        if (finite) progress.querySelector('b')!.style.width = `${100 * action.progressDays / action.durationDays}%`;
      }
      $('asleep').style.opacity = action?.id === 'rest' ? '1' : '0';

      $('spyglass').hidden = !s.survey;
      if (s.survey) {
        $('reading').textContent = s.survey.reading;
        $('target').textContent = s.survey.target;
      }

      $('compass-card').setAttribute('transform', `rotate(${-s.headingDeg})`);

      if (now - updatedAt < 150) return;
      updatedAt = now;
      health(stats.health / 100, `${Math.round(stats.health)}`);
      energy(stats.energy / 100, `${Math.round(stats.energy)}`);
      warmth(stats.warmth / 100, getWarmthLabel(stats.warmth) + (stats.wetPenalty > 0 ? ', wet' : ''));
      food(stats.food / FOOD_CAPACITY_LBS, `${stats.food.toFixed(1)} lb`);
      water(stats.water / WATER_CAPACITY_GAL, `${stats.water.toFixed(1)} gal`);
      morale(stats.morale / 100, getMoraleLabel(stats.morale));

      const grounded = s.flying ? 'Land first (F).' : null;
      forage(expedition.waterside(s.x, s.y) ? 'Fish' : 'Forage', grounded);
      campfire('Campfire', grounded ?? expedition.fireRefusal(s.x, s.y));
      rest(isDaylight(stats.daysTraveled) ? 'Rest 2 hours' : 'Sleep until dawn', grounded ?? expedition.restRefusal(s.x, s.y));

      survey('Survey', grounded ?? expedition.surveyRefusal());
      const ruin = s.flying ? null : journey.nameableAt(s.x, s.y);
      $('name').hidden = !ruin;
      if (ruin) $('name').querySelector('span')!.textContent = ruin.id === 'capital' ? 'Name the capital' : 'Name these ruins';
      $('lantern').hidden = stats.worklightLantern <= 0;
      $('lantern').classList.toggle('active', stats.worklightOn);
      if (!$('journal').hidden) fillJournal(s.x, s.y);

      const { tempF, weather } = expedition.conditions(s.x, s.y);
      $('counter-miles').textContent = `${s.milesCounted.toFixed(1)} mi`;
      $('compass-button').classList.toggle('active', !$('compass').hidden);
      // Only a survey tells you where you are.
      const from = !stats.hasSurveyed ? 'survey to find your position'
        : stats.lastSurveyMiles < 0.1 ? 'surveyed at camp'
        : `${formatApproxLocationCompact(stats.lastSurveyMiles, stats.lastSurveyBearingDeg)} of camp, ${formatElapsedGameTime(stats.daysTraveled - stats.lastSurveyDaysTraveled)}${stats.daysTraveled - stats.lastSurveyDaysTraveled > 0.5 / 24 ? ' ago' : ''}`;
      $('clock').textContent = `${formatTime(stats.daysTraveled)} · ${getSeasonLabel(stats.daysTraveled)}`;
      $('sky').textContent = `${Math.round(tempF)}°F · ${weatherLabel(weather)} · next: ${weatherLabel(expedition.forecast(tempF))}`;
      $('place').textContent = [
        // With directions to follow, finding your way is up to you.
        ...journey.directions ? [] : [`Facing ${compassLabel(s.headingDeg)}`, from], ...s.flying ? ['flying, survival paused'] : [],
      ].join(' · ');
      $('lodestone').textContent = journey.lodestoneReading(s.x, s.y) ?? '';

      // Edges redden as health fails and frost over as you freeze.
      const hurt = Math.max(0, 1 - stats.health / 40), cold = Math.max(0, 1 - stats.warmth / 40);
      $('edges').style.boxShadow = `inset 0 0 18vmin rgba(150,10,10,${hurt * 0.7}), inset 0 0 24vmin rgba(190,220,255,${cold * 0.65})`;
    },

    toggleCompass() { $('compass').hidden = !$('compass').hidden; },
    toggleJournal() { $('journal').hidden = !$('journal').hidden; },

    // Called every frame with the labels now in view.
    updateLabels(visible: Label[]) {
      for (const [id, el] of labels) if (!visible.some(l => l.id === id)) { el.remove(); labels.delete(id); }
      for (const l of visible) {
        let el = labels.get(l.id);
        if (!el) {
          el = document.createElement(l.editable ? 'button' : 'div');
          el.className = 'label';
          if (l.editable) { el.title = 'Rename'; el.addEventListener('click', () => controls.rename(l.id)); }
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
