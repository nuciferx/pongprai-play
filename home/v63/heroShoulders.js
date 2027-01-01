// heroShoulders.js — ไหล่ตั้งไม่ห่อ (ตรรกะล้วน ไม่รู้จัก three/DOM) : ท่าจากคลังกดไหปลาร้าลงและงุ้มหน้า ไฟล์นี้ดึงกลับทุกท่าตอนโหลด
// ใช้กับท่าใหม่ทุกไฟล์เอง ไม่ต้องแก้ไฟล์ท่า · ตัวเลขอยู่ใน hero_frame.json ช่อง square · ทุกมุมคิดเทียบกับอก (Spine2) ในท่าพัก
const HOLD = 'Spine2', SIDES = Object.freeze([['Left', 1], ['Right', -1]]), DEG = Math.PI / 180, STRETCH = 0.999;

/* ---------- เวกเตอร์กับการหมุน ---------- */
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const unit = (v) => { const n = Math.hypot(...v) || 1; return v.map((x) => x / n); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const inverse = ([x, y, z, w]) => [-x, -y, -z, w];
const mul = ([x, y, z, w], [X, Y, Z, W]) => [w * X + x * W + y * Z - z * Y, w * Y - x * Z + y * W + z * X, w * Z + x * Y - y * X + z * W, w * W - x * X - y * Y - z * Z];
const turn = (q, v) => mul(mul(q, [...v, 0]), inverse(q)).slice(0, 3);
/** การหมุนสั้นสุดจากทิศ a ไป b */
const arc = (a, b) => { const [p, q] = [unit(a), unit(b)]; return unit([...cross(p, q), 1 + dot(p, q)]); };
const about = (axis, deg) => [...axis.map((v) => v * Math.sin(deg * DEG / 2)), Math.cos(deg * DEG / 2)];

/** การหมุนของกระดูก id ในท่าพัก เทียบกับตัวละคร */
function restTurn(bones, id) {
  let q = [0, 0, 0, 1];
  for (let b = bones.findIndex((x) => x.name === id); b >= 0; b = bones[b].parent) q = mul(unit(bones[b].quat), q);
  return q;
}

/** กระดูกแขนข้างหนึ่ง : ลำดับในรายการ */
const armOf = (bones, side) => ['Shoulder', 'Arm', 'ForeArm', 'Hand'].map((part) => bones.findIndex((b) => b.name === side + part));

/** ระยะที่ผิวและข้อขยับ : [ไหปลาร้า, แขน] · sign = ฝั่งของตัว */
const shifts = ({ wide, drop }, sign) => [[0, -drop, 0], [sign * wide, -drop, 0]];

/** ข้อไหล่กว้างขึ้นและลดระดับในท่าพัก → รายการกระดูกใหม่ */
export function widenBones(bones, { square }) {
  const out = bones.slice(), chest = inverse(restTurn(bones, HOLD));
  for (const [side, sign] of SIDES) {
    const [shoulder, arm] = armOf(bones, side), [low, far] = shifts(square, sign), local = inverse(restTurn(bones, bones[shoulder].name));
    out[shoulder] = { ...bones[shoulder], pos: add(bones[shoulder].pos, turn(chest, low)) };
    out[arm] = { ...bones[arm], pos: add(bones[arm].pos, turn(local, add(far, low, -1))) };
  }
  return out;
}

const bell = (d, size) => Math.exp(-((d / size) ** 2)), ramp = (v, [a, b]) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

/** ลำตัวทรงวี : จุดในท่าพัก → ระยะที่ขยับออกข้าง (อกออก เอวเข้า) */
const taper = (x, y, { chest, waist }) => Math.sign(x) * chest.push * bell(y - chest.y, chest.span) * ramp(Math.abs(x), chest.x) - x * waist.pull * bell(y - waist.y, waist.span);

/** ผิวหนึ่งชุด (ตัวหรือเสื้อผ้า) → ชุดใหม่ที่ตามข้อไหล่และทรงลำตัว · ใช้สูตรเดียวทุกชั้น เสื้อจึงไม่ทะลุกัน */
export function squareBody(o, { bones, frame }) {
  if (!frame?.square) return o;
  const { square } = frame, move = bones.map(() => null), pos = o.pos.slice();
  for (const [side, sign] of SIDES) bones.forEach((b, i) => { if (b.name.startsWith(side) && /Shoulder|Arm|Hand/.test(b.name)) move[i] = shifts(square, sign)[b.name === `${side}Shoulder` ? 0 : 1]; });
  for (let v = 0; v < pos.length / 3; v++) {
    let sum = 0, limb = 0; const d = [0, 0, 0];
    for (let k = v * 4; k < v * 4 + 4; k++) { const w = o.w[k], m = move[o.idx[k]]; sum += w; if (m) { limb += w; for (let i = 0; i < 3; i++) d[i] += m[i] * w; } }
    const [x, y] = [o.pos[v * 3] / 1e4, o.pos[v * 3 + 1] / 1e4]; sum ||= 1;
    pos[v * 3] += Math.round((d[0] / sum + taper(x, y, square) * (1 - limb / sum)) * 1e4); pos[v * 3 + 1] += Math.round(d[1] / sum * 1e4);
  }
  return { ...o, pos };
}

/** ทิศไหปลาร้าที่ตกหรืองุ้มเกินเกณฑ์ → ดึงกลับ เหลือส่วนเกินแค่ keep (ท่ายกแขนไม่ถูกแตะ) */
function squared(dir, sign, { up, fore, keep }) {
  const d = unit(dir), ease = (v, edge) => edge + (v - edge) * keep;
  let e = Math.asin(d[1]) / DEG, f = Math.atan2(d[2], d[0] * sign) / DEG;
  if (e < up) e = ease(e, up);
  if (f > fore) f = ease(f, fore);
  return [sign * Math.cos(e * DEG) * Math.cos(f * DEG), Math.sin(e * DEG), Math.cos(e * DEG) * Math.sin(f * DEG)];
}

/** แขนสองท่อนจากไหล่ a ให้มืออยู่ที่ hand เดิม ศอกชี้ทางเดิม → [ศอก, มือ] */
function reach(a, elbow, hand, upper, fore) {
  const way = add(hand, a, -1), d = Math.min(Math.hypot(...way), (upper + fore) * STRETCH), dir = unit(way), side = add(elbow, a, -1);
  const pole = unit(add(side, dir, -dot(side, dir))), c = Math.min(1, Math.max(-1, (upper * upper + d * d - fore * fore) / (2 * upper * d)));
  return [add(add(a, dir, upper * c), pole, upper * Math.sqrt(1 - c * c)), add(a, dir, d)];
}

/** แขนข้างหนึ่งของหนึ่งเฟรม : q = การหมุนสี่ข้อ (เทียบพ่อแม่) → สี่ข้อใหม่ · free = แขนแกว่งอิสระ (มือตามไหล่) ไม่ใช่ = มืออยู่ที่เดิม */
function squareArm(q, was, now, chest, sign, square, free) {
  const [q1, q2, q3, q4] = q.reduce((all, x) => [...all, all.length ? mul(all.at(-1), x) : x], []);
  const elbow = add(add(was[0], turn(q1, was[1])), turn(q2, was[2])), hand = add(elbow, turn(q3, was[3]));
  const dir = turn(q1, was[1]), to = turn(inverse(chest), squared(turn(chest, dir), sign, square));
  const n1 = mul(arc(dir, to), q1), a = add(now[0], turn(n1, now[1]));
  let n2 = q2, n3 = q3;
  if (!free) {
    const [e, h] = reach(a, elbow, hand, Math.hypot(...now[2]), Math.hypot(...now[3]));
    n2 = mul(arc(turn(q2, now[2]), add(e, a, -1)), q2); n3 = mul(arc(turn(q3, now[3]), add(h, e, -1)), q3);
  }
  return [n1, mul(inverse(n1), n2), mul(inverse(n2), n3), mul(inverse(n3), q4)];
}

/** คลิปหนึ่งท่า → คลิปใหม่ที่ไหล่ตั้งและคอไม่ยื่น · skin.unwide = กระดูกก่อนขยายไหล่ */
export function squareClip(clip, name, { bones, unwide, frame }) {
  if (!frame?.square) return clip;
  const { square } = frame, chest = restTurn(bones, HOLD), free = square.free.includes(name), at = (id) => bones.findIndex((b) => b.name === id);
  const arms = SIDES.map(([side, sign]) => { const list = armOf(bones, side); return { list, sign, was: list.map((i) => unwide[i].pos), now: list.map((i) => bones[i].pos) }; });
  const back = about(turn(inverse(chest), [1, 0, 0]), -square.neck), neck = at('Neck'), head = at('Head');
  const read = (row, i) => unit(row.slice(i * 4, i * 4 + 4)), write = (row, i, q) => q.forEach((v, k) => { row[i * 4 + k] = v * 1e4; });
  const q = clip.q.map((was) => {
    const row = was.slice(), n = read(was, neck), m = mul(back, n);
    write(row, neck, m); write(row, head, mul(inverse(m), mul(n, read(was, head))));   // หน้ายังมองทางเดิม
    for (const a of arms) squareArm(a.list.map((i) => read(was, i)), a.was, a.now, chest, a.sign, square, free).forEach((v, k) => write(row, a.list[k], v));
    return row;
  });
  return { ...clip, q };
}

export const squareClips = (clips, skin) => Object.fromEntries(Object.entries(clips).map(([name, c]) => [name, squareClip(c, name, skin)]));
