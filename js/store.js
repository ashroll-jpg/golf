// Data layer. Uses Firebase (Firestore + name/password sign-in for captains) when configured,
// otherwise everything is kept in this browser's localStorage ("local" mode).
// The Captain's Demo mode switches to a separate localStorage sandbox so the real trip is never touched.
//
// Collections
//   trip/state            stage, deadlines, date windows, location options, finalists, decision, notes
//   trip/budgetSummary    anonymous budget tallies (written by Captain / co-captains)
//   players/{id}          roster cards (tier: captain | cocaptain | voting | nonvoting)
//   edits/{id}            log of honor-system card edits (before/after) so the Captain can revert
//   responses_r1/{player} Round 1 answers (non-voters: RSVP only)
//   responses_r2/{player} Round 2 rankings
//   budgets/{player}      Round 1 budget answers (only Captain + co-captains can read)
//   roles/{uid}           { role: "captain" | "cocaptain" } — created by hand in the Firebase console
import { CONFIG } from './config.js?v=26';

const FB_VERSION = '10.12.2';
const useFirebase = !!(CONFIG.firebase && CONFIG.firebase.apiKey);
export const mode = useFirebase ? 'firebase' : 'local';

let fb = null;
let user = null;
let role = null; // null | 'captain' | 'cocaptain'

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- localStorage backends ----------
function makeLocal(PREFIX) {
  const api = {
    async get(path) { const v = localStorage.getItem(PREFIX + path); return v ? JSON.parse(v) : null; },
    async set(path, data, merge = true) {
      const cur = merge ? (await api.get(path)) || {} : {};
      localStorage.setItem(PREFIX + path, JSON.stringify({ ...cur, ...data }));
    },
    async list(col) {
      const p = PREFIX + col + '/';
      const out = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k.startsWith(p) && !k.slice(p.length).includes('/')) out.push({ id: k.slice(p.length), ...JSON.parse(localStorage.getItem(k)) });
      }
      return out;
    },
    async del(path) { localStorage.removeItem(PREFIX + path); },
    clear() { Object.keys(localStorage).filter(k => k.startsWith(PREFIX)).forEach(k => localStorage.removeItem(k)); },
    isEmpty() { return !Object.keys(localStorage).some(k => k.startsWith(PREFIX)); },
  };
  return api;
}
const local = makeLocal('golfdemo/');
const sandbox = makeLocal('golfsandbox/');

// ---------- Firestore backend ----------
// Reads use live listeners: the first read of a document or collection waits for the network,
// and after that the latest copy is returned instantly and kept up to date in the background.
// That makes switching tabs immediate. Our own writes show up right away too.
const watches = new Map();
function watch(key, subscribe) {
  let w = watches.get(key);
  if (!w) {
    w = { data: undefined };
    w.ready = new Promise((resolve, reject) => {
      w.unsub = subscribe(data => { w.data = data; resolve(); }, err => { watches.delete(key); reject(err); });
    });
    watches.set(key, w);
  }
  return w.ready.then(() => w.data);
}
export function stopWatching() { for (const w of watches.values()) w.unsub?.(); watches.clear(); }

const remote = {
  get(path) {
    return watch('doc:' + path, (ok, bad) => fb.fs.onSnapshot(fb.fs.doc(fb.db, path), s => ok(s.exists() ? s.data() : null), bad))
      .then(d => (d ? { ...d } : null));
  },
  async set(path, data, merge = true) { await fb.fs.setDoc(fb.fs.doc(fb.db, path), data, { merge }); },
  list(col) {
    return watch('col:' + col, (ok, bad) => fb.fs.onSnapshot(fb.fs.collection(fb.db, col), s => ok(s.docs.map(d => ({ id: d.id, ...d.data() }))), bad))
      .then(rows => rows.map(r => ({ ...r })));
  },
  async del(path) { await fb.fs.deleteDoc(fb.fs.doc(fb.db, path)); },
};

let live = local;  // the real backend
let db = local;    // what reads/writes go to right now (live or sandbox)

