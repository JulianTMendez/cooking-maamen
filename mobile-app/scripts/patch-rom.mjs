import fs from 'fs';
import path from 'path';
import { generateLogoIndices, buildDsLogoBuffers } from './generate-logo.mjs';
import { patchCookingMaamen } from './patch-maamen.mjs';
import { patchIndianFoodIcons } from './patch-foods.mjs';
import { patchDishLogic } from './patch-dishes.mjs';

const SRC_ROM = process.env.BASE_ROM_PATH || path.resolve('public/rom/cooking_maamen.nds');
const DST_ROM = path.resolve('public/rom/cooking_maamen.nds');

// Standard NDS CRC-16 (Modbus / 0xA001 reflected, init 0xFFFF)
function crc16Nds(buf, start, length) {
  let crc = 0xffff;
  for (let i = start; i < start + length; i++) {
    crc ^= buf[i];
    for (let b = 0; b < 8; b++) {
      crc = (crc & 1) ? ((crc >>> 1) ^ 0xa001) : (crc >>> 1);
    }
  }
  return crc & 0xffff;
}

function patchAsciiFixed(buf, offset, maxLen, text) {
  const bytes = Buffer.from(text, 'latin1');
  if (bytes.length > maxLen) {
    throw new Error(`Text "${text}" (${bytes.length}) exceeds max length ${maxLen} at 0x${offset.toString(16)}`);
  }
  buf.fill(0, offset, offset + maxLen);
  bytes.copy(buf, offset);
}

