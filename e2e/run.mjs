// npm run test:e2e            every scenario at both sizes (needs the dev server, or set APP_URL)
// npm run test:e2e editRound  only matching scenarios
import { open, URL_ } from './lib.mjs';
import * as all from './scenarios.mjs';

const PLAN = [['fortyDoors', 1280, 800], ['scares', 1280, 720], ['playthrough', 1920, 1080], ['playthrough', 1280, 720], ['editRoundTrip', 1920, 1080], ['editRoundTrip', 1280, 720], ['newRoom', 1280, 720], ['autosave', 1920, 1080], ['autosave', 1280, 720], ['progress', 1280, 720], ['journal', 1920, 1080], ['journal', 1280, 720], ['houseMap', 1920, 1080], ['houseMap', 1280, 720], ['placing', 1920, 1080], ['placing', 1280, 720], ['toBeContinued', 1280, 720], ['waterAndLight', 1280, 720], ['waterAndLight', 390, 844], ['handsOn', 1280, 720], ['handsOn', 1920, 1080], ['captions', 1280, 720], ['captions', 390, 844], ['movingHome', 1280, 720], ['movingHome', 360, 740], ['captionsLeave', 1280, 720], ['captionsLeave', 390, 844], ['captionsLeave', 844, 390], ['logPages', 1280, 720], ['logPages', 390, 844], ['logPages', 844, 390], ['trappedFocus', 1280, 720], ['ringSwipe', 390, 844], ['ringSwipe', 844, 390], ['longTape', 640, 360], ['longTape', 844, 390], ['roomLink', 1280, 720], ['clock', 1280, 720], ['sideways', 844, 390], ['phone', 390, 844], ['phone', 844, 390], ['importers', 1280, 720], ['pannimoonj', 1920, 1080], ['pannimoonj', 1280, 720], ['pannimoonjZip', 1280, 720]];
await fetch(URL_).catch(() => { console.error(`Nothing is running at ${URL_}. Start it with: npm run dev -- --port 5199`); process.exit(1); });
const jobs = PLAN.filter(([n]) => n.includes(process.argv[2] ?? ''));
const results = [];
for (const [name, width, height] of jobs) {
  const label = `${name}-${height}`, t = Date.now(), ctx = await open(label, { width, height });
  ctx.page.on('dialog', (d) => void d.accept());
  let error = null;
  try { await all[name](ctx); } catch (e) { error = e.message.split('\n').slice(0, 6).join('\n'); await ctx.shot('fail').catch(() => {}); }
  const problems = [...new Set(ctx.problems)];
  await ctx.browser.close();
  const ok = !error && !problems.length;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}  ${((Date.now() - t) / 1000).toFixed(1)}s${error ? `\n      ${error}` : ''}${problems.length ? `\n      console: ${problems.slice(0, 5).join('\n      ')}` : ''}`);
  results.push(ok);
}
process.exit(results.every(Boolean) ? 0 : 1);
