/* 친해지기 활동 코너 — 공통 부품
   · 파이어베이스 연결 (사회 프로젝트 vibe-ba579 · jinjinga 칸, 1월에 '기타 게임' 프로젝트로 옮길 예정)
   · 방 번호: 한 번 나온 번호는 어느 컴퓨터에서도 다시 나오지 않아요 (jinjinga/_used 에 영원히 기록)
   · 교사 첫 화면: 학생 주소 · 방 번호 · QR 코드 + 최근 방 3개 '다시 열기'
   · 학생 입장: 방 번호 + 내 번호 (이름은 받지 않아요) */
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBm3ivwvaxwKzlFgITgYzfUlGZNV488mC8",
  authDomain: "vibe-ba579.firebaseapp.com",
  databaseURL: "https://vibe-ba579-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "vibe-ba579",
  storageBucket: "vibe-ba579.firebasestorage.app",
  messagingSenderId: "875537548934",
  appId: "1:875537548934:web:02849083e528b4261fb307"
};
let db = null;
try { firebase.initializeApp(FIREBASE_CONFIG); db = firebase.database(); } catch (e) { console.log(e); }
const ROOT = 'jinjinga';
const IS_TEACHER = location.hash.replace('#', '').toLowerCase() === 'teacher';
const TS = () => firebase.database.ServerValue.TIMESTAMP;

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sortNums = a => a.slice().sort((x, y) => (+x) - (+y));
function toast(m) { let t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); } t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2000); }
function store(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
function sstore(k, v) { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) {} }
function sload(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
/* 같은 씨앗이면 늘 같은 순서로 섞기 (학생마다 다른 빙고판) */
function seededShuffle(a, seedStr) {
  let h = 2166136261; for (const ch of String(seedStr)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const rnd = () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a;
}
const gameRef = (game, code) => db.ref(`${ROOT}/${game}/${code}`);
const studentURL = () => location.origin + location.pathname;

/* ── 방 번호: 영원히 한 번만 ── */
async function createRoom(game, meta) {
  for (let t = 0; t < 40; t++) {
    const code = String(1000 + Math.floor(Math.random() * 9000));
    // 예전 진진가 방(jinjinga/번호)도 피함
    const legacy = await db.ref(`${ROOT}/${code}`).get();
    if (legacy.exists()) continue;
    const res = await db.ref(`${ROOT}/_used/${code}`).transaction(cur => cur ? undefined : { g: game, t: Date.now() }, null, false);
    if (!res.committed) continue;
    await gameRef(game, code).set({ meta: Object.assign({ created: Date.now() }, meta) });
    return code;
  }
  throw new Error('no-code');
}

/* ── 최근 방 3개 (이 컴퓨터) ── */
const RKEY = game => `corner_recent_${game}`;
function recentRooms(game) { return (load(RKEY(game)) || []).filter(r => r && /^\d{4}$/.test(r.c)).slice(0, 3); }
function addRecent(game, code) {
  const list = recentRooms(game).filter(r => r.c !== code);
  list.unshift({ c: code, t: Date.now() });
  store(RKEY(game), list.slice(0, 3)); // 4개째부터 오래된 것을 지움
}
function dropRecent(game, code) { store(RKEY(game), recentRooms(game).filter(r => r.c !== code)); }
const fmtTime = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/* ── 교사 첫 화면 머리: 주소 · 방 번호 · QR · 새 방 · 다시 열기 ──
   opts = { game, title, emoji, sub, meta: () => 처음 meta, onRoom: (code) => {...}, busy: () => 진행 중이면 true } */
function teacherShell(opts) {
  const el = $('thead');
  let cur = null;
  function draw(code) {
    const rec = recentRooms(opts.game);
    const qrText = code ? `${studentURL()}?r=${code}` : studentURL();
    el.innerHTML = `
      <div><div class="ttl">${opts.emoji} ${esc(opts.title)}<small>${esc(opts.sub || '')}</small></div>
        <div class="url" style="margin-top:8px">학생 주소 <b>${esc(studentURL())}</b></div></div>
      <div class="codebox"><div class="muted">방 번호</div><div class="code" id="tCode">${code || '····'}</div></div>
      <div class="qr" id="tQr"></div>
      <div class="tools">
        <button class="btn sm" id="tNew">✨ 새 방 만들기</button>
        <span class="lab">다시 열기</span>
        ${rec.length ? rec.map(r => `<button class="btn sm ghost tRe" data-c="${r.c}" ${r.c === code ? 'disabled' : ''}>🔁 ${r.c} <span class="muted" style="font-size:13px">${fmtTime(r.t)}</span></button>`).join('') : '<span class="muted" style="font-size:14px">아직 없어요</span>'}
        <a class="back" href="index.html#teacher" style="margin-left:auto">◀ 친해지기 활동</a>
      </div>`;
    try { if (window.QRCode) new QRCode($('tQr'), { text: qrText, width: 110, height: 110, correctLevel: QRCode.CorrectLevel.M }); else $('tQr').classList.add('hidden'); } catch (e) { $('tQr').classList.add('hidden'); }
    $('tNew').onclick = () => { if (opts.busy && opts.busy() && !confirm('지금 게임을 하고 있어요. 새 방을 만들까요?')) return; makeNew(); };
    el.querySelectorAll('.tRe').forEach(b => b.onclick = () => reopen(b.dataset.c));
  }
  async function makeNew() {
    draw(null);
    try { const code = await createRoom(opts.game, opts.meta()); open(code); }
    catch (e) { console.log(e); $('tCode').textContent = '!!'; toast('방을 만들지 못했어요. 인터넷 연결을 확인해 주세요.'); }
  }
  async function reopen(code) {
    try {
      const s = await gameRef(opts.game, code).child('meta').get();
      if (!s.exists()) { dropRecent(opts.game, code); toast(`${code}번 방은 이제 없어요.`); draw(cur); return; }
      open(code);
    } catch (e) { toast('연결에 실패했어요.'); }
  }
  function open(code) { cur = code; sstore(`${opts.game}_room`, code); addRecent(opts.game, code); draw(code); opts.onRoom(code); }
  // 같은 탭에서 새로 고침하면 하던 방으로, 아니면 바로 새 방
  const saved = sload(`${opts.game}_room`);
  if (saved && db) gameRef(opts.game, saved).child('meta').get().then(s => s.exists() ? open(saved) : makeNew()).catch(makeNew);
  else if (db) makeNew();
  else { draw(null); toast('파이어베이스에 연결하지 못했어요.'); }
  return { newRoom: makeNew };
}

/* ── 학생 입장 ──
   opts = { game, title, emoji, sub, onJoin: (code, num) => {...} } */
function studentJoin(opts, auto = true) {
  const app = $('app');
  const key = `${opts.game}_student`;
  const saved = load(key);
  const qRoom = (new URLSearchParams(location.search).get('r') || '').trim();
  const start = () => {
    app.innerHTML = `
    <div class="wrap">
      <p style="margin:0"><a class="back" href="index.html">◀ 친해지기 활동</a></p>
      <div class="logo">${opts.emoji} ${esc(opts.title)}</div>
      <p class="sub">${esc(opts.sub || '')}</p>
      <div class="card">
        <label class="f">방 번호 (선생님 화면의 4자리)</label>
        <input id="iRoom" type="tel" inputmode="numeric" maxlength="4" placeholder="예: 3721" value="${esc(/^\d{4}$/.test(qRoom) ? qRoom : (saved?.room || ''))}">
        <label class="f">내 번호</label>
        <input id="iNum" type="tel" inputmode="numeric" maxlength="3" placeholder="예: 7" value="${esc(saved?.num || '')}">
        <div class="err" id="jErr"></div>
        <button class="btn big" id="bJoin">들어가기 🚪</button>
      </div>
    </div>`;
    const go = async () => {
      const r = $('iRoom').value.trim();
      const n = String(parseInt($('iNum').value.trim(), 10) || '');
      const e = $('jErr');
      if (!/^\d{4}$/.test(r)) return e.textContent = '방 번호 4자리를 확인해 주세요.';
      if (!/^\d{1,3}$/.test(n) || n === '0') return e.textContent = '내 번호를 숫자로 적어 주세요.';
      if (!db) return e.textContent = '인터넷 연결을 확인해 주세요.';
      e.textContent = '확인하는 중…';
      try { const s = await gameRef(opts.game, r).child('meta').get(); if (!s.exists()) return e.textContent = '그런 방이 없어요. 방 번호를 다시 확인해 주세요.'; }
      catch (er) { return e.textContent = '연결에 실패했어요. 잠시 뒤 다시 해 주세요.'; }
      store(key, { room: r, num: n });
      opts.onJoin(r, n);
    };
    $('bJoin').onclick = go;
    $('iNum').onkeydown = ev => { if (ev.key === 'Enter') go(); };
    if (/^\d{4}$/.test(qRoom) && !saved?.num) $('iNum').focus();
  };
  // 같은 방에 다시 들어올 때는 바로 이어서 (QR로 다른 방에 들어오면 새로 입력)
  if (auto && saved && saved.room && saved.num && db && (!qRoom || qRoom === saved.room)) {
    gameRef(opts.game, saved.room).child('meta').get().then(s => s.exists() ? opts.onJoin(saved.room, saved.num) : start()).catch(start);
  } else start();
  return { leave: () => { store(key, null); history.replaceState(null, '', location.pathname); studentJoin(opts, false); } };
}

window.addEventListener('hashchange', () => location.reload());