// Ingredient-accurate Indian / Kerala cuisine dish renaming map!
// Every dish name matches its actual in-game meat/veg/seafood/noodle/rice ingredients.
// Ordered longest-first so compound names match before base names.
const DISH_MAP = [
  ['Hamburger stewed $%in tomato sauce', 'Kofta Masala $%in gravy'],
  ['Hamburger stewed in tomato sauce', 'Kofta Masala'],
  ['Chinese saut\xe9ed  $%beef and peppers', 'Kerala Chilli $%Beef Fry'],
  ['Chinese saut\xe9ed beef and peppers', 'Kerala Chilli Beef'],
  ['Japanese steak $%(grated radish)', 'Beef Pepper $%Roast'],
  ['Japanese steak (grated radish)', 'Beef Pepper Fry'],
  ['Chicken in $%tomato sauce', 'Chicken $%Masala'],
  ['Chicken in tomato sauce', 'Chicken Masala'],
  ['Chicken in $%cream sauce', 'Malai $%Chicken'],
  ['Chicken in cream sauce', 'Malai Chicken'],
  ['Chicken and egg $%rice bowl', 'Chicken Egg $%Pulao'],
  ['Chicken and egg rice bowl', 'Chkn Egg Pulao'],
  ['Seasoned beef $%with potatoes', 'Aloo Gosht $%Curry'],
  ['Seasoned beef with potatoes', 'Aloo Gosht'],
  ['Crab and egg $%Chinese style', 'Kerala Crab $%Egg Fry'],
  ['Crab and egg Chinese style', 'Crab Egg Fry'],
  ['Japanese Hamburg $%steak', 'Beef Shami $%Kebab'],
  ['Japanese Hamburg steak', 'Shami Kebab'],
  ['Japanese hamburg', 'Shami Kebab'],
  ['Japanese steak', 'Beef Pepper Fry'],
  ['Pork and $%vegetable soup', 'Kerala $%Pork Stew'],
  ['Pork and vegetable soup', 'Kerala Pork Stew'],
  ['Fried octopus $%dumplings', 'Seafood $%Bonda'],
  ['Fried octopus dumplings', 'Seafood Bonda'],
  ['Deep fried $%pork kebabs', 'Fried Pork $%Kebab'],
  ['Deep fried pork kebabs', 'Pork Kebab'],
  ['Spaghetti $%Neapolitan', 'Masala $%Noodles'],
  ['Spaghetti Neapolitan', 'Masala Noodles'],
  ['Spaghetti $%Bolognese', 'Keema $%Noodles'],
  ['Spaghetti Bolognese', 'Keema Noodles'],
  ['Seafood $%spaghetti', 'Prawn $%Noodles'],
  ['Seafood spaghetti', 'Prawn Noodles'],
  ['Hamburger $%with egg', 'Nargisi $%Kebab'],
  ['Hamburger with egg', 'Nargisi Kebab'],
  ['Hamburg with egg', 'Nargisi Kebab'],
  ['Hamburger stew', 'Kofta Curry'],
  ['Pork curry $%and rice', 'Goan Pork $%Curry'],
  ['Pork curry and rice', 'Goan Pork Curry'],
  ['Pan-fried $%batter cake', 'Veg $%Uttapam'],
  ['Pan-fried batter cake', 'Veg Uttapam'],
  ['Pan-fried $%vegetables', 'Kerala $%Thoran'],
  ['Pan-fried vegetables', 'Kerala Thoran'],
  ['Fried vegetables', 'Kerala Thoran'],
  ['Bamboo shoot $%rice', 'South Indian $%Veg Pulao'],
  ['Bamboo shoot rice', 'Veg Pulao'],
  ['Shrimp fried $%rice', 'Prawn $%Fried Rice'],
  ['Shrimp fried rice', 'Prawn Fried Rice'],
  ['Shrimp fry rice', 'Prawn Fried Rice'],
  ['Crab fried rice', 'Crab Biryani'],
  ['Egg sunny $%side-up', 'Bullseye $%Egg Fry'],
  ['Egg sunny side-up', 'Bullseye Egg'],
  ['Sweet tofu sushi', 'Paneer Roll'],
  ['Hand-rolled $%sushi', 'Desi Rice $%Roll'],
  ['Hand-rolled sushi', 'Desi Rice Roll'],
  ['Minced pork $%steak', 'Pork $%Tikki'],
  ['Minced pork steak', 'Pork Tikki'],
  ['Pork rice $%bowl', 'Pork Cutlet $%Rice'],
  ['Pork rice bowl', 'Pork Cutlet Rice'],
  ['Pork cutlet rice', 'Pork Cutlet Rice'],
  ['Chili sauce $%shrimp', 'Chilli $%Prawns'],
  ['Chili sauce shrimp', 'Chilli Prawns'],
  ['Salisbury steak', 'Beef Cutlet'],
  ['Vegetable curry', 'Veg Kurma'],
  ['Seafood curry', 'Seafood Masala'],
  ['Grilled mackerel', 'Ayala Fry'],
  ['Grilled chicken', 'Chicken Tikka'],
  ['Fried chicken', 'Chicken 65'],
  ['Stuffed peppers', 'Keema Peppers'],
  ['Macaroni gratin', 'Prawn Pasta'],
  ['Sweet fried egg', 'Egg Bhurji'],
  ['Chicken kebabs', 'Chicken Tikka'],
  ['Potato meat stew', 'Aloo Gosht'],
  ['Grilled gyoza', 'Keema Momos'],
  ['Shrimp tempura', 'Prawn Pakora'],
  ['Squid tempura', 'Squid Pakora'],
  ['Mixed tempura', 'Mix Veg Pakora'],
  ['Tempura topping', 'Veg Pakora'],
  ['Shrimp wonton', 'Prawn Momo Soup'],
  ['Shumai wonton', 'Meat Momos'],
  ['Instant ramen', 'Masala Maggi'],
  ['Curried pilaf', 'Prawn Pulao'],
  ['Chestnut rice', 'Cashew Pulao'],
  ['Rice in omelet', 'Omelet Rice'],
  ['Chicken rice', 'Chicken Biryani'],
  ['Shrimp gyoza', 'Prawn Momos'],
  ['Cabbage roll', 'Keema Cab Roll'],
  ['Potato salad', 'Aloo Chaat'],
  ['Croquette over rice', 'Tikki Rice'],
  ['Croquette over soba', 'Tikki Noodles'],
  ['Okonomiyaki', 'Veg Uttapam'],
  ['Fried gyoza', 'Fried Keema Momo'],
  ['Fried prawn', 'Chemmeen Fry'],
  ['Fried squid', 'Koonthal Fry'],
  ['Pork cutlet', 'Pork Cutlet'],
  ['Spring roll', 'Prawn Roll'],
  ['Rice gratin', 'Chicken Bake'],
  ['Boiled rice', 'Matta Rice'],
  ['Beef curry', 'Beef Curry'],
  ['Beef steak', 'Beef Roast'],
  ['Boiled egg', 'Boiled Egg'],
  ['Fried fish', 'Karimeen Fry'],
  ['Fried rice', 'Egg Fried Rice'],
  ['Pork saut\xe9', 'Pork Ularthu'],
  ['Rice balls', 'Kozhukatta'],
  ['Rice cakes', 'Pathiri'],
  ['Beef stew', 'Beef Ishtu'],
  ['Miso soup', 'Kerala Sambar'],
  ['Meatballs', 'Meat Kofta'],
  ['Croquette', 'Aloo Tikki'],
  ['Takoyaki', 'Seafood Bonda'],
  ['Sandwich', 'Bombay Toast'],
  ['Meat pie', 'Keema Puff'],
  ['Omelet', 'Masala Omelet'],
  ['Pizza', 'Tandoori Pizza'],
  ['Gyoza', 'Momos'],
  ['Curry', 'Masala'],
  ['Doria', 'Pulao'],
  ['Mochi', 'Appam'],
  ['Steak', 'Roast'],
  ['Soba', 'Noodle'],
  ['Udon', 'Semiya'],
];

