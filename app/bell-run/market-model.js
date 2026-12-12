// One portion of flour makes one mandazi. These are sample game prices.
// Every visitor has a maximum price. Advertising brings visitors, never guaranteed sales.
export const WEEK = [
  { flour: 2, visitors: [4, 4] },
  { flour: 2, visitors: [4, 3, 5, 4, 3] },
  { flour: 1, visitors: [4, 5], extra: [4, 3, 5] },
  { flour: 3, visitors: [5, 4, 4, 3], extra: [4, 4, 3], order: { count: 3, price: 5, due: 6 } },
  { flour: 2, visitors: [3, 3, 4], extra: [4, 4, 5], order: { count: 4, price: 3, due: 5 } },
  { flour: 2, visitors: [4, 5, 4, 5, 3], extra: [4, 3, 4], order: { count: 4, price: 6, due: 8 } },
  { flour: 3, visitors: [5, 4, 5, 3, 4, 5, 4, 3], extra: [5, 4, 3] },
];
export const MARKET_TARGET = 36;
export const POT_COST = 9;
export const PROMO_COST = 3;
export const HOME_DRAW = 3;
export const STORAGE_LIMIT = 12;
const total = values => values.reduce((sum, n) => sum + n, 0);

export function newMarket() {
  return { day: 1, cash: 10, stock: [2, 2], pot: false, regular: false, bills: [], short: 0, log: [] };
}

export function marketTerms(run, plan) {
  const day = WEEK[run.day - 1];
  const collected = total(run.bills.filter(b => b.due === run.day).map(b => b.amount));
  const opening = run.cash + collected;
  const investment = plan.upgrade ? POT_COST : 0;
  const advertising = plan.ad ? PROMO_COST : 0;
  const available = opening - investment - advertising;
  const maxBuy = Math.min(STORAGE_LIMIT - run.stock.length, Math.floor(available / day.flour));
  const capacity = run.pot || plan.upgrade ? 7 : 4;
  const maxCook = Math.min(capacity, run.stock.length + plan.buy);
  const visitors = [...day.visitors];
  if (run.regular) visitors.push(4);
  if (plan.ad && day.extra) visitors.push(...day.extra);
  const order = plan.order ? day.order : null;
  const reserved = order?.count || 0;
  return { day, opening, collected, investment, advertising, available, maxBuy, maxCook, capacity, visitors,
    order, reserved, afterBuy: available - plan.buy * day.flour };
}

export function marketPlan(run) {
  const plan = { buy: 0, cook: 0, price: 4, ad: false, upgrade: false, order: false };
  const terms = marketTerms(run, plan);
  const desired = Math.min(terms.capacity, terms.visitors.length);
  plan.buy = Math.max(0, Math.min(terms.maxBuy, desired - run.stock.length));
  plan.cook = Math.min(desired, run.stock.length + plan.buy);
  return plan;
}

export function validMarketPlan(run, plan) {
  if (!plan || run.day > WEEK.length) return false;
  const { buy, cook, price, ad, order, upgrade } = plan;
  if (![buy, cook, price].every(Number.isInteger) || ![ad, order, upgrade].every(x => typeof x === 'boolean')) return false;
  if (![3, 4, 5].includes(price) || (ad && run.day < 3) || (upgrade && (run.pot || run.day < 4))) return false;
  const terms = marketTerms(run, plan);
  if (order && !terms.order) return false;
  if (run.day === 1 && (buy !== 0 || cook !== 2 || price !== 4)) return false;
  return buy >= 0 && buy <= terms.maxBuy && cook >= terms.reserved && cook <= terms.maxCook;
}

export function tradeMarket(run, plan) {
  if (!validMarketPlan(run, plan)) throw new Error('market plan');
  const t = marketTerms(run, plan);
  const stock = run.stock.concat(Array(plan.buy).fill(t.day.flour));
  const ingredients = total(stock.splice(0, plan.cook));
  let left = plan.cook - t.reserved;
  const visits = t.visitors.map(limit => {
    if (limit < plan.price) return 'price';
    if (!left) return 'empty';
    left--;
    return 'sale';
  });
  const units = visits.filter(v => v === 'sale').length;
  const refused = visits.filter(v => v === 'price').length;
  const missed = visits.length - units - refused;
  const promoSales = plan.ad ? visits.slice(-t.day.extra.length).filter(v => v === 'sale').length : 0;
  const counter = units * plan.price;
  const deal = t.order ? t.order.price * t.reserved : 0;
  const credit = t.order && t.order.due > run.day ? deal : 0;
  const bills = run.bills.filter(b => b.due > run.day);
  if (credit) bills.push({ amount: credit, due: t.order.due });
  const receipts = counter + deal - credit;
  // The pot is a durable asset. The sample values it at cost for this short week.
  const profit = counter + deal - ingredients - t.advertising;
  const beforeHome = t.afterBuy + receipts;
  const home = Math.min(beforeHome, HOME_DRAW);
  const cash = beforeHome - home;
  const regular = units >= 2 && !missed;
  const row = { day: run.day, plan: { ...plan }, visits, units, missed, refused, waste: left, promoSales,
    start: run.cash, collected: t.collected, purchase: plan.buy * t.day.flour, investment: t.investment,
    advertising: t.advertising, counter, deal, credit, receipts, ingredients, profit, home, cash, regular,
    owed: total(bills.map(b => b.amount)), stock: stock.length };
  return { day: run.day + 1, stock, bills, cash, regular, pot: run.pot || plan.upgrade,
    short: run.short + HOME_DRAW - home, log: [...run.log, row] };
}

export function marketSuccess(run) {
  return run.day > WEEK.length && !run.short && run.cash >= MARKET_TARGET;
}

// Reconcile the whole week separately from the last day's till.
export function marketSummary(run) {
  return {
    sold: total(run.log.map(row => row.units + (row.plan.order ? WEEK[row.day - 1].order.count : 0))),
    waste: total(run.log.map(row => row.waste)),
    sales: total(run.log.map(row => row.counter + row.deal)),
    profit: total(run.log.map(row => row.profit)),
    home: total(run.log.map(row => row.home)),
    stockCost: total(run.stock),
    owed: total(run.bills.map(bill => bill.amount)),
  };
}

// Compact, versioned replay recipe. No user identity, times or grant records.
export function encodeMarket(run) {
  const moves = run.log.map(({ plan: p }) => {
    const flags = Number(p.ad) + 2 * Number(p.upgrade) + 4 * Number(p.order);
    return (((p.buy * 8 + p.cook) * 3 + p.price - 3) * 8 + flags).toString(36).padStart(3, '0');
  });
  return moves.join('');
}

export function replayMarket(code) {
  if (typeof code !== 'string' || !/^(?:[0-9a-z]{3}){0,7}$/.test(code)) throw new Error('market code');
  let run = newMarket();
  for (let i = 0; i < code.length; i += 3) {
    const n = parseInt(code.slice(i, i + 3), 36);
    const plan = { buy: Math.floor(n / 192), cook: Math.floor(n / 24) % 8, price: Math.floor(n / 8) % 3 + 3,
      ad: Boolean(n & 1), upgrade: Boolean(n & 2), order: Boolean(n & 4) };
    run = tradeMarket(run, plan);
  }
  return run;
}
