import { drawMarket } from './market-scene.js';
import { mountMarket } from './market.js';
import { marketWords } from './market-words.js';
import { replayMarket } from './market-model.js';
import { DAYS, COST, CUP, GRANT, closingBooks, turningPoint, ROUTES, offer, dispatch, replay, HOME, homeCoins, reachable, ticket, readTicket, keyMove } from './model.js';
import { words } from './words.js';

const art = { stall: './stall.webp', ride: './ride.webp', tray: './tray.webp', payday: './payday.webp' };
const root = document.querySelector('#game');
const sheet = document.querySelector('#sheet');
const prefix = 'mv-bell-run-v3:';
const ram = new Map();
let storageFailed = false;
function get(key) {
  try { return storageFailed ? ram.get(key) : localStorage.getItem(prefix + key); }
  catch { storageFailed = true; return ram.get(key); }
}
function put(key, value) {
  ram.set(key, value);
  try { if (!storageFailed) localStorage.setItem(prefix + key, value); }
  catch { storageFailed = true; }
}
let sound = get('sound') === 'on';
let audio;
function bell(double = false) {
  if (!sound || !window.AudioContext) return;
  try {
    audio ||= new AudioContext();
    audio.resume().catch(() => {});
    const at = audio.currentTime;
    for (const delay of double ? [0, .14] : [0]) {
      for (const [frequency, amplitude] of [[1046, .055], [2512, .02]]) {
        const tone = audio.createOscillator(), gain = audio.createGain();
        tone.frequency.value = frequency;
        gain.gain.setValueAtTime(.0001, at + delay);
        gain.gain.exponentialRampToValueAtTime(amplitude, at + delay + .007);
        gain.gain.exponentialRampToValueAtTime(.0001, at + delay + .42);
        tone.connect(gain); gain.connect(audio.destination);
        tone.start(at + delay); tone.stop(at + delay + .43);
        tone.onended = () => { tone.disconnect(); gain.disconnect(); };
      }
    }
  } catch { /* The visual delivery feedback also works without audio. */ }
}
let lang = get('lang') === 'sw' ? 'sw' : 'en';
function t(key, vars = {}) {
  const text = (marketWords[key] || words[key])[lang === 'sw' ? 1 : 0].replace(/\{(\w+)\}/g, (_, name) => String(vars[name]));
  return lang === 'en' ? text.replace(/\b1 ((?:extra )?)(trays|coins)\b/g, (_, extra, noun) => '1 ' + extra + noun.slice(0, -1)) : text;
}
function scopeInfo(id) {
  if (Object.hasOwn(ROUTES, id)) return { route: id, start: '', other: null };
  const { state, kind } = readTicket(id);
  return { route: state.route, start: kind === 'race' ? '' : state.moves.slice(0, 3), other: kind === 'relay' ? null : state };
}
let id = get('active') || 'A';
let info;
try { info = scopeInfo(id); } catch { id = 'A'; info = scopeInfo(id); }
let state;
let saved;
let prior;
let rewindRun = null;
let selected;
let message = '';
let offlineStatus = '';
let outgoing = '';
let incoming = '';
function defaultLoad() {
  if (state.moves.length === DAYS) return 0;
  return offer(state).capacity ? null : 0;
}
function boardKey() { return 'board:' + info.route + ':' + info.start; }
function board() {
  try {
    const list = JSON.parse(get(boardKey()) || '[]');
    return list.filter(moves => moves.length === DAYS && moves.startsWith(info.start)).map(m => replay(info.route, m));
  } catch { return []; }
}
function load() {
  info = scopeInfo(id);
  rewindRun = null;
  saved = get('run:' + id) || '';
  try {
    const record = JSON.parse(saved);
    if (!record.moves.startsWith(info.start)) throw new Error('prefix');
    const round = ROUTES[info.route].round;
    if (round && info.other && !info.start && Object.hasOwn(ROUTES, record.route) && ROUTES[record.route].round === round) {
      info.route = record.route;
    }
    state = replay(info.route, record.moves);
    if (record.original?.length === DAYS && record.original.startsWith(info.start)) {
      const original = replay(info.route, record.original);
      const { before } = turningPoint(original, info.start.length);
      if (before && state.moves.startsWith(before.moves)) rewindRun = { original, index: before.moves.length };
    }
    prior = record.prior?.length === DAYS && record.prior.startsWith(info.start) ? replay(info.route, record.prior) : null;
  } catch {
    state = replay(info.route, info.start);
    prior = board()[0] || null;
  }
  selected = defaultLoad();
}
function save() {
  saved = JSON.stringify({ route: info.route, moves: state.moves, original: rewindRun?.original.moves, prior: prior?.moves || '' });
  put('run:' + id, saved);
  if (state.moves.length === DAYS && homeCoins(state) === HOME) {
    const results = [...board().filter(r => r.moves !== state.moves), state]
      .sort((a, b) => b.delivered - a.delivered).slice(0, 3);
    put(boardKey(), JSON.stringify(results.map(r => r.moves)));
  }
}
function freshView() {
  if ((get('run:' + id) || '') === saved) return true;
  load(); message = 'otherTab'; render(); return false;
}
function activate(newId, newAttempt = false) {
  if (location.hash && location.hash !== '#' + newId) history.replaceState(null, '', location.href.split('#')[0]);
  id = newId; put('active', id);
  if (Object.hasOwn(ROUTES, id)) put('solo', id);
  load();
  if (newAttempt && state.moves.length === DAYS) restart();
  closeSheet(); render();
}
function restart() {
  rewindRun = null;
  prior = board()[0] || null;
  state = replay(info.route, info.start); save(); selected = defaultLoad();
}
function button(action, text, cls = 'secondary') {
  return '<button type="button" class="' + cls + '" data-action="' + action + '">' + text + '</button>';
}
function track() {
  return '<div class="track" role="img" aria-label="' + t('track') + ': ' + state.moves.split('').join(', ') + '">' +
    Array.from({ length: DAYS }, (_, i) => '<span aria-hidden="true" class="stop ' +
      (i < state.moves.length ? 'fill' : i === state.moves.length ? 'now' : '') + (i === 3 ? ' payday-stop' : '') + '">' +
      (state.days[i]?.spent === 0 ? '❄' : state.moves[i] ?? (i === state.moves.length ? '●' : '·')) + '</span>').join('') + '</div>';
}
let stopDelivery;
let deliveryView;
function drawDelivery(ride) {
  stopDelivery?.();
  const end = state.moves.length === DAYS;
  deliveryView = {
    day: 1, who: state.moves.length % 3, ride, arrive: !end, done: end,
    order: !end, pot: ROUTES[info.route].choice === 'pot',
    flour: !end && offer(state).capacity, batch: selected || 0,
    welcome: state.moves.length === 0, won: Boolean(root.querySelector('.champion')),
    cold: !end && offer(state).capacity === 0,
  };
  stopDelivery = drawMarket(root.querySelector('.scene canvas'), deliveryView);
}
function scene() {
  const end = state.moves.length === DAYS;
  const last = state.days.at(-1);
  const round = ROUTES[info.route].round;
  const won = end && round && !info.start && homeCoins(state) === HOME &&
    state.delivered === Math.max(...['float', 'pot'].map(choice => reachable(replay(CUP[round][choice], ''))));
  const canPass = state.moves.length === 3 && !info.start && !info.other;
  const sceneAction = canPass ? button('handoff', t('invite') + ' →', 'pass-flag') :
    '<span class="load-count" aria-label="' + t('packed', { n: state.delivered }) + '"><img src="' + art.tray + '" alt=""> × ' + state.delivered + '</span>';
  return '<section class="scene"><canvas aria-hidden="true"></canvas>' +
    '<div class="scene-top"><span class="pill">' + (end ? t('complete') : t('morning', { n: state.moves.length + 1 })) +
    '</span><span class="pill coin"><i aria-hidden="true"></i>' + t('tin', { n: end ? last.close : state.cash }) + '</span></div>' +
    (!end ? '<span class="speech">' + (last?.paidNext ? t('payday', { n: last.paidNext }) : t('wanted', { n: offer(state).school })) + '</span>' : '') +
    (won ? '<div class="champion"><b aria-hidden="true">★</b> ' + t(round === 'heat' ? 'heatWin' : 'cupWin') + '</div>' : '') +
    '<div class="cargo" aria-hidden="true"></div><div class="scene-bottom">' + track() + sceneAction + '</div></section>';
}
function schedule(routeId = info.route) {
  const route = ROUTES[routeId];
  return '<details><summary>' + t('schedule') + '</summary><p class="note">' + t('everyone') +
    '</p><table><thead><tr><th>' + t('day') + '</th><th>' + t('school') + '</th><th>' + t('stall') +
    '</th></tr></thead><tbody>' + route.school.map((s, i) => '<tr><td>' + (i === 3 ? t('paying', { n: i + 1 }) : i + 1) + '</td><td>' + s +
    '</td><td>' + route.stall[i] + '</td></tr>').join('') + '</tbody></table></details>';
}
function payMorning() { return state.moves.length < 3 ? 4 : 7; }
function preview() {
  const hasLoad = selected !== null;
  const r = hasLoad ? dispatch(state, selected).days.at(-1) : null;
  const d = payMorning();
  const next = r ? r.close + r.paidNext : 0;
  let outcome = '';
  if (r) {
    if (state.moves.length === DAYS - 1) outcome = t('lastPay', { cash: r.close, due: r.owed });
    else if (r.paidNext) outcome = t('nextPay', { cash: next, close: r.close, due: r.paidNext });
    else outcome = t('nextTin', { cash: next, n: Math.min(ROUTES[info.route].limit, Math.floor(next / COST)) });
  }
  return '<div class="allocation"><div class="order school"><b>' + (r ? t('bikePlan', { n: r.bike }) : t('school')) +
    '</b><small>' + (r ? t('due', { n: r.invoice, d }) : t('shortDue', { d })) + '</small></div>' +
    '<div class="order"><b>' + (r ? t('stallPlan', { n: r.stall }) : t('stall')) + '</b><small>' +
    (r ? t('now', { n: r.takings }) : t('shortNow')) + '</small></div></div>' +
    '<p class="terms">' + (outcome || t('perTray') + ' · ' + t('priceHint')) + '</p>';
}
function dispatchLabel() {
  if (selected === null) return t('pickFirst');
  if (!offer(state).capacity) return t('skipCold');
  if (!selected) return t('counterOnly');
  return t(selected === 1 ? 'dispatchOne' : 'dispatch', { n: selected });
}
function relayGoal(s) { return reachable(s) - s.delivered; }
function live() {
  const day = state.moves.length;
  const { capacity, school, stall } = offer(state);
  const max = Math.min(capacity, school);
  const last = state.days.at(-1);
  const target = info.start && day === 3 ? t('nextGoal', { more: relayGoal(state) }) :
    info.other && !day ? t('rivalTarget', { n: info.other.delivered }) + ' ' + t('homeBrief') : !day ? t('aim') : t('homeBrief');
  const context = last && !(info.start && day === 3) ? '<p class="notice">' +
    t('receipt', { n: last.bike, s: last.stall }) + '</p>' : '';
  if (!capacity) return '<p class="eyebrow">' + t('route' + info.route) + '</p><h1>' + t('still') +
    '</h1><p>' + t('creditWait', { n: state.owed, d: payMorning() }) + '</p>' +
    button('trade', t(day < 3 ? 'skipCold' : 'finishNow'), 'primary') + schedule();
  return '<div class="row brief"><span class="eyebrow">' + t('route' + info.route) + '</span><small>' +
    t('buyerCount', { n: stall }) + '</small></div><h1>' + t('firstPrompt') + '</h1>' +
    (rewindHint() || '<p class="goal">' + target + '</p>') +
    '<div class="picker" role="group" aria-label="' + t('load') + '">' +
    Array.from({ length: max + 1 }, (_, n) => '<button class="pick" data-pick="' + n +
      '" aria-pressed="' + (selected === n) + '" aria-label="' + t('bikePlan', { n }) + '">' +
      '<span class="tray-pile" aria-hidden="true">' + Array.from({ length: n }, () => '<img src="' + art.tray +
      '" alt="">').join('') + '</span><b>' + n + '</b></button>').join('') + '</div>' +
    '<div class="forecast" aria-live="polite">' + preview() + '</div>' +
    '<button class="primary" data-action="trade"' + (selected === null ? ' disabled' : '') + '>' + dispatchLabel() + '</button>' +
    context + (!day && !info.other && !ROUTES[info.route].round ? button('cup', t('cupPlay'), 'cup-link') : '') + schedule();
}
function comparison(other, friend) {
  const d = [...state.moves].findIndex((c, i) => c !== other.moves[i]);
  let line = d < 0 ? t(friend ? 'same' : 'sameSelf') : t(friend ? 'split' : 'splitSelf',
    { d: d + 1, a: state.moves[d], b: other.moves[d] });
  if (d >= 0 && d < DAYS - 1) {
    const a = state.days[d], b = other.days[d];
    line += ' ' + t('consequence', { a: a.close + a.paidNext, b: b.close + b.paidNext });
  }
  const delta = state.delivered - other.delivered;
  let verdict;
  if (homeCoins(state) < HOME) verdict = t(friend ? 'rankMiss' : 'selfHome', { n: HOME - homeCoins(state) });
  else if (!delta) verdict = t(friend ? 'tie' : 'selfTie', { n: state.delivered });
  else verdict = t(friend ? (delta > 0 ? 'ahead' : 'behind') : (delta > 0 ? 'selfUp' : 'selfDown'), { n: Math.abs(delta) });
  return '<p class="verdict">' + verdict + '</p><details class="compare"><summary>' + t('factor') + '</summary>' +
    '<table><tr><th></th><th>' + t('total') + '</th><th>' + t('rankHome') +
    '</th></tr><tr><th>' + t('you') + '</th><td>' + state.delivered + '</td><td>' + homeCoins(state) +
    '/4</td></tr><tr><th>' + t(friend ? 'yourFriend' : 'localBest') + '</th><td>' + other.delivered + '</td><td>' +
    homeCoins(other) + '/4</td></tr></table><p>' + line + '</p></details>';
}
function standings() {
  const rows = board();
  let place = 0;
  if (!rows.length) return '<p class="note">' + t('noBest') + '</p>';
  return '<details><summary>' + t('localBest') + '</summary><table><tr><th>' + t('rank') +
    '</th><th>' + t('total') + '</th><th>' + t('loads') + '</th></tr>' +
    rows.map((r, i) => {
      if (!i || rows[i - 1].delivered !== r.delivered) place = i + 1;
      return '<tr><td>' + place + '</td><td>' + r.delivered + '</td><td>' + [...r.moves].join(' · ') + '</td></tr>';
    }).join('') + '</table></details>';
}
function savedMorning(key) {
  try {
    const record = JSON.parse(get('run:' + key));
    const moves = replay(record.route, record.moves).moves;
    return moves.length > 0 && moves.length < DAYS ? moves.length + 1 : 0;
  } catch { return 0; }
}
function cupBrief(round, rival = null) {
  const brief = CUP[round];
  const resume = rival && savedMorning(incoming);
  const options = resume ? button('accept', t('resumeCup', { d: resume }), 'primary') : ['float', 'pot'].map(choice => {
    const route = brief[choice];
    const { cash, limit } = ROUTES[route];
    const day = !rival && savedMorning(route);
    const content = '<b>' + (day ? t('resumeCup', { d: day }) + ' · ' : '') + t(choice) + '</b><small>' + t('grantTerms', { cash, n: limit }) + '</small>';
    return button('choose-' + route, content, 'grant-choice');
  }).join('');
  modal(t('grantTitle'), '<div class="cup-banner"><img src="' + (round === 'heat' ? art.stall : art.ride) + '" alt=""><strong>' + t(round) + '</strong></div>' +
    '<p>' + (rival ? t('blind', { n: rival.delivered }) + ' ' : '') + t(round === 'heat' ? 'grantStory' : 'finalStory') + '</p>' +
    '<div class="allocation"><div class="order"><small>' + t('beforeGrant') + '</small><b>' + t('tin', { n: brief.cash }) +
    '</b></div><div class="order school"><small>' + t('grant') + '</small><b>+ ' + t('tin', { n: GRANT }) + '</b></div></div>' +
    '<div class="actions">' + options + '</div><p class="note">' + t('grantGoal') + '</p>' +
    schedule(brief.float) + '<p class="note">' + t('practice') + '</p>', true);
  sheet.dataset.round = round;
}
function cupResult(route) {
  const brief = CUP[route.round];
  const options = ['float', 'pot'].map(choice => {
    const best = reachable(replay(brief[choice], ''));
    return '<div class="order' + (route.choice === choice ? ' school' : '') + '"><small>' + t(choice) +
      '</small><b>' + t('finished', { n: best }) + '</b></div>';
  }).join('');
  return '<section class="cup-summary"><b>' + t('cupScore') + '</b><div class="allocation">' + options +
    '</div><p>' + t(route.round === 'heat' ? 'cashLesson' : 'potLesson') + '</p></section>';
}
function seasonInvite() {
  const href = document.querySelector('#embedded-game') ? 'https://arnoroh.github.io/business_simulator/' : '../';
  modal(t('nextSeason'), '<div class="ticket-art"><img src="' + art.ride + '" alt=""></div><p>' +
    t('seasonIntro') + '</p><p class="note">' + t('separate') + '</p>' +
    '<a class="primary" rel="noreferrer" href="' + href + '#lang=' + lang + '">' + t('openSeason') +
    '</a><p class="note">' + t('onlineSeason') + '</p><h3>' + t('programme') +
    '</h3><p>' + t('programmeInfo') + '</p><p class="notice">' + t('practice') + '</p>');
}
function rewindHint() {
  if (!rewindRun || state.moves.length !== rewindRun.index) return '';
  const day = rewindRun.original.days[rewindRun.index];
  const outcome = rewindRun.index === DAYS - 1 ? t('thenHome', { n: homeCoins(rewindRun.original) }) :
    t('thenCook', { n: offer(dispatch(state, day.bike)).capacity });
  return '<p class="notice"><b>' + t('secondTry') + '</b> · ' + t('previous', { n: day.bike }) + ' ' + outcome + '</p>';
}
function redoResult() {
  const line = run => t('finished', { n: run.delivered }) + ' · ' + t('envelope', { n: homeCoins(run) });
  return '<div class="notice"><b>' + t('change') + '</b><p>' + line(rewindRun.original) + '</p><p>→ ' + line(state) + '</p></div>';
}
function cashReceipt() {
  const book = closingBooks(state);
  const rows = ['sales', 'cost', 'rent', 'profit', 'openingCash', 'grant', 'owed', 'close']
    .filter(key => !['rent', 'grant'].includes(key) || book[key])
    .map(key => {
      const minus = ['cost', 'rent', 'owed'].includes(key) && book[key] ? '−' : '';
      const row = key === 'profit' || key === 'close' ? '<tr class="total">' : '<tr>';
      return row + '<th scope="row">' + t(key) + '</th><td>' + minus + book[key] + '</td></tr>';
    });
  return '<details class="books"><summary>' + t('books') + '</summary><table>' + rows.join('') +
    '</table><p class="note">' + t(book.grant ? 'booksNote' : 'cashNote') + '</p></details>';
}
function result() {
  const last = state.days.at(-1);
  const other = info.other || prior;
  const route = ROUTES[info.route];
  const { target: par, before } = turningPoint(state, info.start.length);
  const retry = before && !rewindRun;
  const key = info.start || !before ? keyLine(state, 'mine') : '';
  const home = homeCoins(state);
  const met = home === HOME;
  const replayAction = button('again', t('replay'), 'link');
  const inviteAction = info.start || met ? button('out', t(info.start ? 'sendback' : route.round ? 'cupChallenge' : 'race'),
    retry && !info.start ? 'secondary' : 'primary') : button('rescue', t('handRescue'));
  const rewind = retry ? button('rewind', t('rewind', { d: before.moves.length + 1 }), info.start ? 'secondary' : 'primary') : '';
  const actions = '<div class="actions">' + (info.start ? inviteAction + rewind : rewind + inviteAction) + '</div>';
  const advance = route.round === 'heat' ? button('final', t('cupNext'), 'cup-link') :
    route.round === 'final' ? button('season', t('nextSeason'), 'cup-link') : button('cup', t('cupPlay'), 'cup-link');
  const more = (route.round ? button('other-fix', t('otherFix'), 'link') : '') +
    (route.round !== 'final' ? button('season', t('nextSeason')) : '') + replayAction;
  return '<p class="eyebrow">' + t('route' + info.route) + (route.round && !info.start ? '' : ' · ' + t(info.start ? 'joint' : 'solo')) +
    '</p><h1 class="score">' + t(met ? 'finished' : 'shortTitle', { n: met ? state.delivered : HOME - home }) +
    '</h1><p>' + (met ? t('result') : t('limitGoal', { n: state.delivered, h: home })) + '</p>' +
    (met ? '<p class="envelope">' + t('homeWin') + '</p>' : '') +
    (rewindRun ? redoResult() : '') +
    (info.other && route.round && !info.start ? '<p class="verdict">' + t('cupRival', { choice: t(ROUTES[info.other.route].choice) }) + '</p>' : '') +
    (other ? comparison(other, Boolean(info.other)) : '') +
    (info.start && key ? '<p class="key-move">' + key + '</p>' : '') +
    actions + advance + (info.start ? legs(state) : '') +
    (!info.start && route.round ? cupResult(route) : '') +
    cashReceipt() +
    (!info.start && key ? '<details><summary>' + t('keyTitle') + '</summary><p class="key-move">' + key + '</p></details>' : '') +
    (before || !route.round || info.start ? '<p class="notice"><b>' + t('routePar', { n: par }) + '</b><br>' +
      (before ? t('retryDay', { d: before.moves.length + 1 }) : t('perfect')) + '</p>' : '') +
    '<div class="actions">' + more + '</div>' +
    '<div class="allocation"><div class="order"><small>' + t('closeTin') + '</small><b>' +
    t('tin', { n: last.close - home }) + '</b></div><div class="order"><small>' + t('arrival') + '</small><b>' +
    t('tin', { n: last.owed }) + '</b></div></div>' + standings() +
    button('next', t('next', { name: t('route' + (info.route === 'A' ? 'B' : 'A')) }), 'link');
}
function render(ride = false) {
  document.documentElement.lang = lang;
  document.title = t('title');
  if (unmountWeek) return;
  root.innerHTML = '<header><div class="brand"><b aria-hidden="true">↗</b>' + t('title') + '</div>' +
    '<div class="top-tools"><button class="audio-toggle" data-action="sound" aria-pressed="' + sound +
    '" aria-label="' + t('sound') + '" title="' + t(sound ? 'mute' : 'unmute') + '">' +
    (sound ? '♫' : '♪') + '</button>' + button('lang', t('language'), 'link') + '</div></header><main class="layout">' + scene() +
    '<div class="controls">' + (storageFailed || message ? '<p class="notice" role="status">' + t(message || 'storage') + '</p>' : '') +
    (state.moves.length === DAYS ? result() : live()) + '</div></main><footer>' +
    button('market', t('market'), 'link') + button('how', t('how'), 'link') + button('enter', t('ticketEntry'), 'link') +
    (id.length > 1 ? button('home', t('soloBack'), 'link') : '') + '</footer><p class="note sample">' + t('sampleDetail') + '</p><div id="offline-status" class="note sample" role="status"></div>';
  drawDelivery(ride);
  showOfflineStatus();
}
function closeSheet() { if (sheet.open) sheet.close(); }
function modal(title, content, receiver = false) {
  delete sheet.dataset.round;
  sheet.innerHTML = (receiver ? '<div class="sheet-lang">' + button('invite-lang', t('language'), 'link') + '</div>' : '') +
    '<div class="sheet-head"><h2 id="sheet-title">' + title +
    '</h2><button class="close" data-action="close" aria-label="' + t('back') + '">×</button></div>' + content;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
function enterTicket(error = false) {
  modal(t('ticketEntry'), '<form id="ticket-form"><label for="code">' + t('paste') +
    '</label><input id="code" name="code" placeholder="BR3-A-…" autocomplete="off" maxlength="2048" required>' +
    (error ? '<p role="alert">' + t('bad') + '</p>' : '') + '<button class="primary">' + t('open') + '</button></form>');
}
function inspect(value) {
  let parsed;
  try { parsed = readTicket(value); } catch { enterTicket(true); return; }
  incoming = value;
  const s = parsed.state, relay = parsed.kind === 'relay', returned = parsed.kind === 'return';
  const round = ROUTES[s.route].round;
  if (round && parsed.kind === 'race') {
    cupBrief(round, s);
    return;
  }
  const base = replay(s.route, s.moves.slice(0, 3));
  const line = relay ? t('relayTarget', { n: s.delivered, more: relayGoal(s) }) : returned ?
    t('returnLine', { first: base.delivered, last: s.delivered - base.delivered, n: s.delivered }) :
    t('rivalTarget', { n: s.delivered }) + ' ' + t('envelope', { n: homeCoins(s) });
  if (returned) {
    const home = homeCoins(s);
    modal(t('returnTitle'), '<div class="ticket-art"><img src="' + art.ride + '" alt=""></div>' +
      '<p class="eyebrow">' + t('teamPhoto') + ' · ' + t('route' + s.route) + '</p>' +
      '<p class="score">' + t('finished', { n: s.delivered }) + '</p><p>' +
      t(home === HOME ? 'receiptLine' : 'shortLine', { n: s.delivered, h: home, gap: HOME - home }) +
      '</p>' + legs(s) + (s.days[2].paidNext ? '<p class="note">' + t('payCredit', { c: s.days[2].paidNext }) + '</p>' : '') +
      (keyLine(s, 'their') ? '<p class="key-move">' + keyLine(s, 'their') + '</p>' : '') +
      button('return-card', t('voteBack'), 'primary'), true);
    return;
  }
  modal(t(relay ? 'relayTitle' : 'raceTitle'), '<div class="ticket-art"><img src="' +
    (relay && s.days.at(-1)?.paidNext ? art.payday : art.stall) + '" alt=""></div><p class="eyebrow">' +
    t('route' + s.route) + ' · ' + t(relay ? 'relayPreview' : 'routePreview') + '</p><p>' + line + '</p>' +
    (relay ? '<p class="note">' + t('relayMoney', { cash: s.cash }) + '</p>' : '') +
    button('accept', t(relay ? 'takePart' : 'raceStart'), 'primary') + '<p class="note">' + t('restore') + '</p>', true);
}
function legs(s) {
  const first = replay(s.route, s.moves.slice(0, 3));
  return '<div class="allocation"><div class="order school"><small>' + t('legOne') + '</small><b>' +
    t('finished', { n: first.delivered }) + '</b></div><div class="order"><small>' + t('legTwo') +
    '</small><b>' + t('finished', { n: s.delivered - first.delivered }) + '</b></div></div>';
}
// One sentence that credits the second rider's decisive choice (model.js keyMove).
function keyLine(s, voice) {
  const k = homeCoins(s) === HOME ? keyMove(s) : null;
  if (!k) return '';
  const key = { mine: 'keyMine', their: 'keyTheir', text: 'keyText' }[voice] + (k.kind === 'home' ? 'Home' : '');
  return t(key, { d: k.morning, s: k.sold, e: k.next, k: k.more });
}
function sharedText() {
  const { state: s, kind } = readTicket(outgoing);
  if (kind === 'race' && ROUTES[s.route].round) return t('grantRace', { n: s.delivered });
  const line = t(kind === 'relay' ? 'legInvite' : kind === 'race' ? 'raceInvite' : 'teamShort',
    { n: kind === 'relay' ? relayGoal(s) : s.delivered, h: homeCoins(s) });
  const key = kind === 'return' ? keyLine(s, 'text') : '';
  return key ? line + ' ' + key : line;
}
function publicLink() {
  if (!/^https?:$/.test(location.protocol) || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) return '';
  const url = new URL(location.href);
  url.search = ''; url.hash = outgoing;
  return url.href;
}
async function postcard(code) {
  const { state: run, kind } = readTicket(code);
  const isRelay = kind === 'relay';
  const base = replay(run.route, run.moves.slice(0, 3));
  const canvas = document.createElement('canvas');
  canvas.width = 800; canvas.height = 840;
  const ctx = canvas.getContext('2d');
  const picture = new Image();
  picture.src = isRelay ? (run.days.at(-1).paidNext ? art.payday : art.stall) : run.delivered ? art.ride : art.stall;
  await picture.decode();
  const crop = Math.min(picture.height, picture.width * .55);
  ctx.drawImage(picture, 0, (picture.height - crop) * .55, picture.width, crop, 0, 0, 800, 440);
  const glow = ctx.createLinearGradient(0, 300, 0, 440);
  glow.addColorStop(0, 'transparent'); glow.addColorStop(1, '#123647cb');
  ctx.fillStyle = glow; ctx.fillRect(0, 300, 800, 140);
  ctx.fillStyle = '#fffae8'; ctx.fillRect(0, 440, 800, 400);
  function label(text, x, y, size, color, weight = 750, max = 710) {
    ctx.fillStyle = color; ctx.font = weight + ' ' + size + 'px system-ui, sans-serif';
    ctx.fillText(text, x, y, max);
  }
  ctx.fillStyle = '#124940'; ctx.fillRect(32, 30, 365, 54);
  label(t('title'), 55, 67, 33, '#fff8d9', 850, 320);
  const challenge = kind === 'race' && ROUTES[run.route].round;
  label(t(challenge || 'route' + run.route), 40, 416, 40, 'white', 900);
  label(t(isRelay ? 'atPayday' : kind === 'return' ? 'teamPhoto' : 'finishHeading').toUpperCase(), 42, 495, 25, '#167667');
  label(isRelay ? t('addGoal', { n: relayGoal(run) }) : t('finished', { n: run.delivered }),
    38, 577, isRelay ? 62 : 83, '#133b48', 900);
  const line = isRelay ? t('sharedTin', { n: run.cash }) + ' · ' + t('packed', { n: run.delivered }) :
    kind === 'return' ? t('legOne') + ' ' + base.delivered + '  +  ' + t('legTwo') + ' ' + (run.delivered - base.delivered) :
    challenge ? t('grantTitle') : t('result');
  label(line, 42, 631, 30, '#294956');
  label(isRelay ? t('homeBrief') : t('envelope', { n: homeCoins(run) }), 42, 687, 32, '#705010');
  ctx.strokeStyle = '#96ae9a'; ctx.setLineDash([12,9]); ctx.beginPath(); ctx.moveTo(20,722); ctx.lineTo(780,722); ctx.stroke();
  label(t('ticketLabel').toUpperCase(), 42, 770, 22, '#356758');
  label(code, 42, 817, 39, '#163b45', 850);
  return canvas;
}
function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function saveCard(code) {
  const canvas = await postcard(code);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .82));
  if (blob) saveBlob(blob, code + '.jpg');
}
function sharePanel(rescue = false) {
  const shared = rescue ? replay(info.route, state.moves.slice(0, 3)) : state;
  outgoing = ticket(shared, Boolean(info.start));
  const link = publicLink();
  const text = sharedText() + '\n' + outgoing + (link ? '\n' + link : '');
  modal(t(shared.moves.length === 3 ? 'invite' : info.start ? 'sendback' : 'race'),
    '<div class="postcard-preview"></div>' + (shared.moves.length === 3 ? button('pass-phone', t('samePhone')) : '') + '<p>' + t(link ? 'shareOnline' : 'shareHelp') +
    '</p><label for="invite-text">' + t('ticketLabel') + '</label><textarea id="invite-text" readonly></textarea>' +
    '<div class="actions">' + (navigator.share ? button('native', t('native'), 'primary') : '') +
    button('copy', t('copy')) + '</div><p id="share-status" class="note" role="status"></p><details><summary>' +
    t('fallback') + '</summary>' + button('card', t('saveCard')) +
    (document.querySelector('#embedded-game') ? button('file', t('offlineFile')) + '<p class="note">' + t('fileHint') + '</p>' : '') + '</details>');
  sheet.querySelector('textarea').value = text;
  const preview = sheet.querySelector('.postcard-preview');
  postcard(outgoing).then(canvas => { canvas.setAttribute('aria-hidden', 'true'); preview.append(canvas); }).catch(() => {});
}
// Export a blank game shell. Only the chosen ticket enters the new file.
function playableInvite(code = outgoing) {
  const doc = document.implementation.createHTMLDocument(t('title'));
  for (const element of document.head.querySelectorAll('meta,style')) doc.head.append(element.cloneNode(true));
  doc.documentElement.lang = lang;
  doc.body.dataset.ticket = code;
  doc.body.dataset.lang = lang;
  doc.body.innerHTML = '<div id="game"></div><dialog id="sheet" aria-labelledby="sheet-title"></dialog>';
  doc.body.append(document.querySelector('#embedded-game').cloneNode(true));
  saveBlob(new Blob(['<!doctype html>\n', doc.documentElement.outerHTML], { type: 'text/html;charset=utf-8' }), code + '.html');
}
async function handle(action) {
  if (action === 'market') showGame('market');
  else if (action === 'lang') { lang = lang === 'en' ? 'sw' : 'en'; put('lang', lang); render(); }
  else if (action === 'cache') prepareOffline();
  else if (action === 'sound') {
    sound = !sound; put('sound', sound ? 'on' : 'off'); bell(); render();
    root.querySelector('[data-action="sound"]').focus({ preventScroll: true });
  }
  else if (action === 'invite-lang') {
    lang = lang === 'en' ? 'sw' : 'en'; put('lang', lang); render();
    if (sheet.dataset.round && !incoming) cupBrief(sheet.dataset.round);
    else inspect(incoming);
  }
  else if (action === 'cup' || action === 'final') {
    incoming = '';
    cupBrief(action === 'cup' ? 'heat' : 'final');
  }
  else if (action.startsWith('choose-')) {
    const route = action.slice(-1);
    if (incoming) {
      id = incoming;
      put('active', id);
      load();
      if (!state.moves.length || state.moves.length === DAYS) {
        info.route = route;
        restart();
      }
      closeSheet();
      render();
    } else activate(route, true);
    root.querySelector('.scene').scrollIntoView();
  }
  else if (action === 'other-fix') {
    const route = ROUTES[info.route];
    activate(CUP[route.round][route.choice === 'float' ? 'pot' : 'float'], true);
    root.querySelector('.scene').scrollIntoView();
  }
  else if (action === 'season') seasonInvite();
  else if (action === 'rewind' && !rewindRun && freshView()) {
    const { before } = turningPoint(state, info.start.length);
    if (!before) return;
    rewindRun = { original: state, index: before.moves.length };
    state = before;
    selected = defaultLoad();
    save();
    render();
    root.querySelector('.scene').scrollIntoView();
    root.querySelector('.pick').focus({ preventScroll: true });
  }
  else if (action === 'how') {
    const download = document.querySelector('#embedded-game') ? '' :
      '<a href="./bell-run.html" download="Bell Run.html">' + t('downloadGame') + '</a>';
    modal(t('how'), '<ol>' + [1, 2, 3].map(n => '<li>' + t('rules' + n) + '</li>').join('') + '</ol>' + (ROUTES[info.route].round ? '<p>' + t('cupRules') + '</p>' : '') + download);
  }
  else if (action === 'trade' && state.moves.length < DAYS && selected !== null && freshView()) {
    const waiting = !offer(state).capacity;
    const sent = selected;
    state = dispatch(state, selected);
    while (waiting && state.moves.length < DAYS && !offer(state).capacity) state = dispatch(state, 0);
    save(); selected = defaultLoad(); message = ''; render(Boolean(sent));
    if (sent) bell(Boolean(state.days.at(-1).paidNext));
    const card = root.querySelector('.controls h1');
    card.tabIndex = -1; card.focus({ preventScroll: true }); card.classList.add('arrive');
  }
  else if (action === 'again' && freshView()) {
    restart(); render();
    root.querySelector('.scene').scrollIntoView();
  }
  else if (action === 'next') activate(info.route === 'A' ? 'B' : 'A', true);
  else if (action === 'home') activate(get('solo') === 'B' ? 'B' : 'A');
  else if (action === 'rescue') sharePanel(true);
  else if (action === 'out' || action === 'handoff') sharePanel();
  else if (action === 'pass-phone') inspect(outgoing);
  else if (action === 'enter') enterTicket();
  else if (action === 'close') closeSheet();
  else if (action === 'accept') activate(incoming, true);
  else if (action === 'file') playableInvite();
  else if (action === 'card' || action === 'return-card') await saveCard(action === 'card' ? outgoing : incoming);
  else if (action === 'native' || action === 'copy') {
    const field = sheet.querySelector('textarea');
    try {
      if (action === 'native') await navigator.share({ text: field.value });
      else { await navigator.clipboard.writeText(field.value); sheet.querySelector('#share-status').textContent = t('copied'); }
    } catch (e) {
      if (e.name !== 'AbortError') { field.select(); sheet.querySelector('#share-status').textContent = t('manual'); }
    }
  }
}
document.addEventListener('click', event => {
  const el = event.target.closest('button');
  if (!el) return;
  if (el.hasAttribute('data-pick')) {
    const old = selected;
    selected = Number(el.dataset.pick);
    deliveryView.batch = selected;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) drawDelivery(false);
    const cargo = root.querySelector('.cargo');
    cargo.innerHTML = Array.from({ length: selected }, () => '<img src="' + art.tray + '" alt="">').join('');
    if (selected > (old || 0)) cargo.lastElementChild?.classList.add('loading-tray');
    root.querySelectorAll('.pick').forEach(p => p.setAttribute('aria-pressed', String(p === el)));
    root.querySelector('.forecast').innerHTML = preview();
    const act = root.querySelector('[data-action="trade"]');
    act.disabled = false; act.textContent = dispatchLabel();
  } else if (el.dataset.action) handle(el.dataset.action);
});
document.addEventListener('submit', event => {
  if (event.target.id !== 'ticket-form') return;
  event.preventDefault();
  const challenge = sheet.querySelector('#code').value.match(/\bMW1-([0-9a-z]{21})\b/i);
  if (challenge) {
    try {
      const code = challenge[1].toLowerCase();
      if (replayMarket(code).day === 8) {
        history.replaceState(null, '', '#MW1-' + code);
        showGame('MW1-' + code);
        return;
      }
    } catch { enterTicket(true); return; }
  }
  const matches = sheet.querySelector('#code').value.toUpperCase().match(/\bBR[34]-[A-F]-[HRT]-[0-9A-Z]{4}\b/g) || [];
  const codes = [...new Set(matches)];
  if (codes.length !== 1) { enterTicket(true); return; }
  try { readTicket(codes[0]); } catch { enterTicket(true); return; }
  if (unmountWeek) showGame('ride');
  inspect(codes[0]);
});
function openLink(value) {
  if (value === 'cup') {
    incoming = '';
    cupBrief('heat');
    history.replaceState(null, '', location.href.split('#')[0]);
  } else if (value) inspect(value);
}
let unmountWeek;
function showGame(entry) {
  closeSheet();
  stopDelivery?.();
  unmountWeek?.();
  unmountWeek = null;
  let challenge = '';
  if (entry?.startsWith('MW1-')) {
    try {
      challenge = entry.slice(4);
      if (replayMarket(challenge).day !== 8) throw new Error('incomplete');
    } catch { challenge = ''; }
  }
  const week = entry === 'market' || challenge || (!entry && get('mode') !== 'ride' && (get('mode') === 'market' || !saved));
  root.classList.toggle('market-mode', Boolean(week));
  document.body.classList.toggle('in-market', Boolean(week));
  document.documentElement.lang = lang;
  document.title = t('title');
  if (week) {
    put('mode', 'market');
    unmountWeek = mountMarket(root, {
      t, get, put, prefix, playableInvite, dialog: modal, close: closeSheet, bell, season: seasonInvite, status: showOfflineStatus,
      failed: () => storageFailed, sound: () => sound,
      toggleSound() { sound = !sound; put('sound', sound ? 'on' : 'off'); bell(); },
      language() {
        lang = lang === 'en' ? 'sw' : 'en';
        put('lang', lang); document.documentElement.lang = lang; document.title = t('title');
      },
      classic(name) {
        if (name === 'enter') enterTicket();
        else showGame(name === 'solo' ? 'market' : name);
      },
    }, challenge);
  } else {
    put('mode', 'ride');
    load();
    render();
    if (entry && entry !== id && entry !== 'ride') openLink(entry);
  }
  if (entry && ['market','ride','cup'].includes(entry) && location.hash) {
    history.replaceState(null, '', location.href.split('#')[0]);
  }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => showGame(location.hash.slice(1)));
