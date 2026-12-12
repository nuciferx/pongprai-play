// hud.js — แถบสถานะ (แบบ ข) : ซ้ายบน = นาฬิกา + ปุ่มความเร็ว · ขวาบน = ทรัพยากรที่เคยมี + วันอาหาร + คน/เตียง + ไฟ
// อ่านจาก snapshot (นาฬิกา อาคาร) และ summary (stock foodDays pop beds fire) เท่านั้น · ผูก event ใน JS ที่นี่ที่เดียว · ข้อความมาจาก strings.js
import { BUILDINGS, GAME_META, LIFE, POLICIES, RESOURCES, UNITS } from '../sim/gameDb.js';
import { icon } from '../../assets/icons/icons.js';
import { SEASON_TEXT, UI, SPEED_TEXT, RES_BAR, GOAL_UI, BUILDING_PURPOSE, WARN_TEXT, WARN_GO, WEATHER_TEXT, POLICY_UI, CHRONICLE_UI, GIFT_UI, APPEAL_UI, RES_INFO } from './strings.js';

const pad2 = (n) => String(n).padStart(2, '0');
const timeText = (minute) => `${pad2(Math.floor(minute / 60))}:${pad2(minute % 60)}`;
const dateText = (c) => `${UI.year} ${c.year} · ${SEASON_TEXT[c.season]} · ${UI.day} ${c.day}/${GAME_META.daysPerSeason}`;
/** อาหารเหลือน้อยกว่านี้ (วัน) ขึ้นสีเตือน */
const FOOD_WARN_DAYS = 2;

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function clockPanel(onSpeed) {
  const sun = el('div', 'sun'), time = el('b'), date = el('small'), buttons = new Map(), speedRow = el('div', 'speed');
  for (const n of GAME_META.speeds) {
    const b = el('button', '', SPEED_TEXT(n));
    b.type = 'button';
    b.title = n === 0 ? UI.pause : UI.speedLabel(n);
    b.addEventListener('click', () => onSpeed(n));
    buttons.set(n, b);
    speedRow.append(b);
  }
  const text = el('div'), panel = el('div', 'panel clock'), last = { time: '', date: '', speed: -1, sun: -1, wx: '' };
  text.append(time, date);
  panel.append(sun, text, speedRow);
  function paintWeather(wx) {
    const kind = wx.snow ? 'snow' : wx.rain ? 'rain' : '';
    if (kind === last.wx) return;
    last.wx = kind;
    sun.className = kind ? 'sun dim' : 'sun';
    sun.title = kind ? WEATHER_TEXT[kind] : '';
    sun.replaceChildren(...(kind ? [icon(kind)] : []));
  }
  function update(clock, speed, wx) {
    paintWeather(wx);
    const t = timeText(clock.minute), d = dateText(clock), s = Math.round(clock.light * 100);
    if (t !== last.time) { time.textContent = t; last.time = t; }
    if (d !== last.date) { date.textContent = d; last.date = d; }
    if (s !== last.sun) { sun.style.background = `conic-gradient(var(--day) 0 ${s}%, var(--night) ${s}% 100%)`; last.sun = s; }
    if (speed !== last.speed) {
      for (const [n, b] of buttons) b.classList.toggle('on', n === speed);
      last.speed = speed;
    }
  }
  return { panel, update };
}

/** ชิปทรัพยากรหนึ่งชนิด : ไอคอนสี (.i-<ชนิด>) + จำนวน */
function resChip(id, n) {
  const c = el('span', 'res-chip'), ico = icon(id);
  c.title = RESOURCES[id].name;
  c.append(ico, document.createTextNode(String(Math.floor(n))));
  return c;
}

// ====================== ตารางทรัพยากร ======================
const RES_PREVIEW = 'res';

