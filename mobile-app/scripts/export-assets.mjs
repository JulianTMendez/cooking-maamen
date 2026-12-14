import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { generateLogoIndices, LOGO_PALETTE } from './generate-logo.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');
const PROJECT_DIR = path.resolve(APP_DIR, '..');
const ROM_PATH = path.join(APP_DIR, 'public', 'rom', 'cooking_maamen.nds');
const OUT_DIR = path.join(PROJECT_DIR, 'assets');

// =========================================================================
// PURE-JS PNG WRITER & PIXEL HELPERS
// =========================================================================
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function writePng(filePath, w, h, rgba) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0;
    rgba.copy(raw, y * (1 + w * 4) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(filePath, png);
}

function scaleNearest(src, w, h, scale) {
  if (scale === 1) return { w, h, data: src };
  const dw = w * scale;
  const dh = h * scale;
  const out = Buffer.alloc(dw * dh * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      const r = src[si], g = src[si + 1], b = src[si + 2], a = src[si + 3];
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const di = ((y * scale + sy) * dw + (x * scale + sx)) * 4;
          out[di] = r; out[di + 1] = g; out[di + 2] = b; out[di + 3] = a;
        }
      }
    }
  }
  return { w: dw, h: dh, data: out };
}

function trimTransparent(rgba, w, h, pad = 2) {
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return null;
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(w - 1, maxX + pad);
  const y1 = Math.min(h - 1, maxY + pad);
  const nw = x1 - x0 + 1;
  const nh = y1 - y0 + 1;
  const out = Buffer.alloc(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    rgba.copy(out, y * nw * 4, ((y0 + y) * w + x0) * 4, ((y0 + y) * w + x0 + nw) * 4);
  }
  return { w: nw, h: nh, data: out };
}

function blitAlpha(dst, dw, dh, src, sw, sh, ox, oy) {
  for (let y = 0; y < sh; y++) {
    const dy = oy + y;
    if (dy < 0 || dy >= dh) continue;
    for (let x = 0; x < sw; x++) {
      const dx = ox + x;
      if (dx < 0 || dx >= dw) continue;
      const si = (y * sw + x) * 4;
      const sa = src[si + 3];
      if (sa === 0) continue;
      const di = (dy * dw + dx) * 4;
      dst[di] = src[si];
      dst[di + 1] = src[si + 1];
      dst[di + 2] = src[si + 2];
      dst[di + 3] = sa;
    }
  }
}

function makeContactSheet(sprites, cols, pad = 8, bgCol = [255, 248, 236, 255], cardCol = [255, 255, 255, 255], borderCol = [235, 210, 185, 255]) {
  if (!sprites.length) return null;
  const maxW = Math.max(...sprites.map((s) => s.w));
  const maxH = Math.max(...sprites.map((s) => s.h));
  const cellW = maxW + pad * 2;
  const cellH = maxH + pad * 2;
  const actualCols = Math.min(cols, sprites.length);
  const rows = Math.ceil(sprites.length / actualCols);
  const W = actualCols * cellW + pad;
  const H = rows * cellH + pad;
  const out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    out[i * 4] = bgCol[0];
    out[i * 4 + 1] = bgCol[1];
    out[i * 4 + 2] = bgCol[2];
    out[i * 4 + 3] = bgCol[3];
  }
  sprites.forEach((sp, idx) => {
    const col = idx % actualCols;
    const row = Math.floor(idx / actualCols);
    const cx = pad + col * cellW;
    const cy = pad + row * cellH;
    const cw = cellW - pad;
    const ch = cellH - pad;
    for (let y = cy; y < cy + ch; y++) {
      for (let x = cx; x < cx + cw; x++) {
        const isBorder = x === cx || x === cx + cw - 1 || y === cy || y === cy + ch - 1;
        const c = isBorder ? borderCol : cardCol;
        const di = (y * W + x) * 4;
        out[di] = c[0]; out[di + 1] = c[1]; out[di + 2] = c[2]; out[di + 3] = c[3];
      }
    }
    const ox = cx + Math.floor((cw - sp.w) / 2);
    const oy = cy + Math.floor((ch - sp.h) / 2);
    blitAlpha(out, W, H, sp.data, sp.w, sp.h, ox, oy);
  });
  return { w: W, h: H, data: out };
}

// =========================================================================
// NITROFS & DS GRAPHIC DECODERS (NCLR, NCGR, NCBR, NCER, NSCR)
// =========================================================================
const OAM_SIZES = [
  [[8, 8], [16, 16], [32, 32], [64, 64]],
  [[16, 8], [32, 8], [32, 16], [64, 32]],
  [[8, 16], [8, 32], [16, 32], [32, 64]],
];

function parseNitroFs(rom) {
  const fntOff = rom.readUInt32LE(0x40);
  const fatOff = rom.readUInt32LE(0x48);
  const map = new Map();
  function walk(dirId, prefix) {
    const idx = dirId & 0xfff;
    const subOff = rom.readUInt32LE(fntOff + idx * 8);
    let fid = rom.readUInt16LE(fntOff + idx * 8 + 4);
    let pos = fntOff + subOff;
    while (true) {
      const tag = rom[pos++];
      if (tag === 0) break;
      const isDir = (tag & 0x80) !== 0;
      const len = tag & 0x7f;
      const name = rom.subarray(pos, pos + len).toString('latin1');
      pos += len;
      if (isDir) {
        const subId = rom.readUInt16LE(pos);
        pos += 2;
        walk(subId, prefix + name + '/');
      } else {
        const start = rom.readUInt32LE(fatOff + fid * 8);
        const end = rom.readUInt32LE(fatOff + fid * 8 + 4);
        map.set(prefix + name, { id: fid, path: prefix + name, start, size: end - start });
        fid++;
      }
    }
  }
  walk(0xf000, '');
  return map;
}

function parseNclr(rom, off, size) {
  const pal = [];
  const dataOff = off + 40;
  const maxColors = Math.min(256, Math.floor((size - 40) / 2));
  for (let i = 0; i < 256; i++) {
    if (i < maxColors) {
      const c = rom.readUInt16LE(dataOff + i * 2);
      pal.push([
        ((c & 31) * 255 / 31) | 0,
        (((c >> 5) & 31) * 255 / 31) | 0,
        (((c >> 10) & 31) * 255 / 31) | 0,
        255,
      ]);
    } else {
      pal.push([0, 0, 0, 0]);
    }
  }
  return pal;
}

