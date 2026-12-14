import { firebaseConfig } from './firebase-config.js';
import { THEMES, themeById, GENERAL } from './themes.js';

/* ---------- constants ---------- */
const TEAMS = [['Red', 'var(--t0)'], ['Blue', 'var(--t1)'], ['Green', 'var(--t2)'], ['Purple', 'var(--t3)']];
// Board sizes by team count: [cards, columns, words per team (first team gets +1)]. The rest are bystanders + 1 trap.
const SIZES = {
  normal: { 2: [25, 5, 8], 3: [30, 6, 6], 4: [36, 6, 6] },
  large: { 2: [35, 7, 11], 3: [40, 8, 8], 4: [48, 8, 8] },
};
const MIXES = [[1, 'All'], [0.75, 'Most'], [0.5, 'Half']]; // share of theme words on the board, the rest general words
const lc = w => w.toLowerCase();


const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { } },
};
const rand = n => Math.floor(Math.random() * n);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const parseWords = t => { const seen = new Set(); return String(t).split(/[\n,;]+/).map(w => w.trim().replace(/\s+/g, ' ')).filter(w => { const k = w.toLowerCase(); if (!w || w.length > 24 || seen.has(k)) return false; seen.add(k); return true; }); };
const newRoomId = () => { const L = 'BCDFGHJKLMNPQRSTVWXZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += L[rand(L.length)]; return s; };
const TC = t => TEAMS[t]?.[1] || 'var(--muted)';
const colOf = o => o === 'n' ? 'var(--neu)' : o === 'x' ? 'var(--trap)' : TC(o);

/* ---------- backends ---------- */
async function firebaseBackend(cfg) {
  const base = 'https://www.gstatic.com/firebasejs/10.12.2/';
  const [{ initializeApp }, A, D] = await Promise.all([
    import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-database.js'),
  ]);
  const app = initializeApp(cfg);
  const auth = A.getAuth(app);
  await A.signInAnonymously(auth);
  const db = D.getDatabase(app);
  const r = p => D.ref(db, p);
  // Firebase tells each device how far its clock is from the server's, so every screen shows the same countdown.
  let offset = 0;
  D.onValue(r('.info/serverTimeOffset'), s => { offset = s.val() || 0; });
  return {
    uid: auth.currentUser.uid, mode: 'live', now: () => Date.now() + offset,
    on: (p, cb) => D.onValue(r(p), s => cb(s.val()), () => cb(null)),
    added: (p, cb) => D.onChildAdded(r(p), s => cb(s.key, s.val())),
    set: (p, v) => D.set(r(p), v),
    push: (p, v) => D.push(r(p), v),
    remove: p => D.remove(r(p)),
    get: async p => { try { return (await D.get(r(p))).val(); } catch { return null; } },
  };
}

// Demo mode: same device only, every browser tab is a different player.
function localBackend() {
  const K = 'quadrant.localdb';
  let uid = sessionStorage.getItem('quad.uid');
  if (!uid) { uid = 'u' + Math.random().toString(36).slice(2, 9); sessionStorage.setItem('quad.uid', uid); }
  const load = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
  const parts = p => p.split('/').filter(Boolean);
  const getAt = (o, p) => parts(p).reduce((a, k) => (a == null ? null : a[k]), o) ?? null;
  const setAt = (o, p, v) => {
    const ks = parts(p); let a = o;
    for (const k of ks.slice(0, -1)) { if (a[k] == null || typeof a[k] !== 'object') a[k] = {}; a = a[k]; }
    if (v == null) delete a[ks.at(-1)]; else a[ks.at(-1)] = JSON.parse(JSON.stringify(v));
  };
  const subs = new Set();
  const fire = () => { const d = load(); for (const s of [...subs]) s(d); };
  const write = f => { const d = load(); f(d); localStorage.setItem(K, JSON.stringify(d)); setTimeout(fire); };
  addEventListener('storage', e => { if (e.key === K) fire(); });
  let seq = 0;
  return {
    uid, mode: 'local', now: () => Date.now(),
    on(p, cb) { let last; const s = d => { const v = getAt(d, p), j = JSON.stringify(v); if (j !== last) { last = j; cb(v); } }; subs.add(s); setTimeout(() => s(load())); return () => subs.delete(s); },
    added(p, cb) { const seen = new Set(); const s = d => { const v = getAt(d, p) || {}; for (const k of Object.keys(v).sort()) if (!seen.has(k)) { seen.add(k); cb(k, v[k]); } }; subs.add(s); setTimeout(() => s(load())); return () => subs.delete(s); },
    async set(p, v) { write(d => setAt(d, p, v)); },
    async push(p, v) { const k = Date.now().toString(36).padStart(9, '0') + (seq++).toString(36).padStart(3, '0') + uid; write(d => setAt(d, p + '/' + k, v)); },
    async remove(p) { write(d => setAt(d, p, null)); },
    async get(p) { return getAt(load(), p); },
  };
}

/* ---------- state ---------- */
let B = null;          // backend
let me = null;         // my uid
let R = null;          // room id
let meta = null, G = null, roster = {}, K = null; // room data; K = secret key (host + spymasters)
let isHost = false, err = '', ready = false;
let unsubs = [], keyUnsub = null, hist = [];
const ui = { showKey: false, tap: false, pend: -1, n: 4 };

const P = sub => `rooms/${R}/${sub}`;
const players = () => Object.entries(roster || {});
const mine = () => roster?.[me] || null;
const found = t => G.cards.filter(c => c.r && c.o === t).length;
const totalOf = t => G.totals?.[t] ?? 0;
const tname = t => G?.names?.[t] ?? TEAMS[t]?.[0] ?? '';

/* ---------- routing ---------- */
function route() {
  ui.page = location.hash === '#new' ? 'themes' : null;
  const id = ui.page ? '' : location.hash.replace(/^#/, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (id === (R || '')) return render();
  for (const u of unsubs) try { u(); } catch { }
  unsubs = []; if (keyUnsub) { keyUnsub(); keyUnsub = null; }
  R = id || null; meta = null; G = null; roster = {}; K = null; isHost = false; err = ''; hist = []; ui.showKey = false; ui.tap = false; ui.pend = -1;
  if (R) openRoom();
  render();
}

function openRoom() {
  let gotMeta = false;
  const t = setTimeout(() => { if (!gotMeta) { err = 'Could not reach the game server. Check your connection and reload.'; render(); } }, 12000);
  unsubs.push(B.on(P('meta'), m => {
    gotMeta = true; clearTimeout(t);
    if (!m) { err = `Room ${R} does not exist. Check the code or create a new room.`; render(); return; }
    const first = !meta; meta = m; isHost = m.host === me;
    if (first) startRoom();
    render();
  }));
}

function startRoom() {
  unsubs.push(B.on(P('roster'), v => { roster = v || {}; syncKeySub(); render(); }));
  let started = false;
  unsubs.push(B.on(P('game'), v => {
    if (!v) return;
    try { G = JSON.parse(v); } catch { return; }
    ui.n = G.n;
    ui.pend = -1; // any update from the host answers the vote or guess we were waiting on
    if (isHost && !started) { started = true; hostBoot(); }
    render();
  }));
}

async function hostBoot() {
  const k = await B.get(P('key'));
  if (k) try { K = JSON.parse(k); } catch { }
  const q = [];
  let busy = false;
  const pump = async () => {
    if (busy) return; busy = true;
    while (q.length) { const [key, a] = q.shift(); try { await B.remove(P('actions/' + key)); if (a) await act(a, false); } catch (e) { console.error(e); } }
    busy = false;
  };
  unsubs.push(B.added(P('actions'), (key, a) => { q.push([key, a]); pump(); }));
}

function syncKeySub() {
  if (isHost) return;
  const spy = mine()?.role === 'spy';
  if (spy && !keyUnsub) keyUnsub = B.on(P('key'), v => { try { K = v ? JSON.parse(v) : null; } catch { K = null; } render(); });
  if (!spy && keyUnsub) { keyUnsub(); keyUnsub = null; K = null; }
}

/* ---------- host: game rules ---------- */
const saveG = () => B.set(P('game'), JSON.stringify(G));
const snap = () => { hist.push(JSON.stringify(G)); if (hist.length > 100) hist.shift(); };
const log = (t, m) => { G.log = [{ t, m }, ...(G.log || [])].slice(0, 60); };
const whoName = uid => uid === me ? 'The host' : (roster[uid]?.name || 'Someone');
const isDone = t => K && K.filter(o => o === t).length === found(t);

// Board settings of the current room (older rooms have none: use the defaults).
const dims = () => SIZES[G.size || 'large'][G.n];
const mixOf = () => (G.theme === 'general' ? 1 : G.mix ?? 0.5);
const themeNeed = () => Math.round(dims()[0] * mixOf());

// Timer: G.timer seconds per phase (0 = off). The spymaster gets that long for the clue, then the team
// gets it again for guessing. G.deadline is in server time; G.paused holds the ms left while paused.
const TIMERS = [[0, 'Off'], [60, '1 min'], [90, '1:30'], [120, '2 min'], [180, '3 min']];
const restartTimer = () => { G.paused = null; G.deadline = G.timer ? B.now() + G.timer * 1000 : null; };

function nextTurn() {
  G.clue = null; G.left = 0; G.votes = {};
  let t = G.turn;
  do { t = (t + 1) % G.n; } while (G.out.includes(t) && t !== G.turn);
  G.turn = t;
  restartTimer();
}

// The host's screen ends the phase when time runs out.
setInterval(() => {
  if (!isHost || !G || G.phase !== 'play' || !G.deadline || B.now() < G.deadline) return;
  snap();
  log(G.turn, G.clue ? `Time's up! ${tname(G.turn)}'s turn is over.` : `Time's up! ${tname(G.turn)}'s spymaster gave no clue.`);
  nextTurn();
  saveG();
}, 500);

function win(t, why) {
  G.phase = 'over'; G.win = t; G.key = K; G.clue = null; G.deadline = null; G.paused = null;
  log(t, `${tname(t)} win! ${why}`);
}

async function act(a, host) {
  if (!G) return;
  const p = roster[a.uid];
  switch (a.t) {
    case 'join': {
      const old = roster[a.uid];
      if (G.phase !== 'lobby' && old && old.team >= 0 && !host) return; // no switching mid-game
      let team = Number.isInteger(a.team) && a.team >= 0 && a.team < G.n ? a.team : -1;
      let role = team < 0 ? 'watch' : a.role === 'spy' ? 'spy' : 'op';
      if (role === 'spy' && players().some(([u, x]) => u !== a.uid && x.team === team && x.role === 'spy')) role = 'op';
      const name = String(a.name || '').trim().slice(0, 20) || 'Player';
      return B.set(P('roster/' + a.uid), { name, team, role });
    }
    case 'leave': return B.remove(P('roster/' + a.uid));
    case 'clue': {
      if (G.phase !== 'play' || G.clue) return;
      if (!host && !(p && p.role === 'spy' && p.team === G.turn)) return;
      const w = String(a.w || '').trim().slice(0, 24); if (!w) return;
      const n = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '∞'].includes(String(a.n)) ? String(a.n) : '1';
      snap();
      G.clue = { w, n }; G.left = n === '∞' || n === '0' ? 99 : +n + 1;
      restartTimer(); // fresh time for guessing
      log(G.turn, `${whoName(a.uid)} gave the clue ${w.toUpperCase()} · ${n}`);
      return saveG();
    }
    case 'guess': {
      if (G.phase !== 'play' || !G.clue) return;
      if (!host && !(p && p.role === 'op' && p.team === G.turn)) return;
      const i = +a.i, c = G.cards[i];
      if (!c || c.r || !K) return;
      snap();
      const o = K[i], t = G.turn, nm = tname(t), by = whoName(a.uid);
      c.r = 1; c.o = o;
      for (const u in G.votes || {}) G.votes[u] = [].concat(G.votes[u]).filter(x => x !== i); // other marks stay
      if (o === t) {
        log(t, `${by} found ${c.w}.`);
        if (isDone(t)) win(t, 'They found all their words.');
        else if (--G.left <= 0) { log(t, `${nm} used all their guesses.`); nextTurn(); }
      } else if (o === 'n') { log(t, `${by} picked ${c.w}: a bystander.`); nextTurn(); }
      else if (o === 'x') {
        G.out.push(t); log(t, `${by} picked ${c.w}: the trap word. ${nm} are out!`);
        const left = [...Array(G.n).keys()].filter(x => !G.out.includes(x));
        if (left.length === 1) win(left[0], 'Every other team hit the trap word.'); else nextTurn();
      } else {
        log(t, `${by} picked ${c.w}: a ${tname(o)} word.`);
        if (isDone(o) && !G.out.includes(o)) win(o, `${nm} revealed their last word.`); else nextTurn();
      }
      return saveG();
    }
    case 'vote': { // an operative marks or unmarks a card (any number of cards) to show teammates what they think
      if (G.phase !== 'play' || !G.clue) return;
      if (!(p && p.role === 'op' && p.team === G.turn)) return;
      const i = +a.i;
      if (!G.cards[i] || G.cards[i].r) return;
      G.votes = G.votes || {};
      const mine = [].concat(G.votes[a.uid] ?? []);
      G.votes[a.uid] = mine.includes(i) ? mine.filter(x => x !== i) : [...mine, i];
      return saveG();
    }
    case 'end': {
      if (G.phase !== 'play') return;
      if (!host && !(p && p.role === 'op' && p.team === G.turn && G.clue)) return;
      snap(); log(G.turn, `${whoName(a.uid)} ended ${tname(G.turn)}'s turn.`); nextTurn();
      return saveG();
    }
  }
}

// The host's word list for a theme: their own edits if any, otherwise the theme's words.
const wordsFor = id => store.get('quad.words.' + id) ?? themeById(id).words.join('\n');

async function createRoom(theme) {
  if (theme === 'random') { const pick = THEMES.filter(t => t.id !== 'general'); theme = pick[rand(pick.length)].id; }
  const id = newRoomId();
  R = null;
  await B.set(`rooms/${id}/meta`, { host: me, created: Date.now() });
  const g = { phase: 'lobby', n: 4, names: TEAMS.map(t => t[0]), theme: themeById(theme).id, size: 'large', mix: 0.5, log: [] };
  await B.set(`rooms/${id}/game`, JSON.stringify(g));
  location.hash = id;
}

async function startGame() {
  const list = parseWords($('words')?.value ?? wordsFor(G.theme));
  const n = G.n, [N, cols, base] = dims(), nT = themeNeed();
  if (list.length < nT) { $('serr').textContent = `The word list needs at least ${nT} words. It has ${list.length}.`; return; }
  const start = rand(n), o = [];
  for (let t = 0; t < n; t++) for (let k = 0; k < base + (t === start ? 1 : 0); k++) o.push(t);
  o.push('x'); while (o.length < N) o.push('n');
  shuffle(o);
  K = o;
  // Prefer words not used in earlier rounds on this computer; start over once too few are left.
  let used = new Set(); try { used = new Set(JSON.parse(store.get('quad.used') || '[]')); } catch { }
  // Theme words first, then general words to fill the board. No word twice on one board.
  const taken = new Set();
  const take = (src, k) => {
    let pool = src.filter(w => !taken.has(lc(w)) && !used.has(lc(w)));
    if (pool.length < k) pool = src.filter(w => !taken.has(lc(w))); // list used up: allow repeats from it
    const out = shuffle(pool.slice()).slice(0, k);
    out.forEach(w => taken.add(lc(w)));
    return out;
  };
  const words = shuffle([...take(list, nT), ...take(GENERAL, N - nT)]);
  words.forEach(w => used.add(lc(w)));
  store.set('quad.used', JSON.stringify([...used]));
  G = {
    ...G, phase: 'play', cols, start, turn: start, cards: words.map(w => ({ w, r: 0 })),
    totals: [...Array(n).keys()].map(t => o.filter(x => x === t).length),
    clue: null, left: 0, out: [], win: null, key: null, votes: {}, round: (G.round || 0) + 1, log: [],
  };
  restartTimer();
  log(start, `Round ${G.round} started. ${tname(start)} go first with ${base + 1} words.`);
  hist = []; ui.showKey = false; ui.tap = false;
  await B.set(P('key'), JSON.stringify(K));
  await saveG();
}

async function backToLobby() {
  G = { phase: 'lobby', n: G.n, names: G.names, theme: G.theme, size: G.size, mix: G.mix, timer: G.timer || 0, round: G.round || 0, log: [] };
  K = null; hist = [];
  await B.remove(P('key'));
  await saveG();
}

async function shuffleTeams() {
  const ps = shuffle(players().filter(([, x]) => x.team >= 0 || x.role === 'watch').map(([u]) => u));
  const out = {};
  ps.forEach((u, i) => { const team = i % G.n; out[u] = { name: roster[u].name, team, role: i < G.n ? 'spy' : 'op' }; });
  for (const [u, v] of Object.entries(out)) await B.set(P('roster/' + u), v);
}

async function setTeamCount(n) {
  G.n = n; ui.n = n;
  for (const [u, x] of players()) if (x.team >= n) await B.set(P('roster/' + u), { name: x.name, team: -1, role: 'watch' });
  await saveG();
}

/* ---------- player actions ---------- */
function send(a) {
  a.uid = me;
  if (isHost) return act(a, true);
  return B.push(P('actions'), a);
}

/* ---------- rendering ---------- */
function paint(html) {
  const app = $('app'), a = document.activeElement, id = a && a.id, vals = {};
  app.querySelectorAll('input[id],textarea[id]').forEach(e => { vals[e.id] = e.value; });
  let ss = null; try { ss = a?.selectionStart; } catch { }
  app.innerHTML = html;
  for (const k in vals) { const e = $(k); if (e && e.dataset.keep !== 'no') e.value = vals[k]; }
  if (id) { const e = $(id); if (e) { e.focus(); try { if (ss != null) e.setSelectionRange(ss, ss); } catch { } } }
}

function header() {
  const w = $('who');
  if (!R || !meta) { w.innerHTML = ''; return; }
  const p = mine();
  let badge = '';
  if (isHost) badge = `<span class="tag"><span class="dot"></span>Host screen</span>`;
  else if (p) badge = `<span class="tag" style="--k:${TC(p.team)}"><span class="dot"></span>${esc(p.name)} · ${p.team < 0 ? 'Watching' : `${esc(tname(p.team))} ${p.role === 'spy' ? 'spymaster' : 'operative'}`}</span>`;
  const th = G?.theme ? `<span class="tag">${esc(themeById(G.theme).name)}</span>` : '';
  w.innerHTML = `<span class="tag">Room ${esc(R)}</span>${th}${badge}`;
}

function render() {
  if (!ready) return;
  header();
  if (!R) return paint(ui.page === 'themes' ? themesView() : homeView());
  if (err) return paint(`<section class="msg"><h2>${esc(err)}</h2><p><a href="#">Back to the start page</a></p></section>`);
  if (!meta || !G) return paint(`<section class="msg"><p class="muted">Connecting to room ${esc(R)}…</p></section>`);
  if (G.phase === 'lobby' || (!isHost && !mine())) return paint(lobbyView());
  paint(gameView());
}

function homeView() {
  const demo = ['APPLE', 'RIVER', 'CROWN', 'PIANO', 'TOWER', 'GHOST', 'ISLAND', 'MAGNET'];
  const tint = [0, null, 1, 'n', null, 2, 3, null];
  return `<section class="home">
    <div>
      <h1>QUADRANT</h1>
      <p>A word-clue game for two to four teams. Put the board on the big screen, share the room link, and everyone picks a team and a role on their phone.</p>
      <div class="acts">
        <button class="pri" data-a="themes">Create a room</button>
        <form id="joinf"><input id="jcode" placeholder="Room code" maxlength="5" aria-label="Room code" autocomplete="off"><button>Join</button></form>
      </div>
    </div>
    <div class="mini" aria-hidden="true">${demo.map((w, i) => `<div${tint[i] != null ? ` style="--k:${colOf(tint[i])}"` : ''}>${w}</div>`).join('')}</div>
  </section>`;
}

function themesView() {
  const card = t => {
    const ex = shuffle(t.words.slice()).slice(0, 4).join(' · ');
    return `<button class="theme" data-theme="${t.id}"><span class="tname">${esc(t.name)}</span><span class="tex">${esc(ex)}</span><span class="tcount">${t.words.length} words · about ${Math.floor(t.words.length / (t.id === 'general' ? 48 : 24))} games without repeats</span></button>`;
  };
  return `<section class="wrap themes-page">
    <h2>Choose a theme</h2>
    <p class="muted">The theme sets the words on the board. You can switch theme or edit the words later in the lobby.</p>
    <div class="themes">
      <button class="theme rnd" data-theme="random"><span class="tname">Random theme</span><span class="tex">One of the ${THEMES.length - 1} themes, picked for you</span><span class="tcount">Revealed when the room opens</span></button>
      ${THEMES.map(card).join('')}
    </div>
    <p><a href="#">Back</a></p>
  </section>`;
}

function shareBox() {
  const url = location.origin + location.pathname + '#' + R;
  let qr = '';
  if (isHost && window.qrcode) { try { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); qr = `<div class="qr">${q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}</div>`; } catch { } }
  return `<div class="share">
    <div><div class="lab">Room code · Theme: ${esc(themeById(G.theme).name)}</div><div class="code">${esc(R)}</div><div class="link">${esc(url)}</div>
    <div class="row" style="margin-top:10px"><button data-a="copy">Copy link</button></div></div>${qr}</div>`;
}

