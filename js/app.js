import * as store from './store.js?v=31';
import { CONFIG } from './config.js?v=31';
import {
  STAGES, PHASES, REGIONS, ROUND1, ROUND1_QUESTIONS, RSVP_QUESTIONS, DEFAULT_LOCATIONS, defaultDateWindows,
  TIERS, TIER_ORDER, tierOf, isVoter, FAKE_TAKES,
} from './survey.js?v=31';

const main = document.getElementById('main');
const S = { trip: null, players: [], me: localStorage.getItem('golf.me') };
// Effective permissions for this screen (see computeRoles)
const C = { realCap: false, mode: null, viewAs: 'admin', cap: false, crew: false, meId: null };

// ================================================================ helpers
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || Math.random().toString(36).slice(2, 7);
const pick = a => a[Math.floor(Math.random() * a.length)];
const stageOf = id => STAGES.find(s => s.id === id) || STAGES[0];
const active = () => S.players.filter(p => p.active !== false);
const voters = () => active().filter(isVoter);
const nonVoters = () => active().filter(p => !isVoter(p));
const byId = id => S.players.find(p => p.id === id);
const nameOf = id => byId(id)?.display || id;
const me = () => byId(C.meId);
const captainId = () => (S.players.find(p => tierOf(p) === 'captain') || {}).id || 'schro';
const roundForStage = st => (['r1', 'r1_review'].includes(st) ? 1 : ['r2', 'r2_review'].includes(st) ? 2 : null);
// Membership tiers are a backend detail. The group sees one alphabetical roster with no
// categories; only organizers (captain + co-captains) see who votes and the full results.
const hideVoting = () => !C.crew;
const sortPlayers = ps => ps.sort((a, b) => TIER_ORDER.indexOf(tierOf(a)) - TIER_ORDER.indexOf(tierOf(b)) || String(a.display).localeCompare(b.display));

const I = {
  home: '<path d="M3 10.2 12 3l9 7.2V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1z"/>',
  cards: '<rect x="3.5" y="6" width="12" height="15" rx="2.5"/><path d="M8.5 3h10a2.5 2.5 0 0 1 2.5 2.5V17"/>',
  survey: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="m8 9.5 2 2 4.5-4.5M8 16h8"/>',
  results: '<path d="M5 20v-7M12 20V5M19 20v-10"/>',
  trip: '<path d="M6 21V3.5M6 4h11l-2.5 4L17 12H6"/>',
  crown: '<path d="m3 8 4.5 4L12 5l4.5 7L21 8l-1.8 11H4.8z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3"/>',
};
const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

function toast(msg) {
  $('.toast')?.remove();
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2600);
}

function sheet(html, bind) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog"><div class="grabber"></div>${html}</div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('sheet-open');
  requestAnimationFrame(() => wrap.classList.add('open'));
  const close = () => { wrap.classList.remove('open'); document.body.classList.remove('sheet-open'); setTimeout(() => wrap.remove(), 250); };
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
  bind?.(wrap, close);
  return close;
}

function countdown(iso) {
  if (!iso) return '';
  const ms = new Date(iso) - Date.now();
  if (ms <= 0) return 'Deadline passed';
  const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60;
  return d > 0 ? `${d}d ${h}h left` : h > 0 ? `${h}h ${m}m left` : `${m}m left`;
}
const fmtDate = iso => iso ? new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
setInterval(() => $$('[data-deadline]').forEach(el => { el.textContent = countdown(el.dataset.deadline); }), 30000);

