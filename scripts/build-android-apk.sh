#!/usr/bin/env bash
set -euo pipefail

echo "1/4 Building production web bundle..."
npm install --legacy-peer-deps --no-audit --no-fund
NODE_ENV=production npm run build

echo "2/4 Syncing web assets into native Android project..."
if [ ! -d "android" ]; then
  npx cap add android
fi
npx cap sync android
rm -rf android/app/src/main/assets/public/assets/aistudio

echo "3/4 Compiling real debug APK with Gradle..."
cd android
chmod +x gradlew
./gradlew assembleDebug --no-daemon
cd ..

APK_SRC="android/app/build/outputs/apk/debug/app-debug.apk"
if [ ! -f "$APK_SRC" ]; then
  echo "ERROR: Gradle did not produce $APK_SRC"
  exit 1
fi

echo "4/4 Strictly verifying generated APK..."
SIZE=$(wc -c < "$APK_SRC")
if [ "$SIZE" -le 1048576 ]; then
  echo "ERROR: APK is unexpectedly small ($SIZE bytes)"
  exit 1
fi

unzip -t "$APK_SRC" > /dev/null
unzip -l "$APK_SRC" | grep -q "AndroidManifest.xml"
unzip -l "$APK_SRC" | grep -q "classes.dex"
unzip -l "$APK_SRC" | grep -q "assets/public/index.html"

if [ -n "${ANDROID_HOME:-}" ]; then
  APKSIGNER=$(find "$ANDROID_HOME/build-tools" -name apksigner 2>/dev/null | sort -V | tail -n 1 || true)
  if [ -n "$APKSIGNER" ]; then
    "$APKSIGNER" verify --verbose "$APK_SRC"
  fi
fi

mkdir -p .build-outputs APK_DOWNLOAD
cp "$APK_SRC" .build-outputs/app-debug.apk
cp "$APK_SRC" APK_DOWNLOAD/app-debug.apk

echo "SUCCESS: Verified real installable debug APK ($SIZE bytes)"
echo "  - $APK_SRC"
echo "  - .build-outputs/app-debug.apk"
echo "  - APK_DOWNLOAD/app-debug.apk"