function renderCell(rom, charEntry, palEntry, ncerEntry, cellIdx) {
  const pal = parseNclr(rom, palEntry.start, palEntry.size);
  const fmt = rom.readUInt32LE(charEntry.start + 28); // 3=4bpp, 4=8bpp
  const flags = rom.readUInt32LE(charEntry.start + 36); // bit 0: 1=linear(NCBR), 0=tiled(NCGR)
  const dataSize = rom.readUInt32LE(charEntry.start + 40);
  const tileDataOff = charEntry.start + 48;
  const is8bpp = fmt === 4;
  const isLinear = (flags & 1) === 1;

  const kebc = ncerEntry.start + 16;
  const numBanks = rom.readUInt16LE(kebc + 8);
  const bankType = rom.readUInt16LE(kebc + 10);
  const bankEntrySize = bankType === 1 ? 16 : 8;
  const bankDataOff = kebc + 8 + rom.readUInt32LE(kebc + 12);
  const blockSize = rom.readUInt32LE(kebc + 16);

  if (cellIdx < 0 || cellIdx >= numBanks) return null;
  const entryOff = bankDataOff + cellIdx * bankEntrySize;
  const numOams = rom.readUInt16LE(entryOff);
  if (numOams === 0) return null;
  const oamOff = bankDataOff + numBanks * bankEntrySize + rom.readUInt32LE(entryOff + 4);

  const oams = [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let o = 0; o < numOams; o++) {
    const a0 = rom.readUInt16LE(oamOff + o * 6);
    const a1 = rom.readUInt16LE(oamOff + o * 6 + 2);
    const a2 = rom.readUInt16LE(oamOff + o * 6 + 4);
    const shape = (a0 >> 14) & 3;
    const sizeIdx = (a1 >> 14) & 3;
    if (shape >= 3) continue;
    const [ow, oh] = OAM_SIZES[shape][sizeIdx];
    let y = a0 & 0xff;
    if (y >= 128) y -= 256;
    let x = a1 & 0x1ff;
    if (x >= 256) x -= 512;
    const oam8bpp = ((a0 >> 13) & 1) === 1 || is8bpp;
    const fx = (a1 >> 12) & 1;
    const fy = (a1 >> 13) & 1;
    const tid = (a2 & 0x3ff) << blockSize;
    const pb = (a2 >> 12) & 0xf;
    oams.push({ x, y, ow, oh, fx, fy, tid, pb, oam8bpp });
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x + ow > maxX) maxX = x + ow;
    if (y + oh > maxY) maxY = y + oh;
  }
  if (!oams.length) return null;
  const W = maxX - minX;
  const H = maxY - minY;
  if (W <= 0 || H <= 0 || W > 512 || H > 512) return null;
  const rgba = Buffer.alloc(W * H * 4);

  for (let o = oams.length - 1; o >= 0; o--) {
    const { x, y, ow, oh, fx, fy, tid, pb, oam8bpp } = oams[o];
    const baseOff = tileDataOff + tid * 32;
    for (let py = 0; py < oh; py++) {
      for (let px = 0; px < ow; px++) {
        const sx = fx ? ow - 1 - px : px;
        const sy = fy ? oh - 1 - py : py;
        let idx = 0;
        if (oam8bpp) {
          let rel;
          if (isLinear) {
            rel = sy * ow + sx;
          } else {
            const tLocal = (sy >> 3) * (ow >> 3) + (sx >> 3);
            rel = tLocal * 64 + (sy & 7) * 8 + (sx & 7);
          }
          if (baseOff - tileDataOff + rel >= dataSize || baseOff + rel >= rom.length) continue;
          idx = rom[baseOff + rel];
        } else {
          let rel;
          if (isLinear) {
            rel = (sy * ow + sx) >> 1;
          } else {
            const tLocal = (sy >> 3) * (ow >> 3) + (sx >> 3);
            rel = tLocal * 32 + (sy & 7) * 4 + ((sx & 7) >> 1);
          }
          if (baseOff - tileDataOff + rel >= dataSize || baseOff + rel >= rom.length) continue;
          const byte = rom[baseOff + rel];
          idx = (sx & 1) ? (byte >> 4) : (byte & 0xf);
        }
        if (idx === 0) continue;
        const col = oam8bpp ? pal[idx] : pal[pb * 16 + idx];
        if (!col) continue;
        const dx = x - minX + px;
        const dy = y - minY + py;
        const di = (dy * W + dx) * 4;
        rgba[di] = col[0];
        rgba[di + 1] = col[1];
        rgba[di + 2] = col[2];
        rgba[di + 3] = 255;
      }
    }
  }
  return trimTransparent(rgba, W, H, 1);
}

function renderBg(rom, ncgrEntry, nclrEntry, nscrEntry, transparentZero = false) {
  const pal = parseNclr(rom, nclrEntry.start, nclrEntry.size);
  const fmt = rom.readUInt32LE(ncgrEntry.start + 28);
  const is8bpp = fmt === 4;
  const tileDataOff = ncgrEntry.start + 48;
  const dataSize = rom.readUInt32LE(ncgrEntry.start + 40);

  const nrcs = nscrEntry.start + 16;
  const wPx = rom.readUInt16LE(nrcs + 8);
  const hPx = rom.readUInt16LE(nrcs + 10);
  const mapOff = nscrEntry.start + 36;
  const W = Math.min(256, wPx || 256);
  const H = Math.min(192, hPx || 192);
  const tilesX = (wPx || 256) >> 3;
  const rgba = Buffer.alloc(W * H * 4);

  const bg0 = pal[0] || [0, 0, 0, 255];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ty = y >> 3, tx = x >> 3, py = y & 7, px = x & 7;
      const e = rom.readUInt16LE(mapOff + (ty * tilesX + tx) * 2);
      const tid = e & 0x3ff;
      const fx = (e >> 10) & 1;
      const fy = (e >> 11) & 1;
      const pb = (e >> 12) & 0xf;
      const sx = fx ? 7 - px : px;
      const sy = fy ? 7 - py : py;
      let idx = 0;
      if (is8bpp) {
        const rel = tid * 64 + sy * 8 + sx;
        if (rel < dataSize) idx = rom[tileDataOff + rel];
      } else {
        const rel = tid * 32 + sy * 4 + (sx >> 1);
        if (rel < dataSize) {
          const byte = rom[tileDataOff + rel];
          idx = (sx & 1) ? (byte >> 4) : (byte & 0xf);
        }
      }
      const di = (y * W + x) * 4;
      if (idx === 0) {
        if (!transparentZero) {
          rgba[di] = bg0[0]; rgba[di + 1] = bg0[1]; rgba[di + 2] = bg0[2]; rgba[di + 3] = 255;
        }
      } else {
        const col = is8bpp ? pal[idx] : pal[pb * 16 + idx];
        if (col) {
          rgba[di] = col[0]; rgba[di + 1] = col[1]; rgba[di + 2] = col[2]; rgba[di + 3] = 255;
        }
      }
    }
  }
  return { w: W, h: H, data: rgba };
}

