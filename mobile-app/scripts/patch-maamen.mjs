import fs from 'fs';
import zlib from 'zlib';

function rgbToBgr555(r, g, b) {
  return ((r >> 3) & 0x1f) | (((g >> 3) & 0x1f) << 5) | (((b >> 3) & 0x1f) << 10);
}

// =========================================================================
// COOKING MAAMEN (INDIAN UNCLE) PALETTES (16 colors, 4bpp BGR555)
// =========================================================================

// Head palette (cook_U_BG00 bank 2, info_U01_oj000/01/02/03 bank 6, eye overlays bank 5)
const UNCLE_HEAD_PAL = [
  [0, 0, 0],         // 0: transparent
  [36, 18, 16],      // 1: crisp dark outline
  [18, 18, 24],      // 2: jet-black hair & mustache deepest
  [196, 62, 68],     // 3: warm mouth / tongue accent
  [32, 32, 42],      // 4: jet-black hair & mustache mid
  [130, 72, 48],     // 5: warm skin deep shadow
  [164, 98, 62],     // 6: warm Indian skin shadow
  [188, 114, 78],    // 7: warm cheek / mouth rosy shade
  [200, 134, 88],    // 8: warm Indian skin mid
  [218, 156, 108],   // 9: warm Indian skin main
  [234, 176, 128],   // 10: warm Indian skin highlight
  [255, 255, 255],   // 11: pure white (eyes & teeth)
  [44, 44, 56],      // 12: black hair mid-light
  [26, 26, 36],      // 13: black hair dark
  [78, 78, 96],      // 14: hair / mustache glossy highlight
  [168, 174, 188],   // 15: distinguished Uncle silver-gray temple streak!
];

// Exact palette index mapping for blinking eye overlays (info_U_eye bank 5 & cook_U_oj00 bank 5)!
// Original bank 5 indices are in a DIFFERENT order than cook_U_BG00 bank 2:
//  1:(106,0,0) outline, 2:(222,172,172) cheek, 3:(156,49,65) dark, 4:(255,213,189) skin main,
//  5:(189,98,98) skin deep, 6:(205,139,123) skin shadow, 7:(123,24,8) hair darkest,
//  8:(205,106,57) hair light, 9:(255,222,213) skin highlight, 10:(172,82,32) hair mid,
//  11:(246,189,156) skin mid, 12:(255,255,255) pure eye white!
const UNCLE_EYE_PAL = [
  [0, 0, 0],         // 0: transparent
  [36, 18, 16],      // 1: dark outline
  [188, 114, 78],    // 2: warm cheek shade
  [32, 32, 42],      // 3: hair/lash dark
  [218, 156, 108],   // 4: warm Indian skin main (was 255,213,189)
  [130, 72, 48],     // 5: warm skin deep shadow
  [164, 98, 62],     // 6: warm Indian skin shadow
  [18, 18, 24],      // 7: jet-black hair deepest
  [78, 78, 96],      // 8: hair glossy highlight
  [234, 176, 128],   // 9: warm Indian skin highlight (was 255,222,213)
  [32, 32, 42],      // 10: jet-black hair dark-mid
  [200, 134, 88],    // 11: warm Indian skin mid (was 246,189,156)
  [255, 255, 255],   // 12: pure white eye sparkle! (was 255,255,255)
  [0, 0, 0],         // 13: unused
  [0, 0, 0],         // 14: unused
  [0, 0, 0],         // 15: unused
];

// Body palette for cook_U_BG00 bank 3
// Uses crisp sky-blue cotton Uncle shirt + Kerala Kasavu cream-white & 24K gold shoulder shawl + gold watch!
const UNCLE_BODY_PAL_BG = [
  [0, 0, 0],         // 0: transparent
  [36, 18, 16],      // 1: crisp dark outline
  [168, 36, 48],     // 2: red pen / kasavu accent stripe
  [255, 210, 34],    // 3: 24K Gold Zari Border / Gold Watch / Gold Chain
  [192, 126, 14],    // 4: Antique Gold shade
  [130, 72, 48],     // 5: warm skin deep contour
  [164, 98, 62],     // 6: warm Indian skin shadow
  [54, 114, 176],    // 7: Uncle cotton shirt mid-dark blue
  [200, 134, 88],    // 8: warm Indian skin mid
  [84, 152, 212],    // 9: Uncle cotton shirt mid blue
  [228, 168, 120],   // 10: warm Indian skin highlight
  [128, 192, 240],   // 11: Uncle cotton shirt bright sky blue
  [36, 82, 138],     // 12: Uncle shirt shadow blue
  [24, 54, 96],      // 13: Uncle shirt deep shadow
  [255, 248, 226],   // 14: Kerala Kasavu cream-white cotton shawl / shirt placket
  [226, 212, 180],   // 15: Kerala Kasavu warm cream fold shadow
];

