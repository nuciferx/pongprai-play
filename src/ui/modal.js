// modal.js — หน้าต่างลอย (โครงเปิด/ปิด) + แผงการ์ดด้านขวา (แบบ ข) : การ์ดสิ่งปลูกสร้าง/อาคารผลิต และการ์ดคน
// open(title, body) : body เป็น Node · ปิดด้วยปุ่ม ✕ · คลิกฉากหลัง · Esc จัดการที่ app.js (ปุ่มลัดอยู่ที่เดียว)
import { BUILDINGS, GAME_META, GATHER, PEN, RECIPES, RESOURCES, SEASONS, STAGES, UNITS, WORK_ZONE } from '../sim/gameDb.js';
import { icon } from '../../assets/icons/icons.js';
import * as summary from '../sim/summary.js';
import { VILLAGER } from '../render/isoMap.js';
import { CHRONICLE_UI, PERSON_UI, RES_INFO, SEASON_TEXT, SITE_UI, STAGE_UI, START_UI, TITLE, UI, personName } from './strings.js';

/** สร้าง element (ตัวช่วยร่วมของไฟล์ ui) */
export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** createModal(root) → { open(title, body, onClose?, locked?), close(), isOpen() } · onClose เรียกหลังปิด (ทุกทางที่ปิด) · locked = ไม่มีปุ่ม ✕ และคลิกฉากหลังไม่ปิด (หน้าเริ่มเกม) */
export function createModal(root) {
  let afterClose = null, locked = false;
  function close() {
    locked = false;
    root.hidden = true;
    root.replaceChildren();
    const cb = afterClose;
    afterClose = null;
    if (cb) cb();
  }

  function open(title, body, onClose = null, lock = false) {
    afterClose = onClose;
    locked = lock;
    const box = document.createElement('div'), head = document.createElement('header'), h = document.createElement('h2');
    const x = document.createElement('button'), inner = document.createElement('div');
    box.className = 'modal';
    inner.className = 'modal-body';
    h.textContent = title;
    x.className = 'x';
    x.type = 'button';
    x.textContent = '✕';
    x.title = UI.close;
    x.addEventListener('click', close);
    head.append(h);
    if (!locked) head.append(x);
    inner.append(body);
    box.append(head, inner);
    root.replaceChildren(box);
    root.hidden = false;
  }

  root.addEventListener('click', (e) => { if (e.target === root && !locked) close(); });
  close();
  return { open, close, isOpen: () => !root.hidden };
}

// ====================== หน้าต่างรายละเอียดทรัพยากร ======================
/** ของที่อาคารทำได้นอกจาก yields/outputs : นาให้อาหาร · คอกให้ของตามตาราง PEN.slaughter */
const EXTRA_SOURCES = { farm: ['food'], pen: Object.keys(PEN.slaughter) };
/** ขนาดไอคอนใหญ่ในหน้าต่างรายละเอียด (px) */
const RES_ICON_PX = 40;
const hasKey = (obj, id) => !!obj && Object.prototype.hasOwnProperty.call(obj, id);
const addAt = (out, ats) => { for (const at of ats) if (!out.includes(at)) out.push(at); return out; };

/** อาคารที่ได้ของชนิดนี้ (yields · outputs · สูตรอาวุธ · นาและคอก) */
function sourcesOf(id) {
  const out = Object.values(BUILDINGS).filter((b) => b.yields?.includes(id) || hasKey(b.outputs, id) || EXTRA_SOURCES[b.id]?.includes(id)).map((b) => b.id);
  return addAt(out, RECIPES[id]?.at || []);
}

/** อาคารที่ใช้ของชนิดนี้ (ค่าสร้าง · วัตถุดิบ · สูตรอาวุธ) */
function usesOf(id) {
  const out = Object.values(BUILDINGS).filter((b) => hasKey(b.cost, id) || hasKey(b.inputs, id)).map((b) => b.id);
  for (const r of Object.values(RECIPES)) if (hasKey(r.inputs, id)) addAt(out, r.at);
  return out;
}

/** หัวข้อ + รายการ (ว่าง = ไม่แสดง) */
function infoList(head, items) {
  if (!items.length) return [];
  const box = el('div', 'unlocked');
  box.append(el('h4', '', head), ...items.map((t) => el('div', 'kv', t)));
  return [box];
}