// =========================================================================
// MAIN EXPORT PIPELINE
// =========================================================================
if (!fs.existsSync(ROM_PATH)) {
  throw new Error(`Patched ROM not found at ${ROM_PATH}`);
}

const rom = fs.readFileSync(ROM_PATH);
const fsMap = parseNitroFs(rom);

// Clean previous assets export to avoid stale files
fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

const manifest = {
  logo: [],
  character: [],
  customDishes: [],
  allDishesCount: 0,
  ui: [],
  utensils: [],
  minigames: [],
  backgrounds: [],
};

// -------------------------------------------------------------------------
// 1. LOGO & BRANDING
// -------------------------------------------------------------------------
{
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
  writePng(path.join(OUT_DIR, 'logo', 'cooking_maamen_logo_native.png'), W, H, rgba);
  const hd = scaleNearest(rgba, W, H, 4);
  writePng(path.join(OUT_DIR, 'logo', 'cooking_maamen_logo.png'), hd.w, hd.h, hd.data);
  manifest.logo.push({ file: 'logo/cooking_maamen_logo.png', title: 'Cooking Maamen Title Logo (4x HD)' });
  manifest.logo.push({ file: 'logo/cooking_maamen_logo_native.png', title: 'Cooking Maamen Title Logo (256x192 Native)' });

  // Standalone Uncle emblem cropped from top of logo (x 128..184, y 6..58)
  const ew = 60, eh = 56;
  const emb = Buffer.alloc(ew * eh * 4);
  for (let y = 0; y < eh; y++) {
    for (let x = 0; x < ew; x++) {
      const sx = 126 + x, sy = 4 + y;
      const si = (sy * W + sx) * 4;
      const di = (y * ew + x) * 4;
      emb[di] = rgba[si]; emb[di + 1] = rgba[si + 1]; emb[di + 2] = rgba[si + 2]; emb[di + 3] = rgba[si + 3];
    }
  }
  const trimmedEmb = trimTransparent(emb, ew, eh, 2);
  if (trimmedEmb) {
    const emb4x = scaleNearest(trimmedEmb.data, trimmedEmb.w, trimmedEmb.h, 6);
    writePng(path.join(OUT_DIR, 'logo', 'maamen_chef_emblem.png'), emb4x.w, emb4x.h, emb4x.data);
    manifest.logo.push({ file: 'logo/maamen_chef_emblem.png', title: 'Cooking Maamen Chef Emblem' });
  }
}

// -------------------------------------------------------------------------
// 2. COOKING MAAMEN CHARACTER SPRITES (Standing + Reactions + Blinking)
// -------------------------------------------------------------------------
{
  const charSheetItems = [];

  // Standing Uncle from cook_U_BG02 (cropped around character x=136..256, y=32..192, transparent BG!)
  const cookBg02 = renderBg(
    rom,
    fsMap.get('data/com/bg/cook_U_BG00.NCGR'),
    fsMap.get('data/com/bg/cook_U_BG00.NCLR'),
    fsMap.get('data/com/bg/cook_U_BG02.NSCR'),
    true
  );
  const cw = 120, ch = 160;
  const standingRaw = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const si = ((y + 32) * 256 + (x + 136)) * 4;
      const di = (y * cw + x) * 4;
      standingRaw[di] = cookBg02.data[si];
      standingRaw[di + 1] = cookBg02.data[si + 1];
      standingRaw[di + 2] = cookBg02.data[si + 2];
      standingRaw[di + 3] = cookBg02.data[si + 3];
    }
  }
  const standingTrim = trimTransparent(standingRaw, cw, ch, 2);
  if (standingTrim) {
    const s2 = scaleNearest(standingTrim.data, standingTrim.w, standingTrim.h, 3);
    writePng(path.join(OUT_DIR, 'character', 'maamen_standing.png'), s2.w, s2.h, s2.data);
    charSheetItems.push(scaleNearest(standingTrim.data, standingTrim.w, standingTrim.h, 2));
    manifest.character.push({ file: 'character/maamen_standing.png', title: 'Cooking Maamen — Standing Kitchen Pose' });
  }

  // Full top-screen kitchen composite (BG00 gingham + BG02 Maamen)
  const kitchenBg = renderBg(
    rom,
    fsMap.get('data/com/bg/cook_U_BG00.NCGR'),
    fsMap.get('data/com/bg/cook_U_BG00.NCLR'),
    fsMap.get('data/com/bg/cook_U_BG00.NSCR'),
    false
  );
  blitAlpha(kitchenBg.data, 256, 192, cookBg02.data, 256, 192, 0, 0);
  const k2 = scaleNearest(kitchenBg.data, 256, 192, 2);
  writePng(path.join(OUT_DIR, 'character', 'maamen_kitchen_scene.png'), k2.w, k2.h, k2.data);
  manifest.character.push({ file: 'character/maamen_kitchen_scene.png', title: 'Cooking Maamen — Kitchen Top Screen' });

  // Reaction poses: info_U01_oj01 (happy), info_U01_oj02 (celebrate), info_U01_oj03 (expressions/fiery)
  const reactionGroups = [
    { prefix: 'maamen_happy', label: 'Happy Reaction', base: 'data/is/menu/obj/info_U01_oj01' },
    { prefix: 'maamen_celebrate', label: 'Celebration Reaction', base: 'data/is/menu/obj/info_U01_oj02' },
    { prefix: 'maamen_expression', label: 'Expression Pose', base: 'data/is/menu/obj/info_U01_oj03' },
  ];
  for (const grp of reactionGroups) {
    const ncgr = fsMap.get(grp.base + '.NCGR');
    const nclr = fsMap.get(grp.base + '.NCLR');
    const ncer = fsMap.get(grp.base + '.NCER');
    if (!ncgr || !nclr || !ncer) continue;
    const numBanks = rom.readUInt16LE(ncer.start + 24);
    for (let b = 0; b < numBanks; b++) {
      const cell = renderCell(rom, ncgr, nclr, ncer, b);
      if (!cell || (cell.w < 16 && cell.h < 16)) continue;
      const sc = scaleNearest(cell.data, cell.w, cell.h, 3);
      const fname = `${grp.prefix}_${String(b + 1).padStart(2, '0')}.png`;
      writePng(path.join(OUT_DIR, 'character', fname), sc.w, sc.h, sc.data);
      manifest.character.push({ file: `character/${fname}`, title: `${grp.label} #${b + 1}` });
      if (cell.w >= 48 && cell.h >= 48) {
        charSheetItems.push(scaleNearest(cell.data, cell.w, cell.h, 2));
      }
    }
  }

  // Blinking eyes overlays (info_U_eye)
  const eyeNcgr = fsMap.get('data/is/menu/obj/info_U_eye.NCGR');
  const eyeNclr = fsMap.get('data/is/menu/obj/info_U_eye.NCLR');
  const eyeNcer = fsMap.get('data/is/menu/obj/info_U_eye.NCER');
  if (eyeNcgr && eyeNclr && eyeNcer) {
    for (let b = 0; b < 3; b++) {
      const cell = renderCell(rom, eyeNcgr, eyeNclr, eyeNcer, b);
      if (!cell) continue;
      const sc = scaleNearest(cell.data, cell.w, cell.h, 4);
      const fname = `maamen_blink_${String(b + 1).padStart(2, '0')}.png`;
      writePng(path.join(OUT_DIR, 'character', fname), sc.w, sc.h, sc.data);
      manifest.character.push({ file: `character/${fname}`, title: `Blinking Eyes Frame #${b + 1}` });
    }
  }

  // Master Character Contact Sheet
  const sheet = makeContactSheet(charSheetItems, 4, 10, [255, 240, 230, 255], [255, 252, 248, 255], [235, 190, 165, 255]);
  if (sheet) {
    writePng(path.join(OUT_DIR, 'character', 'maamen_character_sheet.png'), sheet.w, sheet.h, sheet.data);
  }
}

