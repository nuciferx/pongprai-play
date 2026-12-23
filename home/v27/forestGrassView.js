import { BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, InstancedMesh,
  Group, MeshBasicMaterial, Object3D, SRGBColorSpace, Vector2 } from 'three';
import { makeRng } from 'quad/grid.js';
import { soft } from 'quad/relief.js';
import { FLORA, GRASS, GRASS_LOOK, WOODS } from './config.js';
import { clump } from './forestGrassGeo.js';
import { floraClump } from './floraGeo.js';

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

function breeze(time, player, solid, sway = 1, bend = 1, [n0, n1] = [0.25, 0.95], seed = WOODS.seed) {
  const mat = solid ? new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }) : new MeshBasicMaterial({ map: reeds(seed), alphaTest: 0.45, side: DoubleSide });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = time; sh.uniforms.uPlayer = { value: player };
    sh.vertexShader = 'uniform float uTime; uniform vec2 uPlayer;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = position;
      vec2 base = instanceMatrix[3].xz, delta = base - uPlayer;
      float near = length(delta), push = 1. - smoothstep(${n0.toFixed(3)}, ${n1.toFixed(3)}, near);
      vec3 away = inverse(mat3(instanceMatrix)) * vec3(near > 0.001 ? delta / near : vec2(0.), 0.).xzy;
      float phase = dot(base, vec2(1.7, 0.7));
      transformed.xz += away.xz * position.y * push * ${(0.7 * bend).toFixed(3)};
      transformed.y *= 1. - push * ${(0.3 * bend).toFixed(3)};
      transformed.x += position.y * ${sway.toFixed(3)} * (0.12 * sin(phase + uTime * 1.9) + 0.05 * sin(phase * 3. + uTime));
    `);
  };
  mat.customProgramCacheKey = () => `grass-${solid}-${sway}-${bend}-${n0}-${n1}`;
  return mat;
}

/** ชั้นพง : InstancedMesh ต่อแบบกอ (แบบเดิมมีตัวเดียว พงผสมมีชนิดละตัว) */
function layers(v, player, size, { mode, seed }) {
  const group = new Group(), out = {};
  const add = (key, geo, mat) => {
    const mesh = new InstancedMesh(geo, mat, size);
    mesh.frustumCulled = false; group.add(mesh); out[key] = mesh;
  };
  if (mode === 'mix') for (const k of FLORA.kinds) add(k, floraClump(k), breeze(v.time, player, true, FLORA.sway[k], FLORA.bend[k]));
  else if (mode === 'cards') add('one', cards(), breeze(v.time, player, false, 1, 1, undefined, seed));
  else add('one', clump(), breeze(v.time, player, true, GRASS_LOOK.sway, GRASS_LOOK.bend, GRASS_LOOK.near));
  group.name = 'forestGrass'; v.scene.add(group);
  Object.defineProperty(group, 'count', { get: () => Object.values(out).reduce((n, m) => n + m.count, 0) });
  return { group, out, mode };
}

/** ขนาดกอตามแบบ : sink ฝังโคน · tall สูงจริง (หน่วย) · wide กว้าง · turn หมุน · shade ย้อมสี */
function sizing(c, rng, mode) {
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

/** options : mode = '3d' | 'cards' | 'mix' (ไม่ใส่ = ตาม ?grass=) · seed = สุ่มตำแหน่ง หมุน และสีรายกอ (ไม่ใส่ = ของป่าตะวันออก) */
export function grassView(v, field, { mode = grassMode(), seed = WOODS.seed } = {}) {
  mode = field.mode ?? mode;
  const player = new Vector2(), { cell } = GRASS, radius = v.quality.grass;
  const L = layers(v, player, (Math.ceil(2 * radius / cell) + 2) ** 2, { mode, seed }), meshes = Object.values(L.out);
  // เฉพาะทุ่งใช้ความสูงจริงจากยอดใบที่สูงที่สุด ป่าเดิมใช้สเกลเดิม
  const geo = L.out.one?.geometry;
  if (field.mode === '3d') geo.computeBoundingBox();
  const pose = new Object3D(), tint = new Color();
  let last, revision;
  function put(c) {
    const d = Math.hypot(c.x - player.x, c.z - player.y);
    if (d > radius) return;
    const rng = makeRng(c.id + seed), mesh = L.mode === 'mix' ? L.out[c.kind] : L.out.one;
    const x = c.x + (rng() - 0.5) * 0.22, z = c.z + (rng() - 0.5) * 0.22, rot = rng(), s = sizing(c, rng, L.mode);
    const edge = Math.min(1, (radius - d) / (radius * (1 - GRASS_LOOK.fade)));   // ย่อกอที่ขอบรัศมี ไม่ให้ขาดเป็นวง
    const base = c.heightU == null ? c.y : field.height(x, z);
    pose.position.set(x, base - s.sink, z); pose.rotation.y = rot * Math.PI * s.turn;
    const peak = c.heightU == null ? 1 : geo.boundingBox.max.y;
    pose.scale.set(s.wide, (s.tall + s.sink) * edge / peak, s.wide);
    pose.updateMatrix(); mesh.setMatrixAt(mesh.count, pose.matrix);
    mesh.setColorAt(mesh.count++, tint.setScalar(s.shade));
  }
  return { mesh: L.group, update(p) {
    player.set(p.x, p.z);
    if (last === field.idAt(p) && revision === field.revision) return;
    last = field.idAt(p); revision = field.revision;
    for (const m of meshes) m.count = 0;
    field.each(p, radius, put);
    for (const m of meshes) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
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
