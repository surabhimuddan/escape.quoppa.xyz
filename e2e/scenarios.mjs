import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, URL_, clickShape, hot, settle, solvePannimoonj, solveStudy, onPhone } from './lib.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'quoppa-'));
const home = async (page) => { await page.goto(URL_); await page.locator('button:text-is("Play"):not(:disabled)').waitFor(); };

/** Level Hub, every puzzle, scorecard. */
export async function playthrough({ page, shot, expect }) {
  await home(page); await shot('hub', 2200);
  expect((await page.title()) === 'Quoppa Escape Studio', 'the page has the right name');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByText('Look around').click(); await shot('study', 1200);
  expect((await page.getByTestId('nav-right').boundingBox()).width < 60, 'the turn arrow only covers what you can see');
  await page.getByRole('button', { name: 'Hint', exact: true }).click();
  await page.getByText('Show me the answer').click(); await shot('hint', 500);
  const paused = await page.getByTestId('timer').textContent();
  await page.waitForTimeout(1300);
  expect((await page.getByTestId('timer').textContent()) === paused, 'the timer pauses while a hint is open');
  await page.getByLabel('Close hint').click();
  await solveStudy(page, shot);
  expect((await page.getByTestId('victory').locator('xpath=..').textContent()).includes('3 of 3'), 'all three puzzles counted');
  const [card] = await Promise.all([page.waitForEvent('download'), page.getByText('Save card').click()]);
  expect(card.suggestedFilename() === 'clockmakers-study-scorecard.png', 'scorecard downloads');
  await card.saveAs(path.join(path.dirname(fileURLToPath(import.meta.url)), 'shots', 'scorecard.png'));
  await page.getByText('Play again').click();
  await page.getByText('Things you pick up are kept here').waitFor();
}

/** Draw a hotspot, export, reload, import, and click the new hotspot in play mode. */
export async function editRoundTrip({ page, shot, expect }) {
  await home(page);
  await page.getByText("See how it's built").click();
  const canvas = page.getByTestId('polygon-canvas');
  await canvas.waitFor(); await shot('editor', 900);
  const box = await canvas.boundingBox(), at = (x, y) => [box.x + (box.width * x) / 100, box.y + (box.height * y) / 100];
  await page.getByRole('button', { name: 'Draw', exact: true }).click();
  for (const [x, y] of [[56, 24], [62.5, 24], [62.5, 41]]) await page.mouse.click(...at(x, y), { delay: 20 });
  await page.mouse.move(...at(58, 40)); await shot('drawing', 150);
  await page.mouse.dblclick(...at(56, 41));
  await page.getByLabel('Label').waitFor();
  expect((await page.locator('[data-handle]').count()) === 4, 'four corners after a double-click finish');
  await page.getByLabel('Label').fill('Wall lamp');
  await page.getByLabel('Dialogue').fill('Still warm. He was here tonight.');
  const h = await page.locator('[data-handle="2"]').boundingBox();
  await page.mouse.move(h.x + 7, h.y + 7); await page.mouse.down(); await page.mouse.move(...at(63.5, 43), { steps: 6 }); await page.mouse.up();
  await shot('hotspot', 200);
  const moved = await page.$eval('[data-shape="hotspot"]', (el) => el.getAttribute('points'));
  expect(/63\.\d+,4[23]/.test(moved), `handle drag moved the corner (${moved})`);
  await page.getByLabel('Undo').click();
  expect((await page.$eval('[data-shape="hotspot"]', (el) => el.getAttribute('points'))) !== moved, 'undo restores the shape');
  await page.getByLabel('Redo').click();
  for (const t of ['Items', 'Puzzles', 'Room']) { await page.getByRole('tab', { name: t }).click(); if (t === 'Puzzles') await page.getByText('The bookshelf').click(); await shot(`tab-${t.toLowerCase()}`, 250); }
  await page.getByRole('tab', { name: 'Scene' }).click();
  await page.getByRole('button', { name: 'Writing desk mid', exact: false }).first().click(); await shot('layer', 200);
  expect((await page.getByTestId('issues').textContent()).includes('No problems'), 'room is valid');

  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByText('Export .zip').click()]);
  const dir = tmp(), zip = path.join(dir, dl.suggestedFilename());
  await dl.saveAs(zip);
  expect(dl.suggestedFilename().endsWith('-quoppa-escape-studio.zip'), 'the export carries the studio name');
  expect(fs.statSync(zip).size > 3_000_000, 'the zip contains the art and audio');
  await page.reload();
  await page.getByTestId('zip-input').setInputFiles(zip);
  await page.locator('[data-cart^="room-"][aria-pressed="true"]:not([aria-label$="your copy"])').waitFor();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByText('Look around').click();
  await hot(page, 'hotspot');
  expect((await page.getByTestId('dialogue').textContent()).includes('Still warm'), 'the new hotspot works after the round trip');
  await hot(page, 'ledger'); await page.getByText('Put it down').click(); await shot('reimported', 600);
  fs.rmSync(dir, { recursive: true });
}

/** Create a room from nothing: upload art, wire an item and a puzzle, play it to the end. */
export async function newRoom({ page, shot, expect }) {
  await home(page);
  await page.getByText('Create New Room').click();
  await page.getByTestId('polygon-canvas').waitFor();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC', 'base64');
  await page.locator('[data-upload="Add layer"]').setInputFiles({ name: 'Red box.png', mimeType: 'image/png', buffer: png });
  await page.getByLabel('Name').waitFor();
  expect((await page.getByLabel('Name').inputValue()) === 'Red box', 'uploaded layer is selected');
  await page.getByRole('slider', { name: 'Parallax' }).fill('30');
  await page.getByRole('tab', { name: 'Puzzles' }).click();
  await page.getByRole('button', { name: 'Keypad' }).click();
  await page.getByLabel('Code').fill('42');
  await page.getByRole('button', { name: 'Action', exact: true }).click();
  await page.getByLabel('Action', { exact: true }).selectOption('winGame');
  await page.getByRole('tab', { name: 'Scene' }).click();
  await page.locator('[data-shape="door"]').click();
  await page.locator('[data-rule="rule-1"]').getByLabel('Action', { exact: true }).nth(1).selectOption('openPuzzle');
  await shot('wired', 300);
  await page.getByRole('tab', { name: 'Play' }).click();
  await hot(page, 'door');
  await page.keyboard.type('42'); await page.keyboard.press('Enter');
  await page.getByTestId('victory').waitFor(); await shot('won', 1600);
  await page.getByText('All rooms').click();
  await page.locator('[data-cart^="room-"][aria-pressed="true"]').waitFor(); await shot('shelved', 900);
}

/** Edits survive a reload without exporting, the built-in room stays as it was, and saved rooms can be deleted. */
export async function autosave({ page, shot, expect }) {
  await home(page);
  const rooms = await page.locator('[data-cart]').count();
  await page.getByText("See how it's built").click();
  await page.getByTestId('polygon-canvas').waitFor();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC', 'base64');
  await page.locator('[data-upload="Add layer"]').setInputFiles({ name: 'Study room.png', mimeType: 'image/png', buffer: png });
  await page.getByRole('tab', { name: 'Room' }).click();
  await page.getByLabel('Title').fill('My Own Study');
  await page.getByTestId('save-state').getByText('Saved in this browser').waitFor(); await shot('saved', 100);
  await page.reload();
  const copy = page.getByRole('button', { name: 'My Own Study, your copy' });
  await copy.click(); await shot('shelf', 1300);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Study room mid' }).waitFor();
  expect(await page.$$eval('[data-layer]', (l) => l.length === 4 && l.every((i) => i.naturalWidth > 0)), 'the uploaded layer and the original art both survive');
  // Leaving straight after an edit must not lose it.
  await page.getByRole('tab', { name: 'Room' }).click();
  await page.getByLabel('Title').fill('Second Title');
  await page.getByLabel('Back to all rooms').click();
  await page.getByRole('heading', { name: 'Second Title' }).waitFor();
  await page.getByRole('button', { name: "The Clockmaker's Study", exact: true }).click();
  await page.getByRole('heading', { name: "The Clockmaker's Study" }).waitFor();
  await page.getByRole('button', { name: 'Second Title, your copy' }).click();
  await page.getByLabel('Delete room').first().click();
  await page.getByRole('dialog').getByText('Delete room').click();
  await page.getByRole('button', { name: 'Second Title, your copy' }).waitFor({ state: 'detached' });
  await page.reload(); await page.getByText('Create New Room').waitFor(); await page.waitForTimeout(500);
  expect((await page.locator('[data-cart]').count()) === rooms, 'the deleted room stays deleted');
}

/** A half-played room can be left, closed and picked up again, and is only thrown away on purpose. */
export async function progress({ page, shot, expect }) {
  await home(page);
  const play = page.getByRole('button', { name: 'Play', exact: true }), resume = page.getByRole('button', { name: 'Continue', exact: true });
  const back = () => page.getByLabel('Back to all rooms').click(), yes = () => page.getByRole('dialog').getByText('Start again', { exact: true }).click();
  await play.click(); await page.getByText('Look around').click();
  await page.getByTestId('nav-right').click(); await back(); await play.waitFor();
  expect(!(await resume.count()), 'only looking around is not worth saving');
  await play.click(); await page.getByText('Look around').click();
  let first;
  const findOne = async () => {
    await hot(page, 'bookshelf'); await page.waitForTimeout(500);
    first = await page.locator('[data-target]').first().getAttribute('data-target');
    await clickShape(page, `[data-target="${first}"]`); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  };
  await findOne();
  await page.getByTestId('nav-right').click(); await page.waitForTimeout(2600);
  const place = await page.locator('header p').nth(1).textContent(), time = await page.getByTestId('timer').textContent();
  // Closing the tab without leaving the room first must not lose anything.
  await page.reload(); await resume.waitFor(); await shot('hub', 1500);
  await page.getByRole('button', { name: 'The 11:52 to Evermere', exact: true }).click(); await play.waitFor();
  await page.getByRole('button', { name: "The Clockmaker's Study", exact: true }).click(); await resume.click();
  await page.getByTestId('timer').waitFor(); await shot('resumed', 900);
  expect(!(await page.getByText('Look around').count()), 'the story is not told twice');
  expect((await page.locator('header p').nth(1).textContent()) === place, `back where we were, in ${place}`);
  expect((await page.getByTestId('timer').textContent()) >= time, `the clock carries on from ${time}`);
  await page.getByTestId('nav-left').click(); await page.waitForTimeout(900); await hot(page, 'bookshelf'); await page.waitForTimeout(500);
  expect(!(await page.locator(`[data-target="${first}"]`).count()) && (await page.locator('li.line-through').count()) === 1, 'what was found stays found');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.getByLabel('Start again').click(); await shot('ask', 400); await page.getByRole('dialog').getByText('Cancel').click(); await page.waitForTimeout(400);
  await back(); await resume.click();
  await page.getByLabel('Start again').click(); await yes(); await page.waitForTimeout(400); await back(); await play.click();
  await page.getByText('Look around').click(); await findOne(); await back(); await resume.waitFor();
  await page.getByRole('button', { name: 'Start again', exact: true }).click(); await yes();
  await page.getByText('Look around').click(); await back(); await play.waitFor();
}

