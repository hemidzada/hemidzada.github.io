// Imposter on one phone. No library, no account; names and settings stay in this browser.
(() => {
'use strict';
const C = window.IMP, T = C.t, A = C.assets, D = document;
const CH = ['fox', 'frog', 'bunny', 'chick', 'bear', 'cat', 'monster', 'blob'];
const DISC = ['#F0883A', '#3DBE8B', '#F06CA6', '#F4B61C', '#B596E6', '#5AA5E6', '#D9405A', '#7B57D6'];
const TALK = [0, 60, 120, 180, 240, 300], MIN = 3, MAX = 12, GOAL = 5;
const $ = (s, r = D) => r.querySelector(s), $$ = (s, r = D) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const raw = (k, v = {}) => T[k].replace(/\{(\w+)\}/g, (_, n) => v[n]);
const t = (k, v) => esc(raw(k, v));
const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const store = (box, k, v) => { try { if (v === undefined) return JSON.parse(box().getItem(k)); v === null ? box().removeItem(k) : box().setItem(k, JSON.stringify(v)); } catch { return null; } };
const LS = () => localStorage, SS = () => sessionStorage;

// ---- words: "hint/other hint:a,b,c,d;..." ----
const WORDS = {};
for (const p in C.words) WORDS[p] = C.words[p].split(';').flatMap((g, i) => { const [hs, ws] = g.split(':'), all = ws.split(','); return all.map(word => ({ word, hints: hs.split('/'), group: p + i, pack: p, options: all })); });

// ---- state ----
const clean = s => {
  s = s && Array.isArray(s.players) ? s : { players: [0, 1, 2, 3].map(a => ({ n: '', a })) };
  s.players = s.players.slice(0, MAX).map(p => ({ n: String(p.n || '').slice(0, 18), a: (p.a | 0) % 8, s: p.s | 0 }));
  while (s.players.length < MIN) s.players.push(newcomer(s.players));
  const pick = (v, d) => v === undefined ? d : v;
  return { players: s.players, imps: pick(s.imps, 1), pack: WORDS[s.pack] ? s.pack : 'mixed', talk: TALK.includes(s.talk) ? s.talk : null, hint: pick(s.hint, true), secret: pick(s.secret, false), snd: pick(s.snd, true), old: Array.isArray(s.old) ? s.old : [], groups: Array.isArray(s.groups) ? s.groups : [], n: s.n | 0, at: +s.at || 0 };
};
const newcomer = ps => { const n = CH.map((_, i) => ps.filter(p => p.a === i).length); return { n: '', a: n.indexOf(Math.min(...n)), s: 0 }; };
let S = clean(store(LS, 'imposter')), R = null, dlg = null, tick = 0, wake = null, pending = [];
const reset = () => { S.n = 0; S.players.forEach(p => { p.s = 0; }); };
if (Date.now() - S.at > 432e5) reset(); // another evening, a new match
const talkTime = () => S.talk ?? (S.players.length < 5 ? 120 : S.players.length < 10 ? 180 : 300);
const over = () => R.ph === 'result' || R.ph === 'final';
const save = () => store(LS, 'imposter', S);
const keep = () => store(SS, 'imposter.round', R);
const name = i => S.players[i].n.trim() || raw('player', { n: i + 1 });
const maxImps = n => Math.max(1, Math.min(3, Math.floor((n - 1) / 2)));
const isImp = i => R.imps.includes(i);
const later = (f, ms) => pending.push(setTimeout(f, ms));

// ---- counting (off until C.count has an address; sends only the event name and the language) ----
const count = e => { if (C.count) try { navigator.sendBeacon(C.count, new URLSearchParams({ e, l: C.lang })); } catch {} };

// ---- sound and touch ----
const SND = ['tap', 'hold', 'card', 'confirm', 'drum_rise', 'caught', 'reveal_guest', 'reveal_imposter', 'imposter_wins'], snds = {}, els = {};
let ac = null; // one audio context, started by a tap, so that sounds from timers also play on an iPhone
function sounds() {
  try {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); SND.forEach(async n => { try { const b = await (await fetch(`${A}s/${n}.mp3`)).arrayBuffer(); ac.decodeAudioData(b, x => { snds[n] = x; }, () => {}); } catch {} }); }
    if (ac.state !== 'running') ac.resume();
  } catch {}
}
const snd = (n, v = .6) => { if (!S.snd) return; try { if (ac && snds[n]) { const a = ac.createBufferSource(), k = ac.createGain(); a.buffer = snds[n]; k.gain.value = v; a.connect(k); k.connect(ac.destination); a.start(); } else { const a = els[n] = els[n] || new Audio(`${A}s/${n}.mp3`); a.currentTime = 0; a.volume = v; a.play()?.catch?.(() => {}); } } catch {} };
const buzz = p => { try { navigator.vibrate?.(p); } catch {} };
const awake = async on => { try { if (on && !wake) wake = await navigator.wakeLock?.request('screen'); if (!on && wake) { wake.release(); wake = null; } } catch {} };

