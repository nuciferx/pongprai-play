// modal.js — หน้าต่างลอย (โครงเปิด/ปิด) + แผงการ์ดด้านขวา (แบบ ข) : การ์ดสิ่งปลูกสร้าง/อาคารผลิต และการ์ดคน
// open(title, body) : body เป็น Node · ปิดด้วยปุ่ม ✕ · คลิกฉากหลัง · Esc จัดการที่ app.js (ปุ่มลัดอยู่ที่เดียว)
import { BUILDINGS, GATHER, PATH_B, PEN, PROTO, RECIPES, SUBURB, TOWN, UNITS, WORK_ZONE } from '../sim/gameDb.js';
import { bldgDef, clockAt, isBuildingRetired, isPathB, isProto, isTown, resDef, resourceIdsOf, stagesOf } from '../sim/state.js';
import { icon } from '../../assets/icons/icons.js';
import * as summary from '../sim/summary.js';
import { VILLAGER } from '../render/isoMap.js';
import { CHRONICLE_UI, PATH_B_UI, PERSON_UI, PIONEER_UI, PROTO_UI, REASON_TEXT, REASON_UNKNOWN, RES_INFO, SEASON_TEXT, SITE_UI, STAGE_UI, START_UI, SUB_UI, TITLE, TOWN_UI, UI, personName, resDescText, taskText, zoneLabel } from './strings.js';

/** สร้าง element (ตัวช่วยร่วมของไฟล์ ui) */
export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** จอมือถือ (ตั้งหรือนอน) : เงื่อนไขเดียวกับ @media ชุดมือถือใน index.html */
export const phoneQuery = window.matchMedia('(max-width: 560px), (max-height: 520px)');

/** createModal(root) → { open(title, body, onClose?, locked?), close(), isOpen(), isLocked() } · onClose เรียกหลังปิด (ทุกทางที่ปิด) · locked = ไม่มีปุ่ม ✕ และคลิกฉากหลังไม่ปิด (หน้าเริ่มเกม) */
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
  return { open, close, isOpen: () => !root.hidden, isLocked: () => locked };
}

// ====================== หน้าต่างรายละเอียดทรัพยากร ======================
/** ของที่อาคารทำได้นอกจาก yields/outputs : นาให้อาหาร · คอกให้ของตามตาราง PEN.slaughter */
const EXTRA_SOURCES = { farm: ['food'], pen: Object.keys(PEN.slaughter) };
/** ขนาดไอคอนใหญ่ในหน้าต่างรายละเอียด (px) */
const RES_ICON_PX = 40;
const hasKey = (obj, id) => !!obj && Object.prototype.hasOwnProperty.call(obj, id);
const addAt = (out, ats) => { for (const at of ats) if (!out.includes(at)) out.push(at); return out; };

/** อาคารและสูตรทั้งหมดของโหมด (rules = โลกหรือ summary) : โลกหลังล่มไม่มีของที่ปิดใช้ */
const bldgRows = (rules) => (isPathB(rules) ? [...Object.keys(BUILDINGS), ...Object.keys(PATH_B.buildings), ...(isTown(rules) ? TOWN.buildings.filter((id) => TOWN.sites[id]) : [])].filter((id) => !isBuildingRetired(rules, id)).map((id) => bldgDef(rules, id)) : Object.values(BUILDINGS));
const recipesOf = (rules) => Object.entries(RECIPES).filter(([id]) => resourceIdsOf(rules).includes(id));

/** อาคารที่ได้ของชนิดนี้ (yields · outputs · สูตรอาวุธ · นาและคอก) */
function sourcesOf(id, rules) {
  const out = bldgRows(rules).filter((b) => b.yields?.includes(id) || hasKey(b.outputs, id) || EXTRA_SOURCES[b.id]?.includes(id)).map((b) => b.id);
  return addAt(out, RECIPES[id]?.at || []);
}

/** อาคารที่ใช้ของชนิดนี้ (ค่าสร้าง · วัตถุดิบ · สูตรอาวุธ) */
function usesOf(id, rules) {
  const out = bldgRows(rules).filter((b) => hasKey(b.cost, id) || hasKey(b.inputs, id)).map((b) => b.id);
  for (const [, r] of recipesOf(rules)) if (hasKey(r.inputs, id)) addAt(out, r.at);
  return out;
}

/** หัวข้อ + รายการ (ว่าง = ไม่แสดง) */
function infoList(head, items) {
  if (!items.length) return [];
  const box = el('div', 'unlocked');
  box.append(el('h4', '', head), ...items.map((t) => el('div', 'kv', t)));
  return [box];
}

/** showResource(modal, id, n, rules) : หน้าต่างบอกว่าของชนิดนี้คืออะไร มีเท่าไร ได้จากไหน ใช้ที่ไหน */
export function showResource(modal, id, n, rules) {
  const nameOf = (b) => bldgDef(rules, b).name;
  const body = el('div', 'page res-detail'), top = el('div', 'res-detail-top'), big = icon(id, RES_ICON_PX);
  top.append(big, el('b', 'gold', RES_INFO.amount(n)));
  const from = [...(hasKey(GATHER, id) ? [RES_INFO.gather] : []), ...sourcesOf(id, rules).map(nameOf)];
  body.append(top, el('p', '', resDescText(isPathB(rules), id)), ...infoList(RES_INFO.fromHead, from), ...infoList(RES_INFO.useHead, usesOf(id, rules).map(nameOf)));
  modal.open(resDef(id).name, body);
}

// ====================== หน้าผ่านด่าน และหน้าสูญพันธุ์ ======================

