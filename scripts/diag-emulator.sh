#!/usr/bin/env bash
# Démarre un émulateur Android (API 34, x86_64) puis lance scripts/diag-android.sh.
note() { case "$2" in cmdtools|sdkmanager|image|avds|emu-start|accel|setup|avd) return;; esac; local m="${1//'%'/'%25'}"; m="${m//$'\n'/'%0A'}"; echo "::warning title=$2::$m"; }
SDK="${ANDROID_HOME:-$ANDROID_SDK_ROOT}"
# Outils en ligne de commande récents (ceux du runner ne lisent pas le dépôt actuel).
curl -sSL -o /tmp/cmd.zip https://dl.google.com/android/repository/commandlinetools-linux-13114758_latest.zip \
  && unzip -q /tmp/cmd.zip -d /tmp/cmd && note "ok" cmdtools || note "échec téléchargement" cmdtools
SM=/tmp/cmd/cmdline-tools/bin/sdkmanager; AM=/tmp/cmd/cmdline-tools/bin/avdmanager
[ -x "$SM" ] || { SM="$SDK/cmdline-tools/latest/bin/sdkmanager"; AM="$SDK/cmdline-tools/latest/bin/avdmanager"; }
IMG="system-images;android-34;google_apis;x86_64"
out=$(yes | timeout 600 "$SM" --sdk_root="$SDK" --install platform-tools emulator "$IMG" 2>&1 | grep -v "^\[" | tail -8); note "$out" sdkmanager
note "$(ls "$SDK/system-images/android-34/google_apis/x86_64" 2>&1 | head)" image
# AVD écrit à la main (avdmanager ne trouve pas le SDK du runner).
mkdir -p "$HOME/.android/avd/diag.avd"
printf 'avd.ini.encoding=UTF-8\npath=%s\ntarget=android-34\n' "$HOME/.android/avd/diag.avd" > "$HOME/.android/avd/diag.ini"
cat > "$HOME/.android/avd/diag.avd/config.ini" <<CFG
image.sysdir.1=system-images/android-34/google_apis/x86_64/
abi.type=x86_64
hw.cpu.arch=x86_64
hw.ramSize=3072
disk.dataPartition.size=4G
hw.lcd.width=1080
hw.lcd.height=2400
hw.lcd.density=420
tag.id=google_apis
hw.gpu.enabled=yes
hw.keyboard=yes
CFG
export ANDROID_SDK_ROOT="$SDK" ANDROID_HOME="$SDK"
export PATH="$SDK/emulator:$SDK/platform-tools:$PATH"
note "$(emulator -list-avds 2>&1)" avds
nohup emulator -avd diag -no-window -gpu swiftshader_indirect -no-snapshot -noaudio -no-boot-anim -no-metrics > emulator.log 2>&1 &
timeout 300 adb wait-for-device; note "wait=$? $(tail -8 emulator.log)" emu-start
for i in $(seq 1 90); do
  [ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break
  sleep 5
done
note "boot=$(timeout 10 adb shell getprop sys.boot_completed) après $((i*5))s" boot
bash scripts/diag-android.sh
