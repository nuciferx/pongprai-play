// valleyMap.js — แผนที่กระดาษของหุบเขื่อน วาดจากข้อมูลพื้นดินจริง (valleyLand.js) : แผ่นภาพ 1 จุด = 1 เมตร · mini map มุมจอ และแผ่นใหญ่เมื่อกาง
import { UNIT, VALLEY_MAP as M } from './configValley.js';
import { button, el, svg } from './play/dom.js';
import { hasMap } from './play/mapRules.js';
import { FRAME, LAKES, RIVER, STREAMS, TRACKS, WILD, ZONES, landY, tilt } from './valleyLand.js';
import { BOXES, DECK } from './valleyPlan.js';
import { WILD_MAP } from './wild/configWild.js';
import { biomeAt } from './wild/biome.js';
import { BIOME_LOOK } from './wild/configBiome.js';

const { top: TOP, contour: CONTOUR } = WILD ? WILD_MAP : M;
const W = Math.round((FRAME.x1 - FRAME.x0) / UNIT), H = Math.round((FRAME.z1 - FRAME.z0) / UNIT);
/** แผนที่สุ่มกว้างกว่า : ตัวหนังสือกับเส้นทางบนแผ่นใหญ่โตตาม */
const BIG = WILD ? W / WILD_MAP.read : 1;
/** จุดในเกม → จุดบนกระดาษ */
const px = (p) => [(p.x - FRAME.x0) / UNIT, (p.z - FRAME.z0) / UNIT];
const channel = (hex, k) => parseInt(hex.slice(1 + k * 2, 3 + k * 2), 16);
const LOW = [0, 1, 2].map((k) => channel(M.low, k)), HIGH = [0, 1, 2].map((k) => channel(M.high, k));

/** กระดาษแรเงาเนินกับเส้นชั้นความสูง (ครึ่งความละเอียด) */
function relief() {
  const w = W >> 1, h = H >> 1, canvas = document.createElement('canvas'), c = canvas.getContext('2d'); canvas.width = w; canvas.height = h;
  const out = c.createImageData(w, h), band = new Int16Array(w * h);
  for (let j = 0, i = 0; j < h; j++) for (let a = 0; a < w; a++, i++) {
    const x = FRAME.x0 + a * 2 * UNIT, z = FRAME.z0 + j * 2 * UNIT, y = landY(x, z) / UNIT, [gx, gz] = tilt(x, z), t = Math.max(0, Math.min(1, y / TOP));
    band[i] = Math.floor(y / CONTOUR);
    const line = (a && band[i - 1] !== band[i]) || (j && band[i - w] !== band[i]) ? M.line : 1, light = Math.max(0.6, Math.min(1.22, 1 + (gx + gz) * M.shade)) * line;
    const [green, snow] = biomeAt(x, z), P = BIOME_LOOK.paper;
    for (let k = 0; k < 3; k++) { const land = LOW[k] + (HIGH[k] - LOW[k]) * t; out.data[i * 4 + k] = (land + (P.green[k] - land) * green * P.k + (P.snow[k] - land) * snow * P.k) * light; }
    out.data[i * 4 + 3] = 255;
  }
  c.putImageData(out, 0, 0);
  return canvas;
}
const trace = (c, pts) => { c.beginPath(); for (const p of pts) c.lineTo(...px(p)); };
function water(c) {
  c.fillStyle = c.strokeStyle = M.water; c.lineJoin = c.lineCap = 'round';
  for (const l of LAKES) { trace(c, l.pts); c.closePath(); c.fill(); }
  for (const s of [RIVER, ...STREAMS]) { trace(c, s); c.lineWidth = Math.max(3, s[WILD ? s.length >> 1 : 0].half * 2 / UNIT); c.stroke(); }
}
function paths(c) {
  for (const [color, width] of [[M.edge, 7], [M.road, 4]]) for (const t of TRACKS) { trace(c, t.points); c.strokeStyle = color; c.lineWidth = width * Math.sqrt(BIG); c.stroke(); }
  if (WILD) return;
  c.beginPath(); c.moveTo(...px({ x: DECK.x, z: DECK.z0 })); c.lineTo(...px({ x: DECK.x, z: DECK.z1 })); c.strokeStyle = M.ink; c.lineWidth = 6; c.stroke();
}
function town(c) {
  c.fillStyle = M.ink;
  for (const b of BOXES) { const [x, y] = px({ x: b.x - b.w / 2, z: b.z - b.d / 2 }); c.fillRect(x, y, b.w / UNIT, b.d / UNIT); }
  const [a, b] = M.dam.map(([x, z]) => px({ x: x * UNIT, z: z * UNIT })); c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.strokeStyle = M.ink; c.lineWidth = 9; c.stroke(); c.strokeStyle = M.stone; c.lineWidth = 6; c.stroke();
}
let sheet = null;
function forest(c, woods) { c.fillStyle = M.tree; for (const t of woods) { const [x, y] = px(t); c.beginPath(); c.arc(x, y, 1 + t.h * 0.33, 0, 7); c.fill(); } }
function paper(woods) {
  if (sheet) return sheet;
  sheet = document.createElement('canvas'); sheet.width = W; sheet.height = H;
  const c = sheet.getContext('2d'); c.drawImage(relief(), 0, 0, W, H); forest(c, woods); water(c); paths(c); if (!WILD) town(c);
  return sheet;
}