/** showResource(modal, id, n) : หน้าต่างบอกว่าของชนิดนี้คืออะไร มีเท่าไร ได้จากไหน ใช้ที่ไหน */
export function showResource(modal, id, n) {
  const body = el('div', 'page res-detail'), top = el('div', 'res-detail-top'), big = icon(id, RES_ICON_PX);
  top.append(big, el('b', 'gold', RES_INFO.amount(n)));
  const from = [...(hasKey(GATHER, id) ? [RES_INFO.gather] : []), ...sourcesOf(id).map((b) => BUILDINGS[b].name)];
  body.append(top, el('p', '', RES_INFO.desc[id] || ''), ...infoList(RES_INFO.fromHead, from), ...infoList(RES_INFO.useHead, usesOf(id).map((b) => BUILDINGS[b].name)));
  modal.open(RESOURCES[id].name, body);
}

// ====================== หน้าผ่านด่าน และหน้าสูญพันธุ์ ======================
const stageDef = (id) => STAGES.find((s) => s.id === id);

/** ปุ่มปิดหน้า (ปิดผ่าน modal.close ให้ onClose ทำงาน) */
function pageButton(modal, label, onClick = modal.close) {
  const b = el('button', 'btn primary', label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/** รายชื่ออาคารที่ปลดล็อก */
function unlockedList(ids) {
  const box = el('div', 'unlocked');
  box.append(el('h4', '', STAGE_UI.unlockedHead));
  for (const id of ids) box.append(el('div', 'kv', BUILDINGS[id].name));
  return box;
}

/** หน้าที่พักหลังแรกเสร็จ : entry = history { type:'shelter', building, unlocks } */
function showShelterDone(modal, entry, onClose) {
  const body = el('div', 'page');
  body.append(el('p', '', STAGE_UI.shelterBody(BUILDINGS[entry.building].name)));
  if (entry.unlocks.length) body.append(unlockedList(entry.unlocks));
  body.append(pageButton(modal, STAGE_UI.go));
  modal.open(STAGE_UI.shelterTitle, body, onClose);
}

/** หน้าผ่านด่าน : entry = history { type:'stage', stage, to, unlocks } · to ที่เป็นด่านไม่จำกัด = หน้าจบด่าน 3 + ปุ่มเล่นต่อ */
export function showStagePass(modal, entry, onClose) {
  if (entry.type === 'shelter') return showShelterDone(modal, entry, onClose);
  const next = stageDef(entry.to), final = !!(next && next.endless), body = el('div', 'page');
  body.append(el('p', '', final ? STAGE_UI.finalBody : STAGE_UI.passIntro(stageDef(entry.stage).name)));
  if (entry.unlocks.length) body.append(unlockedList(entry.unlocks));
  if (!final && next) body.append(el('p', 'muted', STAGE_UI.next(next.name)));
  body.append(pageButton(modal, final ? STAGE_UI.keepPlaying : STAGE_UI.go));
  modal.open(final ? STAGE_UI.finalTitle : STAGE_UI.passTitle(entry.stage), body, onClose);
}

/** หน้าสูญพันธุ์ : เริ่มใหม่ (onRestart) หรือปิดดูแผนที่ต่อ */
/** ปุ่มส่งออกเซฟ + คำอธิบาย (พงศาวดาร หน้าสูญสิ้น) */
function exportRow(onExport) {
  const row = el('div', 'row'), b = el('button', 'btn', CHRONICLE_UI.exportSave);
  b.type = 'button';
  b.addEventListener('click', onExport);
  row.append(b, el('span', 'muted', CHRONICLE_UI.exportHint));
  return row;
}

export function showExtinct(modal, clock, onRestart, onExport) {
  const body = el('div', 'page'), season = SEASON_TEXT[clock.season];
  body.append(el('p', '', STAGE_UI.extinctBody), el('p', 'muted', STAGE_UI.survived(clock.year, season, clock.day)));
  const row = el('div', 'row');
  row.append(pageButton(modal, STAGE_UI.restart, onRestart), pageButton(modal, STAGE_UI.viewMap));
  body.append(row);
  if (onExport) body.append(exportRow(onExport));
  modal.open(STAGE_UI.extinctTitle, body);
}

// ====================== หน้าเริ่มเกม ======================
/** แถวเลือกขนาดแผนที่ : onPick(mapV) เมื่อเปลี่ยน · คืน { row, hint } ที่ตรงกับ mapV ที่เลือก */
function worldPicker(current, onPick) {
  const row = el('div', 'tabs row'), hint = el('div', 'muted'), buttons = new Map();
  const choose = (mapV) => {
    for (const [v, b] of buttons) { b.classList.toggle('on', v === mapV); b.setAttribute('aria-pressed', String(v === mapV)); }
    hint.textContent = START_UI.worlds[mapV].hint;
    onPick(mapV);
  };
  for (const [key, world] of Object.entries(START_UI.worlds)) {
    const b = el('button', '', world.name), mapV = Number(key);
    b.type = 'button';
    b.addEventListener('click', () => choose(mapV));
    buttons.set(mapV, b);
    row.append(b);
  }
  choose(current);
  return { row, hint };
}

/** เริ่มหมู่บ้านใหม่ : ขนาดแผนที่ + เลข seed · saved = mapV ของโลกที่มีเซฟอยู่ (เตือนว่าจะเขียนทับเฉพาะโลกนั้น) */
function seedForm(onNew, world, saved) {
  const form = el('div', 'start-new'), input = el('input', 'seed-input'), err = el('div', 'note', ''), row = el('div', 'row'), replace = el('div', 'muted');
  let mapV = world;
  const picker = worldPicker(world, (v) => { mapV = v; replace.textContent = saved.includes(v) ? START_UI.replaceNote(START_UI.worlds[v].name) : ''; });
  input.type = 'text';
  input.inputMode = 'numeric';
  input.placeholder = START_UI.seedHint;
  input.setAttribute('aria-label', START_UI.seedLabel);
  const go = () => { err.textContent = onNew(input.value, mapV) ? '' : START_UI.seedBad; };
  const btn = el('button', 'btn primary', START_UI.newGame);
  btn.type = 'button';
  btn.addEventListener('click', go);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  row.append(input, btn);
  form.append(el('label', 'muted', START_UI.worldLabel), picker.row, picker.hint, el('label', 'muted', START_UI.seedLabel), row, err, replace);
  return form;
}

/** เซฟหนึ่งโลกบนหน้าเริ่ม : เล่นต่อได้ = ปุ่ม + วันที่และจำนวนคน · คนละรุ่นหรือเสีย = ข้อความแจ้ง · ไม่มีเซฟ = ว่าง */
function saveEntry(save, onResume) {
  const world = START_UI.worlds[save.mapV].name;
  if (save.status === 'stale') return [el('div', 'note', START_UI.stale(world, save.version))];
  if (save.status === 'broken') return [el('div', 'note', START_UI.broken(world))];
  if (save.status !== 'ok') return [];
  const resume = el('button', 'btn primary big', START_UI.resumeWorld(world));
  resume.type = 'button';
  resume.addEventListener('click', () => onResume(save.mapV));
  return [resume, el('p', 'muted', save.picking ? START_UI.resumePicking : START_UI.resumeInfo(CHRONICLE_UI.date(dateOfTick(save.tick)), save.people))];
}

/** หน้าเริ่มเกม (ปิดเองไม่ได้) : info = { saves: [{ mapV, status: 'none' | 'ok' | 'stale' | 'broken', tick?, people?, picking?, version? }], world (mapV ที่เลือกไว้ก่อน), cloud } · onResume(mapV) · onNew(seedText, mapV) → จริง = เริ่มแล้ว · เท็จ = เลขไม่ถูก (หน้านี้แจ้งเอง) */
export function showStart(modal, info, { onResume, onNew }) {
  const body = el('div', 'page start'), saved = info.saves.filter((s) => s.status === 'ok').map((s) => s.mapV);
  body.append(el('p', 'muted', START_UI.subtitle), ...info.saves.flatMap((s) => saveEntry(s, onResume)), seedForm(onNew, info.world, saved));
  if (info.cloud) body.append(el('p', 'muted', START_UI.cloudNote));
  modal.open(TITLE, body, null, true);
}

// ====================== พงศาวดาร ======================
/** วันที่ของ tick ในเกม { year, season, day } (สูตรเดียวกับ clockOf ของ sim) */
function dateOfTick(tick) {
  const count = Math.floor(tick / GAME_META.ticksPerDay / GAME_META.daysPerSeason);
  return {
    year: Math.floor(count / GAME_META.seasonsPerYear) + 1, season: SEASONS[count % GAME_META.seasonsPerYear].id,
    day: (Math.floor(tick / GAME_META.ticksPerDay) % GAME_META.daysPerSeason) + 1,
  };
}

const nameIn = (table, id, fallback) => (table[id] ? table[id].name : fallback);
/** ตัวแปลงชื่อที่ข้อความเหตุการณ์ใช้ (id → ชื่อไทย) */
const CHRONICLE_NAMES = {
  person: personName, building: (id) => nameIn(BUILDINGS, id, ''), res: (id) => nameIn(RESOURCES, id, ''),
  cause: (c) => CHRONICLE_UI.causes[c] || CHRONICLE_UI.causeUnknown, creature: (c) => CHRONICLE_UI.creatures[c] || '',
  tribeCause: (c) => CHRONICLE_UI.tribeCauses[c] || '',
};

function chronicleRow(e) {
  const fmt = CHRONICLE_UI.events[e.type], tone = CHRONICLE_UI.bad.includes(e.type) ? 'bad' : CHRONICLE_UI.good.includes(e.type) ? 'ok' : '';
  const row = el('div', `kv chron ${tone}`), when = el('span', 'muted', CHRONICLE_UI.date(dateOfTick(e.tick)));
  row.append(when, el('span', 'chron-text', fmt ? fmt(e, CHRONICLE_NAMES) : CHRONICLE_UI.unknownEvent));
  return row;
}

/** หน้าพงศาวดาร : รายการเหตุการณ์ใน history เรียงใหม่สุดขึ้นก่อน */
export function showChronicle(modal, history, onExport) {
  const body = el('div', 'page');
  if (onExport) body.append(exportRow(onExport));
  if (!history.length) body.append(el('p', 'muted', CHRONICLE_UI.empty));
  for (let i = history.length - 1; i >= 0; i--) body.append(chronicleRow(history[i]));
  modal.open(CHRONICLE_UI.title, body);
}

// ====================== การ์ดสิ่งปลูกสร้าง ======================
const STAGE_ORDER = Object.keys(SITE_UI.stages);
const PCT = 100, SIG_STEPS = 20, SKILL_DOTS = 5;
const kv = (k, v) => { const r = el('div', 'kv'); r.append(el('span', '', k), v instanceof Node ? v : el('span', '', v)); return r; };
const resText = (res, n) => `${RESOURCES[res].name} ${Math.floor(n)}`;

function stageBar(card) {
  const bar = el('div', 'stages'), now = STAGE_ORDER.indexOf(card.stage);
  STAGE_ORDER.forEach((id, i) => {
    const seg = el('i', i < now || card.done ? 'done' : i === now ? 'now' : '');
    if (i === now && !card.done) seg.style.setProperty('--p', `${Math.round(card.progress * PCT)}%`);
    seg.title = SITE_UI.stages[id];
    bar.append(seg);
  });
  return bar;
}

/** วัสดุ มาถึง/ต้องการ : ขั้นที่มีความต้องการ = ของขั้นนั้น · ขั้นอื่น = ราคาทั้งหลัง (ของที่กองอยู่ ณ ตอนนี้) */
function materialRows(card) {
  const wanted = Object.keys(card.need).length ? card.need : card.cost, out = [];
  for (const [res, n] of Object.entries(wanted)) {
    const coming = card.coming[res] ? ` · ${SITE_UI.coming(card.coming[res])}` : '';
    out.push(kv(RESOURCES[res].name, `${card.stock[res] || 0}/${n}${coming}`));
  }
  return out;
}

/** รายการของในอาคารที่เสร็จแล้ว : ผลผลิตค้าง (outputs) · วัตถุดิบ (inputs ของเสริม boost หรือฟืนกองไฟ) · ของในคลัง (อาคารที่มี storageCap) */
function stockRows(card) {
  const def = BUILDINGS[card.type], out = [], keys = Object.keys(card.stock).filter((r) => card.stock[r] > 0);
  const pick = (label, test) => { const ks = keys.filter(test); if (ks.length) out.push(kv(label, ks.map((r) => resText(r, card.stock[r])).join(' · '))); };
  const outs = Object.keys(def.outputs || {}), ins = [...Object.keys(def.inputs || {}), ...Object.keys(def.boost ? def.boost.inputs : {})];
  if (outs.length) pick(SITE_UI.outputs, (r) => outs.includes(r));
  if (def.storageCap) pick(SITE_UI.stored, () => true);
  else pick(SITE_UI.inputs, (r) => ins.includes(r) || card.type === 'campfire');   // แคมป์กลางแสดงของในคลังแล้ว (บรรทัดบน)
  return out;
}

/** ระยะพืชของนา : นาดำที่ยังไม่ปักดำบอกขั้น (ถอนกล้าที่ยังไม่เริ่มและกล้ายังไม่โต = รอกล้าโต) · อื่น ๆ ตาม crop */
function cropText(card) {
  const p = card.paddy;
  if (!p || !p.step) return SITE_UI.crops[card.crop || 0];
  return p.step === 'pull' && !p.done && p.seedling < 1 ? SITE_UI.paddyWait : SITE_UI.paddySteps[p.step];
}

/** แถวเฉพาะอาคารผลิตที่เสร็จแล้ว : คนประจำ · รอบผลิต · ระยะพืช · สัตว์ · ไฟ */
function productionRows(card) {
  const def = BUILDINGS[card.type], rows = [];
  if (def.slots) rows.push(kv(SITE_UI.crew, SITE_UI.crewN(card.workers, def.slots)));
  if (def.cycleMin || card.type === 'farm') rows.push(kv(SITE_UI.cycle, `${Math.round(card.cycle * PCT)}%`));
  if (card.type === 'farm') rows.push(kv(SITE_UI.crop, cropText(card)));
  if (card.paddy && card.paddy.sheaves) rows.push(kv(SITE_UI.sheaves, SITE_UI.sheavesN(card.paddy.sheaves)));
  if (card.type === 'pen') rows.push(kv(SITE_UI.herd, SITE_UI.herdN(card.herd)));
  if (card.type === 'campfire' || card.camp) rows.push(kv(SITE_UI.fire, card.lit ? SITE_UI.fireLit : card.fuel ? SITE_UI.fireRest : SITE_UI.fireOut));
  return [...rows, ...(card.garden ? gardenRows(card.garden) : []), ...stockRows(card)];
}

/** แถวแปลงผักข้างบ้าน : ระยะผักและที่โตแล้ว · งานต่อไป · ผู้ดูแล (เด็กโตของบ้าน / แม่ช่วงเช้าเย็น / ไม่มี) · ใครกำลังลงมือ */
function gardenRows(g) {
  const stage = SITE_UI.gardenCrops[g.crop || 0], names = g.keepers.map((k) => personName(k.id)).join(', ');
  const keeper = g.keeper === 'kid' ? SITE_UI.gardenKid(names) : g.keeper === 'mother' ? SITE_UI.gardenMom(names) : SITE_UI.gardenNobody;
  const rows = [kv(SITE_UI.garden, g.crop ? SITE_UI.gardenGrow(stage, g.grow) : stage), el('div', 'note', SITE_UI.gardenNext[g.action || 'none']), kv(SITE_UI.gardenBy, keeper)];
  if (g.working !== null) rows.push(el('div', 'note', SITE_UI.gardenNow(personName(g.working))));
  return rows;
}

/** ชื่อเขตทำงานของอาคารชนิดนี้ (เขตปลูก เขตตัดไม้ ...) */
export const zoneLabel = (type) => SITE_UI.zones[type] || SITE_UI.zoneDefault;

/** ปุ่ม "กำหนดเขต..." ของอาคารที่เลือกเขตทำงานได้ */
function zoneButton(card, editZone) {
  const b = el('button', 'btn', SITE_UI.editZone(zoneLabel(card.type)));
  b.type = 'button';
  b.addEventListener('click', () => editZone(card.id));
  return b;
}

function sitePaint(card, hide, acts, editZone) {
  const head = el('div', 'row between'), close = el('button', 'btn', SITE_UI.closeCard), body = el('div', 'card panel');
  close.type = 'button';
  close.addEventListener('click', hide);
  head.append(el('h3', '', card.name), close);
  body.append(head, stageBar(card), kv(SITE_UI.stage, SITE_UI.stages[card.stage]));
  if (!card.done) body.append(kv(SITE_UI.progress, `${Math.round(card.progress * PCT)}%`), ...materialRows(card), kv(SITE_UI.workers, SITE_UI.workersN(card.workers)));
  else body.append(...productionRows(card));
  if (WORK_ZONE[card.type] && card.done) body.append(kv(zoneLabel(card.type), !card.zone.length && WORK_ZONE[card.type].fields ? SITE_UI.zoneNone : SITE_UI.zoneN(card.zone.length)), zoneButton(card, editZone));
  const note = card.noHands ? SITE_UI.noHands : card.tapped ? SITE_UI.tapped : card.blocked ? SITE_UI.blocked[card.blocked] : !card.done && !card.workers ? SITE_UI.noWorker : '';
  if (note) body.append(el('div', 'note', note));
  for (const x of card.waits || []) body.append(el('div', 'note', SITE_UI.wait(RESOURCES[x.res].name, x.n, x.why, x.building && BUILDINGS[x.building].name)));
  if (card.house) body.append(...houseRows(card, acts));
  if (card.camp) body.append(...campRows(card.camp, acts));
  if (!card.done && !card.cancelled) body.append(actButton(SITE_UI.cancel, '', () => acts.cancel(card.id), 'danger'));
  return body;
}

function actButton(text, tip, onClick, kind = '') {
  const b = el('button', `btn ${kind}`.trim(), text);
  b.type = 'button';
  b.title = tip;
  b.addEventListener('click', onClick);
  return b;
}

/** บ้าน : ครอบครัวเจ้าของ คนอยู่/เตียง ที่มา · ปุ่มรื้อและย้าย (บ้านที่เสร็จแล้ว) */
function houseRows(card, acts) {
  const h = card.house, rows = [kv(SITE_UI.house, h.family === null ? SITE_UI.houseEmpty : SITE_UI.houseFamily(h.family, h.residents)), kv(SITE_UI.beds, SITE_UI.houseBeds(h.residents, h.beds))];
  const note = h.moving ? SITE_UI.houseMoving : h.upgradeFrom ? SITE_UI.houseGrowing(BUILDINGS[h.upgradeFrom].name) : h.selfBuilt ? SITE_UI.houseSelf : '';
  if (note) rows.push(el('div', 'note', note));
  if (!card.done) return rows;
  const row = el('div', 'row acts');
  if (h.family !== null && !h.moving) row.append(actButton(SITE_UI.move, SITE_UI.moveTip, () => acts.move(card.id)));
  row.append(actButton(SITE_UI.demolish, SITE_UI.demolishTip, () => acts.demolish(card.id), 'danger'));
  return [...rows, row];
}

/** การ์ดแคมป์กลาง : ระดับ ของในคลัง ขั้นถัดไป และปุ่มขยายเอง */
function campRows(c, acts) {
  const rows = [kv(SITE_UI.campLevel, SITE_UI.campLevelN(c.level, c.name)), kv(SITE_UI.campStore, `${c.held}/${c.cap}`)];
  if (!c.next) return [...rows, el('div', 'note', SITE_UI.campMax)];
  rows.push(kv(SITE_UI.campNext(c.next.name, c.next.cap), c.locked ? SITE_UI.campLocked(c.next.stage) : costText(c.next.cost)));
  if (c.upgrading !== null) return [...rows, el('div', 'note', SITE_UI.campUpgrading)];
  rows.push(el('div', 'note', SITE_UI.campAuto));
  if (!c.locked) { const row = el('div', 'row acts'); row.append(actButton(SITE_UI.campUp, SITE_UI.campUpTip, acts.campUp)); rows.push(row); }
  return rows;
}
const costText = (cost) => Object.entries(cost).map(([res, n]) => resText(res, n)).join(' · ');

// ====================== การ์ดคน ======================
const dots = (v) => '●'.repeat(Math.round(v * SKILL_DOTS)) + '○'.repeat(SKILL_DOTS - Math.round(v * SKILL_DOTS));
const roleName = (role) => (role && UNITS[role] ? UNITS[role].name : PERSON_UI.noRole);

/** ข้อความ "กำลังทำ" จากท่าใน snapshot : ในที่พัก · work:<งาน> · เดินถือของ · ท่าอื่น ๆ */
function doingText(p) {
  if (p.inside) return PERSON_UI.insideNow;
  if (p.pose.startsWith('work:')) return PERSON_UI.tasks[p.pose.slice(5)] || PERSON_UI.taskOther;
  const base = PERSON_UI.poses[p.pose] || PERSON_UI.poses.stand;
  return p.carry && RESOURCES[p.carry.res] ? `${base} · ${PERSON_UI.carrying(RESOURCES[p.carry.res].name)}` : base;
}

/** ข้อมูลการ์ดคน : จาก snapshot เสมอ · ถ้า summary.js มี personCard(w, id) (อายุ บ้าน ครอบครัว ฝีมือ) ก็รวมเข้ามา */
function personData(snapPerson, world) {
  const extra = typeof summary.personCard === 'function' ? summary.personCard(world, snapPerson.id) : null;
  return { ...snapPerson, ...(extra || {}) };
}

function personRows(c) {
  const rows = [kv(PERSON_UI.doing, doingText(c))];
  if (c.home !== undefined) rows.push(kv(PERSON_UI.home, c.home ? c.home.name : PERSON_UI.noHome));
  if (c.family) rows.push(kv(PERSON_UI.family, PERSON_UI.familyN(c.family)));
  const sk = c.skill && c.role ? c.skill[c.role] : undefined;
  if (sk !== undefined) rows.push(kv(PERSON_UI.skill, `${roleName(c.role)} ${dots(sk)}`));
  return rows;
}

function personPaint(c, hide) {
  const body = el('div', 'card panel'), who = el('div', 'who'), face = el('div', 'face'), id = el('div'), close = el('button', 'btn', SITE_UI.closeCard);
  face.style.background = VILLAGER.skin[c.look % VILLAGER.skin.length];
  close.type = 'button';
  close.addEventListener('click', hide);
  const age = c.age !== undefined ? ` ${PERSON_UI.ageYears(c.age)}` : '';
  id.append(el('h3', '', personName(c.id)), el('small', 'muted', `${PERSON_UI.stages[c.kind]}${age} · ${roleName(c.role)}`));
  who.append(face, id, close);
  body.append(who, ...personRows(c));
  return body;
}

/** createSiteSheet(root, { getWorld(), getSnapshot(), run(cmd), editZone(id) }) → { show(id), showPerson(id), hide(), update(), shownId(), shownSite() } · แผงขวา (สิ่งปลูกสร้างหรือคน อย่างละหนึ่งการ์ด) สร้างใหม่เมื่อเนื้อหาเปลี่ยนจริง */
export function createSiteSheet(root, deps) {
  const S = { kind: null, id: null, sig: '' };

  function hide() {
    S.kind = null;
    S.id = null;
    S.sig = '';
    root.hidden = true;
    root.replaceChildren();
  }

  const acts = {
    cancel: (id) => { deps.run({ type: 'cancel', site: id }); hide(); },
    demolish: (id) => { deps.run({ type: 'demolish', site: id }); hide(); },
    move: (id) => { hide(); deps.moveHome(id); },
    campUp: () => { deps.run({ type: 'camp_up' }); },
  };

  function present(sigSource, node) {
    const sig = JSON.stringify(sigSource);
    if (sig === S.sig) return;
    S.sig = sig;
    root.replaceChildren(node());
    root.hidden = false;
  }

  function update() {
    if (S.id === null) return;
    if (S.kind === 'person') {
      const p = deps.getSnapshot().people.find((x) => x.id === S.id);
      if (!p) return hide();
      const c = personData(p, deps.getWorld());
      return present({ id: c.id, kind: c.kind, role: c.role, look: c.look, doing: doingText(c), age: c.age, home: c.home, family: c.family, skill: c.skill }, () => personPaint(c, hide));
    }
    const card = summary.siteCard(deps.getWorld(), S.id);
    if (!card) return hide();
    return present({ ...card, zone: card.zone.length, house: card.house, camp: card.camp, progress: Math.floor(card.progress * SIG_STEPS) }, () => sitePaint(card, hide, acts, deps.editZone));
  }

  const open = (kind) => (id) => { S.kind = kind; S.id = id; S.sig = ''; update(); };
  hide();
  return { show: open('site'), showPerson: open('person'), hide, update, shownId: () => S.id, shownSite: () => (S.kind === 'site' ? S.id : null) };
}
