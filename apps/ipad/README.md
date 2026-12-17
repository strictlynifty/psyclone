# `apps/ipad` — Capacitor shell over the same UI

**Phase 5** (ADR-011, `03` §12). `ios/App/` is the Xcode project and WKWebView host; `src/plugins/` holds the `CapacitorPlatformServices` implementation. Scaffold until gate G4 (`09` §6.4) chooses WKWebView over a native shell.

## Free testing (no paid Apple Developer Program)

Budget does **not** change the roadmap. You can validate iPad behaviour **before** Phase 5 shell work and **without** ~$99/yr:

| Path                                                       | Needs                         | Use for                                                      |
| ---------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------ |
| Safari / Chrome on iPad → **https://ps.strictlynifty.xyz** | iPad only                     | Paint, open PSD, touch/Pencil in real browser; fastest smoke |
| Safari → local `pnpm --filter @psyclone/web` over LAN      | Mac/PC + iPad                 | Same, against a dev build                                    |
| **Xcode Simulator**                                        | Mac + free Xcode              | Capacitor shell layout when `ios/` is wired                  |
| **Personal Team** device install                           | Free Apple ID + cable + Xcode | Debug build on _your_ iPad (~7‑day re-sign)                  |

**Paid program is only for** TestFlight, App Store, and long-lived multi-device distribution — not for developing the app.

Desktop remains the depth focus until Phase 5; free iPad smoke is welcome anytime.