/* ---------- วงเล็กมุมจอ ---------- */
const SIZE = M.pixels, MID = SIZE / 2;
function arrow(c, yaw, view) {
  c.save(); c.translate(MID, MID);
  c.save(); c.rotate(-view); const g = c.createRadialGradient(0, 0, 0, 0, 0, MID * 0.62); g.addColorStop(0, '#fff6d0b0'); g.addColorStop(1, '#fff6d000'); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, MID * 0.62, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45); c.fill(); c.restore();
  c.rotate(Math.PI - yaw); c.beginPath(); c.moveTo(0, -17); c.lineTo(12, 13); c.lineTo(0, 6); c.lineTo(-12, 13); c.closePath();
  c.fillStyle = M.me; c.strokeStyle = '#fff3cc'; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke(); c.fill(); c.restore();
}
function words(c, text, x, y, size) {
  c.font = `700 ${size}px "Noto Sans Thai","Leelawadee UI",sans-serif`; c.textAlign = 'center'; c.lineWidth = 5; c.lineJoin = 'round';
  c.strokeStyle = '#f3e2b4'; c.strokeText(text, x, y); c.fillStyle = M.ink; c.fillText(text, x, y);
}
/** ม้าของเราที่ยืนรออยู่ : อยู่นอกวง = เกาะขอบวงด้านที่ม้าอยู่ */
function horse(c, dx, dy) {
  const d = Math.hypot(dx, dy), k = d > MID - 20 ? (MID - 20) / d : 1, x = MID + dx * k, y = MID + dy * k;
  c.beginPath(); c.arc(x, y, 9, 0, 7); c.fillStyle = '#fffaf0'; c.fill(); c.strokeStyle = M.ink; c.lineWidth = 3; c.stroke();
  words(c, M.horse, x, y - 14, 21);
}
const waiting = (g, where) => { const h = g.beasts?.horse; return h && g.ride !== 'horse' && h.where === where ? h : null; };

/** ui → { box, update() } · แตะวง = กางแผ่นใหญ่ */
export function createMiniMap(m, open) {
  const box = el('button'), canvas = document.createElement('canvas'), c = canvas.getContext('2d'), { g, hero, v } = m; let wide = M.walk, skip = 0;
  box.id = 'p-mini'; box.type = 'button'; box.setAttribute('aria-label', M.open); canvas.width = canvas.height = SIZE; box.append(canvas); box.addEventListener('click', () => { box.blur(); open(); });
  function draw() {
    wide += ((g.ride === 'horse' ? M.ride : M.walk) - wide) * 0.06;
    const k = MID / wide, [x, y] = px(hero.at), at = (p) => { const [a, b] = px(p); return [(a - x) * k, (b - y) * k]; };
    c.fillStyle = M.blank; c.fillRect(0, 0, SIZE, SIZE); c.save(); c.translate(MID, MID); c.scale(k, k); c.drawImage(paper(m.S.woods), -x, -y); c.restore();
    for (const z of ZONES) { const [a, b] = at(z); if (Math.hypot(a, b) < MID * 0.86) words(c, z.name, MID + a, MID + b, 23); }
    const h = waiting(g, m.S.id); if (h && Math.hypot(...at(h)) > M.apart) horse(c, ...at(h));   // ยืนข้างกันอยู่แล้ว ไม่ต้องบอก
    arrow(c, hero.yaw, v.cam.yaw); words(c, M.north, MID, 26, 25);
  }
  return { box, update() { box.hidden = !hasMap(g); if (!box.hidden && !(skip = (skip + 1) % 2)) draw(); } };
}

/* ---------- แผ่นใหญ่ ---------- */
function name(z) {
  const [x, y] = px(z), tx = Math.max(95 * BIG, Math.min(W - 95 * BIG, x)), down = y < 46 * BIG, [a, b] = down ? [34, 56] : [-14, 26];   // ชิดขอบบน = ชื่ออยู่ใต้จุด
  return `<circle cx="${x}" cy="${y}" r="${6 * BIG}" fill="${M.ink}"/><g stroke="#f3e2b4" stroke-width="${5 * BIG}" paint-order="stroke" stroke-linejoin="round" fill="${M.ink}"><text x="${tx}" y="${y + a * BIG}" font-size="${25 * BIG}">${z.name}</text><text x="${tx}" y="${y + b * BIG}" font-size="${18 * BIG}">${z.th}</text></g>`;
}
const pin = (p, text, fill) => { const [x, y] = px(p); return `<g transform="translate(${x} ${y}) scale(${BIG})"><g class="here"><path d="M0 0C-16 -20 -13 -38 0 -38S16 -20 0 0Z" fill="${fill}" stroke="#fff3cc" stroke-width="2"/><circle cy="-25" r="5" fill="#fff3cc"/></g><text y="-46" font-size="20" fill="${fill}" stroke="#f3e2b4" stroke-width="5" paint-order="stroke">${text}</text></g>`; };
/** ตัววาดการ์ดแผนที่ให้ hud.paint */
export const createValleyPaper = (m) => ({ box, close }) => {
  const h = waiting(m.g, m.S.id), land = `<image href="${paper(m.S.woods).toDataURL('image/jpeg', 0.9)}" width="${W}" height="${H}"/><rect width="${W}" height="${H}" fill="none" stroke="${M.ink}" stroke-width="8"/>`;
  box.replaceChildren(el('div', 'pm', svg('p-paper', `-10 -10 ${W + 20} ${H + 20}`, land + ZONES.map(name).join('') + (h ? pin(h, M.horse, M.ink) : '') + pin(m.hero.at, M.here, M.me))), button('pb-strap', close, M.fold));
};
