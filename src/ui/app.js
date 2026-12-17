// app.js — เชื่อม sim + render + ui : fixed timestep ตาม GAME_META · ปุ่มความเร็ว · หยุดเมื่อแท็บถูกซ่อน
// state ของแอปอยู่ใน S ก้อนเดียว · UI อ่านโลกผ่าน buildRenderSnapshot เท่านั้น และเปลี่ยนโลกผ่าน stepTick / command (I5)
import { BUILD, DAILY_PHASES, GAME_META, PATH_B, PEN } from '../sim/gameDb.js';
import { createWorld, deserialize, isPathB, isProto, isTown, realSecPerDayOf, serialize } from '../sim/state.js';
import { command, stepTick } from '../sim/step.js';
import { hexDist } from '../sim/map.js';
import { buildRenderSnapshot, buildWorldSummary, tileCard } from '../sim/summary.js';
import { createIsoView } from '../render/isoMap.js';
import { createWorld3dView } from '../render/world3d.js';
import { viewItem } from '../render/buildings3d.js';
import { createHud } from './hud.js';
import { createBuildMenu, createCampPicker } from './buildMenu.js';
import { createModal, createSiteSheet, showChronicle, showExtinct, showHeir, showProtoEnd, showProtoIntro, showRename, showResource, showStagePass, showStart, showSubAsk, showTownDeep, showTownEnd, showTownFound, showTownIntro } from './modal.js';
import { setHostileTribe, setPlaceOverlay } from '../render/entities.js';
import { PIONEER_UI, REASON_TEXT, REASON_UNKNOWN, TITLE, UI } from './strings.js';

const MOUNT = { map: 'map', hud: 'hud-top-left', hudRight: 'hud-top-right', policy: 'policy-root', modal: 'modal-root', build: 'build-root', sheet: 'sheet-root' };
const BUTTON_PRIMARY = 0;
/** ?view=3d = วาดด้วยมุมมอง 3D (ค่าเริ่มต้น 2D) */
const VIEW_PARAM = { key: 'view', threeD: '3d' };
/** ช่องเซฟ = โลกที่เลือกเล่นได้ (คีย์เดียวกับ START_UI.worlds) : mapV + ruleset ของ sim · key = คีย์ใน localStorage (ที่เดียว) แยกกันทุกโลก เล่นโลกหนึ่งไม่ทับเซฟอีกโลก */
const SLOTS = Object.freeze({
  town: { mapV: PATH_B.mapV, ruleset: PATH_B.id, town: true, key: 'pongprai.save.town' },   // ต้นแบบเมืองกับซาก (TOWN)
  five: { mapV: PATH_B.mapV, ruleset: PATH_B.id, proto: true, key: 'pongprai.save.five' },   // ต้นแบบ 5 วัน (PROTO)
  classic: { mapV: 1, key: 'pongprai.save' },
  big: { mapV: 2, key: 'pongprai.save.v2' },
  pathb: { mapV: PATH_B.mapV, ruleset: PATH_B.id, key: 'pongprai.save.pathb' },
});
/** ?world=2 = หุบเขาใหญ่ (mapV ของ sim) · ?mode=b = โลกหลังล่ม (ใช้หุบเขาใหญ่เสมอ มี ?world=2 ด้วยหรือไม่ก็ได้) · ?pick=1|0 = เลือกจุดตั้งแคมป์เอง/เริ่มที่จุดตั้งต้นเลย (ค่าอื่นของ pick = ช่องของ ?build ไม่เกี่ยวกัน) */
const WORLD_PARAM = { key: 'world', mode: 'mode', pathB: 'b', five: '5', town: 'town', pick: 'pick', replay: 'replay', on: '1', off: '0' };
/** พารามิเตอร์ที่จัดฉากในหมู่บ้าน : ต้องมีแคมป์แล้ว จึงไม่ค้างที่หน้าเลือกจุด */
const SCENE_PARAMS = Object.freeze(['place', 'tick', 'placetick', 'stage', 'build', 'card', 'preview', 'chronicle']);
const PREVIEW_DONE = 'done';   // ?done=1 : ที่วางจาก ?place เสร็จทันที (หน้าตรวจภาพ)
/** อาคารจาก ?place เสร็จทันที (หน้าตรวจภาพ) · คอกได้สัตว์เต็มคอก (PEN.maxHerd) ให้เห็นกรณีแน่นสุด */
const finishPreviewSite = (site) => Object.assign(site, { stage: BUILD.stages[BUILD.stages.length - 1], progress: 1 }, site.type === 'pen' ? { herd: PEN.maxHerd } : {});
const SEED_MAX = 1e6, SEED_LIMIT = 0xFFFFFFFF;
const WAKE_TICK = DAILY_PHASES.find((p) => p.behavior === 'HOME').from / GAME_META.minutesPerTick;
/** เวลาจริง 1 tick ที่ความเร็ว ×1 (วินาที) ตามโหมดของโลก */
const tickSecOf = (w) => realSecPerDayOf(w) / GAME_META.ticksPerDay;
/** เฟรมค้างนานเกิน maxFrameSec ไม่ไล่ทบ · ต่อเฟรมเดินได้ไม่เกิน maxStepsPerFrame tick */
const LOOP = { maxFrameSec: 0.25, maxStepsPerFrame: 12 };
/** ฤดูที่ลดความเร็วให้เองตอนเริ่ม (โลกหลังล่ม) : หน้าแล้งและหน้าหนาว */
const SLOW_SEASONS = Object.freeze(['summer', 'winter']);

const S = { aim: null, w: null, view: null, hud: null, modal: null, menu: null, picker: null, sheet: null, button: BUTTON_PRIMARY, speed: 1, resume: 1, acc: 0, last: 0, snap: null, sum: null, snapTick: -1, shownPasses: 0, extinctShown: false, townEnd: false, installs: 0, asked: null, persist: false, follow: false, savedDawn: -1, savedAt: 0, savedTick: -1, seen: { guest: null, foe: false, season: null } };

