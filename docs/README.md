# Psyclone design documents

These are the design documents Psyclone was built from. They were written up front as a
specification and kept as a design record, so some sections describe plans that were never
finished (see the main [README](../README.md) for what actually works today).

| Document | What it covers |
| --- | --- |
| [00-Vision-and-Scope.md](00-Vision-and-Scope.md) | What Psyclone is for, who it's for, and what's deliberately out of scope |
| [01-Feature-Inventory-and-Prioritization.md](01-Feature-Inventory-and-Prioritization.md) | The full feature inventory and its priorities |
| [02-UI-UX-Specification.md](02-UI-UX-Specification.md) | Layout, panels, menus and interaction design |
| [03-Architecture-Overview.md](03-Architecture-Overview.md) | The Rust core, the WASM/worker boundary, the TypeScript UI and the repo layout |
| [04-Document-Model.md](04-Document-Model.md) | Layers, groups, masks, history and the .psy format |
| [05-Compositing-and-Rendering.md](05-Compositing-and-Rendering.md) | Blend modes, compositing precision and the rendering backends |
| [06-Tools-Specification.md](06-Tools-Specification.md) | How each tool behaves |
| [07-File-Formats.md](07-File-Formats.md) | PSD/PSB reading and writing, and other formats |
| [08-Performance-and-Tech-Decisions.md](08-Performance-and-Tech-Decisions.md) | Performance budgets and the architecture decision records |
| [09-Implementation-Roadmap.md](09-Implementation-Roadmap.md) | The phased build plan |
| [10-Testing-Strategy.md](10-Testing-Strategy.md) | Unit, golden-image, fidelity and end-to-end testing |
| [12-Design-System.md](12-Design-System.md) | Design tokens, themes and components |
| [14-Collaborative-Design-Platform.md](14-Collaborative-Design-Platform.md) | Notes on a possible collaborative future (not built) |
| [command-recordability.md](command-recordability.md) | Which commands can be recorded as Actions |
| [fidelity-matrix.md](fidelity-matrix.md) | PSD feature fidelity status |
| [format-matrix.md](format-matrix.md) | File format support status |
| [adr/](adr/) | Architecture decision records |
| [release-notes/](release-notes/) | Release notes |

Documents 11 and 13 were internal working notes and aren't part of the public repo.