#!/bin/bash
# Runs inside the build container: compiles the watch face, then photographs it in Garmin's simulator.
cd /app || exit 1
mkdir -p /out
exec > >(tee /out/build.log) 2>&1
openssl genrsa -out /tmp/key.pem 4096 2>/dev/null
openssl pkcs8 -topk8 -inform PEM -outform DER -in /tmp/key.pem -out /tmp/key.der -nocrypt

echo "== check (type level 1, for information)"
monkeyc -f monkey.jungle -d fenix7pro -o /tmp/check.prg -y /tmp/key.der -w -l 1 || true

echo "== watch file"
monkeyc -f monkey.jungle -d fenix7pro -o /out/WeekRing.prg -y /tmp/key.der -w -r -l 0 || exit 1

echo "== upload file"
monkeyc -e -f monkey.jungle -o /out/WeekRing.iq -y /tmp/key.der -w -r -l 0 || exit 1

echo "== watch fonts"
D=$(ls -d /root/.Garmin/ConnectIQ/Devices/fenix7pro); ls $D | head -30; grep -oiE "\"(name|filename|face|type)\" *: *\"[^\"]*(roboto|bionic|condensed|vector|scal|ttf)[^\"]*\"" $D/*.json | sort | uniq -c | head -40
echo "== simulator"
# For the photograph only: a copy with a few sample ticks, since the simulator has fetched nothing
cp -r /app /tmp/shot
sed -i 's/ticks = {};/ticks = {"2026-12-15" => true, "2026-12-17" => true, "2026-12-19" => true};/' /tmp/shot/source/Plan.mc
(cd /tmp/shot && monkeyc -f monkey.jungle -d fenix7pro -o /tmp/shot.prg -y /tmp/key.der -w -r -l 0)
mkdir -p /tmp/fb
export DISPLAY=:1
Xvfb :1 -screen 0 1000x1000x24 -fbdir /tmp/fb >/dev/null 2>&1 &
sleep 2
simulator >/tmp/sim.log 2>&1 &
sleep 12
timeout 60 monkeydo /tmp/shot.prg fenix7pro >/tmp/run.log 2>&1 &
for i in 1 2 3; do
  sleep 12
  gzip -c /tmp/fb/Xvfb_screen0 > /out/screen$i.xwd.gz
done
rm -rf /out/gen /out/internal-mir /out/external-mir /out/*.debug.xml
echo "-- app output"; cat /tmp/run.log
echo "-- simulator output"; tail -20 /tmp/sim.log
ls -la /out
exit 0