/** The Headmaster's Office: from its cartridge to the scorecard, reading all four hints on the way. */
export async function pannimoonj({ page, shot, expect }) {
  await home(page);
  await page.getByRole('button', { name: "The Headmaster's Office at Pannimoonj", exact: true }).click(); await shot('hub', 1600);
  await page.getByRole('button', { name: 'Play', exact: true }).click(); await shot('intro', 900);
  await page.getByText('Look around').click(); await shot('office', 1400);
  // Each hint must be the one for this moment, a nudge first and the answer second.
  const hint = async (answer) => {
    await page.getByRole('button', { name: 'Hint', exact: true }).click();
    await page.getByText('Show me the answer').waitFor();
    expect(!(await page.getByText(answer).count()), `the nudge keeps "${answer}" to itself`);
    await page.getByText('Show me the answer').click(); await page.getByText(answer).first().waitFor();
    await page.getByLabel('Close hint').click(); await page.waitForTimeout(400);
  };
  // Parallax: near layers must travel further than the wall behind them.
  const xs = () => page.$$eval('[data-layer]', (l) => l.map((i) => i.getBoundingClientRect().x));
  const { width, height } = page.viewportSize();
  await page.mouse.move(width * 0.1, height * 0.4); await page.waitForTimeout(900); const left = await xs();
  await page.mouse.move(width * 0.9, height * 0.4); await page.waitForTimeout(900); const right = await xs();
  const travel = left.map((x, i) => Math.abs(x - right[i]));
  expect(travel[0] > 4 && travel.at(-1) > travel[0] * 2, `layers move by depth (${travel.map((t) => t.toFixed(0))})`);
  await solvePannimoonj(page, shot, hint);
  expect((await page.getByTestId('victory').locator('xpath=..').textContent()).includes('4 of 4'), 'all four puzzles counted');
}

/** The packed room, dropped on the hub like any other download. */
export async function pannimoonjZip({ page, expect, shot }) {
  await home(page);
  await page.getByTestId('zip-input').setInputFiles('public/levels/pannimoonj-office.zip');
  await page.getByText('Look around').or(page.getByRole('button', { name: 'Play', exact: true })).first().waitFor(); await shot('opened', 1500);
  expect(!(await page.getByText('placeholder').count()), 'no placeholder art was needed');
}

/** The AI importer and its error messages, plus a bad file. */
export async function importers({ page, shot, expect }) {
  const room = {
    schemaVersion: 1, id: 'signal-box', title: 'The Signal Box', description: 'The last train is still waiting.', startView: 'box', flags: { got: false },
    items: [{ id: 'lamp-key', name: 'Lamp key', icon: 'assets/images/k.svg' }],
    views: [{ id: 'box', name: 'Signal box', layers: [{ id: 'bg', name: 'bg', depth: 'background', src: 'https://made.up/x.png' }], hotspots: [
      { id: 'key', label: 'Lamp key', polygon: [{ x: 20, y: 55 }, { x: 30, y: 55 }, { x: 30, y: 72 }, { x: 20, y: 72 }], visibleWhen: [{ type: 'flagEquals', flag: 'got', value: false }], rules: [{ id: 'r', then: [{ type: 'giveItem', itemId: 'lamp-key' }, { type: 'setFlag', flag: 'got', value: true }] }] },
      { id: 'door', label: 'Iron door', polygon: [{ x: 72, y: 30 }, { x: 86, y: 30 }, { x: 86, y: 79 }, { x: 72, y: 79 }], rules: [{ id: 'r', then: [{ type: 'winGame' }] }] }] }],
  };
  await home(page);
  await page.getByText('AI Level Architect').click();
  await page.getByLabel('Room idea').fill('A signal box');
  await page.getByText('Copy AI level prompt').click();
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  expect(prompt.includes('A signal box') && prompt.includes('JSON SCHEMA'), 'prompt and schema on the clipboard');
  await page.getByLabel('Level JSON').fill(JSON.stringify({ ...room, startView: 'nowhere' }));
  await page.getByText('Build this room').click();
  expect((await page.getByRole('alert').textContent()).includes('No view called "nowhere"'), 'schema errors are explained'); await shot('error', 300);
  await page.getByLabel('Level JSON').fill('Of course!\n```json\n' + JSON.stringify(room) + '\n```');
  await page.getByText('Build this room').click();
  await page.getByRole('heading', { name: 'The Signal Box' }).waitFor();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await hot(page, 'key'); await page.locator('[data-item="lamp-key"]').waitFor();
  expect(await page.$$eval('[data-layer]', (l) => l.every((i) => i.naturalWidth > 0)), 'placeholder art renders'); await shot('ai-room', 900);
  await page.getByLabel('Back to all rooms').click();
  await page.getByTestId('zip-input').setInputFiles({ name: 'broken.zip', mimeType: 'application/zip', buffer: Buffer.from('nope') });
  await page.getByText('not a readable .zip').waitFor();
}

