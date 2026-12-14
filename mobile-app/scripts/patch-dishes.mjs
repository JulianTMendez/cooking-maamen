// =========================================================================
// FULL DISH & MINIGAME LOGIC AUDIT PATCHES FOR COOKING MAAMEN (NDS ROM)
// =========================================================================
// Patches ARM9 binary tables directly and deterministically:
//   1. Dish Recipe Step Table   (RAM 0x020a7358, 81 entries x 0x68 bytes)
//   2. MG006 Add-Ingredients    (RAM 0x020c23e8, 48 entries x 36 bytes)
//   3. Dish Name Pointer Table  (RAM 0x020a1608, 82 entries x 0x3c bytes)
//   4. Branch Prompt Table      (RAM 0x020a01c0, 23 entries x 0x68 bytes)
//   5. MGV Titles & Instructions(RAM 0x020a2940 / 0x020a4060, 296 x 20 bytes)
//   6. MG006 & Stew Ingredient Pools (ROM 0xc4000..0xc5840 & 0xb4c00..0xb6800)

const ARM9_ROM_OFF = 0x4000;
const ARM9_RAM_BASE = 0x02000000;
const ARM9_SIZE = 0xc2ed8;

const DISH_NAME_TABLE_RAM = 0x020a1608; // stride 0x3c (60 bytes)
const BRANCH_TABLE_RAM    = 0x020a01c0; // stride 0x68 (104 bytes)
const MGV_TITLE_TABLE_RAM = 0x020a2940; // stride 20 bytes (5 langs)
const MGV_DESC_TABLE_RAM  = 0x020a4060; // stride 20 bytes (5 langs)
const MGV_META_TABLE_RAM  = 0x020a5780; // stride 24 bytes
const DISH_RECIPE_RAM     = 0x020a7358; // stride 0x68 (104 bytes), steps at +0x18 (20 x uint32)
const MG006_GROUP_TABLE_RAM = 0x020c18ac; // 16 group pointers (bowl - 10), each item 28 bytes (cell, action, 5x lang ptr)
const MG006_RECIPE_RAM    = 0x020c23e8; // stride 36 bytes (grpIdx + 8 x int32)

function ramToRom(ramAddr) {
  return ARM9_ROM_OFF + (ramAddr - ARM9_RAM_BASE);
}

// =========================================================================
// SAFE UNUSED STRING ALLOCATOR (uses verified unreferenced JP MGV desc slots)
// =========================================================================
function createStringAllocator(rom) {
  const arm9 = rom.subarray(ARM9_ROM_OFF, ARM9_ROM_OFF + ARM9_SIZE);
  const w5Addrs = new Set();
  for (let i = 1; i < 296; i++) {
    const ptr = arm9.readUInt32LE(MGV_META_TABLE_RAM - ARM9_RAM_BASE + i * 24 + 20);
    if (ptr >= ARM9_RAM_BASE && ptr < ARM9_RAM_BASE + ARM9_SIZE) {
      w5Addrs.add(ptr);
    }
  }

  // Collect verified unreferenced slots (zero references outside 0x20a5780..0x20a7358)
  const slots = [];
  for (const ptr of [...w5Addrs].sort((a, b) => a - b)) {
    const startOff = ptr - ARM9_RAM_BASE;
    let e = startOff;
    while (e < arm9.length && arm9[e] !== 0) e++;
    let z = e;
    while (z < arm9.length && arm9[z] === 0) z++;
    const totalLen = z - startOff;
    if (totalLen < 32) continue;

    let referencedElsewhere = false;
    for (let off = 0; off < arm9.length - 4; off += 4) {
      const a = ARM9_RAM_BASE + off;
      if (a >= MGV_META_TABLE_RAM && a < DISH_RECIPE_RAM) continue;
      const v = arm9.readUInt32LE(off);
      if (v >= ptr && v < ptr + totalLen) {
        referencedElsewhere = true;
        break;
      }
    }
    if (!referencedElsewhere) {
      if (slots.length > 0 && slots[slots.length - 1].ram + slots[slots.length - 1].size === ptr) {
        slots[slots.length - 1].size += totalLen;
      } else {
        slots.push({ ram: ptr, cursor: 0, size: totalLen });
      }
    }
  }

  let bytesAllocated = 0;
  const dedup = new Map();

  function alloc(text) {
    if (dedup.has(text)) return dedup.get(text);
    const bytes = Buffer.from(text, 'latin1');
    const need = (bytes.length + 1 + 3) & ~3; // null-terminated, 4-byte aligned
    // Best-fit across all unused JP slots so large descriptions always fit cleanly
    let bestSlot = null;
    for (const s of slots) {
      const rem = s.size - s.cursor;
      if (rem >= need && (!bestSlot || rem < (bestSlot.size - bestSlot.cursor))) {
        bestSlot = s;
      }
    }
    if (!bestSlot) {
      throw new Error(`Out of unused ARM9 string pool space while allocating "${text}" (${need} bytes)`);
    }
    const ramAddr = bestSlot.ram + bestSlot.cursor;
    const romOff = ramToRom(ramAddr);
    rom.fill(0, romOff, romOff + need);
    bytes.copy(rom, romOff);
    bestSlot.cursor += need;
    bytesAllocated += need;
    dedup.set(text, ramAddr);
    return ramAddr;
  }

  return { alloc, getBytesAllocated: () => bytesAllocated, slotCount: slots.length };
}

