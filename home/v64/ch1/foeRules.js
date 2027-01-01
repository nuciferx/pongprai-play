// foeRules.js — สมองของคนเฝ้าลัง : งัดลัง → หันดู → เตือน → ขวาง → ผลัก → สู้ → ตั้งหลัก → หนีหรือยอมแพ้ · เดินทีละ tick 1/60 จาก huntingWorld.js · ตรรกะล้วน สุ่มจากเลขในเซฟ
// เซฟ : g.sites.hunting.foe = { x, z, yaw, life, mad (เคยมีเรื่องกันแล้ว), fwd (ล้มคว่ำ), beat (กำลังหนีหรือยอมแพ้ โหลดกลับมาหนีต่อ), shoved, n (ครั้งที่ตี), wound: { level, left } | null, end: null | 'gone' | 'dead', day, crate: เปิดแล้ว }
// env = { g, S, box, hero(): {x,z}, brace(): { yaw, t } | null, gun(): { yaw } | null, solids: [{x,z,r}] } · T = { crouch, covered, moving, running, work } ของ tick นี้
// เหตุการณ์ : { type:'foe-say', key } · { type:'hurt', kind, … } (ผู้เรียกหักชีวิตเรา) · { type:'foe-swing' } · { type:'parry' } · { type:'foe-hit', level, x, z } · { type:'foe-end', end }
import { rng } from '../animalWander.js';
import { blockedAt } from '../huntingEscape.js';
import { CRATE_KIND, FOE as F, FOE_BODY, FOE_ID, FOE_SPOT as AT, GUARD } from './configFoe.js';
import { WOUND } from './configWound.js';

const DT = 1 / 60, RAD = Math.PI / 180, EDGE = 47;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const num = (v, d) => (Number.isFinite(v) ? v : d);
/** โหมดที่ถือว่ากำลังเอาเรื่อง */
const HOSTILE = Object.freeze(['shove', 'close', 'swing', 'back', 'stun', 'hold']), BEATEN = Object.freeze(['flee', 'yield']), FIGHTING = Object.freeze(['close', 'swing', 'back', 'stun']);

/** อ่านเซฟแล้วซ่อมค่าเพี้ยน · ไม่มี = คนใหม่ที่ข้างลัง */
export function fixFoe(raw) {
  const o = raw && typeof raw === 'object' ? raw : {}, w = o.wound, end = ['gone', 'dead'].includes(o.end) ? o.end : null;
  const wound = w && [1, 2].includes(w.level) && Number.isFinite(w.left) ? { level: w.level, left: w.left } : null;
  return { x: num(o.x, AT.post.x), z: num(o.z, AT.post.z), yaw: num(o.yaw, yawTo(AT.post, AT.crate)), life: Math.min(F.life, num(o.life, F.life)), mad: !!o.mad, fwd: !!o.fwd, beat: !!o.beat, shoved: !!o.shoved, n: Math.max(0, Math.floor(num(o.n, 0))), wound, end, day: num(o.day, 0), crate: !!o.crate };
}

