// 송송 썰기: the game page. A mission is a time limit and a list of vegetables, each with a cut
// style (깍둑·채·송송·반달) that fixes how many chops each vegetable takes and how many pieces one
// chop makes. The knife follows the hand's height (or the pointer's); every chop cuts one piece
// and the left hand pushes the next piece's worth under the blade. After the last chop the
// knuckles come up to the blade: one second with the knife up brings the next vegetable, one
// more chop cuts the finger. The goal: as many pieces as possible in the time.
import { t } from './t.js';
import { ChopScene, VEG, KNIFE_X, KNIFE_TOP } from './chop-scene.js';
import { createShell } from './shell.js';
import { ACTIVE_REGION } from './hand.js';
import { isMuted, setMuted } from './sound.js';
import { createFx } from './fx.js';

const $ = (sel) => document.querySelector(sel);
const STARS_KEY = 'chop-stars';
const HOLD_S = 1;
const HAND_LOST_MS = 1000;
const NAMES = { carrot: '당근', celery: '셀러리', eggplant: '가지', banana: '바나나', sausage: '소시지', baguette: '바게트', leek: '대파' };

// Cut styles: thickness of each chop, and how the vegetable is split lengthwise beforehand.
// count: chops per vegetable before the knuckles reach the blade.
const STYLES = {
  dice: { name: '깍둑썰기', mm: 15, count: 5, rows: 2, layers: 2 },
  julienne: { name: '채썰기', mm: 3, count: 20, rows: 4, layers: 1 },
  round: { name: '송송썰기', mm: 4, count: 15, rows: 1, layers: 1 },
  halfmoon: { name: '반달썰기', mm: 6, count: 10, rows: 2, layers: 1 },
};
const STEP_S = 0.12; // how long the hand takes to push the next piece's worth under the blade
const TOUCH_CM = 0.1; // the knuckles' distance from the blade as the last piece comes in: they guide the blade

// Each mission: a time limit and the vegetables in turn (repeating). Later ones mix styles.
const MISSIONS = [
  { time: 40, seq: [['carrot', 'dice']] },
  { time: 40, seq: [['leek', 'round']] },
  { time: 40, seq: [['carrot', 'julienne']] },
  { time: 45, seq: [['eggplant', 'halfmoon']] },
  { time: 50, seq: [['carrot', 'dice'], ['celery', 'julienne']] },
  { time: 50, seq: [['leek', 'round'], ['eggplant', 'halfmoon']] },
  { time: 55, seq: [['baguette', 'dice'], ['carrot', 'julienne'], ['banana', 'round']] },
  { time: 60, seq: [['eggplant', 'dice'], ['leek', 'julienne'], ['carrot', 'halfmoon'], ['sausage', 'round']] },
].map((m) => {
  // what a steady cook would manage: a chop every 0.6 s, one second to stop, one to swap
  let t = 0, pieces = 0, i = 0;
  while (t < m.time) {
    const st = STYLES[m.seq[i++ % m.seq.length][1]];
    for (let c = 0; c < st.count && t < m.time; c++) { t += 0.6; pieces += st.rows * st.layers; }
    t += 3;
  }
  const goal = Math.round(pieces * 0.6);
  return { ...m, goal, stars: [goal, Math.round(goal * 1.35), Math.round(goal * 1.7)] };
});

const scene = new ChopScene($('#stage'));
// a chopping hand is fast and often blurred or edge-on: find it again more readily than the puzzles do
const shell = createShell({ scene, gameId: 'chop', tracking: { detect: 0.4, presence: 0.3, tracking: 0.3 } });
const { bigSay, flash } = createFx(scene);

