// Dialogs over the game, for what can't go on without an answer: New game, and
// choosing what to make. Anything that just tells you something is a notice
// (hud.announce). One at a time; later ones wait their turn. Markup lives in
// index.html.

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// Something to pick from a list. share is how far along it is, 0 to 1. discard,
// if given, puts an × beside it, which works even if it's unavailable: its label,
// and what picking it resolves to.
export interface Choice { id: string; name: string; count: string; note: string; progress: string; cost: string; share: number; unavailable?: boolean; discard?: { id: string; label: string } }

export interface ModalOptions {
  title: string;
  text: string[];
  confirm?: string;
  // Asks for a name. random, if given, adds a button that suggests one.
  input?: { value: string; random?: () => string };
  // A Cancel button even without an input (there always is one with an input), and what it says.
  cancel?: boolean | string;
  // A second action, such as Delete; choosing it resolves to ALTERNATIVE.
  alternative?: string;
  // A list to pick from, in place of the confirm button. Picking one resolves to its id.
  choices?: Choice[];
}

/** What showModal resolves to when the alternative button is chosen. */
export const ALTERNATIVE = Symbol('alternative');

let queue: Promise<unknown> = Promise.resolve();
let pending = 0;
export const isModalOpen = () => pending > 0;

// Resolves to the entered name or the choice's id ('' without either), or null if cancelled.
export function showModal(options: Omit<ModalOptions, 'alternative'>): Promise<string | null> {
  return enqueue(options) as Promise<string | null>;
}

// The same, with a second action button; choosing it resolves to ALTERNATIVE.
export function showModalWithAlternative(options: ModalOptions & { alternative: string }) {
  return enqueue(options);
}

function enqueue(options: ModalOptions): Promise<string | null | typeof ALTERNATIVE> {
  pending++;
  const result = queue.then(() => present(options));
  queue = result.then(() => { pending--; });
  return result;
}

function choiceButton({ name, count, note, progress, cost, share, unavailable }: Choice): HTMLButtonElement {
  const el = document.createElement('button');
  el.className = 'choice';
  el.disabled = !!unavailable;
  el.append(...[['strong', name], ['em', count], ['span', note], ['small', progress], ['small', cost]].map(([tag, textContent]) =>
    Object.assign(document.createElement(tag), { textContent })));
  if (share > 0) {
    const bar = document.createElement('i'), fill = document.createElement('b');
    fill.style.width = `${share * 100}%`;
    bar.append(fill);
    el.append(bar);
  }
  return el;
}

function present({ title, text, confirm = 'Continue', input, cancel: cancellable, alternative, choices }: ModalOptions): Promise<string | null | typeof ALTERNATIVE> {
  return new Promise(resolve => {
    const root = $('modal'), field = $<HTMLInputElement>('modal-input');
    const ok = $<HTMLButtonElement>('modal-ok'), cancel = $('modal-cancel'), random = $('modal-random'), alt = $('modal-alt');
    const canCancel = !!input || !!cancellable;
    $('modal-title').textContent = title;
    $('modal-text').replaceChildren(...text.map(t => Object.assign(document.createElement('p'), { textContent: t })));
    ok.textContent = confirm;
    ok.hidden = !!choices;
    $('modal-field').hidden = !input;
    cancel.hidden = !canCancel;
    cancel.textContent = typeof cancellable === 'string' ? cancellable : 'Cancel';
    alt.hidden = !alternative;
    alt.textContent = alternative ?? '';
    random.hidden = !input?.random;
    field.value = input?.value ?? '';
    const listed = (choices ?? []).map(c => {
      const row = document.createElement('div'), el = choiceButton(c), { discard } = c;
      row.className = 'choice-row';
      el.onclick = () => close(c.id);
      row.append(el);
      if (discard) {
        const x = Object.assign(document.createElement('button'), { className: 'discard', textContent: '×', title: discard.label });
        x.setAttribute('aria-label', discard.label);
        x.onclick = () => close(discard.id);
        row.append(x);
      }
      return row;
    });
    $('modal-choices').hidden = !choices;
    $('modal-choices').replaceChildren(...listed);
    root.hidden = false;

    const close = (value: string | null | typeof ALTERNATIVE) => {
      root.hidden = true;
      removeEventListener('keydown', onKey, true);
      (document.activeElement as HTMLElement | null)?.blur();
      resolve(value);
    };
    const submit = () => {
      if (!input) close('');
      else if (field.value.trim()) close(field.value.trim());
      else field.focus();
    };
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation(); // the game must not see keys typed here
      if (e.key === 'Escape') close(canCancel ? null : '');
      if (e.key === 'Enter' && !choices) { e.preventDefault(); submit(); } // in a list, it presses the button in focus
    };
    ok.onclick = submit;
    cancel.onclick = () => close(null);
    alt.onclick = () => close(ALTERNATIVE);
    random.onclick = () => { field.value = input!.random!(); field.focus(); };
    // Wait a frame so the key that opened this doesn't land in it.
    requestAnimationFrame(() => {
      addEventListener('keydown', onKey, true);
      if (input) { field.focus(); field.select(); } else if (!choices) ok.focus();
    });
  });
}