export function createFoe(env) {
  const { g, S, box } = env, s = box.foe = fixFoe(box.foe);
  /** ตัวที่อาวุธของเราเห็น : หน้าตาเดียวกับสัตว์ในทุ่ง */
  const body = { id: FOE_ID, kind: FOE_BODY.kind, def: FOE_BODY, state: 'watch', lift: 0, speed: 0, get x() { return s.x; }, get z() { return s.z; }, get yaw() { return s.yaw; } };
  const m = { mode: 'work', t: 0, far: 0, near: 0, poise: 0, rest: 0, aim: 0, done: false, out: null, stuck: 0, moved: 'stand', hit: null, shot: false, bold: 0, seen: 0, later: [], turns: 0, told: {} };
  let T = {}, ev = [];
  const hero = () => env.hero(), away = () => dist(s, hero()), atCrate = () => dist(AT.crate, hero());
  const say = (key) => { ev.push({ type: 'foe-say', key, n: m.told[key] = (m.told[key] ?? -1) + 1 }); };
  const go = (mode) => { m.mode = mode; m.t = 0; m.far = m.near = 0; m.done = false; m.turns++; s.beat = BEATEN.includes(mode) || (mode === 'stun' && m.shot); };

  /* ---------- ขยับตัว ---------- */
  /** ชิดตัวเราอยู่แล้ว : ก้าวที่ห่างออกไปได้เสมอ · ตอนหนีเบียดตัวเราออกไปได้ (ไม่ถูกหนีบคาลัง) */
  const clear = (p) => { const d = dist(p, hero()); return d >= (m.mode === 'flee' ? 0.16 : 0.34) || d > away() + 1e-6; };
  const open = (p) => !blockedAt(S, FOE_BODY.radius, p, EDGE) && env.solids.every((c) => dist(c, p) >= c.r + FOE_BODY.radius) && clear(p);
  function face(to, speed = F.turn) { const d = wrap(yawTo(s, to) - s.yaw), max = speed * DT; s.yaw = wrap(s.yaw + Math.max(-max, Math.min(max, d))); }
  /** ก้าวไปหา to · เจอของขวางเบี่ยงออกข้าง · false = ไปไม่ได้เลย */
  function walk(to, speed) {
    const d = dist(s, to), step = Math.min(speed * DT, d), base = yawTo(s, to); body.speed = 0;
    if (d < 0.02) return true;
    for (const off of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1]) {
      const p = { x: s.x + Math.sin(base + off) * step, z: s.z + Math.cos(base + off) * step };
      if (open(p)) { s.x = p.x; s.z = p.z; body.speed = speed; return true; }
    }
    return false;
  }

  /* ---------- รับรู้ ---------- */
  function sensed() {
    const d = away();
    return d <= (T.covered && T.crouch ? F.seeLow : F.see) || (T.running && d <= F.hear);
  }
  const robbing = () => T.work === CRATE_KIND;
  function gunOnMe() { const a = env.gun(); return !!a && away() <= F.gun.far && Math.abs(wrap(yawTo(hero(), s) - a.yaw)) <= F.gun.arc * RAD; }
  /** ถอยไปไกลพอและนานพอ */
  function left() { m.far = atCrate() > F.leave ? m.far + DT : 0; return m.far >= F.calm; }
  function scared() { say(away() <= F.gun.near ? 'beg' : 'quit'); if (away() <= F.gun.near) go('yield'); else run(); }
  function run() { m.out = null; go('flee'); }
  /** เจ็บหนักหรือแผลลึกยังเปิด : หนีกะเผลก */
  const lame = () => s.life <= F.yieldAt || (s.wound?.level === 2 && s.wound.left > 0);

  /* ---------- ต่อสู้ ---------- */
  const within = (reach, arc) => away() <= reach && Math.abs(wrap(yawTo(s, hero()) - s.yaw)) <= (arc / 2) * RAD;
  function guarded() { const b = env.brace(); return !!b && b.t >= GUARD.from && b.t <= GUARD.to && Math.abs(wrap(yawTo(hero(), s) - b.yaw)) <= (GUARD.arc / 2) * RAD ? b : null; }
  function land(kind) {
    const b = guarded(), d = away() || 1, push = { dirX: (hero().x - s.x) / d, dirZ: (hero().z - s.z) / d };
    if (b && kind === 'club') { ev.push({ type: 'parry', armed: b.armed, x: s.x, z: s.z, ...push }); stun(b.armed ? GUARD.armed : GUARD.bare); return; }
    ev.push({ type: 'hurt', id: FOE_ID, kind: b ? 'braced' : kind, x: s.x, z: s.z, loss: kind === 'club' ? F.swing.energy : 0, ...push });
  }
  function stun(secs) { m.rest = secs; m.poise = F.poise; go('stun'); }
  const roll = () => rng((Math.imul(s.n + 1, 73856093) ^ Math.imul(g.day ?? 1, 19349663)) >>> 0)();
  function blow(P, kind) {
    if (!m.done && m.t >= P.hit) { m.done = true; if (kind === 'club') ev.push({ type: 'foe-swing', x: s.x, z: s.z }); if (within(P.reach, P.arc ?? 100)) land(kind); }
    return m.t >= P.end;
  }

  const MODES = {
    work() {
      if (dist(s, AT.post) > 0.08) { face(AT.post); walk(AT.post, F.step); m.moved = 'step'; } else { face(AT.crate); m.moved = 'work'; }
      if (s.crate) return run();
      if (sensed()) { if (atCrate() <= F.warnAt + 1) say(s.mad ? 'again' : 'who'); go('look'); }
    },
    look() {
      face(hero());
      if (m.t < F.look) return;
      if (atCrate() <= F.warnAt) { if (!s.mad) say('warn'); go('warn'); } else if (!sensed() && left()) go('work');
    },
    warn() {
      face(hero());
      if (atCrate() <= F.barAt || robbing()) { m.near += DT; if (m.near > 0.35) { say(s.mad ? 'mad' : 'bar'); go(s.mad ? 'close' : 'bar'); } return; }
      m.near = 0; if (left()) { say('calm'); go('work'); }
    },
    /** ยืนคั่นระหว่างเรากับลัง : อยู่เฉย ๆ ไม่โดนตี */
    bar() {
      const d = atCrate() || 1, k = Math.min(0.62, Math.max(0.42, d - 0.4)) / d, spot = { x: AT.crate.x + (hero().x - AT.crate.x) * k, z: AT.crate.z + (hero().z - AT.crate.z) * k };
      face(hero()); if (dist(s, spot) > 0.1 && away() > F.crowd) { walk(spot, F.step); m.moved = 'step'; }
      m.near = away() <= F.crowd ? m.near + DT : 0;
      if (robbing()) { face(hero()); walk(hero(), F.step * F.rush); m.moved = 'step'; if (s.shoved) { s.mad = true; say('mad'); return go('close'); } }
      if ((robbing() || m.near >= F.patience) && away() <= F.shove.from + 0.12) { say('shove'); return go('shove'); }
      if (atCrate() > F.warnAt) go('warn');
    },
    shove() { if (m.t < 0.2) face(hero()); if (blow(F.shove, 'shove')) { s.shoved = true; go(s.mad ? 'close' : 'bar'); } },
    /** เข้าหา : ไม่ไล่พ้นเขตลัง */
    close() {
      face(hero());
      if (dist(s, AT.crate) > F.leash || atCrate() > F.leash + 0.9) return go('hold');
      if (away() <= F.swing.from && within(F.swing.from, 50)) { s.n++; return go('swing'); }
      walk(hero(), F.step * F.rush); m.moved = 'step';
    },
    swing() { if (m.t <= F.swing.aim) face(hero()); if (blow(F.swing, 'club')) { m.rest = F.rest.back + F.rest.min + roll() * F.rest.more; go('back'); } },
    back() {
      face(hero());
      if (m.t < F.rest.back) { const d = away() || 1; walk({ x: s.x + (s.x - hero().x) / d, z: s.z + (s.z - hero().z) / d }, F.back); m.moved = 'back'; }
      if (m.t >= m.rest) go('close');
    },
    stun() { if (m.t >= m.rest) lastLegs(m.shot) || go(s.mad ? 'close' : 'bar'); },
    /** สุดเขต : ยืนคุม เราเข้ามาใหม่ก็สู้ต่อ ไปไกลก็เลิก */
    hold() {
      face(hero());
      if (dist(s, AT.crate) > F.leash - 0.6) { walk(AT.crate, F.back); m.moved = 'back'; }
      if (atCrate() < F.leash - 0.4) return go('close');
      if (left()) { say('calm'); go('work'); }
    },
    flee() {
      m.out ??= escape();
      const was = { x: s.x, z: s.z }; face(m.out, 9); const pace = lame() ? F.limp : F.run; walk(m.out, pace); m.moved = lame() ? 'limp' : 'run';
      m.stuck = dist(was, s) < pace * DT * 0.3 ? m.stuck + DT : 0;
      if (m.stuck > 0.8 && away() < 1.2) { m.stuck = 0; say('beg'); return go('yield'); }
      if (dist(s, m.out) < 0.4) m.out = escape();
      if (away() > F.gone) finish('gone');
    },
    yield() { face(hero(), 2); if (m.t >= F.beg || (m.t > 1.4 && away() > 1.7)) { say('spared'); run(); } },
  };
  /** ทางหนีที่พาออกห่างจากเราที่สุด */
  function escape() {
    const from = yawTo(hero(), s), list = AT.out.filter((p) => dist(p, s) > 2).map((p) => ({ p, off: Math.abs(wrap(yawTo(s, p) - from)) }));
    return list.sort((a, b) => a.off - b.off)[0].p;
  }
  /** hit = โดนยิงมา : ไม่สู้ต่อไม่ว่าเหลือชีวิตเท่าไร */
  function lastLegs(hit = false) {
    if (s.life > F.quit && !hit) return false;
    if (s.life <= F.yieldAt && away() <= 1.5) { say('beg'); go('yield'); } else { say(hit ? 'hurt' : 'quit'); run(); }
    m.shot = false; return true;
  }
  function finish(end) { s.end = end; s.fwd = end === 'dead' && m.hit === 'rear'; s.day = g.day ?? 0; body.state = 'taken'; body.speed = 0; go(end); ev.push({ type: 'foe-end', end, x: s.x, z: s.z }); }
  function bleed() {
    const w = s.wound; if (!w || w.left <= 0) return;
    w.left -= DT; s.life -= WOUND.bleed.rate[w.level] * DT;
    if (s.life <= 0) finish('dead');
  }

  if (s.end) body.state = 'taken';
  else if (s.beat || s.life <= F.quit) m.mode = 'flee';
  return {
    body, state: s,
    alive: () => !s.end,
    hostile: () => !s.end && HOSTILE.includes(m.mode), beaten: () => !s.end && BEATEN.includes(m.mode),
    /** ให้ภาพ : act = ท่าที่ควรเล่น · turn เปลี่ยน = เริ่มท่าใหม่ · hit = โดนจากทางไหน */
    view: () => ({ mode: s.end ?? m.mode, moved: m.moved, turn: m.turns, hit: m.shot ? 'shot' : m.hit, fwd: s.fwd, speed: body.speed, x: s.x, z: s.z, yaw: s.yaw }),
    tick(now) {
      if (s.end) return [];
      T = now; ev = m.later.splice(0); m.t += DT; m.bold -= DT; m.poise -= DT; body.speed = 0; m.moved = 'stand';
      m.seen = gunOnMe() ? m.seen + DT : 0;
      if (!BEATEN.includes(m.mode) && m.mode !== 'stun' && m.bold <= 0 && m.seen >= F.gun.see) scared();
      MODES[m.mode](); if (!s.end) bleed();
      return ev;
    },
    /** โดนอาวุธ : life ชีวิต · level แผล · stun วินาที → { killed: false (คนไม่กลายเป็นซากสัตว์), ev } */
    struck({ life, level, secs, shot = false }) {
      if (s.end) return { killed: false, ev: [] };
      ev = []; s.life -= life; s.mad = true; m.bold = 0;
      if (level) s.wound = { level: Math.max(level, s.wound?.left > 0 ? s.wound.level : 0), left: WOUND.bleed.secs };
      m.hit = side(); m.shot = shot; ev.push({ type: 'foe-hit', level, x: s.x, z: s.z });
      if (s.life <= 0) finish('dead'); else if (m.mode === 'yield') lastLegs(shot); else if (m.mode !== 'flee' && (shot || m.poise <= 0)) stun(secs); else if (m.mode !== 'flee' && m.mode !== 'stun' && m.mode !== 'swing' && !lastLegs() && !HOSTILE.includes(m.mode)) go('close');
      return { killed: false, ev };
    },
    /** เสียงดังที่ L ไปไกล radius */
    hear(L, radius) { if (!s.end && radius >= F.noise && dist(L, s) <= radius && !BEATEN.includes(m.mode)) { ev = []; run(); } },
    /** เราเหนี่ยวไกแล้วไม่ลั่น ใกล้ ๆ เขา : ยังแข็งแรงก็ฉวยจังหวะเข้าใส่ เจ็บหนักก็หนี · จ่อไกลเขาไม่ทันรู้ */
    dry() {
      if (s.end || m.mode === 'flee' || away() > F.dare) return;
      if (m.bold <= 0) { const n = m.told.empty = (m.told.empty ?? -1) + 1; m.later.push({ type: 'foe-say', key: 'empty', n }); }
      m.bold = F.bold;
      if (s.life <= F.quit || atCrate() > F.leash) return run();
      s.mad = true; if (!FIGHTING.includes(m.mode)) go('close');   // สู้อยู่แล้ว : คลิกรัวไม่ตัดท่าตีของเขา
    },
    /** ลังถูกเปิด */
    robbed() { s.crate = true; },
  };
  /** โดนจากด้านไหนของตัวเขา */
  function side() {
    const a = wrap(yawTo(s, hero()) - s.yaw);
    return Math.abs(a) < 0.8 ? 'front' : Math.abs(a) > 2.3 ? 'rear' : a > 0 ? 'left' : 'right';
  }
}