// -------------------------------------------------------------------------
// 3. INDIAN / KERALA DISH SPRITES + ALL MENU DISH ICONS
// -------------------------------------------------------------------------
{
  const OJ_BASES = [
    'data/is/menu/obj/info_D03_oj01',
    'data/is/menu/obj/info_D03_oj02',
    'data/is/menu/obj/info_D03_oj03',
    'data/is/menu/obj/info_D03_oj04',
    'data/is/menu/obj/info_D03_oj05',
  ];

  // Exact custom Indian/Kerala dishes we drew & patched into the game
  const CUSTOM_DISHES = [
    { sheet: 2, bank: 11, slug: 'kerala_beef_roast', title: 'Kerala Beef Roast (Ularthiyathu)' },
    { sheet: 0, bank: 0,  slug: 'kerala_matta_rice', title: 'Kerala Red Matta Rice' },
    { sheet: 2, bank: 5,  slug: 'chicken_65', title: 'Crispy Chicken 65' },
    { sheet: 0, bank: 4,  slug: 'kerala_sambar', title: 'Kerala Sambar' },
    { sheet: 3, bank: 11, slug: 'seafood_bonda', title: 'Golden Seafood Bonda' },
    { sheet: 0, bank: 13, slug: 'pork_cutlet', title: 'Kerala Pork Cutlet' },
    { sheet: 1, bank: 0,  slug: 'beef_cutlet', title: 'Spiced Beef Cutlet' },
    { sheet: 3, bank: 10, slug: 'veg_uttapam', title: 'South Indian Veg Uttapam' },
    { sheet: 3, bank: 5,  slug: 'masala_noodles', title: 'Desi Masala Noodles' },
    { sheet: 3, bank: 12, slug: 'masala_maggi', title: 'Masala Maggi' },
    { sheet: 3, bank: 1,  slug: 'aloo_chaat', title: 'Aloo Chaat' },
    { sheet: 4, bank: 13, slug: 'kozhukatta', title: 'Steamed Kozhukatta' },
    { sheet: 4, bank: 11, slug: 'ayala_fish_fry', title: 'Kerala Ayala Fish Fry' },
    { sheet: 0, bank: 9,  slug: 'chicken_biryani', title: 'Chicken Biryani' },
    { sheet: 0, bank: 8,  slug: 'prawn_biryani', title: 'Prawn Fried Rice / Biryani' },
    { sheet: 4, bank: 0,  slug: 'bombay_toast', title: 'Bombay Masala Toast' },
    { sheet: 4, bank: 2,  slug: 'tandoori_pizza', title: 'Tandoori Paneer Pizza' },
    { sheet: 0, bank: 1,  slug: 'kerala_appam', title: 'Kerala Appam & Curry' },
  ];

  function extractFood32(sheetIdx, bankIdx) {
    const base = OJ_BASES[sheetIdx];
    const ncbr = fsMap.get(base + '.NCBR');
    const nclr = fsMap.get(base + '.NCLR');
    const ncer = fsMap.get(base + '.NCER');
    const kebc = ncer.start + 16;
    const numBanks = rom.readUInt16LE(kebc + 8);
    const bankType = rom.readUInt16LE(kebc + 10);
    const entrySize = bankType === 1 ? 16 : 8;
    const bankDataOff = kebc + 8 + rom.readUInt32LE(kebc + 12);
    const blockSize = rom.readUInt32LE(kebc + 16);
    if (bankIdx >= numBanks) return null;
    const entryOff = bankDataOff + bankIdx * entrySize;
    const numOams = rom.readUInt16LE(entryOff);
    if (numOams === 0) return null;
    const oamOff = bankDataOff + numBanks * entrySize + rom.readUInt32LE(entryOff + 4);
    const a2 = rom.readUInt16LE(oamOff + 4);
    const tid = (a2 & 0x3ff) << blockSize;
    const pb = (a2 >> 12) & 0xf;
    const palOff = nclr.start + 40 + pb * 32;
    const baseOff = ncbr.start + 48 + tid * 32;
    const rgba = Buffer.alloc(32 * 32 * 4);
    let nonEmpty = 0;
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const byte = rom[baseOff + ((y * 32 + x) >> 1)];
        const nib = (x & 1) ? (byte >> 4) : (byte & 0xf);
        if (nib === 0) continue;
        nonEmpty++;
        const c = rom.readUInt16LE(palOff + nib * 2);
        const di = (y * 32 + x) * 4;
        rgba[di] = ((c & 31) * 255 / 31) | 0;
        rgba[di + 1] = (((c >> 5) & 31) * 255 / 31) | 0;
        rgba[di + 2] = (((c >> 10) & 31) * 255 / 31) | 0;
        rgba[di + 3] = 255;
      }
    }
    return nonEmpty > 12 ? { w: 32, h: 32, data: rgba } : null;
  }

  const customSheetCells = [];
  for (const d of CUSTOM_DISHES) {
    const raw = extractFood32(d.sheet, d.bank);
    if (!raw) continue;
    writePng(path.join(OUT_DIR, 'dishes', 'custom', 'native_32x32', `${d.slug}.png`), 32, 32, raw.data);
    const hd = scaleNearest(raw.data, 32, 32, 4);
    writePng(path.join(OUT_DIR, 'dishes', 'custom', `${d.slug}.png`), hd.w, hd.h, hd.data);
    customSheetCells.push(hd);
    manifest.customDishes.push({ file: `dishes/custom/${d.slug}.png`, title: d.title });
  }

  const customSheet = makeContactSheet(customSheetCells, 6, 12, [255, 245, 224, 255], [255, 253, 245, 255], [230, 195, 145, 255]);
  if (customSheet) {
    writePng(path.join(OUT_DIR, 'dishes', 'indian_dishes_sheet.png'), customSheet.w, customSheet.h, customSheet.data);
  }

  // Export ALL 80 menu dish icons across OJ1..OJ5
  const allDishCells = [];
  let dishNum = 1;
  for (let s = 0; s < OJ_BASES.length; s++) {
    for (let b = 0; b < 16; b++) {
      const raw = extractFood32(s, b);
      if (!raw) continue;
      const sc = scaleNearest(raw.data, 32, 32, 3);
      writePng(path.join(OUT_DIR, 'dishes', 'all_menu_icons', `dish_${String(dishNum).padStart(2, '0')}.png`), sc.w, sc.h, sc.data);
      allDishCells.push(scaleNearest(raw.data, 32, 32, 2));
      dishNum++;
    }
  }
  manifest.allDishesCount = allDishCells.length;
  const allSheet = makeContactSheet(allDishCells, 10, 6, [255, 248, 236, 255], [255, 255, 255, 255], [232, 212, 188, 255]);
  if (allSheet) {
    writePng(path.join(OUT_DIR, 'dishes', 'all_menu_dishes_sheet.png'), allSheet.w, allSheet.h, allSheet.data);
  }
}

