import fs from 'fs';
import zlib from 'zlib';

// 16-color 4bpp DS palette (RGBA)
export const LOGO_PALETTE = [
  [0, 0, 0, 0],         // 0: transparent
  [208, 20, 24, 255],   // 1: outer red sticker outline
  [255, 255, 255, 255], // 2: crisp white sticker border
  [255, 184, 0, 255],   // 3: warm golden glow outer
  [255, 228, 94, 255],  // 4: bright yellow glow inner
  [255, 152, 86, 255],  // 5: letter top highlight
  [240, 68, 38, 255],   // 6: letter main coral-red
  [180, 26, 22, 255],   // 7: letter bottom shade
  [84, 18, 20, 255],    // 8: letter dark outline/shadow
  [224, 162, 114, 255], // 9: uncle warm Indian skin
  [180, 116, 74, 255],  // 10: uncle skin shadow
  [26, 22, 34, 255],    // 11: jet-black hair & glorious handlebar mustache!
  [124, 120, 136, 255], // 12: uncle silver temple streak / shine
  [255, 246, 220, 255], // 13: kasavu cream-white shirt / collar
  [248, 198, 22, 255],  // 14: 24K kasavu gold zari border
  [52, 18, 16, 255],    // 15: deep espresso outline
];

// Bold 7x9 pixel-art bitmap glyphs
const FONT = {
  C: [
    '0111110',
    '1111111',
    '1100011',
    '1100000',
    '1100000',
    '1100000',
    '1100011',
    '1111111',
    '0111110',
  ],
  O: [
    '0111110',
    '1111111',
    '1100011',
    '1100011',
    '1100011',
    '1100011',
    '1100011',
    '1111111',
    '0111110',
  ],
  K: [
    '1100011',
    '1100110',
    '1101100',
    '1111000',
    '1111000',
    '1101100',
    '1100110',
    '1100011',
    '1100011',
  ],
  I: [
    '0111110',
    '0111110',
    '0001000',
    '0001000',
    '0001000',
    '0001000',
    '0001000',
    '0111110',
    '0111110',
  ],
  N: [
    '1100011',
    '1110011',
    '1111011',
    '1101111',
    '1100111',
    '1100011',
    '1100011',
    '1100011',
    '1100011',
  ],
  G: [
    '0111110',
    '1111111',
    '1100011',
    '1100000',
    '1101111',
    '1101111',
    '1100011',
    '1111111',
    '0111110',
  ],
  M: [
    '1100011',
    '1110111',
    '1111111',
    '1101011',
    '1100011',
    '1100011',
    '1100011',
    '1100011',
    '1100011',
  ],
  A: [
    '0011100',
    '0111110',
    '1100011',
    '1100011',
    '1111111',
    '1111111',
    '1100011',
    '1100011',
    '1100011',
  ],
  E: [
    '1111111',
    '1111111',
    '1100000',
    '1111110',
    '1111110',
    '1100000',
    '1100000',
    '1111111',
    '1111111',
  ],
};

// Cute pixel-art Indian Uncle ("Maamen") Chef emblem with big curled handlebar mustache! (22x20)
const UNCLE_SPRITE = [
  '......bbbbbbbbbb......',
  '....bbbbbbbbbbbbbb....',
  '...bbbsbbbbbbbbbsbb...',
  '..bbssb99999999bssbb..',
  '..bbb999999999999bbb..',
  '..bb99bbb9999bbb99bb..',
  '.f9b99999999999999b9f.',
  '.f99992b9999992b9999f.',
  '.f9999bb999999bb9999f.',
  '..f9999999999999999f..',
  '..f999bbb9999bbb999f..',
  '..fb9bbbbbbbbbbbb9bf..',
  '...fbbbb992299bbbbf...',
  '....fa9992222999af....',
  '.....ffaa9999aaff.....',
  '....fffdd9999ddfff....',
  '...fddeeddddddeeddf...',
  '...fdddddeeeedddddf...',
  '....ffffffffffffff....',
  '......................',
];

const UNCLE_MAP = {
  '.': 0,
  b: 11, // jet-black hair & mustache
  s: 12, // silver uncle temple streaks
  '9': 9, // warm Indian skin
  a: 10, // skin shadow
  '2': 2, // pure white eye sparkle / happy teeth
  d: 13, // crisp cream kasavu shirt
  e: 14, // 24K gold kasavu border
  f: 15, // espresso outline
};