/** ปุ่มปิดหน้า (ปิดผ่าน modal.close ให้ onClose ทำงาน) */
function pageButton(modal, label, onClick = modal.close) {
  const b = el('button', 'btn primary', label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/** รายชื่ออาคารที่ปลดล็อก */
function unlockedList(ids, rules) {
  const box = el('div', 'unlocked');
  box.append(el('h4', '', STAGE_UI.unlockedHead));
  for (const id of ids) box.append(el('div', 'kv', bldgDef(rules, id).name));
  return box;
}

/** หน้าที่พักหลังแรกเสร็จ : entry = history { type:'shelter', building, unlocks } */
function showShelterDone(modal, entry, rules, onClose) {
  const body = el('div', 'page');
  body.append(el('p', '', STAGE_UI.shelterBody(bldgDef(rules, entry.building).name)));
  if (entry.unlocks.length) body.append(unlockedList(entry.unlocks, rules));
  body.append(pageButton(modal, STAGE_UI.go));
  modal.open(STAGE_UI.shelterTitle, body, onClose);
}

/** หน้าผ่านด่าน : entry = history { type:'stage', stage, to, unlocks } · to ที่เป็นด่านไม่จำกัด = หน้าจบด่าน 3 + ปุ่มเล่นต่อ · rules = โลกหรือ summary (ตารางด่านและอาคารตามโหมด) */
export function showStagePass(modal, entry, rules, onClose) {
  if (entry.type === 'shelter') return showShelterDone(modal, entry, rules, onClose);
  const stageDef = (id) => stagesOf(rules).find((s) => s.id === id), finalBody = isPathB(rules) ? PATH_B_UI.finalBody : STAGE_UI.finalBody;
  const next = stageDef(entry.to), final = !!(next && next.endless), body = el('div', 'page');
  body.append(el('p', '', final ? finalBody : STAGE_UI.passIntro(stageDef(entry.stage).name)));
  if (entry.unlocks.length) body.append(unlockedList(entry.unlocks, rules));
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
/** แถวเลือกโลก : slot = ช่องเซฟ (คีย์ของ START_UI.worlds) · onPick(slot) เมื่อเปลี่ยน · คืน { row, hint } ที่ตรงกับโลกที่เลือก */
function worldPicker(current, onPick) {
  const row = el('div', 'tabs row'), hint = el('div', 'muted'), buttons = new Map();
  const choose = (slot) => {
    for (const [v, b] of buttons) { b.classList.toggle('on', v === slot); b.setAttribute('aria-pressed', String(v === slot)); }
    hint.textContent = START_UI.worlds[slot].hint;
    onPick(slot);
  };
  for (const [slot, world] of Object.entries(START_UI.worlds)) {
    const b = el('button', '', world.name);
    b.type = 'button';
    b.addEventListener('click', () => choose(slot));
    buttons.set(slot, b);
    row.append(b);
  }
  choose(current);
  return { row, hint };
}

/** ช่องข้อความบรรทัดเดียว : กด Enter = onEnter */
function textInput(label, placeholder, value, onEnter) {
  const input = el('input', 'seed-input');
  Object.assign(input, { type: 'text', placeholder, value });
  input.setAttribute('aria-label', label);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') onEnter(); });
  return input;
}
/** ช่องชื่อตัวฉัน (โลกหลังล่ม) */
function nameInput(value, onEnter) {
  const input = textInput(PIONEER_UI.nameLabel, PIONEER_UI.nameHint, value, onEnter);
  input.maxLength = PATH_B.pioneer.maxNameLen;
  return input;
}

/** ช่องชื่อตัวฉันบนหน้าเริ่ม พร้อมคำโปรย : แสดงเฉพาะเมื่อเลือกโลกหลังล่ม (show) */
function pioneerField(onEnter) {
  const input = nameInput(PIONEER_UI.nameStart, onEnter), nodes = [el('label', 'muted', PIONEER_UI.nameLabel), input, el('div', 'muted', PIONEER_UI.intro)];
  return { nodes, show: (on) => { for (const n of nodes) n.hidden = !on; }, value: () => input.value };
}

/** เริ่มหมู่บ้านใหม่ : โลกที่จะเล่น + ชื่อตัวฉัน (โลกหลังล่ม) + เลข seed · saved = ช่องเซฟที่มีเซฟอยู่ (เตือนว่าจะเขียนทับเฉพาะโลกนั้น) */
function seedForm(onNew, world, saved) {
  const form = el('div', 'start-new'), err = el('div', 'note', ''), row = el('div', 'row'), replace = el('div', 'muted');
  let slot = world;
  const go = () => { err.textContent = onNew(input.value, slot, me.value()) ? '' : START_UI.seedBad; };
  const input = textInput(START_UI.seedLabel, START_UI.seedHint, '', go), me = pioneerField(go);
  const picker = worldPicker(world, (v) => { slot = v; me.show(START_UI.worlds[v].pioneer === true); replace.textContent = saved.includes(v) ? START_UI.replaceNote(START_UI.worlds[v].name) : ''; });
  input.inputMode = 'numeric';
  const btn = el('button', 'btn primary', START_UI.newGame);
  btn.type = 'button';
  btn.addEventListener('click', go);
  row.append(input, btn);
  form.append(el('label', 'muted', START_UI.worldLabel), picker.row, picker.hint, ...me.nodes, el('label', 'muted', START_UI.seedLabel), row, err, replace);
  return form;
}

/** เซฟหนึ่งโลกบนหน้าเริ่ม : เล่นต่อได้ = ปุ่ม + วันที่และจำนวนคน · คนละรุ่นหรือเสีย = ข้อความแจ้ง · ไม่มีเซฟ = ว่าง */
function saveEntry(save, onResume) {
  const world = START_UI.worlds[save.slot].name;
  if (save.status === 'stale') return [el('div', 'note', START_UI.stale(world, save.version))];
  if (save.status === 'broken') return [el('div', 'note', START_UI.broken(world))];
  if (save.status !== 'ok') return [];
  const resume = el('button', 'btn primary big', START_UI.resumeWorld(world));
  resume.type = 'button';
  resume.addEventListener('click', () => onResume(save.slot));
  return [resume, el('p', 'muted', save.picking ? START_UI.resumePicking : START_UI.resumeInfo(CHRONICLE_UI.date(clockAt(save, save.tick)), save.people))];
}

/** หน้าเริ่มเกม (ปิดเองไม่ได้) : info = { saves: [{ slot, status: 'none' | 'ok' | 'stale' | 'broken', ruleset?, tick?, people?, picking?, version? }], world (ช่องเซฟที่เลือกไว้ก่อน), cloud } · onResume(slot) · onNew(seedText, slot, pioneerName) → จริง = เริ่มแล้ว · เท็จ = เลขไม่ถูก (หน้านี้แจ้งเอง) */
export function showStart(modal, info, { onResume, onNew }) {
  const body = el('div', 'page start'), saved = info.saves.filter((s) => s.status === 'ok').map((s) => s.slot);
  body.append(el('p', 'muted', START_UI.subtitle), ...info.saves.flatMap((s) => saveEntry(s, onResume)), seedForm(onNew, info.world, saved));
  if (info.cloud) body.append(el('p', 'muted', START_UI.cloudNote));
  modal.open(TITLE, body, null, true);
}

// ====================== พงศาวดาร ======================
/** ชื่อตัวฉันตามช่วงเวลา (โลกหลังล่ม) : byId = ชื่อของคนที่เคยเป็นตัวฉัน · at(tick) = ชื่อตัวฉันตอนนั้น (ไม่มี = ว่าง) · คนปัจจุบันใช้ชื่อล่าสุดเสมอ */
function pioneerNames(sum) {
  const now = sum.pioneer, eras = sum.history.filter((e) => e.type === 'pioneer_start' || e.type === 'pioneer_heir').map(({ tick, id, name }) => ({ tick, id, name }));
  if (now && !eras.some((e) => e.id === now.id)) eras.push({ tick: 0, id: now.id, name: now.name });
  const named = new Map(sum.history.filter((e) => e.type === 'pioneer_fallen').map((e) => [e.id, e.name]));   // เปลี่ยนชื่อได้ระหว่างเล่น : ใช้ชื่อตอนจากไป
  if (now) named.set(now.id, now.name);
  for (const e of eras) e.name = named.get(e.id) ?? e.name;
  return { byId: new Map(eras.map((e) => [e.id, e.name])), at: (tick) => eras.filter((e) => e.tick <= tick).at(-1)?.name ?? '' };
}

/** ตัวแปลงชื่อที่ข้อความเหตุการณ์ใช้ (id → ชื่อไทย) ตามโหมด · rules = summary */
const chronicleNames = (rules, mine = pioneerNames(rules)) => ({
  person: (id) => mine.byId.get(id) ?? personName(id), meAt: mine.at, building: (id) => bldgDef(rules, id)?.name ?? '', res: (id) => resDef(id)?.name ?? '', role: (id) => UNITS[id]?.name ?? '',
  cause: (c) => CHRONICLE_UI.causes[c] || CHRONICLE_UI.causeUnknown, creature: (c) => CHRONICLE_UI.creatures[c] || '',
  tribeCause: (c) => CHRONICLE_UI.tribeCauses[c] || '',
});

function chronicleRow(e, rules, names) {
  const fmt = CHRONICLE_UI.events[e.type], tone = CHRONICLE_UI.bad.includes(e.type) ? 'bad' : CHRONICLE_UI.good.includes(e.type) ? 'ok' : '';
  const row = el('div', `kv chron ${tone}`), when = el('span', 'muted', CHRONICLE_UI.date(clockAt(rules, e.tick)));
  row.append(when, el('span', 'chron-text', fmt ? fmt(e, { ...names, me: names.meAt(e.tick) }) : CHRONICLE_UI.unknownEvent));
  return row;
}

/** หน้าพงศาวดาร : รายการเหตุการณ์ใน sum.history เรียงใหม่สุดขึ้นก่อน (sum = summary : ปฏิทินและชื่อตามโหมด) */
export function showChronicle(modal, sum, onExport) {
  const body = el('div', 'page'), history = sum.history, names = chronicleNames(sum);
  if (onExport) body.append(exportRow(onExport));
  if (!history.length) body.append(el('p', 'muted', CHRONICLE_UI.empty));
  for (let i = history.length - 1; i >= 0; i--) body.append(chronicleRow(history[i], sum, names));
  modal.open(CHRONICLE_UI.title, body);
}

// ====================== การ์ดสิ่งปลูกสร้าง ======================
const STAGE_ORDER = Object.keys(SITE_UI.stages);
const PCT = 100, SIG_STEPS = 20, SKILL_DOTS = 5;
const kv = (k, v) => { const r = el('div', 'kv'); r.append(el('span', '', k), v instanceof Node ? v : el('span', '', v)); return r; };
const resText = (res, n) => `${resDef(res).name} ${Math.floor(n)}`;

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
    out.push(kv(resDef(res).name, `${card.stock[res] || 0}/${n}${coming}`));
  }
  return out;
}

/** รายการของในอาคารที่เสร็จแล้ว : ผลผลิตค้าง (outputs) · วัตถุดิบ (inputs ของเสริม boost หรือฟืนกองไฟ) · ของในคลัง (อาคารที่มี storageCap) */
function stockRows(card, def) {
  const out = [], keys = Object.keys(card.stock).filter((r) => card.stock[r] > 0);
  const pick = (label, test) => { const ks = keys.filter(test); if (ks.length) out.push(kv(label, ks.map((r) => resText(r, card.stock[r])).join(' · '))); };
  const outs = Object.keys(def.outputs || {}), ins = [...Object.keys(def.inputs || {}), ...Object.keys(def.boost ? def.boost.inputs : {})];
  if (outs.length) pick(SITE_UI.outputs, (r) => outs.includes(r));
  if (def.storageCap) pick(SITE_UI.stored, () => true);
  else pick(SITE_UI.inputs, (r) => ins.includes(r) || card.type === 'campfire');   // แคมป์กลางแสดงของในคลังแล้ว (บรรทัดบน)
  return out;
}

/** แปลงที่ยังไม่มีพืช : รอไถ · กำลังไถกี่ส่วน · ไถแล้วรอหว่าน · กำลังหว่านกี่ส่วน */
function plotText(plot) {
  const pct = Math.round(plot.done * PCT);
  if (!plot.tilled) return pct ? PATH_B_UI.ploughing(pct) : PATH_B_UI.plough;
  return pct ? PATH_B_UI.sowing(pct) : PATH_B_UI.crops[0];
}
/** ระยะพืชของนา (โลกหลังล่ม = พืชไร่ ไม่มีขั้นนาดำ) : นาดำที่ยังไม่ปักดำบอกขั้น (ถอนกล้าที่ยังไม่เริ่มและกล้ายังไม่โต = รอกล้าโต) · อื่น ๆ ตาม crop */
function cropText(card) {
  const p = card.paddy;
  if (card.plot && !card.crop) return plotText(card.plot);
  if (card.cropKind) return PATH_B_UI.crops[card.crop || 0];
  if (!p || !p.step) return SITE_UI.crops[card.crop || 0];
  return p.step === 'pull' && !p.done && p.seedling < 1 ? SITE_UI.paddyWait : SITE_UI.paddySteps[p.step];
}

/** ดินของนาและบ้านเพาะปลูก (โลกหลังล่ม · card.soil) : จืดกว่า PATH_B.soil.warnBelow = บอกวิธีแก้ */
function soilRows(soil, pathB) {
  if (soil === null || soil === undefined) return [];
  return [kv(SITE_UI.soil, SITE_UI.soilN(soil)), ...(soil < PATH_B.soil.warnBelow ? [el('div', 'note', pathB ? PATH_B_UI.soilHint : SITE_UI.soilHint)] : [])];
}

/** แถวเฉพาะอาคารผลิตที่เสร็จแล้ว : คนประจำ · รอบผลิต · ระยะพืช · ดิน · น้ำ · สัตว์ · ไฟ · def = แถวอาคารตามโหมด · pathB = โลกหลังล่ม */
function productionRows(card, def, pathB) {
  const rows = [];
  if (def.slots) rows.push(kv(SITE_UI.crew, SITE_UI.crewN(card.workers, def.slots)));
  if (def.cycleMin || card.type === 'farm') rows.push(kv(SITE_UI.cycle, `${Math.round(card.cycle * PCT)}%`));
  if (card.cropKind) rows.push(kv(SITE_UI.cropKind, PATH_B.crops[card.cropKind].name));
  if (card.type === 'farm') rows.push(kv(SITE_UI.crop, cropText(card)));
  if (card.paddy && card.paddy.sheaves) rows.push(kv(SITE_UI.sheaves, SITE_UI.sheavesN(card.paddy.sheaves)));
  if (def.waterCap) rows.push(kv(SITE_UI.water, SITE_UI.waterN(def.waterCap)));
  if (card.type === 'pen') rows.push(kv(SITE_UI.herd, SITE_UI.herdN(card.herd)));
  if (card.type === 'campfire' || card.camp) rows.push(kv(SITE_UI.fire, card.lit ? SITE_UI.fireLit : card.fuel ? SITE_UI.fireRest : SITE_UI.fireOut));
  return [...rows, ...soilRows(card.soil, pathB), ...(card.garden ? gardenRows(card.garden) : []), ...stockRows(card, def)];
}

/** แถวแปลงผักข้างบ้าน : ระยะผักและที่โตแล้ว · งานต่อไป · ผู้ดูแล (เด็กโตของบ้าน / แม่ช่วงเช้าเย็น / ไม่มี) · ใครกำลังลงมือ */
function gardenRows(g) {
  const stage = SITE_UI.gardenCrops[g.crop || 0], names = g.keepers.map((k) => personName(k.id)).join(', ');
  const keeper = g.keeper === 'kid' ? SITE_UI.gardenKid(names) : g.keeper === 'mother' ? SITE_UI.gardenMom(names) : SITE_UI.gardenNobody;
  const rows = [kv(SITE_UI.garden, g.crop ? SITE_UI.gardenGrow(stage, g.grow) : stage), el('div', 'note', SITE_UI.gardenNext[g.action || 'none']), kv(SITE_UI.gardenBy, keeper)];
  if (g.working !== null) rows.push(el('div', 'note', SITE_UI.gardenNow(personName(g.working))));
  return rows;
}

/** เขตทำงานของอาคารที่เลือกเขตได้ : จำนวนช่อง + ปุ่ม "กำหนดเขต..." */
function zoneRows(card, editZone, pathB) {
  const rule = WORK_ZONE[card.type], label = zoneLabel(pathB, card.type);
  if (!rule || !card.done) return [];
  const none = pathB ? PATH_B_UI.zoneNone : SITE_UI.zoneNone;
  return [kv(label, !card.zone.length && rule.fields ? none : SITE_UI.zoneN(card.zone.length)), actButton(SITE_UI.editZone(label), '', () => editZone(card.id))];
}

/** แผนปลูกของบ้านเพาะปลูก (โลกหลังล่ม) : ปลูกพืชหลัก | สลับถั่วฟื้นดิน */
function planRows(card, acts) {
  if (!card.cropPlan || !card.done) return [];
  const row = el('div', 'tabs row');
  for (const plan of PATH_B.cropPlans) {
    const b = actButton(PIONEER_UI.plans[plan], PIONEER_UI.planHint[plan], () => acts.plan(card.id, plan)), on = plan === card.cropPlan;
    b.className = on ? 'on' : '';
    b.setAttribute('aria-pressed', String(on));
    row.append(b);
  }
  return [kv(PIONEER_UI.planLabel, row), el('div', 'note', PIONEER_UI.planHint[card.cropPlan])];
}

/** ขนาดไร่ (โลกหลังล่ม) : เล็ก | กลาง | ใหญ่ · บอกจำนวนแปลงและชาวไร่ที่ต้องใช้ */
function sizeRows(card, acts) {
  if (!card.fieldSize) return [];
  const { now, tiles } = card.fieldSize;
  return [kv(PATH_B_UI.sizeLabel, sizeTabs(PATH_B.fieldSizes, now, (id) => acts.size(card.id, id))), el('div', 'note', PATH_B_UI.sizeNote(tiles, PATH_B.fieldSizes[now]))];
}

/** ขนาดสวนส้มของบ้านเพาะปลูก (เมืองที่ได้กล้าส้มแล้ว) */
function orchardRows(card, acts) {
  if (!card.orchardSize) return [];
  const O = TOWN.orchard, trees = O.sizes[card.orchardSize].tiles * O.perTile;
  return [kv(TOWN_UI.orchardLabel, sizeTabs(O.sizes, card.orchardSize, (id) => acts.orchard(card.id, id))), el('div', 'note', TOWN_UI.orchardNote(trees, trees * O.fruit))];
}
/** แถบเลือก เล็ก กลาง ใหญ่ */
function sizeTabs(sizes, now, pick) {
  const row = el('div', 'tabs row');
  for (const z of Object.values(sizes)) {
    const b = actButton(PATH_B_UI.sizes[z.id], '', () => pick(z.id));
    b.className = z.id === now ? 'on' : '';
    b.setAttribute('aria-pressed', String(z.id === now));
    row.append(b);
  }
  return row;
}

/** ปุ่มสั่งตัวฉัน : on = กำลังทำงานนี้อยู่ (ปุ่มเป็นปล่อยอิสระ) · order = เป้าของคำสั่ง { site | tile } */
function orderRow(on, label, order, acts) {
  const row = el('div', 'row acts');
  row.append(on ? actButton(PIONEER_UI.free, PIONEER_UI.freeTip, () => acts.order({ clear: true })) : actButton(label, PIONEER_UI.helpTip, () => acts.order(order), 'primary'));
  return row;
}

// ---------- ซากบ้าน (ต้นแบบ 5 วัน) ----------
/** ทางเลือกหนึ่งทางบนการ์ดซาก : ปุ่ม + ได้อะไร ใช้อะไร เสียอะไร */
function ruinChoice(label, [gain, cost, lose], onPick) {
  const box = el('div', 'ruin-choice'), row = el('div', 'row acts');
  row.append(actButton(label, gain, onPick, 'primary'));
  box.append(el('b', '', gain), el('div', 'muted', cost), el('div', 'muted', lose), row);
  return box;
}
/** การ์ดซาก : ยังไม่เลือก = สองทางเลือก · กำลังทำ = ความคืบหน้า + หยุด · เสร็จ = สรุป */
function ruinPaint(card, world, hide, acts) {
  const r = card.ruin, body = el('div', 'card panel'), head = el('div', 'row between'), items = costText(r.gives), uses = Object.keys(r.gives).map((k) => PROTO_UI.uses[k]).filter(Boolean);
  head.append(el('h3', '', r.name), actButton(SITE_UI.closeCard, '', hide));
  body.append(head, el('div', 'muted', PROTO_UI.states[r.state]));
  if (r.state === 'ruin') {
    body.append(kv(PROTO_UI.inside, items), el('div', 'note', uses[0]),
      ruinChoice(PROTO_UI.repair, [PROTO_UI.repairGain(r.beds), PROTO_UI.repairCost(costText(r.cost), r.repairHours), PROTO_UI.repairLose(items)], () => acts.ruin(card.id, 'repair')),
      ruinChoice(PROTO_UI.strip, [PROTO_UI.stripGain(items), PROTO_UI.stripCost(r.stripHours), PROTO_UI.stripLose(r.beds)], () => acts.ruin(card.id, 'strip')));
    return body;
  }
  if (card.done) {
    body.append(el('div', 'note', r.state === 'home' ? PROTO_UI.homeNote(card.house.residents, card.house.beds) : PROTO_UI.bareNote));
    return body;
  }
  body.append(stageBar(card), kv(SITE_UI.progress, `${Math.round(card.progress * PCT)}%`), ...materialRows(card), kv(SITE_UI.workers, SITE_UI.workersN(card.workers)));
  for (const x of card.waits || []) body.append(el('div', 'note', SITE_UI.wait(resDef(x.res).name, x.n, x.why, x.building && bldgDef(world, x.building).name)));
  if (card.canHelp) body.append(orderRow(card.helping, PIONEER_UI.help, { site: card.id }, acts));
  body.append(actButton(PROTO_UI.stop, '', () => acts.cancel(card.id), 'danger'));
  return body;
}

/** หน้าเปิดต้นแบบ 5 วัน */
export function showProtoIntro(modal, onClose) {
  const body = el('div', 'page');
  body.append(...PROTO_UI.intro.map((t) => el('p', '', t)), pageButton(modal, PROTO_UI.introGo));
  modal.open(PROTO_UI.introTitle, body, onClose);
}
/** หน้าจบต้นแบบ : ผลที่เลือก ของที่ไม่ได้ · เล่นแผนที่เดิม แผนที่ใหม่ หรือดูแผนที่ต่อ */
export function showProtoEnd(modal, proto, { onAgain, onFresh }) {
  const body = el('div', 'page'), row = el('div', 'row'), lost = {}, kept = proto.houses.filter((h) => h.state !== 'bare');
  for (const h of kept) for (const [res, n] of Object.entries(PROTO.finds[h.find].gives)) lost[res] = (lost[res] || 0) + n;
  body.append(el('p', '', PROTO_UI.endBody(proto.homes, proto.bare, proto.houses.length - proto.homes - proto.bare)));
  if (kept.length) body.append(el('p', 'muted', PROTO_UI.endLost(costText(lost))));
  row.append(pageButton(modal, PROTO_UI.again, onAgain), pageButton(modal, PROTO_UI.fresh, onFresh), pageButton(modal, STAGE_UI.viewMap));
  body.append(el('p', '', PROTO_UI.endAsk), row);
  modal.open(PROTO_UI.endTitle(proto.alive, proto.start), body);
}

// ---------- ต้นแบบเมือง : การ์ดซาก หน้าเปิด หน้าของที่เจอ หน้าสรุป ----------
/** การ์ดซาก : ยังไม่ค้น = น่าจะมีอะไร ใช้คนกับเสบียงเท่าไร ปุ่มส่งทีม · ทีมไปอยู่ = ความคืบหน้า · ค้นแล้ว = เจออะไร */
function townRuinPaint(card, hide, acts) {
  const r = card.townRuin, body = el('div', 'card panel'), head = el('div', 'row between'), row = el('div', 'row acts');
  head.append(el('h3', '', TOWN_UI.ruin(r.kind)), actButton(SITE_UI.closeCard, '', hide));
  body.append(head);
  if (r.state === 'done') {
    body.append(el('div', 'note', TOWN_UI.found(resDef(r.item).name)), el('div', 'muted', TOWN_UI.states.done), ...treeRows(card));
    return body;
  }
  if (r.team) {
    body.append(el('div', 'note', TOWN_UI.team(r.team, TOWN_UI.ruin(r.kind))));
    return body;
  }
  const send = actButton(TOWN_UI.send, TOWN_UI.sendTip, () => acts.explore(card.id), 'primary');
  send.disabled = !!r.plan.reason;
  row.append(send);
  if (r.picked) body.append(...treeRows(card));
  body.append(el('div', 'note', r.picked ? TOWN_UI.grovePicked : TOWN_UI.hint[r.kind]), kv(TOWN_UI.dist, TOWN_UI.distN(r.dist)), kv(TOWN_UI.crew, TOWN_UI.crewN(r.plan.team)), kv(TOWN_UI.ration, TOWN_UI.rationN(r.plan.food)), row);
  if (r.plan.reason) body.append(el('div', 'muted', REASON_TEXT[r.plan.reason]));
  return body;
}
/** ระยะของต้นส้มในช่องนี้ */
const treeRows = (card) => (card.orchard ? [kv(card.townRuin ? TOWN_UI.groveTree : TOWN_UI.treeLabel, TOWN_UI.tree(card.orchard))] : []);
export function showTownIntro(modal, onClose) {
  const body = el('div', 'page');
  body.append(...TOWN_UI.intro.map((t) => el('p', '', t)), pageButton(modal, TOWN_UI.introGo));
  modal.open(TOWN_UI.introTitle, body, onClose);
}
/** หน้าของที่เจอ : โมเดลหมุนดูได้ + ชื่อ คืออะไร เอาไปทำอะไร · สวนส้มร้าง (entry.fruit) : เลือกกล้าหรือผล · entry = history town_found · view(canvas, item) → dispose (ตัววาด 3D จาก render) */
export function showTownFound(modal, entry, view, onChoose, onClose) {
  const body = el('div', 'page found'), canvas = el('canvas', 'found-view'), text = TOWN_UI.items[entry.item];
  body.append(canvas, el('div', 'muted', TOWN_UI.turn), el('h3', 'gold', resDef(entry.item).name), el('p', '', text.what), el('p', 'note', text.will), el('p', 'muted', TOWN_UI.foundAt(TOWN_UI.ruin(entry.ruin), entry.scrap)));
  const D = TOWN.deeper, pct = (v) => Math.round(v * PCT), row = el('div', 'row found-ask');
  let stop = null, deep = false;
  const grove = !!entry.fruit, more = actButton(grove ? TOWN_UI.grovePick : TOWN_UI.deeper, '', () => { deep = true; modal.close(); });
  row.append(pageButton(modal, grove ? TOWN_UI.groveDig : TOWN_UI.carry), more);
  body.append(el('p', '', grove ? TOWN_UI.groveAsk : TOWN_UI.deeperAsk), el('p', 'muted', grove ? TOWN_UI.groveNote(entry.fruit) : TOWN_UI.deeperNote(Math.round(D.hours / TOWN.trip.team), pct(D.luck), pct(D.hurt))), row);
  modal.open(TOWN_UI.foundTitle, body, () => { stop?.(); onChoose(deep); onClose(); });
  stop = view(canvas, entry.item);
}
/** ผลของการค้นลึก : ได้อะไรเพิ่ม · มีใครเจ็บไหม */
export function showTownDeep(modal, entry, onClose) {
  const body = el('div', 'page found');
  if (entry.item) body.append(icon(entry.item, 64));
  body.append(el('p', entry.item ? 'gold' : '', entry.item ? TOWN_UI.deepLoot(resDef(entry.item).name, entry.n) : TOWN_UI.deepNone), el('p', 'note', entry.hurt == null ? TOWN_UI.deepSafe : TOWN_UI.deepHurt(personName(entry.hurt))), pageButton(modal, TOWN_UI.deepGo));
  modal.open(TOWN_UI.deepTitle, body, onClose);
}
// ---------- ชานเมืองเก่า : การ์ดป้ายทาง การ์ดอาคาร หน้าเลือกตอนทีมรอ ----------
/** ชื่ออาคารชานเมือง : ชนิดซ้ำกันเติมลำดับที่เจอ · lots = summary.town.suburb.lots */
export function subName(lots, id, kind) {
  const lot = lots.find((x) => x.id === id);
  if (!lot) return SUB_UI.kind(kind);
  const same = lots.filter((x) => x.kind === lot.kind), name = SUB_UI.kind(lot.kind);
  return same.length > 1 ? SUB_UI.nth(name, same.indexOf(lot) + 1) : name;
}
const likelyText = (kind) => (SUBURB.kinds[kind]?.loot || []).map(([res]) => resDef(res).name).join(' · ');
/** ราวเหล็ก = รื้อ ไม่ใช่ค้น : รู้ของที่จะได้แน่นอน [ชื่อของ, จำนวน] */
export const isStrip = (kind) => !!SUBURB.kinds[kind]?.strip;
const stripLoot = (kind) => { const [res, n] = SUBURB.kinds[kind].loot[0]; return [resDef(res).name, n]; };
/** หัวการ์ดชานเมือง : ชื่อ + ปุ่มปิด */
function subCard(title, hide) {
  const body = el('div', 'card panel sub-card'), head = el('div', 'row between');
  head.append(el('h3', '', title), actButton(SITE_UI.closeCard, '', hide));
  body.append(head);
  return body;
}
/** ทีมอยู่ข้างนอก : ทำอะไรอยู่ + แถบความคืบหน้า · รอเลือก = ปุ่มเปิดหน้าเลือก */
function subTeamRows(team, lots, acts) {
  const name = team.site === null ? '' : subName(lots, team.site, team.kind), rows = [el('div', 'note', SUB_UI.team(team, name))];
  if (team.doing === 'ask') { const row = el('div', 'row acts'); row.append(actButton(SUB_UI.choose, '', acts.choose, 'primary')); return [...rows, row]; }
  if (!team.progress) return rows;
  const bar = el('div', 'bar'), fill = el('i');
  fill.style.width = `${Math.round((team.progress || 0) * PCT)}%`;
  bar.append(fill);
  return [...rows, bar];
}
/** ระยะ คน เสบียง + ปุ่มส่งทีม + เหตุที่ยังส่งไม่ได้ */
function sendRows(dist, plan, label, onSend) {
  const row = el('div', 'row acts'), send = actButton(label, TOWN_UI.sendTip, onSend, 'primary');
  send.disabled = !!plan.reason;
  row.append(send);
  return [kv(TOWN_UI.dist, TOWN_UI.distN(dist)), kv(TOWN_UI.crew, TOWN_UI.crewN(plan.team)), kv(TOWN_UI.ration, TOWN_UI.rationN(plan.food)), ...(plan.reason ? [el('div', 'note', REASON_TEXT[plan.reason] || REASON_UNKNOWN)] : []), row];
}
/** การ์ดป้ายทาง : lead = summary.town.suburb.lead */
function leadPaint({ suburb, team }, hide, acts) {
  const { lead, lots } = suburb, body = subCard(SUB_UI.leadTitle(lead.road), hide);
  body.append(el('div', 'note', SUB_UI.leadNote(lead.road)), ...(team?.sub ? subTeamRows(team, lots, acts) : sendRows(lead.dist, lead.plan, SUB_UI.go, acts.scout)));
  return body;
}
/** การ์ดอาคารชานเมือง : ยังไม่ค้น = น่าจะมีอะไร ปุ่มส่งทีม · ทีมอยู่ = ความคืบหน้า · ค้นแล้ว = ได้อะไรไป */
function lotPaint(card, lots, hide, acts) {
  const r = card.lot, body = subCard(subName(lots, r.id, r.kind), hide);
  const here = r.team && r.team.doing !== 'back';
  if (here) body.append(...subTeamRows(r.team, lots, acts));
  if (r.got) body.append(el('div', 'note', SUB_UI.got(resDef(r.got.res).name, r.got.n)));
  const T = isStrip(r.kind) ? SUB_UI.strip : null;
  if (r.state === 'done' && !here) body.append(el('div', 'muted', T ? T.done : SUB_UI.doneNote));
  if (r.state !== 'ruin') return body;
  body.append(kv(T ? T.get : SUB_UI.likely, T ? stripLoot(r.kind).join(' ') : r.likely.map((id) => resDef(id).name).join(' · ')), kv(T ? T.hours : SUB_UI.hours, SUB_UI.hoursN(Math.round(r.hours / r.plan.team))), ...sendRows(r.dist, r.plan, T ? T.go : SUB_UI.search, () => acts.explore(card.id)));
  return body;
}
/** ของหนึ่งกองเป็นไอคอน + ชื่อ + จำนวน */
function loadChip({ res, n }) {
  const chip = el('span', 'res-chip');
  chip.append(icon(res, 22), document.createTextNode(resText(res, n)));
  return chip;
}
/** เหตุการณ์ที่พามาถึงหน้าเลือก : เห็นอาคารอะไร · ได้อะไร · ค้นลึกได้เพิ่มไหม ใครเจ็บ · ไม่มีรายการ = ว่าง */
function askNews(entry, lots, me) {
  if (!entry) return [];
  if (entry.type === 'sub_slump') return [el('p', '', SUB_UI.strip.seen)];
  if (entry.type === 'sub_open') return [el('p', '', SUB_UI.seen(SUB_UI.kinds(entry.kinds)))];
  const item = resDef(entry.res)?.name, name = subName(lots, entry.site, entry.kind);
  if (entry.type === 'sub_found') { const top = el('p', 'ask-got gold'); top.append(icon(entry.res, 40), document.createTextNode(`${item} ${entry.n}`), el('small', 'muted', SUB_UI.foundIn(name))); return [top]; }
  return [el('p', entry.n ? 'gold' : '', entry.n ? SUB_UI.deepMore(item, entry.n) : SUB_UI.deepNone), el('p', entry.hurt == null ? 'muted' : 'note', entry.hurt == null ? SUB_UI.deepSafe : SUB_UI.deepHurt(entry.hurt === me?.id ? me.name : personName(entry.hurt)))];
}
/** ทางเลือกที่ทำได้ตอนนี้ : แถวละ [{ to, label, note, primary }] · มือเต็ม = กลับบ้านขึ้นก่อนและเด่น · ไม่เต็ม = ไปต่อกับกลับบ้านเป็นแถวคู่ท้าย */
function askChoices(team, lots) {
  const pct = (v) => Math.round(v * PCT), full = !team.free, kindOf = (id) => lots.find((x) => x.id === id)?.kind;
  const home = { to: 'home', label: SUB_UI.back, note: SUB_UI.backNote(team.loads.length > 0), primary: full };
  const rest = (full ? [] : team.can.sites).map((id) => (isStrip(kindOf(id)) ? { to: id, label: SUB_UI.strip.pick, note: SUB_UI.strip.note(...stripLoot(kindOf(id)), Math.round(SUBURB.kinds[kindOf(id)].hours / team.members.length)) } : { to: id, label: SUB_UI.toSite(subName(lots, id, kindOf(id))), note: SUB_UI.toSiteNote(likelyText(kindOf(id))) }));
  if (team.can.deep) rest.unshift({ to: 'deep', label: SUB_UI.deep(subName(lots, team.site, team.kind)), note: SUB_UI.deepNote(pct(SUBURB.luck), pct(SUBURB.hurt)) });
  const on = team.can.on ? [{ to: 'on', label: SUB_UI.on, note: SUB_UI.onNote }] : [], rows = rest.map((c) => [c]);
  return full ? [[home], ...rows, ...(on.length ? [on] : [])] : [...rows, [...on, home]];
}
/** หน้าเลือกตอนทีมชานเมืองรอ : sum = summary · entry = เหตุการณ์ sub_* ล่าสุด (ไม่มี = null) · onChoose(to) → ข้อความเหตุผลที่ทำไม่ได้ ('' = รับคำสั่งแล้ว ปิดหน้า) */
export function showSubAsk(modal, sum, entry, onChoose, onClose) {
  const { team, suburb: { lots } } = sum.town, body = el('div', 'page sub-ask'), bag = el('div', 'ask-bag'), list = el('div', 'ask-list'), err = el('p', 'note', '');
  bag.append(el('span', 'muted', SUB_UI.carrying), ...(team.loads.length ? team.loads.map(loadChip) : [el('span', '', SUB_UI.nothing)]), el('b', team.free ? '' : 'gold', SUB_UI.free(team.free)));
  const choice = (c) => {
    const b = actButton('', '', () => { err.textContent = onChoose(c.to); if (!err.textContent) modal.close(); }, c.primary ? 'ask-btn primary' : 'ask-btn');
    b.append(el('b', '', c.label), el('span', '', c.note));
    return b;
  };
  for (const cells of askChoices(team, lots)) { const row = el('div', 'ask-row'); row.append(...cells.map(choice)); list.append(row); }
  body.append(...askNews(entry, lots, sum.pioneer), bag, ...(team.free ? [] : [el('p', 'note', SUB_UI.full)]), list, err, el('p', 'muted', SUB_UI.wait(SUBURB.waitHours)));
  modal.open(SUB_UI.askTitle[entry?.type ?? 'none'], body, onClose);
}
/** หน้าสรุปเมื่อได้ของครบ (ครั้งเดียว เล่นต่อได้) : road = ถนนเก่ายังไปไม่สุด · gap = ชั่วโมงเกมจากติดตั้งชิ้นแรกถึงส่งทีมถัดไป (null = ไม่มี) */
export function showTownEnd(modal, { day, people, gap, items, road }, onClose) {
  const body = el('div', 'page');
  body.append(el('p', '', TOWN_UI.endBody(day, people)), ...items.map((id) => { const row = kv(resDef(id).name, TOWN_UI.items[id].now); row.firstChild.prepend(icon(id, 24)); return row; }));
  if (gap !== null) body.append(el('p', 'muted', TOWN_UI.endGap(gap)));
  body.append(el('p', 'gold', road ? TOWN_UI.endAsk : TOWN_UI.endAskDone), pageButton(modal, TOWN_UI.endGo));
  modal.open(TOWN_UI.endTitle, body, onClose);
}

function sitePaint(card, world, hide, acts, editZone, lots) {
  if (card.lot) return lotPaint(card, lots, hide, acts);
  if (card.townRuin) return townRuinPaint(card, hide, acts);
  if (card.ruin) return ruinPaint(card, world, hide, acts);
  const head = el('div', 'row between'), close = el('button', 'btn', SITE_UI.closeCard), body = el('div', 'card panel');
  close.type = 'button';
  close.addEventListener('click', hide);
  head.append(el('h3', '', card.name), close);
  body.append(head, stageBar(card), kv(SITE_UI.stage, SITE_UI.stages[card.stage]));
  if (!card.done) body.append(kv(SITE_UI.progress, `${Math.round(card.progress * PCT)}%`), ...materialRows(card), kv(SITE_UI.workers, SITE_UI.workersN(card.workers)));
  else body.append(...productionRows(card, bldgDef(world, card.type), isPathB(world)));
  if (card.installed) { const row = kv(resDef(card.installed).name, TOWN_UI.installed); row.firstChild.prepend(icon(card.installed, 22)); body.append(row, el('div', 'note', TOWN_UI.items[card.installed].now)); }
  body.append(...treeRows(card), ...sizeRows(card, acts), ...orchardRows(card, acts), ...planRows(card, acts), ...zoneRows(card, editZone, isPathB(world)));
  const note = card.noHands ? SITE_UI.noHands : card.tapped ? SITE_UI.tapped : card.blocked ? SITE_UI.blocked[card.blocked] : !card.done && !card.workers ? SITE_UI.noWorker : '';
  if (note) body.append(el('div', 'note', note));
  for (const x of card.waits || []) body.append(el('div', 'note', SITE_UI.wait(resDef(x.res).name, x.n, x.why, x.building && bldgDef(world, x.building).name)));
  if (card.house) body.append(...houseRows(card, acts, isTown(world)));
  const brief = isProto(world) || isTown(world);
  if (card.camp) body.append(...campRows(brief ? { ...card.camp, next: null } : card.camp, acts, brief));
  if (card.canHelp) body.append(orderRow(card.helping, PIONEER_UI.help, { site: card.id }, acts));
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
function houseRows(card, acts, brief = false) {
  const h = card.house, rows = [kv(SITE_UI.house, h.family === null ? SITE_UI.houseEmpty : SITE_UI.houseFamily(h.family, h.residents)), kv(SITE_UI.beds, SITE_UI.houseBeds(h.residents, h.beds))];
  const note = h.moving ? SITE_UI.houseMoving : h.upgradeFrom ? SITE_UI.houseGrowing(BUILDINGS[h.upgradeFrom].name) : h.selfBuilt ? SITE_UI.houseSelf : '';
  if (note) rows.push(el('div', 'note', note));
  if (!card.done || brief) return rows;   // ต้นแบบเมืองไม่ย้ายและไม่รื้อบ้าน
  const row = el('div', 'row acts');
  if (h.family !== null && !h.moving) row.append(actButton(SITE_UI.move, SITE_UI.moveTip, () => acts.move(card.id)));
  row.append(actButton(SITE_UI.demolish, SITE_UI.demolishTip, () => acts.demolish(card.id), 'danger'));
  return [...rows, row];
}

/** การ์ดแคมป์กลาง : ระดับ ของในคลัง ขั้นถัดไป และปุ่มขยายเอง */
function campRows(c, acts, brief = false) {
  const rows = [kv(SITE_UI.campLevel, SITE_UI.campLevelN(c.level, c.name)), kv(SITE_UI.campStore, `${c.held}/${c.cap}`)];
  if (brief) return rows;   // ต้นแบบ 5 วันไม่ขยายแคมป์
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
function doingText(p, pathB) {
  if (p.inside) return PERSON_UI.insideNow;
  if (p.pose.startsWith('work:')) return taskText(pathB, p.pose.slice(5));
  const base = PERSON_UI.poses[p.pose] || PERSON_UI.poses.stand;
  return p.carry && resDef(p.carry.res) ? `${base} · ${PERSON_UI.carrying(resDef(p.carry.res).name)}` : base;
}

/** ข้อมูลการ์ดคน : จาก snapshot เสมอ · ถ้า summary.js มี personCard(w, id) (อายุ บ้าน ครอบครัว ฝีมือ) ก็รวมเข้ามา */
function personData(snapPerson, world) {
  const extra = typeof summary.personCard === 'function' ? summary.personCard(world, snapPerson.id) : null;
  return { ...snapPerson, ...(extra || {}) };
}

function personRows(c, pathB) {
  const rows = [kv(PERSON_UI.doing, doingText(c, pathB))];
  if (c.home !== undefined) rows.push(kv(c.pioneer ? PIONEER_UI.homeMine : PERSON_UI.home, c.home ? c.home.name : PERSON_UI.noHome));
  if (c.family) rows.push(kv(PERSON_UI.family, PERSON_UI.familyN(c.family)));
  const sk = c.skill && c.role ? c.skill[c.role] : undefined;
  if (sk !== undefined) rows.push(kv(PERSON_UI.skill, `${roleName(c.role)} ${dots(sk)}`));
  return rows;
}

/** ปุ่มบนการ์ดของตัวฉัน : ตามกล้อง · แก้ชื่อ · ปล่อยอิสระ (เมื่อมีงานที่สั่งไว้) */
function pioneerRow(me, acts) {
  const row = el('div', 'row acts');
  row.append(actButton(me.following ? PIONEER_UI.followOn : PIONEER_UI.follow, PIONEER_UI.followTip, acts.follow, me.following ? 'primary' : ''), actButton(PIONEER_UI.rename, '', acts.rename));
  if (me.ordered) row.append(actButton(PIONEER_UI.free, PIONEER_UI.freeTip, () => acts.order({ clear: true })));
  return row;
}

/** me = { following, ordered } เมื่อคนนี้คือตัวฉัน · คนอื่น = null */
function personPaint(c, hide, pathB, me, acts) {
  const body = el('div', 'card panel'), who = el('div', 'who'), face = el('div', 'face'), id = el('div'), close = el('button', 'btn', SITE_UI.closeCard);
  face.style.background = VILLAGER.skin[c.look % VILLAGER.skin.length];
  close.type = 'button';
  close.addEventListener('click', hide);
  const age = c.age !== undefined ? ` ${PERSON_UI.ageYears(c.age)}` : '';
  id.append(el('h3', '', c.pioneer || personName(c.id)), el('small', 'muted', `${me ? `${PIONEER_UI.me} · ` : ''}${PERSON_UI.stages[c.kind]}${age} · ${roleName(c.role)}`));
  who.append(face, id, close);
  body.append(who, ...personRows(c, pathB), ...(me ? [pioneerRow(me, acts)] : []));
  return body;
}

// ====================== การ์ดช่องว่างที่มีของให้เก็บ (โลกหลังล่ม) ======================
function tilePaint(card, hide, acts) {
  const body = el('div', 'card panel'), head = el('div', 'row between'), G = PIONEER_UI.goods;
  head.append(el('h3', '', PIONEER_UI.tileHead), actButton(SITE_UI.closeCard, '', hide));
  body.append(head, ...Object.keys(G).filter((k) => card.goods[k] > 0).map((k) => kv(G[k], PIONEER_UI.goodsN(card.goods[k]))));
  if (card.reason) body.append(el('div', 'note', REASON_TEXT[card.reason] || REASON_UNKNOWN));
  else body.append(el('div', 'note', PIONEER_UI.tileMode(G[card.mode])), orderRow(card.ordered, PIONEER_UI.gather, { tile: card.tile }, acts));
  return body;
}

// ====================== ตัวฉัน : ตั้งชื่อ และเลือกผู้สืบทอด (โลกหลังล่ม) ======================
/** หน้าแก้ชื่อตัวฉัน : onSave(name) แล้วปิด */
export function showRename(modal, name, onSave, onClose) {
  const save = () => { onSave(input.value); modal.close(); }, input = nameInput(name, save), body = el('div', 'page start'), row = el('div', 'row');
  row.append(input, pageButton(modal, PIONEER_UI.save, save));
  body.append(row);
  modal.open(PIONEER_UI.renameTitle, body, onClose);
  input.focus();
}

/** หน้าเลือกผู้สืบทอด (ปิดเองไม่ได้) : ครอบครัวเดียวกันก่อน · มีผู้ใหญ่ = เลือกได้เฉพาะผู้ใหญ่ · ชื่อเริ่มต้น = ชื่อเดิมของคนที่เลือก · onPick(personId, name) → ปฏิเสธ = ข้อความเหตุผล · สำเร็จ = '' แล้วปิด */
export function showHeir(modal, pioneer, onPick, onClose) {
  const grown = pioneer.heirCandidates.filter((c) => c.stage === 'adult'), rows = grown.length ? grown : pioneer.heirCandidates;
  const body = el('div', 'page start'), list = el('div', 'unlocked'), err = el('div', 'note', ''), row = el('div', 'row'), buttons = new Map();
  let chosen = null;
  const go = () => { err.textContent = onPick(chosen, input.value); if (!err.textContent) modal.close(); }, input = nameInput('', go);
  const choose = (id) => { chosen = id; input.value = personName(id); for (const [k, b] of buttons) { b.classList.toggle('next', k === id); b.setAttribute('aria-pressed', String(k === id)); } };
  for (const c of rows) {
    const b = actButton('', '', () => choose(c.id));
    b.className = 'goal';
    b.append(el('span', '', PIONEER_UI.heirRow(personName(c.id), PERSON_UI.stages[c.stage], PERSON_UI.ageYears(c.age), roleName(c.role))), el('span', 'gold', c.sameFamily ? PIONEER_UI.heirKin : ''));
    buttons.set(c.id, b);
    list.append(b);
  }
  row.append(input, pageButton(modal, PIONEER_UI.heirGo, go));
  body.append(el('p', '', PIONEER_UI.heirBody), list, el('label', 'muted', PIONEER_UI.nameLabel), row, err);
  choose(rows[0].id);
  modal.open(PIONEER_UI.heirTitle(pioneer.name), body, onClose, true);
}

/** createSiteSheet(root, { getWorld(), getSnapshot(), getSummary(), onChoose(), run(cmd), editZone(id), moveHome(id), onFollow(), isFollowing(), onRename() }) → { show(id), showPerson(id), showTile(idx), showLead(), hide(), update(), shownId(), shownSite() } · แผงขวา (สิ่งปลูกสร้าง คน หรือช่องที่มีของให้เก็บ ครั้งละหนึ่งการ์ด) สร้างใหม่เมื่อเนื้อหาเปลี่ยนจริง */
export function createSiteSheet(root, deps) {
  const S = { kind: null, id: null, sig: '', err: '' };   // err = เหตุผลที่คำสั่งล่าสุดจากการ์ดนี้ถูกปฏิเสธ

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
    ruin: (id, act) => tell(deps.run({ type: 'ruin', site: id, act })),
    explore: (id) => tell(deps.run({ type: 'explore', site: id })),
    scout: () => tell(deps.run({ type: 'scout' })),
    choose: () => deps.onChoose(),
    campUp: () => { deps.run({ type: 'camp_up' }); },
    size: (id, size) => tell(deps.run({ type: 'field_size', site: id, size })),
    orchard: (id, size) => tell(deps.run({ type: 'orchard_size', site: id, size })),
    plan: (id, plan) => tell(deps.run({ type: 'crop_plan', site: id, plan })),
    order: (target) => tell(deps.run({ type: 'pioneer_order', ...target })),
    follow: () => { deps.onFollow(); update(); },
    rename: () => deps.onRename(),
  };
  const tell = (r) => { S.err = r.ok ? '' : REASON_TEXT[r.reason] || REASON_UNKNOWN; update(); };

  function present(sigSource, node) {
    const sig = JSON.stringify([sigSource, S.err]);
    if (sig === S.sig) return;
    S.sig = sig;
    const card = node();
    if (S.err) card.append(el('div', 'note', S.err));
    root.replaceChildren(card);
    root.hidden = false;
  }

  function updatePerson() {
    const p = deps.getSnapshot().people.find((x) => x.id === S.id), world = deps.getWorld(), pathB = isPathB(world);
    if (!p) return hide();
    const c = personData(p, world), me = c.pioneer ? { following: deps.isFollowing(), ordered: deps.getSnapshot().pioneer.orderTile !== null } : null;
    present({ id: c.id, kind: c.kind, role: c.role, look: c.look, doing: doingText(c, pathB), age: c.age, home: c.home, family: c.family, skill: c.skill, name: c.pioneer, me }, () => personPaint(c, hide, pathB, me, acts));
  }

  function updateTile() {
    const card = summary.tileCard(deps.getWorld(), S.id);
    if (!card) return hide();
    present(card, () => tilePaint(card, hide, acts));
  }

  function updateLead() {
    const { suburb, team } = deps.getSummary().town || {};
    if (!suburb?.lead) return hide();
    present([suburb.lead, team], () => leadPaint({ suburb, team }, hide, acts));
  }

  function update() {
    if (S.id === null) return;
    if (S.kind === 'lead') return updateLead();
    if (S.kind === 'person') return updatePerson();
    if (S.kind === 'tile') return updateTile();
    const card = summary.siteCard(deps.getWorld(), S.id);
    if (!card) return hide();
    return present({ ...card, zone: card.zone.length, house: card.house, camp: card.camp, progress: Math.floor(card.progress * SIG_STEPS) }, () => sitePaint(card, deps.getWorld(), hide, acts, deps.editZone, card.lot && deps.getSummary().town.suburb.lots));
  }

  const open = (kind) => (id) => { S.kind = kind; S.id = id; S.sig = ''; S.err = ''; update(); };
  hide();
  return { show: open('site'), showPerson: open('person'), showTile: open('tile'), showLead: () => open('lead')('lead'), hide, update, shownId: () => S.id, shownSite: () => (S.kind === 'site' ? S.id : null) };
}
