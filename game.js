/* The arena, the rack and the forge form. Weapon rules live in weapons.js. */
{
const $ = id => document.getElementById(id), T = Math.PI * 2, INK = '#2a1020';
const cv = $('game'), g = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const rnd = (a, b) => a + Math.random() * (b - a), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
let VW = 900, VH = 620, S = 1, floor = null;

/* ---------- rack ---------- */
const KEY = 'randumb-rack-v1';
let rack = [], cur = null, scrapped = null, storeOk = true, best = 0;
try {
  rack = (JSON.parse(localStorage.getItem(KEY)) || []).flatMap(r => { try { const w = cleanWeapon(r, str(r.idea, 400), str(r.by, 30)); w.id = str(r.id, 40, w.id); return [w]; } catch { return []; } });
  best = +localStorage.getItem('randumb-best') || 0;
} catch { /* storage unavailable: play on without it */ }
const saveRack = () => { try { localStorage.setItem(KEY, JSON.stringify(rack)); storeOk = true; } catch { storeOk = false; } };
// Rack order: category, then rarest first, then newest.
const catKeys = Object.keys(CATS), rank = w => RARITIES.indexOf(w.rarity);
const all = () => [...rack, ...STARTERS].sort((a, b) => catKeys.indexOf(a.category) - catKeys.indexOf(b.category) || rank(b) - rank(a));
const badge = (el, w) => { el.className = 'rar r' + (w.rarity || 'x'); el.textContent = w.rarity || '?'; el.title = w.rarity ? `Rarity ${w.rarity}` : 'Not rated yet'; return el; };
const spent = w => !!CATS[w.category].once && live.get(w.id)?.ammo <= 0;
const live = new Map(); // ammo and cooldowns, per weapon
const rt = w => live.get(w.id) || (live.set(w.id, { ammo: w.mag, rel: 0, cd: 0, ab: 0 }), live.get(w.id));

function drawRack() {
  const list = all(); $('racktitle').textContent = `Your rack (${list.length})`;
  const card = w => {
    const b = document.createElement('button'), c = document.createElement('canvas'), s = document.createElement('span');
    b.type = 'button'; b.dataset.id = w.id; c.width = 220; c.height = 110; drawArt(c, w.art); s.textContent = w.name; b.append(c, badge(document.createElement('em'), w), s); b.onclick = () => equip(w); return b;
  };
  $('rack').replaceChildren(...catKeys.flatMap(k => {
    const l = list.filter(w => w.category === k); if (!l.length) return [];
    const h = document.createElement('h4'), d = document.createElement('div'); h.textContent = `${CATS[k].name} (${l.length})`; d.append(...l.map(card)); return [h, d];
  }));
  $('rate').hidden = !rack.some(w => !w.rarity); mark();
}
function mark() { for (const b of $('rack').querySelectorAll('button')) { b.setAttribute('aria-pressed', b.dataset.id === cur.id); b.classList.toggle('spent', live.get(b.dataset.id)?.out === true); } }
function equip(w) {
  cur = w; swing = null; beam = null; drawArt($('big'), w.art);
  $('wname').textContent = w.name; $('wtag').textContent = w.tagline; $('wcat').textContent = CATS[w.category].name; badge($('wrar'), w);
  const d = dps(w), fmt = n => n >= 1000 ? (n / 1000).toFixed(1) + 'k' : Math.round(n) + '';
  const rows = [['Damage', Math.log10(d) / 4.2, fmt(d) + '/s'], ['Fire rate', w.rate / 14, w.rate.toFixed(1) + '/s'], ['Reach', w.range / 1000, w.exact ? 'All' : fmt(w.range)], ['Ammo', CATS[w.category].inf ? 1 : Math.log10(w.mag) / 3, CATS[w.category].inf ? 'Endless' : w.mag + ''], ['Reload', CATS[w.category].inf ? 1 : CATS[w.category].once ? 0 : 1 - w.reload / 6, reloadWord(w)], ['Moving', w.move / 1.6, speedWord(w.move)], ['Pays', payout(w) / 3, '×' + payout(w)]];
  $('stats').replaceChildren(...rows.map(([n, v, t]) => {
    const r = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd'), i = document.createElement('i'), s = document.createElement('span');
    dt.textContent = n; s.textContent = t; i.style.width = clamp(v, .03, 1) * 100 + '%'; dd.append(i); r.append(dt, dd, s); return r;
  }));
  const how = { shot: 'Shoots', lob: 'Lobs explosives', beam: 'Fires a beam', melee: 'Swings', minion: 'Launches helpers' }[w.mode];
  const fx = w.effects.map(e => EFFECTS[e.k]);
  $('wspec').textContent = `${how}${fx.length ? ', ' + fx.join(', ') : ''}. Special, ${w.ability.name}: ${ABILITIES[w.ability.k]}.`;
  $('wfrom').textContent = `Typed: “${w.idea}”. Built by ${w.by}.`;
  $('abname').textContent = w.ability.name; $('scrap').hidden = STARTERS.includes(w); mark();
}
const cycle = n => { const l = all(); let i = l.indexOf(cur); do i = (i + n + l.length) % l.length; while (spent(l[i]) && l[i] !== cur); equip(l[i]); };
let rating = false;
$('rate').onclick = async () => {
  if (rating) return; rating = true; $('rate').disabled = true; $('ratemsg').textContent = 'Claude is judging your older weapons.';
  try {
    const list = rack.filter(w => !w.rarity).slice(0, 80);
    for (const a of await rateWithClaude(list)) {
      const old = list[a.n], i = rack.indexOf(old); if (i < 0) continue;
      const w = cleanWeapon({ ...old, category: a.category, rarity: a.rarity }, old.idea, old.by); w.id = old.id; rack[i] = w; live.delete(w.id); if (cur === old) cur = w;
    }
    saveRack(); equip(cur); drawRack(); $('ratemsg').textContent = '';
  } catch (e) { $('ratemsg').textContent = e?.code === 'no_ai' ? 'Claude isn\'t reachable here, so they stay unrated.' : 'That didn\'t work. You can press it again.'; }
  rating = false; $('rate').disabled = false;
};
$('scrap').onclick = () => { const i = rack.indexOf(cur); if (i < 0) return; scrapped = [cur, i]; rack.splice(i, 1); saveRack(); equip(all()[Math.min(i, all().length - 1)]); drawRack(); $('undo').hidden = false; };
$('undo').onclick = () => { if (!scrapped) return; rack.splice(scrapped[1], 0, scrapped[0]); saveRack(); equip(scrapped[0]); drawRack(); scrapped = null; $('undo').hidden = true; };

/* ---------- forge ---------- */
let job = null, failedIdea = '';
const say = t => { $('status').textContent = t; };
function countWords() {
  const el = $('idea'), w = words(el.value);
  if (w.length > MAX_WORDS) { el.value = w.slice(0, MAX_WORDS).join(' '); $('count').textContent = `20 of 20 words, that's the limit`; }
  else $('count').textContent = `${w.length} of ${MAX_WORDS} words`;
}
function addWeapon(w) { rack.unshift(w); saveRack(); equip(w); drawRack(); burst(P.x, P.y, w.color, 40); note(w.rarity ? `${w.rarity} rank: ${w.name}` : w.name); if (!storeOk) say('Built, but this browser is out of storage, so it will vanish when you close the page. Scrap a few to make room.'); }
async function build(idea) {
  const me = job = new AbortController(), t0 = Date.now(); failedIdea = ''; $('fallback').hidden = true; $('go').textContent = 'Cancel';
  let n = 0; const tick = () => say(n ? `Drawing “${idea.slice(0, 40)}”, ${n} parts so far. Keep playing, it will land in your hands.` : `Claude is thinking about “${idea.slice(0, 40)}”, ${Math.round((Date.now() - t0) / 1000)}s`);
  tick(); const timer = setInterval(tick, 1000);
  try {
    const w = await forgeWithClaude(idea, s => { if (job !== me) return; n = s.length; drawArt($('big'), s); $('wname').textContent = 'Under construction'; $('wtag').textContent = idea; tick(); }, me.signal);
    if (job !== me) return;
    say(''); if ($('idea').value.trim() === idea) { $('idea').value = ''; countWords(); } addWeapon(w);
  } catch (e) {
    if (job !== me) return;
    equip(cur); failedIdea = idea; $('fallback').hidden = false;
    say({ no_ai: 'Claude isn\'t reachable here. Open the game on claude.ai while signed in, or use the simple parts bin.', not_granted: 'This page needs your permission to ask Claude. Press Build it to try again.', rate_limited: 'You\'ve hit your Claude usage limit for now. Try again later.', bad_answer: 'Claude\'s answer came back broken. The name is fine, so press Build it to try again.',
      refused: 'Claude won\'t build that one. Trying again won\'t help, but different wording might.', empty_completion: 'Claude came back with nothing. Try wording it a little differently.',
      session_expired: 'You\'ve been signed out. Sign in to claude.ai again, then press Build it.', sampling_disabled: 'Claude isn\'t available for this account, so only the parts bin works here.',
    }[e?.code] || `The connection to Claude failed (${e?.code || 'unknown'}). The name is fine, so press Build it to try again.`);
  } finally { clearInterval(timer); if (job === me) { job = null; $('go').textContent = 'Build it'; } }
}
$('forge').onsubmit = e => {
  e.preventDefault();
  if (job) { const j = job; job = null; j.abort(); $('go').textContent = 'Build it'; equip(cur); say('Cancelled.'); return; }
  countWords(); const idea = $('idea').value.trim();
  if (!idea) { say('Type something first. Anything.'); $('idea').focus(); return; }
  build(idea); $('idea').blur(); if (state === 'play') cv.focus();
};
$('fallback').onclick = () => { addWeapon(partsBin(failedIdea)); $('fallback').hidden = true; say('Built from the parts bin, without AI.'); };
$('idea').oninput = countWords;
$('idea').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (!job) $('forge').requestSubmit(); } if (e.key === 'Escape') { e.target.blur(); cv.focus(); } };
$('dice').onclick = () => { let s; do s = SURPRISES[Math.floor(Math.random() * SURPRISES.length)]; while (s === $('idea').value); $('idea').value = s; countWords(); };

