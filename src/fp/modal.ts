// Dialogs over the game: story text, and naming places. One at a time; later
// ones wait their turn. Markup lives in first-person.html.

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export interface ModalOptions {
  title: string;
  text: string[];
  confirm?: string;
  // Asks for a name. random, if given, adds a button that suggests one.
  input?: { value: string; random?: () => string };
}

let queue: Promise<unknown> = Promise.resolve();
let pending = 0;
export const isModalOpen = () => pending > 0;

// Resolves to the entered name ('' without an input), or null if cancelled.
export function showModal(options: ModalOptions): Promise<string | null> {
  pending++;
  const result = queue.then(() => present(options));
  queue = result.then(() => { pending--; });
  return result;
}

function present({ title, text, confirm = 'Continue', input }: ModalOptions): Promise<string | null> {
  return new Promise(resolve => {
    const root = $('modal'), field = $<HTMLInputElement>('modal-input');
    const ok = $<HTMLButtonElement>('modal-ok'), cancel = $('modal-cancel'), random = $('modal-random');
    $('modal-title').textContent = title;
    $('modal-text').replaceChildren(...text.map(t => Object.assign(document.createElement('p'), { textContent: t })));
    ok.textContent = confirm;
    $('modal-field').hidden = cancel.hidden = !input;
    random.hidden = !input?.random;
    field.value = input?.value ?? '';
    root.hidden = false;

    const close = (value: string | null) => {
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
      if (e.key === 'Escape') close(input ? null : '');
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
    };
    ok.onclick = submit;
    cancel.onclick = () => close(null);
    random.onclick = () => { field.value = input!.random!(); field.focus(); };
    // Wait a frame so the key that opened this doesn't land in it.
    requestAnimationFrame(() => {
      addEventListener('keydown', onKey, true);
      if (input) { field.focus(); field.select(); } else ok.focus();
    });
  });
}
