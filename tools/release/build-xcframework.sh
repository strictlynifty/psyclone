#!/usr/bin/env bash
# psyclone-uniffi XCFramework.
#
# `--check` (stage 0, every OS): compile the crate, run its tests, and assert the
# hand-written C header names the same `#[unsafe(no_mangle)]` symbols the crate
# exports. That is the generator the no-uniffi decision declines.
#
# Without `--check` (stage 1, macos-14): build the two iOS staticlibs CI installs
# toolchains for and pack them with the header into an XCFramework.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$root"

check_abi() {
  python3 - "$root" <<'PY'
import re, sys
from pathlib import Path

root = Path(sys.argv[1])
rust = (root / "crates/psyclone-uniffi/src/lib.rs").read_text(encoding="utf-8")
header = (root / "crates/psyclone-uniffi/include/psyclone.h").read_text(encoding="utf-8")
exported = set(
    re.findall(
        r'#\[unsafe\(no_mangle\)\]\s*pub(?:\s+unsafe)?\s+extern\s+"C"\s+fn\s+(\w+)',
        rust,
    )
)
declared = set(re.findall(r'\b(psyclone_[A-Za-z0-9_]+)\s*\(', header))
missing = sorted(exported - declared)
extra = sorted(declared - exported)
if not exported:
    print("xcframework check: found no #[unsafe(no_mangle)] exports", file=sys.stderr)
    sys.exit(1)
if missing or extra:
    if missing:
        print("header is missing symbols:", ", ".join(missing), file=sys.stderr)
    if extra:
        print("header declares symbols the crate does not export:", ", ".join(extra), file=sys.stderr)
    sys.exit(1)
print(f"xcframework check: {len(exported)} symbols match the header")
PY
}

if [[ "${1:-}" == "--check" ]]; then
  cargo test -p psyclone-uniffi
  check_abi
  exit 0
fi

if ! command -v xcodebuild >/dev/null 2>&1; then
  echo "xcodebuild is required to pack the XCFramework (the --check mode does not need it)" >&2
  exit 1
fi

cargo build -p psyclone-uniffi --release --target aarch64-apple-ios
cargo build -p psyclone-uniffi --release --target aarch64-apple-ios-sim

device="$root/target/aarch64-apple-ios/release/libpsyclone_uniffi.a"
sim="$root/target/aarch64-apple-ios-sim/release/libpsyclone_uniffi.a"
headers="$root/crates/psyclone-uniffi/include"
out="$root/target/xcframework/Psyclone.xcframework"
rm -rf "$out"
mkdir -p "$(dirname "$out")"
xcodebuild -create-xcframework \
  -library "$device" -headers "$headers" \
  -library "$sim" -headers "$headers" \
  -output "$out"
echo "xcframework: $out"
