#!/bin/bash
# emulador.sh <imagen>: levanta un Pixel simulado y espera a que esté listo
export PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules >/dev/null; sudo udevadm control --reload-rules; sudo udevadm trigger --name-match=kvm
sudo rm -rf /usr/share/dotnet /opt/ghc /usr/local/.ghcup /opt/hostedtoolcache/CodeQL; df -h / | tail -1; ls -la /dev/kvm
yes 2>/dev/null | sdkmanager --install emulator platform-tools "$1" > /tmp/sdk.txt 2>&1; tail -c 200 /tmp/sdk.txt; echo
echo no | avdmanager create avd -n t -k "$1" -d pixel_6 > /tmp/avd.txt 2>&1; tail -2 /tmp/avd.txt
AVD=$(find $HOME -name t.avd -maxdepth 5 2>/dev/null | head -1); echo "avd $AVD"; printf 'disk.dataPartition.size=4G\nhw.ramSize=4096\nhw.keyboard=no\n' >> "$AVD/config.ini"; export ANDROID_AVD_HOME=$(dirname "$AVD")
nohup emulator -avd t -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -cores 4 > /tmp/emu.txt 2>&1 &
for i in $(seq 1 60); do sleep 5; [ "$(timeout 5 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && { echo "listo en $((i*5)) s"; break; }; done
adb devices; tail -12 /tmp/emu.txt
adb root; sleep 3; adb shell 'setprop persist.sys.locale es-419; settings put system system_locales es-419; stop; start' ; sleep 25
for i in $(seq 1 30); do sleep 3; [ "$(timeout 5 adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ] && break; done; sleep 10
