// treeWork.js — ตรรกะล้วนของงานตัดต้นไม้ทีละจังหวะ : บาก → ฟันหลัง → ริดกิ่ง → ตัดท่อน → (ผ่าฟืน) · ไม่แตะ DOM / three
// สัญญาเดียวกับ bedWork : nextJob / doJob / looks · tree = { dia, p, c, s, x?, z?, dir? }
//   dia ซม. · p = จังหวะที่ทำแล้ว · c = ทางที่เลือกตอนตัดท่อน ('short'|'long') · s = ท่อนสั้นที่ผ่าแล้ว · dir = ทิศที่ต้นล้ม (เรเดียน)
// tools = { axe, saw, wedge } (true = มี) · ของที่ได้ (gain) เป็นชื่อตาม WOOD_ITEM · logG เป็นวัตถุในโลก (WOOD_WORLD)
import { CUT, TREE_CLASS, WOOD_RECIPE, WOOD_RULE } from './configWood.js';

const rnd = (n) => Math.round(n * 1e6) / 1e6;
const SPLIT = WOOD_RECIPE.split;

/** ชั้นของต้นไม้จากเส้นผ่านศูนย์กลาง (ซม.) */
export function classOf(dia) {
  let found = TREE_CLASS[0];
  for (const c of TREE_CLASS) if (dia >= c.from) found = c;
  return found;
}

const stepsOf = (tree) => classOf(tree.dia).steps;
const progOf = (tree) => Math.min(stepsOf(tree).length, Math.max(0, tree.p | 0));

/** ต้นไม้ใหม่ยังยืนอยู่ */
export const fresh = (dia, at = {}) => ({ dia, p: 0, c: null, s: 0, ...at });

/** เหตุที่ลงมือไม่ได้ : 'giant' | ชื่อเครื่องมือที่ขาด ('axe'|'saw'|'wedge') | null = ทำได้ */
export function blockedBy(tree, tools = {}) {
  const cls = classOf(tree.dia);
  if (cls.giant) return 'giant';
  return cls.need.find((t) => !tools[t]) ?? null;
}

/** ท่อนสั้นทั้งหมดที่ได้จากต้นนี้ (ใช้นับว่าผ่าได้อีกกี่ท่อน) */
const shortCount = (tree) => classOf(tree.dia).gain.buck?.short?.logS ?? 0;
const done = (tree) => progOf(tree) >= stepsOf(tree).length;
const canSplit = (tree) => done(tree) && tree.c === 'short' && (tree.s | 0) < shortCount(tree);

/** จุดยืนตัด : บากยืนฝั่งที่ต้นจะล้ม · ฟันหลังยืนฝั่งตรงข้าม · ที่เหลือยืนข้างโคน · หันหน้าเข้าต้น (yaw แบบ bedWork) */
function standAt(tree, kind) {
  if (!Number.isFinite(tree.x) || !Number.isFinite(tree.z)) return undefined;
  const back = kind === 'back' || kind === 'sawBack', a = (tree.dir ?? 0) + (back ? Math.PI : kind === 'notch' ? 0 : Math.PI / 2);
  const d = WOOD_RULE.standOff;
  return { x: rnd(tree.x + Math.sin(a) * d), z: rnd(tree.z + Math.cos(a) * d), yaw: rnd(Math.atan2(Math.sin(a + Math.PI), Math.cos(a + Math.PI))) };
}

const splitJob = (tree) => ({ step: progOf(tree), kind: 'split', anim: SPLIT.anim, ms: SPLIT.ms, power: SPLIT.power, stand: standAt(tree, 'split') });

/** งานถัดไป · null = ไม่มี (เสร็จ · ต้นยักษ์ · ขาดเครื่องมือ) · choice 'split' = ขอผ่าท่อนสั้นที่ตัดแล้ว */
export function nextJob(tree, choice, tools = {}) {
  if (blockedBy(tree, tools)) return null;
  const step = progOf(tree), steps = stepsOf(tree);
  if (step >= steps.length) return choice === 'split' && canSplit(tree) ? splitJob(tree) : null;
  const kind = steps[step], w = CUT[kind];
  return { step, kind, anim: w.anim, ms: w.ms, power: w.power, ...(classOf(tree.dia).choose === kind && { choose: w.choose }), stand: standAt(tree, kind) };
}

function gainOf(tree, job, choice) {
  const g = classOf(tree.dia).gain[job.kind];
  if (!g) return {};
  return { ...(job.choose ? g[choice] : g) };
}

function doSplit(tree) {
  tree.s = (tree.s | 0) + 1;
  return { prog: progOf(tree), gain: { ...SPLIT.out }, spend: { ...SPLIT.use }, done: true };
}

/** ทำงานหนึ่งจังหวะให้เสร็จ → { prog, gain, spend?, done, blocked? } · blocked = 'giant'|เครื่องมือ|'choice'|'done'
 *  จังหวะตัดท่อนต้องเลือก choice ('short'|'long') · ผ่าฟืนส่ง 'split' (spend = ท่อนที่หมดไป) */
export function doJob(tree, choice, tools = {}) {
  const stop = blockedBy(tree, tools);
  if (stop) return { prog: progOf(tree), gain: {}, done: false, blocked: stop };
  const job = nextJob(tree, choice, tools);
  if (!job) return { prog: progOf(tree), gain: {}, done: done(tree), blocked: 'done' };
  if (job.kind === 'split') return doSplit(tree);
  if (job.choose && !job.choose.includes(choice)) return { prog: progOf(tree), gain: {}, done: false, blocked: 'choice' };
  tree.p = job.step + 1;
  if (job.choose) tree.c = choice;
  return { prog: tree.p, gain: gainOf(tree, job, choice), done: done(tree) };
}

/** ท่อนที่นอนอยู่หลังตัดจบ : { kind, n } (n ลดลงเมื่อผ่าฟืน) · ยังไม่จบ/ไม่มีท่อน = null */
function logsOf(tree, cls) {
  const last = cls.gain[cls.steps[cls.steps.length - 1]];
  const sel = cls.choose ? last?.[tree.c] : last;
  const [kind, count] = Object.entries(sel ?? {}).find(([k]) => k !== 'stick') ?? [];
  const left = kind === 'logS' ? count - (tree.s | 0) : count;
  return kind && left > 0 ? { kind, n: left } : null;
}

/** ชิ้นที่ต้องแสดง : ยืน/บากแล้ว/ล้มแล้ว/ริดแล้ว/ตัดจบ(เหลือตอ) · logs = ท่อนที่นอนอยู่ */
export function looks(tree) {
  const cls = classOf(tree.dia), p = progOf(tree), steps = cls.steps, ended = !cls.giant && p >= steps.length;
  return {
    standing: p < cls.fell || cls.giant, notched: p >= 1, fallen: !cls.giant && p >= cls.fell,
    limbed: steps.includes('limb') ? p > steps.indexOf('limb') : p >= cls.fell, stump: ended,
    logs: ended ? logsOf(tree, cls) : null,
  };
}
