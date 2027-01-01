#!/bin/bash
# The rules' own tests for this version: the iPhone's Core with Game/ laid over it. ./test.sh <folder to build in> [test names]; needs SWIFT.
set -e; cd "$(dirname "$0")"; T=$1; shift; mkdir -p $T/Core $T/Tests; for d in Core Tests; do for f in ../ios/$d/*.swift; do [ -f Game/$(basename $f) ] || cp -u $f $T/$d/; done; done; ls ../ios/Core | while read f; do [ -f Game/$f ] && cp -u Game/$f $T/Core/$f; done || true
for f in Game/*.swift; do [ -f ../ios/App/$(basename $f) ] || cp -u $f $T/Core/; done; cp -u Tests/*.swift $T/Tests/; cp -u ../ios/Package.swift $T/; ln -sfn "$(cd ../ios/Data; pwd)" $T/Data
cd $T; PATH="$SWIFT/usr/bin:$PATH" swift build --build-tests -c debug -Xswiftc -enable-testing -Xswiftc -O 2>&1 | grep -E "error|Build" | sort -u
