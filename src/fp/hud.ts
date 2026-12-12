// First-person HUD: vitals, clock and weather, prompts and messages. Markup and
// styles live in first-person.html.

import { isDaylight, getMoraleLabel, getWarmthLabel, FOOD_CAPACITY_LBS, WATER_CAPACITY_GAL, MILES_PER_TILE } from '../playerStats';
import { formatTime } from '../survival';
import { compassLabel } from '../worldQueries';
import { getSeasonLabel, weatherLabel } from '../weather';
import type { Expedition } from './expedition';

const $ = (id: string) => document.getElementById(id)!;
const MESSAGE_SECONDS = 4;

export interface HudState {
  x: number; y: number;
  startX: number; startY: number;
  headingDeg: number;
  flying: boolean;
}

export interface HudControls {
  act(code: string): void; // same codes as the keyboard
  pause(): void;
}

export function createHud(expedition: Expedition, controls: HudControls) {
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
  const forage = button('G', 'forage'), campfire = button('C', 'build_campfire'), rest = button('R', 'rest');
  $('pause').addEventListener('click', controls.pause);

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
        progress.querySelector('span')!.textContent = `${action.label}…`;
        (progress.querySelector('i') as HTMLElement).hidden = !finite;
        if (finite) progress.querySelector('b')!.style.width = `${100 * action.progressDays / action.durationDays}%`;
      }
      $('asleep').style.opacity = action?.id === 'rest' ? '1' : '0';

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

      const { tempF, weather } = expedition.conditions(s.x, s.y);
      const dx = s.x - s.startX, dy = s.y - s.startY, miles = Math.hypot(dx, dy) * MILES_PER_TILE;
      const from = miles < 0.1 ? 'at start' : `${miles.toFixed(1)} mi ${compassLabel(Math.atan2(dx, -dy) * 180 / Math.PI)} of start`;
      $('clock').textContent = `${formatTime(stats.daysTraveled)} · ${getSeasonLabel(stats.daysTraveled)}`;
      $('sky').textContent = `${Math.round(tempF)}°F · ${weatherLabel(weather)} · next: ${weatherLabel(expedition.forecast(tempF))}`;
      $('place').textContent = `Facing ${compassLabel(s.headingDeg)} · ${from}${s.flying ? ' · flying, survival paused' : ''}`;

      // Edges redden as health fails and frost over as you freeze.
      const hurt = Math.max(0, 1 - stats.health / 40), cold = Math.max(0, 1 - stats.warmth / 40);
      $('edges').style.boxShadow = `inset 0 0 18vmin rgba(150,10,10,${hurt * 0.7}), inset 0 0 24vmin rgba(190,220,255,${cold * 0.65})`;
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
