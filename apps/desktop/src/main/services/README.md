# `src/main/services`

- **`MemoryBroker`** — `03` §4 C08 / §5.1, **P2-36**, Spine C3. Divides one global tile-cache ceiling among live document processes with active-tab bias (default 1.5×). Unit tests: `apps/desktop/test/MemoryBroker.test.ts`.
- **`DocumentViewManager`** (windows/) — open/close/activate + bounds layout; rebalances this broker on every focus change. Tests: `DocumentViewManager.test.ts`.