const hasPortrait = p => (CONFIG.playerPhotos || []).includes(p?.id);
const photoOf = p => p?.photoUrl || (hasPortrait(p) ? `img/players/${p.id}.jpg` : '');
// Small circles use a 160px square thumbnail instead of the full portrait.
const thumbOf = p => p?.photoUrl || (hasPortrait(p) ? `img/players/thumb/${p.id}.jpg` : '');
function avatar(p, cls = '') {
  if (!p) return '';
  const initials = (p.display || '?').slice(0, 2).toUpperCase();
  const hue = [...(p.id || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  const src = cls === 'card' ? photoOf(p) : thumbOf(p);
  const img = src ? `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : '';
  return `<span class="av ${cls}" style="--h:${hue}"><span>${esc(initials)}</span>${img}</span>`;
}

// ================================================================ data + roles
const defaultTrip = () => ({
  stage: 'setup', deadlines: {}, dateWindows: defaultDateWindows(CONFIG.tripYear), locationOptions: DEFAULT_LOCATIONS,
  finalists: { dates: [], locations: [] }, decision: null, notes: '',
});

async function load() {
  const [trip, players] = await Promise.all([store.getTrip(), store.getPlayers()]);
  S.trip = { ...defaultTrip(), ...(trip || {}) };
  S.trip.finalists = { dates: [], locations: [], ...(S.trip.finalists || {}) };
  S.players = sortPlayers(players);
}

function computeRoles() {
  const login = store.loginName();
  const loginPlayer = login && S.players.find(p => p.id === login.toLowerCase());
  if (!C.realCap) {
    C.cap = false;
    C.crew = store.isCrew();
    C.meId = (C.crew && loginPlayer?.id) || S.me;
  } else if (C.mode === 'admin') {
    Object.assign(C, { cap: true, crew: true, meId: captainId() });
  } else if (C.mode === 'member') {
    Object.assign(C, { cap: false, crew: false, meId: captainId() });
  } else { // demo sandbox
    if (C.viewAs === 'admin' || !byId(C.viewAs)) Object.assign(C, { cap: true, crew: true, meId: captainId() });
    else Object.assign(C, { cap: false, crew: tierOf(byId(C.viewAs)) === 'cocaptain', meId: C.viewAs });
  }
}

// ================================================================ demo sandbox
function fakeAnswer(q) {
  if (q.type === 'single') return pick(optionsOf(q)).id;
  if (q.type === 'multi') { const o = optionsOf(q); return o.filter(() => Math.random() < 2.2 / o.length).map(x => x.id); }
  if (q.type === 'grid') return Object.fromEntries(rowsOf(q).map(r => [r.id, pick(r.cols || q.cols).id]));
  if (q.type === 'email') return `${pick(['golfguy', 'birdie', 'shank', 'mulligan'])}${Math.floor(Math.random() * 90 + 10)}@example.com`;
  if (q.type === 'text') return q.id === 'hotTake' ? pick(FAKE_TAKES) : q.id === 'handicap' ? String(5 + Math.floor(Math.random() * 25)) : '';
  return null;
}

async function fakeRound(round, share = 1) {
  const done = new Set((await store.getResponses(round)).map(r => r.id));
  const todo = active().filter(p => !done.has(p.id) && p.id !== captainId() && (round === 1 || isVoter(p)) && Math.random() < share);
  for (const p of todo) {
    if (round === 1) {
      const qs = isVoter(p) ? ROUND1_QUESTIONS : RSVP_QUESTIONS;
      const all = Object.fromEntries(qs.map(q => [q.id, fakeAnswer(q)]));
      if (all.status === 'out' && Math.random() < .7) all.status = 'in';
      const pub = {}, priv = {};
      qs.forEach(q => ((q.private ? priv : pub)[q.id] = all[q.id]));
      await store.saveResponse(1, p.id, { answers: pub });
      await store.saveBudget(p.id, priv);
    } else {
      const { dates, locations } = finalists();
      const shuffle = a => a.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
      const ranks = items => Object.fromEntries(shuffle(items).map((it, i) => [it.id, String(i + 1)]));
      await store.saveResponse(2, p.id, { dates: ranks(dates), locations: ranks(locations), commit: pick(['yes', 'yes', 'depends']) });
    }
  }
  return todo.length;
}

async function seedSandbox() {
  store.clearSandbox();
  const livePlayers = await store.listLive('players');
  for (const { id, ...p } of livePlayers) await store.savePlayer(id, { ...p, tier: tierOf({ id, ...p }) });
  const dl = new Date(Date.now() + 7 * 864e5).toISOString();
  await store.saveTrip({ ...defaultTrip(), stage: 'r1', deadlines: { r1: dl } });
  await load();
  await fakeRound(1, 0.7);
}

// ================================================================ chrome
function renderChrome() {
  // Mode switch (Captain only)
  document.body.classList.toggle('captain', C.realCap);
  $('#modebar').innerHTML = C.realCap ? `<div class="modes" role="tablist">
      ${['admin', 'member', 'demo'].map(m => `<button data-mode="${m}" class="${C.mode === m ? 'on' : ''}">${m[0].toUpperCase() + m.slice(1)}</button>`).join('')}</div>` : '';
  $$('[data-mode]').forEach(b => b.onclick = () => { localStorage.setItem('golf.mode', b.dataset.mode); route(); });

  // Who am I (friends only; captains are identified by their login)
  const p = me();
  $('#who').innerHTML = C.realCap || store.isCrew() ? '' : p
    ? `<button class="who" id="switch-me">${avatar(p, 'xs')}<span>${esc(p.display)}</span></button>`
    : `<button class="who ghost" id="switch-me">Who are you?</button>`;
  $('#switch-me') && ($('#switch-me').onclick = () => pickMe());

  // Demo sandbox bar
  const bar = $('#sandbar');
  bar.innerHTML = C.mode === 'demo' ? `<div class="sandbar">
      <div class="sand-title">${icon('flask')}<span><b>Demo sandbox.</b> Fake data; the real trip is untouched.</span></div>
      <div class="sand-ctrls">
        <label class="select-pill"><span>View as</span><select id="view-as">
          <option value="admin" ${C.viewAs === 'admin' ? 'selected' : ''}>Captain (admin)</option>
          ${TIER_ORDER.map(t => `<optgroup label="${TIERS[t].plural}">${active().filter(x => tierOf(x) === t).map(x => `<option value="${esc(x.id)}" ${C.viewAs === x.id ? 'selected' : ''}>${esc(x.display)}</option>`).join('')}</optgroup>`).join('')}
        </select></label>
        <button class="chip-btn" id="sand-fake">+ Fake answers</button>
        <button class="chip-btn" id="sand-reset">Reset</button>
      </div></div>` : '';
  if (C.mode === 'demo') {
    $('#view-as').onchange = e => { localStorage.setItem('golf.viewAs', e.target.value); route(); };
    $('#sand-fake').onclick = async () => {
      const r = roundForStage(S.trip.stage);
      if (!r) return toast('No round is open in the sandbox. Open Round 1 or 2 first.');
      const n = await fakeRound(r); toast(n ? `${n} fake answers added` : 'Everyone has already answered'); route();
    };
    $('#sand-reset').onclick = async () => { await seedSandbox(); toast('Sandbox reset'); route(); };
  }

  // Tab bar
  const showOffice = C.realCap || C.crew || store.currentUser();
  const tabs = [['', 'home', 'Home'], ['roster', 'cards', 'Roster'], ['survey', 'survey', 'Survey'], ['results', 'results', 'Results'], ['trip', 'trip', 'Trip']];
  if (showOffice) tabs.push(['admin', 'crown', 'Office']);
  const cur = location.hash.replace(/^#\/?/, '').split('?')[0];
  $('#tabbar').innerHTML = tabs.map(([h, ic, label]) => `<a href="#/${h}" class="${cur === h ? 'on' : ''}">${icon(ic)}<span>${label}</span></a>`).join('');
}

function pickMe(then) {
  const ps = active();
  if (!ps.length) return toast('The roster hasn\'t been set up yet.');
  sheet(`<h2 class="sheet-title">Who are you?</h2><p class="sub">No password. Honor system. Don't be that guy.</p>
    <div class="who-grid">${ps.map(p => `<button class="who-btn" data-id="${esc(p.id)}">${avatar(p, 'md')}<span>${esc(p.display)}</span></button>`).join('')}</div>`,
  (w, close) => $$('.who-btn', w).forEach(b => b.onclick = () => {
    S.me = b.dataset.id; localStorage.setItem('golf.me', S.me);
    close(); if (then) { computeRoles(); renderChrome(); then(); } else route();
  }));
}

// ================================================================ WELCOME (first visit)
// A first-time visitor (not signed in, hasn't picked a name) swipes through the cards and picks theirs.
const needsWelcome = () => !store.currentUser() && !byId(S.me) && active().length > 0;

async function landingFor(id) {
  const st = S.trip.stage, p = byId(id);
  const round = st === 'r1' ? 1 : st === 'r2' && isVoter(p) ? 2 : null;
  if (!round) return '#/';
  const done = (await store.getResponses(round)).some(r => r.id === id);
  return done ? '#/' : '#/survey';
}

function viewWelcome() {
  const ps = active();
  main.innerHTML = `<section class="welcome">
    <header class="ph center"><span class="eyebrow">Welcome aboard</span><h1>Which one are you?</h1>
      <p class="sub">Swipe to find your card. Tap any card to flip it.</p></header>
    <div class="carousel" id="carousel">${ps.map(p => cardHTML(p)).join('')}</div>
    <div class="car-meta"><span class="flip-hint" id="flip-hint">↻ Tap to flip</span><span class="muted" id="car-count">1 / ${ps.length}</span></div>
    <div class="welcome-bar"><button class="btn block" id="its-me">That's me</button>
      <p class="foot"><a href="#/admin">Organizer login</a></p></div>
  </section>`;
  const car = $('#carousel'), cards = $$('.tcard', car);
  let cur = 0, flippedOnce = false;
  const setCur = i => {
    cur = i;
    cards.forEach((c, j) => c.classList.toggle('peek', j === i && !flippedOnce && !c.classList.contains('flipped')));
    cards.forEach((c, j) => c.classList.toggle('focus', j === i));
    $('#car-count').textContent = `${i + 1} / ${cards.length}`;
    $('#its-me').innerHTML = `That's me · <b>${esc(ps[i].display)}</b>`;
  };
  let raf = 0;
  car.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const mid = car.scrollLeft + car.clientWidth / 2;
      let best = 0, bd = Infinity;
      cards.forEach((c, j) => { const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = j; } });
      if (best !== cur) setCur(best);
    });
  }, { passive: true });
  cards.forEach((c, j) => c.addEventListener('click', () => {
    if (j !== cur) { c.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); return; }
    c.classList.toggle('flipped');
    flippedOnce = true; $('#flip-hint').classList.add('gone'); setCur(cur);
  }));
  setCur(0);
  $('#its-me').onclick = async () => {
    const p = ps[cur];
    S.me = p.id; localStorage.setItem('golf.me', p.id);
    const dest = await landingFor(p.id);
    toast(`Welcome aboard, ${p.display}.`);
    if (location.hash === dest) route(); else location.hash = dest;
  };
}

// ================================================================ HOME
async function viewHome() {
  const t = S.trip, st = stageOf(t.stage), round = roundForStage(t.stage);
  const responses = round ? await store.getResponses(round) : [];
  const done = new Set(responses.map(r => r.id));
  const vDone = voters().filter(p => done.has(p.id)).length;
  const deadline = round ? t.deadlines?.['r' + round] : null;
  const idx = STAGES.findIndex(s => s.id === t.stage);
  const mine = me();
  const open = t.stage === 'r1' || t.stage === 'r2';
  const nonVoterInR2 = t.stage === 'r2' && mine && !isVoter(mine);
  const cta = open && !nonVoterInR2
    ? `<a class="btn" href="#/survey">${done.has(C.meId) ? 'Update my answers' : 'Take the survey'}${icon('chevron')}</a>`
    : round ? `<a class="btn" href="#/results">See results${icon('chevron')}</a>` : '';
  const pct = voters().length ? Math.round((vDone / voters().length) * 100) : 0;

  main.innerHTML = `
    <section class="hero">
      ${mine ? `<span class="hero-me">${avatar(mine, 'xs')}${esc(mine.display)}</span>` : ''}
      <h1 class="sr">${esc(CONFIG.tripName)}</h1>
      <img class="hero-logo" src="img/logo.jpg" alt="" width="900" height="711">
      <span class="eyebrow">${CONFIG.tripYear} · ${PHASES[st.phase]}</span>
      <div class="hero-stage"><span class="dot-live"></span>${esc(st.label)}</div>
      <p class="hero-blurb">${esc(st.blurb)}</p>
      ${deadline ? `<div class="hero-dl">${icon('clock')}<span>Due ${esc(fmtDate(deadline))}</span><b data-deadline="${esc(deadline)}">${countdown(deadline)}</b></div>` : ''}
      ${cta}
    </section>

    ${t.decision ? decisionCard() : ''}

    <section class="tiles">
      <div class="tile"><b>${active().length}</b><span>Invited</span></div>
      ${hideVoting() ? '' : `<div class="tile"><b>${voters().length}</b><span>Voting</span></div>`}
      <div class="tile"><b>${round ? (hideVoting() ? (round === 1 ? done.size : vDone) : `${vDone}<small>/${voters().length}</small>`) : '–'}</b><span>${round ? (round === 1 ? 'Answers in' : 'Votes in') : 'No round open'}</span></div>
    </section>

    ${round ? (hideVoting() ? publicCheckin(round, done) : `<section class="panel">
      <div class="panel-h"><h3>Round ${round} check-in</h3><span class="muted">${pct}%</span></div>
      <div class="prog"><span style="width:${pct}%"></span></div>
      <div class="faces">${voters().map(p => face(p, done.has(p.id))).join('')}</div>
      ${round === 1 && nonVoters().length ? `<div class="sec inset">Non-voting RSVPs</div><div class="faces">${nonVoters().map(p => face(p, done.has(p.id))).join('')}</div>` : ''}
    </section>`) : ''}

    <section class="panel">
      <div class="panel-h"><h3>Road to the first tee</h3></div>
      <ol class="timeline">${STAGES.map((s, i) => `<li class="${i < idx ? 'done' : i === idx ? 'now' : ''}">
        <span class="node">${i < idx ? icon('check') : ''}</span><div><b>${esc(s.label)}</b>${i === idx ? `<span>${esc(s.blurb)}</span>` : ''}</div>
        ${s.phase !== (STAGES[i - 1]?.phase ?? 1) ? `<em>Phase ${s.phase}</em>` : ''}</li>`).join('')}</ol>
    </section>
    ${!store.currentUser() ? `<p class="foot"><a href="#/admin">Organizer login</a></p>` : ''}`;
}

