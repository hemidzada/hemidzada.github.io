// Test page only, with ?film: says in the console what to press next and where (CSS px). Never part of /imposter/.
if (new URLSearchParams(location.search).has('film')) (() => {
  if (!sessionStorage.getItem('film')) { // fresh start: four players, one minute of talk
    sessionStorage.clear(); sessionStorage.setItem('film', 1);
    localStorage.setItem('imposter', JSON.stringify({ players: [0, 1, 2, 3].map(a => ({ n: '', a })), talk: 60, at: Date.now() }));
  }
  let last = '', stage = '', backed = false, n = 0;
  const q = s => document.querySelector(s), round = () => JSON.parse(sessionStorage.getItem('imposter.round') || 'null');
  const line = (ev, o = {}) => console.log(`[ev] imp_${ev} ${JSON.stringify({ n: ++n, ...o })}`);
  const press = (ev, el, hold = 80) => { const r = el.getBoundingClientRect(); line(ev, { press: 1, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), hold }); };
  const next = () => {
    const g = q('#g'), R = round();
    if (q('.dlg')) return ['back_question', q('.dlg [data-do=no]')];
    if (!g) return ['home', q('[data-open]')];
    const ph = g.dataset.ph;
    if (ph === 'setup') return ['setup', q('[data-do=start]')];
    if (ph === 'pass') return q('.fp') ? [`hold_${R.i + 1}`, q('.fp'), 1500] : [`pass_${R.i + 1}`, q('.ctl [data-do=seen]')];
    if (ph === 'talk') return !backed ? ['talk'] : R.rang ? ['bell', q('[data-do=vote]')] : null;
    if (ph === 'vote') return R.sel === undefined ? ['vote', q(`[data-do=sel][data-i="${R.imps[0]}"]`)] : ['vote_confirm', q('[data-do=confirm]')];
    if (ph === 'reveal') return R.lit ? ['caught', q('[data-do=guess]')] : null;
    if (ph === 'guess') return R.sel === undefined ? ['guess', q(`.opts [data-i="${R.options.findIndex(w => w !== R.word)}"]`)] : ['guess_confirm', q('[data-do=answer]')];
    if (ph === 'result') return ['result', q('.more')];
  };
  setInterval(() => { // a step is told once, about a second after it has settled
    const s = next(), k = s ? s[0] : ''; if (k !== stage) { stage = k; last = Date.now(); return; }
    if (!s || !last || Date.now() - last < 1000) return; last = 0;
    if (s[0] === 'talk') { backed = true; return line('talk', { back: 1 }); }
    press(...s);
  }, 100);
  addEventListener('error', e => line('error', { m: String(e.message) }));
})();