// Body palette for info_U01_oj000/01/02/03 bank 7 (matching reaction sprite index layout)
const UNCLE_BODY_PAL_OBJ = [
  [0, 0, 0],         // 0: transparent
  [192, 126, 14],    // 1: antique gold shade
  [255, 210, 34],    // 2: 24K bright gold zari / watch / chain
  [36, 82, 138],     // 3: shirt dark blue
  [54, 114, 176],    // 4: shirt mid-dark blue
  [84, 152, 212],    // 5: shirt mid blue
  [128, 192, 240],   // 6: shirt bright sky blue
  [228, 168, 120],   // 7: warm Indian skin highlight
  [200, 134, 88],    // 8: warm Indian skin mid
  [164, 98, 62],     // 9: warm Indian skin shadow
  [130, 72, 48],     // 10: warm Indian skin deep
  [24, 54, 96],      // 11: shirt deepest blue
  [168, 36, 48],     // 12: red pen / kasavu stripe
  [36, 18, 16],      // 13: crisp dark outline
  [226, 212, 180],   // 14: Kerala Kasavu cream shadow
  [255, 248, 226],   // 15: Kerala Kasavu cream-white shawl / mundu!
];

function writePalBank(buf, nclrOff, bank, colors) {
  const palOff = nclrOff + 40 + bank * 32;
  for (let i = 1; i < 16; i++) {
    const [r, g, b] = colors[i];
    buf.writeUInt16LE(rgbToBgr555(r, g, b), palOff + i * 2);
  }
}

function makeBgAccessor(rom, ncgrOff, nscrOff) {
  function getCell(x, y) {
    if (x < 0 || x >= 256 || y < 0 || y >= 192) return null;
    const ty = y >> 3, tx = x >> 3, py = y & 7, px = x & 7;
    const e = rom.readUInt16LE(nscrOff + 36 + (ty * 32 + tx) * 2);
    const tid = e & 0x3ff;
    if (tid === 0) return null;
    const fx = (e >> 10) & 1, fy = (e >> 11) & 1, pb = (e >> 12) & 0xf;
    const sx = fx ? 7 - px : px, sy = fy ? 7 - py : py;
    const byteOff = ncgrOff + 48 + tid * 32 + sy * 4 + (sx >> 1);
    const nib = (sx & 1) ? (rom[byteOff] >> 4) : (rom[byteOff] & 0xf);
    return { byteOff, sx, pb, nib, tid };
  }

  function setPx(x, y, val, requiredBank = null) {
    const c = getCell(x, y);
    if (!c) return;
    if (requiredBank !== null && c.pb !== requiredBank) return;
    if (c.sx & 1) rom[c.byteOff] = (rom[c.byteOff] & 0x0f) | ((val & 0x0f) << 4);
    else rom[c.byteOff] = (rom[c.byteOff] & 0xf0) | (val & 0x0f);
  }

  function getNib(x, y) {
    const c = getCell(x, y);
    return c ? c.nib : 0;
  }

  function getBank(x, y) {
    const c = getCell(x, y);
    return c ? c.pb : -1;
  }

  return { getCell, setPx, getNib, getBank };
}

// Glorious thick curled Kerala Uncle handlebar mustache ("Meesha")!
function drawMustache(setPx, cx, cy, scale, bank, darkCol, midCol, shineCol) {
  for (let dx = -24; dx <= 24; dx++) {
    const ax = Math.abs(dx);
    // Arch rises slightly near center, droops slightly around mid-cheek, then curls UP at tips!
    let topY, botY;
    if (ax <= 3) {
      topY = -3;
      botY = 2;
    } else if (ax <= 14) {
      const t = (ax - 3) / 11;
      topY = Math.round(-3.5 + 1.5 * t);
      botY = Math.round(2.5 + 2.5 * t);
    } else if (ax <= 21) {
      const t = (ax - 14) / 7;
      topY = Math.round(-2 - 3.5 * t * t);
      botY = Math.round(5 - 4.2 * t);
    } else {
      // Curled upturned handlebar tips!
      const t = (ax - 21) / 3;
      topY = Math.round(-5.5 - 2 * t);
      botY = Math.round(0.8 - 4.5 * t);
    }

    for (let dy = topY; dy <= botY; dy++) {
      const x = cx + Math.round(dx * scale);
      const y = cy + Math.round(dy * scale);
      // Subtle glossy highlight along top edge of mustache
      const isHighlight = (dy === topY + 1 && ax >= 4 && ax <= 15 && dx % 2 === 0);
      const isEdge = (dy === topY || dy === botY);
      const col = isHighlight ? shineCol : (isEdge ? darkCol : midCol);
      setPx(x, y, col, bank);
    }
  }
}