// Check-in that doesn't reveal who votes: Round 1 shows everyone together, Round 2 just a count.
const publicCheckin = (round, done) => round === 1
  ? `<section class="panel"><div class="panel-h"><h3>Round 1 check-in</h3><span class="muted">${done.size} in</span></div>
      <div class="faces">${active().map(p => face(p, done.has(p.id))).join('')}</div></section>`
  : `<section class="panel"><div class="panel-h"><h3>Round 2 check-in</h3><span class="muted">${done.size} ${done.size === 1 ? 'vote' : 'votes'} in</span></div></section>`;
const face = (p, ok) => `<div class="face ${ok ? 'ok' : ''}">${avatar(p, 'md')}${ok ? `<i>${icon('check')}</i>` : ''}<span>${esc(p.display)}</span></div>`;

function decisionCard() {
  const d = S.trip.decision;
  const date = S.trip.dateWindows.find(w => w.id === d.dateId);
  const loc = S.trip.locationOptions.find(l => l.id === d.locationId);
  return `<section class="locked">${icon('lock')}<div><span class="eyebrow">Locked in</span>
    <h2>${esc(loc?.name || 'Location TBD')}</h2><p>${esc(date?.label || 'Dates TBD')}${d.note ? ` · ${esc(d.note)}` : ''}</p></div></section>`;
}

// ================================================================ ROSTER
async function viewRoster() {
  const r1 = await store.getResponses(1);
  const status = Object.fromEntries(r1.map(r => [r.id, r.answers?.status]));
  const badge = { in: 'In', probably: 'Probably', longshot: 'Long shot', out: 'Out' };
  main.innerHTML = `
    <header class="ph"><h1>Roster</h1><p class="sub">Tap a card to flip it. Edit your own; every edit is logged.</p></header>
    ${S.players.length ? '' : `<div class="empty">Nobody's here yet. Check back soon.</div>`}
    ${[active()].map(list => {
      return list.length ? `<div class="sec">The field · ${list.length}</div>
        <div class="cards">${list.map(p => cardHTML(p, badge[status[p.id]], status[p.id])).join('')}</div>` : '';
    }).join('')}`;
  $$('.tcard').forEach(c => c.addEventListener('click', e => { if (!e.target.closest('.edit-card')) c.classList.toggle('flipped'); }));
  $$('.edit-card').forEach(b => b.onclick = () => {
    const p = byId(b.dataset.id);
    if (!C.meId && !C.cap) return pickMe(() => editCardSheet(p));
    editCardSheet(p);
  });
}

function cardHTML(p, statusLabel, statusId) {
  const stats = (p.stats || []).filter(s => s.label);
  const photo = photoOf(p);
  return `<div class="tcard r-${esc(slug(p.rarity || 'common'))}" data-id="${esc(p.id)}"><div class="tcard-in">
    <div class="face-f${photo ? ' has-photo' : ''}">
      ${photo ? `<img class="tc-photo" src="${esc(photo)}" alt="" loading="lazy" decoding="async" onerror="this.parentNode.classList.remove('has-photo');this.remove()">` : ''}
      <div class="tc-top">${p.role ? `<span class="tc-role">${esc(p.role)}</span>` : '<span></span>'}<span class="hcp">${esc(p.handicap || '–')}<small>HCP</small></span></div>
      ${avatar(p, 'card')}
      ${statusLabel ? `<span class="tc-status s-${statusId}">${esc(statusLabel)}</span>` : ''}
      <div class="tc-name"><b>${esc(p.display)}</b><span>${esc(p.first)} ${esc(p.last)}</span></div>
      <div class="tc-foot"><span>${esc(p.hometown || '')}</span><span>${esc(p.rarity || 'Common')}</span></div>
      <span class="shine"></span>
    </div>
    <div class="face-b">
      <div class="tb-head"><b>${esc(p.display)}</b><span>#${esc(p.number ?? '')}</span></div>
      ${stats.length ? `<dl class="tb-stats">${stats.map(s => `<div><dt>${esc(s.label)}</dt><dd>${esc(s.value)}</dd></div>`).join('')}</dl>` : ''}
      <p class="tb-bio">${esc(p.bio || 'No intel yet.')}</p>
      ${p.hotTake ? `<p class="tb-quote">“${esc(p.hotTake)}”</p>` : ''}
      ${p.walkup ? `<p class="tb-walk">♪ ${esc(p.walkup)}</p>` : ''}
      <button class="btn tint sm edit-card" data-id="${esc(p.id)}">${icon('edit')}Edit card</button>
    </div></div></div>`;
}

const PUBLIC_FIELDS = ['role', 'handicap', 'bio', 'hotTake', 'walkup', 'photoUrl', 'stats'];
const CAPTAIN_FIELDS = ['display', 'first', 'last', 'hometown', 'rarity', 'number', 'order'];

function editCardSheet(p, isNew = false) {
  const cap = C.cap;
  const stats = [...(p.stats || [])];
  while (stats.length < 5) stats.push({ label: '', value: '' });
  const f = (k, label, extra = '') => `<label class="field"><span>${label}</span><input name="${k}" value="${esc(p[k] ?? '')}" ${extra}></label>`;
  sheet(`<h2 class="sheet-title">${isNew ? 'Add a player' : `${esc(p.display)}'s card`}</h2>
    ${!cap ? `<p class="sub">Editing as <b>${esc(me()?.display)}</b>. Every edit is logged.</p>` : ''}
    <form class="form">
      ${cap ? `<div class="group">
        <label class="field"><span>Membership</span><select name="tier">${TIER_ORDER.map(t => `<option value="${t}" ${tierOf(p) === t ? 'selected' : ''}>${TIERS[t].label}</option>`).join('')}</select></label>
        <div class="two">${f('display', 'Display name', 'required')}${f('hometown', 'Hometown')}</div>
        <div class="two">${f('first', 'First name')}${f('last', 'Last name')}</div>
        <div class="two">${f('rarity', 'Rarity')}${f('number', 'Jersey #')}</div>
        <div class="two">${f('order', 'Sort order', 'type="number" inputmode="numeric"')}
          <label class="field"><span>Status</span><select name="active"><option value="true">Invited</option><option value="false" ${p.active === false ? 'selected' : ''}>Removed</option></select></label></div>
      </div>` : ''}
      <div class="group">
        <div class="two">${f('role', 'Role / position')}${f('handicap', 'Handicap')}</div>
        <label class="field"><span>Scouting report</span><textarea name="bio" rows="3">${esc(p.bio || '')}</textarea></label>
        ${f('hotTake', 'Signature quote')}
        ${f('walkup', 'Walk-up song')}
        ${f('photoUrl', 'Photo link', 'inputmode="url" placeholder="https://…"')}
      </div>
      <div class="group"><div class="field"><span>Stats</span>${stats.map((s, i) => `<div class="two tight"><input name="sl${i}" placeholder="Stat" value="${esc(s.label)}"><input name="sv${i}" placeholder="Value" value="${esc(s.value)}"></div>`).join('')}</div></div>
      <div class="sheet-actions"><button type="button" class="btn plain" data-close>Cancel</button><button class="btn" type="submit">Save</button></div>
    </form>`, (w, close) => {
    $('form', w).onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const after = {};
      PUBLIC_FIELDS.filter(k => k !== 'stats').forEach(k => { after[k] = (fd.get(k) || '').trim(); });
      after.stats = stats.map((_, i) => ({ label: (fd.get('sl' + i) || '').trim(), value: (fd.get('sv' + i) || '').trim() })).filter(s => s.label);
      try {
        if (cap) {
          CAPTAIN_FIELDS.forEach(k => { after[k] = (fd.get(k) ?? '').trim(); });
          after.tier = fd.get('tier');
          after.active = fd.get('active') !== 'false';
          after.order = Number(after.order) || 99;
          await store.savePlayer(isNew ? slug(after.display) : p.id, after);
        } else {
          const before = Object.fromEntries(PUBLIC_FIELDS.map(k => [k, p[k] ?? (k === 'stats' ? [] : '')]));
          await store.editCard(p.id, before, after, C.meId);
        }
        close(); toast('Card saved'); route();
      } catch (err) { toast('Save failed: ' + err.message); }
    };
  });
}

// ================================================================ SURVEY
const rowsOf = q => q.rows || S.trip[q.rowsFrom] || [];
const optionsOf = q => q.options || (S.trip[q.optionsFrom] || []).map(l => ({ id: l.id, label: l.name, group: REGIONS[l.region] || l.region }));

function qHTML(q, val) {
  const head = `<div class="q-label">${esc(q.label)}${q.required ? '<span class="req">Required</span>' : ''}</div>${q.help ? `<div class="q-help">${esc(q.help)}</div>` : ''}`;
  const opt = (type, name, o, checked) =>
    `<label class="opt"><input type="${type}" name="${esc(name)}" value="${esc(o.id)}" ${checked ? 'checked' : ''}><span>${esc(o.label)}</span></label>`;
  let body = '';
  if (q.type === 'single') body = `<div class="opts">${optionsOf(q).map(o => opt('radio', q.id, o, val === o.id)).join('')}</div>`;
  if (q.type === 'multi') {
    const opts = optionsOf(q);
    const groups = [...new Set(opts.map(o => o.group || ''))];
    body = groups.map(g => `${g ? `<div class="group-label">${esc(g)}</div>` : ''}<div class="opts wrap">${opts.filter(o => (o.group || '') === g).map(o => opt('checkbox', q.id, o, (val || []).includes(o.id))).join('')}</div>`).join('');
  }
  if (q.type === 'grid') body = rowsOf(q).map(r => `<div class="grid-row"><div class="grid-label">${esc(r.label)}</div>
      <div class="seg">${(r.cols || q.cols).map(c => `<label><input type="radio" name="${esc(`${q.id}.${r.id}`)}" value="${esc(c.id)}" ${val?.[r.id] === c.id ? 'checked' : ''}><span>${esc(c.label)}</span></label>`).join('')}</div></div>`).join('');
  if (q.type === 'email') body = `<input type="email" name="${q.id}" value="${esc(val || '')}" placeholder="${esc(q.placeholder || '')}" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false">`;
  if (q.type === 'text') body = q.long
    ? `<textarea name="${q.id}" rows="3" placeholder="${esc(q.placeholder || 'Say your piece')}">${esc(val || '')}</textarea>`
    : `<input name="${q.id}" value="${esc(val || '')}" placeholder="${esc(q.placeholder || '')}">`;
  return `<div class="q" data-q="${q.id}">${head}${body}</div>`;
}

