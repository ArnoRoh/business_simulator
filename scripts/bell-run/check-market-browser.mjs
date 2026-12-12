import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { browserApp } from '../lib/browser.mjs';
import { replay, ticket } from '../../app/bell-run/model.js';
import { replayMarket } from '../../app/bell-run/market-model.js';

const [path, folder] = process.argv.slice(2);
if (!path || !folder) throw new Error('Supply standalone HTML and a screenshot directory');
await mkdir(folder, { recursive: true });
const app = await browserApp('season');
const url = app.url + 'bell-run/';
const file = pathToFileURL(resolve(path)).href;
const errors = [];
async function phone(offline = false, animate = false) {
  const ctx = await app.browser.newContext({
    viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, offline,
    reducedMotion: animate ? 'no-preference' : 'reduce', locale: 'en',
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  ctx.on('request', req => {
    if (req.method() !== 'GET' || (/^https?:/.test(req.url()) &&
      (offline || !req.url().startsWith(url) || /MW1|telemetry/.test(req.url())))) errors.push(req.url());
  });
  return page;
}
const control = (p, key) => p.locator('[data-market="' + key + '"]:visible').first();
const hit = (p, key) => control(p, key).click();
const press = (p, key) => p.locator('[data-action="' + key + '"]').click();
const cash = async p => Number(await p.locator('.cash-pill b').innerText());
const ready = p => p.waitForFunction(() => {
  const canvas = document.querySelector('canvas');
  return canvas && canvas.getContext('2d').getImageData(10, 10, 1, 1).data[3] === 255;
});
async function shot(p, name) {
  await ready(p);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name);
  assert.doesNotMatch(await p.locator('body').innerText(), /undefined|NaN|\{\w+\}/);
  await p.screenshot({ path: join(folder, name + '.png'), fullPage: true });
}
async function setAmount(p, field, target) {
  const i = field === 'buy' ? 0 : 1;
  const amount = () => p.locator('output').nth(i).innerText().then(Number);
  const old = await amount();
  for (let j = 0; j < Math.abs(target - old); j++) await hit(p, field + (target > old ? '+' : '-'));
  assert.equal(await amount(), target);
}
async function start(p, price = 4) {
  for (const key of ['cook','trade','next','price' + price,'trade']) await hit(p, key);
}
async function finish(p) {
  for (let d = 3; d <= 7; d++) {
    await hit(p, 'next');
    await hit(p, 'plan');
    await hit(p, 'trade');
  }
  await control(p, 'share').waitFor();
}
async function enter(p, code) {
  await hit(p, 'menu');
  await hit(p, 'enter');
  await p.locator('#code').fill(code);
  await p.locator('#ticket-form button').click();
}
try {
  const p = await phone(false, true);
  await p.goto(url);
  await ready(p);
  const frame = () => p.evaluate(() => document.querySelector('canvas').toDataURL('image/jpeg', 0.4));
  const before = await frame();
  await p.waitForTimeout(900);
  assert.notEqual(await frame(), before);
  await shot(p, 'opening');
  assert.ok(await control(p, 'cook').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  await hit(p, 'cook');
  await p.context().setOffline(true);
  await p.reload();
  await control(p, 'trade').waitFor();
  assert.equal(await cash(p), 10);
  await hit(p, 'trade');
  await control(p, 'next').waitFor(); // finish the first animated sale without skipping
  assert.equal(await cash(p), 15);
  await hit(p, 'next');
  assert.equal(await control(p, 'trade').count(), 0);
  await hit(p, 'price5');
  await shot(p, 'price');
  await hit(p, 'trade');
  await hit(p, 'skip');
  assert.equal(await cash(p), 9);
  await hit(p, 'retry');
  await hit(p, 'price4');
  await p.reload();
  assert.equal(await control(p, 'price4').getAttribute('aria-pressed'), 'true');
  await hit(p, 'trade');
  await hit(p, 'skip');
  assert.equal(await cash(p), 20);
  assert.match(await p.locator('.week-panel').innerText(), /Last try.*9 cash/);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await hit(p, 'next');
  await hit(p, 'ad');
  await shot(p, 'rain');
  await hit(p, 'plan');
  await hit(p, 'trade');
  assert.match(await p.locator('.week-panel').innerText(), /−3|-3/);
  await hit(p, 'retry');
  await hit(p, 'ad');
  await hit(p, 'plan');
  await setAmount(p, 'buy', 12);
  await hit(p, 'trade');
  await hit(p, 'next');
  await hit(p, 'order');
  await hit(p, 'upgrade');
  await shot(p, 'school');
  await hit(p, 'plan');
  await setAmount(p, 'cook', 7);
  await p.reload();
  assert.equal(await p.locator('output').last().innerText(), '7');
  await hit(p, 'trade');
  assert.equal(await cash(p), 21);
  await hit(p, 'next');
  await hit(p, 'order');
  await hit(p, 'plan');
  await setAmount(p, 'buy', 4);
  await setAmount(p, 'cook', 6);
  await hit(p, 'trade');
  await hit(p, 'next');
  assert.equal(await cash(p), 45); // 30 carried + 15 collected
  await hit(p, 'plan');
  await setAmount(p, 'buy', 12);
  await setAmount(p, 'cook', 5);
  await hit(p, 'trade');
  await hit(p, 'next');
  await hit(p, 'plan');
  await hit(p, 'trade');
  assert.equal(await cash(p), 63);
  await shot(p, 'win');
  assert.deepEqual(await p.locator('.day-stats b').allTextContents(), ['34','135','79']);
  await hit(p, 'books');
  assert.equal(await p.locator('#sheet details').count(), 7);
  await press(p, 'close');
  await hit(p, 'share');
  const message = await p.locator('textarea').inputValue();
  const link = message.split('\n').at(-1);
  assert.ok(link.startsWith(url + '#MW1-'));
  assert.equal(replayMarket(link.split('MW1-')[1]).cash, 63);
  await press(p, 'close');

  const friend = await phone();
  await friend.goto(link);
  await hit(friend, 'lang');
  await shot(friend, 'invitation-sw');
  await hit(friend, 'accept');
  await friend.waitForFunction(() => navigator.serviceWorker.controller);
  await friend.context().setOffline(true);
  await start(friend, 3);
  await friend.reload();
  assert.equal(await friend.locator('html').getAttribute('lang'), 'sw');
  await finish(friend);
  await friend.locator('.week-ledger summary').first().click();
  assert.match(await friend.locator('.week-panel').innerText(), /Siku ya 2/);
  await shot(friend, 'comparison-sw');
  await hit(friend, 'menu');
  await hit(friend, 'solo');
  assert.equal(await cash(friend), 10);
  await enter(friend, message);
  await control(friend, 'share').waitFor();
  await enter(friend, ticket(replay('A', '112')));
  await press(friend, 'accept');
  assert.equal(await friend.locator('.stop.fill').count(), 3);
  await press(friend, 'market');
  await control(friend, 'cook').waitFor();
  await hit(friend, 'cup');
  await press(friend, 'choose-C');
  await shot(friend, 'cup-sw');
  await press(friend, 'market');
  assert.equal(await cash(friend), 10);

  const local = await phone(true);
  await local.goto(file);
  await local.setViewportSize({ width: 1280, height: 820 });
  await shot(local, 'desktop');
  await start(local);
  await finish(local);
  assert.equal(await cash(local), 30);
  await hit(local, 'share');
  const download = local.waitForEvent('download');
  await hit(local, 'file');
  const dest = resolve(folder, 'invitation.html');
  await (await download).saveAs(dest);
  const guest = await phone(true);
  await guest.goto(pathToFileURL(dest).href);
  await hit(guest, 'accept');
  await hit(guest, 'cook');
  await shot(guest, 'portable');
  assert.deepEqual(errors, []);
  console.log('Market Week browser passed. Animation, pricing retry, stock, upgrade, late payment, cashbook, offline recovery, English and Kiswahili, friend comparison, classic relay, Cup, portable invitation.');
} finally { await app.close(); }