function paintStandingMaamen(rom) {
  const ncgrOff = 0x17d200;
  const nclrOff = 0x185400;
  const nscrOff = 0x186c00;

  writePalBank(rom, nclrOff, 2, UNCLE_HEAD_PAL);
  writePalBank(rom, nclrOff, 3, UNCLE_BODY_PAL_BG);

  const { setPx, getNib, getBank } = makeBgAccessor(rom, ncgrOff, nscrOff);

  // 1. Sculpt a crisp SHORT INDIAN UNCLE HAIRCUT:
  //    - Erase the puffy pink bandana & lower spiky feminine hair tails below the ears!
  //    - Keep a neat rounded short male haircut hugging the head with a clean dark outline!
  const cxHead = 196;
  const cyHead = 88;
  for (let y = 34; y < 142; y++) {
    for (let x = 138; x < 254; x++) {
      if (getBank(x, y) !== 2) continue;
      const nib = getNib(x, y);
      if (nib === 0) continue;

      // Clean bandana crease (idx 3) and bandana polka-dot tan residue in upper hair
      if (nib === 3) setPx(x, y, 2, 2);

      // Trim lower spiky hair tails sticking out below the ears (y >= 108 and outside jaw ellipse)
      const jawR = Math.hypot((x - 196) / 38.5, (y - 98) / 40.5);
      if (y >= 106 && jawR > 1.04) {
        setPx(x, y, 0, 2); // completely erase long hair tails!
        continue;
      }

      // Trim the oversized puffy outer pink bandana crown into a handsome, neat Uncle haircut!
      // Ears live at y=92..108, x=152..161 and x=232..241 — protect the ears!
      const isEar = y >= 92 && y <= 108 && ((x >= 152 && x <= 162) || (x >= 231 && x <= 241));
      const hairR = Math.hypot((x - cxHead) / 43.5, (y - 84) / 41.0);
      if (!isEar && y < 108 && hairR > 1.03) {
        setPx(x, y, 0, 2); // trim puffy bandana rim!
        continue;
      }

      // Inside upper hair region (y < 76), clean out old bandana polka-dots into sleek black uncle hair
      if (y < 76 && (nib === 5 || nib === 6 || nib === 7 || nib === 8 || nib === 9 || nib === 10 || nib === 11)) {
        setPx(x, y, (y < 58) ? 12 : 4, 2);
      }
      // Side bandana area above ears -> sleek black hair
      if (!isEar && (x < 161 || x > 231) && y < 106 && (nib === 5 || nib === 6 || nib === 7 || nib === 8 || nib === 9 || nib === 10 || nib === 11)) {
        setPx(x, y, 13, 2);
      }
      // Remove inner bandana seam outline cutting across the hair crown (y: 50..74)
      if (y >= 50 && y <= 65 && nib === 1 && hairR < 0.88) {
        setPx(x, y, 2, 2);
      }
    }
  }

  // Re-draw crisp 2px dark outline around the newly trimmed short uncle haircut & jaw!
  const outlineMask = new Uint8Array(256 * 192);
  for (let y = 36; y < 140; y++) {
    for (let x = 140; x < 252; x++) {
      if (getBank(x, y) !== 2 || getNib(x, y) === 0) continue;
      // If any 4-neighbor (or 2px neighbor) is transparent, mark as crisp outline!
      if (
        getNib(x - 1, y) === 0 || getNib(x + 1, y) === 0 ||
        getNib(x, y - 1) === 0 || getNib(x, y + 1) === 0 ||
        getNib(x - 2, y) === 0 || getNib(x + 2, y) === 0 ||
        getNib(x, y - 2) === 0
      ) {
        outlineMask[y * 256 + x] = 1;
      }
    }
  }
  for (let y = 36; y < 140; y++) {
    for (let x = 140; x < 252; x++) {
      if (outlineMask[y * 256 + x]) setPx(x, y, 1, 2);
    }
  }

  // Add Uncle side-part hair sheen + distinguished SILVER-GRAY temple streaks above both ears!
  for (let x = 172; x <= 220; x++) {
    const t = (x - 196) / 24;
    const hy = Math.round(52 + 8 * t * t);
    if (getBank(x, hy) === 2 && getNib(x, hy) !== 0 && getNib(x, hy) !== 1) {
      setPx(x, hy, 14, 2);
    }
  }
  // Silver-gray uncle temple streaks (clean sleek diagonal strands!)
  for (const [xBase, dir] of [[157, 1], [235, -1]]) {
    for (let i = 0; i < 4; i++) {
      const x = xBase + dir * i;
      const y = 85 + i * 2;
      for (let dy = 0; dy <= 1; dy++) {
        const nib = getNib(x, y + dy);
        if (getBank(x, y + dy) === 2 && (nib === 2 || nib === 4 || nib === 12 || nib === 13)) {
          setPx(x, y + dy, 15, 2);
        }
      }
    }
  }

  // Erase leftover hair-tail tips strictly in Bank 3 (body tiles y <= 142 outside neck x=186..208)
  // so Bank 2 chin/jaw outline stays 100% smooth and intact!
  for (let y = 134; y <= 142; y++) {
    for (let x = 140; x < 252; x++) {
      if (x < 186 || x > 208) {
        if (getBank(x, y) === 3) {
          setPx(x, y, 0, 3);
        }
      }
    }
  }

  // 2. Trim feminine winged eyelashes
  for (let y = 93; y <= 100; y++) {
    for (const [ex0, ex1] of [[164, 170], [222, 228]]) {
      for (let x = ex0; x <= ex1; x++) {
        if (getBank(x, y) === 2 && (getNib(x, y) === 1 || getNib(x, y) === 2 || getNib(x, y) === 5)) {
          setPx(x, y, 10, 2);
        }
      }
    }
  }

  // 3. Paint thick, warm, cheerful arched black Uncle Eyebrows! (+Y is down -> +0.035*dx^2 arches UP!)
  for (const [bxCenter, slope] of [[177, 0.08], [215, -0.08]]) {
    for (let dx = -8; dx <= 8; dx++) {
      const arch = Math.round(0.035 * dx * dx + dx * slope);
      const by = 83 + arch;
      setPx(bxCenter + dx, by - 1, 2, 2);
      setPx(bxCenter + dx, by, 1, 2);
      setPx(bxCenter + dx, by + 1, 2, 2);
    }
  }

  // 4. Paint the GLORIOUS THICK CURLED KERALA UNCLE MUSTACHE (MEESHA) cleanly between eyes & smile!
  drawMustache(setPx, 196, 114, 0.92, 2, 1, 2, 14);

  // 5. Repaint torso (Bank 3) into CLASSIC KERALA UNCLE OUTFIT:
  //    - Crisp Sky-Blue Cotton Collared Shirt with white front button placket + chest pocket & red pen!
  //    - Traditional Kerala Kasavu Cream-White & 24K Gold Zari Angavastram (Shoulder Shawl) draped
  //      proudly over his left shoulder!
  //    - Thin 24K Gold Chain peeking at his open collar!
  //    - Gleaming 24K Gold Wristwatch on his raised left wrist!
  for (let y = 143; y < 192; y++) {
    for (let x = 142; x < 242; x++) {
      if (getBank(x, y) !== 3) continue;
      const nib = getNib(x, y);
      if (nib === 0) continue;

      const isInternalOutline = (nib === 1) &&
        getNib(x - 2, y) !== 0 && getNib(x + 2, y) !== 0 &&
        getNib(x, y - 2) !== 0 && getNib(x, Math.min(191, y + 2)) !== 0;

      // Open V-neck uncle shirt collar skin!
      const vHalfW = Math.max(0, 8 - (y - 145) * 0.55);
      if (y >= 144 && y <= 159 && Math.abs(x - 197) <= vHalfW) {
        if (nib !== 1 || isInternalOutline) {
          setPx(x, y, Math.abs(x - 197) > vHalfW - 2 ? 8 : 10, 3);
        }
        continue;
      }

      if (nib === 1 && !isInternalOutline) continue;

      // Keep right hand at bottom-right intact
      const isRightHand = y >= 181 && x >= 198 && x <= 216 && (nib === 10 || nib === 8 || nib === 6 || nib === 5 || nib === 1);
      if (isRightHand) continue;

      // Main torso area (x=181..221, y=148..191): replace old orange apron with Uncle Shirt + Kasavu Shawl!
      if (x >= 181 && x <= 221 && y >= 148 && y <= 191) {
        if (nib === 1 && (x <= 183 || x >= 216)) continue;

        // Kerala Kasavu Angavastram (cream-white towel with gleaming gold zari border)
        // draped neatly down his left shoulder (x=184..195, y=147..191)!
        if (x >= 184 && x <= 195) {
          if (x === 184 || x === 195) {
            setPx(x, y, 1, 3); // crisp shawl edge outline
          } else if (x === 185 || x === 186 || x === 193 || x === 194) {
            // Gleaming 24K Gold Kasavu Zari Border stripes!
            setPx(x, y, (y % 3 === 0) ? 4 : 3, 3);
          } else if (x === 187 || x === 192) {
            // Thin traditional maroon-red kasavu kara stripe!
            setPx(x, y, 2, 3);
          } else {
            // Soft Kerala Kasavu cream-white handloom cotton!
            setPx(x, y, (y % 5 === 0) ? 15 : 14, 3);
          }
          continue;
        }

        // Rest of torso -> Crisp Sky-Blue Cotton Uncle Shirt!
        // Subtle vertical woven stripe texture
        let shirtCol = (x > 212) ? 7 : ((x % 4 === 0) ? 9 : 11);
        if (y > 180) shirtCol = 9;

        // Center button placket (x=196..199, y=160..191)
        if (x >= 196 && x <= 199 && y >= 159) {
          if (x === 196 || x === 199) shirtCol = 7;
          else shirtCol = (y % 8 === 0 || y % 8 === 1) ? 14 : 9; // crisp white shirt buttons!
        }

        // Classic Indian Uncle Chest Pocket on right side of chest (x=203..213, y=166..178)
        if (x >= 203 && x <= 213 && y >= 166 && y <= 178) {
          if (y === 166 || y === 178 || x === 203 || x === 213) {
            shirtCol = 12; // stitched pocket outline
          } else {
            shirtCol = 9;
          }
        }
        // Classic Red Pen clipped in Uncle's chest pocket!
        if (x >= 209 && x <= 210 && y >= 161 && y <= 167) {
          shirtCol = (y <= 163) ? 3 : 2; // gold clip + red pen body!
        }

        setPx(x, y, shirtCol, 3);
      }
    }
  }

  // Crisp Shirt Collar flaps framing the open V-neck
  for (let y = 146; y <= 157; y++) {
    const t = (y - 146) / 11;
    const lx = Math.round(189 + t * 5);
    const rx = Math.round(205 - t * 5);
    setPx(lx, y, 12, 3);
    setPx(lx - 1, y, 11, 3);
    setPx(rx, y, 12, 3);
    setPx(rx + 1, y, 11, 3);
  }

  // Thin 24K Gold Chain peeking inside open shirt collar!
  for (let x = 192; x <= 202; x++) {
    const t = (x - 197) / 5;
    const cy = Math.round(154 - 4 * t * t);
    setPx(x, cy, 3, 3);
  }

  // Gleaming 24K Gold Wristwatch on Uncle's raised left wrist (x=161..166, y=166..176)!
  for (let y = 166; y <= 176; y++) {
    for (let x = 160; x <= 166; x++) {
      if (getBank(x, y) !== 3) continue;
      const nib = getNib(x, y);
      if (nib === 11 || nib === 9 || nib === 7 || nib === 12) {
        if (x >= 161 && x <= 164) {
          // Gold watch strap + white watch dial face in center!
          if (y >= 169 && y <= 173 && x >= 162 && x <= 163) {
            setPx(x, y, 14, 3); // crisp cream watch dial
          } else {
            setPx(x, y, (y % 2 === 0) ? 3 : 4, 3); // 24K gold strap!
          }
        }
      }
    }
  }
}

