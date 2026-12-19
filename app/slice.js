// 칼질 한판: the game page. Fruit and vegetables are tossed up; the blade is the index fingertip
// (camera) or a drag (mouse / touch). A fast stroke through an item cuts it along the stroke.
// Three misses — an item that falls uncut, or a stroke through a rock — end the game.
import { t } from './t.js';
import { SliceScene, KINDS, GRAVITY } from './slice-scene.js';
import { createShell } from './shell.js';
import { ACTIVE_REGION } from './hand.js';
import { isMuted, setMuted } from './sound.js';
import { createFx } from './fx.js';

const $ = (sel) => document.querySelector(sel);
const BEST_KEY = 'slice-best';
const LIVES = 3;
const HAND_LOST_MS = 1000;
const TRAIL_MS = 160;
const COMBO_MS = 260; // cuts this close together in one stroke make a combo
const NAMES = {
  apple: '사과', orange: '오렌지', lemon: '레몬', pear: '배', watermelon: '수박', coconut: '코코넛', pineapple: '파인애플',
  banana: '바나나', strawberry: '딸기', tomato: '토마토', avocado: '아보카도', eggplant: '가지', carrot: '당근', corn: '옥수수',
  cabbage: '양배추', broccoli: '브로콜리', onion: '양파', paprika: '파프리카', pumpkin: '호박', radish: '무', mushroom: '버섯', beet: '비트',
};
const ALL = Object.keys(KINDS);

const scene = new SliceScene($('#stage'));
const shell = createShell({ scene, gameId: 'slice' });
const { bigSay, flash } = createFx(scene);

const game = {
  playing: false, paused: false, pauseWhy: '', mode: 'mouse', ready: false,
  score: 0, lives: LIVES, cuts: 0, bestCombo: 0, time: 0, nextSpawn: 1, combo: { n: 0, at: 0 },
  trail: [], dragging: false, handSeen: 0, tip: null,
};

// ---------- sound: short synthesized swishes and squelches ----------

let ac = null;
function audio() {
  if (!ac) { try { ac = new AudioContext(); } catch { return null; } }
  if (ac.state === 'suspended') ac.resume();
  return isMuted() ? null : ac;
}
function noise(dur, { freq = 1200, q = 1, vol = 0.3, type = 'bandpass', sweep = 1 } = {}) {
  const a = audio();
  if (!a) return;
  const n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, a.currentTime); f.frequency.exponentialRampToValueAtTime(freq * sweep, a.currentTime + dur);
  const g = a.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}
function tone(freq, dur, vol = 0.15, type = 'triangle') {
  const a = audio();
  if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + dur);
  o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + dur);
}
const sfx = {
  swish: () => noise(0.12, { freq: 900, sweep: 3, q: 0.8, vol: 0.12 }),
  cut: () => { noise(0.18, { freq: 2600, sweep: 0.4, q: 1.2, vol: 0.35 }); noise(0.25, { freq: 400, type: 'lowpass', vol: 0.25 }); },
  clank: () => { tone(880, 0.3, 0.2, 'square'); tone(1320, 0.25, 0.12, 'square'); },
  miss: () => tone(160, 0.35, 0.2, 'sawtooth'),
  combo: (n) => [0, 1, 2].forEach((i) => setTimeout(() => tone(660 * 1.26 ** (i + n * 0.2), 0.18, 0.12), i * 70)),
};

// ---------- the blade ----------

function bladeTo(x, y, speedMin) {
  const now = performance.now();
  const prev = game.trail[game.trail.length - 1];
  game.trail.push({ x, y, t: now });
  if (!prev || !game.playing || game.paused) return;
  const dt = Math.max(1, now - prev.t) / 1000;
  const speed = Math.hypot(x - prev.x, y - prev.y) / dt / innerHeight; // screen heights per second
  if (speed < speedMin) return;
  if (speed > 1.6 && now - (game.lastSwish || 0) > 180) { game.lastSwish = now; sfx.swish(); }
  for (const v of [...scene.views]) {
    if (v.piece || v.item.knocked) continue;
    const c = scene.screenCircle(v);
    if (segDist(c, prev, { x, y }) > c.r * 0.9) continue;
    if (v.item.kind === 'rock') { scene.knock(v, prev, { x, y }); sfx.clank(); lose(t('돌을 베었습니다')); continue; }
    scene.cut(v, prev, { x, y });
    sfx.cut();
    hit(now);
  }
}