const params = new URLSearchParams(location.search);
/** สุ่มด้วยเวลาเครื่อง (การสุ่มนอก sim ที่ยอมได้ ใช้ก่อนสร้างโลกเท่านั้น) */
const randomSeed = () => 1 + (Date.now() % SEED_MAX);
const isView3d = () => params.get(VIEW_PARAM.key) === VIEW_PARAM.threeD || isProto(S.w) || isTown(S.w);   // ซากบ้านมีเฉพาะภาพ 3D
const pickParam = () => [WORLD_PARAM.on, WORLD_PARAM.off].find((v) => v === params.get(WORLD_PARAM.pick));
/** URL มีพารามิเตอร์ใด ๆ นอกจาก ?view= ?world= ?mode= ?pick=0|1 = โหมดตรวจภาพ : ข้ามหน้าเริ่มและไม่แตะเซฟ · ?view=3d อย่างเดียวคือเกมจริง (หน้าเว็บที่แจกใส่ให้เอง) */
const PLAY_PARAMS = Object.freeze([WORLD_PARAM.replay, VIEW_PARAM.key, WORLD_PARAM.key, WORLD_PARAM.mode]);
const isPreview = () => [...params.keys()].some((k) => !PLAY_PARAMS.includes(k) && !(k === WORLD_PARAM.pick && pickParam()));
/** ช่องเซฟที่ URL ชี้ */
const urlSlot = () => (params.get(WORLD_PARAM.mode) === WORLD_PARAM.town ? 'town' : params.get(WORLD_PARAM.mode) === WORLD_PARAM.five ? 'five' : params.get(WORLD_PARAM.mode) === WORLD_PARAM.pathB ? 'pathb' : Number(params.get(WORLD_PARAM.key)) === SLOTS.big.mapV ? 'big' : 'classic');
/** ช่องเซฟของโลก w */
const slotOf = (w) => (isTown(w) ? 'town' : isProto(w) ? 'five' : isPathB(w) ? 'pathb' : w.mapV === SLOTS.big.mapV ? 'big' : 'classic');
/** เริ่มด้วยหน้าเลือกจุดตั้งแคมป์ไหม (เฉพาะหุบเขาใหญ่) : ?pick= ชี้ขาด · ไม่ระบุ = เลือกเอง เว้นแต่ URL จัดฉากในหมู่บ้าน */
const wantsPick = (mapV) => mapV === SLOTS.big.mapV && (pickParam() ? pickParam() === WORLD_PARAM.on : !SCENE_PARAMS.some((k) => params.has(k)));
/** pioneerName = ชื่อตัวฉัน (โลกหลังล่มเท่านั้น โหมดเดิมไม่ใช้) */
const makeWorld = (seed, slot, pioneerName) => { const { mapV, ruleset, proto, town } = SLOTS[slot]; return createWorld(seed, { mapV, ruleset, proto, town, pickStart: !proto && !town && wantsPick(mapV), pioneerName }); };
/** ซูมเริ่มต้นของต้นแบบ 5 วัน : เห็นซากทั้ง 5 หลังเต็มจอ */
const PROTO_ZOOM = 2.1, TOWN_ZOOM = 1.5;
/** จอเตี้ย (มือถือแนวนอน) ซูมเข้าตอนเลือกช่อง ให้ช่องใหญ่พอแตะด้วยนิ้ว */
const SHORT_SCREEN = Object.freeze({ height: 520, zoom: 2.4 });
const isPicking = () => !!(S.w && S.w.pickingCamp);
const startSpeed = () => {
  const n = Number(params.get('speed'));
  return params.has('speed') && GAME_META.speeds.includes(n) ? n : 1;
};

function setSpeed(n) {
  if (!GAME_META.speeds.includes(n) || isPicking()) return;   // ยังไม่ตั้งแคมป์ : เวลาไม่เดิน
  if (n > 0) S.resume = n;
  S.speed = n;
}

/** เว้นวรรค : หยุด ↔ เล่นต่อที่ความเร็วล่าสุด */
const togglePause = () => setSpeed(S.speed === 0 ? S.resume : 0);

// ====================== เซฟ ======================
/** อ่านเซฟของช่อง slot : { status: 'none' | 'ok' | 'stale' | 'broken', data?, version? } · รุ่นไม่ตรง GAME_META.version = stale */
function readSave(slot) {
  let raw = null;
  try { raw = localStorage.getItem(SLOTS[slot].key); } catch (err) { console.warn('save read', err); }
  if (raw === null) return { status: 'none' };
  try {
    const data = JSON.parse(raw);
    return data.version === GAME_META.version ? { status: 'ok', data } : { status: 'stale', version: data.version };
  } catch { return { status: 'broken' }; }
}

const dawnIndex = (w) => Math.floor((w.tick - WAKE_TICK) / GAME_META.ticksPerDay);

function writeSave() {
  S.savedAt = performance.now();
  S.savedTick = S.w.tick;
  try { localStorage.setItem(SLOTS[slotOf(S.w)].key, JSON.stringify(serialize(S.w))); } catch (err) { console.warn('save write', err); }
}

const canSave = () => S.persist && S.w && !(S.sum && (S.sum.extinct || S.sum.proto?.ended));

/** บันทึกอัตโนมัติ : ทุกเช้าของวันใหม่ และทุก GAME_META.autosaveSec วินาทีจริงที่โลกเดินไป · ไม่เซฟในโหมดตรวจภาพหรือหลังสูญพันธุ์ */
function autosave() {
  if (!canSave()) return;
  const dawn = dawnIndex(S.w) > S.savedDawn, due = performance.now() - S.savedAt >= GAME_META.autosaveSec * 1000;
  if (!dawn && !due) return;
  S.savedDawn = Math.max(S.savedDawn, dawnIndex(S.w));
  writeSave();
  pushCloud(false);
}

/** ออกจากหน้า สลับแท็บ หรือพับจอ (มือถือ) : เซฟทันทีถ้าโลกเดินไปจากเซฟล่าสุด แล้วส่งสำเนาขึ้นเว็บ */
function saveOnLeave() {
  if (canSave() && S.w.tick !== S.savedTick) writeSave();
  pushCloud(true);
}