/** Find clues, read them, leave and come back, then wire a clue up in the editor. */
export async function journal({ page, shot, expect }) {
  const poly = (x, y) => [{ x, y }, { x: x + 12, y }, { x: x + 12, y: y + 20 }, { x, y: y + 20 }];
  const spot = (id, label, x, then) => ({ id, label, polygon: poly(x, 40), rules: [{ id: 'r', then }] });
  const long = 'I was in the kitchen from the moment the lamps went out until somebody lit them again. '.repeat(6).trim();
  const room = {
    schemaVersion: 1, id: 'boat-house', title: 'The Boat House', startView: 'dock',
    views: [{ id: 'dock', name: 'Dock', layers: [{ id: 'bg', name: 'bg', depth: 'background', src: 'assets/images/dock.svg' }], hotspots: [
      spot('rope', 'Cut rope', 12, [{ type: 'addClue', clueId: 'rope' }]),
      spot('ferryman', 'Ferryman', 32, [{ type: 'showDialogue', speaker: 'Tobias Wren', text: 'Nobody crossed tonight.' }, { type: 'addClue', clueId: 'crossed', quiet: true }]),
      spot('cook', 'Kitchen hatch', 52, [{ type: 'addClue', clueId: 'kitchen' }]),
      { ...spot('boat', 'Rowing boat', 74, []), rules: [{ id: 'a', when: [{ type: 'clueFound', clueId: 'crossed' }], then: [{ type: 'winGame' }] }, { id: 'b', then: [{ type: 'showDialogue', text: 'Not yet.' }] }] }] }],
    journal: {
      people: [{ id: 'ferryman', name: 'Tobias Wren', role: 'The ferryman', portrait: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 9'%3E%3Crect width='9' height='9' fill='%23456'/%3E%3C/svg%3E", about: 'Has run the crossing for thirty years.' }, { id: 'cook', name: 'Mrs Alder', role: 'The cook', known: false }],
      clues: [{ id: 'rope', title: 'The rope was cut', text: 'A clean cut, not a fray.', personId: 'ferryman' }, { id: 'crossed', title: 'Nobody crossed', text: 'Nobody crossed tonight.', personId: 'ferryman', said: true }, { id: 'kitchen', title: 'Where the cook was', text: long, personId: 'cook', said: true }],
    },
  };
  await home(page);
  expect(!(await page.getByRole('button', { name: /^Journal/ }).count()), 'no journal on the home screen');
  await page.getByText('AI Level Architect').click();
  await page.getByLabel('Level JSON').fill(JSON.stringify(room)); await page.getByText('Build this room').click();
  await page.getByRole('heading', { name: 'The Boat House' }).waitFor();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  const open = page.getByRole('button', { name: /^Journal/ }), book = page.getByTestId('journal'), right = page.getByTestId('journal-page');
  const close = async () => { await page.keyboard.press('Escape'); await book.waitFor({ state: 'detached' }); };
  await open.click(); await right.getByText('The ferryman').waitFor(); await book.getByRole('tab', { name: 'Clues' }).click(); await page.getByText('Nothing yet.').waitFor(); await shot('empty', 500); await close();
  await hot(page, 'boat'); expect((await page.getByTestId('dialogue').textContent()).includes('Not yet'), 'the clue is needed first');
  await page.getByTestId('dialogue').click(); await page.getByTestId('dialogue').waitFor({ state: 'detached' });
  await hot(page, 'rope'); await page.getByText('Written in your journal').waitFor(); await shot('toast', 500);
  await page.getByText('Written in your journal').click(); await right.getByText('A clean cut').waitFor(); await shot('clue', 500); await close();
  expect(!(await page.getByTestId('journal-new').count()), 'a clue that has been read is not new');
  await hot(page, 'ferryman'); await page.getByTestId('dialogue').waitFor(); await page.waitForTimeout(400); await shot('speaker');
  expect((await page.getByTestId('dialogue').locator('img').count()) === 1, 'the face of the person speaking');
  expect(!(await page.getByText('Written in your journal').count()), 'a quiet clue is not announced');
  await page.getByTestId('journal-new').waitFor();
  await page.reload(); await page.getByRole('button', { name: 'The Boat House', exact: true }).click(); await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByTestId('journal-new').waitFor();
  await page.keyboard.press('j'); await book.waitFor();
  await book.getByRole('tab', { name: 'People' }).click();
  expect((await book.locator('[data-person]').count()) === 1, 'the cook is not known yet');
  await right.getByText('What they said').waitFor(); await right.getByText('What you know').waitFor(); await shot('person', 500);
  await right.getByText('“Nobody crossed tonight.”').click(); await right.getByText('Tobias Wren said this').waitFor(); await close();
  await hot(page, 'cook'); await page.keyboard.press('j'); await book.waitFor();
  await right.getByText('Mrs Alder said this').waitFor(); await shot('long', 500);
  await book.getByRole('tab', { name: 'People' }).click(); expect((await book.locator('[data-person]').count()) === 2, 'now the cook is known');
  const size = page.viewportSize(), b = await book.boundingBox();
  expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= size.width && b.y + b.height <= size.height, 'the journal fits the screen'); await close();

  await page.getByRole('tab', { name: 'Edit' }).click();
  await page.getByRole('tab', { name: 'Journal' }).click(); await shot('edit-list', 300);
  await page.getByRole('button', { name: 'Clue', exact: true }).click(); await page.getByLabel('Title').fill('Wet boots');
  await page.getByLabel('Kind').selectOption('said');
  expect((await page.getByTestId('issues').textContent()).includes('1 problem'), 'a quote needs a speaker');
  await page.getByLabel('Person').selectOption('cook'); expect((await page.getByTestId('issues').textContent()).includes('No problems'), 'the clue is valid'); await shot('edit-clue', 300);
  await page.getByRole('tab', { name: 'Scene' }).click(); await page.getByRole('button', { name: 'Cut rope' }).first().click();
  await page.getByLabel('Clue', { exact: true }).selectOption({ label: 'Wet boots' }); await shot('edit-rule', 300);
  await page.getByRole('tab', { name: 'Play' }).click();
  await hot(page, 'rope'); await page.getByText('Wet boots').waitFor();
  await page.waitForTimeout(600); await hot(page, 'boat'); await page.keyboard.press('j'); await book.waitFor();
  await page.getByTestId('victory').waitFor(); await book.waitFor({ state: 'detached', timeout: 2000 }); await shot('won', 900);
}

/** Mark doors on the plan, come back to it, and draw a plan in the editor. */
export async function houseMap({ page, shot, expect }) {
  const box = (x, y, w, h) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
  const view = (id, name, nav, hotspots) => ({ id, name, nav, layers: [{ id: 'bg', name: 'bg', depth: 'background', src: `assets/images/${id}.svg` }], hotspots });
  const door = (id, x) => ({ id, label: `Door ${id}`, polygon: box(x, 40, 12, 22), rules: [{ id: 'r', then: [{ type: 'markDoor', doorId: id }] }] });
  const room = {
    schemaVersion: 1, id: 'lodge', title: 'The Lodge', startView: 'hall',
    views: [view('hall', 'Hall', { right: 'tower' }, [door('front', 15), door('cellar', 35), { id: 'chest', label: 'Chest', polygon: box(60, 40, 12, 22), rules: [{ id: 'a', when: [{ type: 'doorsFound', count: 3 }], then: [{ type: 'winGame' }] }, { id: 'b', then: [{ type: 'showDialogue', text: 'Three doors first.' }] }] }]), view('tower', 'Tower room', { left: 'hall' }, [door('attic', 40)])],
    map: { title: 'Plan of the lodge', doorTotal: 4, travel: true, rooms: [{ id: 'hall', name: 'Hall', polygon: box(8, 12, 50, 76), viewIds: ['hall'] }, { id: 'tower', name: 'The old tower room', polygon: box(58, 12, 32, 40), viewIds: ['tower'] }], doors: [{ id: 'front', name: 'Front door', x: 33, y: 88 }, { id: 'cellar', name: 'Cellar door', x: 8, y: 40 }, { id: 'attic', name: 'Attic hatch', x: 74, y: 12 }] },
  };
  await home(page); await page.getByText('AI Level Architect').click();
  await page.getByLabel('Level JSON').fill(JSON.stringify(room)); await page.getByText('Build this room').click();
  await page.getByRole('heading', { name: 'The Lodge' }).waitFor(); await page.getByRole('button', { name: 'Play', exact: true }).click();
  const map = page.getByTestId('house-map'), count = page.getByTestId('door-count');
  const close = async () => { await page.keyboard.press('Escape'); await map.waitFor({ state: 'detached' }); };
  await page.getByRole('button', { name: 'Map', exact: true }).click(); await map.waitFor();
  expect((await count.textContent()).startsWith('0 of 4') && !(await map.locator('[data-door]').count()), 'no doors yet, out of the four people talk about'); await close();
  await hot(page, 'chest'); await page.getByText('Three doors first.').waitFor(); await page.getByTestId('dialogue').click(); await page.getByTestId('dialogue').waitFor({ state: 'detached' });
  await hot(page, 'front'); await page.getByText('Door 1: Front door').waitFor(); await shot('toast', 500);
  await page.getByText('Door 1: Front door').click(); await map.locator('[data-door="front"]').waitFor(); await close();
  await page.getByTestId('nav-right').click(); await page.waitForTimeout(900); await hot(page, 'attic');
  await page.reload(); await page.getByRole('button', { name: 'The Lodge', exact: true }).click(); await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByTestId('timer').waitFor(); await page.keyboard.press('m'); await map.waitFor();
  expect((await count.textContent()).startsWith('2 of 4') && (await map.locator('[data-door]').count()) === 2, 'both doors are still marked');
  expect((await map.locator('[data-here="true"]').getAttribute('data-room')) === 'tower', 'the plan knows where we are'); await shot('plan', 500);
  await map.getByLabel('Go to Hall').click(); await map.waitFor({ state: 'detached' }); await page.getByTestId('nav-right').waitFor(); await page.waitForTimeout(700); await page.keyboard.press('m'); await map.waitFor(); await map.getByLabel('Go to The old tower room').click(); await map.waitFor({ state: 'detached' }); await page.keyboard.press('m'); await map.waitFor(); await page.waitForTimeout(400);
  const size = page.viewportSize(), b = await map.boundingBox(); expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= size.width && b.y + b.height <= size.height, 'the plan fits the screen'); await close();
  const [tabs, tools] = [await page.getByRole('tablist', { name: 'Mode' }).boundingBox(), await page.getByTestId('timer').boundingBox()];
  expect(tabs.x + tabs.width < tools.x, 'the top bar does not overlap');

  await page.getByRole('tab', { name: 'Edit' }).click(); await page.getByRole('tab', { name: 'Map' }).click(); await shot('edit', 300);
  await page.getByRole('button', { name: 'Door', exact: true }).click(); await page.getByLabel('Name').fill('Garden door');
  const place = page.getByTestId('place-door'), p = await place.boundingBox(); await place.click({ position: { x: p.width * 0.9, y: p.height * 0.4 } });
  expect(Math.abs(Number(await page.getByLabel('Across').inputValue()) - 90) < 1, 'the door lands where it was clicked'); await shot('edit-door', 300);
  await page.getByRole('button', { name: 'Draw', exact: true }).click();
  const c = await page.getByTestId('plan').boundingBox(), at = (x, y) => [c.x + (c.width * x) / 100, c.y + (c.height * y) / 100];
  for (const [x, y] of [[60, 60], [88, 60], [88, 86]]) await page.mouse.click(...at(x, y), { delay: 20 });
  await page.mouse.dblclick(...at(60, 86)); await page.getByLabel('Name').fill('Garden'); await page.getByLabel('Tower room').check(); await shot('edit-room', 300);
  expect((await page.locator('[data-room]').count()) === 3 && (await page.getByTestId('issues').textContent()).includes('No problems'), 'a third room on a valid plan');
  await page.getByRole('tab', { name: 'Play' }).click(); await page.getByTestId('nav-left').click(); await page.waitForTimeout(900);
  await hot(page, 'cellar'); await page.getByText('3 of 4 found').waitFor(); await page.waitForTimeout(600); await hot(page, 'chest');
  await page.getByTestId('victory').waitFor(); await page.getByText('3 of 4', { exact: true }).waitFor(); await shot('won', 1200);
}

