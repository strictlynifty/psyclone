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

## Scripts (to be filled when certificates are available)

- `sign-windows.mjs` — Authenticode / Azure Trusted Signing
- `notarize-macos.mjs` — Apple notarisation
- `publish-channel.mjs` — electron-updater channel manifest
- `generate-icons.ps1` — rebuild icons from design-mockup (Windows, free)