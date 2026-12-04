// Makes what Android needs to show InTelleX's alerts (run from android-app/: node scripts/make-alert-assets.mjs):
//  - res/drawable-*/ic_stat_intellex.png: the small status-bar icon, the InTelleX cube in white on transparent (Android
//    shows only the shape, tinted with InTelleX green in the notification).
//  - res/raw/intellex_alert.wav (and ../public/sounds/intellex-alert.wav): InTelleX's alert sound, a short bright three-note chime.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = dirname(fileURLToPath(import.meta.url));
const res = join(here, "../android/app/src/main/res");
const mark = join(here, "../../public/brand/intellex-cube-mono.svg");

// Status-bar icons are 24dp squares; the mark is wide, so it fills the width with a little margin.
const sizes = { mdpi: 24, hdpi: 36, xhdpi: 48, xxhdpi: 72, xxxhdpi: 96 };
for (const [dpi, px] of Object.entries(sizes)) {
  const inner = Math.round(px * 0.92);
  const alpha = await sharp(mark, { density: 600 }).resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).ensureAlpha().extractChannel("alpha").toBuffer();
  const white = await sharp({ create: { width: inner, height: inner, channels: 3, background: "#ffffff" } }).joinChannel(alpha).png().toBuffer();
  const out = join(res, `drawable-${dpi}`, "ic_stat_intellex.png");
  mkdirSync(dirname(out), { recursive: true });
  await sharp({ create: { width: px, height: px, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: white, gravity: "center" }])
    .png()
    .toFile(out);
}

// The chime: G5, C6, E6 (a bright major arpeggio), each a soft bell (fundamental + a little octave and fifth),
// quick attack, gentle exponential fade. 0.95 s, 44.1 kHz, 16-bit mono.
const rate = 44100;
const len = Math.round(rate * 0.95);
const data = new Float32Array(len);
const notes = [
  { f: 783.99, at: 0.0, gain: 0.5 },
  { f: 1046.5, at: 0.09, gain: 0.48 },
  { f: 1318.51, at: 0.18, gain: 0.55 },
];
for (const n of notes) {
  const start = Math.round(n.at * rate);
  for (let i = start; i < len; i++) {
    const t = (i - start) / rate;
    const env = Math.min(1, t / 0.006) * Math.exp(-t * (n.f > 1200 ? 4.2 : 6.5));
    const s = Math.sin(2 * Math.PI * n.f * t) + 0.28 * Math.sin(2 * Math.PI * n.f * 2 * t) + 0.12 * Math.sin(2 * Math.PI * n.f * 3 * t);
    data[i] += n.gain * env * s;
  }
}
let peak = 0;
for (const v of data) peak = Math.max(peak, Math.abs(v));
const pcm = Buffer.alloc(len * 2);
for (let i = 0; i < len; i++) {
  const fadeOut = Math.min(1, (len - i) / (rate * 0.05));
  pcm.writeInt16LE(Math.round((data[i] / peak) * 0.85 * fadeOut * 32767), i * 2);
}
const header = Buffer.alloc(44);
header.write("RIFF", 0);
header.writeUInt32LE(36 + pcm.length, 4);
header.write("WAVE", 8);
header.write("fmt ", 12);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20);
header.writeUInt16LE(1, 22);
header.writeUInt32LE(rate, 24);
header.writeUInt32LE(rate * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write("data", 36);
header.writeUInt32LE(pcm.length, 40);
const wav = Buffer.concat([header, pcm]);
mkdirSync(join(res, "raw"), { recursive: true });
writeFileSync(join(res, "raw", "intellex_alert.wav"), wav);
mkdirSync(join(here, "../../public/sounds"), { recursive: true });
writeFileSync(join(here, "../../public/sounds/intellex-alert.wav"), wav);
console.log("ic_stat_intellex.png ×5, intellex_alert.wav");
