// 칼질 한판: the 3D view. Fruit and vegetables (Kenney Food Kit, CC0) are tossed up in front of a
// wooden board; a cut splits the real model along the blade's plane — every triangle is clipped
// against the plane, and the cut outline is filled with the flesh colour — and the two halves fly
// apart. Juice splashes on the board and drips away.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Stage } from './stage.js';

export const GRAVITY = 8;
export const CAM_Z = 16;
const BOARD_Z = -6;

// kind → size (world radius) and flesh colour of the cut face
export const KINDS = {
  apple: { r: 0.8, flesh: 0xf3e6b3 }, orange: { r: 0.8, flesh: 0xffa53a }, lemon: { r: 0.7, flesh: 0xfff07a },
  pear: { r: 0.8, flesh: 0xf4efc4 }, watermelon: { r: 1.15, flesh: 0xff4b5c }, coconut: { r: 0.85, flesh: 0xfbfbf4 },
  pineapple: { r: 1.05, flesh: 0xffe066 }, banana: { r: 0.85, flesh: 0xfff4c2 }, strawberry: { r: 0.6, flesh: 0xff5a6a },
  tomato: { r: 0.75, flesh: 0xff6b5a }, avocado: { r: 0.75, flesh: 0xd8ef8a }, eggplant: { r: 0.9, flesh: 0xf1ecd0 },
  carrot: { r: 0.9, flesh: 0xff8c2a }, corn: { r: 0.9, flesh: 0xffe27a }, cabbage: { r: 0.95, flesh: 0xe4f5b5 },
  broccoli: { r: 0.85, flesh: 0xb9e07a }, onion: { r: 0.75, flesh: 0xf8f1e4 }, paprika: { r: 0.8, flesh: 0xff7060 },
  pumpkin: { r: 1.05, flesh: 0xffa040 }, radish: { r: 0.65, flesh: 0xffffff }, mushroom: { r: 0.7, flesh: 0xf6ead6 },
  beet: { r: 0.75, flesh: 0xb3204a },
};

// ---------- the slicer ----------

const EPS = 1e-6;

/**
 * Splits a non-indexed geometry (position, normal, uv) by a plane, in the geometry's own space.
 * Returns [front, back]: front lies where plane.distanceToPoint > 0. Each piece has two groups:
 * 0 = the original surface, 1 = the cap that closes the cut. A side with nothing on it is null.
 */
export function sliceGeometry(geo, plane) {
  const P = geo.attributes.position.array, N = geo.attributes.normal.array, U = geo.attributes.uv?.array;
  // which material each triangle uses (a piece cut again keeps its earlier cut faces as caps)
  const capFrom = geo.groups.find((g) => g.materialIndex === 1)?.start ?? Infinity;
  const mk = () => ({ p: [], n: [], u: [] });
  const out = [[mk(), mk()], [mk(), mk()]]; // [side][material]
  const segs = [];
  const vert = (i) => ({ p: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n: [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], u: U ? [U[i * 2], U[i * 2 + 1]] : [0, 0] });
  const lerp = (a, b, k) => ({ p: a.p.map((v, j) => v + (b.p[j] - v) * k), n: a.n.map((v, j) => v + (b.n[j] - v) * k), u: a.u.map((v, j) => v + (b.u[j] - v) * k) });
  const dist = (v) => plane.normal.x * v.p[0] + plane.normal.y * v.p[1] + plane.normal.z * v.p[2] + plane.constant;
  const push = (o, poly) => {
    for (let i = 1; i + 1 < poly.length; i++) for (const v of [poly[0], poly[i], poly[i + 1]]) { o.p.push(...v.p); o.n.push(...v.n); o.u.push(...v.u); }
  };
  for (let t = 0; t < P.length / 9; t++) {
    const m = t * 3 >= capFrom ? 1 : 0;
    const tri = [vert(t * 3), vert(t * 3 + 1), vert(t * 3 + 2)];
    const d = tri.map(dist);
    if (d.every((x) => x >= -EPS)) { push(out[0][m], tri); continue; }
    if (d.every((x) => x <= EPS)) { push(out[1][m], tri); continue; }
    // Sutherland–Hodgman against each half-space; the crossing points make one cap segment
    const front = [], back = [], cut = [];
    for (let i = 0; i < 3; i++) {
      const a = tri[i], b = tri[(i + 1) % 3], da = d[i], db = d[(i + 1) % 3];
      if (da >= 0) front.push(a); else back.push(a);
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) {
        const x = lerp(a, b, da / (da - db));
        front.push(x); back.push(x); cut.push(x.p);
      }
    }
    push(out[0][m], front);
    push(out[1][m], back);
    if (cut.length === 2) segs.push(cut);
  }
  const caps = capTriangles(segs, plane);
  return out.map(([skin, cap], side) => {
    if (!skin.p.length && !cap.p.length) return null;
    const n = plane.normal.clone().multiplyScalar(side === 0 ? -1 : 1); // the cap faces the other piece
    for (const [a, b, c] of caps) {
      const ab = new THREE.Vector3().subVectors(b, a), ac = new THREE.Vector3().subVectors(c, a);
      const flip = ab.cross(ac).dot(n) < 0;
      for (const v of flip ? [a, c, b] : [a, b, c]) { cap.p.push(v.x, v.y, v.z); cap.n.push(n.x, n.y, n.z); cap.u.push(0, 0); }
    }
    const g = new THREE.BufferGeometry();
    const count = skin.p.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute([...skin.p, ...cap.p], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([...skin.n, ...cap.n], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([...skin.u, ...cap.u], 2));
    g.addGroup(0, count, 0);
    if (cap.p.length) g.addGroup(count, cap.p.length / 3, 1);
    return g;
  });
}