// ---- pieces ----
const svg = (d, w = 2.4) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  on: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.500zM15.500 9a4 4 0 010 6M18 6.500a8 8 0 010 11"/>'),
  off: svg('<path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>'),
  go: svg('<path d="M9 5l7 7-7 7"/>'),
  fp: svg('<path d="M12 11.500c0 3-.5 6-2 8.700M8.800 12a3.200 3.200 0 016.400 0c0 3-.3 5.500-1.200 8M5.800 16.500c.4-1.400.5-2.900.5-4.500a5.700 5.700 0 0111.400 0c0 2.300-.1 4.300-.5 6.300M3.800 13.500V12a8.200 8.200 0 0114-5.800M20 10.500c.3 1.500.2 3.500.1 5M6.200 6.100a8.200 8.200 0 013-1.800"/>', 1.5),
};
const face = a => `<span class="face" style="--d:${DISC[a]}"><img src="${A}c/${CH[a]}_h.webp" alt="" width="220" height="220" draggable="false"></span>`;
const body = (a, cls = 'life', alt = '') => `<img class="${cls}" src="${A}c/${CH[a]}.webp" alt="${alt}" draggable="false">`;
const pose = (i, p) => `${A}p/${CH[S.players[i].a]}_${p}.webp`;
const btn = (act, label, cls = '', more = '') => `<button class="btn ${cls}" data-do="${act}" ${more}>${label}</button>`;
const bar = (mid = '') => `<div class="bar"><button class="ic" data-do="close" aria-label="${t('close')}">${IC.x}</button>${mid}<button class="ic" data-do="snd" aria-label="${t('sound')}" aria-pressed="${S.snd}">${S.snd ? IC.on : IC.off}</button></div>`;
const dots = (n, at) => `<div class="dots" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${i < at ? 'ok' : i === at ? 'on' : ''}"></i>`).join('')}</div>`;
const head = (big, small = '', sub = '') => `<div class="hd">${small ? `<p>${small}</p>` : ''}<h2 data-fit="24" tabindex="-1">${big}</h2>${sub ? `<p class="s">${sub}</p>` : ''}</div>`;
const appRow = where => `<a class="more" data-play="${where}" href="${esc(C.play + where)}" target="_blank" rel="noopener"><img src="${A}icon.webp" alt="" width="44" height="44"><span>${t('app')}<small> ${t('app2')}</small></span>${IC.go}</a>`;
const preload = (...u) => u.forEach(s => { new Image().src = s; });
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// ---- screens ----
const V = {
  setup() {
    const n = S.players.length; S.imps = Math.min(S.imps, maxImps(n));
    const step = (what, val, lo, hi) => `<span class="stp"><button data-do="${what}-" aria-label="${t('less')}" ${lo ? 'disabled' : ''}>−</button><b aria-live="polite">${val}</b><button data-do="${what}+" aria-label="${t('more')}" ${hi ? 'disabled' : ''}>+</button></span>`;
    const tog = (k, label, sub = '') => `<button class="row" role="switch" aria-checked="${S[k]}" data-do="tog" data-k="${k}"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span><span class="tog"></span></button>`;
    return bar() + head(t('who'), '', t('goal')) + `<div class="set">
      <div class="chips" role="group" aria-label="${t('words')}">${Object.keys(T.packs).map(k => `<button data-do="pack" data-k="${k}" aria-pressed="${S.pack === k}">${esc(T.packs[k])}</button>`).join('')}</div>
      <div class="row"><span>${t('players')}</span>${step('n', n, n <= MIN, n >= MAX)}</div>
      <ul class="nam">${S.players.map((p, i) => `<li><button class="f" data-do="face" data-i="${i}" aria-label="${t('face')}">${face(p.a)}</button><input data-i="${i}" value="${esc(p.n)}" placeholder="${t('player', { n: i + 1 })}" maxlength="18" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="${i < n - 1 ? 'next' : 'done'}" aria-label="${t('player', { n: i + 1 })}">${n > MIN ? `<button class="ic" data-do="del" data-i="${i}" aria-label="${t('remove', { name: name(i) })}">${IC.x}</button>` : ''}</li>`).join('')}</ul>
      <p class="note">${t('names')}</p>
      <div class="row"><span>${t('imps')}</span>${step('m', S.imps, S.imps <= 1, S.imps >= maxImps(n))}</div>
      <div class="row"><span>${t('talk')}</span>${step('t', talkTime() ? t('min', { n: talkTime() / 60 }) : t('off'), !talkTime(), talkTime() === 300)}</div>
      ${tog('hint', t('hint'))}${tog('secret', t('secret'), t('secret2'))}
      ${S.n ? btn('reset', t('reset'), 'b2') : ''}
    </div><div class="ctl">${btn('start', t('start'))}</div>`;
  },
  pass() {
    const peek = R.peek !== undefined, i = R.peek ?? R.i, n = S.players.length, last = R.i === n - 1, a = S.players[i].a;
    if (R.seen) { // the fingerprint goes away, so the next person can't open the last role by mistake
      const j = peek || last ? i : i + 1, me = j === i;
      return bar(peek ? '' : dots(n, j)) + head(esc(name(j)), me ? '' : t('pass_')) + `<div class="stage">${body(S.players[j].a, me ? 'life still' : 'life')}</div>
      <div class="ctl">${btn('seen', peek ? t('done') : last ? t('ready') : t('iam', { name: name(j) }))}${btn('relook', t('look', { name: name(i) }), 'b2')}</div>`;
    }
    const imp = isImp(i), k = imp ? t('youare') : t('your'), big = imp ? t('imposter') : esc(R.word);
    return bar(peek ? '' : dots(n, R.i)) + head(esc(name(i)), t('pass_')) +
      `<div class="stage">${body(a, i && !peek ? 'life still' : 'life')}<div class="role" aria-hidden="true"><p class="k">${k}</p><strong data-fit="22">${big}</strong><p class="e">${imp ? (S.hint ? t('hintis', { h: R.hint }) : t('nohint')) : t('guest')}</p><p class="e">${imp ? t('act') : ''}</p><p class="e k">${t('topic', { c: T.packs[R.pack] })}</p></div></div>
      <div class="ctl"><button class="fp" aria-label="${t('hold')}">${IC.fp}<svg class="ring" viewBox="0 0 136 136" aria-hidden="true"><circle cx="68" cy="68" r="62.200"/></svg></button>
      <p class="lbl">${t('hold')}</p><p class="s">${t('only', { name: name(i) })}</p>${peek ? btn('seen', t('done'), 'b2') : ''}</div>`;
  },
  talk() {
    return bar() + head(t('starts', { name: name(R.start) }), '', `${t('clue')}${R.imps.length > 1 ? `<br>${t('plur', { n: R.imps.length })}` : ''}`) + `<div class="stage">${body(S.players[R.start].a)}</div>
      <div class="ctl">${talkTime() ? '<p class="clock" role="timer"></p>' : ''}<div class="mini">${S.players.map((p, i) => `<button data-do="peek" data-i="${i}" aria-label="${esc(name(i))}">${face(p.a)}<small>${esc(name(i))}</small></button>`).join('')}</div><p class="s">${t('forgot')}</p>${btn('vote', t('vote'))}</div>`;
  },
  vote() {
    const n = S.players.length, c = n <= 4 ? 2 : n <= 9 ? 3 : 4, one = S.secret, many = R.imps.length > 1, back = btn('back', t('back'), 'b2'), lastRow = c => n % c ? n - n % c : -1, at = c => c - n % c + 1;
    return bar(one ? dots(n, R.i) : '') + (one ? head(t('votes', { name: name(R.i) }), '', t('voteq')) : head(t(many ? 'whoisn' : 'whois'), '', t('point'))) +
      `<div class="grid${n > 9 ? ' many' : ''}" style="--c:${c};--l:${n <= 6 ? 3 : 4}">${S.players.map((p, i) => `<button class="crd${i === lastRow(c) ? ' fc' : ''}${i === lastRow(n <= 6 ? 3 : 4) ? ' fl' : ''}" style="--x:${at(c)};--y:${at(n <= 6 ? 3 : 4)}" data-do="sel" data-i="${i}" aria-pressed="${R.sel === i}" ${one && i === R.i ? 'disabled' : ''}><span class="pic">${face(p.a)}</span><span class="n">${one && i === R.i ? t('you') : esc(name(i))}</span></button>`).join('')}</div>
      <div class="ctl">${btn('confirm', t('confirm'), '', R.sel === undefined ? 'disabled' : '')}${one ? (R.votes.length ? '' : back) : `<div class="pair">${btn('tie', t('tie'), 'b2', `aria-pressed="${R.sel === -1}"`)}${back}</div>`}</div>`;
  },
  reveal() {
    const a = R.acc, got = a !== null && isImp(a), many = R.imps.length > 1;
    if (a === null) return bar() + head(t('tie'), '', t(many ? 'tiedn' : 'tied')) + `<div class="stage"><div class="win">${[0, 1, 2].map(i => `<img src="${pose(i, 'cleared')}" alt="" draggable="false">`).join('')}</div></div><div class="ctl">${btn('result', t('see'))}</div>`;
    if (!R.lit) return bar() + head(t('isit', { name: name(a) })) + `<div class="stage">${body(S.players[a].a, '')}</div><div class="ctl"><div class="slot"></div></div>`;
    return bar() + head(got ? t('caught') : t('wrong'), '', got ? t(many ? 'wasn' : 'was', { name: name(a) }) : t('inno', { name: name(a) })) +
      `<div class="stage"><img class="pop" src="${pose(a, got ? 'caught' : 'cleared')}" alt="" draggable="false"></div><div class="ctl late">${got ? btn('guess', t('chance', { name: name(a) })) : btn('result', t('see'))}</div>`;
  },
  guess() {
    return bar() + head(t('guess', { name: name(R.acc) }), '', t('guess2')) + `<div class="stage">${body(S.players[R.acc].a)}</div>
      <div class="ctl"><div class="opts">${R.options.map((w, i) => `<button data-do="opt" data-i="${i}" aria-pressed="${R.sel === i}">${esc(w)}</button>`).join('')}</div>${btn('answer', t('confirm'), '', R.sel === undefined ? 'disabled' : '')}</div>`;
  },
  result() {
    const w = winners(), many = R.imps.length > 1, who = R.imps.map(name).join(', ');
    const big = R.win === 'imp' ? (many && !R.stole ? t('fooledn') : esc(name(R.stole ? R.acc : R.imps[0]))) : t('gwin');
    const sub = R.win === 'imp' ? (R.stole ? t('stole') : many ? esc(who) : t('fooled')) : t(many ? 'gsubn' : 'gsub', { name: who });
    return confetti() + bar() + head(big, '', sub) + podium(w) + `<div class="sheet"><p class="k">${t('wordwas')}</p><p class="w" data-fit="20">${esc(R.word)}</p>${table()}
      ${S.players.some(p => p.s >= GOAL) ? btn('final', t('seewin')) : btn('start', t('roundn', { n: S.n + 1 }))}<div class="pair">${btn('edit', t('edit'), 'b2')}${btn('share', t('share'), 'b2')}</div>${appRow('result')}</div>`;
  },
  final() {
    const top = Math.max(...S.players.map(p => p.s)), w = S.players.map((_, i) => i).filter(i => S.players[i].s === top);
    return confetti() + bar() + head(w.map(i => esc(name(i))).join(', '), t('champ'), t('withp', { n: top })) + podium(w.slice(0, 3)) + `<div class="sheet">${table()}${btn('newm', t('newm'))}${btn('edit', t('edit'), 'b2')}${appRow('result')}</div>`;
  },
};
const confetti = () => `<div class="cf" aria-hidden="true">${Array.from({ length: 22 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${['#FFC83D', '#3CCB92', '#FF6F9F', '#5B93FF', '#FFF6E0'][i % 5]};animation-duration:${3 + i % 5 * .6}s;animation-delay:-${i % 7 * .7}s"></i>`).join('')}</div>`;
const podium = w => `<div class="stage"><div class="win">${w.map(i => `<img src="${pose(i, 'trophy')}" alt="" draggable="false">`).join('')}</div></div>`;
const table = () => `<div class="sc" aria-label="${t('scores')}">${S.players.map((p, i) => [p, i]).sort((x, y) => y[0].s - x[0].s).map(([p, i]) => `<div>${face(p.a)}<b>${p.s}</b><span>${esc(name(i))}</span></div>`).join('')}</div>`;
const winners = () => R.win === 'imp' ? R.imps.slice(0, 3) : shuffleStable(S.players.map((_, i) => i).filter(i => !isImp(i))).slice(0, 3);
const shuffleStable = a => a.sort((x, y) => S.players[y].s - S.players[x].s || x - y); // the leaders stand on stage

// ---- drawing ----
let g = null, lock = 0;
const LOCK = C.lock ?? 450; // a double tap must not press the button that comes next in the same place
const hush = () => { lock = Date.now() + LOCK; };
function fit(r) { for (const e of $$('[data-fit]', r)) { const lo = +e.dataset.fit; e.style.fontSize = ''; let s = parseFloat(getComputedStyle(e).fontSize) || lo; const two = e.tagName === 'H2', lh = () => e.offsetHeight > s * 1.1 * 2.3; while (s > lo && (e.scrollWidth > e.clientWidth + 1 || e.offsetWidth > e.parentNode.clientWidth || (two && lh()))) { s -= 2; e.style.fontSize = s + 'px'; } } }
function draw() {
  pending.forEach(clearTimeout); pending = []; clearInterval(tick);
  const ph = R ? R.ph : 'setup', at = $('.set', g)?.scrollTop, same = g.dataset.ph === ph;
  const key = R ? `${ph}${R.i}${R.peek}${R.seen}${R.lit}` : ph; if (g.dataset.key !== key) hush(); g.dataset.key = key;
  g.dataset.ph = ph; g.className = ph === 'reveal' && R.acc !== null && !R.lit ? 'dark' : '';
  g.innerHTML = `<div class="scr" ${same && ph !== 'pass' ? 'style="animation:none"' : ''}>${V[ph]()}</div>`;
  if (at && ph === 'setup') $('.set', g).scrollTop = at;
  const chip = $('.chips [aria-pressed=true]', g); if (chip) chip.parentNode.scrollLeft = chip.offsetLeft - 90;
  fit(g);
  if (!same || ph === 'pass') $('h2', g)?.focus({ preventScroll: true });
  if (R) keep();
  if ($('.fp', g)) hold($('.fp', g));
  if (ph === 'talk') clock();
  if (ph === 'reveal' && R.acc !== null && !R.lit) { snd('drum_rise'); preload(pose(R.acc, isImp(R.acc) ? 'caught' : 'cleared')); later(() => { R.lit = true; buzz([60, 40, 120]); snd(isImp(R.acc) ? 'caught' : 'reveal_guest'); draw(); }, 1900); }
  if (ph === 'vote') preload(...S.players.map((_, i) => pose(i, isImp(i) ? 'caught' : 'cleared')), ...[0, 1, 2].map(i => pose(i, 'cleared')));
  awake(ph !== 'setup' && !(R && over()));
}
function clock() {
  const el = $('.clock', g); if (!el) return;
  const show = () => { const s = Math.max(0, Math.ceil((R.end - Date.now()) / 1000)); el.textContent = s ? fmt(s) : raw('time'); el.classList.toggle('end', !s); if (!s) { clearInterval(tick); if (!R.rang) { R.rang = true; keep(); snd('reveal_imposter'); buzz([200, 100, 200]); } } };
  show(); tick = setInterval(show, 250);
}

// ---- the hold button: a short tap shows nothing ----
function hold(b) {
  const stage = $('.stage', g), lbl = $('.lbl', g); let id = null, open = false, tm = 0;
  const see = on => { stage.classList.toggle('see', on); $('.role', g).setAttribute('aria-hidden', !on); };
  const down = (e, k) => {
    if (id !== null || e.button > 0) return; e.preventDefault(); id = k; try { b.setPointerCapture(k); } catch {}
    b.classList.add('hold'); snd('hold', .4);
    tm = setTimeout(() => { open = true; see(true); snd('card'); buzz(30); }, 500);
  };
  const up = k => {
    if (id === null || (k !== undefined && k !== id)) return; id = null; clearTimeout(tm); b.classList.remove('hold'); see(false);
    if (open) { R.seen = true; draw(); return; }
    lbl.textContent = raw('keep'); lbl.classList.remove('nudge'); void lbl.offsetWidth; lbl.classList.add('nudge');
  };
  b.addEventListener('pointerdown', e => down(e, e.pointerId));
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, e => up(e.pointerId));
  b.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
  b.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) down(e, 'key'); else if (e.key === ' ' || e.key === 'Enter') e.preventDefault(); });
  b.addEventListener('keyup', () => up('key')); b.addEventListener('blur', () => up()); hold.up = up;
}
addEventListener('blur', () => hold.up?.()); D.addEventListener('visibilitychange', () => { if (D.hidden) hold.up?.(); else if (R && !over()) { wake = null; awake(true); } });

