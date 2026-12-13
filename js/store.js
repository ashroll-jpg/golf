// Data layer. Uses Firebase (Firestore + name/password sign-in for captains) when configured,
// otherwise a localStorage "demo mode" so the app can be previewed with no setup.
//
// Collections
//   trip/state            stage, deadlines, date windows, location options, finalists, decision, notes
//   trip/budgetSummary    anonymous budget tallies (written by Captain / co-captains)
//   players/{id}          roster trading cards
//   edits/{id}            log of honor-system card edits (before/after) so the Captain can revert
//   responses_r1/{player} Round 1 answers (public)
//   responses_r2/{player} Round 2 rankings (public)
//   budgets/{player}      Round 1 budget answers (only Captain + co-captains can read)
//   roles/{uid}           { role: "captain" | "cocaptain", name } — created by hand in the Firebase console
import { CONFIG } from './config.js';

const FB_VERSION = '10.12.2';
const useFirebase = !!(CONFIG.firebase && CONFIG.firebase.apiKey);
export const mode = useFirebase ? 'firebase' : 'demo';

let fb = null;
let user = null;
let role = null; // null | 'captain' | 'cocaptain'

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- localStorage backend ----------
const PREFIX = 'golfdemo/';
const local = {
  async get(path) { const v = localStorage.getItem(PREFIX + path); return v ? JSON.parse(v) : null; },
  async set(path, data, merge = true) {
    const cur = merge ? (await local.get(path)) || {} : {};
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
};

// ---------- Firestore backend ----------
const remote = {
  async get(path) { const s = await fb.fs.getDoc(fb.fs.doc(fb.db, path)); return s.exists() ? s.data() : null; },
  async set(path, data, merge = true) { await fb.fs.setDoc(fb.fs.doc(fb.db, path), data, { merge }); },
  async list(col) { const s = await fb.fs.getDocs(fb.fs.collection(fb.db, col)); return s.docs.map(d => ({ id: d.id, ...d.data() })); },
  async del(path) { await fb.fs.deleteDoc(fb.fs.doc(fb.db, path)); },
};

let db = local;

export async function init() {
  if (!useFirebase) {
    role = localStorage.getItem('golfdemo.role') || null;
    user = role ? { displayName: role === 'captain' ? 'Demo Captain' : 'Demo Co-captain' } : null;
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
  db = remote;
  await new Promise(resolve => {
    const off = au.onAuthStateChanged(fb.auth, async u => {
      off();
      await loadRole(u);
      resolve();
    });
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
export const isCaptain = () => role === 'captain';
export const isCrew = () => role === 'captain' || role === 'cocaptain'; // can see full results incl. budgets
export const uid = () => user?.uid || null;

// Captains sign in with a name + password. No real emails: each login is stored in
// Firebase Authentication as <name>@<authDomain>, e.g. schro@boats-invitational.firebaseapp.com.
export const loginEmail = name =>
  String(name).trim().toLowerCase().replace(/[^a-z0-9]+/g, '') + '@' + (CONFIG.firebase.authDomain || 'demo.local');

export async function signIn(name, password, demoRole = 'captain') {
  if (!useFirebase) { localStorage.setItem('golfdemo.role', demoRole); await init(); return; }
  try {
    const cred = await fb.au.signInWithEmailAndPassword(fb.auth, loginEmail(name), password);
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
  user = null; role = null;
}

// ---------- domain API ----------
export const getTrip = () => db.get('trip/state');
export const saveTrip = patch => db.set('trip/state', patch);
export const getBudgetSummary = () => db.get('trip/budgetSummary');
export const saveBudgetSummary = s => db.set('trip/budgetSummary', s, false);

export async function getPlayers() {
  const ps = await db.list('players');
  return ps.sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || String(a.display).localeCompare(b.display));
}
export const savePlayer = (id, data) => db.set('players/' + id, data);
export const deletePlayer = id => db.del('players/' + id);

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
export const clearResponse = (round, playerId) => db.del(`responses_r${round}/${playerId}`);

export const saveBudget = (playerId, data) => db.set('budgets/' + playerId, { ...data, updatedAt: new Date().toISOString() }, false);
export const listBudgets = () => db.list('budgets');