function readAnswers(form, questions) {
  const fd = new FormData(form), out = {};
  for (const q of questions) {
    if (q.type === 'single') out[q.id] = fd.get(q.id) || null;
    if (q.type === 'multi') out[q.id] = fd.getAll(q.id);
    if (q.type === 'text' || q.type === 'email') out[q.id] = (fd.get(q.id) || '').trim();
    if (q.type === 'grid') out[q.id] = Object.fromEntries(rowsOf(q).map(r => [r.id, fd.get(`${q.id}.${r.id}`)]).filter(([, v]) => v));
  }
  return out;
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const answered = v => Array.isArray(v) ? v.length > 0 : v && typeof v === 'object' ? Object.keys(v).length > 0 : !!v;

async function viewSurvey() {
  const st = S.trip.stage;
  if (!C.meId || !me()) {
    main.innerHTML = `<header class="ph"><h1>Survey</h1></header><div class="empty"><p>First things first.</p><button class="btn" id="pick">Pick my name</button></div>`;
    $('#pick').onclick = () => pickMe();
    return;
  }
  const voter = isVoter(me());
  if (st === 'r1' || st === 'setup') return round1Form(st === 'setup', voter);
  if (st === 'r2') {
    if (!voter) {
      main.innerHTML = `<header class="ph"><h1>Finals vote</h1></header><div class="empty"><p><b>${esc(me()?.display)}</b>, you're all set for this round.</p>
        <p class="sub">Follow along on Results.</p><a class="btn" href="#/results">See results</a></div>`;
      return;
    }
    return round2Form();
  }
  main.innerHTML = `<header class="ph"><h1>Survey</h1></header><div class="empty"><p><b>${esc(stageOf(st).label)}.</b> ${esc(stageOf(st).blurb)}</p>
    <p class="sub">No survey is open right now.</p><a class="btn" href="#/results">See results</a></div>`;
}

async function round1Form(preview, voter) {
  const resp = (await store.getResponses(1)).find(r => r.id === C.meId);
  const answers = { ...(resp?.answers || {}), ...(store.inSandbox() ? {} : JSON.parse(localStorage.getItem('golf.private.' + C.meId) || '{}')) };
  const dl = S.trip.deadlines?.r1;
  const sections = voter ? ROUND1 : [{ section: 'The basics', questions: RSVP_QUESTIONS }];
  const qs = sections.flatMap(s => s.questions);
  main.innerHTML = `
    <header class="ph"><span class="eyebrow">Round 1</span><h1>The Big Survey</h1>
      <p class="sub">Answering as <b>${esc(me()?.display)}</b>. Change answers anytime until the round closes.</p>
      ${dl ? `<div class="pill-dl">${icon('clock')}Due ${esc(fmtDate(dl))} · <b data-deadline="${esc(dl)}">${countdown(dl)}</b></div>` : ''}
      ${preview ? `<div class="note">Preview only. The survey isn't open yet.</div>` : ''}
      ${resp ? `<div class="note ok">${icon('check')}You've answered. Saving again overwrites your answers.</div>` : ''}
    </header>
    <div class="progress-sticky"><div class="prog"><span id="fill"></span></div><span id="fill-n"></span></div>
    <form id="r1" novalidate>
      ${sections.map(s => `<section class="panel form-sec"><h2 class="sec-title">${esc(s.section)}</h2>${s.note ? `<p class="q-help">${esc(s.note)}</p>` : ''}
        ${s.questions.map(q => qHTML(q, answers[q.id])).join('')}</section>`).join('')}
      <div class="submit-bar"><button class="btn block" type="submit" ${preview ? 'disabled' : ''}>${resp ? 'Update answers' : 'Submit'}</button></div>
    </form>`;
  const form = $('#r1');
  const updateFill = () => {
    const a = readAnswers(form, qs);
    const n = qs.filter(q => answered(a[q.id])).length;
    $('#fill').style.width = `${(n / qs.length) * 100}%`;
    $('#fill-n').textContent = `${n}/${qs.length}`;
  };
  form.addEventListener('change', updateFill); updateFill();
  form.onsubmit = async e => {
    e.preventDefault();
    const all = readAnswers(form, qs);
    const missing = qs.filter(q => q.required && !all[q.id]);
    if (missing.length) { toast('Missing: ' + missing.map(q => q.label).join(', ')); $(`[data-q="${missing[0].id}"]`).scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const badEmail = qs.find(q => q.type === 'email' && all[q.id] && !EMAIL_RE.test(all[q.id]));
    if (badEmail) { toast('That email doesn\'t look right.'); $(`[data-q="${badEmail.id}"]`).scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const pub = {}, priv = {};
    qs.forEach(q => ((q.private ? priv : pub)[q.id] = all[q.id]));
    const btn = $('button[type=submit]', form); btn.disabled = true;
    try {
      await store.saveResponse(1, C.meId, { answers: pub });
      await store.saveBudget(C.meId, priv);
      if (!store.inSandbox()) localStorage.setItem('golf.private.' + C.meId, JSON.stringify(priv));
      if (voter) {
        if (pub.handicap && pub.handicap !== String(me()?.handicap ?? '')) await store.savePlayer(C.meId, { handicap: pub.handicap });
      }
      toast('Saved. You absolute legend.');
      location.hash = '#/results';
    } catch (err) { console.error(err); toast('Save failed: ' + err.message); btn.disabled = false; }
  };
}

function finalists() {
  const f = S.trip.finalists;
  return {
    dates: S.trip.dateWindows.filter(w => f.dates.includes(w.id)),
    locations: S.trip.locationOptions.filter(l => f.locations.includes(l.id)),
  };
}
const ordinal = n => ['1st', '2nd', '3rd', '4th', '5th'][n - 1] || n + 'th';

async function round2Form() {
  const { dates, locations } = finalists();
  const resp = (await store.getResponses(2)).find(r => r.id === C.meId) || {};
  const dl = S.trip.deadlines?.r2;
  const rankRow = (prefix, item, n, cur, cant) => `<div class="grid-row"><div class="grid-label">${esc(item.label || item.name)}</div><div class="seg">
    ${Array.from({ length: n }, (_, i) => `<label><input type="radio" name="${prefix}.${esc(item.id)}" value="${i + 1}" ${String(cur) === String(i + 1) ? 'checked' : ''}><span>${ordinal(i + 1)}</span></label>`).join('')}
    ${cant ? `<label><input type="radio" name="${prefix}.${esc(item.id)}" value="x" ${cur === 'x' ? 'checked' : ''}><span>Can't</span></label>` : ''}</div></div>`;
  main.innerHTML = `
    <header class="ph"><span class="eyebrow">Round 2</span><h1>Finals vote</h1>
      <p class="sub">Answering as <b>${esc(me()?.display)}</b>. Rank the finalists; 1st is your favorite.</p>
      ${dl ? `<div class="pill-dl">${icon('clock')}Due ${esc(fmtDate(dl))} · <b data-deadline="${esc(dl)}">${countdown(dl)}</b></div>` : ''}</header>
    <form id="r2">
      <section class="panel form-sec"><h2 class="sec-title">Dates</h2>${dates.map(d => rankRow('d', d, dates.length, resp.dates?.[d.id], true)).join('') || '<p class="sub">No date finalists.</p>'}</section>
      <section class="panel form-sec"><h2 class="sec-title">Location</h2>${locations.map(l => rankRow('l', l, locations.length, resp.locations?.[l.id], false)).join('') || '<p class="sub">No location finalists.</p>'}</section>
      <section class="panel form-sec">${qHTML({ id: 'commit', type: 'single', label: 'If the winners are picked, are you in?', options: [
        { id: 'yes', label: 'Locked in' }, { id: 'depends', label: 'Depends which one wins' }, { id: 'no', label: 'Probably out' }] }, resp.commit)}</section>
      <div class="submit-bar"><button class="btn block" type="submit">Submit rankings</button></div>
    </form>`;
  $('#r2').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const get = (prefix, items) => Object.fromEntries(items.map(i => [i.id, fd.get(`${prefix}.${i.id}`)]).filter(([, v]) => v));
    const out = { dates: get('d', dates), locations: get('l', locations), commit: fd.get('commit') };
    for (const k of ['dates', 'locations']) {
      const ranks = Object.values(out[k]).filter(v => v !== 'x');
      if (new Set(ranks).size !== ranks.length) return toast(`Two ${k} share a rank. Pick a favorite.`);
    }
    await store.saveResponse(2, C.meId, out);
    toast('Rankings in.');
    location.hash = '#/results';
  };
}

// ================================================================ RANKING + TIE-BREAKS
// Equal votes; ties go to the co-captains' votes, then the Captain's.
function rankItems(items, pts, responses) {
  const tier = r => tierOf(byId(r.id));
  const rows = items.map(it => {
    let total = 0, co = 0, cap = 0;
    for (const r of responses) {
      const v = pts(it, r) || 0;
      total += v;
      if (tier(r) === 'cocaptain') co += v;
      if (tier(r) === 'captain') cap += v;
    }
    return { it, total, co, cap };
  });
  rows.sort((a, b) => b.total - a.total || b.co - a.co || b.cap - a.cap);
  rows.forEach((r, i) => {
    const tied = [rows[i - 1], rows[i + 1]].filter(x => x && x.total === r.total && r.total > 0);
    if (tied.length) r.tie = tied.some(x => x.co !== r.co) ? 'co' : tied.some(x => x.cap !== r.cap) ? 'cap' : 'even';
  });
  return rows;
}
const tieTag = t => t ? `<span class="tie">${C.crew ? { co: 'Tie · co-captains\' votes decide', cap: 'Tie · Captain\'s vote decides', even: 'Dead even' }[t] : 'Tie'}</span>` : '';

// ================================================================ RESULTS
function bars(rows) {
  const max = Math.max(1, ...rows.map(r => r.n));
  return rows.map(r => `<div class="bar-row"><div class="bar-top"><span>${esc(r.label)} ${tieTag(r.tie)}</span><b>${r.n}</b></div>
    <div class="bar"><span style="width:${(r.n / max) * 100}%"></span></div>
    ${r.names?.length ? `<div class="bar-names">${r.names.map(esc).join(', ')}</div>` : ''}</div>`).join('');
}

function gridResult(q, entries, { showNames = true, responses = null } = {}) {
  // entries: [{ who, val }] where val = { rowId: colId }
  let rows = rowsOf(q).map(r => ({ r }));
  if (q.rowsFrom === 'dateWindows' && responses) {
    const scoreOf = (row, resp) => (q.cols.find(c => c.id === resp.answers?.dates?.[row.id])?.score) || 0;
    rows = rankItems(rowsOf(q), scoreOf, responses).map(x => ({ r: x.it, tie: x.tie }));
  }
  return rows.map(({ r, tie }) => {
    const cols = r.cols || q.cols;
    const counts = cols.map(c => ({ ...c, names: entries.filter(e => e.val?.[r.id] === c.id).map(e => e.who) }));
    const n = counts.reduce((a, c) => a + c.names.length, 0);
    const score = counts.reduce((a, c) => a + (c.score ?? 0) * c.names.length, 0);
    return `<div class="gres">
      <div class="bar-top"><span>${esc(r.label)} ${tieTag(tie)}</span><span class="muted">${n ? `avg ${(score / n).toFixed(1)}` : '–'}</span></div>
      <div class="stack">${counts.map((c, i) => `<span class="c${i}" style="flex:${c.names.length}"></span>`).join('')}</div>
      <div class="legend">${counts.map((c, i) => `<span><i class="c${i}"></i>${esc(c.label)} <b>${c.names.length}</b>${showNames && c.names.length ? ` <em>${c.names.map(esc).join(', ')}</em>` : ''}</span>`).join('')}</div>
    </div>`;
  }).join('');
}

function questionResult(q, responses) {
  const vals = responses.map(r => ({ who: nameOf(r.id), val: r.answers?.[q.id] }));
  let body = '';
  if (q.type === 'single' || q.type === 'multi') {
    const has = (v, o) => q.type === 'single' ? v.val === o.id : (v.val || []).includes(o.id);
    let rows;
    if (q.optionsFrom) {
      rows = rankItems(optionsOf(q), (o, r) => ((r.answers?.[q.id] || []).includes(o.id) ? 1 : 0), responses)
        .map(x => ({ label: x.it.label, tie: x.tie, names: vals.filter(v => has(v, x.it)).map(v => v.who) })).filter(x => x.names.length);
    } else {
      rows = optionsOf(q).map(o => ({ label: o.label, names: vals.filter(v => has(v, o)).map(v => v.who) }));
      if (q.type === 'multi') rows.sort((a, b) => b.names.length - a.names.length);
    }
    body = bars(rows.map(r => ({ ...r, n: r.names.length }))) || '<p class="sub">No picks yet.</p>';
  }
  if (q.type === 'grid') body = gridResult(q, vals, { responses });
  if (q.type === 'text') {
    const t = vals.filter(v => v.val);
    body = t.length ? `<ul class="quotes">${t.map(v => `<li><b>${esc(v.who)}</b>${esc(v.val)}</li>`).join('')}</ul>` : '<p class="sub">Nothing yet.</p>';
  }
  return `<div class="qres"><h4>${esc(q.label)}</h4>${body}</div>`;
}

// Emails: co-captains only, everyone invited (voters and RSVPs), with a copy-all button.
async function emailResult(q) {
  const byPlayer = Object.fromEntries((await store.listBudgets()).map(b => [b.id, b[q.id]]));
  const rows = active().map(p => ({ p, email: byPlayer[p.id] || '' }));
  const list = rows.filter(r => r.email).map(r => r.email);
  return `<div class="qres"><h4>Emails <span class="badge gold">${icon('lock')}Organizers only</span></h4>
    <div class="list">${rows.map(({ p, email }) => `<div class="row">${avatar(p, 'sm')}<div class="grow"><b>${esc(p.display)}</b><span class="sub">${email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : 'Not in yet'}</span></div></div>`).join('')}</div>
    ${list.length ? `<button class="btn tint sm copy-emails" data-emails="${esc(list.join(', '))}">Copy all ${list.length}</button>` : ''}</div>`;
}

async function budgetResult(q) {
  if (C.crew) {
    const budgets = (await store.listBudgets()).filter(b => isVoter(byId(b.id)));
    const entries = budgets.map(b => ({ who: nameOf(b.id), val: b.budget }));
    // Keep the anonymous summary everyone else sees up to date.
    const summary = Object.fromEntries(rowsOf(q).map(r => [r.id, Object.fromEntries(r.cols.map(c => [c.id, entries.filter(e => e.val?.[r.id] === c.id).length]))]));
    store.saveBudgetSummary({ counts: summary, n: entries.length, at: new Date().toISOString() }).catch(() => {});
    return `<div class="qres"><h4>${esc(q.label)} <span class="badge gold">${icon('lock')}Captains only</span></h4>${gridResult(q, entries)}</div>`;
  }
  const s = await store.getBudgetSummary();
  if (!s?.counts) return `<div class="qres"><h4>Budget</h4><p class="sub">Anonymous budget totals show up once a captain checks in.</p></div>`;
  const fake = [];
  for (const r of rowsOf(q)) for (const c of r.cols) for (let i = 0; i < (s.counts[r.id]?.[c.id] || 0); i++) fake.push({ who: '', val: { [r.id]: c.id } });
  return `<div class="qres"><h4>Budget <span class="badge">${icon('lock')}Anonymous · ${s.n}</span></h4>${gridResult(q, fake, { showNames: false })}</div>`;
}

async function viewResults() {
  const late = ['r2', 'r2_review', 'locked', 'booking', 'tracking'].includes(S.trip.stage) && S.trip.finalists.dates.length;
  const tab = new URLSearchParams(location.hash.split('?')[1] || '').get('r') || (late ? '2' : '1');
  const crewNote = C.crew ? `<span class="badge gold">Organizer view · voters only</span>` : '';
  const head = n => `<header class="ph"><h1>Results</h1>
    <div class="segctl"><a href="#/results?r=1" class="${tab === '1' ? 'on' : ''}">Round 1</a><a href="#/results?r=2" class="${tab === '2' ? 'on' : ''}">Round 2</a></div>
    <p class="sub">${n} ${crewNote}</p></header>`;
  if (tab === '2') return results2(head);
  if (S.trip.stage === 'setup' && !C.crew) { main.innerHTML = head('') + `<div class="empty">Round 1 hasn't opened yet.</div>`; return; }
  const all = await store.getResponses(1);
  const vr = all.filter(r => byId(r.id) && isVoter(byId(r.id)));
  const nr = all.filter(r => byId(r.id) && !isVoter(byId(r.id)));
  const parts = [];
  for (const s of ROUND1) {
    const qs = [];
    for (const q of s.questions) {
      if (q.type === 'email') { if (C.crew) qs.push(await emailResult(q)); continue; }
      qs.push(q.private ? await budgetResult(q) : questionResult(q, !C.crew && q.rsvp ? all.filter(r => byId(r.id)) : vr));
    }
    parts.push(`<section class="panel"><h2 class="sec-title">${esc(s.section)}</h2>${qs.join('')}</section>`);
  }
  const statusLabel = { in: 'In', probably: 'Probably', longshot: 'Long shot', out: 'Out' };
  const rsvp = nonVoters().length && !hideVoting() ? `<section class="panel"><h2 class="sec-title">Non-voting RSVPs</h2><p class="q-help">Shown for planning. Never counted in the vote.</p>
    <div class="list">${nonVoters().map(p => {
      const r = nr.find(x => x.id === p.id);
      const ok = r ? S.trip.dateWindows.filter(w => r.answers?.dates?.[w.id] === 'yes').map(w => w.label.replace(/^Thu /, '').replace(/ – Sun.*$/, '')) : [];
      return `<div class="row">${avatar(p, 'sm')}<div class="grow"><b>${esc(p.display)}</b><span class="sub">${r ? (ok.length ? 'Works: ' + esc(ok.join(', ')) : 'No dates marked') : 'Hasn\'t RSVP\'d'}</span></div>
        <span class="badge ${r?.answers?.status === 'in' ? 'green' : ''}">${esc(statusLabel[r?.answers?.status] || '—')}</span></div>`;
    }).join('')}</div></section>` : '';
  main.innerHTML = head(hideVoting() ? `${all.length} ${all.length === 1 ? 'answer' : 'answers'} in.` : `${vr.length} of ${voters().length} voters have answered.`) + parts.join('') + rsvp;
  $$('.copy-emails').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.emails); toast('Emails copied'); } catch { toast(b.dataset.emails); } });
}

