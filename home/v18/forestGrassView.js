import { BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, InstancedMesh,
  MeshBasicMaterial, Object3D, SRGBColorSpace, Vector2 } from 'three';
import { makeRng } from 'quad/grid.js';
import { GRASS, WOODS } from './config.js';

// ใบเรียวยาวโค้งออกจากกอ มีสันใบรับแสง
function reeds() {
  const canvas = document.createElement('canvas'), rng = makeRng(WOODS.seed);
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

function breeze(time, player) {
  const mat = new MeshBasicMaterial({ map: reeds(), alphaTest: 0.45, side: DoubleSide });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = time; sh.uniforms.uPlayer = { value: player };
    sh.vertexShader = 'uniform float uTime; uniform vec2 uPlayer;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = position;
      vec2 base = instanceMatrix[3].xz, delta = base - uPlayer;
      vec2 eye = normalize(cameraPosition.xz - uPlayer);
      float slope = length(cameraPosition.xz - uPlayer) / max(1., cameraPosition.y - instanceMatrix[3].y);
      float along = clamp(dot(delta, eye), 0., instanceMatrix[1].y * slope);
      float gap = length(delta - eye * along);
      float open = smoothstep(0.85, 1.65, gap);
      float phase = dot(base, vec2(1.7, 0.7));
      transformed.y *= mix(0.11, 1., open);
      transformed.xz *= mix(0.32, 1., open);
      transformed.x += position.y * (0.12 * sin(phase + uTime * 1.9) + 0.05 * sin(phase * 3. + uTime));
    `);
  };
  return mat;
}

export function grassView(v, field) {
  const player = new Vector2(), { cell, radius } = GRASS;
  const mesh = new InstancedMesh(cards(), breeze(v.time, player), (Math.ceil(2 * radius / cell) + 2) ** 2);
  mesh.name = 'forestGrass'; mesh.frustumCulled = false; v.scene.add(mesh);
  const pose = new Object3D(), tint = new Color();
  let last, revision;
  function put(c) {
    if (Math.hypot(c.x - player.x, c.z - player.y) > radius) return;
    const rng = makeRng(c.id + WOODS.seed), thin = c.thin ? GRASS.trailThin : 1;
    pose.position.set(c.x + (rng() - 0.5) * 0.22, c.y - 0.07, c.z + (rng() - 0.5) * 0.22);
    pose.rotation.y = rng() * Math.PI;
    pose.scale.set(0.95, GRASS.height * thin * (0.84 + rng() * 0.32), 0.95);
    pose.updateMatrix(); mesh.setMatrixAt(mesh.count, pose.matrix);
    mesh.setColorAt(mesh.count++, tint.setScalar(0.48 + rng() * 0.45));
  }
  return { mesh, update(p) {
    player.set(p.x, p.z);
    if (last === field.idAt(p) && revision === field.revision) return;
    last = field.idAt(p); revision = field.revision;
    mesh.count = 0; field.each(p, radius, put);
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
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
