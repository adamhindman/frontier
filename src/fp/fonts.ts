// The typefaces, bundled with the game (both under the Open Font License):
// Cinzel, after Roman inscriptions, for titles, and Alegreya, a book face, for
// everything else. index.html's styles name them.

import '@fontsource/cinzel/600.css';
import '@fontsource/alegreya/400.css';
import '@fontsource/alegreya/400-italic.css';
import '@fontsource/alegreya/500.css';
import '@fontsource/alegreya/700.css';

// The map is drawn on a canvas, which doesn't wait for fonts, and notices are
// measured as they appear: fetch them all at the start.
for (const font of ['600 16px Cinzel', '16px Alegreya', 'italic 16px Alegreya', '500 16px Alegreya', 'bold 16px Alegreya']) {
  document.fonts.load(font).catch(() => { /* the fallback serif will do */ });
}