/** Eight guests, eight seats: place by click and by drag, leave half way, get it wrong, get it right, turn the chapter. Then a twelve-object search. */
export async function placing({ page, shot, expect }) {
  const box = (x, y, w, h) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
  const guests = ['Aunt Beatrix', 'Colonel Marsh', 'Delia', 'Mr Ferrow', 'Hattie', 'Ivor the elder', 'Mrs Oakes', 'Young Peter'];
  const things = ['Silver thimble', 'Opera glasses', 'Bent spoon', 'Paper boat', 'Glass marble', 'Tin whistle', 'Wax seal', 'Ivory comb', 'Copper bell', 'Loose button', 'Torn ticket', 'Dried rose'];
  const room = {
    schemaVersion: 1, id: 'supper', title: 'The Supper', startView: 'hall', chapters: [{ id: 'c1', title: 'Supper' }, { id: 'c2', title: 'After supper', text: 'The candles are out.' }],
    puzzles: [
      { id: 'seats', type: 'place', title: 'Who sat where', prompt: 'Put everyone in their seat at nine.', notes: guests.map((g, i) => `${g} sat in seat ${i + 1}, or so they all say.`), wrongText: 'From behind the wall comes a sharp knock, and somebody very patient says, "Look again."', pieces: [...guests.map((label, i) => ({ id: `g${i}`, label })), ...guests.map((label, i) => ({ id: `x${i}`, label: `${label}, who stayed at home` }))], places: guests.map((_, i) => ({ id: `s${i}`, label: `Seat ${i + 1}`, x: 14 + (i % 4) * 24, y: i < 4 ? 28 : 72, answer: `g${i}` })), onSolve: [{ type: 'startChapter', chapterId: 'c2' }] },
      { id: 'find', type: 'clutter', title: 'The table', image: 'assets/images/table.svg', targets: things.map((label, i) => ({ id: `t${i}`, label, polygon: box(4 + (i % 6) * 16, i < 6 ? 15 : 55, 10, 20) })), onSolve: [{ type: 'winGame' }] }],
    views: [{ id: 'hall', name: 'Hall', layers: [{ id: 'bg', name: 'bg', depth: 'background', src: 'assets/images/hall.svg' }], hotspots: [
      { id: 'table', label: 'Table', polygon: box(20, 40, 14, 22), rules: [{ id: 'r', then: [{ type: 'openPuzzle', puzzleId: 'seats' }] }] }, { id: 'chest', label: 'Chest', polygon: box(60, 40, 14, 22), rules: [{ id: 'r', then: [{ type: 'openPuzzle', puzzleId: 'find' }] }] }] }],
  };
  await home(page); await page.getByText('AI Level Architect').click();
  await page.getByLabel('Level JSON').fill(JSON.stringify(room)); await page.getByText('Build this room').click();
  await page.getByRole('heading', { name: 'The Supper' }).waitFor(); await page.getByRole('button', { name: 'Play', exact: true }).click();
  const puzzle = page.getByTestId('place-puzzle'), piece = (i) => page.locator(`[data-piece="g${i}"]`), seat = (i) => page.locator(`[data-place="s${i}"]`), check = page.getByRole('button', { name: 'Check' });
  const holds = (i) => seat(i).getAttribute('data-holds'), size = page.viewportSize();
  const fits = async (l, what) => { const b = await l.boundingBox(); expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= size.width && b.y + b.height <= size.height, `${what} fits the screen (${JSON.stringify(b)})`); };
  await hot(page, 'table'); await puzzle.waitFor(); await page.waitForTimeout(500); await fits(puzzle, 'the board'); await shot('empty');
  expect(await check.isDisabled(), 'nothing to check yet');
  await piece(0).click(); await seat(0).click(); await piece(1).click(); await seat(2).click(); await page.waitForTimeout(500);
  const drag = async (i, to) => { const a = await piece(i).boundingBox(), b = await seat(to).boundingBox(); await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(a.x + 30, a.y - 10, { steps: 4 }); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(450); };
  await drag(2, 1); expect((await holds(1)) === 'g2' && (await holds(2)) === 'g1' && (await holds(0)) === 'g0', 'clicking and dragging both place a piece');
  await page.keyboard.press('Escape'); await puzzle.waitFor({ state: 'detached' });
  await page.reload(); await page.getByRole('button', { name: 'The Supper', exact: true }).click(); await page.getByText(/Chapter 1, .* played so far/).waitFor(); await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await hot(page, 'table'); await puzzle.waitFor(); await page.waitForTimeout(500); expect((await holds(1)) === 'g2', 'the board is as we left it');
  for (let i = 3; i < 8; i++) { await piece(i).click(); await seat(i).click(); }
  await check.click(); await page.getByText('6 of 8 are right.').waitFor(); await page.waitForTimeout(500); await fits(puzzle, 'the board after a wrong check'); await shot('wrong');
  await drag(2, 2); expect((await holds(1)) === 'g1' && (await holds(2)) === 'g2', 'dropping on a taken seat swaps the two');
  await check.click(); await page.getByText('Everything fits.').waitFor();
  const card = page.getByTestId('chapter'); await card.getByText('After supper').waitFor(); await shot('chapter', 1700); await card.getByText('Go on').click(); await card.waitFor({ state: 'detached' });
  await hot(page, 'chest'); await page.waitForTimeout(500); await fits(page.getByRole('dialog'), 'a search with twelve objects'); await shot('twelve');

  await page.keyboard.press('Escape'); await page.waitForTimeout(400); await page.getByRole('tab', { name: 'Edit' }).click(); await page.getByRole('tab', { name: 'Puzzles' }).click();
  await page.getByRole('button', { name: 'Placing', exact: true }).click(); await page.getByLabel('Move place 1', { exact: true }).click();
  const b = await page.getByTestId('board').boundingBox(); await page.mouse.click(b.x + b.width * 0.5, b.y + b.height * 0.25);
  const moved = await page.locator('[data-edit-place="place-1"]').boundingBox(); expect(Math.abs(moved.x + moved.width / 2 - b.x - b.width * 0.5) < 6, 'the place moves to the click');
  await page.getByLabel('Belongs here').first().selectOption({ label: 'Piece 2' });
  expect((await page.getByLabel('Belongs here').nth(1).inputValue()) === 'piece-1' && (await page.getByTestId('issues').textContent()).includes('No problems'), 'answers swap and stay valid'); await shot('edit', 300);
  await page.getByRole('tab', { name: 'Play' }).click(); await hot(page, 'chest'); await page.waitForTimeout(500);
  for (let i = 0; i < 12; i++) await clickShape(page, `[data-target="t${i}"]`);
  await page.getByTestId('victory').waitFor();
}