/** Joins the cut segments into closed outlines and triangulates each one in the plane. */
function capTriangles(segs, plane) {
  const key = (p) => p.map((v) => Math.round(v * 1e4)).join(',');
  const pts = new Map(), adj = new Map();
  for (const [a, b] of segs) {
    const ka = key(a), kb = key(b);
    if (ka === kb) continue;
    pts.set(ka, a); pts.set(kb, b);
    (adj.get(ka) ?? adj.set(ka, []).get(ka)).push(kb);
    (adj.get(kb) ?? adj.set(kb, []).get(kb)).push(ka);
  }
  // a basis in the plane for 2D triangulation
  const n = plane.normal;
  const u = new THREE.Vector3(Math.abs(n.x) < 0.9 ? 1 : 0, Math.abs(n.x) < 0.9 ? 0 : 1, 0).cross(n).normalize();
  const v = new THREE.Vector3().crossVectors(n, u);
  const used = new Set(), tris = [];
  for (const start of adj.keys()) {
    if (used.has(start)) continue;
    const loop = [start];
    used.add(start);
    let prev = null, cur = start;
    for (;;) {
      const next = (adj.get(cur) || []).find((k) => k !== prev && !used.has(k));
      if (!next) break;
      used.add(next); loop.push(next); prev = cur; cur = next;
    }
    if (loop.length < 3) continue;
    const p3 = loop.map((k) => new THREE.Vector3(...pts.get(k)));
    const p2 = p3.map((p) => new THREE.Vector2(p.dot(u), p.dot(v)));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(p2, [])) tris.push([p3[a], p3[b], p3[c]]);
  }
  return tris;
}

// ---------- textures made on a canvas ----------

function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#6b4a2e'; x.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 7; i++) { // planks
    const y = i * 74;
    x.fillStyle = `hsl(28, ${32 + (i % 3) * 4}%, ${24 + ((i * 37) % 9)}%)`;
    x.fillRect(0, y, 1024, 72);
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(0, y + 72, 1024, 2);
  }
  for (let i = 0; i < 260; i++) { // grain
    x.strokeStyle = `rgba(${Math.random() < 0.5 ? '30,18,8' : '140,100,60'},${0.06 + Math.random() * 0.1})`;
    x.lineWidth = 1 + Math.random() * 2;
    const y = Math.random() * 512;
    x.beginPath(); x.moveTo(0, y);
    for (let px = 0; px <= 1024; px += 64) x.lineTo(px, y + Math.sin(px * 0.01 + i) * 4);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const BLOB = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.beginPath(); x.arc(64, 64, 34, 0, Math.PI * 2); x.fill();
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 26, s = 4 + Math.random() * 9;
    x.beginPath(); x.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, s, 0, Math.PI * 2); x.fill();
  }
  return new THREE.CanvasTexture(c);
})();

// ---------- the scene ----------