// ---- a round ----
function deal() {
  const all = S.pack === 'mixed' ? Object.values(WORDS).flat() : WORDS[S.pack];
  if (all.every(w => S.old.includes(w.word))) S.old = S.old.filter((w, i, a) => i === a.length - 1 || !all.some(x => x.word === w)); // topic used up, but never the same word twice in a row
  let pool = all.filter(w => !S.old.includes(w.word)); const rest = S.groups.slice(S.pack === 'mixed' ? -14 : -2), fresh = pool.filter(w => !rest.includes(w.group)); if (fresh.length) pool = fresh;
  const w = pool[rnd(pool.length)], n = S.players.length, ids = shuffle(S.players.map((_, i) => i));
  S.old = [...S.old, w.word].slice(-90); S.groups = [...S.groups, w.group].slice(-14); S.at = Date.now(); save(); hold.up = null;
  const imps = ids.slice(0, Math.min(S.imps, maxImps(n))); let start = rnd(n); while (imps.includes(start) && (!S.hint || rnd(2))) start = rnd(n); // the imposter rarely has to speak first
  R = { ph: 'pass', i: 0, word: w.word, hint: w.hints[rnd(w.hints.length)], pack: w.pack, options: shuffle([...w.options]), imps, start, votes: [] };
  count('round_start'); draw(); S.players.forEach(p => preload(`${A}c/${CH[p.a]}.webp`));
}
function finish() {
  const got = R.acc !== null && isImp(R.acc);
  R.stole = got && R.answer === R.word; R.win = got && !R.stole ? 'group' : 'imp';
  S.players.forEach((p, i) => { if (R.win === 'group' ? !isImp(i) : isImp(i)) p.s += R.win === 'group' || R.stole ? 1 : 2; }); // same points as the app
  S.n++; S.at = Date.now(); R.ph = 'result'; R.sel = undefined; save(); count('round_done'); snd(R.win === 'imp' ? 'imposter_wins' : 'caught'); buzz([40, 40, 40, 40, 160]); draw();
}
function accuse(a) { R.acc = a; R.sel = undefined; R.lit = false; R.ph = 'reveal'; draw(); }

