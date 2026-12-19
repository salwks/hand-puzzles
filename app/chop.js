// 송송 썰기: the game page. Each mission names a vegetable, a thickness, a number of slices and a
// time limit. The knife follows the hand's height (or the pointer's): lift it and the left hand
// feeds the vegetable under the blade, bring it down and what sticks out is cut off. After the
// last slice, stop: two seconds with the knife up clears the mission. Cutting at the knuckles fails.
import { t } from './t.js';
import { ChopScene, VEG, KNIFE_X, KNIFE_TOP } from './chop-scene.js';
import { createShell } from './shell.js';
import { ACTIVE_REGION } from './hand.js';
import { isMuted, setMuted } from './sound.js';
import { createFx } from './fx.js';

const $ = (sel) => document.querySelector(sel);
const STARS_KEY = 'chop-stars';
const HOLD_S = 2;
const HAND_LOST_MS = 1000;
const NAMES = { carrot: '당근', celery: '셀러리', eggplant: '가지', banana: '바나나', sausage: '소시지', baguette: '바게트', leek: '대파' };

// thickness in mm, slices, tolerance (± fraction), share of slices that must be within it,
// whether the green guide line shows. Feed speed and time limit follow from these.
const MISSIONS = [
  { veg: 'carrot', mm: 10, n: 5, tol: 0.3, need: 0.7, guide: true },
  { veg: 'sausage', mm: 8, n: 6, tol: 0.3, need: 0.7, guide: true },
  { veg: 'eggplant', mm: 8, n: 7, tol: 0.28, need: 0.75, guide: true },
  { veg: 'banana', mm: 6, n: 8, tol: 0.26, need: 0.75, guide: true },
  { veg: 'baguette', mm: 15, n: 6, tol: 0.24, need: 0.8, guide: false },
  { veg: 'celery', mm: 5, n: 10, tol: 0.22, need: 0.8, guide: true },
  { veg: 'leek', mm: 4, n: 12, tol: 0.2, need: 0.85, guide: true },
  { veg: 'carrot', mm: 4, n: 12, tol: 0.2, need: 0.85, guide: false },
  { veg: 'celery', mm: 3, n: 14, tol: 0.17, need: 0.9, guide: false },
  { veg: 'leek', mm: 2, n: 16, tol: 0.15, need: 0.9, guide: false },
].map((m) => {
  const feed = (m.mm / 10) * 1.6; // cm per second: the target is reached 0.6 s after lifting the knife
  return { ...m, feed, time: Math.ceil(m.n * (m.mm / 10 / feed + 1.1) + 6) };
});

const scene = new ChopScene($('#stage'));
const shell = createShell({ scene, gameId: 'chop' });
const { bigSay, flash } = createFx(scene);

const game = {
  state: 'idle', // idle | play | done
  paused: false, mode: 'mouse', mi: 0, m: null,
  left: 0, slices: [], armed: true, hold: 0, handSeen: 0, aim: KNIFE_TOP,
};

// ---------- sound ----------

let ac = null;
function audio() {
  if (!ac) { try { ac = new AudioContext(); } catch { return null; } }
  if (ac.state === 'suspended') ac.resume();
  return isMuted() ? null : ac;
}
function thunk(ok) {
  const a = audio();
  if (!a) return;
  const n = Math.floor(a.sampleRate * 0.09), buf = a.createBuffer(1, n, a.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = ok ? 1800 : 900;
  const g = a.createGain(); g.gain.value = 0.6;
  src.connect(f).connect(g).connect(a.destination); src.start();
}
function tone(freq, dur, vol = 0.14, type = 'triangle', delay = 0) {
  const a = audio();
  if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), at = a.currentTime + delay;
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + dur);
  o.connect(g).connect(a.destination); o.start(at); o.stop(at + dur);
}

// ---------- input: the knife's height ----------

/** Screen y (0 top … 1 bottom) → knife height: the lower three quarters of the screen span it. */
function aimFrom(yf) {
  const k = Math.max(0, Math.min(1, (0.8 - yf) / 0.5));
  game.aim = k * scene.knifeTop;
}

addEventListener('pointermove', (e) => {
  if (game.mode !== 'mouse') return;
  aimFrom(e.clientY / innerHeight);
});
addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, a, input, .modal, #cam, header')) return;
  game.mode = 'mouse';
  aimFrom(e.clientY / innerHeight);
});

shell.attach({
  modalOpen: () => shell.introOpen() || !$('#c-end').hidden || !$('#c-pause').hidden || !$('#modal-start').hidden,
  dragging: () => false,
  startDrag: () => false,
  moveDrag() {}, endDrag() {}, cancelDrag() {}, updateHover() {},
  onHandPose(frame) {
    const lm = frame.landmarks;
    if (!lm) return;
    game.mode = 'hand';
    game.handSeen = performance.now();
    const { y0, y1 } = ACTIVE_REGION;
    aimFrom((lm[9].y - y0) / (y1 - y0)); // the middle knuckle: steadier than a fingertip
    if (game.paused && game.pauseWhy === 'hand') setPaused(false);
  },
  refresh() {},
});