/** A room that ends mid-story keeps the player's place. A finished one starts over. */
export async function toBeContinued({ page, shot, expect }) {
  const box = [{ x: 40, y: 40 }, { x: 56, y: 40 }, { x: 56, y: 64 }, { x: 40, y: 64 }];
  const room = (title, more) => ({
    schemaVersion: 1, id: title.toLowerCase(), title, startView: 'hall', chapters: [{ id: 'c1', title: 'One' }], victory: { title: 'The end, for now', toBeContinued: more },
    views: [{ id: 'hall', name: 'Hall', layers: [{ id: 'bg', name: 'bg', depth: 'background', src: 'assets/images/hall.svg' }], hotspots: [{ id: 'way-out', label: 'Way out', polygon: box, rules: [{ id: 'r', then: [{ type: 'setFlag', flag: 'left', value: true }, { type: 'winGame' }] }] }] }],
  });
  for (const [title, more] of [['Serial', true], ['Single', false]]) {
    await home(page); await page.getByText('AI Level Architect').click();
    await page.getByLabel('Level JSON').fill(JSON.stringify(room(title, more))); await page.getByText('Build this room').click();
    await page.getByRole('heading', { name: title, exact: true }).waitFor(); await page.getByRole('button', { name: 'Play', exact: true }).click();
    await hot(page, 'way-out'); await page.getByTestId('victory').waitFor(); await shot(title, 900);
    expect((await page.getByText('End of chapter 1').count()) === (more ? 1 : 0), `${title}: the card says where the story stopped`);
    await page.getByText('All rooms').click(); await page.getByRole('button', { name: title, exact: true }).click();
    await page.getByRole('button', { name: more ? 'Continue' : 'Play', exact: true }).waitFor();
    await page.reload(); await page.getByRole('button', { name: title, exact: true }).click(); await page.getByRole('button', { name: more ? 'Continue' : 'Play', exact: true }).waitFor();
  }
}
/** Wheels that move water, mirrors that turn light, a map that keeps a secret, and an ending that depends on a choice. */
export async function waterAndLight({ page, shot, expect }) {
  const box = (x) => [{ x, y: 40 }, { x: x + 14, y: 40 }, { x: x + 14, y: 64 }, { x, y: 64 }], rule = (when, ...then) => ({ id: `r${when.length}`, when, then });
  const set = (flag) => ({ type: 'setFlag', flag, value: true }), is = (flag) => ({ type: 'flagEquals', flag, value: true });
  const view = (id, name, hotspots) => ({ id, name, layers: [{ id: 'bg', name: 'bg', depth: 'background', src: `assets/images/${id}.svg` }], hotspots });
  const room = {
    schemaVersion: 1, id: 'water', title: 'Water and light', startView: 'hall',
    victory: { title: 'Out', endings: [{ id: 'kept', when: [is('kept')], title: 'You kept the lamp' }], report: { title: 'The whole story', pages: [{ id: 'one', heading: 'The water', text: 'Somebody shut the wheels.' }, { id: 'no', heading: 'Never', when: [is('never')], text: 'Not this time.' }, { id: 'two', heading: 'The lamp', when: [is('kept')], text: 'And you kept it.' }] } },
    map: { title: 'The plan', rooms: [{ id: 'a', name: 'Hall', polygon: box(20), viewIds: ['hall'] }, { id: 'b', name: 'Cellar', polygon: box(60), viewIds: ['cellar'], secret: true }] },
    puzzles: [
      { id: 'water', type: 'sluice', title: 'The wheels', start: 5, max: 5, goal: 4, gates: [{ id: 'out', label: 'Out', change: -3 }, { id: 'in', label: 'In', change: 2 }], onSolve: [set('dry')] },
      { id: 'light', type: 'mirrors', title: 'The mirrors', cols: 4, rows: 3, source: { col: 0, row: 0, dir: 'right' }, target: { col: 3, row: 2 }, mirrors: [{ id: 'one', col: 2, row: 0 }, { id: 'two', col: 2, row: 2 }], onSolve: [set('lit')] },
    ],
    views: [view('hall', 'Hall', [{ id: 'wheel', label: 'Wheel', polygon: box(43), rules: [rule([is('dry')], { type: 'navigateToView', viewId: 'cellar' }), rule([], { type: 'openPuzzle', puzzleId: 'water' })] }]),
      view('cellar', 'Cellar', [{ id: 'mirror', label: 'Mirror', polygon: box(43), rules: [rule([is('lit')], set('kept'), { type: 'winGame' }), rule([], { type: 'openPuzzle', puzzleId: 'light' })] }])],
  };
  const name = async (id) => { await page.getByRole('button', { name: /^Map/ }).click(); const t = await page.locator(`[data-room="${id}"] text`).textContent(); await shot(`map-${t === '?' ? 'secret' : 'known'}`, 500); await page.keyboard.press('Escape'); await page.getByTestId('house-map').waitFor({ state: 'detached' }); return t; };
  await home(page); await page.getByText('AI Level Architect').click();
  await page.getByLabel('Level JSON').fill(JSON.stringify(room)); await page.getByText('Build this room').click();
  await page.getByRole('heading', { name: 'Water and light', exact: true }).waitFor(); await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.waitForTimeout(1000); expect((await name('b')) === '?', 'a secret room has no name yet');
  await hot(page, 'wheel');
  const water = page.getByTestId('sluice-puzzle'), level = async (n) => { await page.waitForFunction((want) => document.querySelector('[data-testid="sluice-puzzle"]')?.dataset.level === want, String(n)); };
  await water.waitFor(); await page.locator('[data-gate="in"]').click(); await water.getByText('would overflow').waitFor(); await level(5);
  await page.locator('[data-gate="out"]').click(); await level(2); await shot('water', 700);
  await page.getByText('Put the water back').click(); await level(5);
  await page.locator('[data-gate="out"]').click(); await level(2); await page.locator('[data-gate="in"]').click(); await water.waitFor({ state: 'detached' });
  await hot(page, 'wheel'); await page.waitForTimeout(900); await hot(page, 'mirror');
  const light = page.getByTestId('mirrors-puzzle'); await light.waitFor(); await page.locator('[data-mirror="one"]').click(); await shot('light', 500); await page.locator('[data-mirror="two"]').click();
  await light.waitFor({ state: 'detached' }); expect((await name('b')) === 'Cellar', 'a secret room has its name once you have been in it');
  await hot(page, 'mirror'); await page.getByText('You kept the lamp').first().waitFor(); await shot('ending', 900);
  // The whole story waits behind a button, and only tells what happened this time.
  expect((await page.getByTestId('report').count()) === 0, 'nobody is made to read the story');
  await page.getByText('The whole story').click(); const report = page.getByTestId('report'); await report.getByText('Somebody shut the wheels.').waitFor(); await shot('report', 700);
  await report.getByText('1 of 2').waitFor(); await report.getByRole('button', { name: 'Next page' }).click(); await report.getByText('And you kept it.').waitFor();
  await report.getByRole('button', { name: 'Close the file' }).click(); await page.getByTestId('victory').waitFor();
  await page.getByText('The whole story').click(); await report.waitFor(); await page.keyboard.press('Escape'); await page.getByTestId('victory').waitFor();
}
/** The four puzzles played with the hands, the sign on a way out, and somebody who is suddenly there. */
export async function handsOn({ page, shot, expect }) {
  const box = (x, y = 40) => [{ x, y }, { x: x + 12, y }, { x: x + 12, y: y + 18 }, { x, y: y + 18 }], set = (flag) => ({ type: 'setFlag', flag, value: true }), is = (flag) => ({ type: 'flagEquals', flag, value: true });
  const art = 'assets/images/hall.svg', open = (id, x, y) => ({ id: `go-${id}`, label: id, polygon: box(x, y), rules: [{ id: 'r', then: [{ type: 'openPuzzle', puzzleId: id }] }] });
  const room = {
    schemaVersion: 1, id: 'hands', title: 'By hand', startView: 'hall', journal: { look: 'casefile', story: [{ id: 'one', text: 'Somebody was here.' }, { id: 'two', when: [is('told')], text: 'It was the cook.' }], clues: [{ id: 'c', title: 'Mud', text: 'On the floor.' }] },
    tasks: [{ id: 'all', text: 'Do all four.', viewIds: ['hall'], done: [is('turned'), is('rubbed'), is('tuned'), is('told')] }, { id: 'leave', text: 'Go through the arch.', viewIds: ['yard'], when: [is('told')], done: [is('out')] }],
    puzzles: [
      { id: 'turn', type: 'turn', title: 'Turned', image: art, cols: 2, rows: 2, crop: { x: 20, y: 5, w: 40 }, onSolve: [set('turned')] },
      { id: 'rub', type: 'rub', title: 'Rubbed', image: art, under: art, spots: [{ id: 'a', x: 30, y: 40, rx: 7, ry: 9, text: 'Gone.' }], onSolve: [set('rubbed'), { type: 'dread', seconds: 2 }] },
      { id: 'tune', type: 'tune', title: 'Tuned', knobs: [{ id: 'k', label: 'Speed', start: 10, answer: 60 }], lines: ['Hello'], onSolve: [set('tuned')] },
      { id: 'tell', type: 'tell', title: 'Told', steps: [{ id: 's1', text: 'Who?', choices: [{ text: 'Nobody', reply: 'There is mud.' }, { text: 'The cook', right: true }] }, { id: 's2', text: 'Why?', choices: [{ text: 'Hunger', right: true, reply: 'Yes.' }, { text: 'Spite' }] }], onSolve: [set('told'), { type: 'addClue', clueId: 'c' }] },
      { id: 'word', type: 'keypad', mode: 'alphanumeric', finish: 'voice', title: 'Say it', solution: 'MOON', onSolve: [set('said')] },
    ],
    views: [{ id: 'hall', name: 'Hall', nav: { right: 'yard' }, layers: [{ id: 'bg', name: 'bg', depth: 'background', src: art }], hotspots: [open('turn', 25), open('rub', 42), open('tune', 59), open('tell', 42, 66)] },
      { id: 'yard', name: 'Yard', layers: [{ id: 'bg', name: 'bg', depth: 'background', src: 'assets/images/yard.svg' }], hotspots: [{ id: 'arch', label: 'Arch', signpost: 'Way out', polygon: box(43), rules: [{ id: 'r', when: [is('said')], then: [{ type: 'winGame' }] }, { id: 'q', then: [{ type: 'openPuzzle', puzzleId: 'word' }] }] }] }],
  };
  await home(page); await page.getByText('AI Level Architect').click();
  await page.getByLabel('Level JSON').fill(JSON.stringify(room)); await page.getByText('Build this room').click();
  await page.getByRole('heading', { name: 'By hand', exact: true }).waitFor(); await page.getByRole('button', { name: 'Play', exact: true }).click(); await page.waitForTimeout(900);
  const gone = (id) => page.getByTestId(id).waitFor({ state: 'detached', timeout: 9000 });
  await hot(page, 'go-turn'); await page.getByTestId('turn-puzzle').waitFor(); await shot('turn', 600);
  expect(await page.locator('[data-piece="0"] img').evaluate((i) => i.naturalWidth > 0), 'there is a picture to turn, even in a room without art of its own');
  for (let i = 0; i < 4; i++) { const q = page.locator(`[data-piece="${i}"]`); for (let n = 0; n < 4 && (await q.getAttribute('data-right')) === 'false'; n++) await q.click(); expect((await q.getAttribute('data-right')) === 'true', 'every piece comes right'); }
  await gone('turn-puzzle');
  await hot(page, 'go-rub'); const rub = page.locator('[data-testid="rub-puzzle"] canvas'); await rub.waitFor(); await page.waitForTimeout(700); await settle(page, '[data-testid="rub-puzzle"]');
  const b = await rub.boundingBox(), at = (x, y) => page.mouse.move(b.x + (b.width * x) / 100, b.y + (b.height * y) / 100, { steps: 6 });
  await at(70, 70); await page.mouse.down(); await at(80, 80); expect((await page.getByTestId('rub-puzzle').innerText()).includes('0 of 1'), 'rubbing somewhere else does nothing');
  await page.mouse.up(); await at(22, 30); await page.mouse.down(); for (let y = 30; y <= 50 && !(await page.getByText('Gone.').count()); y += 5) { await at(38, y); await at(22, y + 2); } await page.mouse.up();
  await page.getByText('Gone.').waitFor(); await shot('rub', 300); await gone('rub-puzzle');
  await page.getByTestId('dread').waitFor(); await gone('dread');
  await hot(page, 'go-tune'); await page.getByTestId('tune-puzzle').waitFor(); await shot('tune', 500);
  const knob = page.locator('[data-knob="k"]'); await knob.focus(); for (let i = 0; i < 47; i++) await page.keyboard.press('ArrowRight');
  await page.getByText('Hello').waitFor(); await gone('tune-puzzle');
  await hot(page, 'go-tell'); await page.locator('[data-choice="0"]').click(); await page.getByText('There is mud.').waitFor(); expect(!(await page.getByTestId('tell-next').count()), 'a wrong answer goes nowhere');
  await page.locator('[data-choice="1"]').click(); await shot('tell', 600); await page.getByTestId('tell-next').click(); await page.locator('[data-choice="0"]').click(); await page.getByTestId('tell-next').click(); await gone('tell-puzzle');
  await page.keyboard.press('j'); await page.getByRole('tab', { name: 'So far' }).click(); expect((await page.locator('[data-story]').count()) === 2, 'the story so far has grown'); await shot('story', 500); await page.keyboard.press('Escape'); await gone('journal');
  expect(await page.getByTestId('nav-right').locator('.signpost').count(), 'the arrow to the next place is lit');
  await page.getByTestId('nav-right').click(); await page.getByText('Way out').waitFor(); await shot('sign', 900);
  await hot(page, 'arch'); await page.locator('.plate-voice').waitFor(); expect(!(await page.locator('.plate-voice .screw').count()), 'a word said aloud has no lock'); await page.keyboard.type('moon'); await shot('voice', 500); await page.keyboard.press('Enter'); await page.locator('.plate-voice').waitFor({ state: 'detached' });
  await hot(page, 'arch'); await page.getByTestId('victory').waitFor();
}
export { clickShape };

