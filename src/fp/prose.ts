// The little markup in what you're told, in notices (hud.ts) and longer
// speeches (speech.ts): words between underscores are a people's tongue, in
// italics (tongues.ts `speak`), and a key between backticks is drawn as one.

export function prose(text: string): (string | HTMLElement)[] {
  return text.split(/(_[^_]*_|`[^`]*`)/).filter(Boolean).map(part => {
    const tag = /^_.*_$/s.test(part) ? 'em' : /^`.*`$/s.test(part) ? 'kbd' : null;
    return tag ? Object.assign(document.createElement(tag), { textContent: part.slice(1, -1) }) : part;
  });
}