// ---------- the loop ----------

scene.onFrame = (dt) => {
  // the knife follows the aim quickly, but not instantly, so a chop reads as a motion
  scene.knifeH += (game.aim - scene.knifeH) * Math.min(1, dt * 18);
  if (game.state !== 'play' || game.paused) return;
  if (game.mode === 'hand' && shell.cameraOn() && performance.now() - game.handSeen > HAND_LOST_MS) { setPaused(true, 'hand'); return; }
  const m = game.m;
  const edge = scene.knifeH, top = scene.vegTop;

  // blade clear of the vegetable: the hand feeds it in, until the knuckles touch the blade
  if (edge > top + 0.15) {
    const room = KNIFE_X - 0.08 - scene.knuckleX();
    scene.feed.position.x += Math.min(m.feed * dt, Math.max(0, room));
    if (room <= 0.001 && game.slices.length < m.n) return fail(t('조각 수를 채우기 전에 야채가 다 됐습니다 — 조금 더 얇게'));
    if (edge > top + 0.6) game.armed = true;
  }
  // blade down through it: a cut
  if (game.armed && edge < top * 0.5) {
    game.armed = false;
    if (scene.knuckleX() > KNIFE_X - 0.35) return fail(t('손가락을 베었습니다!'), true);
    const cm = scene.cut();
    if (cm > 0) sliced(cm * 10);
  }
  // after the last slice, holding the knife up clears the mission
  if (game.slices.length >= m.n && edge > top + 0.6) {
    game.hold += dt;
    $('#c-hold').hidden = false;
    $('#c-hold i').style.width = `${Math.min(100, (game.hold / HOLD_S) * 100)}%`;
    if (game.hold >= HOLD_S) return finish();
  } else if (game.hold) { game.hold = 0; $('#c-hold').hidden = true; }

  game.left -= dt;
  hud();
  if (game.left <= 0) fail(t('시간이 다 됐습니다'));
};

function sliced(mm) {
  const m = game.m;
  const err = Math.abs(mm - m.mm) / m.mm;
  const ok = err <= m.tol;
  game.slices.push({ mm, ok });
  thunk(ok);
  const chip = document.createElement('span');
  chip.className = ok ? 'ok' : 'bad';
  chip.textContent = mm.toFixed(1);
  $('#c-cuts').append(chip);
  if (game.slices.length === m.n) { tone(880, 0.15); shell.toast(t('다 썰었습니다 — 칼을 들고 2초 멈추세요'), 1800); }
}

// ---------- missions ----------

function stars() { try { return JSON.parse(localStorage.getItem(STARS_KEY)) || []; } catch { return []; } }
function saveStar(i, s) {
  const all = stars();
  if ((all[i] || 0) >= s) return;
  all[i] = s;
  try { localStorage.setItem(STARS_KEY, JSON.stringify(all)); } catch { /* storage blocked */ }
}
const unlocked = (i) => i === 0 || (stars()[i - 1] || 0) > 0;

function drawMissions() {
  const all = stars();
  $('#c-missions').innerHTML = MISSIONS.map((m, i) => {
    const s = all[i] || 0, open = unlocked(i);
    return `<button class="mission${open ? '' : ' locked'}" data-i="${i}" ${open ? '' : 'disabled'}>
      <b>${i + 1}</b><span>${t(NAMES[m.veg])} ${m.mm}mm × ${m.n}</span><em>${'★'.repeat(s)}${'☆'.repeat(3 - s)}</em></button>`;
  }).join('');
}
$('#c-missions').addEventListener('click', (e) => {
  const b = e.target.closest('.mission');
  if (!b || b.disabled) return;
  begin(Number(b.dataset.i));
});

function begin(i) {
  audio();
  const m = MISSIONS[i];
  game.mi = i; game.m = m;
  scene.resetHand();
  // the knuckles sit just behind the last slice's worth of vegetable, plus a margin to stop in
  scene.setup(m.veg, (m.n * m.mm) / 10 + 0.9 + 0.3, m.mm / 10, m.guide);
  Object.assign(game, { state: 'play', paused: false, left: m.time, slices: [], armed: false, hold: 0 });
  $('#c-cuts').innerHTML = '';
  $('#c-hold').hidden = true;
  $('#modal-start').hidden = true;
  $('#c-end').hidden = true;
  $('#c-mission').textContent = t`미션 ${i + 1}`;
  $('#c-goal').textContent = t`${t(NAMES[m.veg])} ${m.mm}mm × ${m.n}조각`;
  $('#c-tol').textContent = t`허용 ±${Math.round(m.tol * 100)}% · ${Math.round(m.need * 100)}% 이상`;
  bigSay(t`${t(NAMES[m.veg])} ${m.mm}mm`);
  hud();
}

