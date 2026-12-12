// Screenshots of the first-person prototype, for checking visual changes.
// With `npm run dev -- --port 5199` running:
//   npm run shot -- <outDir> "name|yaw=180&hour=19" "walk|yaw=90|KeyW"
// Each shot is name|URL params|keys to hold for 5 s (optional, comma-separated).
import { chromium } from 'playwright';

const [outDir, ...shots] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('PAGE ERROR', e.stack));
page.on('console', m => { if (m.type() === 'error') console.log('console:', m.text(), m.location().url); });
for (const shot of shots) {
  const [name, query, keys = ''] = shot.split('|');
  await page.goto(`http://localhost:5199/frontier/first-person.html?seed=expedition-1&${query}`);
  await page.evaluate(() => { document.getElementById('start').hidden = true; });
  const held = keys.split(',').filter(Boolean);
  for (const k of held) await page.keyboard.down(k);
  if (held.length) await page.waitForTimeout(5000);
  for (const k of held) await page.keyboard.up(k);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${outDir}/${name}.png` });
  console.log(name, '—', (await page.textContent('#info')).replace(/\n/g, ' | '));
}
await browser.close();
