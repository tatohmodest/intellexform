// Usage (from android-app/): PLAY_KEY=/path/to/service-account.json node scripts/play.mjs check | upload android/app/build/outputs/bundle/release/app-release.aab
// A tiny Google Play Developer API client: signs a service-account JWT with node:crypto, then calls the REST API.
import { readFileSync } from "node:fs";
import { createSign } from "node:crypto";

const KEY = JSON.parse(readFileSync(process.env.PLAY_KEY, "utf8"));
export const PKG = "com.loopingbinary.intellex";
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PKG}`;
const UPLOAD = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${PKG}`;

const b64 = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
let token = null;
async function auth() {
  if (token) return token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: "RS256", typ: "JWT" });
  const claim = b64({ iss: KEY.client_email, scope: "https://www.googleapis.com/auth/androidpublisher", aud: KEY.token_uri, iat: now, exp: now + 3600 });
  const sig = createSign("RSA-SHA256").update(`${head}.${claim}`).sign(KEY.private_key).toString("base64url");
  const r = await fetch(KEY.token_uri, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${head}.${claim}.${sig}` }) });
  const j = await r.json();
  if (!j.access_token) throw new Error("auth: " + JSON.stringify(j));
  return (token = j.access_token);
}

export async function call(method, path, body, { upload = false, contentType = "application/json" } = {}) {
  const r = await fetch((upload ? UPLOAD : API) + path, {
    method,
    headers: { authorization: `Bearer ${await auth()}`, ...(body !== undefined ? { "content-type": contentType } : {}) },
    body: body === undefined ? undefined : contentType === "application/json" ? JSON.stringify(body) : body,
  });
  const text = await r.text();
  const data = text ? (() => { try { return JSON.parse(text); } catch { return text; } })() : null;
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status}: ${typeof data === "string" ? data.slice(0, 400) : JSON.stringify(data?.error ?? data).slice(0, 600)}`);
  return data;
}

if (process.argv[2] === "check") {
  try {
    const edit = await call("POST", "/edits", {});
    console.log("app exists, edit", edit.id);
    const tracks = await call("GET", `/edits/${edit.id}/tracks`);
    console.log("tracks", JSON.stringify((tracks.tracks ?? []).map((t) => [t.track, (t.releases ?? []).map((x) => x.status)])));
    const listings = await call("GET", `/edits/${edit.id}/listings`);
    console.log("listings", JSON.stringify((listings.listings ?? []).map((l) => l.language)));
    await call("DELETE", `/edits/${edit.id}`);
  } catch (e) {
    console.log(String(e.message));
  }
}

// node play.mjs upload <app-release.aab>: the listing in French and English, the icon, banner and screenshots, and the
// bundle as a draft release on closed testing (alpha). The owner rolls it out from Play Console once the app's content
// forms are filled in (Google only accepts drafts for an app that was never published).
async function putListing(edit) {
  const ASSETS = new URL("../assets", import.meta.url).pathname;
  const listing = JSON.parse(readFileSync(`${ASSETS}/play/listing.json`, "utf8"));
  for (const lang of ["fr-FR", "en-US"]) {
    await call("PUT", `/edits/${edit}/listings/${lang}`, { language: lang, ...listing[lang] });
    for (const type of ["icon", "featureGraphic", "phoneScreenshots"]) await call("DELETE", `/edits/${edit}/listings/${lang}/${type}`).catch(() => null);
    await call("POST", `/edits/${edit}/listings/${lang}/icon?uploadType=media`, readFileSync(`${ASSETS}/play-store-icon-512.png`), { upload: true, contentType: "image/png" });
    await call("POST", `/edits/${edit}/listings/${lang}/featureGraphic?uploadType=media`, readFileSync(`${ASSETS}/play/feature-graphic-1024x500.png`), { upload: true, contentType: "image/png" });
    for (const i of [1, 2, 3, 4]) await call("POST", `/edits/${edit}/listings/${lang}/phoneScreenshots?uploadType=media`, readFileSync(`${ASSETS}/play/phone-${i}.png`), { upload: true, contentType: "image/png" });
    console.log("listing", lang, "done");
  }
}

// node play.mjs listing: only the store listing and its pictures (no signing key needed).
if (process.argv[2] === "listing") {
  const edit = (await call("POST", "/edits", {})).id;
  await putListing(edit);
  await call("POST", `/edits/${edit}:commit`);
  console.log("committed: store listing");
}

if (process.argv[2] === "upload") {
  const edit = (await call("POST", "/edits", {})).id;
  await putListing(edit);
  const bundle = await call("POST", `/edits/${edit}/bundles?uploadType=media`, readFileSync(process.argv[3]), { upload: true, contentType: "application/octet-stream" });
  console.log("bundle version", bundle.versionCode);
  await call("PUT", `/edits/${edit}/tracks/alpha`, { track: "alpha", releases: [{ name: `InTelleX ${bundle.versionCode}`, versionCodes: [String(bundle.versionCode)], status: "draft", releaseNotes: [{ language: "fr-FR", text: "Première version d'InTelleX sur Android." }, { language: "en-US", text: "First version of InTelleX on Android." }] }] });
  await call("POST", `/edits/${edit}:commit`);
  console.log("committed: draft release on closed testing");
}

// node play.mjs release <aab> "<notes en>" "<notes fr>": an update for the testers. The bundle goes straight to
// closed testing as a full rollout (Google reviews it, then it reaches the testers' phones).
if (process.argv[2] === "release") {
  const [, , , aab, en = "Improvements.", fr = "Améliorations."] = process.argv;
  const edit = (await call("POST", "/edits", {})).id;
  const bundle = await call("POST", `/edits/${edit}/bundles?uploadType=media`, readFileSync(aab), { upload: true, contentType: "application/octet-stream" });
  console.log("bundle version", bundle.versionCode);
  await call("PUT", `/edits/${edit}/tracks/alpha`, { track: "alpha", releases: [{ name: `InTelleX ${bundle.versionCode}`, versionCodes: [String(bundle.versionCode)], status: "completed", releaseNotes: [{ language: "fr-FR", text: fr }, { language: "en-US", text: en }] }] });
  await call("POST", `/edits/${edit}:commit`);
  console.log("committed: closed testing release", bundle.versionCode);
}
