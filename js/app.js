import * as store from './store.js';
import { CONFIG } from './config.js';
import { STAGES, PHASES, REGIONS, ROUND1, ROUND1_QUESTIONS, DEFAULT_LOCATIONS, defaultDateWindows } from './survey.js';

const main = document.getElementById('main');
const S = { trip: null, players: [], me: localStorage.getItem('golf.me') };

// ---------------------------------------------------------------- helpers
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || Math.random().toString(36).slice(2, 7);
const stageOf = id => STAGES.find(s => s.id === id) || STAGES[0];
const activePlayers = () => S.players.filter(p => p.active !== false);
const playerName = id => S.players.find(p => p.id === id)?.display || id;
const me = () => S.players.find(p => p.id === S.me);
const roundForStage = st => (['r1', 'r1_review'].includes(st) ? 1 : ['r2', 'r2_review'].includes(st) ? 2 : null);

const defaultTrip = () => ({
  stage: 'setup',
  deadlines: {},
  dateWindows: defaultDateWindows(CONFIG.tripYear),
  locationOptions: DEFAULT_LOCATIONS,
  finalists: { dates: [], locations: [] },
  decision: null,
  notes: '',
});

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('show'), 10);
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 2600);
}

function modal(html, bind) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal"><button class="modal-x" aria-label="Close">×</button>${html}</div>`;
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.classList.contains('modal-x')) close(); });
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