// =========================================================================
// REACTION SPRITES (info_U01_oj01, info_U01_oj02, info_U01_oj03)
// =========================================================================
const OAM_SIZES = {
  0: [[8, 8], [16, 16], [32, 32], [64, 64]],
  1: [[16, 8], [32, 8], [32, 16], [64, 32]],
  2: [[8, 16], [8, 32], [16, 32], [32, 64]],
};

function patchReactionUncle(rom, ncgrOff, nclrOff, ncerOff) {
  writePalBank(rom, nclrOff, 6, UNCLE_HEAD_PAL);
  writePalBank(rom, nclrOff, 7, UNCLE_BODY_PAL_OBJ);

  const tileDataOff = ncgrOff + 48;
  const kebc = ncerOff + 16;
  const numBanks = rom.readUInt16LE(kebc + 8);
  const bankEntrySize = rom.readUInt16LE(kebc + 10) === 1 ? 16 : 8;
  const bankDataOff = kebc + 8 + rom.readUInt32LE(kebc + 12);
  const blockSize = rom.readUInt32LE(kebc + 16);

  const cleanedHeadTiles = new Set();

  for (let b = 0; b < numBanks; b++) {
    const entryOff = bankDataOff + b * bankEntrySize;
    const numOams = rom.readUInt16LE(entryOff);
    const oamOff = bankDataOff + numBanks * bankEntrySize + rom.readUInt32LE(entryOff + 4);

    const oams = [];
    for (let o = 0; o < numOams; o++) {
      const a0 = rom.readUInt16LE(oamOff + o * 6);
      const a1 = rom.readUInt16LE(oamOff + o * 6 + 2);
      const a2 = rom.readUInt16LE(oamOff + o * 6 + 4);
      let y = a0 & 0xff; if (y >= 128) y -= 256;
      let x = a1 & 0x1ff; if (x >= 256) x -= 512;
      const [ow, oh] = OAM_SIZES[(a0 >> 14) & 3][(a1 >> 14) & 3];
      const flipX = (a1 >> 12) & 1, flipY = (a1 >> 13) & 1;
      const tileIdx = (a2 & 0x3ff) << blockSize;
      const palBank = (a2 >> 12) & 0xf;
      oams.push({ x, y, ow, oh, flipX, flipY, tileIdx, palBank });

      if (palBank === 6 && y < 0) {
        const totalTiles = (ow / 8) * (oh / 8);
        for (let t = 0; t < totalTiles; t++) {
          const tid = tileIdx + t;
          if (cleanedHeadTiles.has(tid)) continue;
          cleanedHeadTiles.add(tid);
          const tOff = tileDataOff + tid * 32;
          for (let i = 0; i < 32; i++) {
            let lo = rom[tOff + i] & 0xf;
            let hi = (rom[tOff + i] >> 4) & 0xf;
            if (lo === 3) lo = 2;
            if (hi === 3) hi = 2;
            rom[tOff + i] = lo | (hi << 4);
          }
        }
      }
    }

    function setCellPx(cx, cy, val, targetBank, allowTransparent = false) {
      for (const o of oams) {
        if (o.palBank !== targetBank) continue;
        if (cx < o.x || cx >= o.x + o.ow || cy < o.y || cy >= o.y + o.oh) continue;
        const px = cx - o.x, py = cy - o.y;
        const sx = o.flipX ? o.ow - 1 - px : px;
        const sy = o.flipY ? o.oh - 1 - py : py;
        const tLocal = (sy >> 3) * (o.ow / 8) + (sx >> 3);
        const byteOff = tileDataOff + (o.tileIdx + tLocal) * 32 + (sy & 7) * 4 + ((sx & 7) >> 1);
        const cur = (sx & 1) ? (rom[byteOff] >> 4) : (rom[byteOff] & 0xf);
        if (cur === 0 && !allowTransparent) continue;
        if (sx & 1) rom[byteOff] = (rom[byteOff] & 0x0f) | ((val & 0x0f) << 4);
        else rom[byteOff] = (rom[byteOff] & 0xf0) | (val & 0x0f);
        return;
      }
    }

    function getCellNib(cx, cy, targetBank) {
      for (const o of oams) {
        if (o.palBank !== targetBank) continue;
        if (cx < o.x || cx >= o.x + o.ow || cy < o.y || cy >= o.y + o.oh) continue;
        const px = cx - o.x, py = cy - o.y;
        const sx = o.flipX ? o.ow - 1 - px : px;
        const sy = o.flipY ? o.oh - 1 - py : py;
        const tLocal = (sy >> 3) * (o.ow / 8) + (sx >> 3);
        const byteOff = tileDataOff + (o.tileIdx + tLocal) * 32 + (sy & 7) * 4 + ((sx & 7) >> 1);
        return (sx & 1) ? (rom[byteOff] >> 4) : (rom[byteOff] & 0xf);
      }
      return 0;
    }

    const cxHead = (ncgrOff === 0x9ba600) ? 68 : 65;

    // 1. Sculpt short male uncle hair + erase spiky lower hair tails & bandana polka-dots!
    for (let cy = -72; cy <= 46; cy++) {
      for (let cx = 0; cx < 132; cx++) {
        const nib = getCellNib(cx, cy, 6);
        if (nib === 0) continue;

        // Erase spiky lower hair tails below ears
        const jawR = Math.hypot((cx - cxHead) / 38.5, (cy - 2) / 40.5);
        if (cy >= 10 && jawR > 1.04) {
          setCellPx(cx, cy, 0, 6);
          continue;
        }
        // Trim oversized upper bandana puff
        const isEar = cy >= -4 && cy <= 12 && ((cx >= cxHead - 45 && cx <= cxHead - 33) || (cx >= cxHead + 33 && cx <= cxHead + 45));
        const hairR = Math.hypot((cx - cxHead) / 43.5, (cy + 14) / 41.0);
        if (!isEar && cy < 12 && hairR > 1.03) {
          setCellPx(cx, cy, 0, 6);
          continue;
        }
        // Clean upper bandana polka dots + bang shine spot into sleek black uncle hair
        if (cy < -22 && nib !== 1 && (nib === 5 || nib === 6 || nib === 7 || nib === 8 || nib === 9 || nib === 10 || nib === 11)) {
          setCellPx(cx, cy, cy < -46 ? 12 : 4, 6);
        }
        // Fix open-mouth rosy tongue in oj01!
        if (ncgrOff === 0x9ba600 && cy >= 14 && cy <= 35 && cx >= 40 && cx <= 96) {
          if (nib === 12) setCellPx(cx, cy, 7, 6);
          else if (nib === 13) setCellPx(cx, cy, 3, 6);
        }
      }
    }

    // Sleek diagonal silver-gray uncle temple streaks!
    for (const [xBase, dir] of [[cxHead - 39, 1], [cxHead + 39, -1]]) {
      for (let i = 0; i < 4; i++) {
        const cx = xBase + dir * i;
        const cy = -12 + i * 2;
        const nib = getCellNib(cx, cy, 6);
        if (nib === 2 || nib === 4 || nib === 12 || nib === 13) {
          setCellPx(cx, cy, 15, 6);
        }
      }
    }

    // Cheerful arched Thick Uncle Eyebrows!
    const browY = (ncgrOff === 0x9c1400) ? -17 : -20;
    for (const [bxC, slope] of [[cxHead - 19, 0.08], [cxHead + 19, -0.08]]) {
      for (let dx = -7; dx <= 7; dx++) {
        const by = browY + Math.round(0.035 * dx * dx + dx * slope);
        setCellPx(bxC + dx, by - 1, 2, 6);
        setCellPx(bxC + dx, by, 1, 6);
      }
    }

    // GLORIOUS CURLED KERALA UNCLE MUSTACHE on reaction sprites!
    const stacheY = (ncgrOff === 0x9ba600) ? 10 : ((ncgrOff === 0x9c1400) ? 15 : 14);
    drawMustache(setCellPx, cxHead, stacheY, 0.88, 6, 1, 2, 14);

    // Paint Kerala Kasavu Cream & Gold Zari Border on his shoulder / torso (bank 7)!
    for (let cy = 44; cy < 108; cy++) {
      for (let cx = 36; cx < 98; cx++) {
        const nib = getCellNib(cx, cy, 7);
        if (nib === 0) continue;
        // Erase apron pocket outline
        const isPocket = (nib === 13 && cy >= 82 && cy <= 104 && cx >= 52 && cx <= 80 &&
          getCellNib(cx - 2, cy, 7) !== 0 && getCellNib(cx + 2, cy, 7) !== 0);
        if (nib === 13 && !isPocket) continue;

        if (nib === 14 || nib === 15 || isPocket) {
          // Kasavu towel strip on left shoulder (cx 48..59), sky-blue Uncle shirt on right!
          if (cx >= 48 && cx <= 59) {
            if (cx <= 50 || cx >= 57) setCellPx(cx, cy, (cy % 3 === 0) ? 1 : 2, 7); // 24K gold kasavu zari!
            else if (cx === 51 || cx === 56) setCellPx(cx, cy, 12, 7); // red kara line
            else setCellPx(cx, cy, 15, 7); // kasavu cream cotton
          } else {
            // Sky-blue Uncle shirt + crisp white buttons down center
            let c = (cx % 4 === 0) ? 5 : 6;
            if (cx === 65 || cx === 66) c = (cy % 8 <= 1) ? 15 : 4;
            setCellPx(cx, cy, c, 7);
          }
        }
      }
    }
  }
}