/** แถวตาราง : ไอคอน + ชื่อ · จำนวน · คืออะไร (สั้น) · แตะแถว = หน้าต่างรายละเอียด (onPick) */
function resTableRow(id, n, onPick) {
  const row = el('tr', n > 0 ? 'res-row' : 'res-row none'), name = el('td', 'res-name', RESOURCES[id].name), what = el('td', 'muted', RES_INFO.what[id] || '');
  name.prepend(icon(id));
  row.tabIndex = 0;
  row.title = RES_INFO.rowTip;
  row.append(name, el('td', 'res-n', String(Math.floor(n))), what);
  row.addEventListener('click', (e) => { e.stopPropagation(); onPick(id); });
  row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(id); } });
  return row;
}

/** ตารางที่กางใต้แถวไอคอน : ทุกชนิดในเกม (ยังไม่มี = จาง) · แตะแถวไอคอนเพื่อกาง/พับ */
function resInfoPanel(onPick) {
  const panel = el('div', 'panel goals res-panel'), last = { sig: '' };
  panel.hidden = !new URLSearchParams(location.search).has(RES_PREVIEW);   // ?res=1 : กางค้างไว้ (ใช้ถ่ายภาพ)
  function toggle() { panel.hidden = !panel.hidden; last.sig = ''; }
  function update(stock) {
    if (panel.hidden) return;
    const ids = Object.keys(RESOURCES), sig = ids.map((id) => Math.floor(stock[id] || 0)).join(',');
    if (sig === last.sig) return;
    last.sig = sig;
    const table = el('table', 'res-table'), head = el('tr');
    for (const h of RES_INFO.cols) head.append(el('th', '', h));
    table.append(head, ...ids.map((id) => resTableRow(id, stock[id] || 0, onPick)));
    panel.replaceChildren(el('div', 'goals-head', RES_INFO.head), table, el('small', 'muted', RES_INFO.close));
  }
  return { panel, toggle, update };
}

const fireText = (fire, has) => (!has ? RES_BAR.fireNone : fire.lit ? RES_BAR.fireLit(fire.wood) : RES_BAR.fireOut);

/** แผงขวาบน : วาดใหม่เมื่อเนื้อหาเปลี่ยนจริง · ชนิดที่ไม่เคยมี (stock > 0 สักครั้ง) ไม่แสดง · แถวสถานะมีปุ่มความน่าอยู่ (extra) และปุ่มเปิดพงศาวดารต่อท้าย */
function resourcePanels(onChronicle, extra, onResource) {
  const seen = new Set(), resRow = el('div', 'panel res'), statRow = el('div', 'panel chip'), statText = el('span', 'stat-text'), last = { res: '', stat: '' }, info = resInfoPanel(onResource);
  resRow.title = RES_INFO.tip;
  resRow.setAttribute('role', 'button');
  resRow.tabIndex = 0;
  resRow.addEventListener('click', info.toggle);
  resRow.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); info.toggle(); } });
  const book = el('button', 'chron-btn', CHRONICLE_UI.open);
  book.type = 'button';
  book.prepend(icon('chronicle'));
  book.addEventListener('click', onChronicle);
  statRow.append(statText, extra, book);
  function update(snap, sum) {
    for (const [id, n] of Object.entries(sum.stock)) if (n > 0) seen.add(id);
    const ids = Object.keys(RESOURCES).filter((id) => seen.has(id)), resSig = ids.map((id) => `${id}:${Math.floor(sum.stock[id])}`).join(',');
    if (resSig !== last.res) { resRow.replaceChildren(...ids.map((id) => resChip(id, sum.stock[id]))); resRow.hidden = !ids.length; last.res = resSig; }
    info.update(sum.stock);
    const hasFire = snap.sites.some((s) => s.type === 'campfire' && s.stage === 'done');
    const food = RES_BAR.foodDays(sum.foodDays), stat = [food, RES_BAR.people(sum.pop.total), RES_BAR.beds(sum.beds.used, sum.beds.total), fireText(sum.fire, hasFire)];
    const sig = stat.join(' · ');
    if (sig === last.stat) return;
    last.stat = sig;
    const parts = stat.map((t, i) => el('span', i === 0 && sum.foodDays < FOOD_WARN_DAYS ? 'bad' : i === 3 && hasFire && !sum.fire.lit ? 'bad' : '', t));
    statText.replaceChildren(...parts.flatMap((p, i) => (i ? [document.createTextNode(' · '), p] : [p])));
  }
  return { nodes: [resRow, info.panel, statRow], update };
}