function getInPlaceCap(rom, ramAddr) {
  const start = ramToRom(ramAddr);
  let e = start;
  while (e < ARM9_ROM_OFF + ARM9_SIZE && rom[e] !== 0) e++;
  let z = e;
  while (z < ARM9_ROM_OFF + ARM9_SIZE && rom[z] === 0) z++;
  return z - start - 1;
}

function writeStringOrRepoint(rom, ptrRamAddr, newText, allocator) {
  const curPtr = rom.readUInt32LE(ramToRom(ptrRamAddr));
  const bytes = Buffer.from(newText, 'latin1');
  if (curPtr >= ARM9_RAM_BASE && curPtr < ARM9_RAM_BASE + ARM9_SIZE) {
    const cap = getInPlaceCap(rom, curPtr);
    if (bytes.length <= cap) {
      const dst = ramToRom(curPtr);
      rom.fill(0, dst, dst + cap);
      bytes.copy(rom, dst);
      return { repointed: false, addr: curPtr };
    }
  }
  const newPtr = allocator.alloc(newText);
  rom.writeUInt32LE(newPtr, ramToRom(ptrRamAddr));
  return { repointed: true, addr: newPtr };
}

// =========================================================================
// 1. VERIFIED DISH MINIGAME SEQUENCE FIXES (19 DISHES)
// =========================================================================
// Every sequence preserves branch-marker prefixes (299..319) and ensures
// zero meat/fish/seafood/egg/lard in vegetarian dishes.
const DISH_STEP_PATCHES = {
  // #2 Pathiri (Veg): Add dough rolling (271) after pounding rice (290) to flatten Pathiri
  2:  [154, 155, 87, 179, 290, 271],

  // #5 Kerala Sambar (Veg): Replace Tofu slice (158) with Mixed Veg slice (160). Preserves branch 300 prefix [187].
  5:  [187, 300, 160, 58, 214, 61],

  // #6 Kerala Pork Stew (Non-Veg): Replace Konnyaku jelly cut (1) with Pork cut (2). Preserves branch 300 prefix [187].
  6:  [187, 188, 197, 2, 33, 57],

  // #7 Egg Fried Rice (Egg): Replace Pork lard (184) with Butter/Ghee (183). Preserves branch 301 prefix [269, 201, 186].
  7:  [269, 201, 186, 301, 175, 93, 183, 34, 260],

  // #8 Crab Biryani (Seafood/Egg): Replace Pork lard (184) with Butter/Ghee (183). Preserves branch 301 prefix.
  8:  [269, 201, 186, 175, 93, 170, 239, 183, 47, 268],

  // #9 Prawn Fried Rice (Seafood/Egg): Replace Pork lard (184) with Butter/Ghee (183). Preserves branch 301 prefix.
  9:  [269, 201, 186, 175, 93, 238, 183, 48, 267],

  // #18 Shami Kebab (Non-Veg): Replace post-fry Daikon Radish grating (131) with pre-mix Ginger grating (132). Preserves branch 305 prefix.
  18: [269, 201, 186, 183, 34, 132, 102, 146, 140, 10, 78, 283],

  // #30 Kerala Thoran (VEGETARIAN): Remove Pork cut (9), Oyster sauce (128), Pork+Veg sauté (35), Bean sprouts (240).
  // Authentic Kerala Cabbage-Carrot Thoran: Tear cabbage, Chop cabbage, Slice carrot, Slice onion, Grate ginger, Veg sauté (39).
  30: [173, 189, 188, 192, 132, 39],

  // #31 Kerala Chilli Beef (Non-Veg): Replace Bamboo shoot (168, 200) with Onion (192) & Garlic (196).
  31: [191, 192, 196, 106, 7, 98, 36],

  // #45 Beef Pepper Fry (Non-Veg): Replace Daikon Radish grating (131) with Ginger grating (132). Preserves branch 316 prefix.
  45: [242, 245, 183, 132, 15, 78, 284],

  // #48 Keema Peppers (Non-Veg, was mislabeled Mirchi Bajji): Replace Bamboo shoot (168, 202, 194) with Onion (192) & Ginger (132).
  48: [161, 192, 132, 193, 119, 146, 286, 237],

  // #51 Aloo Tikki (VEGETARIAN): Remove Minced meat sauté (43), Minced meat in MGV[129] (patched below -> Carrot), Egg wash (256).
  51: [86, 230, 130, 192, 183, 34, 129, 149, 141, 250, 29],

  // #52 Mix Veg Pakora (VEGETARIAN): Remove Egg yolk separation (231) and Spotted shrimp in MGV[120] (patched below). Add Green pepper (191).
  52: [192, 188, 191, 120, 94, 32],

  // #54 Masala Noodles (VEGETARIAN): Replace Vienna sausage slice (165) -> Carrot slice (188), Sausage+Veg sauté (44) -> Veg sauté (39). Preserves branch 318 prefix.
  54: [69, 224, 318, 188, 192, 191, 39, 263],

  // #59 Veg Uttapam (VEGETARIAN): Remove Egg crack (175), Egg batter (124), Cabbage (203, 189), and Pork Ribs + Shrimp (125).
  // Authentic Veg Uttapam: Fermented batter (114), Mix (95), Slice onion (192), Slice tomato (6), Slice green pepper (191), Pan-fry (18), Garnish (144).
  59: [114, 95, 192, 6, 191, 18, 144],

  // #62 Karimeen Fry (Seafood): Add Ginger (132) & Garlic (196) Kerala masala prep before coating (136) & pan-frying fish (16).
  62: [132, 196, 136, 183, 16, 279],

  // #67 Tandoori Pizza (VEGETARIAN): Replace Pepperoni slice (8) with Green pepper/capsicum slice (191) to match Tandoori Paneer Pizza.
  67: [114, 150, 272, 6, 191, 145, 273, 182],

  // #75 Masala Semiya (VEGETARIAN): Remove Bonito fish-flake stock (73) & strain (215). Replace with Onion (192) & Carrot (188) before Green onion (187) & Stew (74).
  75: [192, 188, 187, 74],

  // #76 Ayala Fry (Seafood): Remove Japanese Daikon Radish grating (131). Add Ginger (132), Garlic (196), Fish masala coat (136) before charcoal grill (219).
  76: [132, 196, 136, 219],
};