/** A link can point at one room. Anything it does not know shows the usual shelf. */
export async function roomLink({ page, shot, expect }) {
  const heading = async (q) => { await page.goto(new URL(q, URL_).href); await page.locator('[aria-pressed="true"]').waitFor(); await page.waitForTimeout(700); return (await page.locator('h1').first().innerText()).toLowerCase(); };
  const plain = await heading('/');
  expect(plain.includes('clockmaker'), 'the shelf starts with the first room');
  expect((await heading('/?room=house-of-forty-doors')).includes('forty doors'), 'a link picks its room');
  expect((await heading('/?room=last-voice-of-hollin-point&x=1')).length > 0, 'extra parts of a link do no harm');
  const about = () => page.evaluate(() => [document.title, ...[...document.querySelectorAll('link[rel=canonical]')].map((l) => l.href)].join(' '));
  await heading('/?room=house-of-forty-doors&from=blog');
  expect((await about()) === 'The House of Forty Doors | Quoppa Escape Studio https://escape.quoppa.xyz/room/house-of-forty-doors/', 'a room link names its room');
  expect(new URL(page.url()).pathname === '/room/house-of-forty-doors/', 'an old link moves to the room page');
  expect((await heading('/room/night-train/')).includes('evermere') && (await heading('/room/night-train')).includes('evermere'), 'a room page picks its room');
  await page.evaluate(() => { window.copied = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.copied.push(t); } } }); });
  await page.getByRole('button', { name: 'Copy link' }).click(); await page.getByText('Link copied').waitFor(); await shot('copied');
  expect((await page.evaluate(() => window.copied.join())) === new URL('/room/night-train/', URL_).href, 'the button copies the link to this room');
  await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error('blocked'); }; });
  await page.getByRole('button', { name: 'Copy link' }).click(); await page.getByText('Your browser blocked copying. The link is').waitFor();
  await heading('/room/nowhere/');
  expect((await about()) === 'Quoppa Escape Studio https://escape.quoppa.xyz/', 'a page for an unknown room is the home page');
  await heading('/?room=nowhere');
  expect((await about()) === 'Quoppa Escape Studio https://escape.quoppa.xyz/', 'an unknown room is just the home page');
  for (const q of ['/?room=nowhere', '/?room=', '/?room=..%2F..%2Fx', '/?room=%3Cb%3E']) expect((await heading(q)) === plain, `${q} shows the usual shelf`);
  await heading('/?room=house-of-forty-doors');
  await page.getByRole('button', { name: "The Clockmaker's Study", exact: true }).click();
  await page.waitForTimeout(700);
  expect((await page.locator('h1').first().innerText()).toLowerCase() === plain, 'another room can still be picked');
  expect(new URL(page.url()).pathname === '/room/clockmakers-study/', 'the address follows the room');
}

export async function clock({ page, expect }) {
  await page.goto(new URL('/room/clockmakers-study/', URL_).href);
  await page.getByRole('button', { name: 'Play', exact: true }).click(); await page.getByText('Look around').click();
  const passes = async () => { const read = () => page.evaluate(async () => (await import('/src/store/useGameStore.ts')).useGameStore.getState().elapsed); const from = await read(); await page.waitForTimeout(1500); return (await read()) - from; };
  expect((await passes()) > 1000, 'the clock runs in the room');
  await hot(page, 'bookshelf'); await page.locator('[data-target]').first().waitFor({ state: 'attached' });
  expect((await passes()) > 1000, 'the clock runs during a puzzle');
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Hint', exact: true }).click();
  expect((await passes()) === 0, 'the clock stops while a hint is open');
}

/** A room holding only the given puzzles, one hotspot each, built and started. */
async function tryOut(page, puzzles) {
  const art = 'assets/images/hall.svg';
  const hotspots = puzzles.map((p, i) => ({ id: `go-${p.id}`, label: p.id, polygon: [[0, 0], [12, 0], [12, 18], [0, 18]].map(([x, y]) => ({ x: 30 + i * 15 + x, y: 40 + y })), rules: [{ id: 'r', then: [{ type: 'openPuzzle', puzzleId: p.id }] }] }));
  const room = { schemaVersion: 1, id: 'try', title: 'Try out', startView: 'hall', puzzles: puzzles.map((p) => ({ title: p.id, ...(p.type === 'turn' && { image: art }), ...p })), views: [{ id: 'hall', name: 'Hall', layers: [{ id: 'bg', name: 'bg', depth: 'background', src: art }], hotspots }] };
  await home(page); await page.getByText('AI Level Architect').click();
  await page.getByLabel('Level JSON').fill(JSON.stringify(room)); await page.getByText('Build this room').click();
  await page.getByRole('button', { name: 'Play', exact: true }).click(); await page.waitForTimeout(900);
}

/** A room with one bell that says three short lines, built and started. */
async function ringBell(page) {
  const room = { schemaVersion: 1, id: 'try', title: 'Try out', startView: 'hall', views: [{ id: 'hall', name: 'Hall', layers: [{ id: 'bg', name: 'bg', depth: 'background', src: 'assets/images/hall.svg' }], hotspots: [{ id: 'bell', label: 'Bell', polygon: [[40, 40], [60, 40], [60, 60], [40, 60]].map(([x, y]) => ({ x, y })), rules: [{ id: 'r', then: ['One.', 'Two.', 'Three.'].map((text) => ({ type: 'showDialogue', text })) }] }] }] };
  await home(page); await page.getByText('AI Level Architect').click();
  await page.getByLabel('Level JSON').fill(JSON.stringify(room)); await page.getByText('Build this room').click();
  await page.getByRole('button', { name: 'Play', exact: true }).click(); await page.waitForTimeout(900);
  return (text) => page.getByTestId('dialogue').getByText(text);
}

/** Unless the player asks for something else, what people say waits for a click, a key or Escape. */
export async function captions({ page, shot, expect }) {
  const line = await ringBell(page);
  await hot(page, 'bell'); await line('One.').waitFor();
  await page.waitForTimeout(6000);
  expect(await line('One.').isVisible(), 'a short line is still there after six seconds'); await shot('waiting');
  await line('One.').click(); await line('Two.').waitFor(); await line('One.').waitFor({ state: 'detached' });
  await page.getByTestId('dialogue').focus(); await page.keyboard.press('Enter'); await line('Three.').waitFor(); await line('Two.').waitFor({ state: 'detached' });
  await page.keyboard.press('Escape'); await page.getByTestId('dialogue').waitFor({ state: 'detached' });
}

const setting = (page, name) => page.getByRole('dialog', { name: 'Settings' }).getByRole('switch', { name });
const isOn = async (page, name) => (await setting(page, name).getAttribute('aria-checked')) === 'true';
const closeSettings = async (page) => { await page.keyboard.press('Escape'); await page.getByRole('dialog', { name: 'Settings' }).waitFor({ state: 'detached' }); };

/** The switch for the moving home page, what it starts as, and that it is remembered. */
export async function movingHome({ page, problems, shot, expect }) {
  const name = 'Moving home page', gear = page.getByRole('button', { name: 'Settings', exact: true });
  // Where the scene and the cover are, twice over: the same numbers mean that nothing moves.
  const moves = async () => {
    await page.waitForTimeout(2200);
    const at = () => page.evaluate(() => [document.querySelector('[data-testid=stage]').parentElement, document.querySelector('.cart[aria-pressed=true] img')].map((e) => getComputedStyle(e).transform));
    const a = await at(); await page.waitForTimeout(900); const b = await at();
    expect((a[0] === b[0]) === (a[1] === b[1]), 'the scene and the cover move together or not at all');
    return a[0] !== b[0];
  };
  const letters = () => page.locator('h1 [aria-hidden]').count();
  await home(page); expect(await moves(), 'the home page moves to begin with'); expect(await letters() > 0, 'the title comes letter by letter');
  const box = await gear.boundingBox(); expect(box.x + box.width <= page.viewportSize().width - 16, 'the gear is clear of the edge');
  await gear.focus(); await page.keyboard.press('Enter'); await setting(page, name).waitFor(); expect(await isOn(page, name), 'the switch starts on'); await shot('open', 500);
  await setting(page, name).focus(); await page.keyboard.press('Space'); expect(!(await isOn(page, name)), 'the space bar turns it off');
  await closeSettings(page); expect(await gear.evaluate((e) => e === document.activeElement), 'the keyboard goes back to where it was');
  expect(!(await moves()), 'the home page is still'); expect(await letters() === 0, 'the title is simply there');
  if (!onPhone(page)) {
    const cart = page.locator('.cart').nth(1), b = await cart.boundingBox(); await page.mouse.move(b.x + 20, b.y + 30, { steps: 4 });
    expect((await cart.evaluate((e) => e.style.getPropertyValue('--ry'))) === '', 'cartridges do not lean');
  }
  await home(page); expect(!(await moves()), 'the choice is remembered'); await shot('still');

  // Somebody whose device asks for less motion starts with it off, and can still turn it on.
  await page.evaluate(() => localStorage.removeItem('quoppa-settings')); await page.emulateMedia({ reducedMotion: 'reduce' });
  await home(page); expect(!(await moves()), 'still for people who asked for less motion');
  await gear.click(); expect(!(await isOn(page, name)), 'the switch starts off for them'); await setting(page, name).click(); await closeSettings(page);
  expect(await moves(), 'it moves once they turn it on'); await home(page); expect(await moves(), 'and that is remembered too');
  // While developing, the animation library notes that the device asks for less motion. That is the point here.
  problems.splice(0, problems.length, ...problems.filter((p) => !p.includes('You have Reduced Motion enabled on your device')));
}

/** The switch for captions, changed in the middle of a room and remembered. */
export async function captionsLeave({ page, shot, expect }) {
  const name = 'Captions leave by themselves', line = await ringBell(page), phone = onPhone(page);
  const openSettings = async () => { if (phone) await page.getByLabel('More').tap(); const b = page.getByRole('button', { name: 'Settings', exact: true }); await (phone ? b.tap() : b.click()); await setting(page, name).waitFor(); };
  await hot(page, 'bell'); await line('One.').waitFor();
  await openSettings(); await shot('open', 500); expect(!(await isOn(page, name)), 'the switch starts off');
  const box = await setting(page, name).boundingBox(), { width, height } = page.viewportSize();
  expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height && box.height >= 44, 'the switch fits the screen and a finger');
  if (phone) await setting(page, name).tap(); else { await setting(page, name).focus(); await page.keyboard.press('Space'); }
  expect(await isOn(page, name), 'the switch is on');
  const clock = () => page.getByTestId('timer').textContent(), before = await clock();
  await page.waitForTimeout(4500); expect(await line('One.').count() === 1, 'nothing leaves while the settings are open'); expect(await clock() === before, 'the timer waits too');
  await closeSettings(page); if (!phone) await page.mouse.move(640, 100);
  await line('Two.').waitFor(); await page.waitForTimeout(2000);
  expect(await line('Two.').isVisible() && await line('Three.').count() === 0, 'the next line gets its own time');
  await line('Three.').waitFor(); await line('Two.').waitFor({ state: 'detached' }); await line('Three.').waitFor({ state: 'detached' });
  await home(page); await page.getByRole('button', { name: 'Settings', exact: true }).click(); expect(await isOn(page, name), 'the choice is remembered, and is the same on the home page');
}

