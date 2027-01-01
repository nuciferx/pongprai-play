import { BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, InstancedMesh,
  Group, Matrix4, MeshBasicMaterial, Object3D, SRGBColorSpace, Vector2 } from 'three';
import { makeRng } from 'quad/grid.js';
import { soft } from 'quad/relief.js';
import { FLORA, GRASS, GRASS_LOOK, WOODS } from './config.js';
import { clump } from './forestGrassGeo.js';
import { glowPatch } from './nightGlow.js';
import { WIND } from './mood/cover.js';
import { floraClump } from './floraGeo.js';

const FULL = 1, NONE = 0;   // สัดส่วนความสูงของกอ : เต็ม · ไม่มี · ระหว่างนั้น = ตอที่ถูกฟัน (c.was)
const squash = new Matrix4(), shrink = new Matrix4(), GONE = new Matrix4().makeScale(0, 0, 0);   // กอที่ถูกถาง

/** แบบพงจาก ?grass= : '3d' (หลัก) · 'cards' (แผ่นภาพเดิม) · 'mix' (พงผสมสี่ชนิด) */
function grassMode() {
  const q = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(GRASS_LOOK.param);
  return q === GRASS_LOOK.cards ? 'cards' : q === FLORA.solid ? 'mix' : '3d';
}

// ใบเรียวยาวโค้งออกจากกอ มีสันใบรับแสง
function reeds(seed) {
  const canvas = document.createElement('canvas'), rng = makeRng(seed);
  canvas.width = 128; canvas.height = 384;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 24; i++) {
    const base = 42 + rng() * 44, tip = 2 + rng() * 124;
    const top = 3 + rng() * 159, bend = (tip + base) / 2, w = 3 + rng() * 6;
    const paint = ctx.createLinearGradient(0, 384, 0, top);
    paint.addColorStop(0, '#354628'); paint.addColorStop(0.66, i % 2 ? '#8ca546' : '#708f40');
    paint.addColorStop(1, i % 3 ? '#c2cb60' : '#e1ce79');
    ctx.fillStyle = paint; ctx.beginPath(); ctx.moveTo(base - w / 2, 384);
    ctx.quadraticCurveTo(bend - w, top - 8, tip, top);
    ctx.quadraticCurveTo(bend + w, top + 12, base + w / 2, 384); ctx.fill();
    ctx.strokeStyle = '#ffeaa340'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(base, 384); ctx.quadraticCurveTo(bend, top, tip, top); ctx.stroke();
  }
  const tex = new CanvasTexture(canvas); tex.colorSpace = SRGBColorSpace;
  return tex;
}

function cards() {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute([
    -0.5,0,0, 0.5,0,0, 0.5,1,0, -0.5,1,0,
    0,0,-0.5, 0,0,0.5, 0,1,0.5, 0,1,-0.5,
  ], 3));
  geo.setAttribute('uv', new Float32BufferAttribute([0,0,1,0,1,1,0,1, 0,0,1,0,1,1,0,1], 2));
  geo.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
  return geo;
}

