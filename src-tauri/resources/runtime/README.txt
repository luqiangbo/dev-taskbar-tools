App-local Microsoft Visual C++ x64 CRT DLLs are copied here from Visual Studio's
MSVC Redistributable directory by .github/scripts/prepare-vcredist.mjs immediately
before Tauri creates a bundle, then moved beside dock-mapper.exe by NSIS post-install.

This tracked file keeps the runtime resource glob valid during Rust-only builds.