// =========================================================================
// 2. MG006 ADD-INGREDIENTS RECIPE PATCHES (0x020c23e8, stride 36)
// =========================================================================
// Only modifies single-use MGV sub-variants to make Dishes #51 and #52 100% vegetarian.
const MG006_RECIPE_PATCHES = [
  // MGV[129] (sub=47, ONLY Dish #51 Aloo Tikki): bowl=18 (Boiled potato)
  // Group 8 items: 0=Salt, 1=Pepper, 2=Dahi yogurt, 3=Cucumber, 4=Carrot, 5=Minced meat
  // Old: [5 (Minced meat), 0 (Salt), 1 (Pepper)] -> New: [4 (Carrot), 0 (Salt), 1 (Pepper)]
  { sub: 47, grp: 18, items: [4, 0, 1] },

  // MGV[120] (sub=36, ONLY Dish #52 Mix Veg Pakora): bowl=12 (Flour)
  // Group 2 items: 0=Egg, 1=Butter, 2=Water, 3=Onion, 4=Carrot, 5=Spotted shrimp
  // Old: [3 (Onion), 4 (Carrot), 5 (Spotted shrimp), 2 (Water)] -> New: [3 (Onion), 4 (Carrot), 2 (Water)]
  { sub: 36, grp: 12, items: [3, 4, 2] },
];

