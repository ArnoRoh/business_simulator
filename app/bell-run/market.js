import { WEEK, MARKET_TARGET, marketTerms, marketPlan, validMarketPlan, tradeMarket, newMarket, encodeMarket, replayMarket, marketSuccess, marketSummary } from './market-model.js';
import { drawMarket } from './market-scene.js';

export function mountMarket(host, services, challenge) {
  const { t, get, put, dialog, close, classic, bell, language, season, status, sound, toggleSound } = services;
  const rival = challenge ? replayMarket(challenge) : null;
  const key = 'market1:' + (challenge || 'solo');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let stopDrawing, run, stage, plan, saved, retry, priceChosen, error = '', selling = false;
  const icon = i => '<i aria-hidden="true" class="goods goods-' + i + '"></i>';
  const action = (name, label, cls = 'week-plain', extra = '') =>
    '<button type="button" class="' + cls + '" data-market="' + name + '" ' + extra + '>' + label + '</button>';
  const primary = (name, label, i) => action(name, (i === undefined ? '' : icon(i)) + label, 'week-go');
  const info = text => '<p class="week-tip">' + text + '</p>';
  const title = text => '<h1>' + text + '</h1>';
  const getDay = () => stage === 'report' ? run.day - 1 : run.day;
  const last = () => run.log.at(-1);
  function loadWeek() {
    saved = get(key) || '';
    error = '';
    try {
      const record = JSON.parse(saved || '{}');
      run = replayMarket(record.code || '');
      stage = record.stage || (rival ? 'invite' : 'welcome');
      if (stage === 'report' && !run.log.length) throw new Error('report');
      if (stage === 'invite' && !rival) throw new Error('invite');
      if (['invite', 'welcome', 'serve'].includes(stage) && run.day !== 1) throw new Error('opening');
      if (['offer', 'plan'].includes(stage) && run.day < 2) throw new Error('plan');
      priceChosen = record.priceChosen === true;
      retry = record.retry ? replayMarket(record.retry).log.at(-1) : null;
      if (stage !== 'report' && run.day > WEEK.length) throw new Error('day');
      if (!['invite', 'welcome', 'serve', 'offer', 'plan', 'report'].includes(stage)) throw new Error('stage');
      plan = stage === 'report' ? last().plan : record.plan || marketPlan(run);
      if (stage !== 'report' && !validMarketPlan(run, plan)) throw new Error('plan');
      if (retry && retry.day !== getDay()) throw new Error('retry');
    } catch {
      run = newMarket(); stage = 'broken'; plan = marketPlan(run); error = 'unsaved';
    }
  }
  function saveWeek() {
    const previous = retry && encodeMarket(run).slice(0, (retry.day - 1) * 3) + encodeMarket({ log: [retry] });
    saved = JSON.stringify({ code: encodeMarket(run), stage, plan, priceChosen, retry: previous });
    put(key, saved);
  }
  function startWeek() {
    retry = null; priceChosen = false; run = newMarket(); stage = 'welcome'; plan = marketPlan(run); error = '';
    saveWeek();
  }
  function refresh() {
    stopDrawing?.();
    selling = false;
    close();
    loadWeek();
    error = stage === 'broken' ? 'unsaved' : 'otherTab';
    renderWeek();
  }
  function stepper(field, label, hint, min, max, sprite) {
    const value = plan[field];
    const control = (increment, disabled) => action(field + (increment ? '+' : '-'), increment ? '+' : '−', 'week-step',
      'aria-label="' + label + (increment ? ' +' : ' −') + '"' + (disabled ? ' disabled' : ''));
    return '<div class="week-line">' + icon(sprite) + '<div><b>' + label + '</b><small>' + hint + '</small></div>' +
      control(false, value <= min) + '<output>' + value + '</output>' + control(true, value >= max) + '</div>';
  }
  function deal(field, sprite, name, note) {
    return action(field, icon(sprite) + '<span><b>' + name + '</b><small>' + note + '</small></span><i aria-hidden="true">' +
      (plan[field] ? '✓' : '+') + '</i>', 'week-option', 'aria-pressed="' + plan[field] + '"');
  }
  function offers(terms) {
    const offer = terms.day.order;
    return title(t('day' + run.day)) + info(t('hint' + run.day)) +
      '<p class="week-news">' + t('optional') + '</p>' +
      (offer ? deal('order', 5, t('chooseDeal', { n: offer.count, sum: offer.count * offer.price }),
        t(offer.due === run.day ? 'dueToday' : 'dueDay', { n: offer.due })) : '') +
      deal('ad', 4, t('pitch'), t('adHint')) +
      (run.day >= 4 && !run.pot ? deal('upgrade', 3, t('upgradePot'), t('upgradeHint')) : '') +
      primary('plan', t('toPlan'));
  }
  function planning(terms) {
    const choosePrice = !priceChosen && run.day === 2;
    const price = [3, 4, 5].map((n, i) => action('price' + n, '<b>' + n + '</b><small>' +
      t(['cheap', 'fair', 'premium'][i]) + '</small>', 'market-price', 'aria-pressed="' + (!choosePrice && n === plan.price) + '"')).join('');
    return '<div class="plan-title">' + title(t(run.day === 2 ? 'day2' : 'planTitle')) +
      (run.day >= 3 ? action('options', t('options')) : '') + '</div>' +
      (run.day === 2 ? info(t('hint2')) : '') +
      stepper('buy', t('buyFlour'), t('buyHint', { n: terms.day.flour, s: run.stock.length }),
        Math.max(0, terms.reserved - run.stock.length), terms.maxBuy, 1) +
      stepper('cook', t('cook'), t('cookHint', { n: terms.capacity, s: run.stock.length + plan.buy - plan.cook }),
        terms.reserved, terms.maxCook, 3) +
      '<div class="week-prices" role="group" aria-label="' + t('priceEach') + '"><span>' + t('priceEach') + '</span>' + price + '</div>' +
      (run.day === 2 ? '<p class="week-news" aria-live="polite">' +
        (choosePrice ? t('pickPrice') : t('margin', { n: plan.price, c: terms.day.flour, m: plan.price - terms.day.flour })) + '</p>' : '') +
      (terms.order ? info(t('orderSet', { n: terms.reserved, s: plan.cook - terms.reserved })) : '') +
      (terms.maxCook === 0 && terms.maxBuy === 0 ? info(t('noCash')) : '') +
      '<p class="spend" aria-live="polite">' + t('spend', { pay: terms.opening - terms.afterBuy, left: terms.afterBuy }) + '</p>' +
      (terms.afterBuy + (terms.order?.due === run.day ? terms.order.price * terms.reserved : 0) < 3 ? info(t('warnHome')) : '') +
      (plan.cook < terms.maxCook ? info(t('extraFlour')) : '') +
      (choosePrice ? '' : primary('trade', t(plan.cook ? 'openStall' : 'waitDay'), plan.cook ? 6 : undefined));
  }
  function ledger(row) {
    const lines = entries => '<table>' + entries.map(([name, value]) => '<tr><th scope="row">' +
      t(name) + '</th><td>' + value + '</td></tr>').join('') + '</table>';
    return lines([['sales', row.counter + row.deal], ['flourUsed', -row.ingredients], ['pitch', -row.advertising],
      ['profit', row.profit]]) + '<h3>' + t('cashFlow') + '</h3>' +
      lines([['openingCash', row.start], ['collected', row.collected], ['expenses', -row.purchase], ['pitch', -row.advertising],
        ['capex', -row.investment], ['inCash', row.receipts], ['draw', -row.home], ['endCash', row.cash]]) +
      info(t('ledgerHint'));
  }
  function lesson(row) {
    if (row.day === 1) return t('firstLesson');
    const notes = [];
    if (row.home < 3) notes.push(t('shortDraw', { n: 3 - row.home }));
    if (row.credit) notes.push(t('reviewBill', { n: row.credit, d: WEEK[row.day - 1].order.due }));
    if (row.advertising) {
      const gain = row.promoSales * row.plan.price - row.advertising;
      notes.push(t('reviewAd', { n: row.promoSales }), t('adResult', { n: gain > 0 ? '+' + gain : gain }));
    }
    if (row.plan.cook > 4) notes.push(t('potUse', { n: row.plan.cook - 4 }));
    else if (row.investment) notes.push(t('potIdle'));
    if (row.waste) notes.push(t('reviewWaste', { n: row.waste }));
    if (row.missed) notes.push(t('reviewStock', { n: row.missed }));
    else if (row.refused && row.day < 7) notes.push(t('reviewPrice', { n: row.refused }));
    if (!notes.length) notes.push(t(row.regular && row.day < 7 ? 'reviewGood' : 'reviewQuiet', { n: row.stock }));
    return notes.join(' ');
  }
  function compare() {
    // At the first difference both players still face the same opening conditions.
    const moves = encodeMarket(rival);
    const own = encodeMarket(run);
    const index = run.log.findIndex((_, i) => own.slice(i * 3, i * 3 + 3) !== moves.slice(i * 3, i * 3 + 3));
    if (index < 0) return info(t('sameWeek'));
    const row = run.log[index], other = rival.log[index];
    const fields = [['buyFlour','buy'], ['cook','cook'], ['priceEach','price'], ['pitch','ad'], ['capex','upgrade'], ['orders','order']];
    const value = v => typeof v === 'boolean' ? (v ? '✓' : '–') : v;
    return '<details class="week-ledger"><summary>' + t('comparePlans') + '</summary>' +
      info(t('firstDiff', { day: row.day, you: row.cash, other: other.cash })) +
      '<table><tr><th></th><th>' + t('yourPlan') + '</th><th>' + t('theirPlan') + '</th></tr>' +
      fields.filter(([, k]) => row.plan[k] !== other.plan[k]).map(([label, k]) =>
        '<tr><th>' + t(label) + '</th><td>' + value(row.plan[k]) + '</td><td>' + value(other.plan[k]) + '</td></tr>').join('') +
      '</table></details>';
  }
  function weekAdvice(totals) {
    if (totals.owed) return info(t('finalBill', { n: totals.owed }));
    if (totals.stockCost && last().purchase) return info(t('finalStock', { n: totals.stockCost }));
    if (totals.waste) return info(t('finalWaste', { n: totals.waste }));
    if (!marketSuccess(run) && !run.log[2].stock) return info(t('finalCash'));
    return '';
  }
  function report() {
    const row = last();
    const final = row.day === WEEK.length;
    const sold = row.units + (row.plan.order ? WEEK[row.day - 1].order.count : 0);
    const heading = final ? t(marketSuccess(run) ? 'weekSuccess' : 'weekFinish') :
      row.day === 1 ? t('goodSale') : t('dayTotal', { n: row.day });
    const totals = final ? marketSummary(run) : null;
    const stats = final ? [['sold', totals.sold], ['sales', totals.sales], ['profit', totals.profit]] :
      [['sold', sold], ['wasted', row.waste], ['profit', row.profit]];
    return title(heading) + (final ? '<p class="week-news">' + t('weekTotals') + '</p>' : '') + '<div class="day-stats">' +
      stats.map(([label, amount]) => '<div><small>' + t(label) + '</small><b>' + amount + '</b></div>').join('') + '</div>' +
      (final ? info(t('finalStats', { cash: run.cash, owed: totals.owed, home: totals.home })) +
        (rival ? info(t('rivalCompare', { cash: rival.cash, short: rival.short })) + compare() : '') : '') +
      (final ? weekAdvice(totals) : info(lesson(row))) +
      (retry ? info(t('beforeRetry', retry)) : '') +
      (final ? primary('share', t('shareWeek'), 8) + action('again', t('nextTry'), 'week-alt') +
        action('season', t('nextSeason'), 'week-alt') : primary('next', t('tomorrow', { n: run.day }))) +
      (row.day > 1 ? action('retry', t('tryDay', { n: row.day }), 'week-alt') : '') +
      '<details class="week-ledger"><summary>' + (final ? t('dayBooks', { n: row.day }) : t('books')) +
      '</summary>' + (final ? info(lesson(row)) : '') + ledger(row) + '</details>';
  }
  function panel(terms) {
    if (selling) return title(t('serving')) + action('skip', t('skipSale'), 'week-alt');
    switch (stage) {
      case 'broken': return action('reset', t('replayWeek'), 'week-alt');
      case 'invite': return title(t('market')) + info(t('rivalWeek', { n: rival.cash })) + primary('accept', t('playWeek'), 8);
      case 'welcome': return title(t('firstSale')) + info(t('firstTask')) + primary('cook', t('cookTwo'), 3);
      case 'serve': return title(t('hotTitle')) + info(t('hotHint')) + primary('trade', t('serve'), 2);
      case 'offer': return offers(terms);
      case 'plan': return planning(terms);
      case 'report': return report();
    }
  }
  function showScene(arrive) {
    const done = stage === 'report';
    const day = getDay();
    const row = done ? last() : null;
    const actions = selling ? [...(row.deal ? ['deal'] : []), ...(day === 1 ? ['sale'] : row.visits)] : [];
    const batch = selling ? row.plan.cook - (row.plan.order ? WEEK[day - 1].order.count : 0) : stage === 'serve' ? 2 : stage === 'plan' ? plan.cook : 0;
    const who = (day - 1) % 3;
    stopDrawing?.();
    stopDrawing = drawMarket(host.querySelector('canvas'), {
      day, who, done, actions, batch, arrive, cooking: stage === 'serve',
      tally(units, delivered) {
        const payment = row.start + row.collected - row.purchase - row.advertising - row.investment +
          units * plan.price + (delivered ? row.deal - row.credit : 0);
        const update = (selector, value) => {
          const element = host.querySelector(selector);
          if (element.textContent !== String(value)) element.textContent = value;
        };
        update('.cash-pill b', payment);
        update('.week-stock span:nth-child(2) b', batch - units);
        update('.week-stock span:last-child b', units + (delivered ? WEEK[day - 1].order.count : 0));
      },
      welcome: stage === 'welcome', queue: day > 1 && !done,
      pot: run.pot || plan.upgrade, ad: plan.ad, order: plan.order && !done,
      flour: stage === 'serve' ? 0 : run.stock.length,
      won: !selling && done && marketSuccess(run),
      labels: { price: t('costly'), empty: t('soldOut'), deal: t(row?.credit ? 'onCredit' : 'paidOrder'),
        sale: '+' + (day === 1 ? 8 : plan.price) },
    }, finishSale);
  }
  function renderWeek(focus = false, arrive = false) {
    const day = getDay();
    const reportMode = stage === 'report';
    const terms = reportMode ? null : marketTerms(run, plan);
    const cash = selling ? last().start + last().collected - last().purchase - last().advertising - last().investment : terms?.opening ?? run.cash;
    const flour = stage === 'serve' ? 0 : run.stock.length;
    const thought = day === 1 ? t(stage === 'serve' ? 'hot' : 'firstWords') : t('thought' + day);
    const stat = (i, label, value) => '<span>' + icon(i) + '<b>' + value + '</b><small>' + t(label) + '</small></span>';
    host.innerHTML = '<header><div class="market-logo">' + icon(2) + '<b>' + t('title') + '</b></div><div>' +
      action('lang', t('language')) + action('menu', '☰', 'menu-round', 'aria-label="' + t('menu') + '"') + '</div></header>' +
      '<main class="week-world"><section class="week-stage"><div class="streetscape"><canvas aria-hidden="true"></canvas>' +
      '<div class="week-hud"><b>' + t('marketDay', { n: day }) + '</b>' + action('books', icon(0) + '<b>' + cash + '</b>', 'cash-pill',
        'aria-label="' + t('money') + ' ' + cash + ' · ' + t('weekBooks') + '"') + '</div>' +
      (!reportMode ? '<div class="customer-says">' + thought + '</div>' : '') + '</div>' +
      '<div class="week-stock">' + stat(1, 'bag', flour) + stat(2, 'food', stage === 'serve' ? 2 : 0) +
      (reportMode ? stat(6, 'sold', selling ? 0 : last().units + (plan.order ? WEEK[day - 1].order.count : 0)) :
        '<span>' + icon(6) + '<b>' + (day === 1 ? t('oneBuyer') : t('buyers', { n: terms.visitors.length })) + '</b></span>') + '</div>' +
      '<div class="week-goal">' + icon(8) + '<div><b>' + t('dailyHome') + '</b>' +
      '<progress max="' + MARKET_TARGET + '" value="' + cash + '" aria-label="' + t('toGoal', { n: cash, goal: MARKET_TARGET }) + '"></progress></div></div></section>' +
      '<section class="week-panel">' +
      (error || services.failed() ? '<p class="notice" role="alert">' + t(error || 'storage') + '</p>' : '') +
      (terms?.collected ? '<p class="week-news">' + t('collect', { n: terms.collected }) + '</p>' : '') +
      (run.regular && terms ? '<p class="week-news">' + t('regular') + '</p>' : '') +
      panel(terms) + '</section></main><footer>' + action('books', t('weekBooks')) + action('guide', t('how')) +
      action('cup', t('cupPlay')) + '</footer><p class="note sample">' + t('marketSample') + '</p><div class="note sample" id="offline-status"></div>';
    showScene(arrive);
    status();
    if (focus) {
      const heading = host.querySelector('h1');
      if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
      host.scrollIntoView({ block: 'start' });
    }
  }
  function finishSale() {
    if (!selling) return;
    selling = false;
    bell(last().profit > 0);
    renderWeek(true);
  }
  function changePlan(name) {
    const copy = { ...plan };
    if (['order','upgrade','ad'].includes(name)) {
      copy[name] = !copy[name];
      const terms = marketTerms(run, copy);
      const needed = Math.max(0, terms.reserved - run.stock.length);
      if (terms.maxBuy < needed) { error = 'needs'; return; }
      copy.buy = Math.max(needed, Math.min(terms.maxBuy, copy.buy));
      copy.cook = Math.max(terms.reserved, Math.min(run.stock.length + copy.buy, copy.cook));
    } else if (name.startsWith('price')) {
      priceChosen = true;
      copy.price = Number(name.slice(-1));
    } else {
      const field = name.slice(0, -1);
      copy[field] += name.endsWith('+') ? 1 : -1;
      if (field === 'buy') copy.cook = Math.min(copy.cook, run.stock.length + copy.buy);
    }
    if (validMarketPlan(run, copy)) plan = copy;
  }
  function menu() {
    const download = document.querySelector('#embedded-game') ? '' :
      '<a download="Bell Run.html" href="./bell-run.html">' + t('downloadGame') + '</a>';
    dialog(t('menu'), '<div class="market-menu">' + (rival ? action('solo', t('returnWeek')) : '') +
      action('enter', t('ticketEntry')) + action('ride', t('rideGame')) + action('cup', t('cupPlay')) + action('season', t('nextSeason')) +
      action('audio', t(sound() ? 'mute' : 'unmute')) + action('reset', t('replayWeek')) + download + '</div>');
  }
  function share() {
    const code = 'MW1-' + encodeMarket(run);
    const link = /^https?:$/.test(location.protocol) ? location.href.split('#')[0] + '#' + code : code;
    const message = t('inviteWeek', { cash: run.cash, short: run.short }) + '\n' + link;
    dialog(t('shareWeek'), info(t('shareDetails')) + '<textarea readonly aria-label="' + t('shareWeek') + '"></textarea>' +
      (navigator.share ? primary('native', t('native')) : '') + action('copy', t('copy'), 'week-alt') +
      (document.querySelector('#embedded-game') ? action('file', t('offlineFile'), 'week-alt') : '') +
      '<p role="status"></p>');
    document.querySelector('#sheet textarea').value = message;
  }
  async function handleWeek(event) {
    const el = event.target.closest('[data-market]');
    if (!el) return;
    const name = el.dataset.market;
    if ((get(key) || '') !== saved) { refresh(); return; }
    if (name === 'skip') { finishSale(); return; }
    if (selling) finishSale();
    error = '';
    switch (name) {
      case 'lang': language(); renderWeek(); return;
      case 'menu': menu(); return;
      case 'audio': toggleSound(); menu(); return;
      case 'enter': case 'ride': case 'cup': case 'solo': classic(name); return;
      case 'season': season(); return;
      case 'guide': dialog(t('how'), info(t('guideWeek')) + info(t('practice'))); return;
      case 'books': dialog(t('weekBooks'), run.log.length ? run.log.map(row =>
        '<details class="week-ledger"' + (row === last() ? ' open' : '') + '><summary>' +
        t('marketDay', { n: row.day }) + ' · ' + t('profit') + ' ' + row.profit + '</summary>' + ledger(row) + '</details>').join('') : info(t('emptyBooks'))); return;
      case 'reset': dialog(t('confirmWeek'), primary('again', t('replayWeek'))); return;
      case 'again': case 'accept': close(); startWeek(); renderWeek(true); return;
      case 'cook': stage = 'serve'; bell(); break;
      case 'options': stage = 'offer'; break;
      case 'plan': stage = 'plan'; break;
      case 'trade':
        run = tradeMarket(run, plan);
        stage = 'report';
        selling = !reduced.matches && plan.cook > 0;
        if (!selling) bell();
        break;
      case 'retry':
        retry = last();
        plan = { ...retry.plan };
        run = replayMarket(encodeMarket(run).slice(0, -3));
        stage = run.day >= 3 ? 'offer' : 'plan';
        break;
      case 'next':
        retry = null;
        plan = marketPlan(run);
        stage = run.day >= 3 ? 'offer' : 'plan';
        break;
      case 'share': share(); return;
      case 'file': services.playableInvite('MW1-' + encodeMarket(run)); return;
      case 'native': case 'copy': {
        const field = document.querySelector('#sheet textarea');
        const statusBox = document.querySelector('#sheet [role=status]');
        try {
          if (name === 'native') await navigator.share({ text: field.value });
          else {
            await navigator.clipboard.writeText(field.value);
            statusBox.textContent = t('copied');
          }
        } catch (e) {
          if (e.name !== 'AbortError') {
            field.select();
            statusBox.textContent = t('manual');
          }
        }
        return;
      }
      default:
        changePlan(name);
        saveWeek();
        renderWeek();
        host.querySelector('[data-market="' + name + '"]')?.focus({ preventScroll: true });
        return;
    }
    saveWeek();
    renderWeek(true, name === 'next');
  }
  function storageChanged(event) {
    if (event.key === services.prefix + key) refresh();
  }
  loadWeek();
  document.addEventListener('click', handleWeek);
  window.addEventListener('storage', storageChanged);
  renderWeek(false, true);
  return () => {
    stopDrawing?.();
    document.removeEventListener('click', handleWeek);
    window.removeEventListener('storage', storageChanged);
    host.replaceChildren();
  };
}
