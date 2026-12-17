#!/bin/bash
cd /app || exit 1
exec > >(tee /out/fetch-test.log) 2>&1
openssl genrsa -out /tmp/key.pem 4096 2>/dev/null
openssl pkcs8 -topk8 -inform PEM -outform DER -in /tmp/key.pem -out /tmp/key.der -nocrypt
monkeyc -f monkey.jungle -d fenix7pro -o /tmp/test.prg -y /tmp/key.der -w -l 0 || exit 1
export DISPLAY=:1
Xvfb :1 -screen 0 1000x1000x24 >/dev/null 2>&1 &
sleep 2; simulator >/tmp/sim.log 2>&1 &
sleep 12; timeout 40 monkeydo /tmp/test.prg fenix7pro
exit 0