async function results2(head) {
  const { dates, locations } = finalists();
  const responses = (await store.getResponses(2)).filter(r => byId(r.id) && isVoter(byId(r.id)));
  const pts = (key, n) => (it, r) => { const v = r[key]?.[it.id]; return v && v !== 'x' ? n - Number(v) + 1 : 0; };
  const rows = (items, key) => rankItems(items, pts(key, items.length), responses).map(x => {
    const firsts = responses.filter(r => r[key]?.[x.it.id] === '1').map(r => nameOf(r.id));
    return {
      label: x.it.label || x.it.name, n: x.total, tie: x.tie,
      names: firsts.length ? ['1st choice: ' + firsts.join(', ')] : [],
      cant: responses.filter(r => r[key]?.[x.it.id] === 'x').map(r => nameOf(r.id)),
    };
  });
  const ds = rows(dates, 'dates'), ls = rows(locations, 'locations');
  const commit = [['yes', 'Locked in'], ['depends', 'Depends which wins'], ['no', 'Probably out']].map(([id, label]) => {
    const names = responses.filter(r => r.commit === id).map(r => nameOf(r.id)); return { label, names, n: names.length };
  });
  main.innerHTML = head(`${hideVoting() ? `${responses.length} ${responses.length === 1 ? 'ballot' : 'ballots'} in.` : `${responses.length} of ${voters().length} voters have ranked.`} More points = more 1st-place votes.`) +
    (!dates.length && !locations.length ? `<div class="empty">Round 2 finalists haven't been picked yet.</div>` : `
    <section class="panel"><h2 class="sec-title">Dates</h2>${bars(ds)}${ds.filter(d => d.cant.length).map(d => `<p class="bar-names">Can't make ${esc(d.label)}: ${d.cant.map(esc).join(', ')}</p>`).join('')}</section>
    <section class="panel"><h2 class="sec-title">Location</h2>${bars(ls)}</section>
    <section class="panel"><h2 class="sec-title">Commitment</h2>${bars(commit)}</section>
    ${C.crew ? `<p class="foot">Ties go to the co-captains' votes, then yours.</p>` : ''}`);
}

// ================================================================ TRIP (phase 2/3)
async function viewTrip() {
  const st = stageOf(S.trip.stage);
  main.innerHTML = `<header class="ph"><h1>The Trip</h1><p class="sub">Your reference page once it's booked.</p></header>
    ${S.trip.decision ? decisionCard() : `<div class="empty">Dates and location aren't locked yet. We're in <b>${esc(st.label)}</b>.</div>`}
    ${S.trip.notes ? `<section class="panel"><h2 class="sec-title">Trip notes</h2><div class="notes">${esc(S.trip.notes)}</div></section>` : ''}
    <section class="panel soon"><div class="panel-h"><h3>Phase 2 · Booking</h3><span class="badge">Soon</span></div>
      <ul class="bul"><li>Booking checklist: lodging, tee times, carts, dinners</li><li>Cost per person for each item</li></ul></section>
    <section class="panel soon"><div class="panel-h"><h3>Phase 3 · On the trip</h3><span class="badge">Soon</span></div>
      <ul class="bul"><li>Itinerary, addresses and tee times</li><li>Travel arrivals and carpools</li><li>Pairings and Ryder Cup-style teams</li><li>Live scoring, skins and side bets</li><li>Trip history and champions</li></ul></section>`;
}

// ================================================================ ADMIN
async function viewAdmin() {
  if (!store.currentUser()) {
    main.innerHTML = `<header class="ph"><h1>Organizer login</h1><p class="sub">Organizers only. Everyone else: go hit the range (Gnome).</p></header>
      <section class="panel login">
      ${store.mode === 'local'
        ? `<div class="note">Local mode: Firebase isn't connected, so sign-in is simulated.</div>
           <button class="btn block" id="in-cap">Sign in as Captain</button><button class="btn tint block" id="in-co">Sign in as Co-Captain</button>`
        : `<form id="login" class="form">
             <label class="field"><span>Name</span><input name="name" placeholder="Your name" autocomplete="username" autocapitalize="none" required></label>
             <label class="field"><span>Password</span><input name="pw" type="password" autocomplete="current-password" required></label>
             <button class="btn block" type="submit">Sign in</button></form>`}</section>`;
    if (store.mode === 'local') {
      $('#in-cap').onclick = async () => { await store.signIn('', '', 'captain'); route(); };
      $('#in-co').onclick = async () => { await store.signIn('', '', 'cocaptain'); route(); };
    } else {
      $('#login').onsubmit = async e => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try { await store.signIn(fd.get('name'), fd.get('pw')); route(); } catch (err) { toast(err.message); }
      };
    }
    return;
  }
  const account = `<div class="sec">Account</div><section class="panel"><div class="list"><div class="row"><div class="grow"><b>Signed in as ${esc(store.loginName())}</b><span class="sub">${C.realCap ? 'Captain' : store.isCrew() ? 'Co-Captain' : 'No role yet'}</span></div><button class="btn plain sm" id="out">Sign out</button></div></div></section>`;
  if (!C.realCap && !store.isCrew()) {
    main.innerHTML = `<header class="ph"><h1>Almost there</h1></header><section class="panel"><p>This login isn't a captain yet. In Firestore, add a document to the <code>roles</code> collection with ID <code>${esc(store.uid())}</code> and a string field <code>role</code> set to <code>captain</code> or <code>cocaptain</code>.</p></section>${account}`;
    return bindCommon();
  }
  if (!C.cap) {
    main.innerHTML = C.realCap
      ? `<header class="ph"><span class="eyebrow">${C.mode === 'demo' ? 'Demo sandbox' : 'Member mode'}</span><h1>${C.mode === 'demo' ? `Viewing as ${esc(me()?.display)}` : 'Member mode'}</h1><p class="sub">${C.mode === 'demo' ? 'Switch "View as" back to Captain (admin) for the controls.' : 'You\'re seeing the app as a voting member. Tap Admin at the top to get the controls back.'}</p></header>${account}`
      : `<header class="ph"><span class="eyebrow">Co-Captain</span><h1>Office</h1><p class="sub">You see every answer, budgets included, on Results.</p></header>${await trackerPanel()}${account}`;
    return bindCommon();
  }

  const t = S.trip;
  const r1 = (await store.getResponses(1)).filter(r => byId(r.id) && isVoter(byId(r.id)));
  const dateRank = rankItems(t.dateWindows, (w, r) => ({ yes: 2, maybe: 1 }[r.answers?.dates?.[w.id]] || 0), r1);
  const cant = id => r1.filter(r => r.answers?.dates?.[id] === 'no').length;
  const locRank = rankItems(t.locationOptions, (l, r) => ((r.answers?.places || []).includes(l.id) ? 1 : 0), r1);
  const nominations = r1.filter(r => r.answers?.nominate).map(r => `${nameOf(r.id)}: ${r.answers.nominate}`);
  const toLocal = iso => iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
  const check = (name, value, checked, label, meta, tie) => `<label class="row check"><input type="checkbox" name="${name}" value="${esc(value)}" ${checked ? 'checked' : ''}><span class="box">${icon('check')}</span><div class="grow"><b>${esc(label)}</b><span class="sub">${meta} ${tieTag(tie)}</span></div></label>`;

  main.innerHTML = `
    <header class="ph"><span class="eyebrow">${store.inSandbox() ? 'Demo sandbox' : 'Admin'}</span><h1>Captain's Office</h1></header>

    <div class="sec">Stage</div>
    ${stagePanel(t.stage)}

    <div class="sec">Deadlines</div>
    <section class="panel">
      <div class="two"><label class="field"><span>Round 1 closes</span><input type="datetime-local" id="dl-r1" value="${toLocal(t.deadlines?.r1)}"></label>
        <label class="field"><span>Round 2 closes</span><input type="datetime-local" id="dl-r2" value="${toLocal(t.deadlines?.r2)}"></label></div>
      <button class="btn tint sm" id="save-dl">Save deadlines</button>
    </section>

    ${await trackerPanel()}

    <div class="sec">Round 2 finalists</div>
    <section class="panel"><p class="q-help">Pick 2–3 of each after Round 1, then open Round 2. Voters only. Dates score ✅ 2, 🤔 1.</p>
      <h4 class="mini">Dates</h4><div class="list">${dateRank.map(x => check('fd', x.it.id, t.finalists.dates.includes(x.it.id), x.it.label, `Score ${x.total} · ${cant(x.it.id)} can't`, x.tie)).join('')}</div>
      <h4 class="mini">Locations</h4><div class="list">${locRank.map(x => check('fl', x.it.id, t.finalists.locations.includes(x.it.id), x.it.name, `${x.total} picks`, x.tie)).join('')}</div>
      ${nominations.length ? `<h4 class="mini">Nominations</h4><ul class="quotes">${nominations.map(n => `<li>${esc(n)}</li>`).join('')}</ul><p class="q-help">Add one under Locations below to make it eligible.</p>` : ''}
      <button class="btn tint sm" id="save-fin">Save finalists</button></section>

    <div class="sec">Lock it in</div>
    <section class="panel">
      <div class="two"><label class="field"><span>Dates</span><select id="dec-date"><option value="">Choose…</option>${t.dateWindows.map(w => `<option value="${esc(w.id)}" ${t.decision?.dateId === w.id ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}</select></label>
        <label class="field"><span>Location</span><select id="dec-loc"><option value="">Choose…</option>${t.locationOptions.map(l => `<option value="${esc(l.id)}" ${t.decision?.locationId === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label></div>
      <label class="field"><span>Note</span><input id="dec-note" placeholder="3 nights, leaving Thursday" value="${esc(t.decision?.note || '')}"></label>
      <div class="btns"><button class="btn sm" id="lock">${icon('lock')}Lock it in</button>${t.decision ? '<button class="btn plain sm" id="unlock">Clear decision</button>' : ''}</div></section>

    <div class="sec">Date windows</div>
    <section class="panel"><div id="windows">${t.dateWindows.map(w => `<div class="edit-row"><input class="w-label" data-id="${esc(w.id)}" value="${esc(w.label)}"><button class="x del-row" aria-label="Remove">×</button></div>`).join('')}</div>
      <div class="btns"><button class="btn plain sm" id="add-window">+ Add window</button><button class="btn plain sm" id="reset-windows">Reset to June–July</button><button class="btn tint sm" id="save-windows">Save</button></div></section>

    <div class="sec">Locations</div>
    <section class="panel"><div id="locs">${t.locationOptions.map(l => locRow(l)).join('')}</div>
      <div class="btns"><button class="btn plain sm" id="add-loc">+ Add location</button><button class="btn tint sm" id="save-locs">Save</button></div></section>

    <div class="sec">Roster & membership</div>
    <section class="panel"><div class="list">${S.players.map(p => `<button class="row tap edit-p" data-id="${esc(p.id)}">${avatar(p, 'sm')}<div class="grow"><b>${esc(p.display)}${p.active === false ? ' <span class="badge">Removed</span>' : ''}</b><span class="sub">${esc(TIERS[tierOf(p)].label)}</span></div>${icon('chevron', 'chev')}</button>`).join('') || '<p class="sub">Empty.</p>'}</div>
      <div class="btns"><button class="btn tint sm" id="add-p">+ Add player</button>
      ${store.inSandbox() ? '' : `<label class="btn plain sm">Import roster JSON<input type="file" id="import" accept=".json,application/json" hidden></label><button class="btn plain sm" id="export">Export</button>`}</div></section>

    <div class="sec">Card edit log</div>
    <section class="panel"><div id="edits"><p class="sub">Loading…</p></div></section>

    <div class="sec">Trip notes</div>
    <section class="panel"><textarea id="notes" rows="4" placeholder="Shown on the Trip page">${esc(t.notes || '')}</textarea><div class="btns"><button class="btn tint sm" id="save-notes">Save</button></div></section>
    ${account}`;

  bindCommon();
  const save = async (patch, msg = 'Saved') => { try { await store.saveTrip(patch); toast(msg); route(); } catch (e) { toast('Save failed: ' + e.message); } };
  // Changing the stage affects everyone, so always confirm first.
  $$('[data-stage]').forEach(b => b.onclick = () => {
    const to = stageOf(b.dataset.stage);
    if (to.id === t.stage) return;
    sheet(`<h2 class="sheet-title">Move to “${esc(to.label)}”?</h2>
      <p class="sub">This changes the trip for everyone right away. ${esc(to.blurb)}</p>
      <div class="sheet-actions"><button class="btn plain" data-close>Cancel</button><button class="btn" id="go-stage">Move everyone</button></div>`,
      (w, close) => { $('#go-stage', w).onclick = () => { close(); save({ stage: to.id }, 'Stage: ' + to.label); }; });
  });
  $('#save-dl').onclick = () => save({ deadlines: { r1: $('#dl-r1').value ? new Date($('#dl-r1').value).toISOString() : null, r2: $('#dl-r2').value ? new Date($('#dl-r2').value).toISOString() : null } });
  $('#save-fin').onclick = () => save({ finalists: { dates: $$('input[name=fd]:checked').map(i => i.value), locations: $$('input[name=fl]:checked').map(i => i.value) } }, 'Finalists saved');
  $('#lock').onclick = () => {
    if (!$('#dec-date').value || !$('#dec-loc').value) return toast('Pick dates and a location');
    save({ decision: { dateId: $('#dec-date').value, locationId: $('#dec-loc').value, note: $('#dec-note').value.trim() }, stage: 'locked' }, 'Locked in');
  };
  $('#unlock') && ($('#unlock').onclick = () => save({ decision: null }));
  const delRows = () => $$('.del-row').forEach(b => b.onclick = () => b.closest('.edit-row').remove());
  delRows();
  $('#add-window').onclick = () => { $('#windows').insertAdjacentHTML('beforeend', `<div class="edit-row"><input class="w-label" data-id="" placeholder="Fri Aug 6 – Sun Aug 8"><button class="x del-row">×</button></div>`); delRows(); };
  $('#reset-windows').onclick = () => confirm('Replace all date windows with the June–July defaults?') && save({ dateWindows: defaultDateWindows(CONFIG.tripYear) });
  $('#save-windows').onclick = () => save({ dateWindows: $$('.w-label').filter(i => i.value.trim()).map(i => ({ id: i.dataset.id || slug(i.value), label: i.value.trim() })) });
  $('#add-loc').onclick = () => { $('#locs').insertAdjacentHTML('beforeend', locRow({ id: '', name: '', region: 'nominated' })); delRows(); };
  $('#save-locs').onclick = () => save({ locationOptions: $$('#locs .edit-row').map(r => ({ id: r.dataset.id || slug($('.l-name', r).value), name: $('.l-name', r).value.trim(), region: $('.l-region', r).value })).filter(l => l.name) });
  $('#save-notes').onclick = () => save({ notes: $('#notes').value });
  $('#add-p').onclick = () => editCardSheet({ active: true, stats: [], tier: 'nonvoting' }, true);
  $$('.edit-p').forEach(b => b.onclick = () => editCardSheet(byId(b.dataset.id)));
  $('#import') && ($('#import').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const list = JSON.parse(await file.text());
      for (const p of list) { const { id, ...rest } = p; const pid = id || slug(p.display); await store.savePlayer(pid, { ...rest, tier: rest.tier || tierOf({ id: pid }) }); }
      toast(`Imported ${list.length} players`); route();
    } catch (err) { toast('Import failed: ' + err.message); }
  });
  $('#export') && ($('#export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S.players, null, 2)], { type: 'application/json' }));
    a.download = 'roster-backup.json'; a.click();
  });
  renderEdits();
}

// Office stage control: where we are, one-tap next/back, and the full list to jump anywhere.
function stagePanel(cur) {
  const idx = Math.max(0, STAGES.findIndex(s => s.id === cur));
  const now = STAGES[idx], prev = STAGES[idx - 1], next = STAGES[idx + 1];
  return `<section class="panel stage-ctl">
    <span class="eyebrow">Phase ${now.phase} · Step ${idx + 1} of ${STAGES.length}</span>
    <h3 class="stage-now">${esc(now.label)}</h3>
    <p class="sub">${esc(now.blurb)}</p>
    <div class="stage-nav">
      ${prev ? `<button class="btn plain sm" data-stage="${prev.id}">${icon('chevron', 'flip')}Back</button>` : '<span></span>'}
      ${next ? `<button class="btn sm" data-stage="${next.id}">Next: ${esc(next.label)}${icon('chevron')}</button>` : ''}
    </div>
    <details class="stage-all"><summary>All stages</summary>
      <div class="stage-list">${STAGES.map((s, i) => `${s.phase !== (STAGES[i - 1]?.phase) ? `<div class="stage-phase">Phase ${s.phase} · ${esc(PHASES[s.phase])}</div>` : ''}
        <button class="srow ${i < idx ? 'done' : i === idx ? 'now' : ''}" data-stage="${s.id}" ${i === idx ? 'disabled' : ''}>
          <span class="node">${i < idx ? icon('check') : ''}</span><b>${esc(s.label)}</b>${i === idx ? '<em>Current</em>' : ''}</button>`).join('')}</div>
    </details>
  </section>`;
}

async function trackerPanel() {
  const round = roundForStage(S.trip.stage) || 1;
  const done = new Set((await store.getResponses(round)).map(r => r.id));
  const waiting = voters().filter(p => !done.has(p.id));
  const url = location.href.split('#')[0] + '#/survey';
  const dl = S.trip.deadlines?.['r' + round];
  const nudge = `⛳ ${CONFIG.tripName}: ${round === 1 ? 'Round 1 survey' : 'Round 2 finals vote'} is open!${dl ? ` Due ${fmtDate(dl)}.` : ''}\nStill waiting on: ${waiting.map(p => p.display).join(', ') || 'nobody 🎉'}\n${url}`;
  return `<div class="sec">Round ${round} check-in</div><section class="panel">
    <div class="faces">${voters().map(p => face(p, done.has(p.id))).join('')}</div>
    ${round === 1 && nonVoters().length ? `<div class="sec inset">Non-voting RSVPs</div><div class="faces">${nonVoters().map(p => face(p, done.has(p.id))).join('')}</div>` : ''}
    <label class="field"><span>Group chat nudge</span><textarea id="nudge" rows="4">${esc(nudge)}</textarea></label>
    <button class="btn tint sm" id="copy-nudge">Copy nudge</button></section>`;
}

function locRow(l) {
  return `<div class="edit-row" data-id="${esc(l.id)}"><input class="l-name" value="${esc(l.name)}" placeholder="Place">
    <select class="l-region">${Object.entries(REGIONS).map(([k, v]) => `<option value="${k}" ${l.region === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
    <button class="x del-row" aria-label="Remove">×</button></div>`;
}

function bindCommon() {
  $('#out') && ($('#out').onclick = async () => { await store.signOut(); localStorage.removeItem('golf.mode'); route(); });
  $('#copy-nudge') && ($('#copy-nudge').onclick = async () => {
    try { await navigator.clipboard.writeText($('#nudge').value); toast('Copied. Go nag the group chat.'); }
    catch { $('#nudge').select(); toast('Select and copy the text'); }
  });
}

async function renderEdits() {
  const el = $('#edits'); if (!el) return;
  const edits = (await store.listEdits()).sort((a, b) => b.at.localeCompare(a.at));
  if (!edits.length) { el.innerHTML = '<p class="sub">No edits yet.</p>'; return; }
  const show = v => typeof v === 'object' ? (v || []).map(s => `${s.label}: ${s.value}`).join('; ') : v;
  el.innerHTML = edits.map(e => {
    const changed = Object.keys(e.after || {}).filter(k => JSON.stringify(e.after[k]) !== JSON.stringify(e.before?.[k]));
    return `<div class="log"><div><b>${esc(nameOf(e.editor))}</b> edited <b>${esc(nameOf(e.playerId))}</b> <span class="sub">${esc(fmtDate(e.at))}</span></div>
      <div class="sub">${changed.map(k => `${esc(k)}: “${esc(show(e.before?.[k]))}” → “${esc(show(e.after[k]))}”`).join('<br>') || 'No changes'}</div>
      <div class="btns"><button class="btn plain sm" data-revert="${esc(e.id)}">Revert</button><button class="btn plain sm" data-dismiss="${esc(e.id)}">Dismiss</button></div></div>`;
  }).join('');
  $$('[data-revert]', el).forEach(b => b.onclick = async () => {
    const e = edits.find(x => x.id === b.dataset.revert);
    await store.savePlayer(e.playerId, e.before); await store.deleteEdit(e.id); toast('Reverted'); route();
  });
  $$('[data-dismiss]', el).forEach(b => b.onclick = async () => { await store.deleteEdit(b.dataset.dismiss); renderEdits(); });
}

// ================================================================ router
const routes = { '': viewHome, roster: viewRoster, survey: viewSurvey, results: viewResults, trip: viewTrip, admin: viewAdmin };

async function route(opts = {}) {
  const name = location.hash.replace(/^#\/?/, '').split('?')[0];
  // Only show the loading bar if a screen takes a noticeable moment.
  const busy = setTimeout(() => document.body.classList.add('busy'), 150);
  try {
    C.realCap = store.isCaptain();
    C.mode = C.realCap ? (localStorage.getItem('golf.mode') || 'admin') : null;
    C.viewAs = localStorage.getItem('golf.viewAs') || 'admin';
    store.setSandbox(C.mode === 'demo');
    if (C.mode === 'demo' && store.sandboxEmpty()) await seedSandbox();
    await load();
    computeRoles();
    renderChrome();
    const welcome = needsWelcome() && name !== 'admin';
    document.body.classList.toggle('onboarding', welcome);
    await (welcome ? viewWelcome : routes[name] || viewHome)();
  } catch (err) {
    console.error(err);
    main.innerHTML = `<div class="empty"><h2>Shanked it.</h2><p class="sub">${esc(err.message)}</p></div>`;
  }
  clearTimeout(busy); document.body.classList.remove('busy');
  document.body.classList.toggle('sandbox', C.mode === 'demo');
  if (!opts.keepScroll) window.scrollTo(0, 0);
  // Warm up the other tabs' data in the background so switching is instant.
  if (!store.inSandbox()) {
    for (const r of [1, 2]) store.getResponses(r).catch(() => {});
    if (C.crew) { store.listBudgets().catch(() => {}); store.getBudgetSummary().catch(() => {}); }
    if (C.realCap) store.listEdits().catch(() => {});
  }
}

// App feel: no pinch or double-tap zoom.
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });

window.addEventListener('hashchange', route);

// When data changes in the background, redraw screens that only show data. Screens with forms
// (survey, Office) are left alone so nobody loses what they're typing.
let redraw = 0;
store.onRemoteChange?.(() => {
  clearTimeout(redraw);
  redraw = setTimeout(() => {
    const name = location.hash.replace(/^#\/?/, '').split('?')[0];
    if (['', 'roster', 'results', 'trip'].includes(name) && !document.querySelector('.sheet-wrap, .tcard.flipped')) {
      const y = window.scrollY; route({ keepScroll: true }).then(() => window.scrollTo(0, y));
    }
  }, 300);
});
store.onWriteError?.(err => toast(/permission/i.test(err?.code || err?.message || '') ? 'That save was refused. Reload and try again.' : 'Couldn\'t save. Check your connection and try again.'));
(async () => {
  try { await store.init(); } catch (err) { console.error(err); toast('Could not connect to the database'); }
  document.body.classList.toggle('localmode', store.mode === 'local');
  await route();
})();
