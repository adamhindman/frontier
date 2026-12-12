// First-person HUD: vitals, clock and weather, prompts and messages. Markup and
// styles live in first-person.html.

import { getMoraleLabel, getWarmthLabel, FOOD_CAPACITY_LBS, WATER_CAPACITY_GAL, MILES_PER_TILE } from '../playerStats';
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

export function createHud(expedition: Expedition) {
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
        progress.querySelector('span')!.textContent = `${action.label}… (move to stop)`;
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