const game = {
  state: 'idle', // idle | play | done
  paused: false, mode: 'mouse', mi: 0, m: null,
  left: 0, count: 0, chops: 0, good: 0, vi: 0, style: null, armed: true, hold: 0, handSeen: 0, aim: KNIFE_TOP,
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

// A chopping hand only moves a little, so the knife's full travel is mapped onto however far the
// hand has actually moved up and down in the last couple of seconds (at least MIN_SPAN of the
// tracking area): a small, comfortable chop lifts and drops the whole blade.
const MIN_SPAN = 0.1, SPAN_MS = 2500;
const recent = [];
function handAim(yf) {
  const now = performance.now();
  recent.push({ t: now, y: yf });
  while (recent.length && now - recent[0].t > SPAN_MS) recent.shift();
  let lo = -Infinity, hi = Infinity;
  for (const r of recent) { lo = Math.max(lo, r.y); hi = Math.min(hi, r.y); }
  if (lo - hi < MIN_SPAN) { const mid = (lo + hi) / 2; lo = mid + MIN_SPAN / 2; hi = mid - MIN_SPAN / 2; }
  // a little headroom at both ends, so the extremes are reached without straining
  const k = Math.max(0, Math.min(1, (lo - yf) / (lo - hi) * 1.25 - 0.12));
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
    handAim((lm[9].y - y0) / (y1 - y0)); // the middle knuckle: steadier than a fingertip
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
  const st = game.style;
  const edge = scene.knifeH, top = scene.vegTop;

  // blade clear of the vegetable: the hand pushes one piece's worth under it, then waits
  if (edge > top + 0.15) {
    const limit = KNIFE_X - 0.08 - scene.knuckleX(); // never past the knuckles touching the blade
    const want = game.feedTo - scene.feed.position.x;
    scene.feed.position.x += Math.max(0, Math.min(want, limit, (st.mm / 10 / STEP_S) * dt));
    if (edge > top + 0.6) game.armed = true;
  }
  // blade down through it: a chop
  if (game.armed && edge < top * 0.5) {
    game.armed = false;
    if (game.done >= st.count) return fail(t('손가락을 베었습니다!'), true); // nothing left in front of the knuckles
    const { cm } = scene.cut();
    if (cm > 0) chopped(st.rows * st.layers); // a narrow tip may not reach every stick, but the count is the style's
  }
  // the knuckles at the blade: this vegetable is done; hold the knife up to take the next
  const atEnd = game.done >= st.count;
  if (atEnd && edge > top + 0.6) {
    game.hold += dt;
    $('#c-hold').hidden = false;
    $('#c-hold i').style.width = `${Math.min(100, (game.hold / HOLD_S) * 100)}%`;
    if (game.hold >= HOLD_S) nextVeg();
  } else if (game.hold || !$('#c-hold').hidden) { game.hold = 0; $('#c-hold').hidden = true; }

  game.left -= dt;
  hud();
  if (game.left <= 0) finish();
};

function chopped(n) {
  const st = game.style;
  game.count += n;
  game.chops++;
  game.done++;
  // the hand pushes the next piece's worth in as the knife lifts (none after the last one)
  if (game.done < st.count) game.feedTo += st.mm / 10;
  thunk(true);
  vegLine();
  if (game.done === st.count) tone(880, 0.12);
  if (game.count >= game.m.goal && game.count - n < game.m.goal) { tone(990, 0.15); shell.toast(t('목표 달성! 남은 시간 동안 더 썰면 별이 늘어납니다'), 1800); }
}

function vegLine() {
  const st = game.style;
  $('#c-goal').textContent = t`${t(NAMES[game.veg])} ${t(st.name)} · ${game.done} / ${st.count}`;
}

/** The next vegetable of the mission's list (it repeats). */
function nextVeg() {
  const m = game.m;
  const [veg, style] = m.seq[game.vi % m.seq.length];
  game.vi++;
  game.style = STYLES[style];
  game.hold = 0;
  game.armed = false;
  $('#c-hold').hidden = true;
  scene.clearPile();
  const st = game.style, step = st.mm / 10;
  // the knuckles sit so that the last piece's push brings them right up to the blade
  scene.setup(veg, st.count * step + TOUCH_CM, step, st.rows, st.layers);
  scene.guide.visible = false;
  game.veg = veg;
  game.done = 0;
  game.feedTo = scene.feed.position.x + 0.3 + step; // the end starts 0.3 short of the blade; then the first piece's worth
  vegLine();
  bigSay(t`${t(NAMES[veg])} ${t(game.style.name)}`);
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
const label = (m) => m.seq.map(([veg, style]) => `${t(NAMES[veg])} ${t(STYLES[style].name)}`).join(' → ');

function drawMissions() {
  const all = stars();
  $('#c-missions').innerHTML = MISSIONS.map((m, i) => {
    const s = all[i] || 0, open = unlocked(i);
    return `<button class="mission${open ? '' : ' locked'}" data-i="${i}" ${open ? '' : 'disabled'}>
      <b>${i + 1}</b><span>${label(m)}</span><em>${'★'.repeat(s)}${'☆'.repeat(3 - s)}</em></button>`;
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
  Object.assign(game, { state: 'play', paused: false, left: m.time, vi: 0, count: 0, chops: 0, good: 0 });
  $('#modal-start').hidden = true;
  $('#c-end').hidden = true;
  $('#c-mission').textContent = t`미션 ${i + 1}`;
  $('#c-tol').textContent = t`목표 ${m.goal}개 · 별 ${m.stars[1]} / ${m.stars[2]}`;
  nextVeg();
  hud();
}

function finish() {
  if (game.state !== 'play') return;
  const m = game.m;
  game.left = 0;
  hud();
  if (game.count < m.goal) return fail(t`시간 종료 — ${game.count}개, 목표 ${m.goal}개`);
  const s = game.count >= m.stars[2] ? 3 : game.count >= m.stars[1] ? 2 : 1;
  saveStar(game.mi, s);
  game.state = 'done';
  [0, 1, 2].forEach((k) => tone(660 * 1.26 ** k, 0.2, 0.12, 'triangle', k * 0.09));
  scene.flare(0.4);
  result(true, t`${game.count}개 썰었습니다 (목표 ${m.goal}개)`, s);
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
    $('#c-end-cuts').textContent = game.chops ? t`칼질 ${game.chops}번` : '';
    const next = game.mi + 1 < MISSIONS.length && unlocked(game.mi + 1);
    $('#c-next').style.display = ok && next ? '' : 'none';
    $('#c-end').hidden = false;
    drawMissions();
  }, ok ? 500 : 900);
}

function hud() {
  $('#c-time').textContent = Math.max(0, Math.ceil(game.left));
  $('#c-time').classList.toggle('warn', game.left < 6);
  $('#c-count').textContent = `${game.count ?? 0} / ${game.m?.goal ?? 0}`;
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
  scene.setup('carrot', 10, 1.5, 2, 2);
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