// Also localize Japanese-only ingredient labels inside cooking steps so they fit Indian dishes!
const INGREDIENT_MAP = [
  ['Bonito flakes', 'Curry leaves'],
  ['Cooking sake', 'Desi ghee'],
  ['Curry roux', 'Masala mix'],
  ['Oyster sauce', 'Tamarind'],
  ['Consomm\xe9', 'Spice mix'],
  ['Consomme', 'Spice mix'],
  ['Miso', 'Dal'],
  ['Tofu', 'Paneer'],
  ['Kelp', 'Spice'],
  ['Roux', 'Ghee'],
  ['Udon', 'Semiya'],
  ['Soba', 'Noodle'],
  ['Wonton', 'Momos'],
];

// Apply safe in-place null-terminated string replacements within a byte range
function patchStringRegion(buf, regionStart, regionEnd) {
  let replaced = 0;
  let pos = regionStart;
  while (pos < regionEnd) {
    if (buf[pos] === 0) {
      pos++;
      continue;
    }
    let e = pos;
    while (e < regionEnd && buf[e] !== 0) e++;
    // Calculate available capacity including trailing null padding (aligned to 4 bytes)
    let z = e;
    while (z < regionEnd && buf[z] === 0) z++;
    // Keep at least 1 null terminator!
    const maxLen = z - pos - 1;
    const orig = buf.subarray(pos, e).toString('latin1');

    if (orig.length >= 4 && /^[\x20-\x7e\xe9]+$/.test(orig)) {
      let updated = orig;
      for (const [from, to] of DISH_MAP) {
        if (updated.includes(from)) {
          const candidate = updated.split(from).join(to);
          if (Buffer.byteLength(candidate, 'latin1') <= maxLen) {
            updated = candidate;
            break;
          } else {
            // Try shorter trimmed form without trailing spaces if needed
            const trimmed = candidate.replace(/\s+#\?$/, '#?').trim();
            if (Buffer.byteLength(trimmed, 'latin1') <= maxLen) {
              updated = trimmed;
              break;
            }
          }
        }
      }
      if (updated !== orig) {
        patchAsciiFixed(buf, pos, maxLen, updated);
        replaced++;
      }
    }
    pos = z;
  }
  return replaced;
}

const rom = Buffer.from(fs.readFileSync(SRC_ROM));

// 1. Patch NDS Header Game Title (0x00..0x0B, 12 bytes)
patchAsciiFixed(rom, 0x00, 12, 'COOK MAAMEN');

// 2. Clear third-party publisher & copyright ASCII strings
const asciiPatches = [
  { offset: 0xb0d8c, maxLen: 55, text: '' },
  { offset: 0xb0dc4, maxLen: 55, text: '' },
  { offset: 0xb0e70, maxLen: 60, text: '' },
  { offset: 0xb0ef0, maxLen: 70, text: '' },
  { offset: 0x3cfdc8, maxLen: 55, text: '' },
  { offset: 0x3cfe00, maxLen: 55, text: '' },
  { offset: 0x3cfeac, maxLen: 60, text: '' },
  { offset: 0x3cff2c, maxLen: 70, text: '' },
];
for (const p of asciiPatches) {
  patchAsciiFixed(rom, p.offset, p.maxLen, p.text);
}

// 3. Patch all "Mama" in-game dialogue lines -> "Maamen"!
const DIALOGUE_MAP = [
  ["%Don't worry$%Mama can$%fix it.", "%No worry!$%Maamen can$%fix it."],
  ["%Don't worry.$%Mama will$%fix it.", "%Don't worry.$%Maamen can$%fix it."],
  ["%Perfect!$%Even better$%than Mama!", "%Super!$%Even better$%than Maamen!"],
  ["%Perfect!$%Just as skilled$%as Mama!", "%Perfect!$%Just as skilled$%as Maamen!"],
  ["%n #for Mama", "%n #for Maamen"],
];
function patchDialogueRegion(buf, start, end) {
  let count = 0;
  let pos = start;
  while (pos < end) {
    if (buf[pos] === 0) { pos++; continue; }
    let e = pos; while (e < end && buf[e] !== 0) e++;
    let z = e; while (z < end && buf[z] === 0) z++;
    const maxLen = z - pos - 1;
    const orig = buf.subarray(pos, e).toString('latin1');
    for (const [from, to] of DIALOGUE_MAP) {
      if (orig === from && to.length <= maxLen) {
        patchAsciiFixed(buf, pos, maxLen, to);
        count++;
        break;
      }
    }
    pos = z;
  }
  return count;
}
const maamenCount = patchDialogueRegion(rom, 0xaf000, 0xbc000) + patchDialogueRegion(rom, 0x3ce000, 0x3d0500);
console.log(`Replaced ${maamenCount} in-game "Mama" dialogue lines with "Maamen"`);

// 4. Patch all dish names across ARM9 string pool + overlay string pool
const r1 = patchStringRegion(rom, 0x8b500, 0x95500);
const r2 = patchStringRegion(rom, 0x3ba000, 0x3bf000);
console.log(`Renamed ${r1 + r2} dish strings to ingredient-accurate Indian/Kerala cuisine (ARM9: ${r1}, Overlay: ${r2})`);

// 4b. Localize Japanese-only ingredient names (Miso->Dal, Tofu->Paneer, Curry roux->Masala mix, etc.)
function patchExactRegion(buf, start, end, map) {
  let count = 0;
  let pos = start;
  while (pos < end) {
    if (buf[pos] === 0) { pos++; continue; }
    let e = pos; while (e < end && buf[e] !== 0) e++;
    let z = e; while (z < end && buf[z] === 0) z++;
    const maxLen = z - pos - 1;
    const orig = buf.subarray(pos, e).toString('latin1');
    for (const [from, to] of map) {
      if (orig === from && Buffer.byteLength(to, 'latin1') <= maxLen) {
        patchAsciiFixed(buf, pos, maxLen, to);
        count++;
        break;
      }
    }
    pos = z;
  }
  return count;
}
const ingCount =
  patchExactRegion(rom, 0xb4c00, 0xb6000, INGREDIENT_MAP) +
  patchExactRegion(rom, 0xc1c00, 0xc2400, INGREDIENT_MAP);
console.log(`Localized ${ingCount} ingredient labels to Indian kitchen equivalents`);

// 4c. Apply audited dish minigame sequences, vegetarian fixes, names & ingredient localizations
patchDishLogic(rom);

// 5. Replace DS Title Screen Pixel-Art Logo (top_U01_bg000.NCGR/NCLR/NSCR)
const logoIndices = generateLogoIndices();
const LOGO_PAL_BANK = 4; // Original top_U01_bg000 uses bank 4..11 (banks 0..1 are gingham BG on Main Menu!)
const { tileBytes, palBytes, mapBytes } = buildDsLogoBuffers(logoIndices, LOGO_PAL_BANK);

// top_U01_bg000.NCGR @ 0xa0ec00 -> tile data starts at +16 (Nitro) +32 (RAHC header) = +48
tileBytes.copy(rom, 0xa0ec00 + 48);
// top_U01_bg000.NCLR @ 0xa16e00 -> write into bank 4 (+40 + 4*32) AND bank 0
// Also copy into unused bank 4 of cook_U_BG00.NCLR (@ 0x185400) so Main Menu gingham never overwrites it!
palBytes.copy(rom, 0xa16e00 + 40 + LOGO_PAL_BANK * 32);
palBytes.copy(rom, 0xa16e00 + 40);
palBytes.copy(rom, 0x185400 + 40 + LOGO_PAL_BANK * 32);
// top_U01_bg000.NSCR @ 0xa17200 -> screen map starts at +16 (Nitro) +20 (NRCS header) = +36
mapBytes.copy(rom, 0xa17200 + 36);
console.log('Patched top_U01_bg000 pixel-art title logo (COOKING MAAMEN) on palette bank 4');

// 6. Blank out third-party splash screens so no external logos flash
for (const [name, ncgrOff, size] of [
  ['splash_01', 0x9dc000, 49216],
  ['splash_02', 0x9e9000, 23616],
  ['splash_03', 0x9efc00, 12352],
]) {
  rom.fill(0, ncgrOff + 48, ncgrOff + size);
  console.log(`Cleared splash graphic: ${name}`);
}

// 6a-1. Remove title screen publisher & copyright OBJ sprite
// (top_D01_oj000.NCER cell 1 @ 0xa42640, unique tiles tid 0..25 at 0xa3c230..0xa3cf30)
if (rom.readUInt16LE(0xa42640) !== 14) {
  throw new Error(`Unexpected top_D01_oj000 cell 1 numOam: ${rom.readUInt16LE(0xa42640)}`);
}
rom.writeUInt16LE(0, 0xa42640);
rom.fill(0, 0xa3c230, 0xa3cf30);
console.log('Removed title screen copyright & publisher sprite');

// 6a-2. Remove "Options" button from Main Menu (code + layout + sprite defense-in-depth)
// func_0201ee7c @ RAM 0x0201efa0 (ROM 0x22fa0): cmp r7, #4 -> cmp r7, #3 (spawn only Let's cook, Let's combine, Use skill)
if (rom.readUInt32LE(0x22fa0) !== 0xe3570004) {
  throw new Error(`Unexpected instruction at 0x22fa0: 0x${rom.readUInt32LE(0x22fa0).toString(16)}`);
}
rom.writeUInt32LE(0xe3570003, 0x22fa0);
// Disable row 3 in Main Menu action table @ RAM 0x020aa404 (ROM 0xae404)
rom[0xae404] = 0;
// Clear Options button cells 7 & 11 in top_D00_oj000.NCER (0xa3b4a0, 0xa3b4e0)
rom.writeUInt16LE(0, 0xa3b4a0);
rom.writeUInt16LE(0, 0xa3b4e0);
// Vertically center the 3 remaining Main Menu buttons & their flanking food icons in func_0201e948
// Stride 0x26 -> 0x2f (47px), base Y 0x38 -> 0x43 (67px) => rows at Y = 67, 114, 161
for (const [off, expected, patched] of [
  [0x22968, 0xe3a00026, 0xe3a0002f],
  [0x22970, 0xe2800038, 0xe2800043],
  [0x22994, 0xe3a00026, 0xe3a0002f],
  [0x2299c, 0xe2800038, 0xe2800043],
]) {
  if (rom.readUInt32LE(off) !== expected) {
    throw new Error(`Unexpected instruction at 0x${off.toString(16)}: 0x${rom.readUInt32LE(off).toString(16)}`);
  }
  rom.writeUInt32LE(patched, off);
}
console.log('Removed Options from Main Menu and vertically centered the 3 remaining menu buttons');

// 6b. Transform character sprites into Cooking Maamen (Indian Uncle)!
patchCookingMaamen(rom);

// 6c. Replace menu food icons with authentic 32x32 Indian / Kerala pixel-art dishes!
patchIndianFoodIcons(rom);

// 7. Patch NDS Banner Titles (6 language slots of 256 bytes UTF-16LE)
const bannerOff = rom.readUInt32LE(0x68);
if (bannerOff > 0 && bannerOff + 0x840 <= rom.length) {
  const bannerTitle = Buffer.from('Cooking Maamen\nIndian Uncle Edition', 'utf16le');
  for (let lang = 0; lang < 6; lang++) {
    const slotOff = bannerOff + 0x240 + lang * 0x100;
    rom.fill(0, slotOff, slotOff + 0x100);
    bannerTitle.copy(rom, slotOff);
  }
  const bannerCrc = crc16Nds(rom, bannerOff + 0x20, 0x820);
  rom.writeUInt16LE(bannerCrc, bannerOff + 0x02);
  console.log(`Patched NDS banner at 0x${bannerOff.toString(16)}, CRC16=0x${bannerCrc.toString(16)}`);
}

// 8. Recalculate NDS Header CRC16
const headerCrc = crc16Nds(rom, 0x00, 0x15e);
rom.writeUInt16LE(headerCrc, 0x15e);
console.log(`Patched NDS header, CRC16=0x${headerCrc.toString(16)}`);

fs.mkdirSync(path.dirname(DST_ROM), { recursive: true });
fs.writeFileSync(DST_ROM, rom);
console.log(`Wrote patched ROM to ${DST_ROM} (${rom.length} bytes)`);