function segDist(c, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
  const k = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / l2));
  return Math.hypot(c.x - (a.x + dx * k), c.y - (a.y + dy * k));
}

function hit(now) {
  game.cuts++;
  game.score++;
  const cb = game.combo;
  cb.n = now - cb.at < COMBO_MS ? cb.n + 1 : 1;
  cb.at = now;
  clearTimeout(cb.timer);
  cb.timer = setTimeout(() => {
    if (cb.n >= 3) {
      game.score += cb.n;
      game.bestCombo = Math.max(game.bestCombo, cb.n);
      bigSay(t`${cb.n} 콤보 +${cb.n}`);
      sfx.combo(cb.n);
      scene.flare(0.35);
    }
    cb.n = 0;
    hud();
  }, COMBO_MS);
  hud();
}

function lose(why) {
  if (!game.playing) return;
  game.lives--;
  flash(true);
  scene.shake = Math.max(scene.shake, 0.3);
  shell.toast(why, 1200);
  hud();
  if (game.lives <= 0) end();
}

// mouse / touch: the drag is the blade
shell.attach({
  modalOpen: () => shell.introOpen() || !$('#s-end').hidden || !$('#s-pause').hidden,
  dragging: () => game.dragging,
  startDrag(x, y, handFrame) {
    if (handFrame || !game.playing || game.paused) return false; // a pinch over the HUD may press its buttons
    game.mode = 'mouse';
    game.dragging = true;
    game.trail = [{ x, y, t: performance.now() }];
    return true;
  },
  moveDrag(x, y) { if (game.dragging) bladeTo(x, y, 0.45); },
  endDrag() { game.dragging = false; },
  cancelDrag() { game.dragging = false; },
  updateHover() {},
  onHandPose,
  refresh() {},
});

// camera: the index fingertip, straight from the landmarks (the shell's cursor is smoothed for
// pointing and lags a fast stroke)
function onHandPose(frame) {
  const lm = frame.landmarks;
  if (!lm) return;
  game.mode = 'hand';
  game.handSeen = performance.now();
  const { x0, x1, y0, y1 } = ACTIVE_REGION;
  const x = ((1 - lm[8].x - x0) / (x1 - x0)) * innerWidth, y = ((lm[8].y - y0) / (y1 - y0)) * innerHeight;
  const p = game.tip ? { x: game.tip.x + (x - game.tip.x) * 0.7, y: game.tip.y + (y - game.tip.y) * 0.7 } : { x, y };
  game.tip = p;
  if (game.paused && game.pauseWhy === 'hand') setPaused(false);
  bladeTo(p.x, p.y, 0.8);
}

// ---------- the trail, drawn on a 2D canvas over the 3D view ----------

const tc = $('#s-trail'), tx = tc.getContext('2d');
function drawTrail() {
  const dpr = Math.min(devicePixelRatio, 2);
  if (tc.width !== innerWidth * dpr) { tc.width = innerWidth * dpr; tc.height = innerHeight * dpr; }
  tx.setTransform(dpr, 0, 0, dpr, 0, 0);
  tx.clearRect(0, 0, innerWidth, innerHeight);
  const now = performance.now();
  game.trail = game.trail.filter((p) => now - p.t < TRAIL_MS);
  const pts = game.trail;
  if (game.mode === 'hand' && game.tip && now - game.handSeen < 300) {
    tx.fillStyle = 'rgba(255,240,200,0.9)';
    tx.beginPath(); tx.arc(game.tip.x, game.tip.y, 6, 0, Math.PI * 2); tx.fill();
  }
  if (pts.length < 2) return;
  tx.lineCap = 'round';
  for (let i = 1; i < pts.length; i++) {
    const k = i / pts.length;
    tx.strokeStyle = `rgba(255,236,190,${0.25 + k * 0.7})`;
    tx.shadowColor = 'rgba(255,220,150,0.9)'; tx.shadowBlur = 14;
    tx.lineWidth = 2 + k * 9;
    tx.beginPath(); tx.moveTo(pts[i - 1].x, pts[i - 1].y); tx.lineTo(pts[i].x, pts[i].y); tx.stroke();
  }
  tx.shadowBlur = 0;
}

