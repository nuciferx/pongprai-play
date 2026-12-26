// ภาพตกปลา · คันและปลาใช้พิกัดจุดจับกับปากเป็นศูนย์ตาม fishing_models.py
import {
  BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Line, LineBasicMaterial,
  Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry, Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/GLTFLoader.js';
import { HUNT } from './configHunting.js';
import { FISH_ORDER as KINDS, POOLS } from './configFishing.js';

const CAST = .6, SEGMENTS = 14;
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => x * x * (3 - 2 * x);
let models;

function assets() {
  const loader = new GLTFLoader();
  const load = name => loader.loadAsync(new URL(`./animals/${name}.glb`, import.meta.url).href);
  return models ??= Promise.all([load('rod'), ...KINDS.map(k => load('fish_' + k))]);
}

// สำเนาเฉพาะผิวที่จะดัด เก็บตำแหน่งเดิมไว้อ่านทุกเฟรม
function deform(parent, source) {
  const mesh = source.scene.getObjectByProperty('isMesh', true).clone();
  mesh.geometry = mesh.geometry.clone();
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  parent.add(mesh);
  const pos = mesh.geometry.attributes.position, rest = pos.array.slice();
  mesh.geometry.computeBoundingBox();
  return { mesh, pos, rest, max: mesh.geometry.boundingBox.max };
}

function bend(rod, angle) {
  const { pos, rest, max } = rod;
  for (let i = 0; i < pos.count; i++) {
    const y = rest[i*3+1], z = rest[i*3+2];
    if (y <= 0) continue;
    const a = angle*y/max.y, r = max.y/angle;
    pos.setXYZ(i, rest[i*3], (r-z)*Math.sin(a), r-(r-z)*Math.cos(a));
  }
  pos.needsUpdate = true;
}

function wriggle(body, t, strength) {
  const { pos, rest, max } = body;
  for (let i = 0; i < pos.count; i++) {
    const z = rest[i*3+2], k = z/max.z;
    pos.setX(i, rest[i*3] + z*k*strength*Math.sin(t-4*k));
  }
  pos.needsUpdate = true;
}

function floatAndLine(root) {
  const float = new Group(), red = 0xff381c, cream = 0xfff8d4;
  function part(geometry, color, y) {
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ color }));
    mesh.position.y = y;
    float.add(mesh);
  }
  part(new SphereGeometry(.052, 12, 6), cream, 0);
  part(new SphereGeometry(.053, 12, 4, 0, Math.PI*2, 0, Math.PI/2), red, .009);
  part(new CylinderGeometry(.009, .013, .073, 8), cream, .08);
  part(new CylinderGeometry(.014, .014, .036, 8), red, .12);
  const geometry = new BufferGeometry();
  const pos = new Float32BufferAttribute(new Float32Array((SEGMENTS+1)*3), 3);
  geometry.setAttribute('position', pos);
  const line = new Line(geometry, new LineBasicMaterial({ color: cream, transparent: true, opacity: .88 }));
  line.frustumCulled = false;
  root.add(float, line);
  const point = new Vector3();
  return { float, connect(tip, sag) {
    for (let i = 0; i <= SEGMENTS; i++) {
      const u = i/SEGMENTS;
      point.lerpVectors(tip, float.position, u);
      pos.setXYZ(i, point.x, point.y-4*sag*u*(1-u), point.z);
    }
    pos.needsUpdate = true;
  } };
}

// วงน้ำใหญ่ตอนทุ่นจม : กระเพื่อมออกซ้ำ ๆ ให้เห็นแม้ทุ่นหาย
function biteRing(root) {
  const mesh = new Mesh(new RingGeometry(.8, 1, 32), new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: DoubleSide, depthWrite: false }));
  mesh.rotation.x = -Math.PI/2;
  mesh.visible = false;
  mesh.renderOrder = 5;
  root.add(mesh);
  return (on, at, level, age) => {
    mesh.visible = on;
    if (!on) return;
    const k = (age*1.6)%1;
    mesh.position.set(at.x, level+.02, at.z);
    mesh.scale.setScalar(.12+.5*k);
    mesh.material.opacity = .85*(1-k);
  };
}

// เงาแบนเหนือผิวน้ำเล็กน้อย เพื่อให้อ่านออกแม้น้ำทึบและกล้องถอยถึงระยะ 16
function silhouette(scene) {
  const geometry = new BufferGeometry();
  const rows = [[0,.007],[.05,.043],[.11,.058],[.22,.039],[.29,.012],[.36,.055]];
  const pos = new Float32BufferAttribute(rows.flatMap(([z,w]) => [-w,0,z,w,0,z]), 3);
  geometry.setAttribute('position', pos);
  geometry.setIndex(rows.slice(1).flatMap((_,i) => {
    const a = i*2;
    return [a,a+1,a+2,a+1,a+2,a+3];
  }));
  const mesh = new Mesh(geometry, new MeshBasicMaterial({
    color: 0x10383c, side: DoubleSide, transparent: true, opacity: .79, depthWrite: false,
  }));
  mesh.renderOrder = 4;
  mesh.visible = false;
  scene.add(mesh);
  return (visible, x, y, z, yaw, t) => {
    mesh.visible = visible;
    if (!visible) return;
    mesh.position.set(x,y+.014,z);
    mesh.rotation.y = yaw;
    rows.forEach(([d,w],i) => {
      const flex = d*d*.48*Math.sin(t*7-d*12);
      pos.setX(i*2,flex-w); pos.setX(i*2+1,flex+w);
    });
    pos.needsUpdate = true;
  };
}