/* ---------- sound ---------- */
let ac = null, muted = false, lastSnd = 0, noiseBuf;
function snd(o, vol = .12) {
  if (muted || !ac || ac.currentTime - lastSnd < .035) return; const t = lastSnd = ac.currentTime, a = ac.createGain();
  a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(.001, t + o.len); a.connect(ac.destination);
  const s = ac.createOscillator(), sg = ac.createGain(); s.type = o.wave; s.frequency.setValueAtTime(o.from, t); s.frequency.exponentialRampToValueAtTime(o.to, t + o.len); sg.gain.value = 1 - o.noise * .7; s.connect(sg).connect(a); s.start(t); s.stop(t + o.len);
  if (o.noise > .05) { const n = ac.createBufferSource(), ng = ac.createGain(); n.buffer = noiseBuf; ng.gain.value = o.noise; n.connect(ng).connect(a); n.start(t); n.stop(t + o.len); }
}
function wakeSound() {
  if (ac) { ac.resume?.(); return; }
  try { ac = new AudioContext(); noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } catch { ac = null; }
}
const FX = { boom: { wave: 'sawtooth', from: 160, to: 35, len: .4, noise: 1 }, pop: { wave: 'triangle', from: 500, to: 900, len: .08, noise: .3 }, hurt: { wave: 'square', from: 220, to: 80, len: .2, noise: .3 }, up: { wave: 'triangle', from: 400, to: 1200, len: .35, noise: 0 } };
const toggleMute = () => { muted = !muted; $('mute').textContent = muted ? 'Sound off' : 'Sound on'; $('mute').setAttribute('aria-pressed', muted); };
$('mute').onclick = toggleMute;

/* ---------- game state ---------- */
const P = { x: 450, y: 330, vx: 0, vy: 0, hp: 100, inv: 0, shield: 0, burn: 0, ice: 0, thaw: 0, aim: 0, walk: 0 };
let state = 'menu', foes = [], shots = [], pals = [], bits = [], texts = [], darts = [], zones = [], queue = [], wave = 1, score = 0, gap = 0, shake = 0, clock = 0, stop = 0, barrage = 0, swing = null, beam = null;
const TYPES = {
  duck: { r: 21, hp: 34, v: 62, dmg: 9, pts: 10 }, can: { r: 17, hp: 22, v: 118, dmg: 7, pts: 14 }, bear: { r: 32, hp: 130, v: 42, dmg: 18, pts: 35 },
  balloon: { r: 21, hp: 28, v: 55, dmg: 6, pts: 20, shot: 210 }, boss: { r: 74, hp: 1100, v: 36, dmg: 28, pts: 300, big: true },
};
// Variants are written as changes to the unit they are based on.
const vary = (base, hp, v, more) => ({ ...TYPES[base], base, hp: TYPES[base].hp * hp, v: TYPES[base].v * v, ...more });
Object.assign(TYPES, {
  demon: vary('duck', 2, 1.75, { pts: 20, burn: 2 }), bomb: vary('can', .75, 1.2, { pts: 18, blast: 20 }), water: vary('balloon', 2.25, 1, { pts: 32, shot: 105 }),
  polar: vary('bear', 1.2, 1, { pts: 45, ice: 2 }), cannon: vary('boss', .8, .9, { pts: 400, firm: true }),
});
const like = e => TYPES[e.kind].base || e.kind;
const VARIANTS = { duck: ['demon', 3], can: ['bomb', 4], balloon: ['water', 6], bear: ['polar', 7] }; // kind, first wave
const NEWS = { 3: 'Demon Duckies', 4: 'Canned Bombs', 6: 'Water Balloons', 7: 'Polar Bears' };
const note = t => { $('banner').textContent = t; $('banner').style.opacity = 1; clearTimeout(note.t); note.t = setTimeout(() => $('banner').style.opacity = 0, 2000); };
const cap = (a, n) => { if (a.length > n) a.splice(0, a.length - n); };

function startWave() {
  const n = Math.min(70, 6 + wave * 3); queue = [];
  for (let i = 0; i < n; i++) { const r = Math.random(), k = wave > 3 && r < .14 ? 'bear' : wave > 2 && r < .32 ? 'balloon' : wave > 1 && r < .58 ? 'can' : 'duck', [v, from] = VARIANTS[k]; queue.push(wave >= from && Math.random() < Math.min(.5, .2 + (wave - from) * .03) ? v : k); }
  if (NEWS[wave]) queue.splice(2, 0, VARIANTS[Object.keys(VARIANTS).find(k => VARIANTS[k][1] === wave)][0]);
  if (wave % 5 === 0) queue.splice(4, 0, wave % 10 ? 'boss' : 'cannon');
  gap = 0; note(`Wave ${wave}` + (wave % 10 === 0 ? ': Fireworks Cannon' : wave % 5 === 0 ? ': Mega Ducky' : NEWS[wave] ? `: ${NEWS[wave]} join in` : ''));
}
function spawn(kind) {
  const t = TYPES[kind], s = Math.floor(Math.random() * 4), m = t.r + 10;
  const x = s === 0 ? -m : s === 1 ? VW + m : rnd(0, VW), y = s === 2 ? -m : s === 3 ? VH + m : rnd(0, VH), hp = t.hp * 1.24 ** (wave - 1);
  foes.push({ kind, x, y, ox: x, oy: y, hp, max: hp, r: t.r, v: t.v * rnd(.85, 1.15) * Math.min(1.7, 1 + wave * .025), dmg: t.dmg * (1 + wave * .06), kx: 0, ky: 0, burn: 0, psn: 0, ice: 0, stun: 0, rad: 0, daze: 0, shock: 0, small: 0, hit: 0, t: rnd(0, 6), shoot: rnd(1, 3) });
}
function newGame(from = 1) {
  foes = []; shots = []; pals = []; darts = []; zones = []; bits = []; texts = []; live.clear(); swing = beam = null; stop = barrage = 0; score = 0; wave = from;
  Object.assign(P, { x: VW / 2, y: VH / 2, vx: 0, vy: 0, hp: 100, inv: 1.5, shield: 0, burn: 0, ice: 0, thaw: 0 }); state = 'play'; startWave(); show(); mark();
}
function show() {
  const typing = document.activeElement === $('idea');
  $('cover').hidden = state === 'play' && !typing;
  $('arena').className = state;
  $('pause').hidden = state === 'menu' || state === 'over'; $('pause').textContent = state === 'pause' ? 'Resume' : 'Pause';
  if (state === 'play' && typing) { $('ctitle').textContent = 'Go on, type it'; $('ctext').textContent = 'The prizes will wait.'; $('play').hidden = true; $('keys').hidden = true; return; }
  $('play').hidden = false; $('keys').hidden = state === 'over';
  if (state === 'pause') { $('ctitle').textContent = 'Paused'; $('ctext').textContent = `Wave ${wave}, ${score.toLocaleString()} points.`; $('play').textContent = 'Resume'; }
  if (state === 'over') { $('ctitle').textContent = 'You got prized'; $('ctext').textContent = `Wave ${wave}, ${score.toLocaleString()} points. Best: ${best.toLocaleString()}. Your rack is safe.`; $('play').textContent = 'Play again'; }
}
$('play').onclick = () => { wakeSound(); if (state === 'pause') { state = 'play'; show(); } else newGame(); cv.focus(); };
const togglePause = () => { if (state === 'play') state = 'pause'; else if (state === 'pause') state = 'play'; show(); if (state === 'play') cv.focus(); };
$('pause').onclick = togglePause;
$('idea').addEventListener('focus', () => { release(); show(); }); $('idea').addEventListener('blur', show);
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') togglePause(); });

