// debug.html: choose from the game's URL parameters (debugParams.ts), and click
// the link they make to play. The page's own address keeps the same ones, so
// reloading or bookmarking it keeps what you chose.

import { GROUPS, PLACES, read, write, type Option, type Param, type Place } from './debugParams';

const link = document.querySelector<HTMLAnchorElement>('#link')!, warning = document.querySelector<HTMLElement>('#warning')!;
const form = document.querySelector<HTMLFormElement>('#form')!, copy = document.querySelector<HTMLButtonElement>('#copy')!;
const values = read(location.search || '?run');
const OTHER = 'other'; // a place that isn't listed, by its id

function make<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string | boolean> = {}, ...inside: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  Object.assign(el, props);
  el.append(...inside);
  return el;
}

function set(key: string, value: string | null) {
  if (value === null) values.delete(key); else values.set(key, value);
  show();
}

function show() {
  const query = write(values);
  link.href = link.textContent = new URL(query ? `./?${query}` : './', location.href.split('?')[0]).href;
  history.replaceState(null, '', `${location.pathname}?${query}`);
  warning.hidden = values.has('run');
  for (const row of form.querySelectorAll<HTMLElement>('[data-key]')) row.classList.toggle('set', values.has(row.dataset.key!));
}

function select(options: readonly Option[], blank: string, value: string, onPick: (value: string) => void) {
  const el = make('select', {}, make('option', { value: '', textContent: blank }), ...options.map(([v, label]) => make('option', { value: v, textContent: label })));
  el.value = value;
  if (el.selectedIndex < 0) { el.append(make('option', { value, textContent: value })); el.value = value; } // from a link typed by hand
  el.onchange = () => onPick(el.value);
  return el;
}

function row(p: Pick<Param, 'key' | 'label' | 'hint'>, control: HTMLElement) {
  const el = make('label', { className: 'row' }, make('span', { className: 'name' }, p.label, make('code', { textContent: p.key })), control);
  if (p.hint) el.append(make('small', { textContent: p.hint }));
  el.dataset.key = p.key;
  return el;
}

function control(p: Param): HTMLElement {
  const value = values.get(p.key);
  if (p.kind === 'flag') {
    const el = make('input', { type: 'checkbox', checked: value !== undefined });
    el.onchange = () => set(p.key, el.checked ? '' : null);
    return row(p, el);
  }
  if (p.kind === 'choice') return row(p, select(p.options!, p.blank ?? '', value ?? '', v => set(p.key, v || null)));
  if (p.kind === 'several') return several(p);
  if (p.kind === 'near') return near(p);
  const el = make('input', { type: p.kind, value: value ?? '', placeholder: p.blank ?? '' });
  if (p.kind === 'number') { el.step = 'any'; if (p.range) [el.min, el.max] = p.range.map(String); }
  el.oninput = () => set(p.key, el.value.trim() || null);
  return row(p, el);
}

function several(p: Param) {
  const chosen = new Set((values.get(p.key) ?? '').split(',').filter(Boolean));
  return make('div', {}, ...p.options!.map(([id, label]) => {
    const el = make('input', { type: 'checkbox', checked: chosen.has(id) });
    el.onchange = () => {
      if (el.checked) chosen.add(id); else chosen.delete(id);
      set(p.key, [...chosen].join(',') || null);
    };
    return make('label', { className: 'row' }, make('span', { className: 'name' }, label), el);
  }));
}

// The place, then whatever can be said about it.
function near(p: Param) {
  const box = make('div'), detail = make('div');
  const [first, ...rest] = (values.get(p.key) ?? '').split(':');
  const known = PLACES.find(place => place.value === first);
  const picker = make('select', {}, make('option', { value: '', textContent: 'Nothing in particular' }));
  for (const group of new Set(PLACES.map(place => place.group)))
    picker.append(make('optgroup', { label: group }, ...PLACES.filter(place => place.group === group).map(({ value, label }) => make('option', { value, textContent: label }))));
  picker.append(make('option', { value: OTHER, textContent: 'Something else, by its id' }));
  picker.value = known ? first : first && OTHER;

  const describe = (place: Place | undefined, more: string) => {
    detail.replaceChildren();
    const away = form.querySelector<HTMLInputElement>('[data-key=away] input');
    if (away) away.placeholder = place?.away ?? '';
    if (picker.value === OTHER) {
      const el = make('input', { type: 'text', value: more, placeholder: 'leg0_mark0' });
      el.oninput = () => set(p.key, el.value.trim() || null);
      detail.append(row({ key: p.key, label: 'Id', hint: 'A stop on the way.' }, el));
    } else if (place?.more) {
      const pick = (v: string) => set(p.key, v ? `${place.value}:${v}` : place.value);
      const { label, options, blank = '' } = place.more;
      let el: HTMLElement;
      if (options) el = select(options, blank, more, pick);
      else {
        const input = make('input', { type: 'number', step: 'any', min: '0', max: '1', value: more, placeholder: blank });
        input.oninput = () => pick(input.value);
        el = input;
      }
      detail.append(row({ key: p.key, label }, el));
    }
    if (place?.hint) detail.append(make('small', { textContent: place.hint }));
  };
  picker.onchange = () => {
    const place = PLACES.find(q => q.value === picker.value);
    describe(place, '');
    set(p.key, place?.value ?? null);
  };
  box.append(row(p, picker), detail);
  queueMicrotask(() => { describe(known, known ? rest.join(':') : values.get(p.key) ?? ''); show(); }); // once `away` is there too
  return box;
}

form.append(...GROUPS.map(g => make('fieldset', {}, make('legend', { textContent: g.title }), ...g.params.map(control))));
form.onsubmit = e => { e.preventDefault(); link.click(); }; // Enter in any box
copy.onclick = async () => {
  await navigator.clipboard.writeText(link.href);
  copy.textContent = 'Copied';
  setTimeout(() => { copy.textContent = 'Copy'; }, 1500);
};
document.querySelector<HTMLButtonElement>('#reset')!.onclick = () => { location.href = location.pathname; };
show();