function finish() {
  const m = game.m, cut = game.slices;
  const good = cut.filter((s) => s.ok).length / cut.length;
  if (good < m.need) return fail(t`정확한 조각이 ${Math.round(good * 100)}% — ${Math.round(m.need * 100)}%가 필요합니다`);
  const avg = cut.reduce((a, s) => a + Math.abs(s.mm - m.mm) / m.mm, 0) / cut.length;
  const s = avg <= m.tol / 3 ? 3 : avg <= m.tol * 0.6 ? 2 : 1;
  saveStar(game.mi, s);
  game.state = 'done';
  [0, 1, 2].forEach((k) => tone(660 * 1.26 ** k, 0.2, 0.12, 'triangle', k * 0.09));
  scene.flare(0.4);
  result(true, t`평균 오차 ${(avg * m.mm).toFixed(1)}mm`, s);
}

function fail(why, finger = false) {
  if (game.state !== 'play') return;
  game.state = 'done';
  if (finger) { scene.cutFinger(); tone(140, 0.5, 0.25, 'sawtooth'); } else tone(220, 0.4, 0.18, 'sawtooth');
  flash(true);
  result(false, why, 0);
}

function result(ok, line, s) {
  $('#c-hold').hidden = true;
  setTimeout(() => {
    $('#c-end-over').textContent = ok ? 'CLEAR' : 'FAILED';
    $('#c-end-title').textContent = ok ? t('통과') : t('실패');
    $('#c-end-stars').textContent = ok ? '★'.repeat(s) + '☆'.repeat(3 - s) : '';
    $('#c-end-line').textContent = line;
    const cut = game.slices;
    $('#c-end-cuts').textContent = cut.length ? t`${cut.length}조각 중 ${cut.filter((x) => x.ok).length}개가 허용 범위` : '';
    const next = game.mi + 1 < MISSIONS.length && unlocked(game.mi + 1);
    $('#c-next').style.display = ok && next ? '' : 'none';
    $('#c-end').hidden = false;
    drawMissions();
  }, ok ? 500 : 900);
}

function hud() {
  $('#c-time').textContent = Math.max(0, Math.ceil(game.left));
  $('#c-time').classList.toggle('warn', game.left < 6);
  $('#c-count').textContent = `${game.slices.length} / ${game.m?.n ?? 0}`;
}

function setPaused(on, why = '') {
  if (game.state !== 'play') return;
  game.paused = on;
  game.pauseWhy = on ? why : '';
  $('#c-pause').hidden = !on;
  $('#c-pause-why').textContent = why === 'hand' ? t('손이 보이지 않습니다 — 손을 보이면 계속합니다') : t('P를 누르거나 계속하기를 누르세요');
}

addEventListener('keydown', (e) => {
  if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') setPaused(!game.paused, 'key');
});
$('#c-resume').addEventListener('click', () => setPaused(false));
$('#b-pause').addEventListener('click', () => setPaused(!game.paused, 'key'));
$('#c-again').addEventListener('click', () => begin(game.mi));
$('#c-next').addEventListener('click', () => begin(game.mi + 1));
$('#c-list').addEventListener('click', () => { $('#c-end').hidden = true; drawMissions(); $('#modal-start').hidden = false; game.state = 'idle'; });

const soundBtn = $('#b-sound');
const showSound = () => { soundBtn.textContent = isMuted() ? t('소리 꺼짐') : t('소리 켜짐'); soundBtn.classList.toggle('off', isMuted()); };
soundBtn.addEventListener('click', () => { setMuted(!isMuted()); showSound(); });
showSound();

const loading = scene.load(Object.keys(VEG)).then(() => {
  scene.setup('carrot', 6, 1, false);
  $('#c-missions').classList.remove('loading');
});
drawMissions();
$('#c-missions').classList.add('loading');
for (const id of ['#btn-start-cam', '#btn-start-mouse']) {
  $(id).addEventListener('click', async () => {
    game.mode = id === '#btn-start-cam' ? 'hand' : 'mouse';
    await loading;
    // the first unlocked mission without three stars
    const all = stars();
    let i = 0;
    while (i + 1 < MISSIONS.length && unlocked(i + 1) && (all[i] || 0) >= 3) i++;
    if (game.mode === 'mouse') { begin(i); return; }
    const t0 = performance.now();
    const wait = setInterval(() => {
      if (shell.cameraOn()) { clearInterval(wait); begin(i); }
      else if (performance.now() - t0 > 20000) { clearInterval(wait); game.mode = 'mouse'; begin(i); }
    }, 200);
  });
}

// Debug / test handle
window.__chop = { game, scene, begin, MISSIONS, aim: (h) => { game.aim = h; } };
