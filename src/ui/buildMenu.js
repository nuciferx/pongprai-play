// buildMenu.js — ลิ้นชักสร้างด้านล่าง (แบบ ข) + โหมดเลือกช่อง : แท็บ 7 หมวด · การ์ดอาคารพร้อมราคาและ "ใช้ทำอะไร" · อาคารที่ยังล็อกแสดงจางพร้อมเงื่อนไขปลด
// อ่านโลกผ่าน buildWorldSummary / placementMask · เปลี่ยนโลกผ่าน deps.run(command) เท่านั้น · ไฮไลต์ช่อง วงรัศมี และเงาอาคารวาดโดย render ผ่าน deps.setOverlay (2D หรือ 3D)
// createCampPicker = แถบเลือกจุดตั้งแคมป์ของหุบเขาใหญ่ (ก่อนโลกเริ่มเดิน) ใช้ชั้นไฮไลต์และการแตะซ้ำแบบเดียวกัน
// เลือกช่อง (เมาส์) : คลิกช่องเขียวครั้งแรก = เลือก (ทอง + วงรัศมี) · คลิกซ้ำ = วาง · Esc หรือคลิกขวา = ยกเลิก
// เลือกช่อง (นิ้ว/จอมือถือ) : เลือกอาคารแล้วลิ้นชักปิด เลือกช่องใกล้หมู่บ้านให้ก่อน · แตะช่องเขียวอื่น = ย้ายที่ · ปุ่มในแถบล่าง = ยืนยัน/ยกเลิก
import { START, WORK_ZONE } from '../sim/gameDb.js';
import { bldgDef, bldgListOf, isPathB, resDef, startOf } from '../sim/state.js';
import { buildWorldSummary, campSight, campStartMask, homeMoveMask, placementBlock, placementMask, siteCard, zoneMask } from '../sim/summary.js';
import { neighbor } from '../sim/map.js';
import { buildingIconUrl, icon } from '../../assets/icons/icons.js';
import { el, phoneQuery } from './modal.js';
import { BUILD_TABS, BUILD_UI, CAMP_PICK_UI, PLACE_BLOCK, REASON_TEXT, REASON_UNKNOWN, purposeText, zoneLabel } from './strings.js';

/** หมวดของอาคารแต่ละชนิดในลิ้นชัก (คัมภีร์หัวข้อ 13 รอบ 3) · ที่เดียวของโปรเจกต์ · ไม่อยู่ในตาราง = หมวดส่วนกลาง
 *  รายการการ์ดอ่านจาก bldgListOf ของ sim (ตามโหมดของโลก) : ชนิดที่ยังไม่มีใน sim ไม่แสดง แม้อยู่ในตารางนี้ */
const TAB_OF = Object.freeze({
  town_home: 'shelter', town_shop: 'craft', tent: 'shelter', gable_house: 'shelter', family_house: 'shelter',
  farmstead: 'food', pen: 'food', hunter: 'food', fisher: 'food', salt_lick: 'food',
  woodcutter: 'raw', nursery: 'raw', clay_pit: 'raw', quarry: 'raw', prospector: 'raw', mine: 'raw', salt_works: 'raw',
  kiln: 'craft', smokehouse: 'craft', tannery: 'craft', charcoal_kiln: 'craft', smelter: 'craft', forge: 'craft',
  storehouse: 'store', cistern: 'store', bridge: 'store', cliff_scaffold: 'store',
  watchtower: 'defense', outpost: 'defense', stone_wall: 'defense',
  campfire: 'common', townhall: 'common', monument: 'common',
});
const TAB_DEFAULT = 'common', TAB_START = 'shelter';
/** โหมดแก้เขตปลูกของเรือนเพาะกล้า : ชนิดอาคารและคำสั่ง sim · แตะ 1 ครั้ง = ช่องนั้นกับเพื่อนบ้าน 6 ช่อง */
const ZONE = Object.freeze({ command: 'work_zone', neighbors: [0, 1, 2, 3, 4, 5] });
/** ฟิลด์รัศมีของอาคารใน BUILDINGS (หน่วย = ช่อง) */
const RADIUS_FIELDS = Object.freeze(['warmRadius', 'guardRadius', 'scareWildlifeRadius']);
/** class บน body ตอนลิ้นชักเปิด (CSS ยกแถบนโยบายขึ้นพ้นลิ้นชัก) */
const DRAWER_CLASS = 'drawer-open';
/** จอสัมผัส : ข้อความไม่อ้างแป้นพิมพ์และคลิกขวา */
const TOUCH = window.matchMedia('(pointer: coarse)').matches;
/** วางด้วยปุ่มยืนยันแทนการแตะซ้ำ : จอสัมผัสทุกขนาด และจอเล็กแบบมือถือ */
const byButton = () => TOUCH || phoneQuery.matches;
/** class บน body ระหว่างเลือกช่อง (CSS ซ่อนแผงอื่นให้เห็นแผนที่) · ข้อความผลการวางบนจอเล็กหายเองในกี่ ms */
const PLACING_CLASS = 'placing', TOAST_MS = 4000;

