# Packaged content-process kill — exit #9 remaining gap

## What is green

- FS mid-stroke journal scenario: `node tools/electron-kill-e2e/run.mjs` (exit 0)
- Desktop recovery store + `planRecovery` unit paths
- Auto-checkpoint + File ▸ Journal Recover

## What is still open

**Packaged GUI taskkill** of the Electron **content** process (not just FS simulation):

```text
1. pnpm package  (or signed install)
2. Open a document, begin a paint stroke (do not release)
3. taskkill /F /PID <content-process>   # or kill renderer via Task Manager
4. Relaunch Psyclone
5. Expect recovery banner / File ▸ Recover lists dirty journal
6. Recover → document paints without empty workspace
```

Until this is automated in CI (needs a display + packaged artifact), exit #9 stays **Partial→stronger**, not Pass.

## Adversarial notes

- Killing only `electron.exe` parent may leave zombie GPU processes — kill content/renderer specifically when testing.
- Journal without close **must** remain after kill; if Close is written on SIGTERM cleanup, recovery will not trigger (that would be a product bug).
