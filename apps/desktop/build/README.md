# Desktop build resources (electron-builder `directories.buildResources`)

Generated from `design-mockup/logo on transparent background.png` (Psyclone mark,
trimmed + square padded on transparent).

| File          | Use                                          |
| ------------- | -------------------------------------------- |
| `icon.png`    | 1024×1024 master (electron-builder fallback) |
| `icon.ico`    | Windows NSIS / exe                           |
| `icon.icns`   | macOS .app / DMG                             |
| `icons/*.png` | Linux .desktop / multi-size                  |

Regenerate: see `tools/release/generate-icons.ps1` (or re-run the session script).
