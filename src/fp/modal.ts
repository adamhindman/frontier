// Dialogs over the game, for what can't go on without an answer: only New game
// now. Anything that just tells you something is a notice (hud.announce). One
// at a time; later ones wait their turn. Markup lives in index.html.

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export interface ModalOptions {
  title: string;
  text: string[];
  confirm?: string;
  // Asks for a name. random, if given, adds a button that suggests one.
  input?: { value: string; random?: () => string };
  // A Cancel button even without an input (there always is one with an input).
  cancel?: boolean;
  // A second action, such as Delete; choosing it resolves to ALTERNATIVE.
  alternative?: string;
}

/** What showModal resolves to when the alternative button is chosen. */
export const ALTERNATIVE = Symbol('alternative');

let queue: Promise<unknown> = Promise.resolve();
let pending = 0;
export const isModalOpen = () => pending > 0;

// Resolves to the entered name ('' without an input), or null if cancelled.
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

function present({ title, text, confirm = 'Continue', input, cancel: cancellable, alternative }: ModalOptions): Promise<string | null | typeof ALTERNATIVE> {
  return new Promise(resolve => {
    const root = $('modal'), field = $<HTMLInputElement>('modal-input');
    const ok = $<HTMLButtonElement>('modal-ok'), cancel = $('modal-cancel'), random = $('modal-random'), alt = $('modal-alt');
    const canCancel = !!input || !!cancellable;
    $('modal-title').textContent = title;
    $('modal-text').replaceChildren(...text.map(t => Object.assign(document.createElement('p'), { textContent: t })));
    ok.textContent = confirm;
    $('modal-field').hidden = !input;
    cancel.hidden = !canCancel;
    alt.hidden = !alternative;
    alt.textContent = alternative ?? '';
    random.hidden = !input?.random;
    field.value = input?.value ?? '';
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
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
    };
    ok.onclick = submit;
    cancel.onclick = () => close(null);
    alt.onclick = () => close(ALTERNATIVE);
    random.onclick = () => { field.value = input!.random!(); field.focus(); };
    // Wait a frame so the key that opened this doesn't land in it.
    requestAnimationFrame(() => {
      addEventListener('keydown', onKey, true);
      if (input) { field.focus(); field.select(); } else ok.focus();
    });
  });
}
