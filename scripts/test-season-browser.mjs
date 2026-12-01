import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { browserApp, advance } from './lib/browser.mjs';
import { createSeason, step, can, eventOptions, quiet } from '../app/js/season.js';
const content = JSON.parse(await readFile(new URL('../app/content/season.json', import.meta.url), 'utf8'));
const app = await browserApp('season');
const record = page => page.evaluate(async () => (await import('./js/seasonstore.js')).active());
async function waitRecord(page, ready) {
 for (let n = 0; n < 200; n++) {
  const r = await record(page);
  if (ready(r)) return r;
  await page.waitForTimeout(25);
 }
 assert.fail('Saved record did not reach the expected state');
}
async function clickSaved(page, locator) {
 const before = (await record(page)).rev;
 await locator.click();
 await waitRecord(page, r => r.rev > before);
}
const choose = { pot: 'buy', neema: 'yes', notebook: 'start', office: 'trial', officeResult: 'flask', neighbours: 'yes', payment: 'pay', school: 'small', schoolCounter: 'full', kiosk: 'yes', helper: 'train', away: 'cover', flour: 'price' };
try {
 for (const lang of ['en', 'sw']) {
  const ctx = await app.browser.newContext({ viewport: { width: 320, height: 740 }, reducedMotion: 'reduce', acceptDownloads: true });
  await ctx.addInitScript(() => {
   const random = crypto.getRandomValues.bind(crypto);
   // This season covers the opening explanation and a repeated topic that asks first.
   crypto.getRandomValues = array => array instanceof Uint32Array && array.length === 1 ? (array.fill(1)) : random(array);
   if (!localStorage.getItem('earlier-test')) {
    localStorage.setItem('business-simulator:asha-intro:v3', 'old-record-exact-bytes');
    localStorage.setItem('earlier-test', '1');
   }
  });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(app.url); await page.locator('[data-action=run]').waitFor();
  await page.locator('#guide[open]').waitFor();
  const beforeGuide = await record(page);
  if (lang === 'sw') await page.locator('#guide-lang').click();
  assert.equal(await page.locator('#guide-title').textContent(), content.ui['guide.title'][lang]);
  await page.screenshot({ path: `/tmp/MV-BS-SEASON-controls-${lang}.png`, fullPage: true });
  await page.locator('#guide-close').click();
  await page.reload(); await page.locator('[data-action=run]').waitFor();
  assert.equal(await page.locator('#guide[open]').count(), 0, 'Dismissal survives an immediate reload');
  await page.locator('#guide-open').click();
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'guide-open');
  assert.deepEqual(await record(page), beforeGuide, 'Controls help does not alter the learner record');
  await page.waitForFunction(() => document.querySelector('#offline').textContent.startsWith('Ready') || document.querySelector('#offline').textContent.startsWith('Tayari'));
  await page.screenshot({ path: `/tmp/MV-BS-SEASON-opening-${lang}.png`, fullPage: true });
  const runBox = await page.locator('[data-action=run]').boundingBox(); assert(runBox.y + runBox.height <= 740, `First action must fit on the small screen: ${JSON.stringify(runBox)}`);
  const enlarged = await page.addStyleTag({ content: 'html { font-size: 34px !important; }' });
  await page.locator('#guide-open').click();
  assert(await page.evaluate(() => document.querySelector('#guide').scrollWidth <= document.querySelector('#guide').clientWidth), 'Controls guide fits at 200% text');
  await page.locator('#guide-close').click();
  await page.locator('[data-spot=collect]').click();
  assert(await page.locator('#sheet[open]').count() === 1 && await page.locator('#sheet-close').isVisible(), 'Large-text panels open with a reachable close');
  assert(await page.evaluate(() => document.querySelector('#sheet').scrollWidth <= document.querySelector('#sheet').clientWidth), 'Panel sheet fits at 200% text');
  await page.locator('#sheet-close').click();
  await enlarged.evaluate(el => el.remove()); await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: `/tmp/MV-BS-SEASON-opening-${lang}.png`, fullPage: true });
  await ctx.setOffline(true); await page.reload(); await page.locator('[data-action=run]').waitFor();
  assert.equal(await page.locator('#guide[open]').count(), 0, 'Dismissed controls guide stays dismissed offline');
  await page.locator('#guide-open').click(); await page.locator('#guide-close').click();
  // The two daily decisions are usable without opening any settings.
  assert(await page.locator('[data-field=trays]').isVisible());
  assert(await page.locator('[data-field=price]').first().isVisible());
  assert.equal(await page.locator('[data-action=runUntil]').count(), 0);
  await page.locator('[data-spot=buy]').click();
  await clickSaved(page, page.locator('#sheet [data-field=buyWeeks][value="2"]'));
  assert.equal(await page.locator('#sheet[open]').count(), 1, 'The panel stays open while its plan changes');
  assert.equal(await page.locator('#sheet [data-field=buyWeeks][value="2"]').isChecked(), true);
  await clickSaved(page, page.locator('#sheet [data-field=buyWeeks][value="1"]'));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.activeElement.dataset.spot === 'buy'); // Closing a panel returns to its stall part.
  await clickSaved(page, page.locator('[data-action=more][data-for=trays]'));
  let screens = 0, whyChecked = false;
  while ((await record(page)).state.week <= 24) {
   const s = (await record(page)).state;
   if (s.phase === 'event') {
    const preferred = page.locator(`[data-action=answer][data-option="${choose[s.pending]}"]:not(:disabled)`);
    await clickSaved(page, await preferred.count() ? preferred : page.locator('[data-action=answer]:not(:disabled)').last());
    if (['pot', 'payment', 'helper'].includes(s.pending)) {
     const saved = await record(page), feedback = await page.locator('.outcome').innerText();
     await page.reload(); await page.locator('.outcome').waitFor();
     assert.equal(await page.locator('.outcome').innerText(), feedback, 'Decision feedback survives offline reload');
     assert.deepEqual(await record(page), saved, 'Restoring feedback never commits a second action');
    }
    if (s.pending === 'notebook') {
     await page.locator('[data-spot=collect]').click();
     await clickSaved(page, page.locator('#sheet [data-action=chase][data-who=neema]'));
     await page.locator('#sheet-close').click();
     const saved = await record(page), feedback = await page.locator('#main [role=status]').innerText();
     await page.locator('#lang').click();
     assert.notEqual(await page.locator('#main [role=status]').innerText(), feedback, 'Collection feedback translates immediately');
     await page.locator('#lang').click(); await page.reload(); await page.locator('#main [role=status]').waitFor();
     assert.equal(await page.locator('#main [role=status]').innerText(), feedback);
     assert.deepEqual(await record(page), saved);
    }
   } else if (s.phase === 'review') {
    await clickSaved(page, page.locator('[data-action=goal][data-goal=away]'));
    await clickSaved(page, page.locator('[data-action=review]'));
   } else {
    if (s.week === 3) {
     // Delay save completion: one trade click must wait for the typed plan, not vanish.
     await page.evaluate(() => {
      const d = Object.getOwnPropertyDescriptor(IDBTransaction.prototype, 'oncomplete');
      window.restoreSaveTiming = () => Object.defineProperty(IDBTransaction.prototype, 'oncomplete', d);
      Object.defineProperty(IDBTransaction.prototype, 'oncomplete', { ...d, set(fn) { d.set.call(this, this.mode === 'readwrite' ? e => setTimeout(() => fn.call(this, e), 100) : fn); } });
     });
     await page.locator('[data-field=trays]').fill('8');
    }
    await clickSaved(page, page.locator('[data-action=run]'));
    await waitRecord(page, r => r.state.week === s.week + 1);
    if (s.week === 3) {
     await page.evaluate(() => window.restoreSaveTiming());
     const typed = await record(page);
     assert.equal(typed.state.history.at(-1).planned, 8, `Trade uses the typed plan: ${JSON.stringify(typed.log.slice(-5).map(x => x.action))}`);
    }
    const last = (await record(page)).state.history.at(-1);
    const cashReceipt = await page.locator('#main .receipt dd').last().innerText();
    assert(cashReceipt.includes(content.ui['receipt.cash'][lang].split('{')[0]), 'Cash receipt explains opening cash and movements');
    if (s.week === 1) assert(await page.locator('#main .why .chain li').count() >= 3, 'The first bottleneck is explained without a question');
    const ask = page.locator('#main [data-action=why]');
    if (!whyChecked && await ask.count()) {
     whyChecked = true;
     await clickSaved(page, ask.last());
     assert.equal((await record(page)).log.at(-1).action.type, 'why');
     await page.reload(); await page.locator('#main .why .chain').first().waitFor(); // The pick and reasons survive reload.
    }
    const beforeNext = await record(page);
    await page.locator('[data-action=next-step]').click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'next-step');
    assert.deepEqual(await record(page), beforeNext, 'Next points to the decision without making it');
    await page.getByRole('heading', { name: content.ui.result[lang].replace('{n}', last.week), exact: true, includeHidden: true }).waitFor({ state: 'attached' });
    const visibleNotes = await page.locator('[data-testid=result] > .notes').textContent();
    for (const id of last.notes) assert(visibleNotes.includes(content.ui[`note.${id}`][lang].split('{')[0]), `Show ${id} without opening more results`);
    for (const id of last.late) assert(visibleNotes.includes(content.ui['note.late'][lang].replace('{who}', content.ui[`who.${id}`][lang])), `Late payment is visible: ${lang} week ${last.week}, ${visibleNotes}`);
    if (s.week === 1 || s.week === 17 || s.week === 18) {
     const saved = await record(page);
     await page.reload(); await page.locator('[data-testid=result]').waitFor();
     assert.deepEqual(await record(page), saved, 'Reload never repeats a transaction');
     await page.screenshot({ path: `/tmp/MV-BS-SEASON-week${s.week}-${lang}.png`, fullPage: true });
    }
   }
   assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Horizontal overflow ${lang} week ${s.week}`);
   assert(!/\{\w+\}/.test(await page.locator('#main').innerText()), `Unfilled placeholder ${s.week}`);
   assert(++screens < 100);
  }
  assert(whyChecked, 'A later topic asks before explaining');
  await page.locator('[data-testid=review]').waitFor();
  const beforeHistory = await record(page);
  await page.locator('#history-open').click(); await page.locator('#history[open]').waitFor();
  assert.equal(await page.locator('#history-week').inputValue(), '24');
  assert.equal(await page.locator('.history-chart polyline').count(), 3, 'Cash, sales and profit remain distinct');
  await page.locator('#history-week').selectOption('1');
  assert(await page.locator('[data-action=history-prev]').isDisabled());
  assert.equal(await page.locator('#history [data-testid=result] h2').textContent(), content.ui.result[lang].replace('{n}', 1));
  await page.locator('.history-decisions summary').click();
  assert((await page.locator('.history-decisions').innerText()).includes(content.ui.trays[lang]), 'Past plan changes remain inspectable');
  await page.locator('[data-action=history-next]').click();
  assert.equal(await page.locator('#history-week').inputValue(), '2');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.action), 'history-next', 'History preserves keyboard focus');
  assert(!/\{\w+\}/.test(await page.locator('#history-body').textContent()));
  await page.locator('#history-week').selectOption('18');
  await page.screenshot({ path: `/tmp/MV-BS-SEASON-history-${lang}.png`, fullPage: true });
  assert.deepEqual(await record(page), beforeHistory, 'Inspecting the past changes neither plan nor record');
  await page.keyboard.press('Escape'); await page.locator('#history[open]').waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => document.activeElement.id), 'history-open');
  await page.addStyleTag({ content: 'html { font-size: 34px !important; }' });
  await page.screenshot({ path: `/tmp/MV-BS-SEASON-review-${lang}.png`, fullPage: true });
  const overflow = await page.evaluate(() => [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1).slice(0,12).map(el => [el.tagName, el.className, el.textContent.slice(0,70)]));
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `200% text must fit: ${JSON.stringify(overflow)}`);
  await page.locator('#history-open').click();
  assert(await page.locator('#history').evaluate(el => el.scrollWidth <= el.clientWidth), 'History fits at 200% text');
  await page.locator('#history-close').click();
  await page.screenshot({ path: `/tmp/MV-BS-SEASON-review-${lang}.png`, fullPage: true });
  await page.locator('#records-tools').click();
  const download = page.waitForEvent('download'); await page.locator('#export').click();
  const exported = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  assert.equal(exported.state.history.length, 24); assert.equal(exported.level, 'simulated'); assert(exported.content.snapshot.ui); assert(exported.log.every(x => x.result && x.language));
  assert.equal(await page.evaluate(() => localStorage.getItem('business-simulator:asha-intro:v3')), 'old-record-exact-bytes');
  assert.deepEqual(errors, []); console.log(`Season ${lang}: ${screens} mobile screens, offline, reload, export and old records passed.`);
  await ctx.close();
 }
 // Find a reachable late-payment week which would otherwise be skipped by runUntil.
 let target;
 for (let seed = 1; seed <= 30 && !target; seed++) {
  let state = createSeason({ seed }); const log = [];
  while (state.week <= 24) {
   const action = state.phase === 'review' ? { type: 'review' } : state.phase === 'event'
    ? { type: 'answer', option: eventOptions(state.pending).find(option => can(state, { type: 'answer', option })) }
    : { type: 'run' };
   const out = step(state, action);
   if (action.type === 'run' && out.result.late.length && quiet(out.state)) { target = { seed, state, log }; break; }
   log.push({ action, result: out.result, week: state.week, phase: state.phase, event: state.pending, language: 'en' }); state = out.state;
  }
 }
 assert(target, 'Reach a payment setback while routine trading could continue');
 const pauseCtx = await app.browser.newContext({ reducedMotion: 'reduce' }), pause = await pauseCtx.newPage();
 await pause.goto(app.url); await pause.locator('[data-action=run]').waitFor();
 await pause.locator('#guide-close').click();
 await pause.evaluate(async target => { const store = await import('./js/seasonstore.js'); const r = await store.active(); Object.assign(r, target); await store.save(r, r.rev); }, target);
 await pause.reload(); await pause.locator('[data-action=runUntil]').waitFor();
 await clickSaved(pause, pause.locator('[data-action=runUntil]'));
 assert.equal((await record(pause)).state.week, target.state.week + 1, 'Run until needed stops at the first late payment');
 await pauseCtx.close();
 // Real motion, stale tabs, save failure and separate attempts.
 const ctx = await app.browser.newContext({ viewport: { width: 360, height: 800 }, acceptDownloads: true });
 const a = await ctx.newPage(); await a.goto(app.url); await a.locator('[data-action=run]').waitFor();
 await a.locator('#guide-close').click();
 const b = await ctx.newPage(); await b.goto(app.url); await b.locator('[data-action=run]').waitFor();
 const starting = await record(a);
 const accept = dialog => dialog.accept();
 a.on('dialog', accept);
 await a.evaluate(() => {
  document.querySelector('[data-action=run]').click();
  document.querySelector('#runs [data-action=new]').click();
 });
 await a.locator('#scene.playing').waitFor();
 a.off('dialog', accept);
 const traded = await record(a);
 assert.equal(traded.id, starting.id, 'A trade owns its attempt until the save completes');
 assert.equal(traded.rev, starting.rev + 1);
 assert.equal(await a.evaluate(async () => (await (await import('./js/seasonstore.js')).list()).length), 1);
 assert(await a.locator('.fx.coin').count() > 0);
 const motionRecord = await record(a);
 await a.locator('#lang').click();
 assert.equal(await a.locator('#scene.playing').count(), 0, 'Language change stops obsolete playback');
 assert.equal(await a.locator('.fx').count(), 0); assert(await a.locator('#skip').isHidden());
 assert.deepEqual(await record(a), motionRecord, 'Stopping playback changes no business facts');
 await a.locator('#lang').click();
 const persisted = await record(a);
 await b.locator('[data-action=run]').click(); await b.locator('#reload').waitFor();
 assert.deepEqual(await record(a), persisted, 'Stale tab did not overwrite');
 await b.close();
 await a.evaluate(() => { const original = IDBDatabase.prototype.transaction; window.restoreTransactions = () => { IDBDatabase.prototype.transaction = original; }; IDBDatabase.prototype.transaction = function (...args) { if (args[1] === 'readwrite') throw new DOMException('Test full', 'QuotaExceededError'); return original.apply(this, args); }; });
 await a.locator('[data-action=answer]:not(:disabled)').first().click(); await a.locator('#retry').waitFor();
 assert.deepEqual(await record(a), persisted, 'Failed save left durable record intact');
 assert(await a.locator('#main button:not(:disabled)').count() === 0);
 await a.evaluate(() => window.restoreTransactions()); await a.locator('#retry').click();
 await a.waitForFunction(() => document.querySelector('#saved').className === 'ok');
 assert((await record(a)).rev > persisted.rev);
 a.on('dialog', d => d.accept());
 await a.locator('#records-tools').click(); await a.locator('#runs-title').click();
 await a.locator('[data-action=new]').click(); await a.locator('[data-action=run]').waitFor();
 assert.equal((await record(a)).run, 2);
 assert.equal(await a.evaluate(async () => (await (await import('./js/seasonstore.js')).list()).length), 2);
 await clickSaved(a, a.locator('[data-action=run]'));
 await clickSaved(a, a.locator('[data-action=answer][data-option=buy]'));
 assert.equal(await a.locator('#scene.playing').count(), 0, 'Decision ends the old animation');
 assert.equal(await a.locator('#scene .pot').count(), (await record(a)).state.pots, 'Scene shows the newly bought pot immediately');
 await clickSaved(a, a.locator('[data-action=answer][data-option=no]'));
 await clickSaved(a, a.locator('[data-action=run]'));
 await a.locator('#skip').click();
 assert.equal(await a.locator('#scene.playing').count(), 0, 'Skip still ends playback');
 // A malformed local record is preserved for download, not replaced by a fresh run.
 const corrupt = await a.evaluate(async () => { const store = await import('./js/seasonstore.js'); const r = await store.active(); r.state.cash++; await store.save(r, r.rev); return store.active(); });
 await a.reload(); await a.locator('#main [data-action=export]').waitFor(); assert.deepEqual(await record(a), corrupt);
 const missingState = await a.evaluate(async () => {
  const store = await import('./js/seasonstore.js');
  const r = await store.active();
  delete r.state;
  await store.save(r, r.rev);
  return store.active();
 });
 await a.reload(); await a.locator('#main [data-action=export]').waitFor();
 assert.deepEqual(await record(a), missingState);
 await ctx.close();
 // Upgrade from an earlier-game cache while opening the new entry. Keep downloaded chapters.
 const upgrade = await app.browser.newContext();
 const old = await upgrade.newPage(); await old.goto(app.url + 'practice.html');
 await old.locator('.chapter-card').first().click();
 await advance(old);
 await old.locator('[data-role=next]').waitFor();
 await old.waitForFunction(async () => Boolean(await caches.match('./content/scenario-mama-asha.json')));
 await old.waitForFunction(async () => Boolean(await (await import('./js/storage.js')).load()));
 const earlierId = await old.evaluate(async () => (await (await import('./js/storage.js')).load()).id);
 const newPage = await upgrade.newPage(); await newPage.goto(app.url); await newPage.locator('[data-action=run]').waitFor();
 await newPage.locator('#guide-close').click();
 app.updateWorker();
 await newPage.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
 await newPage.waitForFunction(async () => Boolean((await navigator.serviceWorker.getRegistration()).waiting));
 await old.close(); await newPage.close();
 const resumed = await upgrade.newPage(); await resumed.goto(app.url); await resumed.locator('[data-action=run]').waitFor();
 await resumed.waitForFunction(async () => (await caches.keys()).some(k => k.endsWith('test-b')));
 await upgrade.setOffline(true); await resumed.reload(); await resumed.locator('[data-action=run]').waitFor();
 await resumed.goto(app.url + 'practice.html'); await resumed.locator('#decision button').first().waitFor();
 assert.equal(await resumed.evaluate(async () => (await (await import('./js/storage.js')).load()).id), earlierId);
 assert(await resumed.evaluate(async () => Boolean(await caches.match('./content/scenario-mama-asha.json'))));
 await upgrade.close();
 // Generated file is also playable without a server or network.
 const fileCtx = await app.browser.newContext({ reducedMotion: 'reduce' }); const file = await fileCtx.newPage();
 await file.goto(new URL('../app/season-standalone.html', import.meta.url).href); await file.locator('[data-action=run]').waitFor();
 await file.locator('#guide-close').click();
 await file.locator('[data-action=run]').click(); await file.locator('[data-testid=result]').waitFor();
 const cash = await file.locator('#cash').innerText(); await file.reload(); await file.locator('[data-testid=result]').waitFor(); assert.equal(await file.locator('#cash').innerText(), cash);
 await fileCtx.close();
 // Progress notes (on by default where the host accepts them): only whitelisted fields; none after turning off.
 app.acceptTelemetry();
 const tctx = await app.browser.newContext({ viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' });
 const tp = await tctx.newPage(); await tp.goto(app.url); await tp.locator('#guide-close').click();
 await tp.locator('[data-spot=buy]').click(); await tp.locator('#sheet-close').click();
 for (let n = 0; n < 40 && !app.notes.some(x => x.step === 'panel'); n++) await tp.waitForTimeout(50);
 assert(['open', 'panel'].every(step => app.notes.some(x => x.step === step)), JSON.stringify(app.notes));
 for (const note of app.notes) assert(Object.keys(note).every(k => ['id', 'step', 'week', 'run', 'detail', 'lang', 'v'].includes(k)), JSON.stringify(note));
 assert.notEqual(app.notes[0].id, (await record(tp)).id, 'The note id is not the record id');
 assert((await tp.locator('#privacy').innerText()).includes(content.ui['privacy.notes'].en.split('.')[0]), 'The footer says notes are sent');
 await tp.locator('#records-tools').click(); await tp.locator('[data-action=report-toggle]').click();
 const sent = app.notes.length;
 await clickSaved(tp, tp.locator('[data-action=run]'));
 await tp.locator('[data-spot=buy]').click(); await tp.locator('#sheet-close').click(); await tp.waitForTimeout(300);
 assert.equal(app.notes.length, sent, 'Turned off sends nothing');
 await tctx.close();
 console.log('Season: motion/skip, concurrent tabs, save recovery, retained attempts and standalone passed.');
} finally { await app.close(); }
