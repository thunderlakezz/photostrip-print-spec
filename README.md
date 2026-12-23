# photostrip-print-spec

Open print geometry specification and zero-dependency pure-JS PNG `pHYs` metadata helper (`600 PPI` / `300 DPI`) for **2×6″ photo booth strips**, **4×6″ 2-Up kiosk sheets**, and **instant Polaroid frames** (CVS, Walgreens, Walmart, Boots, Officeworks, and home dye-sub / ZINK / inkjet printers).

---

## Why This Exists

When web apps export PNGs via `HTMLCanvasElement.toBlob("image/png")`, browsers intentionally omit the PNG [`pHYs` (Physical Pixel Dimensions)](https://www.w3.org/TR/png/#11pHYs) ancillary chunk. As a result:

1. Retail photo kiosks and desktop print drivers fall back to **72 or 96 PPI**, miscalculating physical paper size and triggering aggressive auto-crop or blurry scaling.
2. Most drugstore kiosks (CVS, Walgreens, Walmart) and 4×6 dye-sublimation printers do **not** offer a native `2×6″` paper tray—forcing users to place **two 2×6″ strips side by side on one standard 4×6″ sheet (2-Up)** with a clean center trim line.

This repository documents the exact pixel-to-inch print spec and provides a tiny, zero-dependency JavaScript helper (`png-dpi-phys.js`) to inject a valid CRC-32 `pHYs` chunk directly in the browser or Node.js.

---

## 1. Exact Print Dimensions & `pHYs` Metadata Table

`pixels per meter = Math.round(PPI × 39.37007874)`

| Print Format | Canvas Size (px) | Target Physical Size | Density (`pHYs`) | Paper & Cutting Notes |
| :--- | :--- | :--- | :--- | :--- |
| **2×6″ Strip (1×4)** | `1200 × 3600` | `2.0 × 6.0 in` | **600 PPI** (`23622 px/m`) | Direct 2×6 thermal roll or high-DPI archive |
| **4×6″ 2-Up Double Sheet** | `1200 × 1800` | `4.0 × 6.0 in` | **300 PPI** (`11811 px/m`) | Standard 4×6 kiosk/home paper; 1 center cut at `x = 600` |
| **1×3 Vertical 3-Cut Strip** | `1200 × 2800` | `3:7` native (pads cleanly to 2×6 / 4×6 2-Up) | **300–600 PPI** | Use 4×6 2-Up with soft top/bottom padding to prevent crop |
| **Instant Polaroid Classic (1:1)** | `1140 × 1440` | `3.8 × 4.8 in` | **300 PPI** (`11811 px/m`) | 4×6 or 5×7 photo paper with **Fit / Actual Size** |
| **Instant Polaroid Wide** | `1600 × 1320` | `5.33 × 4.4 in` | **300 PPI** (`11811 px/m`) | 5×7 or landscape 4×6 paper (**Fit**) |
| **Instant Polaroid Mini** | `960 × 1440` | `3.2 × 4.8 in` | **300 PPI** (`11811 px/m`) | 4×6 photo paper or 2×3 portable printer |
| **2×2 Square Grid** | `1800 × 1800` | `6.0 × 6.0 in` (scales 1:1 to 4×4 / 2×2) | **300 PPI** (`11811 px/m`) | Square print or 4×6 with side trim |
| **2×3 Photo Sheet (6-Cut)** | `1200 × 1800` | `4.0 × 6.0 in` (or `2×3 in` mini) | **300 PPI** (`11811 px/m`) | Full-bleed 2:3 ratio, zero cutting |

> **Important**: Never send a `1080 × 1920` (9:16) social Story image to a 4×6 photo kiosk—kiosk software will auto-zoom to fill the 2:3 frame and slice off top/bottom captions and borders.

---

## 2. 1×4 Photo Strip & 4×6 2-Up Coordinate Geometry

### Single 2×6″ Strip Base Grid (Normalized to `600 × 1800` at 300 PPI; multiply ×2 for `1200 × 3600` at 600 PPI)

- **Outer side margin**: `6%` (`36 px` @ 300 PPI / `72 px` @ 600 PPI)
- **Photo window size**: `528 × 384 px` @ 300 PPI (`1056 × 768 px` @ 600 PPI, aspect `1.375:1`)
- **Vertical slot origins (`y`)**: `[72, 480, 888, 1296]` @ 300 PPI (`stepY = 408 px`, `24 px` inter-frame gutter)
- **Bottom footer zone**: `120 px` @ 300 PPI (`240 px` @ 600 PPI) for date stamp / event caption, safely inside retail kiosk bleed tolerance

### 4×6″ 2-Up Kiosk Layout (`1200 × 1800` @ 300 PPI)

```text
|<--------- 1200 px (4.0 in @ 300 PPI) --------->|
+-----------------------+------------------------+  ---
|  Strip A (600x1800)   :   Strip B (600x1800)   |   ^
|  [Frame 1]            :   [Frame 1]            |   |
|  [Frame 2]            :   [Frame 2]            | 1800 px
|  [Frame 3]            :   [Frame 3]            | (6.0 in)
|  [Frame 4]            :   [Frame 4]            |   |
|  Footer / Date        :   Footer / Date        |   v
+-----------------------+------------------------+  ---
                        ^
             Dashed cut guide at x = 600
```

### Retail Kiosk & Home Printer Settings Checklist

1. **CVS / Walgreens / Walmart / Boots / Officeworks**: Upload the `1200 × 1800` 2-Up PNG as a standard **4×6 print**, switch scaling from *Fill Frame* to **Fit / Full Image** (disables kiosk auto-crop), and make one straight cut along `x = 600`.
2. **Home Inkjet / Portable 4×6 Dye-Sub (300 DPI)**: Select **Actual Size (100%)** on 4×6 glossy or matte photo paper for exact 1:1 pixel mapping with no upscaling blur.
3. **2×3 ZINK Pocket Printers**: Export the `1200 × 1800` 2×3 sheet or `960 × 1440` Mini Polaroid directly from the phone gallery.

---

## 3. Pure-JS PNG `pHYs` Chunk Writer (`png-dpi-phys.js`)

Per the PNG specification, the 21-byte `pHYs` chunk must appear **before the first `IDAT` chunk**:

```text
Bytes 0..3   : Data length = 9 (0x00000009, big-endian uint32)
Bytes 4..7   : Chunk type  = "pHYs" (0x70 0x48 0x59 0x73)
Bytes 8..11  : Pixels per unit, X axis (uint32: 23622 for 600 PPI, 11811 for 300 PPI)
Bytes 12..15 : Pixels per unit, Y axis (uint32: 23622 for 600 PPI, 11811 for 300 PPI)
Byte  16     : Unit specifier = 1 (meters)
Bytes 17..20 : IEEE 802.3 CRC-32 over bytes 4..16
```

### Browser Usage (HTML Canvas)

```js
import { injectPhysBlob, PPM_600, PPM_300 } from './png-dpi-phys.js';

// Export a 1200x3600 2x6" photo strip stamped at 600 PPI
canvas.toBlob(async (rawBlob) => {
  const printReadyBlob = await injectPhysBlob(rawBlob, PPM_600);
  const url = URL.createObjectURL(printReadyBlob);
  // Trigger local download with zero server upload
}, 'image/png');

// Export a 1200x1800 4x6" 2-Up kiosk sheet stamped at 300 PPI
// const sheetBlob = await injectPhysBlob(rawSheetBlob, PPM_300);
```

### Node.js Usage (Verify or Patch Existing PNGs)

```js
import fs from 'node:fs';
import { injectPhysBytes, readPhysBytes, PPM_300 } from './png-dpi-phys.js';

const input = new Uint8Array(fs.readFileSync('strip-4x6-2up.png'));
const stamped = injectPhysBytes(input, PPM_300);
fs.writeFileSync('strip-4x6-2up-300ppi.png', stamped);

console.log(readPhysBytes(stamped));
// -> { ppmX: 11811, ppmY: 11811, unit: 1, ppiX: 300, ppiY: 300 }
```

---

## Live Reference Tools

This specification powers the client-side print export pipeline in BoothFlick (100% browser-local Canvas rendering, zero uploads, zero forced watermarks):

- **Online Photo Booth & Instant Strip Export**: [https://boothflick.com/](https://boothflick.com/)
- **300–600 PPI Photo Strip Printing Guide (CVS / Walgreens / Home Printers)**: [https://boothflick.com/how-to-print-photo-strips](https://boothflick.com/how-to-print-photo-strips)
- **48 Photo Booth Pose Ideas & Live Pose Decks**: [https://boothflick.com/photo-booth-poses](https://boothflick.com/photo-booth-poses)

---

## License

MIT