function lobbyView() {
  const p = mine(), lobby = G.phase === 'lobby';
  const canPick = (role, t) => {
    if (isHost) return false;
    if (p && !lobby && p.team >= 0) return false;
    if (p && p.team === t && p.role === role) return false;
    if (role === 'spy') return !players().some(([u, x]) => u !== me && x.team === t && x.role === 'spy');
    return true;
  };
  const pl = ([u, x]) => `<div class="pl ${u === me ? 'me' : ''}"><span>${esc(x.name)}${u === me ? ' (you)' : ''}</span>${isHost ? `<button class="kick" data-kick="${esc(u)}" aria-label="Remove ${esc(x.name)}">×</button>` : ''}</div>`;
  const cols = [...Array(G.n).keys()].map(t => {
    const ps = players().filter(([, x]) => x.team === t), spy = ps.find(([, x]) => x.role === 'spy'), ops = ps.filter(([, x]) => x.role === 'op');
    return `<div class="tcol" style="--k:${TC(t)}"><h3>${esc(tname(t))}</h3>
      <div class="slot"><span class="lab">Spymaster</span>${spy ? pl(spy) : canPick('spy', t) ? `<button class="pick" data-team="${t}" data-role="spy">Be the spymaster</button>` : '<span class="empty">Nobody yet</span>'}</div>
      <div class="slot"><span class="lab">Operatives</span>${ops.map(pl).join('') || '<span class="empty">Nobody yet</span>'}${canPick('op', t) ? `<button class="pick" data-team="${t}" data-role="op">Join as operative</button>` : ''}</div></div>`;
  }).join('');
  const watchers = players().filter(([, x]) => x.team < 0);
  const watchCol = `<div class="tcol watch"><h3>Watching</h3><div class="slot">${watchers.map(pl).join('') || '<span class="empty">Nobody</span>'}${!isHost && !(p && p.team < 0) && (lobby || !p) ? `<button class="pick" data-team="-1" data-role="watch">Just watch</button>` : ''}</div></div>`;
  const nameBox = isHost ? '' : `<div class="namebox"><div><label for="pname">Your name</label><input id="pname" maxlength="20" autocomplete="off" value="${esc(p?.name || store.get('quad.name') || '')}"></div>
    <p class="muted" style="margin:0 0 10px">${p ? 'You can switch team or role until the game starts.' : 'Type your name, then pick a team and a role below.'}</p></div><p class="err" id="perr"></p>`;
  const settings = isHost ? hostSettings() : `<p class="waiting">${lobby ? 'Waiting for the host to start the game…' : 'A game is in progress. Join a team as an operative or just watch.'}</p>`;
  return `<section class="wrap">${shareBox()}${nameBox}<div class="teams">${cols}${watchCol}</div>${settings}</section>`;
}