// -------------------------------------------------------------------------
// 4. UI BUTTONS, MEDALS & KITCHEN HUD SPRITES
// -------------------------------------------------------------------------
{
  const uiGroups = [
    { name: 'main_menu_buttons', label: 'Main Menu Buttons & Icons', base: 'data/is/title/obj/top_D00_oj000', skipCells: new Set([7, 11]) },
    { name: 'title_ui', label: 'Title Screen UI Elements', base: 'data/is/title/obj/top_D01_oj000', skipCells: new Set([1]) },
    { name: 'kitchen_hud', label: 'Kitchen HUD, Medals & Timers', base: 'data/com/obj/cook_U_oj00', skipCells: new Set([56, 57, 58]) },
    { name: 'menu_navigation', label: 'Recipe Menu Navigation UI', base: 'data/is/menu/obj/info_D00_oj000', skipCells: new Set() },
  ];
  for (const grp of uiGroups) {
    const ch = fsMap.get(grp.base + '.NCBR') || fsMap.get(grp.base + '.NCGR');
    const pal = fsMap.get(grp.base + '.NCLR');
    const ncer = fsMap.get(grp.base + '.NCER');
    if (!ch || !pal || !ncer) continue;
    const numBanks = rom.readUInt16LE(ncer.start + 24);
    const cells = [];
    for (let b = 0; b < numBanks; b++) {
      if (grp.skipCells.has(b)) continue;
      const cell = renderCell(rom, ch, pal, ncer, b);
      if (!cell || (cell.w < 6 && cell.h < 6)) continue;
      const sc = scaleNearest(cell.data, cell.w, cell.h, 2);
      cells.push(sc);
      if (grp.name === 'main_menu_buttons') {
        writePng(path.join(OUT_DIR, 'ui', 'main_menu_buttons', `button_${String(b + 1).padStart(2, '0')}.png`), sc.w, sc.h, sc.data);
      }
    }
    const sheet = makeContactSheet(cells, 6, 8);
    if (sheet) {
      const fname = `${grp.name}_sheet.png`;
      writePng(path.join(OUT_DIR, 'ui', fname), sheet.w, sheet.h, sheet.data);
      manifest.ui.push({ file: `ui/${fname}`, title: `${grp.label} (${cells.length} sprites)` });
    }
  }
}

// -------------------------------------------------------------------------
// 5. KITCHEN UTENSILS & COOKING TOOLS (Knives, Pans, Pots, Bowls, Flames)
// -------------------------------------------------------------------------
{
  const utensilEntries = [
    { name: 'knives_and_cutters', label: 'Knives, Choppers & Peeling Tools', base: 'data/com/obj/MG_a_ksp00' },
    { name: 'pans_and_spoons', label: 'Frying Pans, Spatulas & Spoons', base: 'data/com/obj/MG_a_ksp01' },
    { name: 'pots_and_ladles', label: 'Cooking Pots, Lids & Ladles', base: 'data/com/obj/MG_a_ksp02' },
    { name: 'whisks_and_tools', label: 'Whisks, Graters & Prep Utensils', base: 'data/com/obj/MG_a_ksp03' },
    { name: 'stove_and_flames', label: 'Gas Burners, Flames & Steam', base: 'data/com/obj/MG_b_ksp00' },
    { name: 'heat_controls', label: 'Stove Dials & Sizzle Effects', base: 'data/com/obj/MG_b_ksp01' },
    { name: 'boiling_effects', label: 'Boiling Bubbles & Cooking FX', base: 'data/com/obj/MG_b_ksp02' },
    { name: 'serving_tools', label: 'Plating & Serving Utensils', base: 'data/com/obj/MG_c_ksp00' },
  ];
  const allUtensilsPreview = [];
  for (const u of utensilEntries) {
    const ch = fsMap.get(u.base + '.NCBR') || fsMap.get(u.base + '.NCGR');
    const pal = fsMap.get(u.base + '.NCLR');
    const ncer = fsMap.get(u.base + '.NCER');
    if (!ch || !pal || !ncer) continue;
    const numBanks = rom.readUInt16LE(ncer.start + 24);
    const cells = [];
    for (let b = 0; b < numBanks; b++) {
      const cell = renderCell(rom, ch, pal, ncer, b);
      if (!cell || (cell.w < 8 && cell.h < 8)) continue;
      const sc = scaleNearest(cell.data, cell.w, cell.h, 2);
      cells.push(sc);
      if (allUtensilsPreview.length < 36 && b < 5) allUtensilsPreview.push(sc);
    }
    const sheet = makeContactSheet(cells, 6, 8);
    if (sheet) {
      const fname = `${u.name}_sheet.png`;
      writePng(path.join(OUT_DIR, 'kitchen_utensils', fname), sheet.w, sheet.h, sheet.data);
      manifest.utensils.push({ file: `kitchen_utensils/${fname}`, title: `${u.label} (${cells.length} sprites)` });
    }
  }
  const masterUtensils = makeContactSheet(allUtensilsPreview, 6, 8);
  if (masterUtensils) {
    writePng(path.join(OUT_DIR, 'kitchen_utensils', 'utensils_overview_sheet.png'), masterUtensils.w, masterUtensils.h, masterUtensils.data);
  }
}