/* ---------- hurting things ---------- */
function burst(x, y, c, n = 8, v = 220) { for (let i = 0; i < n; i++) { const a = rnd(0, T), s = rnd(.2, 1) * v; bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: rnd(.25, .6), r: rnd(2, 6), c }); } cap(bits, 420); }
function damage(e, d, w, ang, kick = 1) {
  if (e.hp <= 0) return;
  e.hp -= d; e.hit = .09;
  if (d >= 1 && texts.length < 60) texts.push({ x: e.x + rnd(-12, 12), y: e.y - e.r, t: .6, s: d >= 1000 ? (d / 1000).toFixed(1) + 'k' : Math.round(d) });
  if (w) {
    const big = TYPES[e.kind].big, m = big ? .15 : 1, firm = TYPES[e.kind].firm ? 0 : 1, k = w.knock * 32 * m * kick * firm, shove = n => { e.kx += Math.cos(ang) * n * m * firm; e.ky += Math.sin(ang) * n * m * firm; }; e.kx += Math.cos(ang) * k; e.ky += Math.sin(ang) * k;
    for (const { k: f, p } of w.effects) {
      if (f === 'burn') e.burn = Math.max(e.burn, 2 + p * .2);
      if (f === 'poison') e.psn = Math.max(e.psn, 4 + p * .3);
      // A second's grace after each freeze or stun, so nothing is locked in place forever.
      if (f === 'freeze' && clock > (e.iceOk || 0)) { e.ice = (.5 + p * .2) * (big ? .3 : 1); e.iceOk = clock + e.ice + 1; }
      if (f === 'stun' && clock > (e.stunOk || 0)) { e.stun = (.4 + p * .16) * (big ? .3 : 1); e.stunOk = clock + e.stun + 1; shove(260); }
      if (f === 'knockback') shove(p * 75 * kick);
      if (f === 'radioactive' && !e.rad) e.rad = 20;
      if (f === 'blackhole' && clock > holeAt && zones.filter(z => z.k === 'hole').length < 4) { holeAt = clock + .6; zones.push({ k: 'hole', x: e.x, y: e.y, r: 70 + p * 9, t: 1 + p * .1, d: Math.max(12, dps(w) * .35), w, c: w.color }); }
      if (f === 'ricochet' && w.mode !== 'shot' && clock > (e.ricOk || 0)) { // shots bounce for real, in strike()
        e.ricOk = clock + .25; let from = e; const done = new Set([e]);
        for (let i = 0; i < 1 + Math.floor(p / 3); i++) { let o = null, best = 260; for (const q of foes) { const l = dist(q, from); if (!done.has(q) && q.hp > 0 && l < best) { best = l; o = q; } } if (!o) break; done.add(o); o.ricOk = clock + .25; zones.push({ k: 'arc', x: from.x, y: from.y, x2: o.x, y2: o.y, t: .12, c: w.color2 }); damage(o, d * .6, null, 0); from = o; }
      }
      if (f === 'confuse') e.daze = Math.max(e.daze, .4 + p * .25 * m);
      if (f === 'shrink' && !e.small && m === 1) { e.small = 1; e.r *= 1 - p * .05; e.dmg *= .5; }
      if (f === 'heal') P.hp = Math.min(100, P.hp + p * .06 * Math.min(1, 4 / w.rate));
      if (f === 'reset' && m === 1 && Math.random() < p * .03) { burst(e.x, e.y, w.color2, 10); e.x = e.ox; e.y = e.oy; }
      if (f === 'shock' && e.shock <= 0) {
        e.shock = .25; let n = 1 + Math.floor(p / 3);
        for (const o of foes) if (n && o !== e && o.hp > 0 && dist(o, e) < 150) { n--; o.shock = .25; zones.push({ k: 'arc', x: e.x, y: e.y, x2: o.x, y2: o.y, t: .12, c: w.color }); damage(o, d * .5, null, 0); }
      }
    }
  }
  if (e.hp <= 0) {
    const pts = Math.round(TYPES[e.kind].pts * payout(w || cur) * (1 + wave * .1)); score += pts; snd(FX.pop, .1);
    burst(e.x, e.y, { duck: '#ffd23f', can: '#e3e8ee', bear: '#d98a4a', balloon: '#ff7ab8', boss: '#ffd23f', demon: '#e0301e', bomb: '#4a4458', water: '#5ab8ff', polar: '#f4fbff', cannon: '#ff5ad0' }[e.kind], TYPES[e.kind].big ? 60 : 14, 280);
    if (TYPES[e.kind].big) P.hp = Math.min(100, P.hp + 40);
  }
}
function boom(x, y, r, d, w) {
  zones.push({ k: 'boom', x, y, r, t: .3, c: w.color, c2: w.color2 }); snd(FX.boom, .14); shake = Math.min(12, shake + r / 22); burst(x, y, w.color2, 10, r * 4);
  const pull = w.effects.find(e => e.k === 'pull');
  for (const e of foes) { const q = Math.hypot(e.x - x, e.y - y); if (q < r + e.r) damage(e, d * (1 - .5 * q / (r + e.r)), w, Math.atan2(e.y - y, e.x - x) + (pull ? Math.PI : 0)); }
}
let holeAt = 0;
// Hurts the player. True if it landed. Frozen players can't be hurt.
function ouch(d) { if (P.inv > 0 || P.shield > 0 || P.ice > 0) return false; P.hp -= d; P.inv = .55; shake = 7; snd(FX.hurt); burst(P.x, P.y, '#ff5a4a', 10); fallen(); return true; }
function fallen() { if (P.hp <= 0) { P.hp = 0; state = 'over'; best = Math.max(best, score); try { localStorage.setItem('randumb-best', best); } catch { /* fine */ } show(); } }

/* ---------- shooting ---------- */
const WL = .35; // art pixels to arena units
const gunScale = w => WL * w.scale;
// Turns the gun so the line of its barrel, not the player's hand, passes through the cursor.
function gunAngle(w) {
  if (w.mode === 'melee') return P.aim;
  const k = gunScale(w), f = Math.cos(P.aim) < 0 ? -1 : 1, along = 14 + (w.muzzle[0] - w.grip[0]) * k, side = (w.muzzle[1] - w.grip[1]) * k * f;
  return P.aim - Math.asin(clamp(side / Math.max(Math.hypot(ptr.x - P.x, ptr.y - P.y - 6), Math.hypot(along, side), 1), -1, 1));
}
function muzzleAt(w, a) {
  const k = gunScale(w), f = Math.cos(P.aim) < 0 ? -1 : 1, dx = (w.muzzle[0] - w.grip[0]) * k, dy = (w.muzzle[1] - w.grip[1]) * k * f;
  return { x: P.x + Math.cos(a) * (14 + dx) - Math.sin(a) * dy, y: P.y + 6 + Math.sin(a) * (14 + dx) + Math.cos(a) * dy };
}
// Sideways offset of shot i, so several shots fly side by side with no gap an enemy could stand in.
const lane = (w, i) => w.exact && w.count > 1 ? (i - (w.count - 1) / 2) * Math.min(w.size * 1.1, 14, 110 / (w.count - 1)) : 0;
function shoot(w, x, y, a, aimD, from) {
  const wide = w.spread * Math.PI / 180;
  for (let i = 0; i < w.count; i++) {
    const q = a + (w.count > 1 ? (i / (w.count - (wide > 6 ? 0 : 1)) - .5) * wide : (Math.random() - .5) * wide), v = w.speed * (w.exact ? 1 : rnd(.95, 1.05)), o = lane(w, i), ox = -Math.sin(a) * o, oy = Math.cos(a) * o;
    if (w.mode === 'minion') { pals.push({ x, y, a: q, w, t: 3 + w.range / 250, cd: 0, r: w.size }); cap(pals, 40); continue; }
    const len = w.mode === 'lob' ? clamp(aimD, 60, w.range) : w.range;
    const b = { x: x + ox, y: y + oy, vx: Math.cos(q) * v, vy: Math.sin(q) * v, w, life: len / v, full: len / v, pierce: w.pierce, bounce: w.bounce + (w.effects.some(f => f.k === 'ricochet') ? 2 : 0), r: w.size, d: w.damage, seen: new Set() };
    if (from && w.mode === 'shot') strike(b, from.x + ox, from.y + oy); // anything between the player and the muzzle is hit too
    if (!b.dead) shots.push(b);
  }
  cap(shots, 450);
}
const gapTo = (e, x, y, x2, y2) => { const dx = x2 - x, dy = y2 - y, t = clamp(((e.x - x) * dx + (e.y - y) * dy) / (dx * dx + dy * dy || 1), 0, 1); return [Math.hypot(x + dx * t - e.x, y + dy * t - e.y), t]; };
// Checks the whole path from x,y to the shot, nearest enemy first, so fast shots cannot skip over anyone.
function strike(b, x, y) {
  const w = b.w, hits = [];
  for (const e of foes) if (!b.seen.has(e) && e.hp > 0) { const [d, t] = gapTo(e, x, y, b.x, b.y); if (d < e.r + b.r * .7) hits.push([t, e]); }
  hits.sort((p, q) => p[0] - q[0]); const x2 = b.x, y2 = b.y;
  for (const [t, e] of hits) {
    if (e.hp <= 0) continue; b.seen.add(e); const hx = x + (x2 - x) * t, hy = y + (y2 - y) * t, a = Math.atan2(b.vy, b.vx);
    if (w.blast > 0) boom(hx, hy, w.blast, b.d, w); else { damage(e, b.d, w, a); burst(hx, hy, w.color, 3, 130); }
    const sp = w.effects.find(f => f.k === 'split'); if (sp && !b.kid && shots.length < 300) { const n = 2 + Math.floor(sp.p / 2.5); for (let i = 0; i < n; i++) { const q = a + (i / (n - 1) - .5) * 2.2, v = w.speed * .8; shots.push({ x: hx, y: hy, vx: Math.cos(q) * v, vy: Math.sin(q) * v, w, life: .5, full: .5, pierce: 0, bounce: 0, r: b.r * .6, d: b.d * .4, kid: true, seen: new Set([e]) }); } }
    const rc = w.effects.find(f => f.k === 'ricochet');
    if (rc && !b.kid) {
      b.ric ??= 1 + Math.floor(rc.p / 2); let o = null, best = 380; for (const q of foes) { const l = Math.hypot(q.x - hx, q.y - hy); if (!b.seen.has(q) && q.hp > 0 && l < best) { best = l; o = q; } }
      if (o && b.ric-- > 0) { const v = Math.hypot(b.vx, b.vy), q = Math.atan2(o.y - hy, o.x - hx); b.x = hx; b.y = hy; b.vx = Math.cos(q) * v; b.vy = Math.sin(q) * v; b.life = Math.max(b.life, 450 / v); return; }
    }
    if (b.pierce-- <= 0) { b.dead = true; return; }
  }
}
function trigger(w, a, free) {
  const m = muzzleAt(w, a), aimD = Math.max(60, Math.hypot(ptr.x - m.x, ptr.y - m.y)); snd(w.sound);
  if (!free) { P.vx -= Math.cos(a) * w.recoil * 45; P.vy -= Math.sin(a) * w.recoil * 45; if (w.recoil > 5) shake = Math.min(10, shake + w.recoil * .6); kick = 1; }
  if (w.mode === 'melee') {
    const arc = w.spread * Math.PI / 180; swing = { t: 0, len: Math.min(.28, .85 / w.rate), arc, dir: swing?.dir === 1 ? -1 : 1 };
    for (const e of foes) { const q = Math.atan2(e.y - P.y, e.x - P.x), da = Math.abs(Math.atan2(Math.sin(q - a), Math.cos(q - a))); if (dist(e, P) < w.range + e.r && da < arc / 2 + Math.asin(Math.min(1, e.r / Math.max(1, dist(e, P))))) { damage(e, w.damage, w, q); if (w.blast > 20) boom(e.x, e.y, w.blast, w.damage * .4, w); } }
    for (const b of darts) if (b.k !== 'rocket' && dist(b, P) < w.range) b.gone = true;
  } else if (w.mode === 'beam') {
    const far = Math.min(w.range, aimD), c = Math.cos(a), n = Math.sin(a);
    for (let i = 0; i < w.count; i++) {
      const o = lane(w, i), x = m.x - n * o, y = m.y + c * o, x2 = x + c * w.range, y2 = y + n * w.range;
      for (const e of [...foes]) if (Math.min(gapTo(e, P.x - n * o, P.y + 6 + c * o, x, y)[0], gapTo(e, x, y, x2, y2)[0]) < e.r + w.size / 2) damage(e, w.damage, w, a);
      if (w.blast > 20) boom(x + c * far, y + n * far, w.blast, w.damage * .5, w);
      zones.push({ k: 'beam', x, y, a, len: w.range, w: w.size, t: Math.max(.08, Math.min(.18, 1 / w.rate)), c: w.color, c2: w.color2 });
    }
  } else { shoot(w, m.x, m.y, a, aimD, { x: P.x, y: P.y + 6 }); zones.push({ k: 'flash', x: m.x, y: m.y, r: 10 + w.size * .5, t: .05, c: w.color }); }
}
let kick = 0;
function useAbility() {
  if (state !== 'play' || P.ice > 0) return; const w = cur, s = rt(w), { k, p } = w.ability; if (s.ab > 0) return; s.ab = w.ability.cooldown; note(w.ability.name); snd(FX.up);
  const D = Math.max(50, dps(w) * .7) * (.6 + p * .14);
  if (k === 'nova') boom(P.x, P.y, 140 + p * 18, D, w);
  if (k === 'blackhole') zones.push({ k: 'hole', x: ptr.x, y: ptr.y, r: 130 + p * 16, t: 2 + p * .25, d: D * .7, w, c: w.color });
  if (k === 'timestop') stop = 1.5 + p * .35;
  if (k === 'barrage') barrage = .8 + p * .2;
  if (k === 'meteor') for (let i = 0; i < 4 + p; i++) { const e = foes[Math.floor(Math.random() * foes.length)]; zones.push({ k: 'meteor', x: clamp((e ? e.x : ptr.x) + rnd(-50, 50), 20, VW - 20), y: clamp((e ? e.y : ptr.y) + rnd(-50, 50), 20, VH - 20), t: .6 + i * .12, d: D * .6, w, r: 85 }); }
  if (k === 'heal') { P.hp = Math.min(100, P.hp + 15 + p * 7); burst(P.x, P.y, '#ff8fa3', 30); }
  if (k === 'shield') P.shield = 2 + p * .45;
  if (k === 'rewind') { for (const e of foes) { burst(e.x, e.y, w.color, 6); e.x = e.ox; e.y = e.oy; e.hp *= TYPES[e.kind].big ? .8 : .5; } shake = 8; }
}
$('ability').onclick = () => { useAbility(); cv.focus(); };

