// Builds the source images @capacitor/assets turns into every Android icon and splash size:
// the InTelleX cube (public/brand/intellex-cube.svg, the same mark as the website's PWA icon): icons on white, splash on ink #0c1116.
// Run: npm run assets   (this script, then capacitor-assets generate)
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const BG = "#0c1116";
const ICON_BG = "#ffffff"; // icons sit on white; the splash stays ink
const MARK = new URL("../../public/brand/intellex-cube.svg", import.meta.url).pathname;
const out = (f) => new URL(`../assets/${f}`, import.meta.url).pathname;
mkdirSync(new URL("../assets/", import.meta.url).pathname, { recursive: true });

/** The mark, `width` px wide, centred on a `size` square (transparent or brand-coloured). */
async function square(size, width, background) {
  const mark = await sharp(MARK, { density: 600 }).resize({ width: Math.round(width) }).png().toBuffer();
  return sharp({ create: { width: size, height: size, channels: 4, background: background ?? { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: mark, gravity: "center" }])
    .png();
}

// Legacy icon (Android 7 and older): the cube at 62% on the ink square.
await (await square(1024, 1024 * 0.62)).toBuffer().then((m) =>
  sharp({ create: { width: 1024, height: 1024, channels: 4, background: ICON_BG } }).composite([{ input: m }]).png().toFile(out("icon-only.png")),
);
// Adaptive icon: Android insets this layer by 16.7% and crops to a circle, so the cube stays inside the safe zone.
await (await square(1024, 1024 * 0.6)).toFile(out("icon-foreground.png"));
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: ICON_BG } }).png().toFile(out("icon-background.png"));
// Splash: a small cube in the middle of a large ink square (cropped to each screen).
await (await square(2732, 2732 * 0.2, BG)).toFile(out("splash.png"));
await (await square(2732, 2732 * 0.2, BG)).toFile(out("splash-dark.png"));
// Play Store listing icon, 512 x 512.
await (await square(512, 512 * 0.66, ICON_BG)).toFile(out("play-store-icon-512.png"));
console.log("assets/ ready");
