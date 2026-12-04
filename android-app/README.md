# InTelleX for Android (Google Play)

The Android app is a Capacitor 8 shell around the live site, **https://intellex.loopingbinary.com** (`server.url` in
`capacitor.config.json`). Every deploy of the website reaches the app with no new Play upload. Build and upload a new
version only when something in this folder changes: native code, icon, permissions or notification sound.

| | |
|---|---|
| App id / package | `com.loopingbinary.intellex` |
| Name | InTelleX |
| Min Android | 7.0 (API 24), targets API 36 |
| Colours | `#00b369` on `#0c1116` |
| User agent | adds `IntellexApp/1.0 (Android)`; the site uses it to detect the app (`lib/nativeApp.ts`) |

## What the app does differently from the website

| | |
|---|---|
| Opening screen | `/` redirects to `/welcome` (4 slides, then Sign up / Sign in) instead of the marketing homepage. Signed-in learners go straight to `/dashboard`. See `middleware.ts`, `components/app/WelcomeSlides.tsx`. |
| Notifications | Firebase Cloud Messaging. The dashboard's alert banner asks for permission, registers the device and saves its token in `push_subscriptions` as `fcm:<token>`. The server sends through `lib/push/fcm.ts`. Channel `intellex_alerts`, sound `res/raw/intellex_alert.wav`, icon `ic_stat_intellex`. Tapping an alert opens its page. |
| Print / share / downloads | `window.print()`, `navigator.share` and `<a download>` go through the Android print dialog and share sheet (`assets/intellex-native.js`, `NativePlugin.java`, `Downloads.java`). |
| Live classes | Camera and microphone are asked for only when a class needs them. |
| Back button | Goes back through pages; on `/`, `/dashboard`, `/welcome`, `/login` or the offline page it closes the app. |
| No connection | A bilingual offline screen that retries by itself (`www/offline.html`). |
| "Install the app" prompt | Hidden inside the app. |

## One-time setup (you)

1. **Firebase** (for notifications). In the Firebase console, add an Android app with package `com.loopingbinary.intellex`
   (to an existing project or a new one). Download `google-services.json` into `android/app/` (it is git-ignored).
   Then create a service-account key for that project (Project settings → Service accounts → Generate new private key)
   and put the whole JSON, or its base64, on the server:
   ```
   FIREBASE_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}'   # in /root/intellexform/.env
   pm2 restart intellex --update-env
   ```
   Without it the app works, and the alert banner registers devices, but nothing is sent.
2. **Upload key.** `bash scripts/make-key.sh` creates `~/intellex-upload.jks` (alias `intellex`) and
   `android/keystore.properties`. It asks for a password. Back both up somewhere safe: losing the key means you can no
   longer update the app (Play App Signing lets Google reset an upload key, but it takes days).
3. **Play Console.** Create the app: name InTelleX, package `com.loopingbinary.intellex`, free, app (not game).

## Build

```
npm install
node scripts/make-assets.mjs          # icon + splash from public/brand/intellex-cube.svg
node scripts/make-alert-assets.mjs    # notification icon + sound
npx cap sync android
cd android && ./gradlew bundleRelease # → app/build/outputs/bundle/release/app-release.aab
```
`./gradlew assembleDebug` gives a test APK you can install on a phone directly.

Raise `versionCode` (and `versionName`) in `android/app/build.gradle` for every upload.

## Upload

First upload: drag the `.aab` into Play Console (Testing → Closed testing). After that, with a service account that has
access to the app:
```
PLAY_KEY=~/play-key.json node scripts/play.mjs upload android/app/build/outputs/bundle/release/app-release.aab
```
New personal developer accounts must run a closed test with at least 12 testers for 14 days before production.

## Store listing

Everything is in `assets/play/`:
- `listing.json`: title, short and full description in English and French;
- `feature-graphic-1024x500.png`, `phone-1..4.png` (1080×1920), and `assets/play-store-icon-512.png`.

Privacy policy URL: **https://intellex.loopingbinary.com/privacy**

### Data safety form (what to declare)
- Collected: name, email, phone number (account), user IDs, app activity (courses, assignments, messages, AI-tutor
  questions), files you upload, purchase history (payment records), device ID (push token), crash/diagnostic logs.
- Not sold, not used for ads. Encrypted in transit (HTTPS). Users can request deletion (see /privacy).
- Payment: Mobile Money / Orange Money through the payment provider; the app never handles PINs.
- Content rating: education, no user-to-public sharing beyond class groups.