// =========================================================================
// 3. COMPLETE ACCURATE DISH NAMES (FULL, PROMPT, SHORT) FOR 0x020a1608
// =========================================================================
// Fixes all 38 previously unpatched/truncated names AND all veg/non-veg misclassifications.
// Format: dishId: [fullName, promptName, shortName] (leading '%' and trailing '#?' added automatically)
const DISH_NAME_FIXES = {
  1:  ['Matta Rice',       'Matta Rice',          'Matta Rice'],
  2:  ['Pathiri',          'Pathiri',             'Pathiri'],
  3:  ['Cashew Pulao',     'Cashew Pulao',        'Cashew Pulao'],
  4:  ['Veg Pulao',        'Veg Pulao',           'Veg Pulao'],
  5:  ['Kerala Sambar',    'Kerala Sambar',       'Sambar'],
  6:  ['Kerala Pork Stew', 'Kerala $%Pork Stew',  'Pork Stew'],
  7:  ['Egg Fried Rice',   'Egg Fried Rice',      'Egg Rice'],
  8:  ['Crab Biryani',     'Crab Biryani',        'Crab Biryani'],
  9:  ['Prawn Fried Rice', 'Prawn $%Fried Rice',  'Prawn Rice'],
  10: ['Chicken Biryani',  'Chicken Biryani',     'Chkn Biryani'],
  11: ['Egg Bhurji',       'Egg Bhurji',          'Egg Bhurji'],
  12: ['Masala Omelet',    'Masala Omelet',       'Masala Omelet'],
  13: ['Omelet Rice',      'Omelet Rice',         'Omelet Rice'],
  14: ['Pork Cutlet',      'Pork Cutlet',         'Pork Cutlet'],
  15: ['Pork Kebab',       'Pork Kebab',          'Pork Kebab'],
  16: ['Pork Cutlet Rice', 'Pork Cutlet $%Rice',  'Pork Rice'],
  17: ['Beef Cutlet',      'Beef Cutlet',         'Beef Cutlet'],
  18: ['Shami Kebab',      'Shami Kebab',         'Shami Kebab'],
  19: ['Pork Tikki',       'Pork Tikki',          'Pork Tikki'],
  20: ['Kofta Masala',     'Kofta Masala',        'Kofta Curry'],
  21: ['Nargisi Kebab',    'Nargisi Kebab',       'Nargisi Kebab'],
  22: ['Goan Pork Curry',  'Goan Pork $%Curry',   'Pork Curry'],
  23: ['Seafood Masala',   'Seafood Masala',      'Seafood Curry'],
  24: ['Beef Curry',       'Beef Curry',          'Beef Curry'],
  25: ['Veg Kurma',        'Veg Kurma',           'Veg Kurma'],
  26: ['Beef Ishtu',       'Beef Ishtu',          'Beef Ishtu'],
  27: ['Keema Momos',      'Keema Momos',         'Keema Momos'],
  28: ['Prawn Momos',      'Prawn Momos',         'Prawn Momos'],
  29: ['Fried Keema Momo', 'Fried Keema $%Momos', 'Fried Momos'],
  30: ['Kerala Thoran',    'Kerala Thoran',       'Kerala Thoran'],
  31: ['Kerala Chilli Beef','Kerala Chilli $%Beef','Chilli Beef'],
  32: ['Chemmeen Fry',     'Chemmeen Fry',        'Chemmeen Fry'],
  33: ['Prawn Pakora',     'Prawn Pakora',        'Prawn Pakora'],
  34: ['Koonthal Fry',     'Koonthal Fry',        'Koonthal Fry'],
  35: ['Squid Pakora',     'Squid Pakora',        'Squid Pakora'],
  36: ['Boiled Egg',       'Boiled Egg',          'Boiled Egg'],
  37: ['Chicken Tikka',    'Chicken Tikka',       'Chicken Tikka'],
  38: ['Chicken 65',       'Chicken 65',          'Chicken 65'],
  39: ['Chicken Masala',   'Chicken $%Masala',    'Chkn Masala'],
  40: ['Malai Chicken',    'Malai $%Chicken',     'Malai Chkn'],
  41: ['Chicken Egg Rice', 'Chicken Egg $%Rice',  'Chkn Egg Rice'],
  42: ['Aloo Gosht',       'Aloo Gosht',          'Aloo Gosht'],
  43: ['Pork Ularthu',     'Pork Ularthu',        'Pork Ularthu'],
  44: ['Beef Roast',       'Beef Roast',          'Beef Roast'],
  45: ['Beef Pepper Fry',  'Beef Pepper $%Fry',   'Pepper Beef'],
  47: ['Meat Kofta',       'Meat Kofta',          'Meat Kofta'],
  48: ['Keema Peppers',    'Keema Peppers',       'Keema Peppers'],
  49: ['Keema Cab Roll',   'Keema $%Cabbage Roll','Keema Roll'],
  50: ['Aloo Chaat',       'Aloo Chaat',          'Aloo Chaat'],
  51: ['Aloo Tikki',       'Aloo Tikki',          'Aloo Tikki'],
  52: ['Mix Veg Pakora',   'Mix Veg Pakora',      'Veg Pakora'],
  53: ['Chilli Prawns',    'Chilli $%Prawns',     'Chilli Prawns'],
  54: ['Masala Noodles',   'Masala $%Noodles',    'Masala Ndl'],
  55: ['Keema Noodles',    'Keema $%Noodles',     'Keema Ndl'],
  56: ['Prawn Noodles',    'Prawn $%Noodles',     'Prawn Ndl'],
  57: ['Prawn Momo Soup',  'Prawn Momo $%Soup',   'Momo Soup'],
  59: ['Veg Uttapam',      'Veg $%Uttapam',       'Veg Uttapam'],
  60: ['Seafood Bonda',    'Seafood $%Bonda',     'Seafood Bonda'],
  61: ['Masala Maggi',     'Masala Maggi',        'Masala Maggi'],
  62: ['Karimeen Fry',     'Karimeen Fry',        'Karimeen Fry'],
  63: ['Prawn Pasta',      'Prawn Pasta',         'Prawn Pasta'],
  64: ['Chicken Rice Bake','Chicken Rice $%Bake', 'Chicken Bake'],
  66: ['Bombay Toast',     'Bombay Toast',        'Bombay Toast'],
  67: ['Tandoori Pizza',   'Tandoori Pizza',      'Paneer Pizza'],
  68: ['Prawn Pulao',      'Prawn Pulao',         'Prawn Pulao'],
  69: ['Keema Puff',       'Keema Puff',          'Keema Puff'],
  70: ['Bullseye Egg',     'Bullseye $%Egg',      'Bullseye Egg'],
  72: ['Ragi Noodles',     'Ragi Noodles',        'Ragi Noodles'],
  73: ['Prawn Roll',       'Prawn Roll',          'Prawn Roll'],
  74: ['Meat Momos',       'Meat Momos',          'Meat Momos'],
  75: ['Masala Semiya',    'Masala Semiya',       'Masala Semiya'],
  76: ['Ayala Fry',        'Ayala Fry',           'Ayala Fry'],
  77: ['Paneer Roll',      'Paneer Roll',         'Paneer Roll'],
  78: ['Kozhukatta',       'Kozhukatta',          'Kozhukatta'],
  79: ['Crab Egg Fry',     'Crab Egg Fry',        'Crab Egg Fry'],
  80: ['Desi Rice Roll',   'Desi Rice $%Roll',    'Rice Roll'],
};