const DO = {
  close() { R && !over() ? ask() : leave(); },
  snd() { S.snd = !S.snd; save(); const b = $('[data-do=snd]', g); b.innerHTML = S.snd ? IC.on : IC.off; b.setAttribute('aria-pressed', S.snd); snd('tap'); },
  'n+'() { if (S.players.length < MAX) S.players.push(newcomer(S.players)); save(); draw(); },
  'n-'() { if (S.players.length > MIN) S.players.pop(); save(); draw(); },
  'm+'() { S.imps = Math.min(S.imps + 1, maxImps(S.players.length)); save(); draw(); }, 'm-'() { S.imps = Math.max(1, S.imps - 1); save(); draw(); },
  't+'() { S.talk = TALK[Math.min(5, TALK.indexOf(talkTime()) + 1)]; save(); draw(); }, 't-'() { S.talk = TALK[Math.max(0, TALK.indexOf(talkTime()) - 1)]; save(); draw(); },
  tog(b) { S[b.dataset.k] = !S[b.dataset.k]; save(); b.setAttribute('aria-checked', S[b.dataset.k]); },
  pack(b) { S.pack = b.dataset.k; save(); $$('[data-do=pack]', g).forEach(x => x.setAttribute('aria-pressed', x === b)); },
  face(b) { const p = S.players[b.dataset.i], used = S.players.map(x => x.a); let a = p.a; for (let k = 1; k < 8; k++) { a = (p.a + k) % 8; if (!used.includes(a) || S.players.length > 8) break; } if (used.includes(a) && S.players.length <= 8) { const q = S.players.find(x => x.a === a && x !== p); if (q) q.a = p.a; } p.a = a; save(); draw(); },
  del(b) { S.players.splice(+b.dataset.i, 1); save(); draw(); },
  start() { deal(); },
  edit() { R = null; store(SS, 'imposter.round', null); draw(); },
  seen() { if (!R.seen && R.peek === undefined) return; if (R.peek !== undefined) { delete R.peek; R.ph = 'talk'; } else if (R.i < S.players.length - 1) { R.i++; } else { R.ph = 'talk'; R.end = Date.now() + talkTime() * 1000; } R.seen = false; snd('confirm', .4); draw(); },
  relook() { R.seen = false; draw(); },
  back() { R.ph = 'talk'; R.sel = undefined; draw(); },
  reset() { reset(); save(); draw(); },
  final() { R.ph = 'final'; draw(); snd('caught'); buzz([40, 40, 40, 40, 160]); },
  newm() { reset(); deal(); },
  peek(b) { R.peek = +b.dataset.i; R.seen = false; R.ph = 'pass'; draw(); },
  vote() { R.ph = 'vote'; R.i = 0; R.votes = []; R.sel = undefined; draw(); },
  sel(b) { R.sel = +b.dataset.i; keep(); $$('.crd,[data-do=tie]', g).forEach(x => x.setAttribute('aria-pressed', x === b)); $('[data-do=confirm]', g).disabled = false; },
  confirm() {
    if (R.sel === undefined) return;
    if (!S.secret) return accuse(R.sel < 0 ? null : R.sel);
    R.votes.push(R.sel); R.sel = undefined;
    if (R.votes.length < S.players.length) { R.i++; snd('confirm', .4); g.dataset.ph = ''; return draw(); }
    const n = S.players.map((_, i) => R.votes.filter(v => v === i).length), top = Math.max(...n); accuse(n.filter(v => v === top).length === 1 ? n.indexOf(top) : null);
  },
  tie(b) { b.dataset.i = -1; DO.sel(b); },
  guess() { R.ph = 'guess'; R.sel = undefined; draw(); },
  opt(b) { R.sel = +b.dataset.i; keep(); $$('.opts button', g).forEach(x => x.setAttribute('aria-pressed', x === b)); $('[data-do=answer]', g).disabled = false; },
  answer() { if (R.sel === undefined) return; R.answer = R.options[R.sel]; finish(); },
  result() { finish(); },
  share() { sheet(); },
};

