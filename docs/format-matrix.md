# Format matrix (generated)

Generated: 2026-08-08T18:58:29.110Z

| Format | Read | Write | Notes |
|---|---|---|---|
| PNG | yes | yes | workspace png crate |
| JPEG | no | no | core sniff only ADR-025; host open ImageBitmap; write canvas |
| TIFF | yes | yes | uncompressed RGB scaffold |
| BMP | yes | yes | 32bpp |
| TGA | yes | yes | uncompressed + RLE true-color 16/24/32 |
| ICO | yes | yes | 32bpp BITMAP + PNG-in-ICO; largest entry |
| HDR | yes | yes | Radiance RGBE R/W; 8-bit present Reinhard; flat encode |
| AVIF | no | no | sniff only; ADR-025 |
| APNG | no | no | sniff acTL only |
| EXR | no | no | deferred with 32-bit deps |
| WebP/GIF | no | no | core refuse ADR-025; host open ImageBitmap; write canvas |
| SVG | yes | yes | path geometry only (no resvg); host import/export P6-12 |
