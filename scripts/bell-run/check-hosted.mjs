// Exercise a real friend link, refresh offline and resume in a fresh tab.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { replay, ticket } from '../../app/bell-run/model.js';
const routes = new Set(['market-model.js','market-scene.js','market.js','market-words.js','square.webp','cart.webp','cook.webp','customers.webp','goods.webp','index.html','model.js','style.css','game.js','words.js','sw.js','ride.webp','rider.webp','tray.webp','payday.webp','stall.webp']);
const requests = [];
let interruptDownload = true;
const server = createServer(async (req, res) => {
  requests.push(req.url);
  const name = req.url === '/trial/' ? 'index.html' : req.url.slice('/trial/'.length);
  if (!req.url.startsWith('/trial/') || !routes.has(name)) { res.writeHead(404).end(); return; }
  if (name === 'payday.webp' && interruptDownload) { res.writeHead(503).end(); return; }
  const bytes = await readFile(new URL('../../app/bell-run/' + name, import.meta.url));
  const types = { js:'text/javascript', css:'text/css', html:'text/html', webp:'image/webp' };
  res.writeHead(200, { 'Content-Type': types[name.split('.').at(-1)], 'Cache-Control':'no-store' }).end(bytes);
});
await new Promise(r => server.listen(0,'127.0.0.1',r));
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch();
const errors = [];
try {
  const ctx=await browser.newContext({viewport:{width:320,height:640}});
  let p=await ctx.newPage(); p.on('pageerror',e=>errors.push(e.message));
  const code=ticket(replay('B','004'));
  await p.goto(origin+'/trial/#'+code);
  await p.locator('[data-action="invite-lang"]').click();
  assert.equal(await p.locator('html').getAttribute('lang'),'sw');
  await p.locator('[data-action="accept"]').click();
  await p.locator('[data-action="cache"]').waitFor(); // One late asset failed during install.
  interruptDownload = false;
  await p.locator('[data-action="cache"]').click();
  await p.evaluate(async () => { await navigator.serviceWorker.ready; });
  await p.waitForFunction(()=>navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await p.reload(); await p.locator('h1').waitFor();
  assert.equal(await p.locator('.stop.fill').count(),3);
  await p.waitForFunction(() => {
    const canvas = document.querySelector('.scene canvas');
    return canvas.getContext('2d').getImageData(10, 10, 1, 1).data[3] === 255;
  });
  await p.locator('[data-pick="3"]').click(); await p.locator('[data-action="trade"]').click();
  await p.close(); p=await ctx.newPage(); p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/trial/');
  assert.equal(await p.locator('.stop.fill').count(),4);
  for(const n of [1,3]){await p.locator('[data-pick="'+n+'"]').click();await p.locator('[data-action="trade"]').click();}
  assert.match(await p.locator('h1').innerText(),/11/);
  const codeBack=ticket(replay('B','004313'),true);
  await p.locator('[data-action="enter"]').click();
  await p.locator('#code').fill('Opened this with my friend! '+origin+'/trial/#'+codeBack+' '+codeBack);
  await p.locator('#ticket-form button').click();
  assert.equal(await p.locator('[data-action="return-card"]').count(),1);
  assert.equal(await p.locator('#sheet [data-action="accept"]').count(),0);
  assert.deepEqual(errors,[]);
  assert.ok(requests.every(path=>!path.includes('BR3') && !path.includes('telemetry')));
  const keys=await p.evaluate(()=>Object.keys(localStorage));
  assert.ok(keys.every(k=>k.startsWith('mv-bell-run-v3:')));
  console.log('HTTP subpath: direct ticket, recipient language, offline refresh, fresh offline tab, return receipt and scoped storage passed.');
} finally { await browser.close(); await new Promise(r=>server.close(r)); }