export class SliceScene extends Stage {
  constructor(canvas) {
    super(canvas);
    this.table.visible = false;
    this.renderer.setClearColor(0x1a120b);
    this.scene.fog = null;
    const { key, rim, bounce } = this.lights;
    key.position.set(-7, 10, 14); key.target.position.set(0, 0, BOARD_Z);
    key.intensity = 2600; key.angle = 0.9; key.penumbra = 0.7;
    key.shadow.camera.near = 6; key.shadow.camera.far = 40;
    rim.intensity = 0.7; rim.position.set(6, 4, 8);
    bounce.intensity = 0.5;
    this.scene.environmentIntensity = 0.5;

    const board = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.85 }));
    board.position.z = BOARD_Z;
    this.scene.add(board);
    // soft, light shadows: a shadow-only layer over the board instead of the board's own
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.ShadowMaterial({ opacity: 0.22 }));
    shade.position.z = BOARD_Z + 0.01;
    shade.receiveShadow = true;
    this.scene.add(shade);

    this.protos = new Map(); // kind → { geo (unit radius), mat }
    this.fleshMats = new Map();
    this.views = []; // { mesh, vx, vy, spin:Vector3, piece }
    this.splats = [];
    this.drops = null;
    this.rockGeo = new THREE.DodecahedronGeometry(1, 0);
    this.rockMat = new THREE.MeshStandardMaterial({ color: 0x6f6a64, roughness: 0.95, flatShading: true });
    this.buildDrops();
    this.onFrame = null;
    this.start();
  }

  frameCamera(aspect) {
    this.camera.position.set(0, 0, CAM_Z);
    this.camera.lookAt(0, 0, 0);
    this.halfH = CAM_Z * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.halfW = this.halfH * aspect;
  }

  /** Loads every model once; resolves when all are ready. */
  async load(kinds) {
    const loader = new GLTFLoader();
    await Promise.all(kinds.map(async (kind) => {
      const gltf = await loader.loadAsync(`/assets/slice/${kind}.glb`);
      gltf.scene.updateMatrixWorld(true);
      const parts = [];
      let mat = null;
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        mat ??= o.material;
        let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
        if (g.index) g = g.toNonIndexed();
        for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
        parts.push(g);
      });
      const geo = mergeGeometries(parts, false);
      geo.computeBoundingSphere();
      const { center, radius } = geo.boundingSphere;
      geo.translate(-center.x, -center.y, -center.z);
      geo.scale(1 / radius, 1 / radius, 1 / radius);
      geo.computeBoundingSphere();
      this.protos.set(kind, { geo, mat });
      this.fleshMats.set(kind, new THREE.MeshStandardMaterial({ color: KINDS[kind].flesh, roughness: 0.55 }));
    }));
  }

  /** A whole item (or a rock) appears; returns its view. */
  spawn(item) {
    let mesh;
    if (item.kind === 'rock') mesh = new THREE.Mesh(this.rockGeo, this.rockMat);
    else { const p = this.protos.get(item.kind); mesh = new THREE.Mesh(p.geo, p.mat); }
    mesh.scale.setScalar(item.r);
    mesh.position.set(item.x, item.y, 0);
    mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    mesh.castShadow = true;
    this.scene.add(mesh);
    const view = { mesh, item, spin: new THREE.Vector3((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 3) };
    this.views.push(view);
    return view;
  }

  /** Screen centre and radius (px) of an item, for hit testing. */
  screenCircle(view) {
    const c = this.toScreen(view.mesh.position.x, view.mesh.position.y, view.mesh.position.z);
    const e = this.toScreen(view.mesh.position.x + view.item.r, view.mesh.position.y, view.mesh.position.z);
    return { x: c.x, y: c.y, r: Math.abs(e.x - c.x) };
  }

  /**
   * Cuts an item along the plane through screen points a→b (the blade) and the camera's line of
   * sight. The halves fly apart across the cut.
   */
  cut(view, a, b) {
    const m = view.mesh;
    const depth = m.position.z;
    const wa = this.pointAtDepth(a.x, a.y, depth), wb = this.pointAtDepth(b.x, b.y, depth);
    const along = new THREE.Vector3().subVectors(wb, wa);
    if (along.lengthSq() < 1e-8) along.set(1, 0, 0);
    const sight = new THREE.Vector3().subVectors(m.position, this.camera.position).normalize();
    const normal = new THREE.Vector3().crossVectors(along, sight).normalize();
    // through the item's centre, so a hit always splits it into two real pieces
    const world = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, m.position);
    m.updateMatrixWorld();
    const local = world.clone().applyMatrix4(new THREE.Matrix4().copy(m.matrixWorld).invert());
    const proto = this.protos.get(view.item.kind);
    const pieces = sliceGeometry(proto.geo, local);
    this.remove(view);
    const flesh = this.fleshMats.get(view.item.kind);
    pieces.forEach((g, side) => {
      if (!g) return;
      g.computeBoundingSphere();
      const c = g.boundingSphere.center.clone();
      g.translate(-c.x, -c.y, -c.z);
      const piece = new THREE.Mesh(g, [proto.mat, flesh]);
      piece.castShadow = true;
      piece.scale.copy(m.scale);
      piece.quaternion.copy(m.quaternion);
      piece.position.copy(c.applyMatrix4(m.matrixWorld));
      this.scene.add(piece);
      const push = normal.clone().multiplyScalar(side === 0 ? 2.6 : -2.6);
      const item = { ...view.item, vx: view.item.vx * 0.6 + push.x, vy: Math.max(view.item.vy * 0.5, 0) + push.y + 1, r: view.item.r };
      this.views.push({ mesh: piece, item, piece: true, spin: new THREE.Vector3(normal.y, -normal.x, 0).multiplyScalar(side === 0 ? 6 : -6).add(view.spin) });
    });
    this.splash(m.position, KINDS[view.item.kind].flesh);
  }

  /** A rock struck by the blade: knocked aside, whole. */
  knock(view, a, b) {
    view.item.vx += Math.sign(b.x - a.x || 1) * 5;
    view.item.vy = Math.max(view.item.vy, 2);
    view.spin.multiplyScalar(3);
    view.item.knocked = true;
    this.shake = 0.5;
  }

  pointAtDepth(x, y, z) {
    const ray = this.ray(x, y);
    const k = (z - ray.origin.z) / ray.direction.z;
    return ray.origin.clone().addScaledVector(ray.direction, k);
  }

  remove(view) {
    this.scene.remove(view.mesh);
    if (view.piece) view.mesh.geometry.dispose();
    const i = this.views.indexOf(view);
    if (i >= 0) this.views.splice(i, 1);
  }

  reset() {
    for (const v of [...this.views]) this.remove(v);
    for (const s of this.splats) this.scene.remove(s.mesh);
    this.splats = [];
  }

  // ---------- juice ----------

  buildDrops() {
    const n = 400;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(-999), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.16, vertexColors: true, map: BLOB, transparent: true, depthWrite: false, alphaTest: 0.2 }));
    pts.frustumCulled = false;
    this.scene.add(pts);
    this.drops = { pts, vel: new Float32Array(n * 3), life: new Float32Array(n), next: 0, n };
  }

  splash(at, color) {
    const d = this.drops, col = new THREE.Color(color), pos = d.pts.geometry.attributes.position, cl = d.pts.geometry.attributes.color;
    for (let k = 0; k < 40; k++) {
      const i = d.next; d.next = (d.next + 1) % d.n;
      pos.setXYZ(i, at.x, at.y, at.z);
      cl.setXYZ(i, col.r, col.g, col.b);
      const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 6;
      d.vel[i * 3] = Math.cos(a) * s; d.vel[i * 3 + 1] = Math.sin(a) * s + 2; d.vel[i * 3 + 2] = (Math.random() - 0.3) * 3;
      d.life[i] = 0.5 + Math.random() * 0.5;
    }
    pos.needsUpdate = cl.needsUpdate = true;
    // a stain on the board, where the item sits in front of it
    const cam = this.camera.position;
    const k = (BOARD_Z + 0.02 - cam.z) / (at.z - cam.z);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: BLOB, color: col, transparent: true, opacity: 0.75, depthWrite: false }));
    mesh.position.set(cam.x + (at.x - cam.x) * k, cam.y + (at.y - cam.y) * k, BOARD_Z + 0.02);
    mesh.scale.setScalar(2.4 + Math.random() * 1.6);
    mesh.rotation.z = Math.random() * Math.PI * 2;
    this.scene.add(mesh);
    this.splats.push({ mesh, age: 0 });
    if (this.splats.length > 24) this.scene.remove(this.splats.shift().mesh);
  }

  update(dt) {
    this.onFrame?.(dt);
    if (this.frozen) return; // paused
    for (const v of this.views) {
      v.item.vy -= GRAVITY * dt;
      v.mesh.position.x += v.item.vx * dt;
      v.mesh.position.y += v.item.vy * dt;
      v.item.x = v.mesh.position.x; v.item.y = v.mesh.position.y;
      v.mesh.rotation.x += v.spin.x * dt; v.mesh.rotation.y += v.spin.y * dt; v.mesh.rotation.z += v.spin.z * dt;
    }
    for (const v of this.views.filter((x) => x.piece && x.mesh.position.y < -this.halfH - 3)) this.remove(v);
    const d = this.drops, pos = d.pts.geometry.attributes.position;
    for (let i = 0; i < d.n; i++) {
      if (d.life[i] <= 0) continue;
      d.life[i] -= dt;
      d.vel[i * 3 + 1] -= GRAVITY * 1.4 * dt;
      pos.setXYZ(i, pos.getX(i) + d.vel[i * 3] * dt, pos.getY(i) + d.vel[i * 3 + 1] * dt, pos.getZ(i) + d.vel[i * 3 + 2] * dt);
      if (d.life[i] <= 0) pos.setXYZ(i, -999, -999, -999);
    }
    pos.needsUpdate = true;
    for (const s of this.splats) {
      s.age += dt;
      s.mesh.material.opacity = Math.max(0, 0.75 - Math.max(0, s.age - 2.5) * 0.25);
      s.mesh.position.y -= dt * 0.05 * Math.min(1, s.age); // drips slowly
    }
  }
}
