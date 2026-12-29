#!/bin/bash
# Builds the iPhone game's own Swift for the browser: ./build.sh [check]
# SWIFT: the folder of a Swift toolchain; WASM: the matching WebAssembly SDK from swift.org.
set -e; cd "$(dirname "$0")"; : "${SWIFT:?}" "${WASM:?}"; export PATH="$SWIFT/usr/bin:$PATH"; O=${OUT:-build}; mkdir -p $O
R=$WASM/swift.xctoolchain/usr/lib/swift_static; F="-swift-version 5 -target wasm32-unknown-wasip1 -sdk $WASM/WASI.sdk -resource-dir $R -static-stdlib -Xcc -msimd128 -Xcc -I$PWD/Bridge -I $PWD/Bridge -I $O -suppress-warnings"; OPT=${OPT:--O -wmo}
lib() { local n=$1; shift; local src="$n/*.swift"; if [ ! -f $O/$n.o ] || [ -n "$(find $n Bridge UIKit SceneKit -name '*.swift' -newer $O/$n.o -o -name '*.h' -newer $O/$n.o | head -1)" ]; then echo "$n"; swiftc $F $OPT -cross-module-optimization -parse-as-library -module-name $n -emit-module -emit-module-path $O/$n.swiftmodule -c $src -o $O/$n.o; fi; }
lib UIKit; lib SceneKit; lib SwiftUI
# other names the game asks for by habit; everything's in the three above
for m in Metal ImageIO QuartzCore; do [ -f $O/$m.o ] || { echo "@_exported import UIKit" > $O/$m.src.swift; swiftc $F -parse-as-library -module-name $m -emit-module -emit-module-path $O/$m.swiftmodule -c $O/$m.src.swift -o $O/$m.o; }; done
for m in Charts UniformTypeIdentifiers CoreText AVFoundation; do [ -f $O/$m.o ] || { echo "@_exported import SwiftUI" > $O/$m.src.swift; swiftc $F -parse-as-library -module-name $m -emit-module -emit-module-path $O/$m.swiftmodule -c $O/$m.src.swift -o $O/$m.o; }; done
[ -f $O/os.o ] || { echo "" > $O/os.src.swift; swiftc $F -parse-as-library -module-name os -emit-module -emit-module-path $O/os.swiftmodule -c $O/os.src.swift -o $O/os.o; }
APP="$(ls ../ios/App/*.swift | grep -vE '/(GymApp|Tour|Weight|Loom|Look)\.swift$') ../ios/Core/*.swift Host/*.swift"
if [ "$1" = join ]; then NOGAME=1; fi
if [ "$1" = check ]; then swiftc $F -typecheck -parse-as-library -module-name ClimbingGym $APP; exit; fi
[ -n "$NOGAME" ] || { echo game; swiftc $F $OPT -parse-as-library -module-name ClimbingGym -c $APP -o $O/game.o; }
B=$(find $WASM -name 'libclang_rt.builtins*.a' | head -1); echo joining; swiftc $F -use-ld=lld -Xclang-linker -resource-dir=${B%/lib/*}  -Xclang-linker -mexec-model=reactor $O/*.o -o $O/gym.wasm -Xlinker --export-table -Xlinker --gc-sections -Xlinker -s -Xlinker -z -Xlinker stack-size=4194304; ls -la $O/gym.wasm