/** Everything told or shown is kept in the journal: in order, once, with its place, and never before it has been seen. */
export async function logPages({ page, shot, expect }) {
  const spot = (id, x, then) => ({ id, label: id, polygon: [[x, 35], [x + 12, 35], [x + 12, 60], [x, 60]].map(([a, b]) => ({ x: a, y: b })), rules: [{ id: 'r', then }] });
  const say = (text, speaker) => ({ type: 'showDialogue', text, speaker }), layers = [{ id: 'bg', name: 'bg', depth: 'background', src: 'assets/images/hall.svg' }];
  const room = (title, more) => ({ schemaVersion: 1, id: 'try', title, startView: 'hall', items: [{ id: 'coin', name: 'Old coin', icon: 'assets/images/coin.svg' }],
    puzzles: [{ id: 'letter', type: 'note', title: 'The letter', pages: [{ heading: 'Monday', body: 'The first page.' }, { body: 'The second page.' }] }],
    views: [{ id: 'hall', name: 'Hall', nav: { right: 'cellar' }, layers, hotspots: [spot('ada', 25, [say('First thing.', 'Ada'), say('Second thing.', 'Ada'), say('Third thing.', 'Ada')]), spot('desk', 44, [{ type: 'openPuzzle', puzzleId: 'letter' }]), spot('floor', 63, [{ type: 'giveItem', itemId: 'coin' }, say('A coin.')])] },
      { id: 'cellar', name: 'Cellar', nav: { left: 'hall' }, layers, hotspots: [spot('damp', 44, [say('It is damp here.')])] }], ...more });
  const build = async (r) => { await home(page); await page.getByText('AI Level Architect').click(); await page.getByLabel('Level JSON').fill(JSON.stringify(r)); await page.getByText('Build this room').click(); await page.getByRole('heading', { name: r.title }).waitFor(); await page.getByRole('button', { name: 'Play', exact: true }).click(); await page.waitForTimeout(900); };
  const book = page.getByTestId('journal'), log = page.getByTestId('log'), entries = async () => (await log.locator('[data-seen]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
  const open = async () => { if (onPhone(page)) await page.getByRole('button', { name: /^Journal/ }).tap(); else await page.keyboard.press('j'); await book.waitFor(); };
  const close = async () => { await page.keyboard.press('Escape'); await book.waitFor({ state: 'detached' }); };
  const same = (a, b, msg) => expect(JSON.stringify(a) === JSON.stringify(b), `${msg} (${JSON.stringify(a)})`);

  await build(room('Plain room'));
  await open(); same(await book.getByRole('tab').allInnerTexts(), ['Log'], 'a room without clues has a log and nothing else'); await book.getByText('Nothing yet.').waitFor(); await close();
  await hot(page, 'ada'); await page.getByTestId('dialogue').getByText('First thing.').waitFor();
  await open(); same(await entries(), ['Ada: First thing.'], 'only the line that has been on show'); await close();
  await page.getByTestId('dialogue').click(); await page.getByTestId('dialogue').getByText('Second thing.').waitFor();
  // Walk away before the third line.
  await page.getByTestId('nav-right').click(); await page.waitForTimeout(700); await act(page, 'damp'); await page.getByText('It is damp here.').waitFor();
  await page.getByTestId('nav-left').click(); await page.waitForTimeout(700);
  await act(page, 'desk'); await page.getByText('The first page.').waitFor(); await page.waitForTimeout(600); await page.getByText('Put it down').click(); await page.getByText('Put it down').waitFor({ state: 'detached' });
  await act(page, 'floor'); await page.getByTestId('dialogue').getByText('A coin.').waitFor(); await act(page, 'ada'); await page.getByTestId('dialogue').getByText('First thing.').waitFor();
  const all = ['Ada: First thing.', 'Ada: Second thing.', 'It is damp here.', 'The letter Monday The first page.', 'A coin.', 'Picked up: Old coin'];
  await open(); same(await entries(), all, 'in order, each once, and nothing unseen'); await shot('notebook', 600);
  same(await log.locator('h3').allInnerTexts(), ['Hall', 'Cellar', 'Hall'], 'with the place each came from');
  await book.locator('[data-stretch-link="0"]').click(); expect((await book.locator('[data-stretch-link="0"]').getAttribute('aria-current')) === 'true', 'a place can be picked');
  const size = page.viewportSize(), b = await book.boundingBox(); expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= size.width && b.y + b.height <= size.height, 'the log fits the screen'); await close();
  await home(page); await page.getByRole('button', { name: 'Plain room', exact: true }).click(); await page.getByRole('button', { name: 'Continue', exact: true }).click(); await page.waitForTimeout(900);
  await open(); same(await entries(), all, 'saved with the progress'); await close();

  // A long log opens at the end, and a place in the list leads back to its start.
  const many = Array.from({ length: 14 }, (_, i) => say(`Line ${i + 1}. ${'The rain went on. '.repeat(5)}`.trim()));
  // The case file has the same page, and a line about a clue leads to the clue.
  const r = room('Case room', { journal: { look: 'casefile', clues: [{ id: 'mark', title: 'A mark', text: 'Scratched into the wood.' }] } }); r.views[0].hotspots[0].rules[0].then = [say('First thing.', 'Ada'), { type: 'addClue', clueId: 'mark' }];
  r.intro = 'You came in from the rain.';
  r.puzzles.push({ id: 'who', type: 'tell', title: 'Who was it?', steps: [{ id: 's1', text: 'Who was here?', choices: [{ text: 'Ada', right: true, reply: 'Yes. Her mark.' }, { text: 'Bo', right: false, reply: 'No. Bo was away.' }] }, { id: 's2', text: 'And who else?', choices: [{ text: 'Cy', right: true }, { text: 'Di', right: false }] }] });
  r.views[0].hotspots[1].rules[0].then = [{ type: 'openPuzzle', puzzleId: 'who' }]; r.views[1].hotspots[0].rules[0].then = many;
  await build(r); await page.getByRole('button', { name: 'Look around' }).click(); await page.waitForTimeout(500); await hot(page, 'ada'); await page.waitForTimeout(400); await open(); await book.getByRole('tab', { name: 'Log' }).click();
  same(await entries(), ['You came in from the rain.', 'Ada: First thing.', 'Written in your journal: A mark'], 'the case file keeps a log too'); await shot('casefile', 600);
  const inside = async (el, msg) => { const o = await book.boundingBox(), i = await el.boundingBox(); expect(i && i.y >= o.y - 1 && i.y + i.height <= o.y + o.height + 1, msg); };
  await inside(book.getByRole('tab').first(), 'opening the log leaves the cover where it is');
  await log.getByRole('button', { name: 'A mark' }).click(); await page.getByTestId('journal-page').getByText('Scratched into the wood.').waitFor(); await close();
  await act(page, 'desk'); await page.locator('[data-choice="1"]').click(); await page.getByText('No. Bo was away.').waitFor(); await page.locator('[data-choice="0"]').click(); await page.getByText('Yes. Her mark.').waitFor(); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  await page.getByTestId('nav-right').click(); await page.waitForTimeout(700); await act(page, 'damp');
  for (const m of many) await page.getByTestId('dialogue').filter({ hasText: m.text }).click();
  await open(); await book.getByRole('tab', { name: 'Log' }).click(); await page.waitForTimeout(500);
  same((await entries())[3], 'Who was here? Ada Yes. Her mark.', 'only what was worked out, without the wrong guess or the next question');
  await inside(log.locator('[data-seen]').last(), 'opens at the newest'); await inside(book.locator('[data-stretch-link]').last(), 'and so does the list'); await inside(book.getByRole('tab').first(), 'with the cover still in place'); await shot('long');
  same(await book.evaluate((b) => [b.scrollTop, b.scrollLeft]), [0, 0], 'nothing moves the cover');
  await book.locator('[data-stretch-link="0"]').click(); await page.waitForTimeout(200); await inside(log.locator('h3').first(), 'goes back to the start'); await close();
}

/** Tab stays in a puzzle after the focused button is disabled or removed. */
export async function trappedFocus({ page, expect }) {
  await tryOut(page, [
    { id: 'tell', type: 'tell', steps: [{ id: 's1', text: 'Who?', choices: [{ text: 'The cook', right: true }, { text: 'Nobody' }] }, { id: 's2', text: 'Why?', choices: [{ text: 'Hunger', right: true }, { text: 'Spite' }] }] },
    { id: 'turn', type: 'turn', cols: 2, rows: 2 },
  ]);
  const stays = async (after) => {
    for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key); expect(await page.evaluate(() => !!document.activeElement.closest('[role=dialog]')), `${key} stays in the puzzle after ${after}`);
    }
  };
  const open = async (id) => { await page.locator(`[data-hotspot="go-${id}"]`).focus(); await page.keyboard.press('Enter'); await page.getByTestId(`${id}-puzzle`).waitFor(); await page.waitForTimeout(500); };
  const press = async (selector) => { await page.locator(selector).focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(300); };
  // The last answer is a wrong one, so nothing in the puzzle comes after the button that is disabled.
  await open('tell'); await press('[data-choice="1"]'); await stays('a wrong answer');
  await press('[data-choice="0"]'); await press('[data-testid="tell-next"]'); await stays('the next question');
  await page.keyboard.press('Escape'); await page.getByTestId('tell-puzzle').waitFor({ state: 'detached' });
  await open('turn');
  const last = page.locator('[data-piece][data-right="false"]').last(), piece = `[data-piece="${await last.getAttribute('data-piece')}"]`;
  await page.locator(piece).focus();
  for (let n = 0; n < 4 && (await page.locator(piece).getAttribute('data-right')) === 'false'; n++) await page.keyboard.press('Enter');
  await stays('a piece comes right');
}

