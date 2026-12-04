#!/bin/bash
# One step for the owner: creates InTelleX's Google Play upload key (you choose its password; it never leaves this Mac),
# then builds the signed bundle to upload. Run from anywhere:  bash android-app/scripts/make-key.sh  (in intellexform)
set -e
cd "$(dirname "$0")/.."
export JAVA_HOME="$HOME/Library/Java/JavaVirtualMachines/jdk-21.0.13.1+2/Contents/Home"
export ANDROID_HOME="$HOME/Library/Android/sdk"
KEY="$HOME/intellex-upload.jks"

if [ ! -f android/keystore.properties ]; then
  if [ -f "$KEY" ]; then echo "$KEY already exists: keeping it."; fi
  while true; do
    read -r -s -p "Choose a password for the InTelleX upload key (8+ characters, write it down somewhere safe): " PW; echo
    read -r -s -p "Type it again: " PW2; echo
    [ "$PW" = "$PW2" ] && [ ${#PW} -ge 8 ] && break
    echo "They don't match or it's shorter than 8 characters. Try again."
  done
  if [ ! -f "$KEY" ]; then
    "$JAVA_HOME/bin/keytool" -genkeypair -v -keystore "$KEY" -alias intellex -keyalg RSA -keysize 2048 -validity 10000 \
      -storepass "$PW" -keypass "$PW" -dname "CN=Looping Binary, O=Looping Binary, C=CM" >/dev/null
  fi
  umask 077
  printf 'storeFile=%s\nstorePassword=%s\nkeyAlias=intellex\nkeyPassword=%s\n' "$KEY" "$PW" "$PW" > android/keystore.properties
  unset PW PW2
  echo "✓ Upload key saved at $KEY. Keep a backup copy of that file and its password."
fi

echo "→ Building the signed app bundle (a few minutes)…"
npx cap sync android >/dev/null 2>&1 || true
(cd android && ./gradlew -q bundleRelease)
OUT="$(pwd)/android/app/build/outputs/bundle/release/app-release.aab"
echo "✓ Ready: $OUT"
open -R "$OUT" 2>/dev/null || true