// =========================================================================
// 4. MGV STEP TITLE & INSTRUCTION LOCALIZATIONS
// =========================================================================
const MGV_TITLE_FIXES = {
  70:  '%Boil the noodles!',
  75:  '%Boil the semiya!',
  225: '%Drain the noodles!',
  226: '%Drain the semiya!',
  227: '%Drain the paneer!',
  288: '%Wrap steamed momos!',
  293: '%Season the rice!',
  295: '%Make rice roll!',
};

const MGV_DESC_FIXES = {
  57:  'Make Kerala Pork Stew $according to the $directions.',
  61:  'Make Kerala Sambar $according to the $directions.',
  78:  'Make spiced roast gravy $according to the $directions.',
  96:  'Stir inside the bowl to mix $the ragi flour until the $indicator reaches green.',
  179: 'Set the cooking time for $the pathiri rice.',
  195: 'Touch the knife quickly to $thinly slice the noodles.',
  198: 'Touch the knife quickly $to thinly slice the fresh $mushroom.',
  225: 'Tilt the pot to pour the $noodles. Be careful not to $tilt the pot too much.',
  227: 'Tilt the pot to pour the $paneer. Be careful not to $tilt the pot too much.',
  266: 'Continue frying the meat. $While tossing the $ingredients in the pan add $spices and tomato puree.',
  287: 'Circle the portion of rice $to stuff in the spiced $paneer wrap. $Don\'t put too much.',
  292: 'Pour batter in the cooker $and then drop in seafood $bits. Circle to turn them $over when ready.',
  293: 'Blow into the microphone $to move the fan and $follow the arrow to make $seasoned rice.',
  295: 'Touch wrap, rice, then $filling of your choice and $follow the arrow to make $a desi rice roll.',
};