function school(scene, S, water) {
  const shadows = POOLS.flatMap(() => [silhouette(scene), silhouette(scene)]);
  return (t, shoals) => {
    shadows.forEach((show, i) => {
      const pool = POOLS[i>>1], lane = i%2;
      const stock = shoals.find(s => (s.pool?.id ?? s.pool) === pool.id);
      if (!stock || stock.quiet || stock.left <= lane) return show(false);
      const phase = t*.81+i*2.7, z = pool.z-.18+.48*Math.sin(phase);
      const x = S.streamX(z)+(lane ? .28 : -.28)+.14*Math.cos(phase);
      const { h, u, v } = water(x,z);
      const yaw = Math.atan2(u, v || .1) + .17*Math.sin(phase*3);
      show(true, x, h, z, yaw, t+i);
    });
  };
}

function angleOf(mode, age, t) {
  if (mode === 'cast') return 1.18-1.56*Math.sin(Math.PI*age/CAST)**2;
  if (mode === 'land') return .34;
  if (mode === 'reel') return .75+.2*Math.cos(age*Math.PI*2/1.1);
  return 1.18+.026*Math.sin(t*3);
}

function pole(rod, hero, tip, pitch, arc) {
  hero.spearGrip.getWorldPosition(rod.mesh.position);
  rod.mesh.rotation.set(pitch, hero.yaw, 0, 'YXZ');
  bend(rod, arc);
  const r = rod.max.y/arc;
  tip.set(0, r*Math.sin(arc), r*(1-Math.cos(arc)));
  rod.mesh.localToWorld(tip);
}

function bob(position, level, state, tip, hero, mode, age, t) {
  const { x, z, dip } = state.bobber;
  position.set(x, level+.012+.009*Math.sin(t*6)-.3*dip, z);   // dip 1 = ทุ่นจมหายใต้ผิวน้ำ
  if (mode === 'cast') {
    const flight = clamp((age-.32)/.28);
    position.lerp(tip, 1-flight);
    position.y += .28*Math.sin(flight*Math.PI)-.24*(1-flight);
  }
  if (mode === 'land') {
    const k = smooth(clamp(age/.38));
    position.lerp(tip, k);
    position.y -= k*(.62+.045*Math.sin(age*9));
    position.x += k*.12*Math.cos(hero.yaw)*Math.sin(age*8);
    position.z -= k*.12*Math.sin(hero.yaw)*Math.sin(age*8);
  }
}

function catchFish(bodies, state, position, mode, yaw, t, surface) {
  const f = state.fish;
  for (const [kind, body] of Object.entries(bodies)) {
    const mesh = body.mesh;
    mesh.visible = kind === f?.kind && (mode === 'land' || mode === 'reel');
    if (!mesh.visible) continue;
    const land = mode === 'land', fight = f.fight || land;
    if (land) mesh.position.copy(position);
    else mesh.position.set(f.x, surface(f.x,f.z)+(fight ? .045 : .009), f.z);
    mesh.rotation.set(land ? 1.42+.21*Math.sin(t*15) : .08, yaw+.27*Math.sin(t*8), .18, 'YXZ');
    wriggle(body, t*(fight ? 24 : 8), fight ? .34 : .15);
  }
}

export function createFishingView(v, hero, S, sim) {
  const root = new Group(), tip = new Vector3(), bodies = {};
  const water = (x,z) => sim?.at(x,z) ?? { h: HUNT.waterY, u: 0, v: 0 };
  // ตอนดึงเข้าฝั่ง พิกัดปลาอาจเลยขอบน้ำขึ้นไปบนตลิ่ง
  const surface = (x,z) => Math.max(water(x,z).h, (S.height?.(x,z) ?? -Infinity)+.08);
  const swim = school(v.scene, S, water), { float, connect } = floatAndLine(root);
  const ring = biteRing(root);
  let rod, previous, age = 0, fresh = false;
  root.visible = false;
  v.scene.add(root);
  const ready = Promise.all([hero.prepareFish(), assets()]).then(([, [shaft,...fish]]) => {
    rod = deform(root, shaft);
    KINDS.forEach((kind,i) => { bodies[kind] = deform(root, fish[i]); });
  });
  function update(dt, t, state, shoals = []) {
    swim(t, shoals);
    const active = state?.mode !== 'idle' && state?.bobber && !hero.sit && !hero.busy;
    root.visible = !!(active && rod);
    if (!active) {
      if (previous) hero.fish(null);
      previous = null;
      return;
    }
    if (previous !== state.mode) { fresh = !previous; age = 0; } else age += dt;   // ทุ่นลอยขึ้นรอรอบใหม่ (bite→wait) ไม่เล่นท่าเหวี่ยงซ้ำ
    previous = state.mode;
    const { x,z } = state.bobber, yaw = Math.atan2(x-hero.at.x,z-hero.at.z);
    const mode = state.mode === 'landed' ? 'land' : state.mode === 'reel' ? 'reel'
      : state.mode === 'wait' && fresh && age < CAST ? 'cast' : 'wait';
    hero.fish(mode,yaw);
    if (!rod) return;
    const arc = .048 + (mode === 'reel' ? .24 + .88*state.strain + (state.fish?.fight ? .15 : 0) : 0);
    const pitch = angleOf(mode,age,t);
    const lift = mode === 'land' ? smooth(clamp(age/.28)) : 1;
    pole(rod,hero,tip,pitch + (.75-pitch)*(1-lift),arc);
    const level = mode === 'reel' || mode === 'land' ? surface(x,z) : water(x,z).h;
    bob(float.position,level,state,tip,hero,mode,age,t);
    ring(state.mode === 'bite', float.position, level, age);
    connect(tip,mode === 'wait' && state.mode === 'wait' ? .084 : .009);
    catchFish(bodies,state,float.position,mode,yaw,t,surface);
  }
  return { ready, update };
}