window.addEventListener('storage', event => {
  if (!unmountWeek && event.key === prefix + 'run:' + id && (get('run:' + id) || '') !== saved) {
    load(); message = 'otherTab'; closeSheet(); render();
  }
});
load();
if (!get('lang')) {
  const preferred = document.body.dataset.lang || navigator.language;
  if (/^sw(?:-|$)/i.test(preferred)) lang = 'sw';
}
showGame(location.hash.slice(1) || document.body.dataset.ticket);

function showOfflineStatus() {
  const box = document.querySelector('#offline-status');
  if (box) box.innerHTML = offlineStatus === 'retryCache' ? button('cache', t('retryCache'), 'link') :
    offlineStatus ? t(offlineStatus) : '';
}
async function prepareOffline() {
  offlineStatus = 'caching'; showOfflineStatus();
  try {
    const reg = await navigator.serviceWorker.register('./sw.js');
    const worker = reg.installing || reg.waiting || reg.active;
    if (!worker) throw new Error('offline');
    const changed = () => {
      if (worker.state === 'activated') offlineStatus = 'cached';
      else if (worker.state === 'redundant') offlineStatus = 'retryCache';
      showOfflineStatus();
    };
    worker.addEventListener('statechange', changed); changed();
  } catch { offlineStatus = 'retryCache'; showOfflineStatus(); }
}
if (!document.querySelector('#embedded-game') && /^https?:$/.test(location.protocol) && 'serviceWorker' in navigator) {
  prepareOffline();
}
