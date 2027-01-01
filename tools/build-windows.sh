cd "$(dirname "$0")/.."
export CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER=x86_64-w64-mingw32-gcc-posix
cargo build --release --target x86_64-pc-windows-gnu 2>&1 | grep -E "^(warning|error)|-->|Finished" -A4
