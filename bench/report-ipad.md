# iPad B.5 column scaffold — **P5-21**

# Fill on real iPad hardware. Soft placeholders only.

| Budget           | Desktop hard   | iPad hard          | Measured iPad | Status           |
| ---------------- | -------------- | ------------------ | ------------- | ---------------- |
| P2 brush p2p     | 32 ms          | 40 ms              | —             | unmeasured       |
| Tile budget      | 1 GiB default  | **400 MiB fixed**  | —             | enforced in code |
| Canvas cap       | n/a            | 224 MB             | —             | canvasbudget.ts  |
| cache-thrash p95 | ≤33 ms @400MiB | same               | —             | unmeasured       |
| 30-min soak      | n/a            | zero content kills | —             | unmeasured       |

OQ-08-06 (Proxy View threshold) default 0.8 in `proxy.rs`.
OQ-08-09 (OPFS thrash) open until hardware measurement.