// ---------- spawning ----------

// Difficulty rises over two and a half minutes, eased so the first minute stays gentle:
// one item at a time, long gaps, no rocks; then more per toss, shorter gaps, salvos and rocks.
const RAMP_S = 150;
function level() { return Math.min(1, game.time / RAMP_S) ** 1.4; } // 0 → 1

function toss() {
  const L = level();
  const salvo = L > 0.2 && Math.random() < (L - 0.2) * 0.3;
  const most = 1 + Math.floor(L * 4); // 1 at the start, up to 5
  const count = salvo ? 3 + Math.floor(Math.random() * (1 + L * 3)) : 1 + Math.floor(Math.random() * most);
  const rocks = game.time > 25 && Math.random() < 0.06 + L * 0.2 ? 1 : 0;
  const hw = scene.halfW, hh = scene.halfH;
  for (let i = 0; i < count + rocks; i++) {
    const kind = i < count ? ALL[Math.floor(Math.random() * ALL.length)] : 'rock';
    const r = kind === 'rock' ? 0.75 : KINDS[kind].r;
    const x = (Math.random() * 1.6 - 0.8) * hw * 0.85;
    const y = -hh - r - 0.5;
    const apex = hh * (0.1 + Math.random() * 0.7);
    const vy = Math.sqrt(2 * GRAVITY * (apex - y));
    const tUp = vy / GRAVITY;
    const vx = ((Math.random() * 1.2 - 0.6) * hw * 0.7 - x * 0.6) / tUp;
    setTimeout(() => { if (game.playing) scene.spawn({ kind, r, x, y, vx, vy }); }, salvo ? i * 140 : i * 90);
  }
  game.nextSpawn = (salvo ? 3 : 2.4) - L * 1.5 + Math.random() * 0.4; // 2.4 s → 0.9 s between tosses
  const stage = Math.floor(game.time / 30) + 1;
  if (stage > (game.stage || 1)) { game.stage = stage; shell.toast(t`${stage}단계 — 조금 더 빨라집니다`, 1600); }
}

scene.onFrame = (dt) => {
  drawTrail();
  if (!game.playing || game.paused) return;
  if (game.mode === 'hand' && shell.cameraOn() && performance.now() - game.handSeen > HAND_LOST_MS) { setPaused(true, 'hand'); return; }
  game.time += dt;
  game.nextSpawn -= dt;
  if (game.nextSpawn <= 0) toss();
  // an uncut item that falls back below the screen is a miss
  for (const v of [...scene.views]) {
    if (v.piece || v.item.vy > 0 || v.mesh.position.y > -scene.halfH - v.item.r - 0.6) continue;
    scene.remove(v);
    if (v.item.kind !== 'rock' && !v.item.knocked) { sfx.miss(); lose(t`놓쳤습니다 — ${t(NAMES[v.item.kind])}`); }
  }
};

// ---------- flow ----------

function newGame() {
  scene.reset();
  scene.frozen = false;
  Object.assign(game, { stage: 1, playing: true, paused: false, score: 0, lives: LIVES, cuts: 0, bestCombo: 0, time: 0, nextSpawn: 0.6, trail: [] });
  $('#s-end').hidden = true;
  $('#s-pause').hidden = true;
  hud();
}

function setPaused(on, why = '') {
  if (!game.playing) return;
  game.paused = on;
  scene.frozen = on;
  game.pauseWhy = on ? why : '';
  $('#s-pause').hidden = !on;
  $('#s-pause-why').textContent = why === 'hand' ? t('손이 보이지 않습니다 — 손을 보이면 계속합니다') : t('P를 누르거나 계속하기를 누르세요');
}