function avatar(p, cls = '') {
  const initials = (p.display || '?').slice(0, 2).toUpperCase();
  const hue = [...(p.id || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  const img = p.photoUrl ? `<img src="${esc(p.photoUrl)}" alt="" onerror="this.remove()">` : '';
  return `<div class="avatar ${cls}" style="--hue:${hue}"><span>${esc(initials)}</span>${img}</div>`;
}

// ---------------------------------------------------------------- data load
async function load() {
  const [trip, players] = await Promise.all([store.getTrip(), store.getPlayers()]);
  S.trip = { ...defaultTrip(), ...(trip || {}) };
  S.trip.finalists = { dates: [], locations: [], ...(S.trip.finalists || {}) };
  S.players = players;
}

// ---------------------------------------------------------------- identity
function renderWho() {
  const p = me();
  $('#who').innerHTML = p
    ? `${avatar(p, 'xs')}<span>Playing as <b>${esc(p.display)}</b></span><button class="link" id="switch-me">switch</button>`
    : `<button class="link" id="switch-me">Who are you?</button>`;
  $('#switch-me').onclick = () => pickMe();
}

function pickMe(then) {
  const ps = activePlayers();
  if (!ps.length) { toast('The roster is empty. The Captain needs to import it in Admin.'); return; }
  modal(`<h2>Who are you?</h2><p class="muted">No password needed. Honor system. Don't be that guy.</p>
    <div class="who-grid">${ps.map(p => `<button class="who-btn" data-id="${esc(p.id)}">${avatar(p, 'sm')}<span>${esc(p.display)}</span></button>`).join('')}</div>`,
  (w, close) => $$('.who-btn', w).forEach(b => b.onclick = () => {
    S.me = b.dataset.id;
    localStorage.setItem('golf.me', S.me);
    close(); renderWho(); then ? then() : route();
  }));
}

// ---------------------------------------------------------------- HOME
async function viewHome() {
  const t = S.trip, st = stageOf(t.stage), round = roundForStage(t.stage);
  const responses = round ? await store.getResponses(round) : [];
  const done = new Set(responses.map(r => r.id));
  const deadline = round ? t.deadlines?.['r' + round] : null;
  const phase1 = STAGES.filter(s => s.phase === 1);
  const idx = STAGES.findIndex(s => s.id === t.stage);
  const step = (s, i) => `<li class="${i < idx ? 'done' : i === idx ? 'now' : ''}"><span class="dot"></span>${esc(s.label)}</li>`;
  const cta = t.stage === 'r1' || t.stage === 'r2'
    ? `<a class="btn big" href="#/survey">${done.has(S.me) ? 'Update my answers' : 'Take the survey'} →</a>`
    : round ? `<a class="btn big ghost" href="#/results">See the results →</a>` : '';
  main.innerHTML = `
    <section class="hero">
      <div class="flag">⛳</div>
      <h1>${esc(CONFIG.tripName)}</h1>
      <div class="hero-sub">${CONFIG.tripYear} · ${activePlayers().length} invited · Phase ${st.phase}: ${PHASES[st.phase]}</div>
    </section>
    <section class="card now-card">
      <div class="eyebrow">Right now</div>
      <h2>${esc(st.label)}</h2>
      <p>${esc(st.blurb)}</p>
      ${deadline ? `<div class="deadline">⏰ Due ${esc(fmtDate(deadline))} · <b data-deadline="${esc(deadline)}">${countdown(deadline)}</b></div>` : ''}
      ${cta}
    </section>
    ${t.decision ? decisionCard() : ''}
    ${round ? `<section class="card">
      <h3>Who's answered (${done.size}/${activePlayers().length})</h3>
      <div class="chips">${activePlayers().map(p => `<span class="chip ${done.has(p.id) ? 'yes' : 'no'}">${done.has(p.id) ? '✅' : '⏳'} ${esc(p.display)}</span>`).join('')}</div>
    </section>` : ''}
    <section class="card">
      <h3>The road to the first tee</h3>
      <ol class="steps">${phase1.map(s => step(s, STAGES.indexOf(s))).join('')}</ol>
      <ol class="steps phase2">${STAGES.filter(s => s.phase > 1).map(s => step(s, STAGES.indexOf(s))).join('')}</ol>
    </section>`;
}

function decisionCard() {
  const d = S.trip.decision;
  const date = S.trip.dateWindows.find(w => w.id === d.dateId);
  const loc = S.trip.locationOptions.find(l => l.id === d.locationId);
  return `<section class="card locked-card"><div class="eyebrow">🔒 Locked in</div>
    <h2>${esc(loc?.name || 'Location TBD')}</h2><div class="big-date">${esc(date?.label || 'Dates TBD')}</div>
    ${d.note ? `<p>${esc(d.note)}</p>` : ''}</section>`;
}

// ---------------------------------------------------------------- ROSTER
async function viewRoster() {
  const r1 = await store.getResponses(1);
  const status = Object.fromEntries(r1.map(r => [r.id, r.answers?.status]));
  const badge = { in: '✅ IN', probably: '🤞 PROBABLY', longshot: '🎲 LONG SHOT', out: '❌ OUT' };
  main.innerHTML = `
    <section class="page-head"><h1>The Roster</h1>
      <p class="muted">Tap a card to flip it. Edit your own card, honor system. The Captain sees every edit.</p></section>
    ${S.players.length ? '' : `<div class="card empty">No one's on the roster yet. Captain: import it from <a href="#/admin">Admin</a>.</div>`}
    <div class="cards">${activePlayers().map(p => cardHTML(p, badge[status[p.id]])).join('')}</div>`;
  $$('.tcard').forEach(c => c.addEventListener('click', e => {
    if (e.target.closest('.edit-card')) return;
    c.classList.toggle('flipped');
  }));
  $$('.edit-card').forEach(b => b.onclick = () => {
    const p = S.players.find(x => x.id === b.dataset.id);
    if (!S.me && !store.isCaptain()) return pickMe(() => editCardModal(p));
    editCardModal(p);
  });
}

function cardHTML(p, statusBadge) {
  const stats = (p.stats || []).filter(s => s.label);
  return `<div class="tcard rarity-${esc(slug(p.rarity || 'common'))}" data-id="${esc(p.id)}">
    <div class="tcard-inner">
      <div class="tcard-face front">
        <div class="tc-top"><span class="tc-role">${esc(p.role || 'Golfer')}</span><span class="tc-hcp">HCP ${esc(p.handicap ?? '?') || '?'}</span></div>
        ${avatar(p, 'card')}
        ${statusBadge ? `<div class="tc-status">${statusBadge}</div>` : ''}
        <div class="tc-plate"><div class="tc-name">${esc(p.display)}</div><div class="tc-real">${esc(p.first)} ${esc(p.last)}</div></div>
        <div class="tc-foot"><span>📍 ${esc(p.hometown || '')}</span><span class="tc-rarity">${esc(p.rarity || 'Common')}</span></div>
      </div>
      <div class="tcard-face back">
        <div class="tc-back-name">${esc(p.display)} <span>#${esc(p.number ?? '')}</span></div>
        ${stats.length ? `<table class="tc-stats">${stats.map(s => `<tr><th>${esc(s.label)}</th><td>${esc(s.value)}</td></tr>`).join('')}</table>` : ''}
        <div class="tc-report"><b>Scouting report</b><p>${esc(p.bio || 'No intel yet.')}</p></div>
        ${p.hotTake ? `<div class="tc-quote">“${esc(p.hotTake)}”</div>` : ''}
        ${p.walkup ? `<div class="tc-walkup">🎵 ${esc(p.walkup)}</div>` : ''}
        <button class="btn sm edit-card" data-id="${esc(p.id)}">✏️ Edit card</button>
      </div>
    </div></div>`;
}

const PUBLIC_FIELDS = ['role', 'handicap', 'bio', 'hotTake', 'walkup', 'photoUrl', 'stats'];
const CAPTAIN_FIELDS = ['display', 'first', 'last', 'hometown', 'rarity', 'number', 'order', 'active'];

function editCardModal(p, isNew = false) {
  const cap = store.isCaptain();
  const stats = [...(p.stats || [])];
  while (stats.length < 5) stats.push({ label: '', value: '' });
  const f = (k, label, extra = '') => `<label class="field"><span>${label}</span><input name="${k}" value="${esc(p[k] ?? '')}" ${extra}></label>`;
  modal(`<h2>${isNew ? 'Add a player' : `Edit ${esc(p.display)}'s card`}</h2>
    ${!cap ? `<p class="muted">Editing as <b>${esc(me()?.display)}</b>. Every edit is logged for the Captain.</p>` : ''}
    <form class="edit-form">
      ${cap ? `<div class="two">${f('display', 'Display name', 'required')}${f('hometown', 'Hometown')}${f('first', 'First')}${f('last', 'Last')}
        ${f('rarity', 'Rarity (Common, Rare, Legendary…)')}${f('number', 'Jersey #')}${f('order', 'Sort order', 'type=number')}
        <label class="field"><span>Active</span><select name="active"><option value="true">Invited</option><option value="false" ${p.active === false ? 'selected' : ''}>Removed</option></select></label></div>` : ''}
      <div class="two">${f('role', 'Role / position')}${f('handicap', 'Handicap')}</div>
      <label class="field"><span>Scouting report</span><textarea name="bio" rows="3">${esc(p.bio || '')}</textarea></label>
      ${f('hotTake', 'Signature quote')}
      ${f('walkup', 'Walk-up song')}
      ${f('photoUrl', 'Photo URL or path, e.g. img/players/co.jpg')}
      <div class="field"><span>Stats</span>${stats.map((s, i) => `<div class="stat-row"><input name="sl${i}" placeholder="Stat" value="${esc(s.label)}"><input name="sv${i}" placeholder="Value" value="${esc(s.value)}"></div>`).join('')}</div>
      <div class="actions"><button class="btn" type="submit">Save card</button></div>
    </form>`, (w, close) => {
    $('form', w).onsubmit = async e => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const after = {};
      PUBLIC_FIELDS.filter(k => k !== 'stats').forEach(k => { after[k] = (fd.get(k) || '').trim(); });
      after.stats = stats.map((_, i) => ({ label: (fd.get('sl' + i) || '').trim(), value: (fd.get('sv' + i) || '').trim() })).filter(s => s.label);
      if (cap) {
        CAPTAIN_FIELDS.forEach(k => { after[k] = (fd.get(k) ?? '').trim(); });
        after.active = after.active !== 'false';
        after.order = Number(after.order) || 99;
        const id = isNew ? slug(after.display) : p.id;
        await store.savePlayer(id, after);
      } else {
        const before = Object.fromEntries(PUBLIC_FIELDS.map(k => [k, p[k] ?? (k === 'stats' ? [] : '')]));
        await store.editCard(p.id, before, after, S.me);
      }
      close(); toast('Card saved'); route();
    };
  });
}

// ---------------------------------------------------------------- SURVEY
const rowsOf = q => q.rows || S.trip[q.rowsFrom] || [];
const optionsOf = q => q.options || (S.trip[q.optionsFrom] || []).map(l => ({ id: l.id, label: l.name, group: REGIONS[l.region] || l.region }));

function qHTML(q, val) {
  const head = `<div class="q-label">${esc(q.label)}${q.required ? ' <span class="req">*</span>' : ''}</div>${q.help ? `<div class="q-help">${esc(q.help)}</div>` : ''}`;
  const pill = (type, name, o, checked) =>
    `<label class="pill"><input type="${type}" name="${esc(name)}" value="${esc(o.id)}" ${checked ? 'checked' : ''}><span>${esc(o.label)}</span></label>`;
  let body = '';
  if (q.type === 'single') body = `<div class="pills">${optionsOf(q).map(o => pill('radio', q.id, o, val === o.id)).join('')}</div>`;
  if (q.type === 'multi') {
    const opts = optionsOf(q);
    const groups = [...new Set(opts.map(o => o.group || ''))];
    body = groups.map(g => `${g ? `<div class="group-label">${esc(g)}</div>` : ''}<div class="pills">${opts.filter(o => (o.group || '') === g).map(o => pill('checkbox', q.id, o, (val || []).includes(o.id))).join('')}</div>`).join('');
  }
  if (q.type === 'grid') body = rowsOf(q).map(r => `<div class="grid-row"><div class="grid-label">${esc(r.label)}</div>
      <div class="pills tight">${(r.cols || q.cols).map(c => pill('radio', `${q.id}.${r.id}`, c, val?.[r.id] === c.id)).join('')}</div></div>`).join('');
  if (q.type === 'text') body = q.long
    ? `<textarea name="${q.id}" rows="3" placeholder="${esc(q.placeholder || '')}">${esc(val || '')}</textarea>`
    : `<input name="${q.id}" value="${esc(val || '')}" placeholder="${esc(q.placeholder || '')}">`;
  return `<div class="q" data-q="${q.id}">${head}${body}</div>`;
}

function readAnswers(form, questions) {
  const fd = new FormData(form), out = {};
  for (const q of questions) {
    if (q.type === 'single') out[q.id] = fd.get(q.id) || null;
    if (q.type === 'multi') out[q.id] = fd.getAll(q.id);
    if (q.type === 'text') out[q.id] = (fd.get(q.id) || '').trim();
    if (q.type === 'grid') out[q.id] = Object.fromEntries(rowsOf(q).map(r => [r.id, fd.get(`${q.id}.${r.id}`)]).filter(([, v]) => v));
  }
  return out;
}

async function viewSurvey() {
  const st = S.trip.stage;
  if (!S.me) {
    main.innerHTML = `<div class="card empty"><h2>First, who are you?</h2><button class="btn" id="pick">Pick my name</button></div>`;
    $('#pick').onclick = () => pickMe();
    return;
  }
  if (st === 'r1' || st === 'setup') return round1Form(st === 'setup');
  if (st === 'r2') return round2Form();
  main.innerHTML = `<div class="card empty"><h2>${esc(stageOf(st).label)}</h2><p>${esc(stageOf(st).blurb)}</p>
    <p>No survey is open right now.</p><a class="btn" href="#/results">See results</a></div>`;
}

async function round1Form(preview) {
  const resp = (await store.getResponses(1)).find(r => r.id === S.me);
  const answers = { ...(resp?.answers || {}), ...JSON.parse(localStorage.getItem('golf.private.' + S.me) || '{}') };
  const dl = S.trip.deadlines?.r1;
  main.innerHTML = `
    <section class="page-head"><h1>Round 1: The Big Survey</h1>
      <p class="muted">Answering as <b>${esc(me()?.display)}</b>. About 5 minutes. You can come back and change answers until the round closes.</p>
      ${dl ? `<div class="deadline">⏰ Due ${esc(fmtDate(dl))} · <b data-deadline="${esc(dl)}">${countdown(dl)}</b></div>` : ''}
      ${preview ? `<div class="banner">👀 Preview: the survey isn't open yet, so answers can't be submitted.</div>` : ''}
      ${resp ? `<div class="banner ok">✅ You've already answered. Changes overwrite your old answers.</div>` : ''}</section>
    <form id="r1">
      ${ROUND1.map(s => `<fieldset class="card"><legend>${esc(s.section)}</legend>${s.note ? `<p class="q-help">${esc(s.note)}</p>` : ''}
        ${s.questions.map(q => qHTML(q, answers[q.id])).join('')}</fieldset>`).join('')}
      <div class="submit-bar"><button class="btn big" type="submit" ${preview ? 'disabled' : ''}>${resp ? 'Update answers' : 'Submit'} ⛳</button></div>
    </form>`;
  $('#r1').onsubmit = async e => {
    e.preventDefault();
    const all = readAnswers(e.target, ROUND1_QUESTIONS);
    const missing = ROUND1_QUESTIONS.filter(q => q.required && !all[q.id]);
    if (missing.length) { toast('Missing: ' + missing.map(q => q.label).join(', ')); $(`[data-q="${missing[0].id}"]`).scrollIntoView({ behavior: 'smooth' }); return; }
    const pub = {}, priv = {};
    ROUND1_QUESTIONS.forEach(q => ((q.private ? priv : pub)[q.id] = all[q.id]));
    const btn = $('button[type=submit]', e.target); btn.disabled = true;
    try {
      await store.saveResponse(1, S.me, { answers: pub });
      await store.saveBudget(S.me, priv);
      localStorage.setItem('golf.private.' + S.me, JSON.stringify(priv));
      if (pub.handicap && pub.handicap !== String(me()?.handicap ?? '')) await store.savePlayer(S.me, { handicap: pub.handicap });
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
  const resp = (await store.getResponses(2)).find(r => r.id === S.me) || {};
  const dl = S.trip.deadlines?.r2;
  const rankRow = (prefix, item, n, cur, cant) => `<div class="grid-row"><div class="grid-label">${esc(item.label || item.name)}</div><div class="pills tight">
    ${Array.from({ length: n }, (_, i) => `<label class="pill"><input type="radio" name="${prefix}.${item.id}" value="${i + 1}" ${String(cur) === String(i + 1) ? 'checked' : ''}><span>${ordinal(i + 1)}</span></label>`).join('')}
    ${cant ? `<label class="pill"><input type="radio" name="${prefix}.${item.id}" value="x" ${cur === 'x' ? 'checked' : ''}><span>❌ Can't make it</span></label>` : ''}</div></div>`;
  main.innerHTML = `
    <section class="page-head"><h1>Round 2: Finals vote</h1>
      <p class="muted">Answering as <b>${esc(me()?.display)}</b>. Rank the finalists. 1st = your favorite.</p>
      ${dl ? `<div class="deadline">⏰ Due ${esc(fmtDate(dl))} · <b data-deadline="${esc(dl)}">${countdown(dl)}</b></div>` : ''}</section>
    <form id="r2">
      <fieldset class="card"><legend>Dates</legend>${dates.map(d => rankRow('d', d, dates.length, resp.dates?.[d.id], true)).join('') || '<p class="muted">No date finalists.</p>'}</fieldset>
      <fieldset class="card"><legend>Location</legend>${locations.map(l => rankRow('l', l, locations.length, resp.locations?.[l.id], false)).join('') || '<p class="muted">No location finalists.</p>'}</fieldset>
      <fieldset class="card"><legend>Commitment</legend>${qHTML({ id: 'commit', type: 'single', label: 'If the winners are picked, are you in?', options: [
        { id: 'yes', label: 'Locked in' }, { id: 'depends', label: 'Depends which one wins' }, { id: 'no', label: 'Probably out' }] }, resp.commit)}</fieldset>
      <div class="submit-bar"><button class="btn big" type="submit">Submit rankings ⛳</button></div>
    </form>`;
  $('#r2').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const pick = (prefix, items) => Object.fromEntries(items.map(i => [i.id, fd.get(`${prefix}.${i.id}`)]).filter(([, v]) => v));
    const out = { dates: pick('d', dates), locations: pick('l', locations), commit: fd.get('commit') };
    for (const [k, label] of [['dates', 'dates'], ['locations', 'locations']]) {
      const ranks = Object.values(out[k]).filter(v => v !== 'x');
      if (new Set(ranks).size !== ranks.length) { toast(`Two ${label} share the same rank. Pick a favorite.`); return; }
    }
    await store.saveResponse(2, S.me, out);
    toast('Rankings in.');
    location.hash = '#/results';
  };
}

// ---------------------------------------------------------------- RESULTS
function bars(rows, total) {
  const max = Math.max(1, ...rows.map(r => r.n));
  return rows.map(r => `<div class="bar-row"><div class="bar-label">${esc(r.label)}</div>
    <div class="bar"><span style="width:${(r.n / max) * 100}%"></span></div><div class="bar-n">${r.n}</div></div>
    ${r.names?.length ? `<div class="bar-names">${r.names.map(esc).join(', ')}</div>` : ''}`).join('');
}

function gridResult(q, entries, { showNames = true } = {}) {
  // entries: [{ who, val }] where val = { rowId: colId }
  const rows = rowsOf(q).map(r => {
    const cols = r.cols || q.cols;
    const counts = cols.map(c => ({ ...c, names: entries.filter(e => e.val?.[r.id] === c.id).map(e => e.who) }));
    const answered = counts.reduce((a, c) => a + c.names.length, 0);
    const score = counts.reduce((a, c) => a + (c.score ?? 0) * c.names.length, 0);
    return { r, counts, answered, score };
  });
  if (q.rowsFrom === 'dateWindows') rows.sort((a, b) => b.score - a.score);
  const maxScore = Math.max(1, ...rows.map(x => x.score));
  return rows.map(({ r, counts, answered, score }) => `<div class="grid-result">
    <div class="gr-head"><span>${esc(r.label)}</span><span class="muted">${answered ? `avg ${(score / answered).toFixed(1)}` : '–'}</span></div>
    <div class="stack">${counts.map((c, i) => `<span class="seg seg${i}" style="flex:${c.names.length}" title="${esc(c.label)}: ${c.names.length}"></span>`).join('')}</div>
    <div class="gr-counts">${counts.map((c, i) => `<span><i class="sw seg${i}"></i>${esc(c.label)} <b>${c.names.length}</b>${showNames && c.names.length ? ` <span class="muted">(${c.names.map(esc).join(', ')})</span>` : ''}</span>`).join('')}</div>
    ${q.rowsFrom === 'dateWindows' ? `<div class="score-bar"><span style="width:${(score / maxScore) * 100}%"></span></div>` : ''}
  </div>`).join('');
}

function questionResult(q, responses) {
  const who = r => playerName(r.id);
  const vals = responses.map(r => ({ who: who(r), val: r.answers?.[q.id] }));
  let body = '';
  if (q.type === 'single' || q.type === 'multi') {
    const rows = optionsOf(q).map(o => ({
      label: o.label,
      names: vals.filter(v => (q.type === 'single' ? v.val === o.id : (v.val || []).includes(o.id))).map(v => v.who),
    })).map(r => ({ ...r, n: r.names.length }));
    if (q.type === 'multi') rows.sort((a, b) => b.n - a.n);
    body = bars(q.optionsFrom ? rows.filter(r => r.n) : rows) || '<p class="muted">No picks yet.</p>';
  }
  if (q.type === 'grid') body = gridResult(q, vals);
  if (q.type === 'text') {
    const t = vals.filter(v => v.val);
    body = t.length ? `<ul class="quotes">${t.map(v => `<li><b>${esc(v.who)}:</b> ${esc(v.val)}</li>`).join('')}</ul>` : '<p class="muted">Nothing yet.</p>';
  }
  return `<div class="q-result"><h4>${esc(q.label)}</h4>${body}</div>`;
}

async function budgetResult(q) {
  if (store.isCrew()) {
    const budgets = await store.listBudgets();
    const entries = budgets.map(b => ({ who: playerName(b.id), val: b.budget }));
    // keep the anonymous summary everyone else sees up to date
    const summary = Object.fromEntries(rowsOf(q).map(r => [r.id, Object.fromEntries((r.cols).map(c => [c.id, entries.filter(e => e.val?.[r.id] === c.id).length]))]));
    store.saveBudgetSummary({ counts: summary, n: entries.length, at: new Date().toISOString() }).catch(() => {});
    return `<div class="q-result"><h4>${esc(q.label)} <span class="tag">🔒 Captain & co-captains only</span></h4>${gridResult(q, entries)}</div>`;
  }
  const s = await store.getBudgetSummary();
  if (!s?.counts) return `<div class="q-result"><h4>Budget</h4><p class="muted">🔒 Anonymous budget totals appear once a captain has checked in.</p></div>`;
  const fake = [];
  for (const r of rowsOf(q)) for (const c of r.cols) for (let i = 0; i < (s.counts[r.id]?.[c.id] || 0); i++) fake.push({ who: '', val: { [r.id]: c.id } });
  return `<div class="q-result"><h4>Budget (anonymous) <span class="tag">🔒 ${s.n} answers</span></h4>${gridResult(q, fake, { showNames: false })}</div>`;
}

async function viewResults() {
  const tab = new URLSearchParams(location.hash.split('?')[1] || '').get('r') || (['r2', 'r2_review', 'locked', 'booking', 'tracking'].includes(S.trip.stage) && S.trip.finalists.dates.length ? '2' : '1');
  const crewBadge = store.isCrew() ? `<span class="tag">${store.isCaptain() ? '👑 Captain' : '🎖️ Co-captain'} view: full results</span>` : '';
  const tabs = `<div class="tabs"><a href="#/results?r=1" class="${tab === '1' ? 'on' : ''}">Round 1</a><a href="#/results?r=2" class="${tab === '2' ? 'on' : ''}">Round 2</a></div>`;
  if (tab === '2') return results2(tabs, crewBadge);
  if (S.trip.stage === 'setup' && !store.isCrew()) {
    main.innerHTML = `<section class="page-head"><h1>Results</h1>${tabs}</section><div class="card empty">Round 1 hasn't opened yet.</div>`;
    return;
  }
  const responses = await store.getResponses(1);
  const parts = [];
  for (const s of ROUND1) {
    const qs = [];
    for (const q of s.questions) qs.push(q.private ? await budgetResult(q) : questionResult(q, responses));
    parts.push(`<section class="card"><h3>${esc(s.section)}</h3>${qs.join('')}</section>`);
  }
  main.innerHTML = `<section class="page-head"><h1>Results</h1>${tabs}
    <p class="muted">${responses.length} of ${activePlayers().length} have answered Round 1. ${crewBadge}</p></section>${parts.join('')}`;
}

async function results2(tabs, crewBadge) {
  const { dates, locations } = finalists();
  const responses = await store.getResponses(2);
  const score = (items, key) => items.map(it => {
    const n = items.length;
    let pts = 0; const cant = [], firsts = [];
    responses.forEach(r => {
      const v = r[key]?.[it.id];
      if (v === 'x') cant.push(playerName(r.id));
      else if (v) { pts += n - Number(v) + 1; if (v === '1') firsts.push(playerName(r.id)); }
    });
    return { label: it.label || it.name, n: pts, cant, names: firsts.length ? ['1st choice: ' + firsts.join(', ')] : [] };
  }).sort((a, b) => b.n - a.n);
  const ds = score(dates, 'dates'), ls = score(locations, 'locations');
  const commit = ['yes', 'depends', 'no'].map(id => ({ label: { yes: 'Locked in', depends: 'Depends which wins', no: 'Probably out' }[id], names: responses.filter(r => r.commit === id).map(r => playerName(r.id)) })).map(r => ({ ...r, n: r.names.length }));
  main.innerHTML = `<section class="page-head"><h1>Results</h1>${tabs}
    <p class="muted">${responses.length} of ${activePlayers().length} have ranked. Points: 1st place = most points. ${crewBadge}</p></section>
    ${!dates.length && !locations.length ? '<div class="card empty">Round 2 finalists haven\'t been picked yet.</div>' : `
    <section class="card"><h3>Dates</h3>${bars(ds)}${ds.filter(d => d.cant.length).map(d => `<div class="bar-names">❌ Can't make ${esc(d.label)}: ${d.cant.map(esc).join(', ')}</div>`).join('')}</section>
    <section class="card"><h3>Location</h3>${bars(ls)}</section>
    <section class="card"><h3>Commitment</h3>${bars(commit)}</section>`}`;
}

// ---------------------------------------------------------------- TRIP (phase 2/3)
async function viewTrip() {
  const st = stageOf(S.trip.stage);
  main.innerHTML = `<section class="page-head"><h1>The Trip</h1><p class="muted">The reference page for once it's booked.</p></section>
    ${S.trip.decision ? decisionCard() : `<div class="card empty">Dates and location aren't locked yet. We're in <b>${esc(st.label)}</b>.</div>`}
    ${S.trip.notes ? `<section class="card"><h3>📌 From the Captain</h3><div class="notes">${esc(S.trip.notes)}</div></section>` : ''}
    <section class="card coming"><h3>Phase 2: Booking <span class="tag">coming soon</span></h3>
      <ul><li>Booking checklist: lodging, tee times, carts, dinners</li><li>Cost per person for each item</li></ul></section>
    <section class="card coming"><h3>Phase 3: On the trip <span class="tag">coming soon</span></h3>
      <ul><li>Itinerary, addresses and tee times</li><li>Travel arrivals and carpools</li><li>Pairings and Ryder Cup-style teams</li><li>Live scoring, skins and side bets</li><li>Trip history and champions</li></ul></section>`;
}

// ---------------------------------------------------------------- ADMIN
async function viewAdmin() {
  if (!store.currentUser()) {
    main.innerHTML = `<section class="page-head"><h1>Captain's Office</h1></section><div class="card empty">
      <p>Captain and co-captains only. Everyone else: nothing to see here, go hit the range (Gnome).</p>
      ${store.mode === 'demo'
        ? `<p class="banner">Demo mode (Firebase not connected yet). Sign-in is simulated.</p>
           <button class="btn" id="in-cap">Sign in as Captain</button> <button class="btn ghost" id="in-co">Sign in as Co-captain</button>`
        : `<form id="login" class="login">
             <label class="field"><span>Name</span><input name="name" placeholder="Schro" autocomplete="username" required></label>
             <label class="field"><span>Password</span><input name="pw" type="password" autocomplete="current-password" required></label>
             <button class="btn" type="submit">Sign in</button></form>`}</div>`;
    if (store.mode === 'demo') {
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
  const signOut = `<button class="link" id="out">Sign out</button>`;
  if (!store.isCrew()) {
    main.innerHTML = `<section class="page-head"><h1>Captain's Office</h1></section><div class="card">
      <p>Signed in as ${esc((store.currentUser().email || "").split("@")[0] || store.currentUser().displayName)}, but this account isn't a captain yet.</p>
      <p>To grant access, the Captain adds a document in Firestore: collection <code>roles</code>, document ID <code>${esc(store.uid())}</code>, with a string field <code>role</code> = <code>captain</code> or <code>cocaptain</code>.</p>${signOut}</div>`;
    $('#out').onclick = async () => { await store.signOut(); route(); };
    return;
  }
  const round = roundForStage(S.trip.stage) || 1;
  const responses = await store.getResponses(round);
  const done = new Set(responses.map(r => r.id));
  const waiting = activePlayers().filter(p => !done.has(p.id));
  const url = location.href.split('#')[0] + '#/survey';
  const dl = S.trip.deadlines?.['r' + round];
  const nudge = `⛳ ${CONFIG.tripName} ${round === 1 ? 'Round 1 survey' : 'Round 2 finals vote'} is open!${dl ? ` Due ${fmtDate(dl)}.` : ''}\nStill waiting on: ${waiting.map(p => p.display).join(', ') || 'nobody 🎉'}\n${url}`;
  const trackerCard = `<section class="card"><h3>📣 Round ${round}: who's answered (${done.size}/${activePlayers().length})</h3>
      <div class="chips">${activePlayers().map(p => `<span class="chip ${done.has(p.id) ? 'yes' : 'no'}">${done.has(p.id) ? '✅' : '⏳'} ${esc(p.display)}</span>`).join('')}</div>
      <label class="field"><span>Group chat nudge</span><textarea id="nudge" rows="4">${esc(nudge)}</textarea></label>
      <button class="btn sm" id="copy-nudge">Copy nudge</button></section>`;

  if (!store.isCaptain()) {
    main.innerHTML = `<section class="page-head"><h1>Co-captain's Office</h1><p class="muted">🎖️ You can see every answer, budgets included, on the <a href="#/results">Results</a> page. ${signOut}</p></section>${trackerCard}`;
    bindCommon();
    return;
  }

  const t = S.trip;
  const r1 = round === 1 ? responses : await store.getResponses(1);
  const dateScore = id => r1.reduce((a, r) => a + ({ yes: 2, maybe: 1 }[r.answers?.dates?.[id]] || 0), 0);
  const cantCount = id => r1.filter(r => r.answers?.dates?.[id] === 'no').length;
  const locPicks = id => r1.filter(r => (r.answers?.places || []).includes(id)).length;
  const nominations = r1.filter(r => r.answers?.nominate).map(r => `${playerName(r.id)}: ${r.answers.nominate}`);
  const toLocal = iso => iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';

  main.innerHTML = `
    <section class="page-head"><h1>👑 Captain's Office</h1><p class="muted">Signed in as ${esc((store.currentUser().email || "").split("@")[0] || store.currentUser().displayName)}. ${signOut}</p></section>

    <section class="card"><h3>1. Stage</h3>
      <div class="stage-btns">${STAGES.map(s => `<button class="stage-btn ${s.id === t.stage ? 'on' : ''}" data-stage="${s.id}"><small>Phase ${s.phase}</small>${esc(s.label)}</button>`).join('')}</div>
      <div class="two">
        <label class="field"><span>Round 1 deadline</span><input type="datetime-local" id="dl-r1" value="${toLocal(t.deadlines?.r1)}"></label>
        <label class="field"><span>Round 2 deadline</span><input type="datetime-local" id="dl-r2" value="${toLocal(t.deadlines?.r2)}"></label>
      </div><button class="btn sm" id="save-dl">Save deadlines</button></section>

    ${trackerCard}

    <section class="card"><h3>2. Pick Round 2 finalists</h3>
      <p class="muted">After Round 1, check 2–3 dates and 2–3 locations, save, then move the stage to Round 2. Score: ✅ = 2, 🤔 = 1.</p>
      <div class="two"><div><h4>Dates</h4>${[...t.dateWindows].sort((a, b) => dateScore(b.id) - dateScore(a.id)).map(w => `<label class="check"><input type="checkbox" name="fd" value="${esc(w.id)}" ${t.finalists.dates.includes(w.id) ? 'checked' : ''}> ${esc(w.label)} <span class="muted">score ${dateScore(w.id)}, ${cantCount(w.id)} can't</span></label>`).join('')}</div>
      <div><h4>Locations</h4>${[...t.locationOptions].sort((a, b) => locPicks(b.id) - locPicks(a.id)).map(l => `<label class="check"><input type="checkbox" name="fl" value="${esc(l.id)}" ${t.finalists.locations.includes(l.id) ? 'checked' : ''}> ${esc(l.name)} <span class="muted">${locPicks(l.id)} picks</span></label>`).join('')}
        ${nominations.length ? `<h4>Nominations</h4><ul class="quotes">${nominations.map(n => `<li>${esc(n)}</li>`).join('')}</ul><p class="muted">Add a nomination under section 5 to make it eligible.</p>` : ''}</div></div>
      <button class="btn sm" id="save-fin">Save finalists</button></section>

    <section class="card"><h3>3. Lock it in</h3>
      <div class="two">
        <label class="field"><span>Dates</span><select id="dec-date"><option value="">-</option>${t.dateWindows.map(w => `<option value="${esc(w.id)}" ${t.decision?.dateId === w.id ? 'selected' : ''}>${esc(w.label)}</option>`).join('')}</select></label>
        <label class="field"><span>Location</span><select id="dec-loc"><option value="">-</option>${t.locationOptions.map(l => `<option value="${esc(l.id)}" ${t.decision?.locationId === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>Note (e.g. "3 nights, leaving Thursday")</span><input id="dec-note" value="${esc(t.decision?.note || '')}"></label>
      <button class="btn sm" id="lock">🔒 Lock it in</button> ${t.decision ? '<button class="btn sm ghost" id="unlock">Clear decision</button>' : ''}</section>

    <section class="card"><h3>4. Date windows</h3>
      <div id="windows">${t.dateWindows.map(w => `<div class="edit-row"><input class="w-label" data-id="${esc(w.id)}" value="${esc(w.label)}"><button class="btn sm ghost del-row">✕</button></div>`).join('')}</div>
      <button class="btn sm ghost" id="add-window">+ Add window</button> <button class="btn sm ghost" id="reset-windows">Reset to June–July defaults</button>
      <button class="btn sm" id="save-windows">Save windows</button></section>

    <section class="card"><h3>5. Location options</h3>
      <div id="locs">${t.locationOptions.map(l => locRow(l)).join('')}</div>
      <button class="btn sm ghost" id="add-loc">+ Add location</button> <button class="btn sm" id="save-locs">Save locations</button></section>

    <section class="card"><h3>6. Roster</h3>
      <div class="roster-admin">${S.players.map(p => `<div class="edit-row">${avatar(p, 'xs')}<span>${esc(p.display)} ${p.active === false ? '<span class="tag">removed</span>' : ''}</span><button class="btn sm ghost edit-p" data-id="${esc(p.id)}">Edit</button></div>`).join('') || '<p class="muted">Empty.</p>'}</div>
      <button class="btn sm" id="add-p">+ Add player</button>
      <label class="btn sm ghost file">Import roster JSON<input type="file" id="import" accept=".json,application/json" hidden></label>
      <button class="btn sm ghost" id="export">Export roster JSON</button></section>

    <section class="card"><h3>7. Card edit log</h3><div id="edits"><p class="muted">Loading…</p></div></section>

    <section class="card"><h3>8. Trip notes</h3><p class="muted">Shown on the Trip page.</p>
      <textarea id="notes" rows="4">${esc(t.notes || '')}</textarea><button class="btn sm" id="save-notes">Save notes</button></section>`;

  bindCommon();
  const save = async (patch, msg = 'Saved') => { await store.saveTrip(patch); toast(msg); route(); };
  $$('.stage-btn').forEach(b => b.onclick = () => save({ stage: b.dataset.stage }, 'Stage: ' + stageOf(b.dataset.stage).label));
  $('#save-dl').onclick = () => save({ deadlines: { r1: $('#dl-r1').value ? new Date($('#dl-r1').value).toISOString() : null, r2: $('#dl-r2').value ? new Date($('#dl-r2').value).toISOString() : null } });
  $('#save-fin').onclick = () => save({ finalists: { dates: $$('input[name=fd]:checked').map(i => i.value), locations: $$('input[name=fl]:checked').map(i => i.value) } }, 'Finalists saved');
  $('#lock').onclick = () => {
    if (!$('#dec-date').value || !$('#dec-loc').value) return toast('Pick dates and a location');
    save({ decision: { dateId: $('#dec-date').value, locationId: $('#dec-loc').value, note: $('#dec-note').value.trim() }, stage: 'locked' }, 'Locked in 🔒');
  };
  $('#unlock') && ($('#unlock').onclick = () => save({ decision: null }));
  const delRows = () => $$('.del-row').forEach(b => b.onclick = () => b.closest('.edit-row').remove());
  delRows();
  $('#add-window').onclick = () => { $('#windows').insertAdjacentHTML('beforeend', `<div class="edit-row"><input class="w-label" data-id="" placeholder="e.g. Fri Aug 6 – Sun Aug 8"><button class="btn sm ghost del-row">✕</button></div>`); delRows(); };
  $('#reset-windows').onclick = () => confirm('Replace all date windows with the June–July defaults?') && save({ dateWindows: defaultDateWindows(CONFIG.tripYear) });
  $('#save-windows').onclick = () => save({ dateWindows: $$('.w-label').filter(i => i.value.trim()).map(i => ({ id: i.dataset.id || slug(i.value), label: i.value.trim() })) });
  $('#add-loc').onclick = () => { $('#locs').insertAdjacentHTML('beforeend', locRow({ id: '', name: '', region: 'nominated' })); delRows(); };
  $('#save-locs').onclick = () => save({ locationOptions: $$('#locs .edit-row').map(r => ({ id: r.dataset.id || slug($('.l-name', r).value), name: $('.l-name', r).value.trim(), region: $('.l-region', r).value })).filter(l => l.name) });
  $('#save-notes').onclick = () => save({ notes: $('#notes').value });
  $('#add-p').onclick = () => editCardModal({ active: true, stats: [] }, true);
  $$('.edit-p').forEach(b => b.onclick = () => editCardModal(S.players.find(p => p.id === b.dataset.id)));
  $('#import').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const list = JSON.parse(await file.text());
      for (const p of list) { const { id, ...rest } = p; await store.savePlayer(id || slug(p.display), rest); }
      toast(`Imported ${list.length} players`); route();
    } catch (err) { toast('Import failed: ' + err.message); }
  };
  $('#export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S.players, null, 2)], { type: 'application/json' }));
    a.download = 'roster-backup.json'; a.click();
  };
  renderEdits();
}

function locRow(l) {
  return `<div class="edit-row" data-id="${esc(l.id)}"><input class="l-name" value="${esc(l.name)}" placeholder="Place">
    <select class="l-region">${Object.entries(REGIONS).map(([k, v]) => `<option value="${k}" ${l.region === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
    <button class="btn sm ghost del-row">✕</button></div>`;
}

function bindCommon() {
  $('#out') && ($('#out').onclick = async () => { await store.signOut(); route(); });
  $('#copy-nudge') && ($('#copy-nudge').onclick = async () => {
    try { await navigator.clipboard.writeText($('#nudge').value); toast('Copied. Go nag the group chat.'); }
    catch { $('#nudge').select(); toast('Select + copy the text'); }
  });
}

async function renderEdits() {
  const edits = (await store.listEdits()).sort((a, b) => b.at.localeCompare(a.at));
  const el = $('#edits'); if (!el) return;
  if (!edits.length) { el.innerHTML = '<p class="muted">No edits yet.</p>'; return; }
  el.innerHTML = edits.map(e => {
    const changed = Object.keys(e.after || {}).filter(k => JSON.stringify(e.after[k]) !== JSON.stringify(e.before?.[k]));
    return `<div class="edit-log"><div><b>${esc(playerName(e.editor))}</b> edited <b>${esc(playerName(e.playerId))}</b>'s card <span class="muted">${esc(fmtDate(e.at))}</span></div>
      <div class="muted">${changed.map(k => `${esc(k)}: “${esc(typeof e.before?.[k] === 'object' ? JSON.stringify(e.before[k]) : e.before?.[k])}” → “${esc(typeof e.after[k] === 'object' ? JSON.stringify(e.after[k]) : e.after[k])}”`).join('<br>') || 'no changes'}</div>
      <button class="btn sm ghost" data-revert="${esc(e.id)}">↩ Revert</button> <button class="btn sm ghost" data-dismiss="${esc(e.id)}">Dismiss</button></div>`;
  }).join('');
  $$('[data-revert]', el).forEach(b => b.onclick = async () => {
    const e = edits.find(x => x.id === b.dataset.revert);
    await store.savePlayer(e.playerId, e.before); await store.deleteEdit(e.id); toast('Reverted'); route();
  });
  $$('[data-dismiss]', el).forEach(b => b.onclick = async () => { await store.deleteEdit(b.dataset.dismiss); renderEdits(); });
}

// ---------------------------------------------------------------- router
const routes = { '': viewHome, roster: viewRoster, survey: viewSurvey, results: viewResults, trip: viewTrip, admin: viewAdmin };

async function route() {
  const name = location.hash.replace(/^#\/?/, '').split('?')[0];
  $$('nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#/' + name));
  try {
    await load();
    renderWho();
    await (routes[name] || viewHome)();
  } catch (err) {
    console.error(err);
    main.innerHTML = `<div class="card empty"><h2>Shanked it.</h2><p>${esc(err.message)}</p></div>`;
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
(async () => {
  try { await store.init(); } catch (err) { console.error(err); toast('Could not connect to the database'); }
  document.body.classList.toggle('demo', store.mode === 'demo');
  await route();
})();
