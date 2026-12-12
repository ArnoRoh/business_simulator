import assert from 'node:assert/strict';
import { closingBooks, ROUTES, turningPoint, DAYS, COST, SCHOOL_PRICE, STALL_PRICE, HOME, homeCoins, opening, offer, dispatch, replay, reachable, readTicket, ticket, keyMove } from '../../app/bell-run/model.js';
import { words } from '../../app/bell-run/words.js';

for (const [en, sw] of Object.values(words)) {
  assert.ok(en && sw);
  const fields = value => (value.match(/\{\w+\}/g) || []).sort();
  assert.deepEqual(fields(en), fields(sw));
}
for (const [route, best] of Object.entries({ A: 11, B: 11, C: 13, D: 11, E: 16, F: 17 })) {
  const first = opening(route);
  const finals = [];
  let relays = 0, keyed = 0, fullBikeWins = 0;
  function walk(s) {
    if (s.moves.length === 3) {
      assert.deepEqual(readTicket(ticket(s)), { kind: 'relay', state: s });
      assert.ok(reachable(s) > s.delivered);
      assert.ok(offer(s).capacity > 0);
      let rider = s;
      while (rider.moves.length < DAYS) {
        const { capacity, school } = offer(rider);
        rider = dispatch(rider, Math.min(capacity, school));
      }
      // Extra cash can cover every ride from some final-round handoffs.
      if (homeCoins(rider) === HOME && rider.delivered === reachable(s)) fullBikeWins++;
      relays++;
    }
    if (s.moves.length === DAYS) {
      assert.deepEqual(replay(route, s.moves), s);
      const book = closingBooks(s);
      assert.equal(book.openingCash + book.grant + book.profit, book.close + book.owed);
      assert.equal(book.profit, s.days.reduce((total, d) => total + d.bike + d.stall, 0) - book.rent);
      assert.equal(book.grant, ROUTES[route].round ? 4 : 0);
      assert.equal(book.rent, ROUTES[route].choice === 'pot' ? 4 : 0);
      if (homeCoins(s) === HOME) assert.deepEqual(readTicket(ticket(s)), { kind: 'race', state: s });
      else assert.throws(() => ticket(s));
      assert.deepEqual(readTicket(ticket(s, true)), { kind: 'return', state: s });
      // A credited key move must hold against filling the bike that morning.
      const key = keyMove(s);
      if (key) {
        const at = replay(route, s.moves.slice(0, key.morning - 1));
        const { capacity, school } = offer(at);
        const kept = dispatch(at, Number(s.moves[key.morning - 1])), filled = dispatch(at, Math.min(capacity, school));
        assert.ok(key.morning >= 4 && key.sold > 0 && kept.days.at(-1).stall - filled.days.at(-1).stall === key.sold);
        if (key.kind === 'cook') assert.equal(offer(kept).capacity - offer(filled).capacity, key.more);
        else assert.ok(key.morning === DAYS && homeCoins(kept) === HOME && homeCoins(filled) < HOME);
        keyed++;
      }
      assert.throws(() => dispatch(s, 0));
      finals.push(s); return;
    }
    const { capacity, school } = offer(s);
    assert.equal(capacity, Math.min(ROUTES[route].limit, Math.floor(s.cash / COST)));
    const max = Math.min(capacity, school);
    assert.throws(() => dispatch(s, max + 1));
    for (let i = 0; i <= max; i++) {
      const after = dispatch(s, i), day = after.days.at(-1);
      const n = s.days.length;
      assert.equal(day.bike + day.stall <= capacity, true);
      assert.equal(day.spent, (i + day.stall) * COST);
      assert.equal(day.close, s.cash - day.spent + day.stall * STALL_PRICE);
      const owed = s.owed + i * SCHOOL_PRICE;
      const due = (n === 2 || n === 5) ? owed : 0;
      assert.equal(day.owed, owed); assert.equal(day.paidNext, due);
      assert.equal(after.owed, owed - due);
      assert.equal(after.cash, day.close + due);
      assert.equal(after.delivered, s.delivered + i);
      assert.ok(day.close >= 0);
      walk(after);
    }
  }
  walk(first);
  assert.equal(Math.max(...finals.filter(s => homeCoins(s) === HOME).map(s => s.delivered)), best);
  assert.equal(reachable(first), best);
  assert.equal(fullBikeWins, route === 'E' ? 58 : 0);
  let greedy = first;
  while (greedy.moves.length < DAYS) {
    const { capacity, school } = offer(greedy);
    greedy = dispatch(greedy, Math.min(capacity, school));
  }
  assert.ok(homeCoins(greedy) < HOME);
  assert.equal(new Set(finals.filter(s => homeCoins(s) === HOME).map(s => s.delivered)).size, best + 1);
  if (route === 'A' || route === 'B') {
    for (const s of finals) if (homeCoins(s) === HOME && s.delivered === best) assert.ok(keyMove(s));
  } else {
    assert.ok(!finals.some(s => s.moves === '004313' && s.delivered === (ROUTES[route].round === 'heat' ? 13 : 17)));
    assert.throws(() => readTicket(ticket(finals[0], true).replace('BR4', 'BR3')));
  }
  for (const from of [0, 3]) {
    const { before, after, target } = turningPoint(greedy, from);
    assert.ok(before.moves.length >= from && greedy.moves.startsWith(before.moves));
    assert.equal(reachable(before), target);
    assert.ok(reachable(after) < target);
  }
  console.log(route, finals.length, 'complete runs;', relays, 'handoffs; greedy', greedy.delivered, 'best', best, ';', keyed, 'key moves checked');
}
for (const code of ['BR3-A-H-000X','BR3-A-H-ZZZQ','BR3-A-T-ABCU','BR1-Z-000','BR2-A-000','BR1-A-999','BR1-A-444','BR1-A-222222','BR1-A-10','BR1-A-0000000','BR1-A-00.0000'])
  assert.throws(() => readTicket(code));