/* ---------- input ---------- */
const keys = new Set(), ptr = { x: 600, y: 300, down: false, mouse: false }; let stickL = null, stickR = null;
function release() { keys.clear(); ptr.down = false; stickL = stickR = null; }
addEventListener('keydown', e => {
  if (/TEXTAREA|INPUT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  const c = e.code, onButton = e.target.tagName === 'BUTTON';
  if (c === 'KeyT') { e.preventDefault(); $('idea').focus(); return; }
  if (onButton && (c === 'Space' || c === 'Enter')) return;
  if (c === 'KeyP' || c === 'Escape') { if (!e.repeat) togglePause(); return; }
  if (c === 'KeyM' && !e.repeat) toggleMute();
  if (state !== 'play') return;
  if (/^Arrow|^Space/.test(c)) e.preventDefault();
  if (!e.repeat) { if (c === 'Space') useAbility(); if (c === 'KeyQ') cycle(-1); if (c === 'KeyE') cycle(1); if (c === 'KeyR') { const s = rt(cur); if (s.ammo < cur.mag && !s.rel && !CATS[cur.category].once) s.rel = cur.reload; } }
  keys.add(c);
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', release);
const at = e => { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) / S, y: (e.clientY - b.top) / S }; };
cv.addEventListener('pointerdown', e => {
  cv.focus(); wakeSound(); const p = at(e); try { cv.setPointerCapture(e.pointerId); } catch { /* fine */ }
  if (e.pointerType === 'mouse') { ptr.mouse = true; Object.assign(ptr, p); if (e.button === 0) ptr.down = true; if (e.button === 2) useAbility(); return; }
  ptr.mouse = false; const s = { id: e.pointerId, ox: p.x, oy: p.y, dx: 0, dy: 0 }; if (p.x < VW / 2) stickL = s; else stickR = s;
});
cv.addEventListener('pointermove', e => {
  const p = at(e); if (e.pointerType === 'mouse') { ptr.mouse = true; Object.assign(ptr, p); return; }
  for (const s of [stickL, stickR]) if (s?.id === e.pointerId) { s.dx = p.x - s.ox; s.dy = p.y - s.oy; }
});
const up = e => { if (e.pointerType === 'mouse') { if (e.button === 0 || e.type === 'pointercancel') ptr.down = false; } if (stickL?.id === e.pointerId) stickL = null; if (stickR?.id === e.pointerId) stickR = null; };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { e.preventDefault(); const n = performance.now(); if (state === 'play' && n - (cycle.t || 0) > 140) { cycle.t = n; cycle(Math.sign(e.deltaY)); } }, { passive: false });
const nearest = (o, max = 1e9) => { let b = null, d = max; for (const e of foes) { const q = dist(e, o); if (e.hp > 0 && q < d) { d = q; b = e; } } return b; };