// -------------------------------------------------------------------------
// 6. ALL IN-GAME MINIGAME & INGREDIENT SPRITE SHEETS
// -------------------------------------------------------------------------
{
  // Discover every complete (NCBR/NCGR + NCLR + NCER) sprite bundle in game/tonaki/yama/food
  const mgDirs = ['data/is/game/obj/', 'data/tonaki/obj/', 'data/yama/obj/', 'data/yama/sp/'];
  const bundles = new Map();
  for (const [p, entry] of fsMap.entries()) {
    if (!mgDirs.some((d) => p.startsWith(d))) continue;
    const m = p.match(/^(.+)\.(NCBR|NCGR|NCLR|NCER)$/i);
    if (!m) continue;
    const base = m[1];
    const ext = m[2].toUpperCase();
    if (!bundles.has(base)) bundles.set(base, {});
    bundles.get(base)[ext] = entry;
  }

  // Group sprite sheets by minigame prefix (e.g., MG001, MG002, ...) so judges get 1 clean sheet per minigame!
  const byMg = new Map();
  for (const [base, b] of bundles.entries()) {
    const ch = b.NCBR || b.NCGR;
    if (!ch || !b.NCLR || !b.NCER) continue;
    // Skip any unpatched top-screen character files in minigames (like MG039_up00 / MG012_up00)
    const fileName = path.basename(base);
    if (/_up\d+/i.test(fileName)) continue;
    const mgMatch = fileName.match(/^(MG\d+)/i);
    const groupKey = mgMatch ? mgMatch[1].toUpperCase() : fileName;
    if (!byMg.has(groupKey)) byMg.set(groupKey, []);
    byMg.get(groupKey).push({ base, fileName, ch, pal: b.NCLR, ncer: b.NCER });
  }

  const sortedKeys = [...byMg.keys()].sort();
  let totalMinigameSprites = 0;
  for (const key of sortedKeys) {
    const items = byMg.get(key);
    const cells = [];
    for (const item of items) {
      const numBanks = rom.readUInt16LE(item.ncer.start + 24);
      for (let c = 0; c < numBanks; c++) {
        const cell = renderCell(rom, item.ch, item.pal, item.ncer, c);
        if (!cell || (cell.w < 8 && cell.h < 8)) continue;
        cells.push(scaleNearest(cell.data, cell.w, cell.h, 2));
        if (cells.length >= 48) break; // keep each sheet compact and readable
      }
      if (cells.length >= 48) break;
    }
    if (!cells.length) continue;
    totalMinigameSprites += cells.length;
    const sheet = makeContactSheet(cells, 8, 6);
    if (sheet) {
      const fname = `${key.toLowerCase()}_sprites.png`;
      writePng(path.join(OUT_DIR, 'minigames', fname), sheet.w, sheet.h, sheet.data);
      manifest.minigames.push({ file: `minigames/${fname}`, title: `${key} — Cooking & Ingredient Sprites (${cells.length})` });
    }
  }
  console.log(`Exported ${manifest.minigames.length} minigame sprite sheets (${totalMinigameSprites} sprites)`);
}

