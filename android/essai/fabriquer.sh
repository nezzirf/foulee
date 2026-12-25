#!/bin/bash
# Fabrique l'APK d'essai sans Gradle. args : dossier de travail (hors du dépôt), avec la clé de signature essai.jks
set -e; H="$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)"; W="$1"; S="${ANDROID_SDK:-C:/Program Files (x86)/Android/android-sdk}"; J="${JDK:-C:/Program Files/Android/openjdk/jdk-21.0.8}/bin"
B="$S/build-tools/37.0.0"; L="$S/platforms/android-36/android.jar"; mkdir -p "$W/res" "$W/cls" "$W/dex"
"$B/aapt2" compile --dir "$H/res" -o "$W/res/res.zip"
"$B/aapt2" link -I "$L" --manifest "$H/AndroidManifest.xml" -o "$W/base.apk" "$W/res/res.zip"
"$J/javac" -encoding UTF-8 -Xlint:-options -source 17 -target 17 -cp "$L" -d "$W/cls" "$H"/src/fr/foulee/essai/*.java
"$J/java" -cp "$B/lib/d8.jar" com.android.tools.r8.D8 --release --min-api 26 --lib "$L" --output "$W/dex" "$W"/cls/fr/foulee/essai/*.class
cp "$W/base.apk" "$W/plein.apk"; "$J/jar" uf "$W/plein.apk" -C "$W/dex" classes.dex
"$B/zipalign" -f -p 4 "$W/plein.apk" "$W/aligne.apk"
[ -f "$W/essai.jks" ] || "$J/keytool" -genkeypair -keystore "$W/essai.jks" -storepass android -keypass android -alias essai -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Foulee essai"
"$J/java" -jar "$B/lib/apksigner.jar" sign --ks "$W/essai.jks" --ks-pass pass:android --out "$W/Foulee-essai.apk" "$W/aligne.apk"
"$J/java" -jar "$B/lib/apksigner.jar" verify --verbose "$W/Foulee-essai.apk" | head -5; ls -la "$W/Foulee-essai.apk"