// ---- opening, closing, the back button ----
function open(push = true) {
  if (g) return; g = D.createElement('div'); g.id = 'g'; D.body.append(g); D.body.classList.add('play'); $$('.hero,main,footer').forEach(e => { e.inert = true; });
  g.addEventListener('click', e => { sounds(); if (Date.now() < lock) { e.preventDefault(); e.stopPropagation(); } }, true);
  g.addEventListener('pointerdown', sounds, { passive: true });
  g.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (!b || b.disabled) return; if (!/^(seen|confirm|snd|start)$/.test(b.dataset.do)) snd('tap', .5); DO[b.dataset.do](b); });
  g.addEventListener('input', e => { if (e.target.dataset.i) { S.players[e.target.dataset.i].n = e.target.value; save(); } });
  g.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); const all = $$('.nam input', g), nx = all[all.indexOf(e.target) + 1]; nx ? nx.focus() : e.target.blur(); } });
  g.addEventListener('contextmenu', e => { if (!e.target.matches('input')) e.preventDefault(); });
  if (push) try { history.pushState({ imp: 1 }, ''); } catch {}
  count('open'); if (push) sounds(); draw();
}
function shut() { clearInterval(tick); pending.forEach(clearTimeout); awake(false); dlg?.remove(); dlg = null; g?.remove(); g = null; R = null; store(SS, 'imposter.round', null); D.body.classList.remove('play'); $$('.hero,main,footer').forEach(e => { e.inert = false; }); }
function leave() { const inGame = history.state?.imp; shut(); if (inGame) history.back(); }
const ask = () => box(`<h2>${t('quit')}</h2>${btn('no', t('no'))}${btn('yes', t('yes'), 'b2')}`, { no: stay, yes: () => { shutBox(); leave(); } });
const mark = () => { if (!history.state?.imp) try { history.pushState({ imp: 1 }, ''); } catch {} };
function stay() { shutBox(); mark(); }
// back closes an open dialog, asks in the middle of a round, and only then leaves the game
addEventListener('popstate', () => { if (!g) return; if (dlg) return stay(); if (R && !over()) { hold.up?.(); mark(); ask(); } else shut(); });