// ====================== ความน่าอยู่ ======================
const pctOf = (x) => Math.round(x * 100);
const APPEAL_PREVIEW = 'appeal';

/** แถวของแผงความน่าอยู่ : ปัจจัยละแถว (ชื่อ + โอกาสที่เพิ่ม) · เงื่อนไขที่ยังไม่ผ่าน · คำแนะนำ */
function appealRows(a) {
  const rows = a.factors.map((f) => {
    const row = el('div', 'goal');
    row.append(el('span', '', APPEAL_UI.factors[f.key](f.value)), el('span', f.add > 0 ? 'gold' : '', APPEAL_UI.add(f.add)));
    return row;
  });
  const m = LIFE.migration, why = a.blocked === 'beds' ? APPEAL_UI.blocked.beds(a.freeBeds, m.group[0]) : a.blocked === 'food' ? APPEAL_UI.blocked.food(m.minFoodDays) : '';
  if (why) rows.push(el('div', 'note', why));
  return [...rows, el('small', 'muted', APPEAL_UI.hint)];
}

/** ปุ่ม "น่าอยู่ xx%" ในแถวสถานะ + แผงรายละเอียดที่กางใต้แถว (แตะปุ่มเพื่อกาง/พับ) · วาดใหม่เมื่อตัวเลขเปลี่ยน */
function appealPanel() {
  const btn = el('button', 'chron-btn'), panel = el('div', 'panel goals'), last = { btn: '', sig: '' };
  btn.type = 'button';
  btn.title = APPEAL_UI.openTip;
  panel.hidden = !new URLSearchParams(location.search).has(APPEAL_PREVIEW);   // ?appeal=1 : กางค้างไว้ (ใช้ถ่ายภาพ)
  btn.addEventListener('click', () => { panel.hidden = !panel.hidden; last.sig = ''; });
  function update(a) {
    const label = APPEAL_UI.open(a.chance);
    if (label !== last.btn) { btn.textContent = label; last.btn = label; }
    if (panel.hidden) return;
    const sig = JSON.stringify([pctOf(a.chance), a.blocked, a.freeBeds, a.factors.map((f) => [pctOf(f.add), typeof f.value === 'number' ? Math.round(f.value * 10) : f.value])]);
    if (sig === last.sig) return;
    last.sig = sig;
    const head = el('div', 'goals-head', APPEAL_UI.head(a.chance));
    panel.replaceChildren(head, ...appealRows(a));
  }
  return { btn, panel, update };
}

// ====================== มอบของให้คนป่า ======================
const TRIBE_FRIENDLY = 'friendly', TILE_SEEN = 1;