// -------------------------------------------------------------------------
// 7. KITCHEN, MENU & COOKING STATION BACKGROUNDS (properly layered)
// -------------------------------------------------------------------------
{
  const compositeLayers = (layers) => {
    let base = null;
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      if (l.customRgba) {
        if (!base) base = { w: l.w, h: l.h, data: Buffer.from(l.customRgba) };
        else blitAlpha(base.data, base.w, base.h, l.customRgba, l.w, l.h, 0, 0);
        continue;
      }
      const g = fsMap.get(l.ncgr);
      const p = fsMap.get(l.nclr);
      const s = fsMap.get(l.nscr);
      if (!g || !p || !s) continue;
      const img = renderBg(rom, g, p, s, i > 0 || l.transparentZero);
      if (!base) base = img;
      else blitAlpha(base.data, base.w, base.h, img.data, img.w, img.h, 0, 0);
    }
    return base;
  };

  // Pre-build logo RGBA for title screen composite
  const logoIdx = generateLogoIndices();
  const logoRgba = Buffer.alloc(256 * 192 * 4);
  for (let y = 0; y < 192; y++) {
    for (let x = 0; x < 256; x++) {
      const [r, g, b, a] = LOGO_PALETTE[logoIdx[y * 256 + x]];
      const i = (y * 256 + x) * 4;
      logoRgba[i] = r; logoRgba[i + 1] = g; logoRgba[i + 2] = b; logoRgba[i + 3] = a;
    }
  }

  const BG_SPECS = [
    {
      slug: 'title_screen_scene',
      title: 'Title Screen — Cabinets & Cooking Maamen Logo',
      layers: [
        { ncgr: 'data/is/title/bg/top_U01_bg01.NCGR', nclr: 'data/is/title/bg/top_U01_bg01.NCLR', nscr: 'data/is/title/bg/top_U01_bg01.NSCR' },
        { customRgba: logoRgba, w: 256, h: 192 },
      ],
    },
    {
      slug: 'title_stove_counter',
      title: 'Title Screen — Kitchen Stove Counter',
      layers: [
        { ncgr: 'data/is/title/bg/top_D01_bg02.NCGR', nclr: 'data/is/title/bg/top_D01_bg02.NCLR', nscr: 'data/is/title/bg/top_D01_bg02.NSCR' },
        { ncgr: 'data/is/title/bg/top_D01_bg01.NCGR', nclr: 'data/is/title/bg/top_D01_bg01.NCLR', nscr: 'data/is/title/bg/top_D01_bg01.NSCR' },
        { ncgr: 'data/is/title/bg/top_D01_bg00.NCGR', nclr: 'data/is/title/bg/top_D01_bg00.NCLR', nscr: 'data/is/title/bg/top_D01_bg00.NSCR' },
      ],
    },
    {
      slug: 'kitchen_gingham',
      title: 'Kitchen Top-Screen Gingham Backdrop',
      layers: [
        { ncgr: 'data/com/bg/cook_U_BG00.NCGR', nclr: 'data/com/bg/cook_U_BG00.NCLR', nscr: 'data/com/bg/cook_U_BG00.NSCR' },
      ],
    },
    {
      slug: 'recipe_shelf',
      title: 'Recipe Selection Shelf Background',
      layers: [
        { ncgr: 'data/is/menu/bg/info_D03_bg00.NCGR', nclr: 'data/is/menu/bg/info_D03_bg00.NCLR', nscr: 'data/is/menu/bg/info_D03_bg00.NSCR' },
        { ncgr: 'data/is/menu/bg/info_D03_bg01.NCGR', nclr: 'data/is/menu/bg/info_D03_bg01.NCLR', nscr: 'data/is/menu/bg/info_D03_bg01.NSCR' },
      ],
    },
    {
      slug: 'cutting_board_station',
      title: 'Chopping & Cutting Board Station',
      layers: [
        { ncgr: 'data/com/bg/MG_bg00_a00.NCGR', nclr: 'data/com/bg/MG_bg00_a00.NCLR', nscr: 'data/com/bg/MG_bg00_a00.NSCR' },
        { ncgr: 'data/com/bg/MG_bg01_a00b.NCGR', nclr: 'data/com/bg/MG_bg01_a00b.NCLR', nscr: 'data/com/bg/MG_bg01_a00b.NSCR' },
      ],
    },
    {
      slug: 'gas_stove_station',
      title: 'Gas Stove Burner Cooking Station',
      layers: [
        { ncgr: 'data/com/bg/MG_bg00_a00.NCGR', nclr: 'data/com/bg/MG_bg00_a00.NCLR', nscr: 'data/com/bg/MG_bg00_a00.NSCR' },
        { ncgr: 'data/com/bg/MG_bg02_a00.NCGR', nclr: 'data/com/bg/MG_bg02_a00.NCLR', nscr: 'data/com/bg/MG_bg02_a00.NSCR' },
      ],
    },
    {
      slug: 'frying_counter_station',
      title: 'Pan-Frying & Saute Station',
      layers: [
        { ncgr: 'data/com/bg/MG_bg00_a00.NCGR', nclr: 'data/com/bg/MG_bg00_a00.NCLR', nscr: 'data/com/bg/MG_bg00_a00.NSCR' },
        { ncgr: 'data/com/bg/MG_bg02_b00a.NCGR', nclr: 'data/com/bg/MG_bg02_b00a.NCLR', nscr: 'data/com/bg/MG_bg02_b00a.NSCR' },
      ],
    },
    {
      slug: 'mixing_counter_station',
      title: 'Mixing & Plating Kitchen Counter',
      layers: [
        { ncgr: 'data/com/bg/MG_bg03_a00a.NCGR', nclr: 'data/com/bg/MG_bg03_a00a.NCLR', nscr: 'data/com/bg/MG_bg03_a00a.NSCR' },
      ],
    },
  ];
  for (const bg of BG_SPECS) {
    const img = compositeLayers(bg.layers);
    if (!img) continue;
    const sc = scaleNearest(img.data, img.w, img.h, 2);
    const fname = `${bg.slug}.png`;
    writePng(path.join(OUT_DIR, 'backgrounds', fname), sc.w, sc.h, sc.data);
    manifest.backgrounds.push({ file: `backgrounds/${fname}`, title: bg.title });
  }
}

// -------------------------------------------------------------------------
// 8. INTERACTIVE JUDGE SHOWCASE GALLERY (assets/SHOWCASE.html)
// -------------------------------------------------------------------------
function renderSection(id, heading, subtitle, items, extraClass = '') {
  const cards = items
    .map(
      (it) => `
      <figure class="card ${extraClass}">
        <div class="thumb"><img src="./${it.file}" alt="${it.title}" loading="lazy" /></div>
        <figcaption>${it.title}</figcaption>
      </figure>`
    )
    .join('\n');
  return `
    <section id="${id}" class="section">
      <div class="section-head">
        <h2>${heading}</h2>
        <p>${subtitle}</p>
      </div>
      <div class="grid ${extraClass}">${cards}</div>
    </section>`;
}

const showcaseHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Cooking Maamen — Official Game Sprite & Asset Showcase</title>
  <style>
    :root {
      --bg: #fff8ef;
      --surface: #ffffff;
      --ink: #2b1a14;
      --muted: #7a5b4b;
      --accent: #d93829;
      --gold: #e6a817;
      --leaf: #2a8a44;
      --border: #ecd9c4;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      background: var(--bg);
      color: var(--ink);
      line-height: 1.5;
    }
    header {
      background: linear-gradient(135deg, #fff1d6 0%, #ffe1c6 100%);
      border-bottom: 3px solid var(--gold);
      padding: 28px 24px;
      text-align: center;
    }
    header img.hero-logo {
      max-width: 360px;
      width: 100%;
      image-rendering: pixelated;
      filter: drop-shadow(0 6px 14px rgba(120, 40, 10, 0.16));
    }
    header h1 {
      margin: 12px 0 6px;
      font-size: 2rem;
      color: var(--accent);
    }
    header p {
      margin: 0 auto 16px;
      max-width: 720px;
      color: var(--muted);
    }
    nav {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
      margin-top: 12px;
    }
    nav a {
      text-decoration: none;
      background: var(--surface);
      color: var(--ink);
      border: 1px solid var(--border);
      padding: 6px 14px;
      border-radius: 999px;
      font-weight: 600;
      font-size: 0.9rem;
    }
    nav a:hover {
      background: var(--accent);
      color: #fff;
      border-color: var(--accent);
    }
    main {
      max-width: 1320px;
      margin: 0 auto;
      padding: 28px 20px 64px;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 14px;
      margin-bottom: 32px;
    }
    .stat {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 16px;
      text-align: center;
    }
    .stat strong {
      display: block;
      font-size: 1.8rem;
      color: var(--accent);
    }
    .stat span {
      font-size: 0.88rem;
      color: var(--muted);
    }
    .section {
      margin-bottom: 44px;
    }
    .section-head h2 {
      margin: 0 0 4px;
      font-size: 1.5rem;
      border-left: 5px solid var(--leaf);
      padding-left: 12px;
    }
    .section-head p {
      margin: 0 0 18px 17px;
      color: var(--muted);
      font-size: 0.95rem;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 16px;
    }
    .grid.dishes {
      grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
    }
    .grid.wide {
      grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
    }
    .card {
      margin: 0;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      box-shadow: 0 2px 8px rgba(80, 40, 10, 0.05);
    }
    .thumb {
      background: repeating-conic-gradient(#faf3ea 0% 25%, #ffffff 0% 50%) 50% / 16px 16px;
      padding: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 150px;
      flex: 1;
    }
    .thumb img {
      max-width: 100%;
      max-height: 280px;
      image-rendering: pixelated;
      object-fit: contain;
    }
    figcaption {
      padding: 10px 12px;
      font-size: 0.86rem;
      font-weight: 600;
      text-align: center;
      border-top: 1px solid var(--border);
      background: #fffdf9;
    }
    .featured-banner {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px;
      margin-bottom: 18px;
      text-align: center;
    }
    .featured-banner img {
      max-width: 100%;
      image-rendering: pixelated;
      border-radius: 8px;
    }
    footer {
      text-align: center;
      padding: 24px;
      color: var(--muted);
      border-top: 1px solid var(--border);
      font-size: 0.88rem;
    }
  </style>
</head>
<body>
  <header>
    <img class="hero-logo" src="./logo/cooking_maamen_logo.png" alt="Cooking Maamen Logo" />
    <h1>Cooking Maamen — Game Sprite &amp; Asset Showcase</h1>
    <p>Complete pixel-art asset library extracted directly from the Cooking Maamen game build: custom title logo, Indian Uncle character sprites, Kerala &amp; Indian dishes, kitchen utensils, UI elements, minigame sprites, and kitchen backgrounds.</p>
    <nav>
      <a href="#logo">Logo &amp; Emblem</a>
      <a href="#character">Cooking Maamen Character</a>
      <a href="#dishes">Custom Kerala &amp; Indian Dishes</a>
      <a href="#ui">UI &amp; Kitchen HUD</a>
      <a href="#utensils">Kitchen Utensils</a>
      <a href="#backgrounds">Backgrounds</a>
      <a href="#minigames">Minigame &amp; Ingredient Sheets</a>
    </nav>
  </header>
  <main>
    <div class="stats">
      <div class="stat"><strong>${manifest.character.length}</strong><span>Character Poses &amp; Expressions</span></div>
      <div class="stat"><strong>${manifest.customDishes.length}</strong><span>Custom Indian / Kerala Dish Icons</span></div>
      <div class="stat"><strong>${manifest.allDishesCount}</strong><span>Total In-Game Menu Dish Icons</span></div>
      <div class="stat"><strong>${manifest.utensils.length}</strong><span>Kitchen Utensil Sprite Sheets</span></div>
      <div class="stat"><strong>${manifest.minigames.length}</strong><span>Minigame &amp; Ingredient Sheets</span></div>
      <div class="stat"><strong>${manifest.backgrounds.length}</strong><span>Kitchen &amp; Station Backgrounds</span></div>
    </div>

    ${renderSection('logo', 'Logo & Branding', 'Hand-crafted 16-color 4bpp pixel-art logo with Cooking Maamen chef badge.', manifest.logo)}

    <section id="character" class="section">
      <div class="section-head">
        <h2>Cooking Maamen — Character Sprites</h2>
        <p>Indian Uncle ("Maamen") in a sky-blue cotton shirt and Kerala Kasavu gold-bordered shawl, with standing, happy, cheering, fiery, and blinking animation sprites.</p>
      </div>
      <div class="featured-banner">
        <img src="./character/maamen_character_sheet.png" alt="Cooking Maamen Character Sprite Sheet" />
      </div>
      <div class="grid">
        ${manifest.character
          .map(
            (it) => `<figure class="card"><div class="thumb"><img src="./${it.file}" alt="${it.title}" loading="lazy" /></div><figcaption>${it.title}</figcaption></figure>`
          )
          .join('\n')}
      </div>
    </section>

    <section id="dishes" class="section">
      <div class="section-head">
        <h2>Custom Kerala &amp; Indian Dishes</h2>
        <p>Custom 32x32 4bpp pixel-art Indian &amp; Kerala dishes served on banana leaves, brass bowls, and stainless-steel katoris, plus the full ${manifest.allDishesCount}-dish recipe icon atlas.</p>
      </div>
      <div class="featured-banner">
        <img src="./dishes/indian_dishes_sheet.png" alt="Custom Indian and Kerala Dishes Sheet" />
      </div>
      <div class="grid dishes">
        ${manifest.customDishes
          .map(
            (it) => `<figure class="card"><div class="thumb"><img src="./${it.file}" alt="${it.title}" loading="lazy" /></div><figcaption>${it.title}</figcaption></figure>`
          )
          .join('\n')}
      </div>
      <div class="featured-banner" style="margin-top:20px;">
        <p style="margin:0 0 10px;font-weight:600;color:#7a5b4b;">Complete In-Game Menu Dish Atlas (${manifest.allDishesCount} icons)</p>
        <img src="./dishes/all_menu_dishes_sheet.png" alt="All Menu Dish Icons" />
      </div>
    </section>

    ${renderSection('ui', 'UI Buttons, Medals & Kitchen HUD', 'Main menu buttons, score medals, timers, and kitchen HUD overlays.', manifest.ui, 'wide')}
    ${renderSection('utensils', 'Kitchen Utensils & Cooking Tools', 'Knives, pans, pots, ladles, whisks, burners, flames, and cooking effects.', manifest.utensils, 'wide')}
    ${renderSection('backgrounds', 'Kitchen & Station Backgrounds', 'Title backdrop, gingham kitchen screens, recipe shelf, cutting board, stove, and frying stations.', manifest.backgrounds, 'wide')}
    ${renderSection('minigames', 'Minigame & Ingredient Sprite Sheets', 'All cooking minigame ingredients, chopping/stirring/frying animations, and interactive objects.', manifest.minigames, 'wide')}
  </main>
  <footer>
    Cooking Maamen — Hackathon Asset Portfolio &bull; All sprites rendered pixel-perfectly directly from the game build.
  </footer>
</body>
</html>
`;

fs.writeFileSync(path.join(OUT_DIR, 'SHOWCASE.html'), showcaseHtml, 'utf8');
console.log(`Successfully exported all Cooking Maamen assets to ${OUT_DIR}`);
console.log(`Summary: ${manifest.logo.length} logo, ${manifest.character.length} character, ${manifest.customDishes.length} custom dishes (${manifest.allDishesCount} total menu icons), ${manifest.ui.length} UI sheets, ${manifest.utensils.length} utensil sheets, ${manifest.minigames.length} minigame sheets, ${manifest.backgrounds.length} backgrounds.`);
