# Release tooling — **P2-39**

Code signing, notarisation, and electron-updater channels.

**Status:** Phase 2 scaffolding. Signing secrets live outside the repo.
See `03` §13.3 for the release matrix.

## Icons (OQ-09-11) — free, landed

Source mark: `design-mockup/logo on transparent background.png`  
Output: `apps/desktop/build/` (`icon.png`, `icon.ico`, `icon.icns`, `icons/*`)

```powershell
powershell -File tools/release/generate-icons.ps1
```

electron-builder picks these up via `directories.buildResources: build` — no paid tooling.

## Free path until public release (do not demote the plan)

P2-39 **targets** in `03` §13.3 stay authoritative. Until we ship to the public we develop and package **unsigned**:

- Windows/macOS: local + trusted-tester builds without SmartScreen/notarization polish
- Linux: no cert required
- Icons: free (this folder / `apps/desktop/build`)
- iPad: Simulator + free Apple ID device deploy + Safari web — **no paid Apple program** until App Store/TestFlight

See `docs/AGENT-MEMORY.md` § “Free development path”.

## Scripts (to be filled when certificates are available for public ship)

- `sign-windows.mjs` — Authenticode / Azure Trusted Signing
- `notarize-macos.mjs` — Apple notarisation
- `publish-channel.mjs` — electron-updater channel manifest
- `generate-icons.ps1` — rebuild icons from design-mockup (Windows, free)