/** แถวมอบของกำนัล : โผล่เมื่อเห็นค่ายคนป่าแล้ว (ช่องค่ายอยู่ในที่มองเห็น) และยังไม่เป็นมิตร · ของไม่พอหรือกำลังส่งอยู่ = ปุ่มจาง + เหตุผล */
function giftPanel(onGift) {
  const panel = el('div', 'panel gift'), last = { sig: '' };
  panel.hidden = true;
  function paint(tribe, stock) {
    const lacking = Object.entries(tribe.cost).filter(([r, n]) => stock[r] < n), off = tribe.giftPending || lacking.length > 0;
    const btn = el('button', off ? 'gift-btn off' : 'gift-btn'), why = tribe.giftPending ? GIFT_UI.pending : lacking.length ? GIFT_UI.lack(lacking.map(([r, n]) => `${RESOURCES[r].name} ${n - Math.floor(stock[r])}`).join(' ')) : GIFT_UI.ready;
    btn.type = 'button';
    btn.disabled = off;
    btn.append(icon('pottery'), document.createTextNode(GIFT_UI.label));
    for (const [r, n] of Object.entries(tribe.cost)) btn.append(resChip(r, n));
    btn.addEventListener('click', onGift);
    panel.replaceChildren(btn, el('small', 'muted', why));
  }
  function update(snap, sum) {
    const t = sum.tribe, show = t.camp !== null && t.relation !== TRIBE_FRIENDLY && snap.vis[t.camp] === TILE_SEEN;
    panel.hidden = !show;
    if (!show) { last.sig = ''; return; }
    const sig = `${t.giftPending}|${Object.keys(t.cost).map((r) => `${r}:${Math.floor(sum.stock[r])}/${t.cost[r]}`).join(',')}`;
    if (sig === last.sig) return;
    last.sig = sig;
    paint(t, sum.stock);
  }
  return { panel, update };
}

// ====================== นโยบาย (ล่างซ้าย) ======================
/** ปุ่มนโยบาย + รายการเลือก (เปิดขึ้นด้านบน) : เลือกแล้วเรียก onPolicy(id) · ปิดเมื่อแตะที่อื่น · close() ให้ Esc ใช้ */
function policyPanel(onPolicy) {
  const root = el('div', 'policy'), btn = el('button', 'panel pol-btn'), menu = el('div', 'panel pol-menu'), items = new Map(), last = { id: '' };
  btn.type = 'button';
  menu.hidden = true;
  const close = () => { const was = !menu.hidden; menu.hidden = true; return was; };
  for (const p of Object.values(POLICIES)) {
    const b = el('button', 'pol-item', p.name);
    b.type = 'button';
    b.prepend(icon(p.id));
    b.addEventListener('click', () => { close(); onPolicy(p.id); });
    items.set(p.id, b);
    menu.append(b);
  }
  btn.addEventListener('click', () => { menu.hidden = !menu.hidden; });
  document.addEventListener('pointerdown', (e) => { if (!root.contains(e.target)) close(); });
  root.append(menu, btn);
  function update(id) {
    if (id === last.id) return;
    last.id = id;
    btn.replaceChildren(document.createTextNode(`${POLICY_UI.label} : `), el('b', 'gold', `${POLICIES[id].name} ▾`));
    for (const [pid, b] of items) b.classList.toggle('on', pid === id);
  }
  return { root, update, close };
}

// ====================== เป้าด่าน (ใต้นาฬิกา) ======================
const KEY_BUILDING = 'building:', KEY_RES = 'res:';
const isRatio = (g) => g.key === 'minRevealedRatio';

/** ชื่อและไอคอนของแถวเป้า (คีย์ตามที่ summary.stage.goals ส่ง) */
function goalLabel(g) {
  if (g.key === 'minYear') return { text: GOAL_UI.year(g.need) };
  if (g.key === 'minPop') return { text: GOAL_UI.pop };
  if (g.key === 'minRevealedRatio') return { text: GOAL_UI.revealed };
  if (g.key === 'hasCrossing') return { text: GOAL_UI.crossing };
  if (g.key.startsWith(KEY_BUILDING)) return { text: GOAL_UI.building(BUILDINGS[g.key.slice(KEY_BUILDING.length)].name) };
  const res = g.key.slice(KEY_RES.length);
  return { text: GOAL_UI.resource(RESOURCES[res].name), ico: res };
}

const goalBuilding = (g) => (g.key.startsWith(KEY_BUILDING) ? g.key.slice(KEY_BUILDING.length) : null);

/** เป้าถัดไปที่ทำได้ตอนนี้ : เป้าอาคารแรกที่ยังไม่ครบและปลดแล้ว · ไม่มี = เป้าแรกที่ยังไม่ครบ */
function nextGoal(goals, unlocked) {
  const open = goals.filter((g) => !g.done);
  return open.find((g) => unlocked.includes(goalBuilding(g))) || open[0] || null;
}

