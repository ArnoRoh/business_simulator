// Fixed world coordinates keep the serving hand, counter, queue and shadows aligned.
const marketImages = {
  square: './square.webp', cart: './cart.webp', cook: './cook.webp',
  customers: './customers.webp', rider: './rider.webp', goods: './goods.webp',
};
const marketArt = {};
const marketFrames = [
  [0, 0, 318, 320], [322, 0, 318, 320],
  [0, 322, 318, 318], [322, 322, 318, 318],
];
const customerCenters = [[129, 336, 551, 768], [122, 333, 543, 766], [127, 336, 549, 770]];
const walkFrames = [0, 1, 2, 1];
const clampUnit = n => Math.max(0, Math.min(1, n));

export function drawMarket(canvas, view, finished) {
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scale = Math.min(2, Math.max(1, canvas.clientWidth * devicePixelRatio / 720));
  canvas.width = Math.round(720 * scale);
  canvas.height = Math.round(450 * scale);
  ctx.scale(scale, scale);
  let frame, start, last = -100, stopped = false, tallied = -1;
  const cycle = view.day === 1 ? 1080 : 710;
  const times = view.actions || [];
  const duration = times.length * cycle + 240;
  function paint(name, ...args) {
    const img = marketArt[name];
    if (img.complete && img.naturalWidth) ctx.drawImage(img, ...args);
  }
  function goods(index, x, y, size) {
    paint('goods', index % 3 * 160, Math.floor(index / 3) * 160, 160, 160, x, y, size, size);
  }
  function shadow(x, y, radius, depth) {
    ctx.fillStyle = '#652c2440';
    ctx.beginPath(); ctx.ellipse(x, y, radius, depth, 0, 0, Math.PI * 2); ctx.fill();
  }
  function person(who, pose, x, y, height, reverse = false) {
    const center = customerCenters[who][pose];
    const top = [0, 225, 450][who];
    shadow(x, y - 2, height * .27, height * .05);
    ctx.save(); ctx.translate(x, y);
    if (reverse) ctx.scale(-1, 1);
    const width = height * 180 / 222;
    paint('customers', center - 90, top, 180, 222, -width / 2, -height, width, height);
    ctx.restore();
  }
  function badge(text, x, y, color) {
    ctx.font = 'bold 25px system-ui, sans-serif';
    const width = ctx.measureText(text).width + 34;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(x - width / 2, y - 29, width, 43, 18); ctx.fill();
    ctx.fillStyle = '#fffdf1'; ctx.textAlign = 'center'; ctx.fillText(text, x, y);
  }
  function street(t) {
    paint('square', 0, -10, 720, 480);
    if (view.day === 7) {
      ctx.fillStyle = '#ffae3c22'; ctx.fillRect(0, 0, 720, 450);
    }
    const position = (t / 14 + 580) % 950;
    person(2, walkFrames[Math.floor(t / 145) % 4], 840 - position, 283, 79);
    for (let i = 0; i < 10; i++) {
      const falling = (t / 29 + i * 59) % 454;
      ctx.save();
      ctx.translate((80 + 167 * i + falling * .42 + Math.sin(falling / 25) * 15) % 730, falling);
      ctx.rotate(i + falling / 35);
      ctx.fillStyle = i % 2 ? '#f49eb8c9' : '#985fced4';
      ctx.beginPath(); ctx.ellipse(0, 0, 5, 2.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    if (view.day === 3) {
      ctx.fillStyle = '#36598633'; ctx.fillRect(0, 0, 720, 450);
      ctx.strokeStyle = '#e0f7ff99'; ctx.lineWidth = 2; ctx.beginPath();
      for (let i = 0; i < 65; i++) {
        const y = (t * .46 + i * 67) % 480;
        const x = (113 * i - y * .21 + 740) % 740;
        ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 13);
      }
      ctx.stroke();
    }
  }
  function shop(t, serving, batch) {
    shadow(214, 406, 200, 21);
    ctx.fillStyle = '#61361c52'; ctx.fillRect(55, 152, 319, 147);
    const blink = t % 3250 > 3100;
    const pose = serving ? 2 : blink ? 1 : (view.welcome && t % 4400 < 1450) || view.won ? 3 : 0;
    const lift = Math.sin(t / 385) * 2.4;
    ctx.save();
    ctx.beginPath(); ctx.rect(50, 151, 335, 151); ctx.clip();
    paint('cook', ...marketFrames[pose], pose > 1 ? 126 : 116, 161 + lift, 188, 184);
    ctx.restore();
    paint('cart', 13, 84, 405, 329);
    if (!view.cold) goods(3, 73, 218, 91);
    if (!view.cold && view.pot) goods(3, 149, 228, 82);
    for (let i = 0; i < (view.cold ? 0 : view.pot ? 6 : 3); i++) {
      const age = (t / 1370 + i / 3) % 1;
      const x = 97 + i * 25 + 9 * Math.sin(age * 5 + i);
      ctx.strokeStyle = 'rgba(255,255,255,' + (.8 * (1 - age)) + ')';
      ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, 245 - age * 63);
      ctx.quadraticCurveTo(x + 11, 236 - age * 63, x + 3, 226 - age * 63); ctx.stroke();
    }
    if (view.flour) goods(1, 0, 317, 110);
    if (view.cooking) {
      const p = clampUnit(t / 620);
      if (p < 1) {
        goods(2, 88 + 162 * p, 212 - 78 * Math.sin(p * Math.PI) + p * 35, 57);
        batch = Math.max(0, batch - 1);
      }
    }
    if (view.ad) goods(4, 346, 119 + 4 * Math.sin(t / 270), 74);
    if (view.order) goods(5, 556, 223, 148);
    if (batch > 0) {
      for (let i = 0; i < batch; i++) {
        goods(2, 234 + (i % 4) * 25 + Math.floor(i / 4) * 10, 251 - Math.floor(i / 4) * 22, 57);
      }
    }
    if (view.won) goods(8, 151, 252, 144);
  }
  function render(now) {
    if (stopped || !canvas.isConnected) return;
    if (start === undefined) start = now;
    const t = reduced ? 1800 : now - start;
    if (!reduced && t - last < 33) { frame = requestAnimationFrame(render); return; }
    last = t;
    const index = times.length ? Math.floor(t / cycle) : 0;
    const current = times[index];
    const frac = (t % cycle) / cycle;
    const selling = current === 'sale' || current === 'deal';
    const completed = times.slice(0, index + (frac > .53 ? 1 : 0));
    const served = completed.filter(a => a === 'sale').length * (view.day === 1 ? 2 : 1);
    if (times.length && completed.length !== tallied) {
      tallied = completed.length;
      view.tally?.(served, completed.includes('deal'));
    }
    street(t);
    shop(t, selling && frac > .27 && frac < .81, Math.max(0, view.batch - served));
    const who = (view.who + index) % 3;
    if (current) {
      const approach = clampUnit(frac / .34);
      const leave = clampUnit((frac - .69) / .31);
      const x = 476 + (index ? 197 * (1 - approach) : 0) + leave * 316;
      const walking = (index && frac < .34) || leave > 0;
      const pose = selling && frac >= .54 ? 3 : walking ? walkFrames[Math.floor(t / 84) % 4] : 1;
      if (index + 1 < times.length) person((who + 1) % 3, 1, 663, 387, 172);
      person(who, pose, x, 424, 225, leave > .25);
      if (frac > .25) {
        const p = clampUnit((frac - .25) / .65);
        badge(view.labels[current], 508, 182 - p * 38, selling ? '#067553' : '#993e29');
        if (selling) {
          if (p < .55) goods(2, 310 + 278 * p, 240 - 47 * Math.sin(p * 5.7), 60);
          else if (current === 'sale') goods(0, 438 - 610 * (p - .55), 276 - 95 * Math.sin((p - .55) * 7), 48);
        }
      }
    } else if (view.done) {
      person(view.who, view.won ? 3 : 1, 529, 416, 212);
    } else if (!times.length) {
      if (view.queue) person((who + 1) % 3, 1, 658, 384, 176);
      const arriving = reduced || !view.arrive ? 0 : Math.max(0, 1 - t / 720);
      person(who, arriving ? walkFrames[Math.floor(t / 110) % 4] : 1,
        498 + 264 * arriving, 421 - 3 * Math.sin(t / 404), 220);
    }
    if (view.ride) {
      const travel = clampUnit(t / 1440);
      if (travel < 1 && !reduced) {
        const x = 253 + travel * 540;
        shadow(x + 54, 435, 62, 9);
        paint('rider', x, 286 + Math.sin(travel * 28) * 2, 149, 149);
      }
    }
    if (view.won) {
      for (let i = 0; i < 38; i++) {
        ctx.fillStyle = ['#fa5143','#ffdb27','#008e87','#ae63ee'][i % 4];
        ctx.fillRect((97 * i + 13 * Math.sin(i + t / 370)) % 720, (i * 47 + t / 10) % 450, 8, 5);
      }
    }
    if (times.length && (reduced || t >= duration)) { finished(); return; }
    if (!reduced) frame = requestAnimationFrame(render);
  }
  for (const [key, src] of Object.entries(marketImages)) {
    if (!marketArt[key]) {
      marketArt[key] = new Image();
      marketArt[key].src = src;
    }
  }
  Promise.allSettled(Object.values(marketArt).map(img => img.decode())).then(() => {
    if (!stopped) frame = requestAnimationFrame(render);
  });
  return () => { stopped = true; cancelAnimationFrame(frame); };
}
