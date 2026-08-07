# Release tooling — **P2-39**

Code signing, notarisation, and electron-updater channels.

**Status:** Phase 2 scaffolding. Signing secrets live outside the repo.
See `03` §13.3 for the release matrix.

Scripts (to be filled when certificates are available):

- `sign-windows.mjs` — Authenticode
- `notarize-macos.mjs` — Apple notarisation
- `publish-channel.mjs` — electron-updater channel manifest