/** แถวเป้า : เป้าอาคารเป็นปุ่มเปิดลิ้นชักสร้างที่อาคารนั้น + บรรทัด "ใช้ทำอะไร" (ยังไม่ครบ) · เป้าถัดไปมีลูกศรและตัวหนา */
function goalRow(g, isNext, onBuild) {
  const { text, ico } = goalLabel(g), id = goalBuilding(g), purpose = id ? BUILDING_PURPOSE[id] : '';
  const row = el(id ? 'button' : 'div', `goal${g.done ? ' done' : ''}${isNext ? ' next' : ''}`), name = el('span', 'goal-name');
  if (isNext) name.append(document.createTextNode(GOAL_UI.next));
  if (ico) name.append(icon(ico));
  name.append(document.createTextNode(text));
  const value = g.need > 1 || g.key === 'minYear' ? GOAL_UI.count(Math.floor(g.have), g.need) : isRatio(g) ? GOAL_UI.percent(g.have, g.need) : '';
  row.append(name, el('span', '', g.done ? GOAL_UI.done : value));
  if (purpose && !g.done) row.append(el('small', 'goal-why', GOAL_UI.why(purpose)));
  if (id) {
    row.type = 'button';
    row.title = [purpose, GOAL_UI.openBuild(BUILDINGS[id].name)].filter(Boolean).join(' · ');
    row.addEventListener('click', () => onBuild(id));
  }
  return row;
}

/** ข้อความนำช่วงเปิดเกม (ยังไม่ครบที่นอน) : แตะแล้วเปิดลิ้นชักที่กองไฟ (ยังไม่มี) หรือกระโจม */
const FIRST_FIRE = 'campfire', FIRST_BED = 'tent';
function shelterLead(hasFire, onBuild) {
  const b = el('button', 'goal goal-lead next', GOAL_UI.next + GOAL_UI.shelterLead);
  b.type = 'button';
  b.addEventListener('click', () => onBuild(hasFire ? FIRST_BED : FIRST_FIRE));
  return b;
}

/** จอแคบ = เป้าด่านพับเป็นหัว + แถบความคืบหน้าตั้งแต่เริ่ม (แตะหัวเพื่อกางหรือพับ) */
const NARROW_QUERY = '(max-width: 560px)';

/** แผงเป้าด่าน : วาดใหม่เมื่อเนื้อหาเปลี่ยนจริง · หัวแผงเป็นปุ่มพับ/กาง · onBuild(id) = เปิดลิ้นชักสร้างที่อาคาร id */
function goalsPanel(onBuild) {
  const panel = el('div', 'panel goals'), last = { sig: '' };
  panel.classList.toggle('collapsed', window.matchMedia(NARROW_QUERY).matches);
  function rows(stage, sum, hasFire) {
    if (!stage.goals.length) return [el('div', 'goal', GOAL_UI.noGoals)];
    const next = sum.shelterFirst ? null : nextGoal(stage.goals, sum.unlocked), lead = sum.shelterFirst ? [shelterLead(hasFire, onBuild)] : [];
    return [...lead, ...stage.goals.map((g) => goalRow(g, g === next, onBuild))];
  }
  function update(snap, sum) {
    const stage = sum.stage, hasFire = snap.sites.some((x) => x.type === FIRST_FIRE);
    const sig = JSON.stringify([stage, sum.unlocked, sum.shelterFirst, hasFire], (k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));
    if (sig === last.sig) return;
    last.sig = sig;
    const done = stage.goals.filter((g) => g.done).length, bar = el('div', 'bar'), fill = el('i');
    fill.style.width = `${stage.goals.length ? Math.round((done / stage.goals.length) * 100) : 100}%`;
    bar.append(fill);
    const head = el('button', 'goals-head', GOAL_UI.stageTitle(stage.id, stage.name) + (stage.goals.length ? GOAL_UI.progress(done, stage.goals.length) : ''));
    head.type = 'button';
    head.addEventListener('click', () => panel.classList.toggle('collapsed'));
    panel.replaceChildren(head, ...rows(stage, sum, hasFire), ...(stage.goals.length ? [bar] : []));
  }
  return { panel, update };
}