// ---------- top 10, kept on this device ----------

const TOP_KEY = 'slice-top10', NAME_KEY = 'slice-name';
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } },
};
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function drawTop(mark = -1) {
  const top = store.get(TOP_KEY, []);
  $('#s-top').innerHTML = top.length
    ? top.map((r, i) => `<li class="${i === mark ? 'me' : ''}"><b>${i + 1}</b><span>${esc(r.name)}</span><em>${r.score}</em><small>${r.date}</small></li>`).join('')
    : `<li class="empty">${t('아직 기록이 없습니다')}</li>`;
}

function end() {
  game.playing = false;
  const top = store.get(TOP_KEY, []);
  const best = top[0]?.score ?? 0;
  const ranks = game.score > 0 && (top.length < 10 || game.score > top[top.length - 1].score);
  setTimeout(() => {
    $('#s-end-score').textContent = game.score;
    $('#s-end-cuts').textContent = game.cuts;
    $('#s-end-combo').textContent = game.bestCombo || '—';
    $('#s-end-best').textContent = game.score > best ? t('최고 기록!') : t`최고 기록 ${best}`;
    $('#s-entry').hidden = !ranks;
    if (ranks) { const n = $('#s-name'); n.value = store.get(NAME_KEY, ''); setTimeout(() => n.focus(), 50); }
    drawTop();
    $('#s-end').hidden = false;
  }, 900);
}

$('#s-entry').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#s-name').value.trim().slice(0, 12) || t('이름 없음');
  store.set(NAME_KEY, name);
  const d = new Date();
  const row = { name, score: game.score, date: `${d.getMonth() + 1}/${d.getDate()}` };
  const top = store.get(TOP_KEY, []);
  top.push(row);
  top.sort((a, b) => b.score - a.score);
  const mine = top.indexOf(row);
  store.set(TOP_KEY, top.slice(0, 10));
  $('#s-entry').hidden = true;
  drawTop(mine);
  hud();
});

function hud() {
  $('#s-score').textContent = game.score;
  $('#s-lives').innerHTML = Array.from({ length: LIVES }, (_, i) => `<i class="${i < game.lives ? 'on' : ''}"></i>`).join('');
  const best = store.get(TOP_KEY, [])[0]?.score ?? Number(store.get(BEST_KEY, 0));
  $('#s-best').textContent = Math.max(best, game.score);
}

addEventListener('keydown', (e) => {
  if (e.target.closest?.('input')) return;
  if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { if (game.playing) setPaused(!game.paused, 'key'); }
});
$('#s-resume').addEventListener('click', () => setPaused(false));
$('#b-pause').addEventListener('click', () => setPaused(!game.paused, 'key'));
$('#s-again').addEventListener('click', () => newGame());

const soundBtn = $('#b-sound');
const showSound = () => { soundBtn.textContent = isMuted() ? t('소리 꺼짐') : t('소리 켜짐'); soundBtn.classList.toggle('off', isMuted()); };
soundBtn.addEventListener('click', () => { setMuted(!isMuted()); showSound(); });
showSound();

const loading = scene.load(ALL).then(() => { game.ready = true; });
for (const id of ['#btn-start-cam', '#btn-start-mouse']) {
  $(id).addEventListener('click', async () => {
    audio();
    game.mode = id === '#btn-start-cam' ? 'hand' : 'mouse';
    await loading;
    if (game.mode === 'mouse') { setTimeout(newGame, 300); return; }
    const t0 = performance.now();
    const wait = setInterval(() => {
      if (shell.cameraOn()) { clearInterval(wait); newGame(); }
      else if (performance.now() - t0 > 20000) { clearInterval(wait); game.mode = 'mouse'; newGame(); }
    }, 200);
  });
}
hud();

// Debug / test handle
window.__slice = { game, scene, bladeTo, newGame, hand: shell.injectHandFrame };