/* ---------- update ---------- */
function update(dt) {
  clock += dt; const D = c => keys.has(c); let mx = (D('KeyD') || D('ArrowRight')) - (D('KeyA') || D('ArrowLeft')), my = (D('KeyS') || D('ArrowDown')) - (D('KeyW') || D('ArrowUp'));
  if (stickL) { mx = stickL.dx / 45; my = stickL.dy / 45; } const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  P.thaw -= dt; if (P.ice > 0) { P.ice -= dt; P.vx = P.vy = mx = my = 0; if (P.ice <= 0) P.thaw = 1.5; }
  if (P.burn > 0) { P.burn -= dt; if (Math.random() < dt * 30) burst(P.x + rnd(-10, 10), P.y, '#ff9a2e', 1, 90); if (P.ice <= 0 && P.shield <= 0) { P.hp -= 5 * dt; fallen(); if (state !== 'play') return; } }
  P.vx += (mx * 250 * cur.move - P.vx) * Math.min(1, dt * 11); P.vy += (my * 250 * cur.move - P.vy) * Math.min(1, dt * 11);
  P.x = clamp(P.x + P.vx * dt, 24, VW - 24); P.y = clamp(P.y + P.vy * dt, 52, VH - 30); P.walk += Math.hypot(P.vx, P.vy) * dt * .06; P.inv -= dt; P.shield -= dt; kick = Math.max(0, kick - dt * 9);

  let firing = ptr.down;
  if (stickR) { const l = Math.hypot(stickR.dx, stickR.dy); if (l > 8) { P.aim = Math.atan2(stickR.dy, stickR.dx); ptr.x = P.x + Math.cos(P.aim) * l * 6; ptr.y = P.y + 6 + Math.sin(P.aim) * l * 6; } else { const e = nearest(P); if (e) { ptr.x = e.x; ptr.y = e.y; } } firing = true; }
  if (D('KeyJ') || (!ptr.mouse && !stickR)) { const e = nearest(P); if (e) { ptr.x = e.x; ptr.y = e.y; } firing ||= D('KeyJ'); }
  P.aim = Math.atan2(ptr.y - P.y - 6, ptr.x - P.x);

  const w = cur, s = rt(w); for (const [, q] of live) { q.cd -= dt; q.ab = Math.max(0, q.ab - dt); if (q.rel > 0) { q.rel -= dt; if (q.rel <= 0) { q.rel = 0; q.full = true; } } if (q.full) { q.full = false; q.ammo = Infinity; } }
  if (s.ammo === Infinity) s.ammo = w.mag;
  const rule = CATS[w.category];
  if (rule.once) { s.rel = 0; if (s.ammo <= 0) { s.out = true; cycle(1); note('Out of bullets'); } } // one-time bullets: gone until the next run
  else if (s.ammo <= 0 && !s.rel) s.rel = w.reload;
  if (P.ice > 0) firing = false;
  if (firing && !s.rel && s.cd <= 0 && s.ammo > 0) { s.cd = 1 / w.rate; if (!rule.inf) s.ammo--; trigger(w, gunAngle(w)); }
  if (barrage > 0 && P.ice <= 0) { const n = Math.floor(barrage / .08); barrage -= dt; if (Math.floor(barrage / .08) !== n) { const a = clock * 9; if (w.mode === 'melee' || w.mode === 'beam') { for (let i = 0; i < 3; i++) shoot({ ...w, mode: 'shot', count: 1, speed: 600, range: 500 }, P.x, P.y, a + i * T / 3, 300); } else for (let i = 0; i < 3; i++) shoot({ ...w, count: 1 }, P.x, P.y, a + i * T / 3, 250); } }
  if (swing && (swing.t += dt) > swing.len + .1) swing = null;

  // waves
  if (queue.length) { gap -= dt; if (gap <= 0 && foes.length < 45) { spawn(queue.shift()); gap = Math.max(.12, .75 - wave * .035); } }
  else if (!foes.length) { wave++; P.hp = Math.min(100, P.hp + 20); startWave(); gap = 2.2; }

  // foes
  stop -= dt;
  for (const e of foes) {
    e.hit -= dt; e.shock -= dt; const hurt = Math.min(dt, Math.max(0, e.burn)) * .05 + Math.min(dt, Math.max(0, e.psn)) * .03; e.burn -= dt; e.psn -= dt;
    if (hurt) { e.owed = (e.owed || 0) + hurt * e.max; e.tick = (e.tick || 0) + dt; }
    if (e.owed && (e.tick >= .3 || !hurt || e.owed >= e.hp)) { if (e.burn > 0) burst(e.x, e.y, '#ff9a2e', 3, 90); if (e.psn > 0) burst(e.x, e.y, '#8ae04a', 2, 70); damage(e, e.owed, null, 0); e.owed = e.tick = 0; }
    if (e.rad > 0 && e.hp > 0 && (e.rad -= dt) <= 0) { const hp = e.max; damage(e, TYPES[e.kind].big ? hp * .4 : e.hp, null, 0); boom(e.x, e.y, 150, hp * .6, { ...cur, effects: [], knock: 6, color: '#8dff3a', color2: '#d8ff5a' }); e.rad = 0; }
    if (e.hp <= 0) continue;
    e.x += e.kx * dt; e.y += e.ky * dt; e.kx *= Math.exp(-7 * dt); e.ky *= Math.exp(-7 * dt);
    if (stop > 0) continue; e.ice -= dt; e.stun -= dt; if (e.ice > 0 || e.stun > 0) continue; e.t += dt; e.daze -= dt;
    let a = Math.atan2(P.y - e.y, P.x - e.x), v = e.v * (e.psn > 0 ? .8 : 1); const d = dist(e, P), weak = e.psn > 0 ? .9 : 1, type = TYPES[e.kind];
    if (e.daze > 0) a += Math.PI * .8 + Math.sin(e.t * 6);
    if (type.shot || type.big) {
      const aim = Math.atan2(P.y - e.y, P.x - e.x), fire = (q, v, o) => darts.push({ x: e.x, y: e.y, vx: Math.cos(q) * v, vy: Math.sin(q) * v, t: 1100 / v, d: e.dmg * weak, ...o });
      if (type.shot && d < 230) a += Math.PI * .55; e.shoot -= dt;
      if (e.shoot <= 0 && e.daze <= 0) {
        if (e.kind === 'cannon') { e.shoot = 10; fire(aim, 190, { k: 'rocket', t: 6, d: 30 * weak, near: 1e9 }); snd(FX.boom, .14); shake = 6; }
        else if (type.big) { e.shoot = 2.6; for (let i = 0; i < 12; i++) fire(i * T / 12 + e.t, 210); }
        else { e.shoot = rnd(2, 3.2); fire(aim, type.shot, e.kind === 'water' ? { k: 'drop' } : {}); }
      }
    }
    e.x += Math.cos(a) * v * dt; e.y += Math.sin(a) * v * dt; e.left = Math.cos(a) < 0;
    if (d < e.r + 15) {
      if (type.blast) { if (P.inv <= 0 && P.ice <= 0) { e.hp = 0; zones.push({ k: 'boom', x: e.x, y: e.y, r: 75, t: .3, c: '#ffd23f', c2: '#ff5a2e' }); snd(FX.boom, .14); burst(e.x, e.y, '#4a4458', 16, 300); ouch(type.blast * weak); } }
      else if (ouch(e.dmg * weak)) { if (type.burn) P.burn = type.burn; if (type.ice && P.thaw <= 0) { P.ice = type.ice; snd({ wave: 'sine', from: 1800, to: 500, len: .25, noise: .2 }); } }
      if (state !== 'play') return;
    }
  }
  for (let i = 0; i < foes.length; i++) for (let j = i + 1; j < foes.length; j++) { const a = foes[i], b = foes[j], dx = b.x - a.x, dy = b.y - a.y, m = (a.r + b.r) * .85, q = dx * dx + dy * dy; if (q < m * m && q > .01) { const l = Math.sqrt(q), o = (m - l) / l * .25, ba = b.r / (a.r + b.r); a.x -= dx * o * ba; a.y -= dy * o * ba; b.x += dx * o * (1 - ba); b.y += dy * o * (1 - ba); } }
  for (const b of darts) {
    if (b.gone) continue;
    if (b.k === 'rocket') { const a = Math.atan2(b.vy, b.vx), q = Math.atan2(P.y - b.y, P.x - b.x), n = a + clamp(Math.atan2(Math.sin(q - a), Math.cos(q - a)), -.9 * dt, .9 * dt); b.vx = Math.cos(n) * 190; b.vy = Math.sin(n) * 190; burst(b.x - b.vx * .15, b.y - b.vy * .15, ['#ffd23f', '#ff5ad0', '#5ab8ff'][Math.floor(rnd(0, 3))], 1, 70); }
    b.x += b.vx * dt; b.y += b.vy * dt; b.t -= dt; const d = dist(b, P);
    if (d < (b.k === 'rocket' ? 36 : 20)) { b.gone = true; if (b.k === 'rocket') { zones.push({ k: 'boom', x: b.x, y: b.y, r: 80, t: .3, c: '#ffd23f', c2: '#ff5ad0' }); snd(FX.boom, .14); } ouch(b.d); if (state !== 'play') return; continue; }
    if (b.k === 'rocket') { // dodged once it has gone past, or run out of fuel: ten small ones, 36 degrees apart
      b.near = Math.min(b.near, d);
      if (b.t <= 0 || (b.near < 150 && d > b.near + 45)) { b.gone = true; snd(FX.boom, .12); burst(b.x, b.y, '#ffd23f', 24, 320); const o = rnd(0, T); for (let i = 0; i < 10; i++) { const q = o + i * T / 10; darts.push({ k: 'spark', x: b.x, y: b.y, vx: Math.cos(q) * 210, vy: Math.sin(q) * 210, t: 2.4, d: 5, hue: i % 3 }); } }
    }
  }
  cap(darts, 160);

  // shots
  for (const b of shots) {
    const w = b.w; b.life -= dt; if (b.life <= 0) { if (w.blast > 0) boom(b.x, b.y, w.blast, b.d, w); b.dead = true; continue; }
    if (w.homing && w.mode !== 'lob') { let e = null, best = 420; const h = Math.atan2(b.vy, b.vx); for (const o of foes) if (o.hp > 0 && !b.seen.has(o)) { const t = Math.atan2(o.y - b.y, o.x - b.x) - h, c = dist(o, b) * (1 + 3 * Math.abs(Math.atan2(Math.sin(t), Math.cos(t)))); if (c < best) { best = c; e = o; } } if (e) { const v = Math.hypot(b.vx, b.vy), a = Math.atan2(b.vy, b.vx), q = Math.atan2(e.y - b.y, e.x - b.x), da = Math.atan2(Math.sin(q - a), Math.cos(q - a)), n = a + clamp(da, -w.homing * dt, w.homing * dt); b.vx = Math.cos(n) * v; b.vy = Math.sin(n) * v; } }
    const x0 = b.x, y0 = b.y; b.x += b.vx * dt; b.y += b.vy * dt;
    if (w.mode === 'lob') continue;
    strike(b, x0, y0); if (b.dead) continue;
    if (b.x < 0 || b.x > VW || b.y < 0 || b.y > VH) { if (b.bounce-- > 0) { if (b.x < 0 || b.x > VW) b.vx *= -1; if (b.y < 0 || b.y > VH) b.vy *= -1; b.x = clamp(b.x, 0, VW); b.y = clamp(b.y, 0, VH); b.seen.clear(); } else if (b.x < -60 || b.x > VW + 60 || b.y < -60 || b.y > VH + 60) b.dead = true; }
    const pull = w.effects.find(e => e.k === 'pull'); if (pull) for (const e of foes) { const q = dist(e, b); if (q < 110 && q > 5) { e.x += (b.x - e.x) / q * pull.p * 16 * dt; e.y += (b.y - e.y) / q * pull.p * 16 * dt; } }
  }
  for (const m of pals) {
    m.t -= dt; m.cd -= dt; const e = nearest(m), a = e ? Math.atan2(e.y - m.y, e.x - m.x) : m.a, v = Math.min(420, m.w.speed * .6); m.a += clamp(Math.atan2(Math.sin(a - m.a), Math.cos(a - m.a)), -7 * dt, 7 * dt); m.x += Math.cos(m.a) * v * dt; m.y += Math.sin(m.a) * v * dt;
    if (e && m.cd <= 0 && dist(e, m) < e.r + m.r) { m.cd = .35; if (m.w.blast > 0) { boom(m.x, m.y, m.w.blast, m.w.damage, m.w); m.t = 0; } else damage(e, m.w.damage, m.w, m.a, .5); }
  }
  for (const z of zones) {
    z.t -= dt; if (z.k === 'hole') for (const e of foes) { const q = dist(e, z); if (q < z.r && q > 4) { const f = (TYPES[e.kind].big ? 30 : 330) * dt; e.x += (z.x - e.x) / q * Math.min(q, f); e.y += (z.y - e.y) / q * Math.min(q, f); z.n = (z.n || 0); if (q < z.r * .6 && Math.floor(z.t * 4) !== Math.floor((z.t + dt) * 4)) damage(e, z.d / 4, null, 0); } }
    if (z.k === 'meteor' && z.t <= 0) boom(z.x, z.y, z.r, z.d, z.w);
  }
  foes = foes.filter(e => e.hp > 0); shots = shots.filter(b => !b.dead); darts = darts.filter(b => b.t > 0 && !b.gone); pals = pals.filter(m => m.t > 0); zones = zones.filter(z => z.t > 0);
}
function drift(dt) { for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= .94; b.vy *= .94; b.t -= dt; } for (const t of texts) { t.y -= 45 * dt; t.t -= dt; } bits = bits.filter(b => b.t > 0); texts = texts.filter(t => t.t > 0); shake = Math.max(0, shake - dt * 30); }

