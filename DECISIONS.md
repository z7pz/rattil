# Decisions

- Start from df3ea16. Preserve the unfinished lesson edits as a patch in the temporary helper. Keep the original 25 data files byte-identical, including examples.gz. Generate additional teaching indexes separately.
- Keep the previous application buildable and released until every parity check passes. Only run trial processes with isolated data. Do not ship the trial shell as an update.
- Use temporary pnpm 10.34.11 on Node 24.11.1 with native config loading. The default Vite config bundler attempts to list a restricted ancestor. Use the existing WebView2 runtime and installed Edge for browser tests.
- Use one workspace theme package for Tailwind v4 tokens and both colour schemes. Keep documentation as Markdown and exercise UI in tests before considering standalone docs or Storybook packages.
- Build Tauri on stable MSVC with the existing Rust dependencies for the device, audio, storage and network protocols. No third-party music code or plugin loading.