// ====================== แจ้งเตือน ======================
/** ไอคอนของคำเตือน (คีย์ของ assets/icons/icons.js) */
const WARN_ICON = { fire_out: 'evening', food_low: 'food', no_bed: 'build', water_short: 'pottery', foe: 'defense', stalled: 'build', short_hands: 'builder', ore_missed: 'copper_ore' };
/** ข้อความของคำเตือน : แบบคงที่ หรือฟังก์ชันที่รับชื่อไทยของอาคาร ของ และอาชีพ */
function warnText(w) {
  const t = WARN_TEXT[w.kind];
  if (typeof t === 'string') return t;
  if (w.roles) return t(w.roles.map((r) => UNITS[r].name));
  return t(BUILDINGS[w.building].name, RESOURCES[w.res].name, w.why, BUILDINGS[w.from].name);
}

function alertPill(w, onFocus) {
  const pill = el('span', 'alert');
  pill.append(icon(WARN_ICON[w.kind]), document.createTextNode(warnText(w)));
  if (w.tile !== undefined) {
    const go = el('button', 'go', WARN_GO);
    go.type = 'button';
    go.addEventListener('click', () => onFocus(w.tile));
    pill.append(go);
  }
  return pill;
}

/** แถบแจ้งเตือน : หนึ่งแถบต่อคำเตือนที่ยืนอยู่ · ปุ่มไปดูพากล้องไปช่องที่เกิดเหตุ */
function alertsPanel(onFocus) {
  const box = el('div', 'alerts'), last = { sig: '' };
  function update(warnings) {
    const sig = warnings.map((w) => `${w.kind}@${w.tile ?? ''}:${warnText(w)}`).join(',');
    if (sig === last.sig) return;
    last.sig = sig;
    box.replaceChildren(...warnings.map((w) => alertPill(w, onFocus)));
  }
  return { box, update };
}

/** คำเตือนโอ่งน้ำแสดงเมื่อมีเตาเผาสร้างเสร็จแล้ว (ก่อนนั้นผู้เล่นยังแก้ไม่ได้) */
const hasKiln = (snap) => snap.sites.some((s) => s.type === 'kiln' && s.stage === 'done');
const visibleWarnings = (snap, warnings) => warnings.filter((w) => w.kind !== 'water_short' || hasKiln(snap));

/** createHud(mountLeft, mountRight, mountPolicy, { onSpeed(n), onFocus(tileIdx), onPolicy(id), onChronicle(), onGift(), onBuild(id), onResource(id) }) → { update(snap, summary, speed), closePolicy() → เคยเปิดอยู่ไหม } */
export function createHud(mountLeft, mountRight, mountPolicy, { onSpeed, onFocus, onPolicy, onChronicle, onGift, onBuild, onResource }) {
  const gift = giftPanel(onGift), clock = clockPanel(onSpeed), appeal = appealPanel(), res = resourcePanels(onChronicle, appeal.btn, onResource), goals = goalsPanel(onBuild), alerts = alertsPanel(onFocus), policy = policyPanel(onPolicy);
  mountLeft.replaceChildren(clock.panel, goals.panel, alerts.box);
  mountRight.replaceChildren(...res.nodes, appeal.panel, gift.panel);
  mountPolicy.replaceChildren(policy.root);
  return {
    closePolicy: policy.close,
    update(snap, sum, speed) {
      clock.update(snap.clock, speed, snap.weather);
      goals.update(snap, sum);
      alerts.update(visibleWarnings(snap, sum.warnings));
      res.update(snap, sum);
      appeal.update(sum.appeal);
      gift.update(snap, sum);
      policy.update(sum.policy);
    },
  };
}
