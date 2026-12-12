#!/usr/bin/env bash
# Installe diag.apk, lance l'app trois fois et remonte les erreurs en annotations GitHub.
note() { local m="${1//'%'/'%25'}"; m="${m//$'\n'/'%0A'}"; echo "::warning title=$2::$m"; }
out=$(timeout 120 adb install -r diag.apk 2>&1); note "$out" install
for run in 1 2; do
  timeout 20 adb logcat -c
  timeout 20 adb shell monkey -p fr.kea.app -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  sleep 40
  alive=$(timeout 20 adb shell pidof fr.kea.app || echo MORTE)
  timeout 30 adb logcat -d > "logcat-$run.txt"
  crash=$(grep -A40 "FATAL EXCEPTION\|AndroidRuntime: Shutting down" "logcat-$run.txt" | head -60)
  js=$(grep -E "Firebase|FirebaseApp|ReactNativeJS|DIAG|ReactNative|Expo|Hermes|SoLoader|TaskManager|BackgroundTask|WorkManager" "logcat-$run.txt" | grep -iE "error|exception|fail|DIAG|fatal" | head -40)
  note "pid=$alive" "run$run-etat"
  note "$crash" "run$run-crash"
  note "$js" "run$run-js"; [ $run = 2 ] && note "$(grep -iE "WorkManager|BackgroundTask|TaskManager|SystemJobService" "logcat-$run.txt" | tail -15)" work
  timeout 20 adb shell am force-stop fr.kea.app
  sleep 3
done
exit 0