/* ---------- painting ---------- */
const circ = (c, x, y, r, f, s = 3) => { c.beginPath(); c.arc(x, y, r, 0, T); c.fillStyle = f; c.fill(); if (s) { c.lineWidth = s; c.strokeStyle = INK; c.stroke(); } };
const P2 = (c, d, f, s = 3) => { const p = new Path2D(d); if (f) { c.fillStyle = f; c.fill(p); } if (s) { c.lineWidth = s; c.strokeStyle = INK; c.lineJoin = c.lineCap = 'round'; c.stroke(p); } };
const eye = (c, x, y, r) => { circ(c, x, y, r, '#fff', 2); circ(c, x + r * .3, y + r * .15, r * .5, INK, 0); };
const ART = {
  duck(c, [A, B, C] = ['#ffd23f', '#e89a14', '#ffe98a']) { P2(c, 'M-20 2Q-26 -8 -17 -6Q-10 -2 -4 -6Q-10 -24 4 -25Q18 -24 16 -9Q24 2 16 13Q8 21 -6 19Q-20 16 -20 2z', A); P2(c, 'M-17 8Q-8 16 6 14Q14 12 18 4Q18 18 -2 19Q-14 18 -17 8z', B, 0); P2(c, 'M-11 3Q-4 -3 5 3Q2 12 -5 11Q-10 10 -11 3z', C, 2); P2(c, 'M14 -16L26 -13L14 -8z', '#ff7a2e', 2.5); eye(c, 7, -15, 4.5); P2(c, 'M1 -22L11 -19', null, 3); },
  can(c) { P2(c, 'M-14 -15V15Q0 22 14 15V-15z', '#dfe6ec'); P2(c, 'M-14 -8V9Q0 15 14 9V-8Q0 -2 -14 -8z', '#e0402f', 2); P2(c, 'M6 -12V17Q12 16 13 14V-13z', '#2a102033', 0); c.beginPath(); c.ellipse(0, -15, 14, 5, 0, 0, T); c.fillStyle = '#f7fafc'; c.fill(); c.stroke(); eye(c, -4, 1, 4); eye(c, 6, 1, 4); P2(c, 'M-9 -5L-1 -2M11 -5L4 -2', null, 2.5); },
  bear(c, [A, B, C] = ['#c87a40', '#b56a34', '#f0b98a']) { circ(c, -19, -25, 10, B); circ(c, 19, -25, 10, B); circ(c, -19, -25, 4, C, 0); circ(c, 19, -25, 4, C, 0); circ(c, -25, 10, 9, B); circ(c, 25, 10, 9, B); circ(c, -13, 27, 9, B); circ(c, 13, 27, 9, B); circ(c, 0, 12, 23, A); circ(c, 0, 15, 14, C, 0); circ(c, 0, -14, 22, A); circ(c, 0, -7, 10, C, 0); circ(c, 0, -11, 3.5, INK, 0); eye(c, -9, -18, 5); eye(c, 9, -18, 5); P2(c, 'M-16 -26L-5 -22M16 -26L5 -22M-5 -2Q0 -6 5 -2', null, 3); P2(c, 'M0 8L-10 3V14zM0 8L10 3V14z', '#e0402f', 2); },
  balloon(c, [A, B] = ['#ff7ab8', '#c2408a']) { P2(c, 'M0 20Q-6 28 1 36', null, 2); P2(c, 'M0 17L-5 24H5z', B, 2); P2(c, 'M0 19Q-20 6 -19 -8Q-17 -25 0 -25Q17 -25 19 -8Q20 6 0 19z', A); P2(c, 'M-4 15Q12 8 15 -8Q22 4 0 19z', B, 0); P2(c, 'M-12 -10Q-11 -18 -4 -20', null, 0); c.strokeStyle = '#fff'; c.lineWidth = 4; c.stroke(new Path2D('M-12 -9Q-12 -17 -5 -19')); eye(c, -4, -5, 4.5); eye(c, 8, -5, 4.5); P2(c, 'M-2 6Q2 2 7 6', null, 2.5); },
  boss(c) { c.save(); c.scale(3.2, 3.2); ART.duck(c); P2(c, 'M-5 -24L-7 -36L0 -30L5 -38L9 -30L16 -35L14 -23z', '#e0402f', 2); circ(c, 5, -28, 2, '#fff', 0); c.restore(); },
  demon(c) { P2(c, 'M-18 4Q-32 2 -28 -12L-34 -8M-28 -12L-22 -7', null, 3); ART.duck(c, ['#e0301e', '#98170f', '#ff7a4a']); P2(c, 'M-3 -22Q-9 -30 -6 -37Q0 -33 4 -25zM10 -24Q14 -33 20 -35Q20 -27 15 -20z', '#fff4d6', 2.5); P2(c, 'M1 -21L10 -17', null, 3.5); },
  bomb(c) { P2(c, 'M-14 -13V15Q0 22 14 15V-13z', '#4a4458'); P2(c, 'M-14 -5V11Q0 17 14 11V-5Q0 1 -14 -5z', '#e0301e', 2); P2(c, 'M7 -10V18L13 15V-11z', '#2a102055', 0); c.beginPath(); c.ellipse(0, -13, 14, 5, 0, 0, T); c.fillStyle = '#6b647c'; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke(); P2(c, 'M0 -14Q1 -24 9 -25', null, 3.5); P2(c, 'M10 -34L12 -28L18 -27L13 -23L14 -17L9 -21L4 -19L6 -25L3 -30L9 -29z', '#ffd23f', 2); eye(c, -4, 3, 4); eye(c, 6, 3, 4); P2(c, 'M-10 -4L-1 0M12 -4L4 0', null, 3); },
  water(c) { ART.balloon(c, ['#5ab8ff', '#2460c4']); P2(c, 'M-16 2Q-10 -3 -5 2T6 2T16 1Q12 10 0 18Q-12 10 -16 2z', '#bfe6ff88', 0); P2(c, 'M16 -24Q21 -17 21 -14A5 5 0 0 1 11 -14Q11 -17 16 -24z', '#bfe6ff', 2); },
  polar(c) { ART.bear(c, ['#f4fbff', '#cfe3f0', '#ffffff']); P2(c, 'M-19 3Q0 12 19 3V10Q0 19 -19 10zM8 10L16 11L14 27L6 25z', '#2460c4', 2.5); P2(c, 'M-24 14L-21 22L-18 14zM18 14L21 22L24 14z', '#9fe4ff', 2); },
  cannon(c) {
    P2(c, 'M-58 20H44L56 52H-64z', '#8a3a1e', 4); P2(c, 'M-56 -6Q-64 -34 -36 -44L40 -74L62 -30L-8 20Q-44 30 -56 -6z', '#4a63d8', 4); P2(c, 'M-52 2Q-40 20 -8 12L56 -33L62 -30L-8 20Q-44 30 -52 2z', '#2b3c96', 0);
    P2(c, 'M34 -80L48 -84L74 -32L62 -24z', '#ffd23f', 4); P2(c, 'M-20 -50L-6 -56L20 -1L6 8z', '#ffd23f', 3); P2(c, 'M52 -74Q66 -82 82 -84M64 -58Q78 -60 88 -54M58 -66L78 -72', null, 4); circ(c, 84, -84, 5, '#ff5ad0'); circ(c, 90, -54, 5, '#5ab8ff'); circ(c, 80, -72, 4, '#ffd23f');
    P2(c, 'M-56 -18Q-70 -24 -70 -38', null, 4); P2(c, 'M-70 -52L-66 -43L-57 -41L-64 -35L-62 -26L-70 -31L-78 -26L-76 -35L-83 -41L-74 -43z', '#ff7a2e', 3);
    eye(c, -34, -16, 10); eye(c, 28, -40, 10); P2(c, 'M-46 -30L-24 -27M40 -58L16 -46', null, 6); P2(c, 'M-22 2Q2 -14 18 -14', null, 5);
    for (const x of [-38, 32]) { circ(c, x, 48, 24, '#e0301e', 4); circ(c, x, 48, 14, '#fff4d6', 3); P2(c, `M${x - 14} 48h28M${x} 34v28`, null, 3); circ(c, x, 48, 5, '#ffd23f', 3); }
  },
};
const foeArt = {};
for (const k in ART) for (const white of [0, 1]) {
  const s = document.createElement('canvas'), b = TYPES[k].big, z = b ? 300 : 110; s.width = s.height = z * 2; const c = s.getContext('2d'); c.translate(z, z); c.scale(b ? 1.7 : 2, b ? 1.7 : 2); ART[k](c);
  if (white) { c.globalCompositeOperation = 'source-atop'; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#ffffffc0'; c.fillRect(0, 0, z * 2, z * 2); } foeArt[k + white] = s;
}
function paintFloor() {
  floor = document.createElement('canvas'); floor.width = cv.width; floor.height = cv.height; const c = floor.getContext('2d'); c.scale(cv.width / VW, cv.height / VH);
  c.fillStyle = '#17968f'; c.fillRect(0, 0, VW, VH); const X = VW / 2, Y = VH / 2, R = Math.hypot(VW, VH);
  c.fillStyle = '#1ea39b'; for (let i = 0; i < 16; i += 2) { c.beginPath(); c.moveTo(X, Y); c.arc(X, Y, R, i * T / 16, (i + 1) * T / 16); c.fill(); }
  const q = Math.min(VW, VH) * .36; circ(c, X, Y, q, '#2bb3a9', 0); c.lineWidth = 8; c.strokeStyle = '#0f7a75'; c.stroke(); c.beginPath(); c.arc(X, Y, q - 16, 0, T); c.lineWidth = 3; c.stroke();
  c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * T / 10 - T / 4, r = i % 2 ? q * .3 : q * .68; c.lineTo(X + Math.cos(a) * r, Y + Math.sin(a) * r); } c.closePath(); c.fillStyle = '#17968f'; c.fill();
  let sd = 7; const R2 = () => (sd = sd * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 90; i++) { c.save(); c.translate(R2() * VW, R2() * VH); c.rotate(R2() * 6); c.fillStyle = ['#ffd23f', '#ff7a6a', '#fff4d6', '#0f7a75'][i % 4]; c.globalAlpha = .55; c.fillRect(-4, -1.5, 8, 3); c.restore(); }
  const n = Math.ceil(VW / 44); for (let i = 0; i < n; i++) { const w = VW / n; c.fillStyle = '#0a5f5b55'; c.beginPath(); c.arc((i + .5) * w, 26, w / 2, 0, Math.PI); c.fill(); c.fillStyle = i % 2 ? '#fff4d6' : '#d9392b'; c.beginPath(); c.moveTo(i * w, 0); c.lineTo(i * w, 18); c.arc((i + .5) * w, 18, w / 2, Math.PI, 0, true); c.lineTo((i + 1) * w, 0); c.fill(); }
}
function drawGun() {
  const w = cur, k = gunScale(w), f = Math.cos(P.aim) < 0 ? -1 : 1; let a = gunAngle(w);
  if (swing) { const q = Math.min(1, swing.t / swing.len); a += swing.dir * f * (q - .5) * swing.arc; }
  g.save(); g.translate(P.x, P.y + 6); g.rotate(a); g.translate(14 - kick * (3 + w.recoil * .8), 0); g.scale(k, k * f); g.drawImage(sprite(w), -w.grip[0], -w.grip[1], 320, 160); g.restore();
  g.save(); g.translate(P.x, P.y + 6); g.rotate(a); circ(g, 14 - kick * 3, 0, 5.5, '#ffcf9f', 2.5); g.restore();
}
function drawHero() {
  const b = Math.abs(Math.sin(P.walk)) * 3, st = Math.sin(P.walk) * 5, f = Math.cos(P.aim) < 0 ? -1 : 1;
  g.fillStyle = '#0a4f4c66'; g.beginPath(); g.ellipse(P.x, P.y + 27, 19, 6, 0, 0, T); g.fill();
  if (P.inv > 0 && state === 'play' && Math.floor(clock * 16) % 2) g.globalAlpha = .45;
  if (Math.sin(P.aim) < -.35) drawGun();
  g.save(); g.translate(P.x, P.y - b); g.scale(f, 1);
  P2(g, `M-9 14V${24 + st}M7 14V${24 - st}`, null, 9); g.strokeStyle = '#4a63d8'; g.lineWidth = 4.5; g.stroke(new Path2D(`M-9 14V${22 + st}M7 14V${22 - st}`));
  P2(g, 'M-14 -4Q-17 18 -10 18H9Q16 18 13 -4z', '#fff4d6'); P2(g, 'M-14 1H14M-15 8H14M-14 15H13', null, 0); g.strokeStyle = '#e0402f'; g.lineWidth = 3.5; g.stroke(new Path2D('M-13 1H12M-14 8H13M-12 14.500H11'));
  circ(g, 0, -13, 14, '#ffcf9f'); eye(g, 3, -13, 3.6); eye(g, 11, -13, 3.6); P2(g, 'M4 -5Q8 -3 11 -6', null, 2);
  P2(g, 'M-14 -18H13V-31Q0 -36 -14 -31z', '#e0402f'); P2(g, 'M-14 -23H13', null, 0); g.strokeStyle = '#ffd23f'; g.lineWidth = 4; g.stroke(new Path2D('M-13 -22H12')); P2(g, 'M-19 -18H19', null, 5);
  g.restore(); if (Math.sin(P.aim) >= -.35) drawGun(); g.globalAlpha = 1;
  if (P.ice > 0) { g.globalAlpha = .6; P2(g, `M${P.x - 27} ${P.y - 36}l12 -8h32l10 10v58l-9 8h-38l-9 -9z`, '#9fe4ff'); g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke(new Path2D(`M${P.x - 17} ${P.y - 28}v22M${P.x - 8} ${P.y - 32}v10`)); }
  if (P.shield > 0) { g.globalAlpha = .35; circ(g, P.x, P.y - 4, 44, cur.color, 0); g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(P.x, P.y - 4, 44, 0, T); g.stroke(); }
}
const label = (s, x, y, c) => { g.font = '400 16px "Bowlby One",Impact,sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = INK; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); };
function render() {
  const k = cv.width / VW; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(floor, 0, 0); const sh = calm ? 0 : shake; g.setTransform(k, 0, 0, k, rnd(-sh, sh) * k * .6, rnd(-sh, sh) * k * .6);
  for (const z of zones) {
    if (z.k === 'hole') { for (let i = 5; i; i--) { g.globalAlpha = .22; circ(g, z.x, z.y, z.r * i / 5 * (1 + Math.sin(clock * 8 + i) * .04), i % 2 ? z.c : INK, 0); } g.globalAlpha = 1; circ(g, z.x, z.y, 24, '#12040c', 0); }
    if (z.k === 'meteor') { g.globalAlpha = .4; circ(g, z.x, z.y, z.r * .5, INK, 0); g.globalAlpha = 1; const s = sprite(z.w, 1), y = z.t * 700; g.save(); g.translate(z.x + y * .4, z.y - y); g.rotate(1.95); g.drawImage(s, -32, -32, 64, 64); g.restore(); }
  }
  const crowd = state === 'menu' ? MENU : foes;
  for (const e of crowd) { g.fillStyle = '#0a4f4c55'; g.beginPath(); g.ellipse(e.x, e.y + e.r * .95, e.r * .95, e.r * .3, 0, 0, T); g.fill(); }
  for (const e of crowd) {
    const b = TYPES[e.kind].big, t = TYPES[e.kind].r, q = e.r / t, z = (b ? 300 / 1.7 : 55) * q, hop = like(e) === 'balloon' ? Math.sin(e.t * 3) * 5 : Math.abs(Math.sin(e.t * 7)) * 4;
    g.save(); g.translate(e.x, e.y - hop); g.rotate(like(e) === 'can' ? Math.sin(e.t * 12) * .25 : Math.sin(e.t * 7) * .08); g.scale(e.left ? -1 : 1, 1); g.drawImage(foeArt[e.kind + (e.hit > 0 ? 1 : 0)], -z, -z, z * 2, z * 2); g.restore();
    const Y = e.y - hop;
    if (e.rad > 0) { g.globalAlpha = .28 + Math.sin(clock * (e.rad < 4 ? 20 : 6)) * .12; circ(g, e.x, Y, e.r * 1.25, '#8dff3a', 0); g.globalAlpha = 1; label(Math.ceil(e.rad), e.x, Y + 5, '#d8ff5a'); }
    if (e.psn > 0) { g.globalAlpha = .3; circ(g, e.x, Y, e.r, '#5cc22a', 0); g.globalAlpha = 1; }
    if (e.stun > 0) for (let i = 0; i < 3; i++) { const a = clock * 6 + i * T / 3; circ(g, e.x + Math.cos(a) * e.r * .8, Y - e.r * 1.05 + Math.sin(a) * 5, 4, '#ffd23f', 2); }
    if (e.ice > 0 || (stop > 0 && state !== 'menu')) { g.globalAlpha = .4; circ(g, e.x, e.y - hop, e.r * 1.15, '#bdf0ff', 0); g.globalAlpha = 1; }
    if (e.hp < e.max) { const w = e.r * 1.7; g.fillStyle = INK; g.fillRect(e.x - w / 2 - 2, e.y - e.r - 20, w + 4, 8); g.fillStyle = '#ffd23f'; g.fillRect(e.x - w / 2, e.y - e.r - 18, w * Math.max(0, e.hp / e.max), 4); }
  }
  for (const m of pals) { const s = m.r * 1.5; g.save(); g.translate(m.x, m.y + Math.sin(m.t * 18) * 2); if (Math.cos(m.a) < 0) g.scale(-1, 1); g.drawImage(sprite(m.w, 1), -s, -s, s * 2, s * 2); g.restore(); }
  if (state !== 'menu') drawHero();
  for (const b of shots) {
    const w = b.w, a = Math.atan2(b.vy, b.vx), s = Math.max(8, b.r * 1.35); let y = b.y, q = 1; if (w.mode === 'lob') { const p = 1 - b.life / b.full, h = Math.sin(p * Math.PI); y -= h * 90 * Math.min(1, b.full); q = 1 + h * .35; g.fillStyle = '#0a4f4c66'; g.beginPath(); g.ellipse(b.x, b.y, s * .7, s * .3, 0, 0, T); g.fill(); }
    g.globalAlpha = .4; g.strokeStyle = w.color; g.lineWidth = b.r * .8; g.lineCap = 'round'; g.beginPath(); g.moveTo(b.x, y); g.lineTo(b.x - b.vx * .045, y - b.vy * .045); g.stroke(); g.globalAlpha = 1;
    g.save(); g.translate(b.x, y); g.rotate(a); g.scale(q, Math.cos(a) < 0 ? -q : q); g.drawImage(sprite(w, 1), -s, -s, s * 2, s * 2); g.restore();
  }
  if (swing) { const q = Math.max(0, 1 - swing.t / (swing.len + .1)); g.globalAlpha = q * .55; g.fillStyle = cur.color; g.beginPath(); g.arc(P.x, P.y, cur.range, P.aim - swing.arc / 2, P.aim + swing.arc / 2); g.arc(P.x, P.y, cur.range * .6, P.aim + swing.arc / 2, P.aim - swing.arc / 2, true); g.fill(); g.globalAlpha = 1; }
  for (const b of darts) {
    g.save(); g.translate(b.x, b.y); g.rotate(Math.atan2(b.vy, b.vx));
    if (b.k === 'drop') { P2(g, 'M-15 0Q-2 -10 5 -8Q13 -5 13 0Q13 5 5 8Q-2 10 -15 0z', '#5ab8ff'); circ(g, 5, -3, 2.5, '#fff', 0); g.restore(); continue; }
    if (b.k === 'spark') { P2(g, 'M10 0L2 4L-12 0L2 -4z', ['#ffd23f', '#ff5ad0', '#5ab8ff'][b.hue], 2); g.restore(); continue; }
    if (b.k === 'rocket') { P2(g, 'M-52 0H-20', null, 7); P2(g, 'M-26 -12L-40 -24H-18zM-26 12L-40 24H-18z', '#ffd23f'); P2(g, 'M-30 -14H14V14H-30z', '#ff5ad0'); P2(g, 'M-20 -14H-10V14H-20zM0 -14H10V14H0z', '#fff4d6', 2); P2(g, 'M14 -19L44 0L14 19z', '#4a63d8'); g.restore(); continue; }
    P2(g, 'M-12 -5L-6 0L-12 5M-10 0H6', null, 4); P2(g, 'M4 -4L14 0L4 4z', '#ff5a4a', 2); g.restore(); }
  for (const z of zones) {
    if (z.k === 'boom') { const q = 1 - z.t / .3; g.globalAlpha = 1 - q; circ(g, z.x, z.y, z.r * (.4 + q * .6), z.c2, 0); circ(g, z.x, z.y, z.r * (.3 + q * .4), z.c, 0); circ(g, z.x, z.y, z.r * .3 * (1 - q), '#fff', 0); g.globalAlpha = 1; }
    if (z.k === 'beam') { const x = z.x + Math.cos(z.a) * z.len, y = z.y + Math.sin(z.a) * z.len; g.lineCap = 'round'; for (const [w, c, o] of [[1.5, z.c2, .5], [.9, z.c, 1], [.35, '#fff', 1]]) { g.globalAlpha = o; g.strokeStyle = c; g.lineWidth = Math.max(2, z.w * w * Math.min(1, z.t * 14)); g.beginPath(); g.moveTo(z.x, z.y); g.lineTo(x, y); g.stroke(); } g.globalAlpha = 1; }
    if (z.k === 'arc') { g.strokeStyle = z.c; g.lineWidth = 3; g.beginPath(); g.moveTo(z.x, z.y); g.lineTo((z.x + z.x2) / 2 + rnd(-16, 16), (z.y + z.y2) / 2 + rnd(-16, 16)); g.lineTo(z.x2, z.y2); g.stroke(); }
    if (z.k === 'flash') circ(g, z.x, z.y, z.r, z.c, 0);
  }
  for (const b of bits) { g.fillStyle = b.c; const r = b.r * Math.min(1, b.t * 4); g.fillRect(b.x - r, b.y - r, r * 2, r * 2); }
  g.font = '400 17px "Bowlby One",Impact,sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; for (const t of texts) { g.lineWidth = 4; g.strokeStyle = INK; g.strokeText(t.s, t.x, t.y); g.fillStyle = '#fff'; g.fillText(t.s, t.x, t.y); }
  if (state !== 'menu') { if (P.ice > 0) label('Frozen', P.x, P.y - 48, '#bdf0ff'); else if (P.burn > 0) label('Burning', P.x, P.y - 48, '#ff9a2e'); }
  for (const s of [stickL, stickR]) if (s && state === 'play') { g.globalAlpha = .35; circ(g, s.ox, s.oy, 45, INK, 0); const l = Math.max(1, Math.hypot(s.dx, s.dy) / 45); g.globalAlpha = .8; circ(g, s.ox + s.dx / l, s.oy + s.dy / l, 20, '#fff4d6', 0); g.globalAlpha = 1; }
  if (ptr.mouse && state === 'play') { g.lineWidth = 3; g.strokeStyle = '#fff'; g.beginPath(); g.arc(ptr.x, ptr.y, 11, 0, T); g.stroke(); circ(g, ptr.x, ptr.y, 2.5, '#fff', 0); }
}
let MENU = [];
function hud() {
  const s = rt(cur); $('hpbar').style.transform = `scaleX(${P.hp / 100})`; $('hptext').textContent = Math.ceil(P.hp); $('wave').textContent = `Wave ${wave}`; $('score').textContent = score.toLocaleString();
  const rule = CATS[cur.category];
  $('ammo').textContent = rule.inf ? 'Endless' : rule.once ? (s.ammo > 0 ? `${s.ammo} left` : 'Out of bullets') : s.rel ? 'Reloading' : `${s.ammo === Infinity ? cur.mag : s.ammo} / ${cur.mag}`; $('abfill').style.transform = `scaleX(${1 - s.ab / cur.ability.cooldown})`; $('ability').classList.toggle('ready', s.ab <= 0);
}
function size() {
  const b = $('arena').getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (b.width < 2 || b.height < 2) return; const ow = VW, oh = VH; S = Math.sqrt(b.width * b.height / (900 * 620)); VW = b.width / S; VH = b.height / S; cv.width = Math.round(b.width * d); cv.height = Math.round(b.height * d); paintFloor();
  if (state === 'menu') { P.x = VW / 2; P.y = VH * .5; } else for (const o of [P, ...foes]) { o.x *= VW / ow; o.y *= VH / oh; }
  MENU = [['demon', .12, .3], ['polar', .86, .3], ['bomb', .2, .74], ['balloon', .78, .7], ['duck', .9, .84], ['can', .08, .55], ['duck', .35, .9]].map(([kind, x, y], i) => ({ kind, x: x * VW, y: y * VH, r: TYPES[kind].r * 1.25, t: i, left: x > .5 }));
}
const sizer = new ResizeObserver(() => { size(); render(); });
let last = performance.now();
function frame(now) {
  const dt = Math.min(.033, (now - last) / 1000); last = now;
  if (state === 'play' && document.activeElement !== $('idea')) { update(dt); drift(dt); } else if (state === 'menu') { if (!calm) for (const e of MENU) e.t += dt * .5; drift(dt); }
  render(); hud(); requestAnimationFrame(frame);
}
function start(saved) {
  equip(all()[0]); drawRack(); size();
  if (saved?.idea) $('idea').value = String(saved.idea); countWords();
  if (saved?.wave) { const w = all().find(w => w.id === saved.cur); if (w) equip(w); newGame(clamp(saved.wave, 1, 999)); score = clamp(saved.score, 0, 1e12); P.hp = clamp(saved.hp, 1, 100); state = 'pause'; show(); } else show();
  sizer.observe($('arena')); requestAnimationFrame(frame);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ idea: $('idea').value, cur: cur?.id, ...(state === 'play' || state === 'pause' ? { wave, score, hp: P.hp } : {}) }));
if (hot?.ready) hot.ready(start); else start(hot?.data);
}
