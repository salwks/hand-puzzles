// 송송 썰기: the 3D view. A vegetable lies across a chopping board, held by a left hand whose
// knuckles are the stop line; the knife hangs over the board at a fixed place and its height is
// the player's hand. While the blade is up the hand feeds the vegetable under it; bringing the
// blade down through the vegetable cuts off what sticks out, along the real model.
// Units: 1 = 1 cm.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Stage } from './stage.js';
import { sliceGeometry } from './slice-scene.js';
import { Rig } from './rigged-hand.js';

export const KNIFE_X = 3;
export const KNIFE_TOP = 9; // highest the blade's edge goes
const BOARD_TOP = 0;

// model file, natural length (cm), flesh colour of the cut face
export const VEG = {
  carrot: { file: 'slice/carrot', len: 15, flesh: 0xff8c2a },
  celery: { file: 'chop/celery-stick', len: 20, flesh: 0xd6efa8 },
  eggplant: { file: 'slice/eggplant', len: 19, flesh: 0xf1ecd0 },
  banana: { file: 'slice/banana', len: 18, flesh: 0xfff4c2 },
  sausage: { file: 'chop/sausage', len: 15, flesh: 0xe89a8a },
  baguette: { file: 'chop/loaf-baguette', len: 30, flesh: 0xf3e2b8 },
  leek: { file: 'chop/leek', len: 26, flesh: 0xf2f7e0 },
};

