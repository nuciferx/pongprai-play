// sitePlan.js — เปิดผังของแผนที่ : เกมเดิม = ผังเดิม · บทที่ 1 = ปิดของเกมเดิมที่ใช้ไม่ได้ในบทนี้ แล้วเปลี่ยนคำพูดตาม configSites.js · ตรรกะล้วน
import { CH1_SITES } from './configSites.js';
import { isChapter } from './mode.js';

const note = ({ x, z, r }, text) => ({ x, z, r, label: text.label, say: text.say });
const usable = (cfg) => (f) => !f.tool && !cfg.skip?.includes(f.item);

/** เครื่องซ่อมยังวาดอยู่ (rigged) แต่แตะไม่ได้ · แผงกับเครื่องที่มีใน notes กลายเป็นจุดอ่าน */
function chapterPlan(S, cfg) {
  const { labels = {}, notes = {}, say = {}, lines = {} } = cfg, panels = S.panels ?? [], shut = Object.entries(S.machines);
  return Object.assign(S, {
    rigged: S.machines, machines: {}, hello: cfg.hello ?? S.hello,
    panels: panels.filter((p) => !notes[p.panel]).map((p) => (labels[p.panel] ? { ...p, label: labels[p.panel] } : p)),
    finds: S.finds.filter(usable(cfg)).map((f) => (say[f.item] ? { ...f, say: say[f.item] } : f)),
    looks: [
      ...(S.looks ?? []),
      ...panels.filter((p) => notes[p.panel]).map((p) => note(p, notes[p.panel])),
      ...shut.filter(([id]) => notes[id]).map(([id, m]) => note(m, notes[id])),
      ...(cfg.looks ?? []).map((l) => note(S[l.at], l)),
    ],
    npcs: S.npcs?.map((n) => (lines[n.id] ? { ...n, lines: { ...n.lines, ...lines[n.id] } } : n)),
    doors: S.doors?.map((d) => ({ ...d, opened: undefined })),
  });
}
export function openPlan(SITE, g) {
  const S = SITE.make(g), cfg = isChapter(g) ? CH1_SITES[SITE.id] : null;
  return cfg ? chapterPlan(S, cfg) : S;
}
/** ข้อความทักครั้งแรกที่มาถึง (จำในเซฟ) · เคยมาแล้ว = null */
export function greet(SITE, S, g) {
  const visit = g.sites[S.id], fresh = !visit.met && !Object.keys(S.machines).some((id) => g.mach[id].seen);
  visit.met = true;
  return fresh ? S.hello ?? SITE.hello ?? null : null;
}