const tabOf = (id) => TAB_OF[id] || TAB_DEFAULT;
const radiiOf = (def) => [...new Set(RADIUS_FIELDS.map((f) => def[f]).filter(Boolean))];

function costRow(cost) {
  const row = el('div', 'cost');
  for (const [res, n] of Object.entries(cost)) {
    const s = el('span', '', String(n));
    s.title = resDef(res).name;
    s.prepend(icon(res));
    row.append(s);
  }
  return row;
}

/** createBuildMenu(root, { getWorld(), run(cmd) → result, setOverlay(o), onZoneDone(siteId), goTo(idx) }) → { tick(w), handleTile(tile), cancelPlacing(), toggle(), escape() → bool, isPlacing(), preview(id, tileIdx), focus(id), editZone(siteId) } */
export function createBuildMenu(root, deps) {
  const S = { open: false, edit: null, move: null, tab: TAB_START, sel: null, tile: -1, mask: null, block: '', msg: '', stage: -1, shelterFirst: null };
  const launcher = el('button', 'build-open panel', TOUCH ? BUILD_UI.open : BUILD_UI.openKey), drawer = el('div', 'drawer panel'), hint = el('div', 'place-hint panel');
  const zoneOk = el('button', 'btn', BUILD_UI.zoneOk), zoneCancel = el('button', 'btn', BUILD_UI.zoneCancel);
  const spotOk = el('button', 'btn primary'), spotCancel = el('button', 'btn', BUILD_UI.spotCancel);
  for (const b of [launcher, zoneOk, zoneCancel, spotOk, spotCancel]) b.type = 'button';
  root.replaceChildren(launcher, drawer, hint);

  const defOf = (id) => bldgDef(deps.getWorld(), id), nameOf = () => defOf(S.sel).name;
  /** รายการการ์ด : ไม่มีงานขยายแคมป์ (สั่งจากการ์ดแคมป์) · โลกหลังล่มไม่แสดงของที่ชาวบ้านตั้งเอง (นา นั่งร้าน) */
  const buildable = () => bldgListOf(deps.getWorld()).filter((b) => !b.auto || !isPathB(deps.getWorld()));

  function showHint() {
    const pick = byButton() ? (S.tile >= 0 ? BUILD_UI.spotReady : BUILD_UI.spotPick) : S.move !== null ? BUILD_UI.movePick : BUILD_UI.pickTile;
    const text = S.msg || (S.sel ? S.block || pick(nameOf(), TOUCH) : S.edit ? BUILD_UI.zoneEditHint(zoneLabel(isPathB(deps.getWorld()), S.edit.type), defOf(S.edit.type).name, S.edit.draft.size) : '');
    hint.textContent = text;
    if (S.edit) hint.append(zoneOk, zoneCancel);
    else if (S.sel && byButton()) hint.append(spotButtons());
    hint.hidden = !text;
  }

  /** ปุ่มยืนยัน/ยกเลิกใต้ข้อความ (จอสัมผัส) : ยังไม่เลือกช่อง = ปุ่มยืนยันจาง */
  function spotButtons() {
    const row = el('div', 'spot-acts');
    spotOk.textContent = S.move !== null ? BUILD_UI.spotMove : BUILD_UI.spotOk;
    spotOk.disabled = S.tile < 0;
    row.append(spotCancel, spotOk);
    return row;
  }

  /** เลือกช่องเขียวที่ใกล้หมู่บ้านที่สุดให้ก่อน แล้วพากล้องไป (จอสัมผัส) : กดปุ่มยืนยันได้ทันที หรือแตะช่องอื่น */
  function suggestSpot() {
    const { tiles, start } = deps.getWorld().map, far = (i) => (tiles[i].x - start.x) ** 2 + (tiles[i].y - start.y) ** 2;
    let best = -1;
    S.mask.forEach((ok, i) => { if (ok && (best < 0 || far(i) < far(best))) best = i; });
    if (best < 0) return;
    S.tile = best;
    overlay();
    deps.goTo?.(best);
  }

  function overlay() {
    if (S.edit) return zoneOverlay();
    if (!S.sel) return deps.setOverlay();
    S.mask = S.move !== null ? homeMoveMask(deps.getWorld(), S.move) || new Uint8Array(0) : placementMask(deps.getWorld(), S.sel);
    if (S.move !== null && !S.mask.length) return cancelPlacing();   // บ้านหายระหว่างเลือก
    S.block = S.mask.some(Boolean) || S.move !== null ? '' : blockText(deps.getWorld(), S.sel);
    if (S.tile >= 0 && !S.mask[S.tile]) S.tile = -1;
    deps.setOverlay({ building: S.sel, mask: S.mask, sel: S.tile, radii: radiiOf(defOf(S.sel)) });
  }

  /** ไม่มีช่องไหนวางได้เลย : ข้อความบอกเหตุและทางแก้ (ว่าง = ไม่รู้เหตุ ใช้คำแนะนำปกติ) */
  function blockText(w, id) {
    const key = placementBlock(w, id), f = key && PLACE_BLOCK[key];
    if (!f) return '';
    const unlocked = buildWorldSummary(w).unlocked;
    return f(defOf(id).name, { stage: w.stage, bridgeStage: defOf('bridge').stage, prospector: unlocked.includes('prospector') });
  }

  function card(b, unlocked, shelterFirst, selfBuilt) {
    const c = el('button', `bcard${b.id === S.sel ? ' sel' : ''}${unlocked ? '' : ' lock'}`, b.name);
    const img = el('img');
    img.src = buildingIconUrl(b.id);
    img.alt = '';
    c.type = 'button';
    c.prepend(img);
    const purpose = purposeText(isPathB(deps.getWorld()), b.id);
    if (purpose) c.append(el('div', 'why', purpose));
    if (unlocked) c.append(costRow(b.cost), ...(b.beds ? [el('div', 'muted', BUILD_UI.beds(b.beds))] : []));
    else if (selfBuilt) {   // บ้าน : แสดงไว้แต่กดวางไม่ได้ (HOMES.playerPlaces เปิดเมื่อจำเป็น)
      c.append(el('div', 'cost', BUILD_UI.selfBuilt), el('div', 'muted', BUILD_UI.beds(b.beds)));
      c.title = BUILD_UI.selfBuiltTip;
    } else {
      const tip = shelterFirst ? BUILD_UI.shelterFirstTip : BUILD_UI.lockedTip(b.stage);
      c.append(el('div', 'cost', shelterFirst ? BUILD_UI.shelterFirst : BUILD_UI.lockedAt(b.stage)));
      c.title = tip;
    }
    c.addEventListener('click', () => (unlocked ? choose(b.id) : say(c.title)));
    return c;
  }

  /** ชั้นไฮไลต์ของโหมดแก้เขต : มาสก์ช่องที่ sim จะรับ + ร่างปัจจุบัน · เรือนหาย = ออกจากโหมด */
  function zoneOverlay() {
    const mask = zoneMask(deps.getWorld(), S.edit.site);
    if (!mask) return exitZone('');
    S.edit.mask = mask;
    deps.setOverlay({ zone: { mask, draft: S.edit.draft, site: S.edit.site } });
  }

  /** เข้าโหมดแก้เขตทำงานของอาคาร siteId (การ์ดอาคารเรียก) : ปิดลิ้นชัก · ร่าง = เขตปัจจุบัน */
  function editZone(siteId) {
    const card = siteCard(deps.getWorld(), siteId);
    if (!card || !WORK_ZONE[card.type] || !card.done || card.cancelled) return;
    S.open = false;
    S.sel = null;
    S.tile = -1;
    S.msg = '';
    S.edit = { site: siteId, type: card.type, draft: new Set(card.zone), mask: null };
    overlay();
    render();
  }

  /** ออกจากโหมดแก้เขต (ตกลง ยกเลิก หรือเรือนหาย) : ล้างไฮไลต์ แล้วบอก app ให้เปิดการ์ดเรือนคืน */
  function exitZone(msg) {
    const site = S.edit.site;
    S.edit = null;
    S.msg = msg;
    deps.setOverlay();
    render();
    deps.onZoneDone(site);
  }

  function saveZone() {
    const r = deps.run({ type: ZONE.command, site: S.edit.site, tiles: [...S.edit.draft] }) || {};
    exitZone(r.ok ? BUILD_UI.zoneSaved(zoneLabel(isPathB(deps.getWorld()), S.edit.type), r.kept, r.skipped) : REASON_TEXT[r.reason] || REASON_UNKNOWN);
  }

  /** แตะช่องในโหมดแก้เขต : ช่องนี้อยู่ในร่างแล้ว = ลบทั้งพุ่ม (ช่องกลาง + เพื่อนบ้าน 6) · ยังไม่อยู่ = เพิ่มทั้งพุ่มเฉพาะช่องที่ mask รับ */
  function paintZone(tile) {
    const { draft, mask } = S.edit, m = deps.getWorld().map;
    const bush = [tile, ...ZONE.neighbors.map((e) => neighbor(m, tile, e)).filter(Boolean)].map((t) => t.idx);
    if (draft.has(tile.idx)) bush.forEach((i) => draft.delete(i));
    else {
      const add = bush.filter((i) => mask[i] && !draft.has(i));
      if (!add.length) return say(BUILD_UI.zoneOutside);
      add.forEach((i) => draft.add(i));
    }
    S.msg = '';
    overlay();
    showHint();
  }

  /** จอมือถือ : ไม่มีแท็บ รวมทุกหมวดเป็นตารางเดียว สร้างได้ตอนนี้ขึ้นก่อน */
  function phoneList(unlocked) {
    const order = Object.keys(BUILD_TABS), rank = (b) => (unlocked.has(b.id) ? 0 : order.length + 1) + order.indexOf(tabOf(b.id));
    return buildable().sort((a, b) => rank(a) - rank(b));
  }

  /** แท็บหมวด : ป้ายต่อท้ายด้วยจำนวนที่สร้างได้ตอนนี้/ทั้งหมดในหมวด */
  function tabs(unlocked) {
    const row = el('div', 'tabs row');
    for (const [id, label] of Object.entries(BUILD_TABS)) {
      const all = buildable().filter((b) => tabOf(b.id) === id), open = all.filter((b) => unlocked.has(b.id)).length;
      const t = el('button', id === S.tab ? 'on' : '', label);
      t.append(el('small', 'tab-n', BUILD_UI.tabCount(open, all.length)));
      t.type = 'button';
      t.addEventListener('click', () => { S.tab = id; render(); });
      row.append(t);
    }
    return row;
  }

  function render() {
    const phone = phoneQuery.matches;
    launcher.hidden = S.open || (byButton() && (!!S.sel || !!S.edit)) || deps.getWorld().pickingCamp;   // ยังไม่มีหมู่บ้าน : ยังสร้างอะไรไม่ได้
    drawer.hidden = !S.open;
    document.body.classList.toggle(DRAWER_CLASS, S.open);
    document.body.classList.toggle(PLACING_CLASS, !!S.sel || !!S.edit);
    showHint();
    if (!S.open) return;
    const sum = buildWorldSummary(deps.getWorld()), unlocked = new Set(sum.unlocked), strip = el('div', 'strip');
    const list = phone ? phoneList(unlocked) : buildable().filter((b) => tabOf(b.id) === S.tab);
    const reached = (b) => b.stage <= deps.getWorld().stage;
    for (const b of list) strip.append(card(b, unlocked.has(b.id), sum.shelterFirst && reached(b), sum.selfBuilt && !!b.beds && reached(b)));
    if (!list.length) strip.append(el('span', 'muted', BUILD_UI.empty));
    const close = el('button', 'btn', phone ? BUILD_UI.closeMark : BUILD_UI.close);
    close.type = 'button';
    close.addEventListener('click', closeDrawer);
    drawer.replaceChildren(el('div', 'head'), strip);
    drawer.firstChild.append(phone ? el('b', 'gold', BUILD_UI.open) : tabs(unlocked), close);
  }

  function say(text) { S.msg = text; showHint(); }

  /** ข้อความผลบนจอเล็ก : แสดงครู่เดียวแล้วคืนจอ */
  function toast(text) {
    say(text);
    setTimeout(() => { if (S.msg === text && !S.sel) say(''); }, TOAST_MS);
  }

  function choose(id) {
    S.sel = id;
    S.tile = -1;
    S.msg = '';
    if (byButton()) S.open = false;
    overlay();
    if (byButton()) suggestSpot();
    render();
  }

  function cancelPlacing() {
    if (S.edit) return exitZone('');
    S.move = null;
    S.sel = null;
    S.tile = -1;
    S.msg = '';
    overlay();
    render();
  }

  function closeDrawer() { S.open = false; cancelPlacing(); }
  function toggle() { if (S.open) closeDrawer(); else { S.open = true; render(); } }

  function tryPlace(idx) {
    const moving = S.move !== null, name = nameOf();
    const r = deps.run(moving ? { type: 'move_home', site: S.move, tile: idx } : { type: 'place', building: S.sel, tile: idx });
    S.tile = -1;
    if (r.ok && (moving || byButton())) cancelPlacing();
    (S.sel ? say : toast)(r.ok ? (moving ? BUILD_UI.moved(name) : BUILD_UI.placed(name)) : REASON_TEXT[r.reason] || REASON_UNKNOWN);
    overlay();
  }

  /** โหมดเลือกช่องใหม่ของบ้าน siteId (ปุ่ม "ย้ายบ้าน" ในการ์ด) : ช่องเขียวตามกติกาวางบ้าน · แตะซ้ำ = สั่งย้าย */
  function moveHome(siteId) {
    const card = siteCard(deps.getWorld(), siteId);
    if (!card || !card.house) return;
    S.open = false;
    S.move = siteId;
    S.sel = card.type;
    S.tile = -1;
    S.msg = '';
    overlay();
    render();
  }

  /** แตะช่องระหว่างโหมดเลือกช่อง · คืน true ถ้าโหมดนี้ใช้การแตะไปแล้ว */
  function handleTile(tile) {
    if (S.edit) { paintZone(tile); return true; }
    if (!S.sel) return false;
    const keep = S.tile;
    if (!S.mask[tile.idx]) {   // ช่องแดง : sim ปฏิเสธและบอกเหตุผลเอง · จอสัมผัสคงช่องที่เลือกไว้เดิม
      tryPlace(tile.idx);
      if (S.sel && byButton()) { S.tile = keep; overlay(); showHint(); }
    }
    else if (S.tile !== tile.idx) { S.tile = tile.idx; say(byButton() ? '' : BUILD_UI.confirmTile(nameOf())); overlay(); }
    else if (!byButton()) tryPlace(tile.idx);
    return true;
  }

  /** เรียกเมื่อ tick เปลี่ยน : มาสก์ใหม่ (หมอก/ช่องที่ถูกจอง) และรายการใหม่เมื่อปลดล็อกด่านใหม่ */
  function tick(w) {
    if (S.edit) { const card = siteCard(w, S.edit.site); if (!card || card.cancelled) return exitZone(''); }
    if (S.sel || S.edit) overlay();
    if (S.sel && byButton() && spotOk.disabled !== S.tile < 0) showHint();   // ช่องที่เลือกถูกใช้ไประหว่างคิด
    const first = buildWorldSummary(w).shelterFirst;
    if (S.open && (w.stage !== S.stage || first !== S.shelterFirst)) render();
    S.stage = w.stage;
    S.shelterFirst = first;
  }

  /** ใช้ถ่ายภาพ/ทดสอบ : เปิดลิ้นชักพร้อมเลือกอาคาร (และช่อง) */
  function preview(id, tileIdx = -1) {
    if (!defOf(id)) return;
    S.open = true;
    S.tab = tabOf(id);
    S.sel = buildWorldSummary(deps.getWorld()).unlocked.includes(id) ? id : null;   // บ้าน (ชาวบ้านสร้างเอง) : เปิดหมวดอย่างเดียว
    S.tile = tileIdx;
    overlay();
    render();
  }

  /** เปิดลิ้นชักไปที่อาคาร id (กล่องเป้าด่านเรียก) : ปลดแล้ว = เข้าโหมดเลือกช่องทันที · ยังล็อก = เปิดหมวดแล้วบอกเงื่อนไขปลด */
  function focus(id) {
    if (!defOf(id)) return;
    S.open = true;
    S.tab = tabOf(id);
    if (buildWorldSummary(deps.getWorld()).unlocked.includes(id)) return choose(id);
    const stage = defOf(id).stage, reached = stage <= deps.getWorld().stage;
    cancelPlacing();
    say(!reached ? BUILD_UI.lockedTip(stage) : defOf(id).beds ? BUILD_UI.selfBuiltTip : BUILD_UI.shelterFirstTip);
  }

  /** Esc : ยกเลิกการเลือกช่องก่อน ไม่มีก็ปิดลิ้นชัก · คืน true ถ้ามีอะไรให้ปิด (app.js เรียก) */
  function escape() {
    if (S.sel || S.edit) cancelPlacing(); else if (S.open) closeDrawer(); else return false;
    return true;
  }

  launcher.addEventListener('click', toggle);
  spotOk.addEventListener('click', () => { if (S.tile >= 0) tryPlace(S.tile); });
  spotCancel.addEventListener('click', () => cancelPlacing());
  phoneQuery.addEventListener('change', render);
  zoneOk.addEventListener('click', saveZone);
  zoneCancel.addEventListener('click', () => exitZone(''));
  render();
  return { tick, handleTile, cancelPlacing, toggle, escape, preview, focus, editZone, moveHome, isPlacing: () => !!S.sel || !!S.edit };
}