export function patchCookingMaamen(rom) {
  // 1. Standing kitchen/menu Uncle (cook_U_BG02)
  paintStandingMaamen(rom);

  // 2. Animated reaction Uncle poses (happy sparkles, clapping, fiery eyes!)
  patchReactionUncle(rom, 0x9ba600, 0x9bd200, 0x9ba400); // info_U01_oj01
  patchReactionUncle(rom, 0x9bda00, 0x9c0800, 0x9bd800); // info_U01_oj02
  patchReactionUncle(rom, 0x9c1400, 0x9c6400, 0x9c0e00); // info_U01_oj03

  // 3. Shared menu palette bank (info_U01_oj000)
  writePalBank(rom, 0x9b9e00, 6, UNCLE_HEAD_PAL);
  writePalBank(rom, 0x9b9e00, 7, UNCLE_BODY_PAL_OBJ);

  // 4. Blinking eyes overlays — use UNCLE_EYE_PAL (exact index mapping for bank 5!)
  //    so eye whites, eyelids, hair fringe, and warm Indian skin match 100% seamlessly!
  writePalBank(rom, 0x9d7400, 5, UNCLE_EYE_PAL); // info_U_eye.NCLR
  writePalBank(rom, 0x1d5e00, 5, UNCLE_EYE_PAL); // cook_U_oj00.NCLR
  writePalBank(rom, 0xfae600, 1, UNCLE_HEAD_PAL); // MG039_up00.NCLR (uses BG00 bank 2 index order)

  // Also trim winged eyelashes & add thick Uncle eyebrows on the blinking eye overlays (info_U_eye & cook_U_oj00)!
  for (const [ncgrOff, ncerOff, cells] of [
    [0x9d6600, 0x9d6400, [0, 1, 2]],       // info_U_eye
    [0x1cfe00, 0x1cf200, [56, 57, 58]],    // cook_U_oj00 blinking eyes
  ]) {
    const tileDataOff = ncgrOff + 48;
    const kebc = ncerOff + 16;
    const numBanks = rom.readUInt16LE(kebc + 8);
    const bankDataOff = kebc + 8 + rom.readUInt32LE(kebc + 12);
    const blockSize = rom.readUInt32LE(kebc + 16);
    for (const b of cells) {
      const entryOff = bankDataOff + b * 16;
      const numOams = rom.readUInt16LE(entryOff);
      const oamOff = bankDataOff + numBanks * 16 + rom.readUInt32LE(entryOff + 4);
      for (let o = 0; o < numOams; o++) {
        const a0 = rom.readUInt16LE(oamOff + o * 6);
        const a1 = rom.readUInt16LE(oamOff + o * 6 + 2);
        const a2 = rom.readUInt16LE(oamOff + o * 6 + 4);
        const [ow, oh] = OAM_SIZES[(a0 >> 14) & 3][(a1 >> 14) & 3];
        const flipX = (a1 >> 12) & 1;
        const tileIdx = (a2 & 0x3ff) << blockSize;
        const setEyePx = (px, py, val) => {
          if (px < 0 || px >= ow || py < 0 || py >= oh) return;
          const sx = flipX ? ow - 1 - px : px;
          const tLocal = (py >> 3) * (ow / 8) + (sx >> 3);
          const byteOff = tileDataOff + (tileIdx + tLocal) * 32 + (py & 7) * 4 + ((sx & 7) >> 1);
          if (sx & 1) rom[byteOff] = (rom[byteOff] & 0x0f) | ((val & 0x0f) << 4);
          else rom[byteOff] = (rom[byteOff] & 0xf0) | (val & 0x0f);
        };
        const getEyePx = (px, py) => {
          if (px < 0 || px >= ow || py < 0 || py >= oh) return 0;
          const sx = flipX ? ow - 1 - px : px;
          const tLocal = (py >> 3) * (ow / 8) + (sx >> 3);
          const byteOff = tileDataOff + (tileIdx + tLocal) * 32 + (py & 7) * 4 + ((sx & 7) >> 1);
          return (sx & 1) ? (rom[byteOff] >> 4) : (rom[byteOff] & 0xf);
        };
        // Trim feminine eyelash wing near outer edge of each 32x32 eye sprite (left eye o=1: px 0..7, right eye o=0: px 24..31)
        let x = a1 & 0x1ff; if (x >= 256) x -= 512;
        const isLeftEye = x < 50;
        for (let py = 10; py <= 20; py++) {
          for (let px = (isLeftEye ? 0 : 22); px < (isLeftEye ? 10 : 32); px++) {
            const nib = getEyePx(px, py);
            if (nib === 1 || nib === 3 || nib === 5 || nib === 7) {
              setEyePx(px, py, 9); // replace eyelash wing with warm skin highlight (9)!
            }
          }
        }
      }
    }
  }

  console.log('Transformed character sprites into Cooking Maamen (Indian Uncle with mustache, shirt & Kerala Kasavu shawl)');
}