export function setSandbox(on) { db = on ? sandbox : live; }
export const inSandbox = () => db === sandbox;
export const clearSandbox = () => sandbox.clear();
export const sandboxEmpty = () => sandbox.isEmpty();
// Read from the real backend even while in the sandbox (used to copy the roster in).
export const listLive = col => live.list(col);

export async function init() {
  if (!useFirebase) {
    role = localStorage.getItem('golfdemo.role') || null;
    user = role ? { displayName: role === 'captain' ? 'schro' : 'co-captain' } : null;
    return;
  }
  const base = `https://www.gstatic.com/firebasejs/${FB_VERSION}`;
  const [appMod, fs, au] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-firestore.js`),
    import(`${base}/firebase-auth.js`),
  ]);
  const app = appMod.initializeApp(CONFIG.firebase);
  fb = { fs, au, db: fs.getFirestore(app), auth: au.getAuth(app) };
  live = db = remote;
  await new Promise(resolve => {
    const off = au.onAuthStateChanged(fb.auth, async u => { off(); await loadRole(u); resolve(); });
  });
}

async function loadRole(u) {
  user = u;
  role = null;
  if (u) {
    try { const r = await remote.get('roles/' + u.uid); role = r?.role || null; } catch { role = null; }
  }
}

export const currentUser = () => user;
export const loginName = () => (user?.email || '').split('@')[0] || user?.displayName || '';
export const isCaptain = () => role === 'captain';
export const isCrew = () => role === 'captain' || role === 'cocaptain';
export const uid = () => user?.uid || null;

// Captains sign in with a name + password. No real emails: each login is stored in
// Firebase Authentication as <name>@<authDomain>, e.g. schro@boats-invitational.firebaseapp.com.
export const loginEmail = name =>
  String(name).trim().toLowerCase().replace(/[^a-z0-9]+/g, '') + '@' + (CONFIG.firebase.authDomain || 'demo.local');

export async function signIn(name, password, demoRole = 'captain') {
  if (!useFirebase) { localStorage.setItem('golfdemo.role', demoRole); await init(); return; }
  try {
    const cred = await fb.au.signInWithEmailAndPassword(fb.auth, loginEmail(name), password);
    stopWatching();  // permissions changed: start fresh
    await loadRole(cred.user);
  } catch (e) {
    const code = e.code || '';
    if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(code)) throw new Error('Wrong name or password.');
    if (/too-many-requests/.test(code)) throw new Error('Too many tries. Wait a few minutes.');
    throw e;
  }
}
export async function signOut() {
  if (!useFirebase) { localStorage.removeItem('golfdemo.role'); await init(); return; }
  await fb.au.signOut(fb.auth);
  stopWatching();
  user = null; role = null;
}

// ---------- domain API ----------
export const getTrip = () => db.get('trip/state');
export const saveTrip = patch => db.set('trip/state', patch);
export const getBudgetSummary = () => db.get('trip/budgetSummary');
export const saveBudgetSummary = s => db.set('trip/budgetSummary', s, false);

export const getPlayers = () => db.list('players');
export const savePlayer = (id, data) => db.set('players/' + id, data);

// Honor-system edit: write the card, and log before/after so the Captain can undo it.
export async function editCard(id, before, after, editor) {
  await db.set('players/' + id, after);
  await db.set('edits/' + newId(), { playerId: id, before, after, editor: editor || 'unknown', at: new Date().toISOString() }, false);
}
export const listEdits = () => db.list('edits');
export const deleteEdit = id => db.del('edits/' + id);

export const getResponses = round => db.list('responses_r' + round);
export const saveResponse = (round, playerId, data) =>
  db.set(`responses_r${round}/${playerId}`, { ...data, updatedAt: new Date().toISOString() }, false);

export const saveBudget = (playerId, data) => db.set('budgets/' + playerId, { ...data, updatedAt: new Date().toISOString() }, false);
export const listBudgets = () => db.list('budgets');