function wordInfo(list, need) {
  let used = new Set(); try { used = new Set(JSON.parse(store.get('quad.used') || '[]')); } catch { }
  const fresh = list.filter(w => !used.has(w.toLowerCase())).length, games = Math.floor(fresh / need);
  if (list.length < need) return `${list.length} words · needs at least ${need}`;
  return `${list.length} words · ${fresh} not used yet · ${need} per game · enough for ${games} more game${games === 1 ? '' : 's'} without repeats`;
}

function hostSettings() {
  const words = wordsFor(G.theme), edited = store.get('quad.words.' + G.theme) != null;
  const list = parseWords(words), need = themeNeed(), [N, , base] = dims();
  const nPlayers = players().length, size = G.size || 'large', mix = mixOf();
  return `<div class="settings">
    <h3>Game settings</h3>
    <div class="row"><span class="lab">Teams</span><div class="seg">${[2, 3, 4].map(n => `<button data-n="${n}" aria-pressed="${G.n === n}">${n}</button>`).join('')}</div>
      <span class="muted">${nPlayers} player${nPlayers === 1 ? '' : 's'} joined</span></div>
    <div class="row"><span class="lab">Board size</span><div class="seg">${['normal', 'large'].map(s => `<button data-size="${s}" aria-pressed="${size === s}">${s === 'normal' ? 'Normal' : 'Large'} · ${SIZES[s][G.n][0]}</button>`).join('')}</div>
      <span class="muted">${N} words: ${base + 1} for the first team, ${base} for the others, ${N - (base * G.n + 1) - 1} bystanders, 1 trap</span></div>
    <div class="row"><span class="lab">Timer</span><div class="seg">${TIMERS.map(([s, l]) => `<button data-timer="${s}" aria-pressed="${(G.timer || 0) === s}">${l}</button>`).join('')}</div>
      <span class="muted">${G.timer ? `${TIMERS.find(x => x[0] === G.timer)[1]} for the spymaster's clue, then the same again for guessing` : 'No time limit'}</span></div>
    <div class="row"><span class="lab">Theme words</span><div class="seg">${MIXES.map(([v, l]) => `<button data-mix="${v}" aria-pressed="${mix === v}" ${G.theme === 'general' ? 'disabled' : ''}>${l}</button>`).join('')}</div>
      <span class="muted">${G.theme === 'general' ? 'All general words' : mix === 1 ? `Only theme words: closer together, harder to clue` : `${need} theme words + ${N - need} general words, so one clue doesn't fit every card`}</span></div>
    <div><span class="lab">Team names</span><div class="tnames">${[...Array(G.n).keys()].map(t => `<input id="tn${t}" style="--k:${TC(t)}" maxlength="16" value="${esc(tname(t))}" aria-label="Team ${t + 1} name">`).join('')}</div></div>
    <div class="row"><label for="theme">Theme</label><select id="theme">${THEMES.map(t => `<option value="${t.id}" ${t.id === themeById(G.theme).id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
      <button data-a="rndtheme" class="ghost">Random theme</button></div>
    <div><label for="words">Words for this theme: one per line or separated by commas. You can add, remove or paste your own.</label>
      <textarea id="words" data-keep="no" spellcheck="false">${esc(words)}</textarea>
      <div class="row" style="justify-content:space-between"><span class="muted" id="wcount">${wordInfo(list, need)}</span><span class="row">${edited ? '<button data-a="restore" class="ghost">Restore the original words</button>' : ''}<button data-a="resetused" class="ghost">Reset used words</button></span></div></div>
    <p class="err" id="serr"></p>
    <div class="row" style="justify-content:flex-end"><button data-a="shuffle">Shuffle players into teams</button><button class="pri" data-a="start">Start game</button></div>
  </div>`;
}

// Phones get at most 6 columns (more rows instead); each player's own screen, so positions needn't match the projector.
// Countdown text; a light ticker updates just that element so typing elsewhere isn't disturbed.
const msLeft = () => (G?.paused ? G.paused : G?.deadline ? Math.max(0, G.deadline - B.now()) : 0);
const timerText = () => { const s = Math.ceil(msLeft() / 1000); return `${G.paused ? 'Paused ' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
setInterval(() => {
  const el = $('tmr'); if (!el || !G) return;
  el.textContent = timerText();
  el.classList.toggle('low', !G.paused && msLeft() <= 10000);
  el.classList.toggle('paused', !!G.paused);
}, 250);

// Shrink long words so they fit on one line instead of breaking mid-word (longest word of a phrase counts).
const longClass = w => { const m = Math.max(...w.split(/[\s-]+/).map(x => x.length)); return m >= 12 ? 'xlong' : m >= 9 ? 'long' : ''; };
const mcols = (N, cols) => (cols <= 6 ? cols : N % 6 === 0 ? 6 : 5);

function gameView() {
  const p = mine(), over = G.phase === 'over';
  const seeKey = G.key ? G.key : ((isHost && ui.showKey) || p?.role === 'spy') ? K : null;
  const myOp = p && p.role === 'op' && p.team === G.turn;
  const canTap = !over && G.clue && (myOp || (isHost && ui.tap));
  // Votes of the team playing now: card index -> names. Shown to everyone so the class can follow the discussion.
  // Marks of the team playing now: card index -> names. Only for talking it over; they don't reveal anything.
  const votes = {}, myMarks = [].concat(G.votes?.[me] ?? []);
  for (const [u, is] of Object.entries(G.votes || {})) { const x = roster[u]; if (x && x.team === G.turn) for (const i of [].concat(is)) (votes[i] = votes[i] || []).push(x.name); }

  const chips = [...Array(G.n).keys()].map(t => {
    const left = totalOf(t) - found(t), out = G.out.includes(t);
    const spy = players().find(([, x]) => x.team === t && x.role === 'spy');
    const st = over ? (G.win === t ? 'Winner' : out ? 'Hit the trap' : `${left} left`) : out ? 'Out: hit the trap' : G.turn === t ? 'Playing now' : spy ? `Spymaster: ${esc(spy[1].name)}` : 'No spymaster';
    return `<div class="chip ${(!over && G.turn === t) || (over && G.win === t) ? 'on' : ''} ${out ? 'out' : ''}" style="--k:${TC(t)}"><span class="num" aria-label="${left} words left">${left}</span><div><span class="tn">${esc(tname(t))}</span><small>${st}</small></div></div>`;
  }).join('');

  let clue;
  const k = over ? TC(G.win) : TC(G.turn);
  if (over) clue = `<span class="w" style="color:var(--k)">${esc(tname(G.win))} win</span><span class="sp"></span>${isHost ? '<button class="pri" data-a="lobby">Next round</button>' : '<span class="muted">Waiting for the host to start the next round</span>'}`;
  else if (G.clue) clue = `<span class="t">${esc(tname(G.turn))}</span><span class="w">${esc(G.clue.w)} · ${esc(G.clue.n)}</span><span class="muted">${G.left > 50 ? 'Unlimited guesses' : `${G.left} guess${G.left === 1 ? '' : 'es'} left`}</span><span class="sp"></span>${myOp ? '<span class="muted">Tap to mark · double-tap or hold to pick</span>' : ''}${myOp || isHost ? '<button data-a="end">End turn</button>' : ''}`;
  else if ((p?.role === 'spy' && p.team === G.turn) || isHost) clue = `<span class="t">${isHost && !(p?.role === 'spy') ? esc(tname(G.turn)) + ' clue' : 'Your clue'}</span><input id="cw" maxlength="24" placeholder="One word" aria-label="Clue word" autocomplete="off" autocapitalize="characters"><select id="cn" aria-label="Number of words">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '∞'].map(x => `<option>${x}</option>`).join('')}</select><button class="pri" data-a="clue">Give clue</button>`;
  else clue = `<span class="t">${esc(tname(G.turn))}</span><span class="muted">Waiting for the spymaster to give a clue…</span>`;

  const cards = G.cards.map((c, i) => {
    const o = c.r ? c.o : seeKey ? seeKey[i] : undefined;
    const v = !c.r && !over ? votes[i] : null;
    const cls = ['cd', c.r ? 'rev' : o !== undefined ? 'hint' : '', o === 'n' ? 'n' : o === 'x' ? 'x' : '', canTap && !c.r ? 'can' : '', ui.pend === i ? 'pend' : '', v ? 'voted' : '', myMarks.includes(i) && !c.r ? 'mine' : '', longClass(c.w)].join(' ');
    const label = o === 'n' ? 'Bystander' : o === 'x' ? 'Trap' : o !== undefined ? tname(o) : '';
    const tags = v ? `<span class="tags">${v.map(nm => `<span><b>${esc(nm.length > 9 ? nm.slice(0, 8) + '…' : nm)}</b><i>${esc(nm.slice(0, 1).toUpperCase())}</i></span>`).join('')}</span>` : '';
    return `<button class="${cls}" data-i="${i}" style="--v:${TC(G.turn)}${o !== undefined ? `;--k:${colOf(o)}` : ''}" ${canTap && !c.r ? '' : 'tabindex="-1"'} aria-label="${esc(c.w)}${label ? ', ' + esc(label) : ''}${v ? ', votes: ' + esc(v.join(', ')) : ''}">${tags}<span class="wd">${esc(c.w)}</span>${c.r ? `<small>${esc(label)}</small>` : ''}</button>`;
  }).join('');

  const rost = [...Array(G.n).keys()].map(t => {
    const ps = players().filter(([, x]) => x.team === t);
    const spy = ps.find(([, x]) => x.role === 'spy'), ops = ps.filter(([, x]) => x.role === 'op');
    return `<div style="--k:${TC(t)}"><b>${esc(tname(t))}</b><br>Spymaster: ${spy ? esc(spy[1].name) : '—'}<br><span class="muted">${ops.map(([, x]) => esc(x.name)).join(', ') || 'No operatives'}</span></div>`;
  }).join('');

  const host = isHost ? `<div class="box ctl"><h3>Host controls</h3>
    <button data-a="showkey" aria-pressed="${ui.showKey}">${ui.showKey ? 'Hide' : 'Show'} the key on this screen</button>
    <button data-a="tap" aria-pressed="${ui.tap}">${ui.tap ? 'Tapping cards: on' : 'Let me tap cards here'}</button>
    ${G.timer && G.phase === 'play' ? `<div class="row"><button data-a="pause">${G.paused ? 'Resume timer' : 'Pause timer'}</button><button data-a="addtime">+30 seconds</button></div>` : ''}
    <div class="row"><button data-a="undo" ${hist.length ? '' : 'disabled'}>Undo</button><button data-a="lobby">Back to lobby</button></div>
    <button data-a="copy">Copy room link</button></div>` : '';

  return `<section class="game">
    <div>
      <div class="score">${chips}</div>
      <div class="clue" style="--k:${k}">${G.phase === 'play' && (G.deadline || G.paused) ? `<span id="tmr" class="tmr">${timerText()}</span>` : ''}${clue}</div>
      <div class="board" style="--cols:${G.cols};--rows:${G.cards.length / G.cols};--mcols:${mcols(G.cards.length, G.cols)}">${cards}</div>
    </div>
    <aside class="side">${host}
      <div class="box"><h3>Teams</h3><div class="rost">${rost}</div></div>
      <div class="box"><h3>Game log</h3><ul class="log">${(G.log || []).map(l => `<li style="--k:${TC(l.t)}">${esc(l.m)}</li>`).join('')}</ul></div>
    </aside>
  </section>`;
}

/* ---------- events ---------- */
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const a = b.dataset.a;
  if (a === 'themes') { location.hash = 'new'; return; }
  if (b.dataset.theme) { document.querySelectorAll('.theme').forEach(x => { x.disabled = true; }); try { await createRoom(b.dataset.theme); } catch (x) { err = 'Could not create a room. ' + (x?.message || ''); R = 'X'; render(); } return; }
  if (a === 'copy') { const url = location.origin + location.pathname + '#' + R; try { await navigator.clipboard.writeText(url); b.textContent = 'Copied'; } catch { b.textContent = url; } setTimeout(render, 1500); return; }
  if (b.dataset.team !== undefined) {
    const name = ($('pname')?.value || '').trim();
    if (!name) { $('perr').textContent = 'Type your name first.'; $('pname').focus(); return; }
    store.set('quad.name', name);
    return send({ t: 'join', name, team: +b.dataset.team, role: b.dataset.role });
  }
  if (b.dataset.kick) return B.remove(P('roster/' + b.dataset.kick));
  if (b.dataset.n) return setTeamCount(+b.dataset.n);
  if (isHost && G?.phase === 'lobby' && b.dataset.size) { G.size = b.dataset.size; return saveG(); }
  if (isHost && G?.phase === 'lobby' && b.dataset.timer) { G.timer = +b.dataset.timer; return saveG(); }
  if (isHost && G?.phase === 'lobby' && b.dataset.mix) { G.mix = +b.dataset.mix; return saveG(); }
  if (b.dataset.i !== undefined && b.classList.contains('can')) {
    const i = +b.dataset.i; ui.pend = i; render();
    // Host with tapping on reveals directly; operatives' single tap marks (double-tap / hold picks, see below).
    if (pressFired) { pressFired = false; return; }
    const now = Date.now(), dbl = lastTap.i === i && now - lastTap.t < 400;
    lastTap = { i, t: dbl ? 0 : now };
    if (dbl) return send({ t: 'guess', i }); // the first tap's mark goes away when the card is revealed
    return send({ t: isHost && ui.tap ? 'guess' : 'vote', i });
  }
  if (a === 'clue') { const w = $('cw').value.trim(); if (!w) { $('cw').focus(); return; } return send({ t: 'clue', w, n: $('cn').value }); }
  if (a === 'end') return send({ t: 'end' });
  if (!isHost) return;
  if (a === 'start') return startGame();
  if (a === 'shuffle') return shuffleTeams();
  if (a === 'restore') { try { localStorage.removeItem('quad.words.' + G.theme); } catch { } return render(); }
  if (a === 'rndtheme') { const pick = THEMES.filter(t => t.id !== 'general' && t.id !== G.theme); G.theme = pick[rand(pick.length)].id; return saveG(); }
  if (a === 'resetused') { store.set('quad.used', '[]'); return render(); }
  if (a === 'lobby') return backToLobby();
  if (a === 'undo' && hist.length) { const paused = G.paused; G = JSON.parse(hist.pop()); if (G.phase === 'play') { restartTimer(); if (paused) { G.paused = G.deadline - B.now(); G.deadline = null; } } return saveG(); }
  if (a === 'pause' && G.phase === 'play' && G.timer) {
    if (G.paused) { G.deadline = B.now() + G.paused; G.paused = null; } else if (G.deadline) { G.paused = Math.max(1000, G.deadline - B.now()); G.deadline = null; }
    return saveG();
  }
  if (a === 'addtime' && G.phase === 'play' && G.timer) { if (G.paused) G.paused += 30000; else if (G.deadline) G.deadline += 30000; return saveG(); }
  if (a === 'showkey') { ui.showKey = !ui.showKey; return render(); }
  if (a === 'tap') { ui.tap = !ui.tap; return render(); }
});

// Picking a card: double-tap (above) or press and hold for half a second.
let lastTap = { i: -1, t: 0 }, pressFired = false, pressTimer = null;
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.cd.can'); if (!b) return;
  const i = +b.dataset.i;
  pressTimer = setTimeout(() => { pressFired = true; ui.pend = i; render(); send({ t: 'guess', i }); }, 550);
});
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) document.addEventListener(ev, () => clearTimeout(pressTimer), true);
document.addEventListener('contextmenu', e => { if (e.target.closest('.cd.can')) e.preventDefault(); });

document.addEventListener('input', e => {
  if (e.target.id === 'words') { store.set('quad.words.' + G.theme, e.target.value); const w = $('wcount'); if (w) w.textContent = wordInfo(parseWords(e.target.value), themeNeed()); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'theme' && isHost && G.phase === 'lobby') { G.theme = themeById(e.target.value).id; saveG(); return; }
  const m = /^tn(\d)$/.exec(e.target.id);
  if (m && isHost && G.phase === 'lobby') { G.names[+m[1]] = e.target.value.trim().slice(0, 16) || TEAMS[+m[1]][0]; saveG(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'cw') { e.preventDefault(); document.querySelector('[data-a=clue]')?.click(); } });
document.addEventListener('submit', e => {
  if (e.target.id !== 'joinf') return;
  e.preventDefault();
  const c = $('jcode').value.trim().toUpperCase(); if (c) location.hash = c;
});

/* ---------- boot ---------- */
(async () => {
  // ?demo in the address forces demo mode (handy for trying things out with several tabs).
  const live = firebaseConfig && firebaseConfig.apiKey && !/PASTE/i.test(firebaseConfig.apiKey) && !/[?&]demo\b/.test(location.search);
  try {
    B = live ? await firebaseBackend(firebaseConfig) : localBackend();
  } catch (x) {
    $('app').innerHTML = `<section class="msg"><h2>Could not connect to Firebase</h2><p class="muted">${esc(x?.message || x)}</p><p class="muted">Check firebase-config.js and that Anonymous sign-in is turned on. See README.md.</p></section>`;
    return;
  }
  me = B.uid;
  if (B.mode === 'local') $('banner').textContent = 'Demo mode: rooms only work between tabs in this browser. Add your Firebase settings to firebase-config.js to play with the class.';
  ready = true;
  addEventListener('hashchange', route);
  route();
})();