export function breeze(time, player, solid, sway = 1, bend = 1, [n0, n1] = [0.25, 0.95], seed = WOODS.seed) {
  const mat = solid ? new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }) : new MeshBasicMaterial({ map: reeds(seed), alphaTest: 0.45, side: DoubleSide });
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, WIND); sh.uniforms.uTime = time; sh.uniforms.uPlayer = { value: player };
    sh.vertexShader = 'uniform float uTime; uniform vec2 uPlayer; uniform float uSway; uniform vec2 uLean;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = position;
      vec2 base = instanceMatrix[3].xz, delta = base - uPlayer;
      float near = length(delta), push = 1. - smoothstep(${n0.toFixed(3)}, ${n1.toFixed(3)}, near);
      vec3 away = inverse(mat3(instanceMatrix)) * vec3(near > 0.001 ? delta / near : vec2(0.), 0.).xzy;
      float phase = dot(base, vec2(1.7, 0.7));
      transformed.xz += away.xz * position.y * push * ${(0.7 * bend).toFixed(3)};
      transformed.y *= 1. - push * ${(0.3 * bend).toFixed(3)};
      transformed.xz += (inverse(mat3(instanceMatrix)) * vec3(uLean.x, 0., uLean.y)).xz * position.y * position.y;
      transformed.x += uSway * position.y * ${sway.toFixed(3)} * (0.12 * sin(phase + uTime * 1.9) + 0.05 * sin(phase * 3. + uTime));
    `);
    glowPatch(sh);
  };
  mat.customProgramCacheKey = () => `grass-${solid}-${sway}-${bend}-${n0}-${n1}`;
  return mat;
}

/** ทรงและวัสดุต่อชนิดกอ → { [ชนิด]: { geo, mat } } · จำนวนใบต่อกอตามระดับคุณภาพ (เท่ากันทั้งแผนที่) ใบน้อยลงจะกว้างขึ้นให้แน่นใกล้เดิม */
function kindsOf(v, player, { mode, seed }) {
  if (mode === 'mix') return Object.fromEntries(FLORA.kinds.map((k) => [k, { geo: floraClump(k), mat: breeze(v.time, player, true, FLORA.sway[k], FLORA.bend[k]) }]));
  if (mode === 'cards') return { one: { geo: cards(), mat: breeze(v.time, player, false, 1, 1, undefined, seed) } };
  return { one: { geo: clump({ blades: v.quality.blades }), mat: breeze(v.time, player, true, GRASS_LOOK.sway, GRASS_LOOK.bend, GRASS_LOOK.near) } };
}

/** ขนาดกอตามแบบ : sink ฝังโคน · tall สูงจริง (หน่วย) · wide กว้าง · turn หมุน · shade ย้อมสี */
function sizing(cell, rng, mode) {
  const c = cell.was ? { ...cell, ...cell.was } : cell;   // ปลูกตามความสูงเต็มเสมอ กอที่ถูกฟันย่อทีหลัง (refresh)
  const thin = c.thin ? GRASS.trailThin : 1, L = GRASS_LOOK;
  if (c.heightU != null) return {
    sink: L.sink, tall: c.heightU, wide: c.cover ? 1.05 : 0.68, turn: 2,
    shade: (c.cover ? 0.62 : 0.94) + rng() * 0.23,
  };
  if (mode === 'mix') return { sink: FLORA.sink, tall: c.m * FLORA.metre, wide: thin, turn: 2, shade: 0.72 + rng() * 0.28 };
  if (mode === 'cards') return { sink: 0.07, tall: GRASS.height * thin * (0.84 + rng() * 0.32) - 0.07, wide: 0.95, turn: 1, shade: 0.48 + rng() * 0.45 };
  const level = (1 - L.wobble) * soft(c.x * L.wave, c.z * L.wave, 29) + L.wobble * rng();   // 0 = เอว · 1 = ไหล่ ไล่เป็นหย่อมคละกัน
  return { sink: L.sink, tall: thin * (GRASS.height + (L.top - GRASS.height) * level), wide: 0.95, turn: 2, shade: L.tint[0] + rng() * L.tint[1] };
}

/** options : mode = '3d' | 'cards' | 'mix' (ไม่ใส่ = ตาม ?grass=) · seed = สุ่มตำแหน่ง หมุน และสีรายกอ (ไม่ใส่ = ของป่าตะวันออก)
 *  ปลูกเต็มแผนที่ครั้งเดียวตอนเปิด แบ่งเป็นแปลงละ GRASS_LOOK.plot หน่วย กล้องไม่เห็นแปลงไหนไม่วาดแปลงนั้น · ถางแล้วซ่อนเฉพาะกอที่ถูกตัด */
export function grassView(v, field, { mode = grassMode(), seed = WOODS.seed } = {}) {
  mode = field.mode ?? mode;
  const player = new Vector2(), kinds = kindsOf(v, player, { mode, seed }), group = new Group(), pose = new Object3D(), tint = new Color();
  const peak = field.mode === '3d' ? (kinds.one.geo.computeBoundingBox(), kinds.one.geo.boundingBox.max.y) : 1;   // เฉพาะทุ่งใช้ความสูงจริงจากยอดใบที่สูงที่สุด
  let slots = new Map(), plots = [], farGeo = null, revision;
  group.name = 'forestGrass'; v.scene.add(group);

  function plant(mesh, i, c) {
    const rng = makeRng(c.id + seed), x = c.x + (rng() - 0.5) * 0.22, z = c.z + (rng() - 0.5) * 0.22, rot = rng(), s = sizing(c, rng, mode); if (v.mood && c.heightU != null && !c.cover) s.tall *= v.mood.sunk(x, z);
    pose.position.set(x, (c.heightU == null ? c.y : field.height(x, z)) - s.sink, z); pose.rotation.y = rot * Math.PI * s.turn;
    pose.scale.set(s.wide, (s.tall + s.sink) / peak, s.wide); pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix); mesh.setColorAt(i, tint.setScalar(s.shade));
    slots.set(c.id, { mesh, i, matrix: pose.matrix.clone(), tall: s.tall + s.sink, shown: FULL });
  }
  function plantAll(cells) {
    for (const mesh of group.children) mesh.dispose();
    group.clear(); slots = new Map(); plots = [];
    const parcels = new Map(), size = GRASS_LOOK.plot;
    for (const c of cells) {
      const kind = mode === 'mix' ? c.kind : 'one', key = `${kind}|${Math.floor(c.x / size)}|${Math.floor(c.z / size)}`;
      if (!parcels.has(key)) parcels.set(key, { kind, list: [] });
      parcels.get(key).list.push(c);
    }
    for (const { kind, list } of parcels.values()) {
      const mesh = new InstancedMesh(kinds[kind].geo, kinds[kind].mat, list.length);
      list.forEach((c, i) => plant(mesh, i, c));
      mesh.computeBoundingSphere(); mesh.boundingSphere.radius += GRASS_LOOK.sway;   // เผื่อใบที่ลมพัดออกนอกแปลง
      group.add(mesh);
      plots.push({ mesh, far: field.lod && lodOf(mesh, kinds[kind]) });
    }
  }
  /** ผังที่ประกาศ lod (ทุ่งรอยเท้า) : แปลงไกลใช้กอใบน้อยกว่า · ใช้ข้อมูลตำแหน่งชุดเดียวกัน (instanceMatrix ร่วม) สลับกันแสดงตามระยะ */
  function lodOf(mesh, kind) {
    const far = new InstancedMesh(farGeo ??= clump({ blades: field.lod.blades }), kind.mat, mesh.count);
    far.instanceMatrix = mesh.instanceMatrix; far.instanceColor = mesh.instanceColor; far.boundingSphere = mesh.boundingSphere; far.visible = false;
    far.userData.far = true; group.add(far);
    return far;
  }
  /** ผังที่ประกาศ reach (ทุ่งรอยเท้า) : แปลงที่ไกลเกินหมอกทึบไม่ต้องวาด · สวิตช์ visible อย่างเดียว ไม่ปลูกใหม่ */
  function cull(p) {
    if (!field.reach) return;
    const eye = v.camera?.position ?? p;   // ระยะหมอกและระยะที่เห็นกอวัดจากกล้อง (ตามหลังตัวเราอยู่)
    for (const { mesh, far } of plots) {
      const s = mesh.boundingSphere, d = Math.hypot(s.center.x - eye.x, s.center.z - eye.z), within = d <= field.reach + s.radius, thin = !!far && d > field.lod.near;
      const nearShow = within && !thin, farShow = within && thin;
      if (mesh.visible !== nearShow) mesh.visible = nearShow;
      if (far && far.visible !== farShow) far.visible = farShow;
    }
  }
  /** ผังพงเปลี่ยน (ถาง / งอกคืน) : สลับเฉพาะกอที่ต่างจากเดิม · มีกอที่ไม่เคยปลูก = ปลูกใหม่ทั้งแผนที่ */
  function refresh() {
    const cells = [], live = new Map();
    field.each({ x: 0, z: 0 }, Infinity, (c) => { cells.push(c); live.set(c.id, c); });
    if (cells.some((c) => !slots.has(c.id))) plantAll(cells);
    for (const [id, s] of slots) {
      const c = live.get(id), on = !c ? NONE : c.was ? Math.min(FULL, c.heightU / s.tall) : FULL; if (on === s.shown) continue;
      s.shown = on; s.mesh.setMatrixAt(s.i, on ? squash.copy(s.matrix).multiply(shrink.makeScale(1, on, 1)) : GONE); s.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  return { mesh: group, update(p) {
    player.set(p.x, p.z);
    if (revision !== field.revision) { revision = field.revision; refresh(); }
    cull(p);
  } };
}

export function mowButton() {
  const button = document.createElement('button'), run = document.getElementById('run');
  button.id = 'mow'; button.textContent = 'ถาง';
  const style = document.createElement('style');
  style.textContent = `#mow{position:fixed;left:150px;bottom:calc(max(10px,env(safe-area-inset-bottom)) + 118px);
    min-height:48px;padding:0 14px;border-radius:14px;background:#2B2620D9;font-size:15px;touch-action:none}
    #mow.on{background:var(--sun);color:var(--ink);font-weight:700}
    @media (hover:hover) and (pointer:fine){#mow{left:24px;bottom:134px}}`;
  document.head.append(style); run.after(button);
  const active = () => button.classList.contains('on');
  function set(on) { button.classList.toggle('on', on); button.setAttribute('aria-pressed', String(on)); }
  set(false); button.addEventListener('click', () => set(!active()));
  return { active, set };
}
