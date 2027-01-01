// soundView.js — รวมเสียงที่ตามตัวเราและเวลา : เรียกทุกเฟรม · แผนที่ที่มีหิมะหรือทะเลทราย (v.mood) ไม่มีจิ้งหรีด
import { createBodySound } from './bodySound.js';
import { NIGHT_BED as N } from './configSounds.js';
import { loopBed } from './sampleBank.js';
import { createStepSound } from './stepSound.js';

export function createSoundView(m) {
  const step = createStepSound(m), body = createBodySound(m), night = m.v.mood ? null : m.sound.bed(loopBed(N), N.loud), [lo, hi] = N.dark;
  return { update(dt, t, dark) { step(dt); body(); night?.set(Math.min(1, Math.max(0, (dark - lo) / (hi - lo)))); } };
}
