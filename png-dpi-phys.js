/**
 * png-dpi-phys.js
 * Zero-dependency PNG pHYs density chunk reader & writer (Browser + Node.js).
 *
 * Browsers exporting via HTMLCanvasElement.toBlob("image/png") omit the PNG pHYs
 * chunk, causing retail photo kiosks (CVS, Walgreens, Walmart, Boots) and print
 * drivers to assume 72 or 96 PPI and mis-scale 2x6" strips or 4x6" 2-Up sheets.
 *
 * Standard conversions (1 meter = 39.37007874 inches):
 *   600 PPI = 23622 pixels/meter  (2x6" strip: 1200 x 3600 px)
 *   300 PPI = 11811 pixels/meter  (4x6" 2-Up sheet: 1200 x 1800 px)
 *
 * License: MIT
 */

const PNG_SIG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

export const PPM_600 = 23622;
export const PPM_300 = 11811;

export function ppiToPpm(ppi) {
  return Math.round(ppi * 39.37007874);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes, start, end) {
  let crc = 0xffffffff;
  for (let i = start; i < end; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function assertPng(bytes) {
  if (bytes.length < 33) throw new Error('Input is too short to be a valid PNG.');
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== PNG_SIG[i]) throw new Error('Invalid PNG signature.');
  }
}

/**
 * Build a valid 21-byte PNG pHYs chunk:
 *   4B length (9) + 4B type ("pHYs") + 4B X ppm + 4B Y ppm + 1B unit (1=meter) + 4B CRC-32
 */
export function makePhysChunk(ppmX, ppmY = ppmX) {
  const chunk = new Uint8Array(21);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9);
  chunk.set([112, 72, 89, 115], 4); // ASCII "pHYs"
  dv.setUint32(8, ppmX >>> 0);
  dv.setUint32(12, ppmY >>> 0);
  chunk[16] = 1; // unit specifier: 1 = meter
  dv.setUint32(17, crc32(chunk, 4, 17));
  return chunk;
}

/**
 * Insert or replace the pHYs chunk in raw PNG bytes (Uint8Array).
 * Per the PNG spec, pHYs must appear before the first IDAT chunk.
 */
export function injectPhysBytes(bytes, ppmX, ppmY = ppmX) {
  assertPng(bytes);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const phys = makePhysChunk(ppmX, ppmY);

  for (let i = 8; i + 12 <= bytes.length;) {
    const len = dv.getUint32(i);
    const type = String.fromCharCode(
      bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7]
    );
    if (type === 'pHYs') {
      const out = new Uint8Array(bytes.length - (len + 12) + phys.length);
      out.set(bytes.subarray(0, i), 0);
      out.set(phys, i);
      out.set(bytes.subarray(i + len + 12), i + phys.length);
      return out;
    }
    if (type === 'IDAT') break;
    i += 12 + len;
  }

  // Default insertion immediately after the 8B signature + 25B IHDR chunk (offset 33)
  const out = new Uint8Array(bytes.length + phys.length);
  out.set(bytes.subarray(0, 33), 0);
  out.set(phys, 33);
  out.set(bytes.subarray(33), 33 + phys.length);
  return out;
}

/**
 * Browser helper: inject pHYs metadata into a Canvas PNG Blob.
 */
export async function injectPhysBlob(blob, ppmX = PPM_300, ppmY = ppmX) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const updated = injectPhysBytes(bytes, ppmX, ppmY);
  return new Blob([updated], { type: 'image/png' });
}

/**
 * Read existing pHYs metadata from PNG bytes. Returns null if absent.
 */
export function readPhysBytes(bytes) {
  assertPng(bytes);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 8; i + 12 <= bytes.length;) {
    const len = dv.getUint32(i);
    const type = String.fromCharCode(
      bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7]
    );
    if (type === 'pHYs' && len === 9) {
      const ppmX = dv.getUint32(i + 8);
      const ppmY = dv.getUint32(i + 12);
      const unit = bytes[i + 16];
      return {
        ppmX,
        ppmY,
        unit,
        ppiX: unit === 1 ? Math.round(ppmX / 39.37007874) : null,
        ppiY: unit === 1 ? Math.round(ppmY / 39.37007874) : null
      };
    }
    if (type === 'IDAT') break;
    i += 12 + len;
  }
  return null;
}
