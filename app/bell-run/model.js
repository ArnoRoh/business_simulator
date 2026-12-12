// Fixed, sample market briefs. A route and legal moves reconstruct every result.
// Opening coins include the payment that arrived this morning.
export const DAYS = 6;
export const COST = 2;
export const STALL_PRICE = 3;
export const SCHOOL_PRICE = 3;
export const CAPACITY = 4;
export const HOME = 4;
export const GRANT = 4;
// Same orders, different working capital. Hire lasts for the whole round.
const cupOrders = { school: [3, 3, 4, 4, 4, 4], stall: [2, 4, 3, 3, 3, 3] };
export const CUP = {
  heat: { cash: 5, float: 'C', pot: 'D' },
  final: { cash: 10, float: 'E', pot: 'F' },
};
function cupRoute(round, choice) {
  const cash = CUP[round].cash + (choice === 'float' ? GRANT : 0);
  return { ...cupOrders, round, choice, cash, limit: choice === 'pot' ? 4 : 3 };
}
export const ROUTES = {
  A: { cash: 7, limit: CAPACITY, school: [2, 1, 4, 4, 3, 3], stall: [1, 1, 4, 2, 3, 3] },
  B: { cash: 5, limit: CAPACITY, school: [3, 4, 4, 4, 1, 3], stall: [1, 3, 4, 3, 4, 1] },
  C: cupRoute('heat', 'float'), D: cupRoute('heat', 'pot'),
  E: cupRoute('final', 'float'), F: cupRoute('final', 'pot'),
};

export function opening(route) {
  if (!Object.hasOwn(ROUTES, route)) throw new Error('route');
  return { route, moves: '', cash: ROUTES[route].cash, owed: 0, delivered: 0, days: [] };
}

export function offer(state) {
  const day = state.moves.length;
  if (day >= DAYS) throw new Error('finished');
  const route = ROUTES[state.route];
  const capacity = Math.min(route.limit, Math.floor(state.cash / COST));
  return { capacity, school: route.school[day], stall: route.stall[day] };
}

export function dispatch(state, bike) {
  const { capacity, school, stall: buyers } = offer(state);
  if (!Number.isInteger(bike) || bike < 0 || bike > Math.min(capacity, school)) throw new Error('load');
  const stall = Math.min(buyers, capacity - bike);
  const spent = COST * (bike + stall);
  const takings = STALL_PRICE * stall;
  const invoice = SCHOOL_PRICE * bike;
  const close = state.cash - spent + takings;
  const owed = state.owed + invoice;
  const paidNext = (state.moves.length + 1) % 3 === 0 ? owed : 0;
  const day = { bike, stall, spent, takings, invoice, close, paidNext, owed };
  return {
    route: state.route, moves: state.moves + bike, cash: close + paidNext,
    owed: owed - paidNext, delivered: state.delivered + bike, days: [...state.days, day],
  };
}

export function replay(route, moves) {
  if (typeof moves !== 'string' || moves.length > DAYS || /[^0-4]/.test(moves)) throw new Error('moves');
  let state = opening(route);
  for (const move of moves) state = dispatch(state, Number(move));
  return state;
}

// The compact code keeps the six choices out of sight on a race invitation.
// It is a replay recipe, not authentication.
const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function ticket(state, joint = false) {
  const size = state.moves.length;
  if (![3, DAYS].includes(size)) throw new Error('length');
  const mode = size === 3 ? 'H' : joint ? 'T' : 'R';
  if (mode === 'R' && homeCoins(state) < HOME) throw new Error('reserve');
  const value = Number.parseInt(state.moves, 5);
  const payload = [10, 5, 0].map(shift => alphabet[(value >> shift) & 31]).join('');
  const version = ROUTES[state.route].round ? 'BR4-' : 'BR3-';
  const head = version + state.route + '-' + mode + '-' + payload;
  const check = [...head].reduce((n, c) => (n * 17 + c.charCodeAt(0)) % 31, 0);
  return head + alphabet[check];
}

export function readTicket(value) {
  const m = /^BR[34]-([A-F])-([HRT])-([0-9A-HJKMNP-TV-Z]{4})$/.exec(value);
  if (!m) throw new Error('ticket');
  const kind = { H: 'relay', R: 'race', T: 'return' }[m[2]];
  const length = kind === 'relay' ? 3 : DAYS;
  const num = [...m[3].slice(0, 3)].reduce((n, c) => n * 32 + alphabet.indexOf(c), 0);
  const moves = num.toString(5).padStart(length, '0');
  if (moves.length !== length) throw new Error('length');
  const state = replay(m[1], moves);
  if (ticket(state, kind === 'return') !== value) throw new Error('checksum');
  return { state, kind };
}

export function homeCoins(state) {
  return Math.min(HOME, state.days.at(-1)?.close || 0);
}

// At the last bell, before the school settles and before the household withdrawal.
export function closingBooks(state) {
  if (state.moves.length !== DAYS) throw new Error('unfinished');
  const route = ROUTES[state.route];
  const openingCash = route.round ? CUP[route.round].cash : route.cash;
  const grant = route.round ? GRANT : 0;
  const rent = route.choice === 'pot' ? GRANT : 0;
  const sales = state.days.reduce((total, day) => total + day.invoice + day.takings, 0);
  const cost = state.days.reduce((total, day) => total + day.spent, 0);
  const profit = sales - cost - rent;
  const { close, owed } = state.days.at(-1);
  return { openingCash, grant, sales, cost, rent, profit, owed, close };
}

// The second rider's decisive hold, measured exactly against one alternative:
// filling the bike on that same morning. `sold` counts only the extra stall sales
// against that full bike. A hold counts when it raised next morning's cooking limit
// (`more`, which the rider could use) or on the last morning filled the home money.
export function keyMove(state, from = 3) {
  for (let day = from; day < state.moves.length; day++) {
    const at = replay(state.route, state.moves.slice(0, day));
    const { capacity, school } = offer(at);
    const full = Math.min(capacity, school), bike = Number(state.moves[day]);
    if (bike >= full) continue;
    const kept = dispatch(at, bike), filled = dispatch(at, full);
    const sold = kept.days.at(-1).stall - filled.days.at(-1).stall;
    if (sold <= 0) continue;
    if (day < DAYS - 1) {
      const more = offer(kept).capacity - offer(filled).capacity;
      if (more > 0) return { kind: 'cook', morning: day + 1, sold, more, next: day + 2 };
    } else if (homeCoins(kept) === HOME && homeCoins(filled) < HOME) return { kind: 'home', morning: day + 1, sold };
  }
  return null;
}

// A missed home envelope is an unranked finish. A negative result means
// the reserve is already unreachable from the supplied prefix.
export function reachable(state) {
  if (state.moves.length === DAYS) return homeCoins(state) === HOME ? state.delivered : -1;
  const { capacity, school } = offer(state);
  let best = -1;
  for (let bike = 0; bike <= Math.min(capacity, school); bike++) {
    best = Math.max(best, reachable(dispatch(state, bike)));
  }
  return best;
}

// The first choice that reduced the best achievable total for this rider.
export function turningPoint(state, from = 0) {
  let at = replay(state.route, state.moves.slice(0, from));
  const target = reachable(at);
  for (const move of state.moves.slice(from)) {
    const after = dispatch(at, Number(move));
    if (reachable(after) < target) return { target, before: at, after };
    at = after;
  }
  return { target };
}