/** ปุ่มส่งออกเซฟ : ดาวน์โหลดไฟล์ .json { summary, save } ของโลกตอนนี้ ให้ผู้เล่นส่งให้ผู้ทำเกมวิเคราะห์ (tools/saveReport.mjs อ่าน) */
function exportSave() {
  const sum = buildWorldSummary(S.w), c = sum.clock;
  const text = JSON.stringify({ exportedAt: new Date().toISOString(), summary: villageSummary(S.w, sum), save: serialize(S.w) });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = `pongprai-seed${S.w.seed}-y${c.year}-${c.season}-d${c.day}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), EXPORT_URL_MS);
}
const EXPORT_URL_MS = 10000;

// ====================== สำเนาเซฟบนเว็บ (เฉพาะหน้าเว็บที่แจกบน claude.ai) ======================
/** หน้าที่แจกมี window.claude.use : เก็บสำเนาเซฟล่าสุด + สรุปหมู่บ้าน ลงฐานข้อมูลของหน้า (doc saves/<ผู้เล่น>) ให้ผู้ทำเกมดึงไปวิเคราะห์
 *  เปิดไฟล์ในเครื่องหรือไม่ได้ลงชื่อ = ไม่มี (null) ข้ามเงียบ ๆ · ไม่แตะ sim · ส่งเมื่อขึ้นวันใหม่ ตอนออกจากหน้า และตอนสูญพันธุ์ */
const CLOUD = { path: 'saves', recent: 40 };
const cloud = { db: null, id: null, busy: false, again: false, dawn: -1 };
const cloudHost = () => !!(window.claude && typeof window.claude.use === 'function');

async function openCloud() {
  if (!cloudHost()) return;
  try {
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return;
    cloud.id = await user.id();
    cloud.db = cloud.id ? db : null;
  } catch (err) { console.warn('cloud open', err); }
}

const countBy = (list, key) => list.reduce((m, x) => ({ ...m, [key(x)]: (m[key(x)] || 0) + 1 }), {});

/** สรุปที่อ่านได้โดยไม่ต้องโหลดโลก : เวลา คน ด่าน ของ อาคาร สาเหตุการตาย เหตุการณ์ล่าสุด (ใช้ทั้งสำเนาบนเว็บและไฟล์ส่งออก) */
function villageSummary(w, sum) {
  return {
    version: GAME_META.version, seed: w.seed, mapV: w.mapV, ruleset: sum.ruleset, tick: w.tick, clock: sum.clock, people: w.people.length, pop: sum.pop, stage: sum.stage.id,
    stock: sum.stock, foodDays: Math.round(sum.foodDays * 10) / 10, beds: sum.beds, fire: sum.fire, warnings: sum.warnings, threats: sum.threats,
    sites: countBy(w.sites.filter((s) => !s.cancelled), (s) => `${s.type}:${s.stage === 'done' ? 'done' : 'building'}`),
    deaths: countBy(w.history.filter((h) => h.type === 'death'), (h) => h.cause), recent: w.history.slice(-CLOUD.recent), extinct: sum.extinct,
  };
}

/** ส่งสำเนาขึ้นเว็บ : ครั้งละหนึ่ง (กำลังส่งอยู่ = จดไว้ส่งซ้ำ) · force = ไม่รอขึ้นวันใหม่ */
async function pushCloud(force) {
  if (!cloud.db || !S.persist || !S.w || (!force && dawnIndex(S.w) <= cloud.dawn)) return;
  if (cloud.busy) { cloud.again = true; return; }
  cloud.busy = true;
  cloud.dawn = dawnIndex(S.w);
  try {
    await cloud.db.doc(`${CLOUD.path}/${cloud.id}`).set({ at: Date.now(), summary: villageSummary(S.w, buildWorldSummary(S.w)), save: JSON.stringify(serialize(S.w)) });
  } catch (err) { console.warn('cloud save', err); }
  cloud.busy = false;
  if (cloud.again) { cloud.again = false; pushCloud(true); }
}

/** เลขแผนที่จากช่องพิมพ์ : ว่าง = สุ่ม · เลขจำนวนเต็มบวกไม่เกิน SEED_LIMIT · อย่างอื่น = null */
function parseSeed(text) {
  const t = text.trim();
  if (t === '') return randomSeed();
  const n = /^\d{1,10}$/.test(t) ? Number(t) : 0;
  return n >= 1 && n <= SEED_LIMIT ? n : null;
}

/** snapshot + summary ใหม่เมื่อ tick เปลี่ยนเท่านั้น (คนละเรื่องกับเฟรมวาด) */
function snapshot() {
  if (S.snapTick !== S.w.tick) { S.snap = buildRenderSnapshot(S.w); S.sum = buildWorldSummary(S.w); S.snapTick = S.w.tick; }
  return S.snap;
}

/** สะสมเวลาจริง × ความเร็ว แล้วเดิน tick ตามจำนวนที่ถึงกำหนด · คืนจำนวน tick ที่เดิน */
function advance(dt) {
  if (S.speed === 0 || document.hidden) return 0;
  const tickSec = tickSecOf(S.w);
  S.acc += dt * (S.w.pioneer?.manual ? Math.min(1, S.speed) * WALK.timeScale : S.speed);   // บังคับเดินเอง = เวลาช้าลง
  let steps = 0;
  while (S.acc >= tickSec && steps < LOOP.maxStepsPerFrame) {
    stepTick(S.w);
    S.acc -= tickSec;
    steps += 1;
  }
  if (steps === LOOP.maxStepsPerFrame) S.acc = 0;
  return steps;
}

/** คำสั่งผู้เล่นเข้าโลก : ทำ snapshot ใหม่ทันที (ตอนหยุดเกมก็เห็นผล) แล้วให้แผงอ่านโลกใหม่ */
function run(cmd) {
  const result = command(S.w, cmd);
  S.snapTick = -1;
  refreshPanels();
  return result;
}

/** ชนิดรายการ history ที่เปิดหน้าแจ้ง (ที่พักก่อน + ผ่านด่าน) */
const NOTICE_TYPES = Object.freeze(['stage', 'shelter', 'town_found', 'town_deep']);
const stagePasses = () => S.sum.history.filter((h) => NOTICE_TYPES.includes(h.type));

/** เปิดหน้าคั่นแล้วหยุดเกมไว้ · ปิดหน้าแล้วกลับความเร็วเดิม (ถ้าผู้เล่นยังไม่เปลี่ยนเอง) แล้วดูหน้าถัดไปที่ค้าง */
function openPage(show) {
  const resume = S.speed;
  S.speed = 0;
  show(() => { if (S.speed === 0) S.speed = resume; showNotices(); });
}

/** ต้นแบบ 5 วันจบ : ล้างเซฟของช่องนี้ แล้วเปิดหน้าผล (ครั้งเดียว) · เล่นแผนที่เดิม = ส่งเลขแผนที่ไปกับ URL */
function endProto() {
  if (S.extinctShown) return;
  S.extinctShown = true;
  S.speed = 0;
  pushCloud(true);
  if (S.persist) try { localStorage.removeItem(SLOTS.five.key); } catch (err) { console.warn('save clear', err); }
  const again = (seed) => { const q = new URLSearchParams(location.search); q.set(WORLD_PARAM.mode, WORLD_PARAM.five); q.set(WORLD_PARAM.replay, seed); location.assign(`${location.pathname}?${q}`); };
  showProtoEnd(S.modal, S.sum.proto, { onAgain: () => again(S.w.seed), onFresh: () => again(randomSeed()) });
}

/** เมือง : ติดตั้งของเสร็จ = ลดเป็น ×1 แล้วพากล้องไปดู · ครบทุกชิ้น = หน้าสรุปครั้งเดียว หลังให้เห็นผลก่อน TOWN_END_TICKS · คืนจริงเมื่อเปิดหน้า */
const TOWN_END_TICKS = 40;
function townNotices() {
  const t = S.sum.town, installs = S.sum.history.filter((h) => h.type === 'town_install');
  if (installs.length > S.installs) {
    S.installs = installs.length;
    const site = S.snap.sites.find((s) => s.id === installs.at(-1).site);
    if (S.speed > 1) setSpeed(1);
    if (site && !S.pov && !S.menu.isPlacing()) S.view.flyToTile?.(site.tile, PROTO_ZOOM);
  }
  if (!t.done || S.townEnd || S.w.tick - installs.at(-1).tick < TOWN_END_TICKS) return false;
  S.townEnd = true;
  const first = t.log.find((x) => x.type === 'install'), next = t.log.find((x) => x.type === 'depart' && x.tick >= first.tick);
  const info = { day: Math.floor(S.w.tick / GAME_META.ticksPerDay) + 1, people: S.sum.pop.total, gap: next ? Math.max(1, Math.round(((next.tick - first.tick) * GAME_META.minutesPerTick) / 60)) : null, items: installs.map((h) => h.item), road: !!t.suburb?.lead };
  openPage((done) => showTownEnd(S.modal, info, done));
  return true;
}

/** ทีมชานเมืองกำลังรอเลือกอยู่จริงไหม (เหตุการณ์เก่าที่เลยไปแล้วไม่นับ) */
const subWaiting = () => S.sum.town?.team?.sub && S.sum.town.team.doing === 'ask';
const SUB_ASK_TYPES = Object.freeze(['sub_slump', 'sub_open', 'sub_found', 'sub_deep']);
const lastSubAsk = () => S.sum.history.findLast((h) => SUB_ASK_TYPES.includes(h.type)) ?? null;
const askKey = (entry) => (entry ? `${entry.tick}:${entry.type}` : '');
/** หน้าเลือกของทีมชานเมือง : เปิดเองครั้งเดียวต่อเหตุการณ์ · เปิดซ้ำได้จากแถบใต้นาฬิกาและการ์ด · ปิดโดยไม่เลือก = ยังไม่สั่งอะไร เดินต่อที่ ×1 ให้กลับมาเลือกทัน */
function openSubAsk() {
  snapshot();
  if (!subWaiting() || S.modal.isOpen()) return;
  const entry = lastSubAsk(), fresh = S.asked !== askKey(entry), seen = fresh && S.sum.town.suburb.lots.find((x) => (entry?.type === 'sub_slump' ? x.id === entry.site : entry?.type === 'sub_open' && x.part === entry.part));
  if (seen && !S.pov && !S.menu.isPlacing()) goToTile(seen.tile);   // เพิ่งเปิดช่วงถนน : พากล้องไปดูอาคารที่เจอ
  S.sheet.hide();
  let chosen = false;
  const choose = (to) => { const r = run({ type: 'trip_choice', to }); chosen = r.ok; return r.ok ? '' : REASON_TEXT[r.reason] || REASON_UNKNOWN; };
  S.asked = askKey(entry);
  openPage((done) => showSubAsk(S.modal, S.sum, entry, choose, () => { done(); if (!chosen && S.speed > 1) setSpeed(1); }));
}

/** หน้าที่ค้างอยู่ : ผ่านด่านที่ยังไม่เคยแสดงทีละหน้า · แล้วสูญพันธุ์ (คนหมด) หรือเลือกผู้สืบทอดเมื่อตัวฉันจากไป · เรียกเมื่อ tick เปลี่ยนและหลังปิดหน้า */
function showNotices() {
  if (S.modal.isOpen()) return;
  if (S.sum.proto?.ended) return endProto();
  const passes = stagePasses();
  if (S.shownPasses < passes.length) {
    const entry = passes[S.shownPasses++];
    if (entry.type === 'town_deep') return openPage((done) => showTownDeep(S.modal, entry, done));
    openPage((done) => (entry.type === 'town_found' ? showTownFound(S.modal, entry, viewItem, (deep) => { command(S.w, { type: 'trip_choice', deep }); S.snapTick = -1; }, done) : showStagePass(S.modal, entry, S.sum, done)));
  } else if (subWaiting() && S.asked !== askKey(lastSubAsk())) {
    openSubAsk();
  } else if (S.sum.town && townNotices()) {
    return;
  } else if (S.sum.extinct && !S.extinctShown) {
    S.extinctShown = true;
    S.speed = 0;
    pushCloud(true);   // สำเนาสุดท้ายของหมู่บ้านที่สูญพันธุ์ ไว้ดูว่าเกิดอะไรขึ้น
    if (S.persist) try { localStorage.removeItem(SLOTS[slotOf(S.w)].key); } catch (err) { console.warn('save clear', err); }
    showExtinct(S.modal, S.sum.clock, () => { location.assign(location.pathname); }, exportSave);
  } else if (S.sum.pioneer?.needsHeir) openPage((done) => showHeir(S.modal, S.sum.pioneer, pickHeir, done));
}

// ====================== ตัวฉัน (โลกหลังล่ม) ======================
/** กล้องตามตัวฉัน : มุมมอง 3D ตามจนกว่าผู้เล่นเลื่อนกล้องเอง (onFollowChange) · 2D ไม่มีกล้องตาม จึงพาไปดูครั้งเดียว */
function setFollow(on) {
  const me = snapshot() && S.sum.pioneer;
  if (!me?.alive) return;
  if (!isView3d()) return S.view.focusTile(me.at);
  S.view.followPerson?.(on ? me.id : null);
  S.follow = on;
}

/** จอตั้งมีหน้าต่างอยู่ครึ่งล่าง : เลื่อนภาพขึ้นเท่านี้ (ส่วนของจอ) */
const POV_SHIFT = 0.23;
/** มุมมองตัวละคร (ทดลอง · เฉพาะภาพ 3D) : กล้องตามหลังตัวฉัน · สั่งอะไรที่พากล้องไปที่อื่นหรือเลือกช่อง = กลับมุมสูงเอง */
function setPov(on) {
  if (!S.view.setPov || (on && !S.sum.pioneer?.alive)) return;
  if (on) { S.menu.cancelPlacing(); S.sheet.hide(); setFollow(true); }
  S.view.setPov(on);
}
const WALK = PATH_B.walk;
/** เดินเองในมุมมองตัวละคร (PATH_B.walk) : กดค้าง = ส่งก้าวเข้า sim ทุกเฟรม · ปล่อย = หยุดทันที แล้ว sim คืนงานให้เองเมื่อครบ idleTicks
 *  ถูกปฏิเสธ (หนีภัย เจ็บ อยู่กับทีม) = บอกเหตุ แล้วรอกดใหม่ · ไม่ผ่าน run() เพราะไม่ต้องสร้างแผงใหม่ทุกก้าว */
function walk(dt) {
  const manual = S.w.pioneer?.manual, way = !S.modal.isOpen() && !document.hidden && S.view.walkInput?.();
  if (!way) {
    S.walkWait = false;
    if (manual?.moving) command(S.w, { type: 'pioneer_walk', op: 'move', dx: 0, dz: 0 });
    return;
  }
  if (S.walkWait) return;
  if (S.speed === 0) setSpeed(1);
  if (!manual) {
    const at = S.view.pioneerAt(), r = run({ type: 'pioneer_walk', op: 'begin', x: at?.x, z: at?.z });
    if (!r.ok) { S.walkWait = true; S.hud.say(REASON_TEXT[r.reason] || REASON_UNKNOWN); return; }
  }
  const step = Math.min(WALK.maxStep, dt * WALK.speed), r = command(S.w, { type: 'pioneer_walk', op: 'move', dx: way.x * step, dz: way.z * step });
  if (r.fog) S.hud.say(PIONEER_UI.walkFog);
}
function onPovChange(on) {
  S.pov = on;
  if (on) S.hud.say(matchMedia('(pointer: coarse)').matches ? PIONEER_UI.walkStick : PIONEER_UI.walkKeys);
  else { S.hud.dropStick(); if (S.w.pioneer?.manual) run({ type: 'pioneer_walk', op: 'end' }); }
  document.body.classList.toggle('pov', on);
}

/** ผู้เล่นเลือกผู้สืบทอดแล้ว : คืนเหตุผลที่ปฏิเสธ · สำเร็จ = ว่าง (summary ใหม่ทันที หน้านี้จึงไม่เปิดซ้ำ) แล้วกล้องไปหาคนใหม่ */
function pickHeir(personId, name) {
  const r = run({ type: 'pioneer_heir', personId, name });
  if (!r.ok) return REASON_TEXT[r.reason] || REASON_UNKNOWN;
  setFollow(true);
  return '';
}

/** ปุ่มของตัวฉันที่แถบใต้นาฬิกาและการ์ดคนใช้ร่วมกัน */
const pioneerActions = {
  onMe: () => S.sheet.showPerson(S.sum.pioneer.id),
  onFollow: () => setFollow(!S.follow),
  onPov: () => setPov(!S.pov),
  isFollowing: () => S.follow,
  onFree: () => run({ type: 'pioneer_order', clear: true }),
  onRename: () => openPage((done) => showRename(S.modal, S.sum.pioneer.name, (name) => run({ type: 'pioneer_name', name }), done)),
};

/** Esc ปิดทีละชั้น : หน้าต่างลอย → รายการนโยบาย → เมนูหมู่บ้าน → โหมดเลือกช่อง/ลิ้นชักสร้าง → การ์ดด้านขวา */
function onEscape() {
  if (S.modal.isOpen()) { if (!S.modal.isLocked()) S.modal.close(); }
  else if (isPicking()) S.picker.clear();
  else if (!S.hud.escape() && !S.menu.escape()) S.sheet.hide();
}

/** แป้นลัด : เว้นวรรค = หยุด/เล่น · 1 2 3 4 = ความเร็ว (ตาม GAME_META.speeds ลำดับที่ 1..3) · B = ลิ้นชักสร้าง · Esc = ปิด */
function onKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (e.key === 'Escape') return onEscape();
  if (S.modal.isOpen() || isPicking()) return;
  const speed = /^[1-4]$/.test(e.key) ? GAME_META.speeds[Number(e.key)] : undefined;
  if (e.key === ' ') { e.preventDefault(); if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur(); togglePause(); }
  else if (speed !== undefined) setSpeed(speed);
  else if (e.key === 'b' || e.key === 'B') { setPov(false); S.menu.toggle(); }
  else if (e.key === 'v' || e.key === 'V') setPov(!S.pov);
}

function refreshPanels() {
  S.menu.tick(S.w);
  S.sheet.update();
}

/** ป้ายทางของถนนเก่า (ต้นแบบเมือง) : แตะช่องป้าย หรือช่องติดกันกับจุดถนนทรุดที่ยังไม่มีใครไปถึง (near · เผื่อนิ้ว) */
function isLeadTile(idx, near = false) {
  const lead = S.sum.town?.suburb?.lead, tiles = S.w.map.tiles;
  return !!lead && idx >= 0 && (idx === lead.tile || (near && (idx === S.snap.suburb.slump || hexDist(tiles[idx], tiles[lead.tile]) === 1)));
}

/** แตะแผนที่ : โหมดเลือกช่องใช้ก่อน · ป้ายทาง = การ์ดป้าย · แตะโดนคน = การ์ดคน · ช่องที่มี site = การ์ดอาคาร · ช่องที่มีของให้ตัวฉันเก็บ (โลกหลังล่ม) = การ์ดช่อง · ที่ว่าง = ปิดการ์ด */
function onTile(tile) {
  if (S.button !== BUTTON_PRIMARY) return;
  if (isPicking()) return S.picker.handleTile(tile);
  if (tile.idx >= 0 && S.menu.handleTile(tile)) return;
  snapshot();
  if (isLeadTile(tile.idx)) return S.sheet.showLead();
  if (tile.person !== null && tile.person !== undefined) return S.sheet.showPerson(tile.person);
  const site = snapshot().sites.find((s) => s.tile === tile.idx);
  if (site) S.sheet.show(site.id);
  else if (isLeadTile(tile.idx, true)) S.sheet.showLead();
  else if (tileCard(S.w, tile.idx)) S.sheet.showTile(tile.idx);
  else S.sheet.hide();
}

/** แตะชื่อบ้านหรือป้ายทางในเมนู : พากล้องไปแล้วเปิดการ์ดเลย */
function showHouse(idx) {
  S.view.focusTile(idx);
  const site = snapshot().sites.find((s) => s.tile === idx);
  if (site) S.sheet.show(site.id);
  else if (isLeadTile(idx)) S.sheet.showLead();
}

/** ?build=<id>[&pick=x,y] : เปิดลิ้นชักสร้างพร้อมเลือกอาคาร (ใช้ถ่ายภาพ) */
function previewFromUrl() {
  const id = params.get('build');
  if (!id) return;
  const [x, y] = (params.get('pick') || '').split(',').map(Number), pick = Number.isFinite(y) ? y * S.w.map.w + x : -1;
  S.menu.preview(id, pick);
}

/** ?ruins=smith:strip;timber:repair (ต้นแบบ 5 วัน) : สั่งทีละหลังตามลำดับ หลังก่อนเสร็จแล้วจึงสั่งหลังถัดไป */
function previewRuins(queue) {
  if (!queue.length || S.w.sites.some((s) => s.find && s.upgradeFrom)) return;
  const [find, act] = queue.shift().split(':'), site = S.w.sites.find((s) => s.find === find);
  if (site) command(S.w, { type: 'ruin', site: site.id, act });
}

/** ?explore=home,garage (ต้นแบบเมือง) : ส่งทีมทีละแห่งตามลำดับ */
function previewTrips(queue) {
  const site = queue.length && !S.w.town?.team && S.w.sites.find((s) => s.ruin === queue[0]);
  if (site && command(S.w, { type: 'explore', site: site.id }).ok) queue.shift();
}

/** ของหน้าตรวจภาพเท่านั้น : ?stage=N (ตั้งด่านก่อนวาง) · ?shelterdone=1 (ข้ามด่านที่พักก่อน) · ?placetick=N · ?place=ชนิด@x,y;... · ?done=1 (ที่วางจาก ?place เสร็จทันที) · ?tick=N (เดินถึง tick นั้น) */
function previewWorld() {
  if (params.has('stage')) S.w.stage = Number(params.get('stage'));
  if (params.has('shelterdone')) S.w.shelterDone = true;
  const ruins = (params.get('ruins') || '').split(';').filter(Boolean);
  const trips = (params.get('explore') || '').split(',').filter(Boolean);
  const advanceTo = (tick) => { while (S.w.tick < tick && !S.w.pickingCamp && !S.w.proto?.ended) { previewRuins(ruins); previewTrips(trips); stepTick(S.w); } };
  advanceTo(Number(params.get('placetick')) || 0);
  for (const part of (params.get('place') || '').split(';').filter(Boolean)) {
    const [building, xy] = part.split('@'), [x, y] = xy.split(',').map(Number);
    const r = command(S.w, { type: 'place', building, tile: y * S.w.map.w + x });
    if (!r.ok) console.warn('place', part, r.reason);
    else if (params.has(PREVIEW_DONE)) finishPreviewSite(S.w.sites.find((site) => site.id === r.siteId));
  }
  advanceTo(Number(params.get('tick')) || 0);
}

/** ?preview=pass|final|shelter|extinct|dark (ไฟดับ อาหารน้อย) : จัดฉากหน้าคั่นไว้ถ่ายภาพ (ไม่ผ่านกติกาด่านจริง) */
function previewNotice() {
  const kind = params.get('preview'), w = S.w;
  const entry = (stage, to, unlocks) => w.history.push({ tick: w.tick, type: 'stage', stage, to, unlocks });
  if (kind === 'pass') { w.stage = 2; entry(1, 2, ['farmstead', 'pen', 'storehouse']); }
  if (kind === 'final') { w.stage = 4; entry(3, 4, ['monument']); }
  if (kind === 'shelter') w.history.push({ tick: w.tick, type: 'shelter', building: 'tent', unlocks: ['campfire', 'kiln', 'watchtower'] });
  if (kind === 'extinct') w.people = [];
  if (kind === 'dark') {
    for (const s of w.sites) if (s.type === 'campfire' || s.type === 'camp_pile') { s.stock.wood = 0; s.prod.burn = 0; s.lit = false; }
    w.sites[0].stock.food = 4;
  }
}

/** ?card=person:<id> หรือ site:<ชนิดอาคาร> หรือ res:<ชนิดของ> : เปิดการ์ด/หน้าต่างค้างไว้ (ใช้ถ่ายภาพ) */
function previewCard() {
  const [kind, id] = (params.get('card') || ':').split(':');
  if (kind === 'person') S.sheet.showPerson(Number(id));
  if (kind === 'res') showResource(S.modal, id, (snapshot() && S.sum.stock[id]) || 0, S.sum);
  const site = kind === 'site' && snapshot().sites.find((s) => s.type === id);
  if (site) S.sheet.show(site.id);
}

/** ?chronicle=1 : เปิดหน้าพงศาวดารค้างไว้ (ใช้ถ่ายภาพ) */
function previewChronicle() {
  if (params.has('chronicle')) showChronicle(S.modal, snapshot() && S.sum);
}

/** ลดความเร็วเหลือ ×1 ครั้งเดียวต่อเหตุการณ์ใหม่ (โลกหลังล่ม) : คนเร่ร่อนมาขอเข้า · ศัตรูเข้าใกล้ · เข้าหน้าแล้งหรือหน้าหนาว · ผู้เล่นเร่งกลับเองได้ */
function autoSlow() {
  if (!isPathB(S.w)) return;
  const was = S.seen, guest = S.sum.pendingMigrants?.id ?? was.guest, storm = !!S.sum.proto?.storm, foe = S.sum.warnings.some((x) => x.kind === 'foe'), season = S.sum.clock.season;
  S.seen = { guest, foe, season, storm };
  const fresh = (storm && !was.storm) || guest !== was.guest || (foe && !was.foe) || (was.season !== null && season !== was.season && SLOW_SEASONS.includes(season));
  if (fresh && S.speed > 1) setSpeed(1);
}

function frame(now) {
  const dt = Math.min(LOOP.maxFrameSec, (now - S.last) / 1000 || 0);
  S.last = now;
  walk(dt);
  advance(dt);
  const before = S.snapTick, snap = snapshot(), moving = S.speed > 0 && !document.hidden;
  if (S.view.setZoneSite) S.view.setZoneSite(S.sheet.shownSite());   // เส้นเขตทำงานแสดงเฉพาะอาคารที่เปิดการ์ดอยู่
  S.view.render(snap, Math.min(1, S.acc / tickSecOf(S.w)), moving ? dt * S.speed : 0);
  if (S.aim !== null) { S.view.flyToTile?.(S.aim, isTown(S.w) ? TOWN_ZOOM : PROTO_ZOOM); S.aim = null; }
  S.view.setPovShift?.(S.modal.isOpen() && window.innerWidth < window.innerHeight ? POV_SHIFT : 0);
  S.hud.update(snap, S.sum, S.speed, S.follow, S.view.setPov ? !!S.pov : null);
  setHostileTribe(S.sum.threats.some((t) => t.type === 'tribe'));
  if (before !== S.snapTick) { refreshPanels(); autoSlow(); showNotices(); autosave(); }
  requestAnimationFrame(frame);
}

// ====================== เลือกจุดตั้งแคมป์ (หุบเขาใหญ่) ======================
const goToTile = (idx) => (S.view.flyToTile ? S.view.flyToTile(idx) : S.view.focusTile(idx));
const setOverview = (on) => S.view.setOverview?.(on);

/** ซ่อน/คืนแถบสถานะและนโยบาย : ตอนเลือกจุดยังไม่มีหมู่บ้านให้แสดง */
function showVillageUi(on) {
  for (const id of [MOUNT.hud, MOUNT.hudRight, MOUNT.policy]) document.getElementById(id).style.visibility = on ? '' : 'hidden';
}

/** เข้าหน้าเลือกจุด : หยุดเวลา กล้องเห็นทั้งหุบเขา ไฮไลต์ช่องที่ตั้งได้ */
function startPicking(deps) {
  S.speed = 0;
  showVillageUi(false);
  S.picker = createCampPicker(document.getElementById(MOUNT.build), { ...deps, goTo: goToTile, overview: setOverview, onSettled: onCampSettled });
  setOverview(true);
  S.picker.start();
}

/** ตั้งแคมป์แล้ว : กล้องลงไปที่แคมป์ คืนแถบปกติ เซฟทันที แล้วเดินที่ ×1 */
function onCampSettled(tile) {
  setOverview(false);
  goToTile(tile);
  showVillageUi(true);
  S.menu.cancelPlacing();
  setSpeed(1);
  snapshot();
  if (canSave()) writeSave();
}

/** หน้าแจ้งที่เคยเห็นแล้วก่อนเซฟ (หรือก่อนฉากตรวจภาพ) ไม่เปิดซ้ำ · ?preview=found เปิดหน้าของชิ้นล่าสุด */
function skipSeen() {
  snapshot();
  S.shownPasses = Math.max(0, stagePasses().length - (params.get('preview') === 'found' || S.sum.town?.team?.ask ? 1 : 0));
  S.installs = S.sum.history.filter((h) => h.type === 'town_install').length;
  S.townEnd = !!S.sum.town?.done && params.get('preview') !== 'townend';
  S.snapTick = -1;   // เฟรมแรกตรวจหน้าที่ค้าง
}

/** เริ่มเล่นกับโลก w : preview = โหมดตรวจภาพ (ใช้พารามิเตอร์ URL จัดฉาก · ไม่เซฟ) · saved = โลกนี้มาจากเซฟ (ไม่ต้องเซฟซ้ำในเช้าเดิม) */
function begin(w, preview, saved = false) {
  S.w = w;
  S.persist = !preview;
  S.savedDawn = saved ? dawnIndex(w) : -1;
  S.savedAt = performance.now();
  S.savedTick = saved ? w.tick : -1;
  S.speed = startSpeed();
  S.resume = S.speed || 1;
  S.view = (isView3d() ? createWorld3dView : createIsoView)(document.getElementById(MOUNT.map));
  S.view.onFollowChange?.((id) => { S.follow = id !== null && id !== undefined; S.sheet?.update(); });
  S.view.onPovChange?.(onPovChange);
  if (isProto(w) || isTown(w)) S.aim = w.map.start.idx;   // เฟรมแรกพากล้องเข้าใกล้หมู่บ้านร้าง
  if (preview) { previewWorld(); previewNotice(); }
  if (saved || params.has('explore')) skipSeen();
  const hudActions = { ...pioneerActions, onStick: (x, y) => S.view.setStick?.(x, y), onSpeed: setSpeed, onFocus: (idx) => S.view.focusTile(idx), onHouse: showHouse, onChoose: openSubAsk, onPolicy: (id) => run({ type: 'policy', id }), onExpand: (on) => run({ type: 'expand', on }), onChronicle: () => showChronicle(S.modal, S.sum, S.persist ? exportSave : null), onGift: () => run({ type: 'gift' }), onMigrants: (accept) => run({ type: 'migrants', accept }), onBuild: (id) => S.menu.focus(id), onResource: (id) => showResource(S.modal, id, S.sum.stock[id] || 0, S.sum) };
  S.hud = createHud(document.getElementById(MOUNT.hud), document.getElementById(MOUNT.hudRight), document.getElementById(MOUNT.policy), hudActions);
  /** ชั้นไฮไลต์ตอนเลือกช่อง : มุมมอง 3D มีตัวรับของตัวเอง · 2D ใช้ของ entities.js */
  const deps = {
    getWorld: () => S.w, getSnapshot: snapshot, getSummary: () => (snapshot(), S.sum), onChoose: openSubAsk, run, ...pioneerActions, setOverlay: (o) => { if (o) setPov(false); (S.view.setPlaceOverlay || setPlaceOverlay)(o); },
    editZone: (id) => { S.sheet.hide(); S.menu.editZone(id); },   // การ์ดอาคาร → โหมดแก้เขตทำงาน
    moveHome: (id) => S.menu.moveHome(id),                         // การ์ดบ้าน → โหมดเลือกช่องใหม่ของบ้าน
    goTo: (idx) => (S.view.flyToTile ? S.view.flyToTile(idx, window.innerHeight < SHORT_SCREEN.height ? SHORT_SCREEN.zoom : undefined) : S.view.focusTile(idx)),
    onZoneDone: () => {},                                          // ออกจากโหมดแก้เขต → ปิดการ์ด เส้นเขตซ่อน
  };
  S.menu = createBuildMenu(document.getElementById(MOUNT.build), deps);
  S.sheet = createSiteSheet(document.getElementById(MOUNT.sheet), deps);
  const canvas = document.getElementById(MOUNT.map);
  canvas.addEventListener('pointerdown', (e) => { S.button = e.button; });
  canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); if (isPicking()) S.picker.clear(); else S.menu.cancelPlacing(); });
  S.view.onTileClick(onTile);
  if (isPicking()) startPicking(deps);
  previewFromUrl();
  previewCard();
  previewChronicle();
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', () => S.view.resize());
  document.addEventListener('visibilitychange', () => { S.last = performance.now(); if (document.hidden) saveOnLeave(); });
  window.addEventListener('pagehide', saveOnLeave);
  window.__game = S;
  requestAnimationFrame(frame);
}

/** เล่นต่อจากเซฟของช่อง slot : โหลดไม่ได้ = กลับหน้าเริ่มพร้อมแจ้งว่าเซฟนั้นเสีย */
function resumeGame(saves, slot) {
  let w;
  try { w = deserialize(saves[slot].data); } catch (err) { console.error(err); return openStart({ ...saves, [slot]: { status: 'broken' } }); }
  S.modal.close();
  begin(w, false, true);
}

function newGame(text, slot, pioneerName) {
  const seed = parseSeed(text);
  if (seed === null) return false;
  S.modal.close();
  begin(makeWorld(seed, slot, pioneerName), false);
  if (SLOTS[slot].town) openPage((done) => showTownIntro(S.modal, done));
  if (SLOTS[slot].proto) openPage((done) => showProtoIntro(S.modal, done));
  return true;
}

/** saves = { [slot]: ผลของ readSave } */
function openStart(saves) {
  const rows = Object.entries(saves).map(([slot, { data, ...save }]) => ({ slot, ...save, ...(data ? { ruleset: data.ruleset, tick: data.tick, people: data.people.length, picking: !!data.pickingCamp } : {}) }));
  showStart(S.modal, { saves: rows, world: urlSlot(), cloud: cloudHost() }, { onResume: (slot) => resumeGame(saves, slot), onNew: newGame });
}

function start() {
  document.title = TITLE;
  S.modal = createModal(document.getElementById(MOUNT.modal));
  const replay = params.get(WORLD_PARAM.replay);
  if (!isPreview() && replay && parseSeed(replay)) { history.replaceState(null, '', location.href.replace(/([?&])replay=[^&]*&?/, '$1')); newGame(replay, urlSlot()); openCloud(); }
  else if (isPreview()) begin(makeWorld(Number(params.get('seed')) || randomSeed(), urlSlot()), true);
  else { openStart(Object.fromEntries(Object.keys(SLOTS).map((slot) => [slot, readSave(slot)]))); openCloud(); }
}

try {
  start();
} catch (err) {
  console.error(err);
  document.body.textContent = UI.loadFail;
}