// =========================================================================
// 5. COMPLETE INGREDIENT STRING LOCALIZATIONS (ALL POOLS)
// =========================================================================
const MG006_ING_MAP = [
  ['Cooking alcohol', 'Spice mix'],
  ['Cooking sake',    'Desi ghee'],
  ['Dark-brown miso', 'Garam masala'],
  ['Buckwheat flour', 'Ragi flour'],
  ['Oyster sauce',    'Tamarind'],
  ['Consomm\xe9',     'Spice mix'],
  ['Consomme',        'Spice mix'],
  ['Mayonnaise',      'Dahi yogurt'],
  ['Chestnut',        'Cashew nut'],
  ['Shiitake ',       'Mushroom'],
  ['Shiitake',        'Mushroom'],
  ['Seeds',           'Batter'],
];

const STEW_ING_MAP = [
  ['Cooking alcohol', 'Spice mix'],
  ['Cooking sake',    'Desi ghee'],
  ['Bonito flakes',   'Curry leaves'],
  ['Oyster sauce',    'Tamarind'],
  ['Curry roux',      'Masala mix'],
  ['Consomm\xe9',     'Spice mix'],
  ['Consomme',        'Spice mix'],
  ['Seaweed',         'Spices'],
  ['Wonton',          'Momos'],
  ['Tofu',            'Veggies'],
  ['Miso',            'Dal'],
  ['Kelp',            'Spices'],
  ['Wine',            'Broth'],
  ['Roux',            'Ghee'],
  ['Udon',            'Semiya'],
  ['Soba',            'Noodle'],
];