/** A finger drags a ring round, as a mouse does. */
export async function ringSwipe({ page, shot, expect }) {
  await tryOut(page, [{ id: 'turn', type: 'turn', cut: 'rings', rings: 3 }]);
  await hot(page, 'go-turn'); await page.getByTestId('turn-puzzle').waitFor(); await page.waitForTimeout(700);
  const ring = page.locator('[data-piece="0"]'), turned = () => ring.evaluate((e) => e.style.transform);
  const before = await turned(), b = await ring.boundingBox(), touch = await page.context().newCDPSession(page);
  // A quarter turn on the outer ring, starting at three o'clock.
  const send = (type, a) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: a === undefined ? [] : [{ x: b.x + b.width * (0.5 + 0.42 * Math.cos(a)), y: b.y + b.height * (0.5 + 0.42 * Math.sin(a)) }] });
  await send('touchStart', 0);
  for (let i = 1; i <= 12; i++) { await send('touchMove', (i * Math.PI) / 24); await page.waitForTimeout(30); }
  await send('touchEnd'); await page.waitForTimeout(900); await shot('turned');
  const degrees = (t) => Number(t.match(/rotate\((-?[\d.]+)deg\)/)?.[1] ?? 0), by = degrees(await turned()) - degrees(before);
  expect(Math.round(by) === 90, `the ring follows the finger a quarter turn (turned ${by})`);
}

/** The longest transcript can be scrolled to on a phone held sideways. */
export async function longTape({ page, shot, expect }) {
  await tryOut(page, [{ id: 'tune', type: 'tune', knobs: [{ id: 'k', label: 'Speed', start: 10, answer: 60 }], lines: Array.from({ length: 8 }, (_, i) => `Line ${i + 1} of what was said.`) }]);
  await hot(page, 'go-tune'); const panel = page.getByTestId('tune-puzzle'); await panel.waitFor(); await page.waitForTimeout(700);
  const box = await panel.boundingBox(), { width, height } = page.viewportSize();
  expect(box.y >= 0 && box.y + box.height <= height, `the panel fits the screen (${JSON.stringify(box)})`);
  const touch = await page.context().newCDPSession(page);
  const send = (type, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: width / 2, y }] });
  for (let swipe = 0; swipe < 2; swipe++) {
    await send('touchStart', height - 30);
    for (let i = 1; i <= 10; i++) { await send('touchMove', height - 30 - (i * (height - 60)) / 10); await page.waitForTimeout(30); }
    await send('touchEnd'); await page.waitForTimeout(700);
  }
  await shot('end', 500);
  const end = await panel.locator('[role=status] p').last().boundingBox();
  expect(end.y + end.height <= height, 'a swipe brings the last line into view');
}

/** The first room from start to finish by touch, then the controls that only phones have. */
export async function phone({ page, shot, expect }) {
  await home(page); await shot('hub', 1500);
  expect(!(await page.getByText('Create New Room').isVisible()), 'the editor is not offered on a phone');
  await page.getByRole('button', { name: 'Play', exact: true }).tap();
  await page.getByText('Look around').tap(); await page.getByText('Look around').waitFor({ state: 'detached' });
  const covered = await page.evaluate(() => {
    const s = document.querySelector('[data-testid=stage]').getBoundingClientRect();
    return [...document.querySelectorAll('header, [data-testid=dock]')].some((e) => { const r = e.getBoundingClientRect(); return r.right > s.left + 1 && r.left < s.right - 1 && r.bottom > s.top + 1 && r.top < s.bottom - 1; });
  });
  expect(!covered, 'the controls do not cover the scene');
  await page.getByLabel('More').tap(); await page.getByText('Use the torch').tap(); await shot('torch', 600);
  await page.getByLabel('More').tap(); await page.getByText('Put the torch away').tap();
  await hot(page, 'bookshelf'); await page.locator('[data-target="watch"]').waitFor(); await page.waitForTimeout(500);
  await page.$eval('[data-target="watch"]', (el) => { const f = el.closest('.aspect-video').parentElement, r = el.getBoundingClientRect(); f.scrollLeft += r.x + r.width / 2 - innerWidth / 2; });
  await settle(page, '[data-target="watch"]');
  const w = await page.locator('[data-target="watch"]').boundingBox();
  await page.touchscreen.tap(w.x + w.width / 2, w.y + w.height + 6);
  await page.locator('[data-target="watch"]').waitFor({ state: 'detached' });
  await page.getByLabel('Close', { exact: true }).tap();
  await page.getByLabel('More').tap(); await page.getByText('Start again').tap(); await page.getByRole('button', { name: 'Start again' }).last().tap(); await page.waitForTimeout(600);
  await solveStudy(page, shot);
}

/** Required interactions and the timer in The House of Forty Doors. */
export async function fortyDoors({ page, shot, expect }) {
  await page.addInitScript(() => {
    localStorage.setItem('quoppa-progress:/levels/house-of-forty-doors', JSON.stringify({
      v: 1, elapsed: 60_000,
      play: {
        viewId: 'stage', inventory: ['pocket-watch'],
        flags: {
          bag_open: true, heard_kasi: true, heard_alam: true, heard_mya: true, heard_somu: true,
          heard_muth: true, heard_nat: true, seats_done: true, foot_seen: true,
        },
      },
    }));
  });
  await page.goto(new URL('/room/house-of-forty-doors/', URL_).href);
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const bride = page.getByRole('button', { name: 'Valli, the bride', exact: true });
  await bride.click();
  await page.getByTestId('dialogue').getByText('Valli', { exact: true }).waitFor();
  await shot('valli', 400);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.getByTestId('dialogue').first().waitFor({ state: 'detached' });

  await hot(page, 'trays');
  const dialog = page.getByRole('dialog');
  const targets = dialog.locator('[data-target]');
  const count = await targets.count();
  expect(count === 12, 'the trays puzzle starts with twelve targets');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await shot('wedding-trays-keyboard', 400);
  for (let i = 0; i < count; i++) {
    const focused = dialog.locator('[data-target]:focus');
    expect(await focused.count() === 1, 'focus stays on an unfound object');
    expect(Boolean(await focused.getAttribute('aria-label')), 'the object has an accessible name');
    await page.keyboard.press(i % 2 === 0 ? 'Enter' : 'Space');
    await targets.first().waitFor({ state: i === count - 1 ? 'detached' : 'attached' });
    expect(await targets.count() === count - i - 1, 'keyboard activation collects exactly one object');
  }
  await dialog.waitFor({ state: 'detached' });

  await page.getByRole('button', { name: 'Go to Great hall', exact: true }).click();
  await page.getByRole('button', { name: 'Hint', exact: true }).click();
  await page.getByRole('button', { name: 'Show me the answer', exact: true }).click();
  await page.getByTestId('hint').getByText(/select the wall clock/).waitFor();
  await page.getByRole('button', { name: 'Hold Pocket watch', exact: true }).click();
  await shot('clock-hint', 400);
  await hot(page, 'clock');
  const clock = page.getByRole('dialog', { name: 'The hall clock' });
  await clock.getByRole('button', { name: '4', exact: true }).click();
  await clock.getByRole('button', { name: 'Enter', exact: true }).click();
  await clock.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Go to Wedding stage', exact: true }).click();
  await hot(page, 'passage');
  await page.getByRole('button', { name: 'Go on', exact: true }).click();

  await page.getByRole('button', { name: 'Hint', exact: true }).click();
  await hot(page, 'fuses');
  const fuses = page.getByRole('dialog', { name: 'The fuse box' });
  await fuses.waitFor();
  await page.getByTestId('hint').waitFor({ state: 'detached' });
  const timer = await page.getByTestId('timer').textContent();
  await page.waitForFunction((before) => document.querySelector('[data-testid="timer"]').textContent !== before, timer);
  expect(await fuses.isVisible(), 'the timer advances while the fuse box stays open');
  await shot('active-fuse-box', 400);
}

/** The welcome must be possible to close on a phone held sideways. */
export async function sideways({ page, shot }) {
  await page.goto(new URL('/room/house-of-forty-doors/', URL_).href);
  await page.getByRole('button', { name: 'Play', exact: true }).click(); await shot('intro', 900);
  await page.getByText('Look around').click();
  await page.getByText('Look around').waitFor({ state: 'detached' });
}

/** A room with sudden scares: the note before it starts, the lantern going out, the switch that turns scares off, and stones that sing. */
export async function scares({ page, shot, expect }) {
  const at = (viewId, flags, inventory) => page.evaluate(([viewId, flags, inventory]) => localStorage.setItem('quoppa-progress:/levels/temple-under-the-lake', JSON.stringify({ v: 1, play: { viewId, flags: Object.fromEntries(flags.map((f) => [f, true])), inventory, visited: ['gate', 'pillars'], chapter: 'nine-nine-nine', solved: [], journal: [] }, elapsed: 60, hintsUsed: {} })), [viewId, flags, inventory]);
  const room = new URL('/room/temple-under-the-lake/', URL_).href;
  // Leaving a room saves it, so go back to the hub before setting the place to start from.
  const enter = async (...place) => { await page.goto(room); await page.getByRole('button', { name: /^(Play|Continue)/ }).waitFor(); await at(...place); await page.goto(room); await page.getByRole('button', { name: /^Continue/ }).click(); await page.waitForTimeout(1200); };
  await page.goto(room); await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByLabel('Turn off sudden scares').waitFor(); await shot('note', 600);
  const seen = ['chapter_two', 'gate_open', 'count_done', 'silt_done', 'prints_done'];
  await enter('pillars', seen, ['mallet']);
  await page.getByLabel('Hold Wooden mallet', { exact: true }).click(); await hot(page, 'singing-stones');
  await page.getByTestId('tones-puzzle').waitFor(); await page.waitForTimeout(400);
  for (const p of ['p2', 'p1', 'p3', 'p5', 'p2', 'p4']) await page.locator(`[data-pillar="${p}"]`).click();
  await page.getByTestId('tones-puzzle').waitFor({ state: 'detached' });
  await act(page, 'stone-door'); await page.getByTestId('scare').waitFor(); await page.getByTestId('scare').waitFor({ state: 'detached' });
  await act(page, 'relight'); await shot('lit', 900);
  await enter('pillars', [...seen, 'stones_done', 'hall_open'], []);
  await page.getByLabel('Sudden scares').click(); await act(page, 'stone-door'); await page.getByTestId('scare').waitFor();
  expect(Number(await page.getByTestId('scare').evaluate((e) => getComputedStyle(e).opacity)) < 0.9, 'with scares off it darkens gently, not at once');
  await page.getByTestId('scare').waitFor({ state: 'detached' });
  await act(page, 'relight');
}