// ====================== เลือกจุดตั้งแคมป์ (โลกที่ w.pickingCamp) ======================
/** ของในระยะเห็นของช่องที่เลือก + คำเตือนเมื่อขาดป่าหรือดินเหนียว (โลกหลังล่มไม่ใช้ดินเหนียว) */
function sightText(w, idx) {
  const { forest, clay } = campSight(w, idx), usesClay = !isPathB(w);
  return [usesClay ? CAMP_PICK_UI.sight(forest, clay) : CAMP_PICK_UI.sightForest(forest), !forest && CAMP_PICK_UI.noForest, usesClay && !clay && CAMP_PICK_UI.noClay].filter(Boolean).join(' · ');
}

/** createCampPicker(root, { getWorld(), run(cmd) → result, setOverlay(o), goTo(idx), overview(on), onSettled(idx) }) → { start(), handleTile(tile), clear() }
 *  start = เปิดแถบและไฮไลต์ช่องที่ตั้งได้ · แตะช่องเขียว = เลือก · แตะซ้ำหรือกดปุ่ม = settle_camp แล้วปิดแถบ · clear = ยกเลิกช่องที่เลือก */
export function createCampPicker(root, deps) {
  const S = { sel: -1, mask: null }, bar = el('div', 'place-hint panel'), text = el('div'), spots = el('div', 'row'), acts = el('div', 'row');
  const button = (cls, label, onClick) => { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', onClick); return b; };
  const settleBtn = button('btn primary', CAMP_PICK_UI.settle, settle);
  bar.hidden = true;
  acts.append(button('btn', CAMP_PICK_UI.overview, () => deps.overview(true)), settleBtn);
  for (const row of [spots, acts]) Object.assign(row.style, { justifyContent: 'center', flexWrap: 'wrap', marginTop: '6px' });
  bar.append(text, spots, acts);
  root.append(bar);

  function paint(msg) {
    text.textContent = msg || (S.sel >= 0 ? sightText(deps.getWorld(), S.sel) : CAMP_PICK_UI.head);
    settleBtn.hidden = S.sel < 0;
    deps.setOverlay({ building: START.hub, mask: S.mask, sel: S.sel, radii: [startOf(deps.getWorld()).visionRadius] });
  }

  function select(idx) { S.sel = idx; paint(); }

  function settle() {
    const tile = S.sel, r = deps.run({ type: 'settle_camp', tile });
    if (!r.ok) return paint(REASON_TEXT[r.reason] || REASON_UNKNOWN);
    bar.remove();
    deps.setOverlay();
    deps.onSettled(tile);
  }

  function start() {
    const w = deps.getWorld();
    S.mask = campStartMask(w);
    spots.replaceChildren(...buildWorldSummary(w).campSpots.map((s) => button('btn', CAMP_PICK_UI.spots[s.kind] || s.kind, () => { select(s.tile); deps.goTo(s.tile); })));
    bar.hidden = false;
    paint();
  }

  function handleTile(tile) {
    if (tile.idx < 0) return;
    if (!S.mask[tile.idx]) paint(REASON_TEXT.bad_camp);
    else if (tile.idx === S.sel) settle();
    else select(tile.idx);
  }

  return { start, handleTile, clear: () => select(-1) };
}
