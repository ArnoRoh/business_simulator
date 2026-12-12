import assert from 'node:assert/strict';
import { WEEK, marketPlan, newMarket, marketTerms, tradeMarket, validMarketPlan, marketSuccess, marketSummary, encodeMarket, replayMarket } from '../../app/bell-run/market-model.js';
import { words } from '../../app/bell-run/words.js';
import { marketWords } from '../../app/bell-run/market-words.js';

for (const [key, [en, sw]] of Object.entries(marketWords)) {
  assert.ok(en && sw && !Object.hasOwn(words, key), key);
  const fields = text => (text.match(/\{\w+\}/g) || []).sort();
  assert.deepEqual(fields(en), fields(sw), key);
}
const last = r => r.log.at(-1);
const assets = r => r.cash + r.stock.reduce((a,b) => a+b, 0) +
  r.bills.reduce((a,b) => a+b.amount, 0) + (r.pot ? 9 : 0);
function move(r, changes = {}) {
  const plan = { ...marketPlan(r), ...changes };
  const next = tradeMarket(r, plan);
  const d = last(next);
  assert.equal(assets(next) - assets(r), d.profit - d.home);
  assert.equal(d.cash, d.start + d.collected + d.receipts - d.purchase - d.investment - d.advertising - d.home);
  assert.equal(d.units + d.waste + marketTerms(r, plan).reserved, plan.cook);
  assert.equal(d.units + d.missed + d.refused, d.visits.length);
  assert.ok(next.cash >= 0);
  assert.deepEqual(replayMarket(encodeMarket(next)), next);
  return next;
}
const one = move(newMarket());
assert.deepEqual([one.cash, last(one).profit, last(one).receipts], [15, 4, 8]);
for (const invalid of [{ price: 2 }, { buy: 8 }, { buy: -1 }, { buy: 4.5 }, { cook: 5 }, { order: true }, { ad: true }, { upgrade: true }]) {
  assert.throws(() => move(one, invalid), /market plan/);
}
const two = move(one);
assert.equal(last(move(one, { price: 3 })).missed, 2);
assert.equal(last(move(one, { price: 5 })).waste, 3);
assert.equal(last(two).refused, 2);
assert.equal(two.cash, 20);
assert.equal(last(move(two, { ad: true })).promoSales, 0);
assert.equal(last(move(two, { ad: true, cook: 4, buy: 4 })).promoSales, 1);
const three = move(two, { buy: 12 });
assert.deepEqual(three.stock, Array(9).fill(1));
assert.throws(() => move(three, { buy: 4 }), /market plan/);
assert.throws(() => move(three, { cook: 2, order: true }), /market plan/);
const four = move(three, { order: true, upgrade: true, cook: 7 });
assert.deepEqual([four.cash, last(four).profit, last(four).credit, last(four).ingredients], [21, 24, 15, 7]);
assert.throws(() => move(four, { upgrade: true }), /market plan/);
const five = move(four, { order: true, buy: 4, cook: 6 });
assert.equal(last(five).ingredients, 10); // two portions from yesterday and four new
assert.equal(last(five).credit, 0);
assert.equal(last(five).owed, 15);
const six = move(five, { buy: 12, cook: 5 });
assert.equal(last(six).collected, 15);
const win = move(six, { cook: 7 });
assert.equal(win.cash, 63);
const totals = marketSummary(win);
assert.equal(totals.home, 21);
assert.equal(totals.sold, 34);
assert.equal(totals.profit, win.cash + 9 + totals.home - 14);
assert.equal(totals.stockCost + totals.owed, 0);
assert.ok(marketSuccess(win));
const late = move(move(five, { order: true }));
assert.equal(last(late).owed, 24);
assert.equal(last(late).collected, 0);
const small = move(move(move(move(three, { order: true, price: 5 }), { ad: true, cook: 4 }), { buy: 6 }), { price: 5, cook: 3, buy: 0 });
assert.equal(small.cash, 57);
assert.ok(!small.pot && marketSuccess(small));
const passive = WEEK.reduce(r => move(r), newMarket());
assert.equal(passive.cash, 30);
assert.ok(!marketSuccess(passive));
let empty = one;
while (empty.day <= WEEK.length) empty = move(empty, { buy: 0, cook: 0 });
assert.equal(empty.short, 3);
assert.ok(!marketSuccess(empty));
assert.ok(!validMarketPlan(win, last(win).plan));
for (const bad of [null, 'not a ticket', 'zzz', '000', encodeMarket(win) + '000']) {
  assert.throws(() => replayMarket(bad));
}
console.log('Market Week passed. Two winning plans, default loss, cash and asset reconciliation, price, spoilage, posters, capacity, credit, replay and both languages.');
