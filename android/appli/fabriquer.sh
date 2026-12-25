#!/bin/bash
# Fabrique l'APK sans Gradle. args : dossier de travail, clé de signature .jks, fichier contenant son mot de passe (tous hors du dépôt).
# Garder la même clé : sans elle, Android refuse la mise à jour et il faut désinstaller l'appli, donc perdre les profils.
set -e; H="$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)"; W="$1"; K="$2"; M="$3"; S="${ANDROID_SDK:-C:/Program Files (x86)/Android/android-sdk}"; J="${JDK:-C:/Program Files/Android/openjdk/jdk-21.0.8}/bin"
B="$S/build-tools/37.0.0"; L="$S/platforms/android-36/android.jar"; mkdir -p "$W/res" "$W/cls" "$W/dex"
"$B/aapt2" compile --dir "$H/res" -o "$W/res/res.zip"
"$B/aapt2" link -I "$L" --manifest "$H/AndroidManifest.xml" -o "$W/base.apk" "$W/res/res.zip"
"$J/javac" -encoding UTF-8 -Xlint:-options -source 17 -target 17 -cp "$L" -d "$W/cls" "$H"/src/fr/foulee/app/*.java
"$J/java" -cp "$B/lib/d8.jar" com.android.tools.r8.D8 --release --min-api 26 --lib "$L" --output "$W/dex" "$W"/cls/fr/foulee/app/*.class
cp "$W/base.apk" "$W/plein.apk"; "$J/jar" uf "$W/plein.apk" -C "$W/dex" classes.dex
"$B/zipalign" -f -p 4 "$W/plein.apk" "$W/aligne.apk"
"$J/java" -jar "$B/lib/apksigner.jar" sign --ks "$K" --ks-pass "file:$M" --out "$W/foulee.apk" "$W/aligne.apk"
"$J/java" -jar "$B/lib/apksigner.jar" verify --verbose "$W/foulee.apk" | head -4; ls -la "$W/foulee.apk"