function woodTexture(w, h, base, lines) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < lines; i++) {
    x.strokeStyle = `rgba(${Math.random() < 0.6 ? '120,80,40' : '255,240,210'},${0.05 + Math.random() * 0.08})`;
    x.lineWidth = 1 + Math.random() * 2;
    const y = Math.random() * h;
    x.beginPath(); x.moveTo(0, y);
    for (let px = 0; px <= w; px += 48) x.lineTo(px, y + Math.sin(px * 0.012 + i) * 5);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class ChopScene extends Stage {
  constructor(canvas) {
    super(canvas);
    this.renderer.setClearColor(0x17110c);
    this.scene.fog = null;
    this.table.material = new THREE.MeshStandardMaterial({ map: woodTexture(1024, 1024, '#3a2717', 200), roughness: 0.9 });
    this.table.position.y = -2.01;
    const { key, rim } = this.lights;
    key.position.set(-14, 34, 22); key.target.position.set(0, 0, 0);
    key.intensity = 9000; key.angle = 0.7; key.penumbra = 0.6;
    key.shadow.camera.near = 15; key.shadow.camera.far = 80;
    rim.position.set(14, 10, -16); rim.intensity = 0.8;
    this.scene.environmentIntensity = 0.55;

    const board = new THREE.Mesh(new THREE.BoxGeometry(44, 2, 26), new THREE.MeshStandardMaterial({ map: woodTexture(1024, 512, '#c9a36b', 260), roughness: 0.75 }));
    board.position.set(0, BOARD_TOP - 1, 0);
    board.receiveShadow = true;
    this.scene.add(board);

    this.knife = this.buildKnife();
    this.scene.add(this.knife);
    this.knifeH = KNIFE_TOP; // blade edge height
    this.knifeTop = KNIFE_TOP;

    // the guide: where the end of the vegetable should reach for the target thickness
    this.guide = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 12), new THREE.MeshBasicMaterial({ color: 0x2e9e5b, transparent: true, opacity: 0.85 }));
    this.guide.rotation.x = -Math.PI / 2;
    this.guide.position.set(KNIFE_X, BOARD_TOP + 0.02, 0);
    this.scene.add(this.guide);
    const stop = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
    stop.rotation.x = -Math.PI / 2;
    stop.position.set(KNIFE_X, BOARD_TOP + 0.015, 0);
    this.scene.add(stop);

    this.feed = new THREE.Group(); // the vegetable and the hand holding it move together
    this.scene.add(this.feed);
    this.grip = this.buildHand();
    this.feed.add(this.grip);
    this.protos = new Map();
    this.veg = null;
    this.slices = [];
    this.onFrame = null;
    this.start();
  }

  frameCamera(aspect) {
    // wide screens: the view shifts left so the board sits right of the HUD
    const dist = Math.max(46, 44 / aspect), cx = aspect > 1.2 ? -7 : -1;
    // steep, from above the player's side: the handle points at the viewer without hiding the cut
    this.camera.position.set(cx - 2, dist * 0.93, dist * 0.42);
    this.camera.lookAt(cx, 0, -1);
  }

  buildKnife() {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0xd9dde2, metalness: 0.9, roughness: 0.25 });
    // the blade stands in the plane x = KNIFE_X, its edge at the group's origin
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 5, 15), steel);
    blade.position.set(0, 2.5, -1.5);
    blade.castShadow = true;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.25, 15), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.1 }));
    edge.position.set(0, 0.12, -1);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 9, 16), new THREE.MeshStandardMaterial({ color: 0x2b1d14, roughness: 0.6 }));
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, 4.2, 11); // towards the player, as a cook holds it
    handle.castShadow = true;
    g.add(blade, edge, handle);
    g.position.x = KNIFE_X;
    return g;
  }

  /** The left hand: an empty group until the rigged model loads (see loadHand). */
  buildHand() {
    return new THREE.Group();
  }

  /**
   * The realistic left hand (the same rigged model the other games use), posed in a claw grip:
   * palm arched over the vegetable, fingertips tucked onto it, the middle knuckles forward.
   * Points are MediaPipe-style landmarks in grip space (cm): x towards the knife, y up, z towards
   * the viewer; the knuckles' front is at x = 0 and the vegetable's top at y = 0.
   */
  async loadHand() {
    const gltf = await new GLTFLoader().loadAsync('/assets/hand-left.glb');
    this.skin = new THREE.MeshPhysicalMaterial({ color: 0xd9a183, roughness: 0.58, sheen: 0.6, sheenRoughness: 0.5, sheenColor: 0xffc9b0 });
    const rig = new Rig(gltf, this.skin);
    const P = (x, y, z) => new THREE.Vector3(x, y, z);
    const pts = [];
    pts[0] = P(-11, 5.2, 0.3); // wrist
    // thumb: tucked behind the fingers on the near side
    pts[1] = P(-8.6, 3.6, 2.6); pts[2] = P(-6.2, 2.2, 3.6); pts[3] = P(-4.6, 1.2, 3.4); pts[4] = P(-3.6, 0.4, 2.6);
    // fingers: knuckle (MCP), middle knuckle (PIP, the stop line), DIP, tip
    [[2.3, 1], [0.75, 1.06], [-0.8, 1], [-2.3, 0.82]].forEach(([z, k], f) => {
      const i = 5 + f * 4;
      pts[i] = P(-3.2 * k - 0.4, 3.4, z);
      pts[i + 1] = P(-0.9, 1.9 * k, z);
      pts[i + 2] = P(-1.5, 0.9 * k, z * 0.97);
      pts[i + 3] = P(-2.3, 0.2, z * 0.94);
    });
    const scale = pts[0].distanceTo(pts[9]) / rig.palmLength;
    rig.pose(pts.map((p) => p.clone().divideScalar(scale)));
    rig.root.scale.setScalar(scale);
    const wrist = rig.bones.get('wrist').position.clone().multiplyScalar(scale);
    rig.root.position.copy(pts[0]).sub(wrist);
    this.grip.add(rig.root);
  }

  async load(kinds) {
    this.loadHand().catch((e) => console.warn('hand model failed to load', e));
    const loader = new GLTFLoader();
    await Promise.all(kinds.map(async (kind) => {
      const gltf = await loader.loadAsync(`/assets/${VEG[kind].file}.glb`);
      gltf.scene.updateMatrixWorld(true);
      const parts = [];
      let mat = null;
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        mat ??= o.material;
        let geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
        if (geo.index) geo = geo.toNonIndexed();
        for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
        parts.push(geo);
      });
      const geo = mergeGeometries(parts, false);
      // lie it along x, longest side first, and scale it to its natural length
      geo.computeBoundingBox();
      const size = geo.boundingBox.getSize(new THREE.Vector3());
      if (size.y >= size.x && size.y >= size.z) geo.rotateZ(Math.PI / 2); // tops (leaves) to the held end
      else if (size.z >= size.x) geo.rotateY(Math.PI / 2);
      geo.computeBoundingBox();
      const b = geo.boundingBox, len = b.max.x - b.min.x;
      const k = VEG[kind].len / len;
      geo.translate(-b.max.x, -b.min.y, -(b.min.z + b.max.z) / 2); // right end at x = 0, resting on y = 0
      geo.scale(k, k, k);
      this.protos.set(kind, { geo, mat, flesh: new THREE.MeshStandardMaterial({ color: VEG[kind].flesh, roughness: 0.5 }) });
    }));
  }

  /**
   * Lays a fresh vegetable with its end at the knife; the knuckles sit `reach` cm behind the end.
   * The cut style splits it lengthwise first (already done, as a cook would before chopping
   * across): `rows` pieces side by side and `layers` stacked, so one chop makes rows × layers
   * pieces — cubes for 깍둑썰기, matchsticks for 채썰기, half-moons for 반달썰기.
   */
  setup(kind, reach, target, rows = 1, layers = 1) {
    this.clear();
    const p = this.protos.get(kind);
    this.kind = kind;
    const geo = p.geo.clone();
    geo.computeBoundingBox();
    const bb = geo.boundingBox.clone();
    let parts = [geo];
    const split = (normal, at) => {
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, at);
      parts = parts.flatMap((g) => sliceGeometry(g, plane).filter(Boolean));
    };
    for (let i = 1; i < rows; i++) split(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, bb.min.z + ((bb.max.z - bb.min.z) * i) / rows));
    for (let i = 1; i < layers; i++) split(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, bb.min.y + ((bb.max.y - bb.min.y) * i) / layers, 0));
    this.sticks = parts.map((g) => {
      g.computeBoundingBox();
      const c = g.boundingBox.getCenter(new THREE.Vector3());
      const m = new THREE.Mesh(g, [p.mat, p.flesh]);
      m.castShadow = true;
      m.position.set(0, c.y > (bb.min.y + bb.max.y) / 2 && layers > 1 ? 0.04 : 0, c.z * 0.05); // hairline gaps show the cuts
      this.feed.add(m);
      return m;
    });
    this.feed.position.set(KNIFE_X - 0.3, BOARD_TOP, 0);
    this.vegTop = bb.max.y;
    this.knifeTop = bb.max.y + 2.5;
    this.grip.position.set(-reach, bb.max.y, 0);
    this.grip.scale.setScalar(0.9);
    this.tip = 0; // the cut end, in feed space
    this.guide.position.x = KNIFE_X + target;
    this.guide.visible = true;
    this.vegLen = bb.max.x - bb.min.x;
  }

  clear() {
    for (const m of this.sticks || []) { this.feed.remove(m); m.geometry.dispose(); }
    this.sticks = [];
  }

  clearPile() {
    for (const s of this.slices) { this.scene.remove(s.mesh); s.mesh.geometry.dispose(); }
    this.slices = [];
  }

  /** World x of the vegetable's end, and of the knuckles. */
  tipX() { return this.feed.position.x + this.tip; }
  knuckleX() { return this.feed.position.x + this.grip.position.x; }

  /** Cuts at the blade; returns { cm, pieces } (cm 0 if nothing stuck out). */
  cut() {
    const out = this.tipX() - KNIFE_X;
    if (out < 0.04 || !this.sticks.length) return { cm: 0, pieces: [] };
    const world = new THREE.Plane(new THREE.Vector3(1, 0, 0), -KNIFE_X);
    const pieces = [];
    for (const stick of this.sticks) {
      stick.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(stick.matrixWorld).invert();
      const [front, back] = sliceGeometry(stick.geometry, world.clone().applyMatrix4(inv));
      if (!back) continue;
      stick.geometry.dispose();
      stick.geometry = back;
      if (!front) continue;
      const mesh = new THREE.Mesh(front, stick.material);
      mesh.castShadow = true;
      stick.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
      this.scene.add(mesh);
      pieces.push(mesh);
    }
    this.tip = KNIFE_X - this.feed.position.x;
    // earlier pieces shuffle along, the new ones tip over a little and spread
    for (const s of this.slices) s.goal += out + 0.2;
    for (const mesh of pieces) this.slices.push({ mesh, x0: mesh.position.x, z0: mesh.position.z, spread: (Math.random() - 0.5) * 0.6, goal: 0.35, t: 0, tilt: -0.18 - Math.random() * 0.2 });
    // the pile keeps to the board
    while (this.slices.length > 90 || (this.slices[0] && this.slices[0].goal > 15)) {
      const old = this.slices.shift();
      this.scene.remove(old.mesh);
      old.mesh.geometry.dispose();
    }
    return { cm: out, pieces };
  }

  /** The knife cuts the hand: a red flash where the knuckles are. */
  cutFinger() {
    this.shake = 0.8;
    this.skin?.color.set(0xd84a4a);
  }

  resetHand() { this.skin?.color.set(0xd9a183); }

  update(dt) {
    this.onFrame?.(dt);
    this.knife.position.y = BOARD_TOP + this.knifeH;
    for (const s of this.slices) {
      s.t = Math.min(1, s.t + dt * 5);
      const e = 1 - (1 - s.t) ** 3;
      s.mesh.position.x += (s.x0 + s.goal - s.mesh.position.x) * Math.min(1, dt * 12);
      if (s.t < 1) { s.mesh.rotation.z = s.tilt * e; s.mesh.position.z = s.z0 + s.spread * e; }
    }
  }
}