// Group-specific MG006 ingredient label overrides (each item is 28 bytes: cellIdx, actionType, 5x lang ptrs).
// Group 7 (bowl 17) is exclusively used by MGV[109] (sub=20, Dish #38 Chicken 65).
const MG006_GROUP_ITEM_FIXES = [
  { grp: 7, itemIdx: 2, name: 'Red chilli powder' }, // was Cooking alcohol -> Spice mix
  { grp: 7, itemIdx: 3, name: 'Turmeric' },          // was Sesame oil
];

function patchExactPool(rom, startOff, endOff, map) {
  let count = 0;
  let pos = startOff;
  while (pos < endOff) {
    if (rom[pos] === 0) { pos++; continue; }
    let e = pos; while (e < endOff && rom[e] !== 0) e++;
    let z = e; while (z < endOff && rom[z] === 0) z++;
    const cap = z - pos - 1;
    const orig = rom.subarray(pos, e).toString('latin1');
    for (const [from, to] of map) {
      if (orig === from) {
        const b = Buffer.from(to, 'latin1');
        if (b.length > cap) {
          throw new Error(`Ingredient replacement "${from}" -> "${to}" exceeds cap ${cap} at 0x${pos.toString(16)}`);
        }
        rom.fill(0, pos, pos + cap);
        b.copy(rom, pos);
        count++;
        break;
      }
    }
    pos = z;
  }
  return count;
}

