# Format matrix (generated)

Generated: 2026-08-07T13:01:34.172Z

| Format | Read | Write | Notes |
|---|---|---|---|
| PNG | yes | yes | workspace png crate |
| JPEG | no | no | sniff only; zune-jpeg ADR-025 |
| TIFF | yes | yes | uncompressed RGB scaffold |
| BMP | yes | yes | 32bpp |
| TGA | no | yes | encode scaffold |
| ICO | no | yes | single 32bpp image |
| HDR | no | no | sniff only |
| AVIF | no | no | sniff only; ADR-025 |
| APNG | no | no | sniff acTL only |
| EXR | no | no | deferred with 32-bit deps |
| WebP/GIF | no | no | sniff; decode refuse until ADR-025 |