// ---- dialogs and sharing ----
function box(html, acts, k = '') {
  dlg?.remove(); dlg = D.createElement('div'); dlg.className = 'dlg'; dlg.dataset.k = k; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.innerHTML = `<div class="box">${html}</div>`; D.body.append(dlg); if (g) g.inert = true;
  dlg.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (Date.now() < lock) return; if (b) { snd('tap', .5); acts[b.dataset.do](b); } else if (e.target === dlg && acts.x) acts.x(); });
  hush(); $('.btn', dlg)?.focus();
}
function shutBox() { hush(); dlg?.remove(); dlg = null; if (g) g.inert = false; }
D.addEventListener('keydown', e => { if (e.key === 'Escape') dlg ? stay() : g && DO.close(); });
async function copy(txt, b) {
  let ok = false; try { await navigator.clipboard.writeText(txt); ok = true; } catch { const a = D.createElement('textarea'); a.value = txt; a.style.cssText = 'position:fixed;opacity:0'; (dlg || D.body).append(a); a.select(); try { ok = D.execCommand('copy'); } catch {} a.remove(); }
  if (ok) { const old = b.textContent; b.textContent = raw('copied'); setTimeout(() => { b.textContent = old; }, 1800); }
}
const link = s => `${C.url}?s=${s}`;
async function picture() {
  const W = 1080, H = 1350, c = D.createElement('canvas'), x = c.getContext?.('2d'); if (!x) return null; c.width = W; c.height = H;
  const img = s => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = s; });
  const ws = winners(), [bg, ...ps] = await Promise.all([img(`${A}bg.webp`), ...ws.map(i => img(pose(i, 'trophy')))]); await D.fonts?.load?.('800 90px ID');
  const k = Math.max(W / bg.width, H / bg.height) * 1.02; x.drawImage(bg, (W - bg.width * k) / 2, -H * .06, bg.width * k, bg.height * k);
  const line = (s, y, size, col, w = 940) => { x.textAlign = 'center'; x.fillStyle = col; do { x.font = `800 ${size}px ID,sans-serif`; } while (x.measureText(s).width > w && (size -= 3) > 20); x.fillText(s, W / 2, y); };
  const two = $('.hd h2', g).textContent, sub = $('.hd .s', g).textContent; line(two, 150, 104, '#FFC83D'); line(sub, 226, 54, '#FFF6E0');
  const ph = 715, tot = ps.reduce((s, p) => s + p.width / p.height * ph * .88, 0); let px = (W - tot) / 2; for (const p of ps) { const w = p.width / p.height * ph; x.drawImage(p, px - w * .06, 272, w, ph); px += w * .88; }
  x.fillStyle = '#FFF6E0'; x.beginPath(); x.roundRect ? x.roundRect(60, 985, W - 120, 300, 60) : x.rect(60, 985, W - 120, 300); x.fill();
  line(raw('cardw'), 1052, 40, '#6A5596'); line(R.word, 1156, 100, '#24163F', 860); line(C.show, 1240, 46, '#6A5596');
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', .9));
}
async function sheet() {
  const txt = raw('shtxt', { line: `${$('.hd h2', g).textContent} ${$('.hd .s', g).textContent}`.replace(/([^.!?])$/, '$1.'), w: R.word }); let file = null;
  count('share');
  box(`<h2>${t('sh')}</h2><img class="card" alt="" hidden>${btn('send', t('shsend'), '', 'hidden')}${btn('copy', t('copy'), 'b2')}<svg class="qr" viewBox="${C.qr[0]}" role="img" aria-label="${esc(C.show)}"><path d="${C.qr[1]}" fill="#000"/></svg><p>${t('qr')}</p>${btn('x', t('close'), 'b2')}`,
    { x: stay, copy: b => copy(`${txt} ${link('copy')}`, b), send: async () => { try { await navigator.share({ files: [file], text: `${txt} ${link('pic')}` }); } catch {} } }, 'sheet');
  try { const b = await picture(); if (!b || !dlg) return; file = new File([b], 'imposter.jpg', { type: 'image/jpeg' }); const i = $('.card', dlg); i.src = URL.createObjectURL(b); i.hidden = false; if (navigator.canShare?.({ files: [file] })) $('[data-do=send]', dlg).hidden = false; } catch {}
}

// ---- page ----
if (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) D.documentElement.classList.add('ios');
D.addEventListener('click', async e => {
  const b = e.target.closest('[data-open],[data-send],[data-play]'); if (!b) { const l = $('.lang[open]'); if (l && !l.contains(e.target)) l.open = false; return; }
  if ('open' in b.dataset) open();
  else if ('send' in b.dataset) { count('invite'); if (navigator.share) try { await navigator.share({ text: raw('invite'), url: link('invite') }); return; } catch (x) { if (x.name === 'AbortError') return; } copy(`${raw('invite')} ${link('invite')}`, b); }
  else count(`play_${b.dataset.play}`);
});
let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (g) fit(g); }, 120); });
// a reload or a killed tab: the round is still there, and no role is showing
const saved = store(SS, 'imposter.round');
if (saved && V[saved.ph] && Array.isArray(saved.votes) && saved.imps?.every(i => S.players[i]) && (saved.i | 0) < S.players.length) { R = saved; open(!history.state?.imp); }
})();