export function generateLogoIndices() {
  const W = 256;
  const H = 256;
  const fg = new Uint8Array(W * H);

  const setPx = (arr, x, y, c) => {
    if (x >= 0 && x < W && y >= 0 && y < H) arr[y * W + x] = c;
  };

  // Draw Maamen Uncle pixel emblem centered at top (2x scale -> 44x40)
  const scale = 2;
  const uW = UNCLE_SPRITE[0].length * scale;
  const uX0 = Math.floor((W - uW) / 2) + 28; // slightly right of center like classic DS title logo!
  const uY0 = 12;
  for (let r = 0; r < UNCLE_SPRITE.length; r++) {
    for (let c = 0; c < UNCLE_SPRITE[r].length; c++) {
      const col = UNCLE_MAP[UNCLE_SPRITE[r][c]] || 0;
      if (!col) continue;
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          setPx(fg, uX0 + c * scale + sx, uY0 + r * scale + sy, col);
        }
      }
    }
  }

  function drawLine(text, yTop, scaleX, scaleY, spacing) {
    const charW = 7 * scaleX;
    const totalW = text.length * charW + (text.length - 1) * spacing;
    let xCursor = Math.floor((W - totalW) / 2);
    for (let i = 0; i < text.length; i++) {
      const glyph = FONT[text[i]];
      if (glyph) {
        const wave = (i % 2 === 0) ? 0 : 2;
        for (let r = 0; r < glyph.length; r++) {
          for (let c = 0; c < glyph[r].length; c++) {
            if (glyph[r][c] !== '1') continue;
            let color = 6;
            if (r <= 1) color = 5;
            else if (r >= 7) color = 7;
            for (let sy = 0; sy < scaleY; sy++) {
              for (let sx = 0; sx < scaleX; sx++) {
                setPx(fg, xCursor + c * scaleX + sx, yTop + wave + r * scaleY + sy, color);
              }
            }
          }
        }
      }
      xCursor += charW + spacing;
    }
  }

  // "COOKING" (7 chars) & "MAAMEN" (6 chars)
  drawLine('COOKING', 58, 3, 4, 5);
  drawLine('MAAMEN', 108, 4, 4, 5);

  // Build distance mask for multi-ring DS sticker border
  const dist = new Float32Array(W * H).fill(999);
  const fgPts = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (fg[y * W + x] !== 0) {
        dist[y * W + x] = 0;
        fgPts.push([x, y]);
      }
    }
  }

  const R = 13;
  for (const [fx, fy] of fgPts) {
    const yMin = Math.max(0, fy - R);
    const yMax = Math.min(H - 1, fy + R);
    const xMin = Math.max(0, fx - R);
    const xMax = Math.min(W - 1, fx + R);
    for (let y = yMin; y <= yMax; y++) {
      const dy = y - fy;
      for (let x = xMin; x <= xMax; x++) {
        const dx = x - fx;
        const d = Math.hypot(dx, dy);
        if (d < dist[y * W + x]) dist[y * W + x] = d;
      }
    }
  }

  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      if (fg[idx] !== 0) {
        out[idx] = fg[idx];
      } else {
        const d = dist[idx];
        if (d <= 1.6) out[idx] = 8;
        else if (d <= 5.2) out[idx] = 2;
        else if (d <= 8.5) out[idx] = 4;
        else if (d <= 10.6) out[idx] = 3;
        else if (d <= 12.2) out[idx] = 2;
        else if (d <= 13.0) out[idx] = 1;
      }
    }
  }

  return out;
}

export function buildDsLogoBuffers(indices, palBank = 4) {
  const W = 256;
  const tilesX = 32;
  const tilesY = 32;
  const tileBytes = Buffer.alloc(tilesX * tilesY * 32);
  const mapBytes = Buffer.alloc(tilesX * tilesY * 2);

  for (let ty = 0; ty < tilesY; ty++) {
    for (let tx = 0; tx < tilesX; tx++) {
      const tileId = ty * tilesX + tx;
      // Assign original logo palette bank (bank 4) so it NEVER collides with Main Menu gingham bank 0/1!
      mapBytes.writeUInt16LE(((palBank & 0xf) << 12) | (tileId & 0x3ff), tileId * 2);
      const tOff = tileId * 32;
      for (let py = 0; py < 8; py++) {
        for (let px = 0; px < 8; px += 2) {
          const p0 = indices[(ty * 8 + py) * W + (tx * 8 + px)] & 0xf;
          const p1 = indices[(ty * 8 + py) * W + (tx * 8 + px + 1)] & 0xf;
          tileBytes[tOff + py * 4 + (px >> 1)] = p0 | (p1 << 4);
        }
      }
    }
  }

  const palBytes = Buffer.alloc(32);
  for (let i = 0; i < 16; i++) {
    const [r, g, b] = LOGO_PALETTE[i];
    const bgr555 = ((r >> 3) & 0x1f) | (((g >> 3) & 0x1f) << 5) | (((b >> 3) & 0x1f) << 10);
    palBytes.writeUInt16LE(bgr555, i * 2);
  }

  return { tileBytes, palBytes, mapBytes };
}

if (process.argv[1] && process.argv[1].endsWith('generate-logo.mjs')) {
  const indices = generateLogoIndices();
  const W = 256, H = 192;
  const rgba = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const [r, g, b, a] = LOGO_PALETTE[indices[y * 256 + x]];
      const i = (y * W + x) * 4;
      rgba[i] = r; rgba[i + 1] = g; rgba[i + 2] = b; rgba[i + 3] = a;
    }
  }
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0); const t = Buffer.from(type, 'ascii'); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(Buffer.concat([t, data])), 0); return Buffer.concat([len, t, data, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) { raw[y * (1 + W * 4)] = 0; rgba.copy(raw, y * (1 + W * 4) + 1, y * W * 4, (y + 1) * W * 4); }
  const outPath = '../assets/logo/cooking_maamen_logo_native.png';
  fs.writeFileSync(outPath, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
  console.log('Preview written to', outPath);
}