// Preview generator
if (process.argv[1] && process.argv[1].endsWith('patch-maamen.mjs')) {
  const rom = Buffer.from(fs.readFileSync(process.env.BASE_ROM_PATH || 'public/rom/cooking_maamen.nds'));
  patchCookingMaamen(rom);

  const outDir = '../assets/character';
  fs.mkdirSync(outDir, { recursive: true });

  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0); const t = Buffer.from(type, 'ascii'); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(Buffer.concat([t, data])), 0); return Buffer.concat([len, t, data, c]); };
  const writePng = (filePath, w, h, rgba) => {
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
    const raw = Buffer.alloc(h * (1 + w * 4));
    for (let y = 0; y < h; y++) { raw[y * (1 + w * 4)] = 0; rgba.copy(raw, y * (1 + w * 4) + 1, y * w * 4, (y + 1) * w * 4); }
    fs.writeFileSync(filePath, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
  };

  function parseNclr(off) {
    const pal = [];
    for (let i = 0; i < 256; i++) {
      const c = rom.readUInt16LE(off + 40 + i * 2);
      pal.push([((c & 31) * 255 / 31) | 0, (((c >> 5) & 31) * 255 / 31) | 0, (((c >> 10) & 31) * 255 / 31) | 0, i % 16 === 0 ? 0 : 255]);
    }
    return pal;
  }

  const pal = parseNclr(0x185400);
  const cw = 120, ch = 160, scale = 2;
  const rgba = Buffer.alloc(cw * scale * ch * scale * 4);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const gx = x + 136, gy = y + 32;
      const ty = gy >> 3, tx = gx >> 3, py = gy & 7, px = gx & 7;
      const e = rom.readUInt16LE(0x186c00 + 36 + (ty * 32 + tx) * 2);
      const tid = e & 0x3ff, fx = (e >> 10) & 1, fy = (e >> 11) & 1, pb = (e >> 12) & 0xf;
      let col = [255, 224, 230, 255];
      if (tid !== 0) {
        const sx = fx ? 7 - px : px, sy = fy ? 7 - py : py;
        const byte = rom[0x17d200 + 48 + tid * 32 + sy * 4 + (sx >> 1)];
        const nib = (sx & 1) ? (byte >> 4) : (byte & 0xf);
        if (nib !== 0) col = pal[pb * 16 + nib];
      }
      for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) {
        const di = ((y * scale + sy) * (cw * scale) + (x * scale + sx)) * 4;
        rgba[di] = col[0]; rgba[di + 1] = col[1]; rgba[di + 2] = col[2]; rgba[di + 3] = 255;
      }
    }
  }
  writePng(outDir + '/maamen_standing_preview.png', cw * scale, ch * scale, rgba);

  const rw = 280, rh = 200;
  const rRgba = Buffer.alloc(rw * rh * 4);
  for (let i = 0; i < rw * rh; i++) { rRgba[i * 4] = 255; rRgba[i * 4 + 1] = 228; rRgba[i * 4 + 2] = 232; rRgba[i * 4 + 3] = 255; }
  [[0x9ba600, 0x9bd200, 0x9ba400, 10], [0x9bda00, 0x9c0800, 0x9bd800, 145]].forEach(([ncgrOff, nclrOff, ncerOff, oxBase]) => {
    const p = parseNclr(nclrOff);
    const kebc = ncerOff + 16;
    const numBanks = rom.readUInt16LE(kebc + 8);
    const bankDataOff = kebc + 8 + rom.readUInt32LE(kebc + 12);
    const blockSize = rom.readUInt32LE(kebc + 16);
    const numOams = rom.readUInt16LE(bankDataOff);
    const oamOff = bankDataOff + numBanks * 16 + rom.readUInt32LE(bankDataOff + 4);
    for (let o = numOams - 1; o >= 0; o--) {
      const a0 = rom.readUInt16LE(oamOff + o * 6), a1 = rom.readUInt16LE(oamOff + o * 6 + 2), a2 = rom.readUInt16LE(oamOff + o * 6 + 4);
      let y = a0 & 0xff; if (y >= 128) y -= 256;
      let x = a1 & 0x1ff; if (x >= 256) x -= 512;
      const [ow, oh] = OAM_SIZES[(a0 >> 14) & 3][(a1 >> 14) & 3];
      const fx = (a1 >> 12) & 1, fy = (a1 >> 13) & 1;
      const tid = (a2 & 0x3ff) << blockSize, pb = (a2 >> 12) & 0xf;
      for (let py = 0; py < oh; py++) for (let px = 0; px < ow; px++) {
        const sx = fx ? ow - 1 - px : px, sy = fy ? oh - 1 - py : py;
        const tLocal = (sy >> 3) * (ow / 8) + (sx >> 3);
        const byte = rom[ncgrOff + 48 + (tid + tLocal) * 32 + (sy & 7) * 4 + ((sx & 7) >> 1)];
        const nib = (sx & 1) ? (byte >> 4) : (byte & 0xf);
        if (nib === 0) continue;
        const col = p[pb * 16 + nib];
        const dx = oxBase + x + px, dy = 80 + y + py;
        if (dx >= 0 && dx < rw && dy >= 0 && dy < rh) {
          const di = (dy * rw + dx) * 4;
          rRgba[di] = col[0]; rRgba[di + 1] = col[1]; rRgba[di + 2] = col[2]; rRgba[di + 3] = 255;
        }
      }
    }
  });
  writePng(outDir + '/maamen_reactions_preview.png', rw, rh, rRgba);
  console.log('Previews written to', outDir);
}