export function patchDishLogic(rom) {
  const allocator = createStringAllocator(rom);

  // 1. Patch Dish Recipe Step Sequences (0x020a7358)
  let stepPatchCount = 0;
  for (const [idStr, steps] of Object.entries(DISH_STEP_PATCHES)) {
    const dishId = Number(idStr);
    if (steps.length > 19) {
      throw new Error(`Dish #${dishId} has ${steps.length} steps (max 19 + null terminator)`);
    }
    const baseOff = ramToRom(DISH_RECIPE_RAM + dishId * 0x68 + 0x18);
    // Clear all 20 uint32 step slots, then write new 0-terminated sequence
    rom.fill(0, baseOff, baseOff + 20 * 4);
    for (let i = 0; i < steps.length; i++) {
      rom.writeUInt32LE(steps[i], baseOff + i * 4);
    }
    stepPatchCount++;
  }

  // 2. Patch MG006 Add-Ingredients Entries (0x020c23e8)
  for (const patch of MG006_RECIPE_PATCHES) {
    const baseOff = ramToRom(MG006_RECIPE_RAM + patch.sub * 36);
    rom.writeInt32LE(patch.grp, baseOff);
    for (let k = 0; k < 8; k++) {
      const val = k < patch.items.length ? patch.items[k] : -1;
      rom.writeInt32LE(val, baseOff + 4 + k * 4);
    }
  }

  // 3. Patch Dish Name Pointer Table (0x020a1608) cleanly (in-place or safely repointed)
  let nameRepointed = 0;
  let dishNamesPatched = 0;
  for (const [idStr, [full, prompt, short]] of Object.entries(DISH_NAME_FIXES)) {
    const dishId = Number(idStr);
    const entryRam = DISH_NAME_TABLE_RAM + dishId * 0x3c;
    const r0 = writeStringOrRepoint(rom, entryRam + 0, '%' + full, allocator);
    const r1 = writeStringOrRepoint(rom, entryRam + 4, '%' + prompt + '#?', allocator);
    const r2 = writeStringOrRepoint(rom, entryRam + 8, '%' + short, allocator);
    if (r0.repointed) nameRepointed++;
    if (r1.repointed) nameRepointed++;
    if (r2.repointed) nameRepointed++;
    dishNamesPatched++;
  }

  // 4. Patch Branch Prompt Dish Names (0x020a01c0) so branch menus show the exact audited dish names
  let branchLabelsPatched = 0;
  for (let b = 1; b <= 22; b++) {
    const baseRam = BRANCH_TABLE_RAM + b * 0x68;
    const count = rom.readUInt32LE(ramToRom(baseRam));
    if (count === 0 || count > 5) continue;
    for (let c = 0; c < count; c++) {
      const choiceRam = baseRam + 8 + c * 24;
      const dishId = rom.readUInt32LE(ramToRom(choiceRam)) & 0xff;
      const fix = DISH_NAME_FIXES[dishId];
      if (!fix) continue;
      // Check it's not "No change"
      const curPtr = rom.readUInt32LE(ramToRom(choiceRam + 4));
      const curOff = ramToRom(curPtr);
      let e = curOff; while (rom[e] !== 0) e++;
      const curText = rom.subarray(curOff, e).toString('latin1');
      if (curText === 'No change') continue;
      // Update all 5 language label pointers in this choice slot
      for (let lang = 0; lang < 5; lang++) {
        writeStringOrRepoint(rom, choiceRam + 4 + lang * 4, fix[0], allocator);
      }
      branchLabelsPatched++;
    }
  }

  // 5. Patch MGV Step Titles & Descriptions (0x020a2940 / 0x020a4060)
  let mgvTextPatched = 0;
  for (const [idStr, title] of Object.entries(MGV_TITLE_FIXES)) {
    const id = Number(idStr);
    writeStringOrRepoint(rom, MGV_TITLE_TABLE_RAM + id * 20, title, allocator);
    mgvTextPatched++;
  }
  for (const [idStr, desc] of Object.entries(MGV_DESC_FIXES)) {
    const id = Number(idStr);
    writeStringOrRepoint(rom, MGV_DESC_TABLE_RAM + id * 20, desc, allocator);
    mgvTextPatched++;
  }

  // 6. Patch ALL Ingredient String Pools (Stew 0xb4c00..0xb6800 AND MG006 0xc4000..0xc5840)
  const stewIngCount = patchExactPool(rom, 0xb4c00, 0xb6800, STEW_ING_MAP);
  const mg006IngCount = patchExactPool(rom, 0xc4000, 0xc5840, MG006_ING_MAP);

  // 7. Patch dish-specific MG006 group ingredient labels (e.g. Chicken 65 spices)
  let groupIngPatched = 0;
  for (const { grp, itemIdx, name } of MG006_GROUP_ITEM_FIXES) {
    const groupRam = rom.readUInt32LE(ramToRom(MG006_GROUP_TABLE_RAM + grp * 4));
    const itemRam = groupRam + itemIdx * 28;
    for (let lang = 0; lang < 5; lang++) {
      writeStringOrRepoint(rom, itemRam + 8 + lang * 4, name, allocator);
    }
    groupIngPatched++;
  }

  console.log(
    `Dish logic audit patched: ${stepPatchCount} dish minigame sequences, ${MG006_RECIPE_PATCHES.length} MG006 veg recipes, ` +
    `${dishNamesPatched} dish names (${nameRepointed} safely repointed), ${branchLabelsPatched} branch labels, ` +
    `${mgvTextPatched} step texts, ${stewIngCount + mg006IngCount} ingredient labels, ${groupIngPatched} group item overrides ` +
    `(${allocator.getBytesAllocated()} bytes used from ${allocator.slotCount} unused JP slots).`
  );
}
