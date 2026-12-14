import fs from 'fs';
import zlib from 'zlib';

function rgbToBgr555(r, g, b) {
  return ((r >> 3) & 0x1f) | (((g >> 3) & 0x1f) << 5) | (((b >> 3) & 0x1f) << 10);
}

// =========================================================================
// 32x32 DS PIXEL-ART INDIAN FOOD DRAWING TOOLKIT
// =========================================================================
function createCanvas() {
  return new Uint8Array(32 * 32); // 0 = transparent
}

function setPx(c, x, y, v) {
  x = Math.round(x);
  y = Math.round(y);
  if (x >= 0 && x < 32 && y >= 0 && y < 32) c[y * 32 + x] = v & 0xf;
}

function fillEllipse(c, cx, cy, rx, ry, v) {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) {
    for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1.0) setPx(c, x, y, v);
    }
  }
}

function drawOutline(c, outlineIdx = 1) {
  const copy = new Uint8Array(c);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      if (copy[y * 32 + x] !== 0) continue;
      if (
        (x > 0 && copy[y * 32 + x - 1] !== 0) ||
        (x < 31 && copy[y * 32 + x + 1] !== 0) ||
        (y > 0 && copy[(y - 1) * 32 + x] !== 0) ||
        (y < 31 && copy[(y + 1) * 32 + x] !== 0)
      ) {
        c[y * 32 + x] = outlineIdx;
      }
    }
  }
}

// Reusable Indian Serving Vessels:
// 1) Fresh Kerala Banana Leaf (Vazhayila) base!
// Palette expects: 2=leaf dark, 3=leaf mid, 4=leaf bright, 5=leaf highlight
function drawBananaLeaf(c) {
  // Soft drop shadow at bottom (index 15 if set, or dark green)
  fillEllipse(c, 16, 22, 13.5, 6.2, 2);
  fillEllipse(c, 16, 20.5, 13.0, 5.6, 3);
  fillEllipse(c, 15.5, 19.8, 11.8, 4.6, 4);
  // Subtle banana leaf center rib & veins
  for (let x = 4; x <= 27; x++) {
    setPx(c, x, 20, 5);
    if (x % 4 === 0) {
      setPx(c, x + 1, 18, 3);
      setPx(c, x + 1, 22, 2);
    }
  }
  // Pointed leaf tip on right
  setPx(c, 29, 20, 3);
  setPx(c, 29, 21, 2);
}

// 2) Gleaming Stainless-Steel Indian Katori / Bowl!
// Palette expects: 2=steel dark, 3=steel mid, 4=steel light, 5=steel shine
function drawSteelBowl(c) {
  fillEllipse(c, 16, 21, 10.5, 6.5, 2);
  fillEllipse(c, 16, 19.5, 10.2, 5.5, 3);
  fillEllipse(c, 16, 16.5, 10.5, 4.8, 4);
  // Rim shine
  for (let x = 7; x <= 25; x++) {
    const dy = Math.round(Math.sqrt(Math.max(0, 1 - ((x - 16) / 10.5) ** 2)) * 4.5);
    setPx(c, x, 16 + dy, 5);
    if (x >= 9 && x <= 14) setPx(c, x, 22, 4);
  }
}

// 3) Traditional Brass / Terracotta Kerala Clay Chatti Bowl!
// Palette expects: 2=pot dark, 3=pot mid, 4=pot bright, 5=rim gold/shine
function drawClayBowl(c) {
  fillEllipse(c, 16, 21.5, 10.5, 6.4, 2);
  fillEllipse(c, 16, 20.0, 10.2, 5.4, 3);
  fillEllipse(c, 15, 18.5, 8.8, 4.2, 4);
  fillEllipse(c, 16, 15.5, 10.8, 4.6, 5);
}

// 4) Classic Stainless-Steel Indian Thali Plate!
function drawSteelPlate(c) {
  fillEllipse(c, 16, 21.5, 13.2, 6.2, 2);
  fillEllipse(c, 16, 20.2, 13.0, 5.6, 3);
  fillEllipse(c, 16, 19.8, 11.4, 4.6, 4);
  for (let x = 7; x <= 24; x++) setPx(c, x, 24, 5);
}

// =========================================================================
// INDIVIDUAL 32x32 INDIAN / KERALA DISH ICON GENERATORS
// =========================================================================

// 1. KERALA BEEF ROAST (Ularthiyathu) on Banana Leaf with curry leaves & fried shallots!
function makeBeefRoast() {
  const c = createCanvas();
  const pal = [
    [0,0,0], [42,16,14],
    [22,94,38], [40,148,54], [74,192,72], [134,226,104], // 2..5 banana leaf
    [62,22,16], [102,38,24], [148,62,36], [192,98,56],   // 6..9 dark spiced roast beef
    [232,36,36], [255,148,64],                           // 10 red chilli, 11 crispy coconut/spice
    [248,240,224], [214,194,166],                        // 12..13 sliced coconut / onion rings
    [28,128,44], [255,222,120],                          // 14 curry leaf, 15 shine
  ];
  drawBananaLeaf(c);
  // Mound of dark caramelized Kerala beef fry pieces
  const pieces = [[11,18,4,2.8],[16,16,5,3.2],[21,18,4,2.8],[14,20,4.5,2.5],[19,20,4,2.5],[16,13.5,3.5,2.2]];
  for (const [px,py,rx,ry] of pieces) {
    fillEllipse(c, px, py, rx, ry, 6);
    fillEllipse(c, px-0.5, py-0.6, rx-1, ry-0.8, 7);
    fillEllipse(c, px-1, py-1, Math.max(1,rx-2), Math.max(1,ry-1.4), 8);
  }
  // Crispy fried coconut slices & onion rings + fiery red chillies + green curry leaves!
  for (const [x,y] of [[12,15],[18,14],[22,17],[15,19]]) { setPx(c,x,y,12); setPx(c,x+1,y,13); }
  for (const [x,y] of [[10,19],[16,17],[20,15]]) { setPx(c,x,y,10); setPx(c,x+1,y,10); }
  for (const [x,y] of [[14,13],[19,17],[12,17],[17,20]]) { setPx(c,x,y,14); setPx(c,x+1,y-1,4); }
  drawOutline(c, 1);
  return { pixels: c, pal };
}

// 2. KERALA RED MATTA RICE in Traditional Brass / Clay Bowl!
function makeMattaRice() {
  const c = createCanvas();
  const pal = [
    [0,0,0], [52,22,16],
    [132,68,18], [186,112,32], [232,166,52], [255,216,102], // 2..5 brass uruli bowl
    [176,108,86], [206,138,114], [232,172,148], [250,214,192], // 6..9 plump rose-red Kerala Matta rice!
    [255,242,228], [24,136,48], [72,196,76], [214,40,36],   // 10 rice shine, 11..12 curry leaf, 13 chilli
    [118,52,20], [255,234,158],
  ];
  drawClayBowl(c);
  // Plump dome of reddish-pink Kerala Matta rice!
  fillEllipse(c, 16, 13.5, 9.2, 5.8, 6);
  fillEllipse(c, 16, 12.8, 8.6, 5.2, 7);
  fillEllipse(c, 15.5, 11.8, 7.6, 4.4, 8);
  // Textured individual plump matta rice grains!
  for (let y = 8; y <= 16; y += 2) {
    for (let x = 9; x <= 23; x += 2) {
      if (((x - 16) / 8) ** 2 + ((y - 12.5) / 4.5) ** 2 <= 1) {
        setPx(c, x, y, (x + y) % 4 === 0 ? 10 : 9);
        setPx(c, x + 1, y, 7);
      }
    }
  }
  // Tiny green curry leaf sprig on top!
  setPx(c, 15, 10, 11); setPx(c, 16, 9, 12); setPx(c, 17, 10, 11);
  drawOutline(c, 1);
  return { pixels: c, pal };
}

// 3. FIERY CRISPY CHICKEN 65 with Curry Leaves & Lime Wedge on Banana Leaf!
function makeChicken65() {
  const c = createCanvas();
  const pal = [
    [0,0,0], [46,14,14],
    [22,94,38], [40,148,54], [74,192,72], [134,226,104],   // 2..5 banana leaf
    [138,18,18], [196,34,24], [238,66,34], [255,126,56],   // 6..9 fiery crimson Chicken 65!
    [255,220,112], [255,248,236], [220,164,196],           // 10 lime inner, 11 onion white, 12 onion purple
    [24,118,40], [164,234,90], [255,180,82],               // 13 curry leaf, 14 lime peel, 15 crunch highlight
  ];
  drawBananaLeaf(c);
  // Fiery red crispy chicken 65 chunks piled high!
  const chunks = [[11,17.5,3.5,2.8],[16,15,4,3],[21,17,3.5,2.8],[14,19.5,3.8,2.6],[19,19.5,3.5,2.5]];
  for (const [px,py,rx,ry] of chunks) {
    fillEllipse(c, px, py, rx, ry, 6);
    fillEllipse(c, px-0.4, py-0.5, rx-0.8, ry-0.6, 7);
    fillEllipse(c, px-0.8, py-1, rx-1.6, ry-1.3, 8);
    setPx(c, px-1, py-1, 9);
  }
  // Fresh green lime wedge on left!
  fillEllipse(c, 8, 19, 2.5, 2.2, 14);
  fillEllipse(c, 8.5, 18.5, 1.8, 1.5, 10);
  // Purple-white onion ring on right!
  for (const [x,y] of [[22,19],[23,18],[24,19],[23,20]]) setPx(c,x,y,11);
  setPx(c,23,19,12);
  // Crispy fried curry leaves on top!
  for (const [x,y] of [[15,13],[16,14],[18,15],[12,16]]) { setPx(c,x,y,13); setPx(c,x+1,y,4); }
  drawOutline(c, 1);
  return { pixels: c, pal };
}

// 4. KERALA SAMBAR in Stainless-Steel Katori with Drumsticks & Curry Leaves!
function makeKeralaSambar() {
  const c = createCanvas();
  const pal = [
    [0,0,0], [42,18,14],
    [98,108,122], [148,160,174], [202,212,224], [244,248,255], // 2..5 steel katori
    [176,78,12], [218,116,16], [244,162,24], [255,204,64],     // 6..9 rich golden-orange sambar!
    [42,148,54], [96,204,76], [216,32,28], [255,232,164],      // 10..11 drumstick/coriander, 12 red chilli, 13 shallot
    [136,52,10], [255,244,210],
  ];
  drawSteelBowl(c);
  // Rich simmering golden-orange Sambar!
  fillEllipse(c, 16, 15.8, 9.2, 3.8, 6);
  fillEllipse(c, 16, 15.4, 8.6, 3.3, 7);
  fillEllipse(c, 15.5, 15.0, 7.2, 2.6, 8);
  // Floating green drumstick (muringakka) pieces + red chilli + white pearl onion!
  fillEllipse(c, 13, 15, 2.2, 1.1, 10); setPx(c, 13, 14.5, 11);
  fillEllipse(c, 19, 16, 2.0, 1.0, 10); setPx(c, 19, 15.5, 11);
  setPx(c, 16, 14, 12); setPx(c, 17, 14, 12); setPx(c, 18, 14, 12); // dried red chilli!
  setPx(c, 14, 17, 13); setPx(c, 15, 17, 13); // pearl shallot
  setPx(c, 12, 14, 9); setPx(c, 20, 15, 9);   // ghee shimmer!
  drawOutline(c, 1);
  return { pixels: c, pal };
}

// 5. GOLDEN CRISPY BONDAS / VADAS with Mint & Coconut Chutney on Banana Leaf!
function makeSeafoodBonda() {
  const c = createCanvas();
  const pal = [
    [0,0,0], [46,18,14],
    [22,94,38], [40,148,54], [74,192,72], [134,226,104],       // 2..5 banana leaf
    [136,62,16], [186,98,24], [228,142,38], [255,196,82],      // 6..9 golden crispy fried bondas!
    [244,242,226], [208,202,182], [224,62,32], [58,184,74],    // 10..11 coconut chutney, 12 red chutney, 13 mint
    [255,226,144], [104,44,12],
  ];
  drawBananaLeaf(c);
  // 3 plump golden crispy round bondas!
  for (const [bx,by] of [[11,18],[18,18.5],[14.5,14.5]]) {
    fillEllipse(c, bx, by, 4.0, 3.6, 6);
    fillEllipse(c, bx-0.4, by-0.5, 3.3, 2.9, 7);
    fillEllipse(c, bx-0.8, by-1.0, 2.3, 2.0, 8);
    setPx(c, bx-1.2, by-1.4, 9);
  }
  // White coconut chutney & red chilli chutney dollops on right!
  fillEllipse(c, 23, 19.5, 2.6, 1.8, 11);
  fillEllipse(c, 22.8, 19.0, 2.0, 1.3, 10);
  fillEllipse(c, 22, 16, 1.8, 1.2, 12);
  drawOutline(c, 1);
  return { pixels: c, pal };
}

// 6. KERALA CRISPY CUTLETS (Beef / Pork Cutlet) with Onion Rings & Chutney on Banana Leaf!
function makeKeralaCutlet(isSpicedRed = false) {
  const c = createCanvas();
  const pal = [
    [0,0,0], [46,18,14],
    [22,94,38], [40,148,54], [74,192,72], [134,226,104],       // 2..5 banana leaf
    isSpicedRed ? [118,34,18] : [132,58,18],
    isSpicedRed ? [168,58,26] : [182,92,28],
    isSpicedRed ? [214,96,38] : [224,136,44],
    [252,188,88],                                              // 6..9 crispy breaded cutlets!
    [250,244,236], [214,148,182], [224,34,34], [255,214,96],   // 10..11 onion rings, 12 tomato ketchup, 13 crumb
    [32,138,48], [255,240,200],
  ];
  drawBananaLeaf(c);
  // Two oval crispy breaded Kerala cutlets!
  for (const [cx,cy] of [[12,18],[19,16.5]]) {
    fillEllipse(c, cx, cy, 5.2, 3.2, 6);
    fillEllipse(c, cx-0.4, cy-0.5, 4.4, 2.6, 7);
    fillEllipse(c, cx-0.8, cy-0.9, 3.4, 1.8, 8);
    // Crispy breadcrumb speckles
    setPx(c, cx-1, cy-1, 9); setPx(c, cx+1, cy, 9); setPx(c, cx-2, cy, 13);
  }
  // Tomato ketchup dab & sliced onion rings!
  fillEllipse(c, 24, 20, 2.2, 1.5, 12);
  setPx(c, 9, 14, 10); setPx(c, 10, 13, 11); setPx(c, 11, 14, 10); setPx(c, 10, 15, 10);
  drawOutline(c, 1);
  return { pixels: c, pal };
}

// 7. SOUTH INDIAN VEG UTTAPAM on Banana Leaf with Coconut & Tomato Chutneys!
function makeVegUttapam() {
  const c = createCanvas();
  const pal = [
    [0,0,0], [46,18,14],
    [22,94,38], [40,148,54], [74,192,72], [134,226,104],       // 2..5 banana leaf
    [176,112,38], [218,158,64], [244,202,112], [255,232,164],  // 6..9 golden crisp uttapam!
    [226,38,32], [255,250,238], [32,158,52], [238,128,28],     // 10 tomato, 11 onion/coconut chutney, 12 coriander, 13 sambar
    [142,82,24], [255,244,214],
  ];
  drawBananaLeaf(c);
  // Thick round golden-brown crispy Uttapam pancake!
  fillEllipse(c, 14, 18.5, 8.8, 5.0, 6);
  fillEllipse(c, 14, 17.8, 8.2, 4.5, 7);
  fillEllipse(c, 13.8, 17.3, 7.2, 3.8, 8);
  fillEllipse(c, 13.5, 17.0, 5.6, 2.8, 9);
  // Colorful Uttapam toppings: diced red tomato, white onion, bright green coriander!
  for (const [x,y] of [[11,16],[15,18],[18,16],[13,19]]) setPx(c, x, y, 10);
  for (const [x,y] of [[13,16],[16,15],[12,18],[17,18]]) setPx(c, x, y, 11);
  for (const [x,y] of [[14,17],[10,17],[16,17],[15,19]]) setPx(c, x, y, 12);
  // White coconut chutney & orange sambar cups on right!
  fillEllipse(c, 24.5, 19.5, 2.5, 1.8, 11);
  fillEllipse(c, 24, 16, 2.2, 1.5, 13);
  drawOutline(c, 1);
  return { pixels: c, pal };
}

// 8. INDIAN STREET-STYLE MASALA NOODLES / MASALA MAGGI in Steel Bowl!
function makeMasalaNoodles(isMaggi = false) {
  const c = createCanvas();
  const pal = [
    [0,0,0], [46,16,14],
    [98,108,122], [148,160,174], [202,212,224], [244,248,255], // 2..5 steel plate/bowl
    isMaggi ? [184,118,14] : [178,42,18],
    isMaggi ? [232,164,24] : [224,78,24],
    isMaggi ? [255,208,58] : [248,128,38],
    [255,234,112],                                             // 6..9 spiced masala noodles!
    [36,166,56], [96,216,84], [224,28,28], [255,250,236],      // 10..11 green peas/spring onion, 12 red chilli, 13 steam
    [136,28,14], [255,212,96],
  ];
  if (isMaggi) drawSteelBowl(c);
  else drawSteelPlate(c);
  // Mound of wavy spiced masala noodles!
  const cy = isMaggi ? 14.5 : 17.5;
  fillEllipse(c, 16, cy, 9.2, 5.0, 6);
  fillEllipse(c, 16, cy - 0.6, 8.6, 4.4, 7);
  // Wavy noodle strands
  for (let y = Math.round(cy - 4); y <= Math.round(cy + 3); y += 2) {
    for (let x = 9; x <= 23; x++) {
      const waveY = y + ((x % 4 < 2) ? 0 : 1);
      if (((x - 16) / 8.5) ** 2 + ((waveY - cy) / 4.2) ** 2 <= 1) {
        setPx(c, x, waveY, (x % 3 === 0) ? 9 : 8);
      }
    }
  }
  // Green peas / spring onions & red chilli flecks!
  for (const [x,y] of [[12,cy-1],[16,cy-2],[20,cy],[14,cy+1],[18,cy-1]]) { setPx(c,x,y,10); setPx(c,x,y-1,11); }
  for (const [x,y] of [[13,cy],[17,cy+1],[19,cy-2]]) setPx(c,x,y,12);
  drawOutline(c, 1);
  return { pixels: c, pal };
}

// 9. ALOO CHAAT in Terracotta Bowl with Golden Sev, Pomegranate & Chutney!
function makeAlooChaat() {
  const c = createCanvas();
  const pal = [
    [0,0,0], [48,18,14],
    [138,56,28], [186,84,42], [222,118,64], [244,162,102],     // 2..5 terracotta chaat kulhad/bowl
    [186,126,38], [234,178,64], [255,218,92], [255,238,142],   // 6..9 spiced potato & golden sev!
    [216,24,52], [44,168,58], [252,248,236], [136,42,18],      // 10 ruby pomegranate, 11 mint chutney, 12 dahi yogurt, 13 tamarind
    [255,142,48], [255,244,200],
  ];
  drawClayBowl(c);
  // Spiced golden potato chunks & crispy yellow sev!
  fillEllipse(c, 16, 14.5, 9.2, 4.8, 6);
  fillEllipse(c, 16, 13.8, 8.6, 4.2, 7);
  fillEllipse(c, 15.5, 13.2, 7.2, 3.4, 8);
  // White dahi drizzle, green mint chutney, ruby pomegranate seeds & golden sev!
  for (const [x,y] of [[12,13],[13,12],[18,13],[19,14]]) setPx(c,x,y,12);
  for (const [x,y] of [[15,12],[16,13],[17,12],[14,14]]) setPx(c,x,y,11);
  for (const [x,y] of [[11,14],[15,15],[19,12],[21,14],[13,11],[17,15]]) setPx(c,x,y,10);
  for (const [x,y] of [[10,13],[14,12],[18,14],[20,13],[16,11]]) setPx(c,x,y,9);
  drawOutline(c, 1);
  return { pixels: c, pal };
}

// 10. KOZHUKATTA (Steamed Kerala Rice Dumplings) on Banana Leaf! (Replaces triangular nori Onigiri!)
function makeKozhukatta() {
  const c = createCanvas();
  const pal = [
    [0,0,0], [46,18,14],
    [22,94,38], [40,148,54], [74,192,72], [134,226,104],       // 2..5 banana leaf
    [194,186,174], [224,218,208], [244,240,234], [255,255,252],// 6..9 pearly white steamed kozhukatta!
    [164,94,38], [218,148,72], [244,216,144], [255,255,255],   // 10..12 jaggery coconut filling peek
    [32,126,46], [236,226,214],
  ];
  drawBananaLeaf(c);
  // 3 plump pearly steamed Kozhukatta balls!
  for (const [kx,ky] of [[11.5,18],[19.5,18],[15.5,14]]) {
    fillEllipse(c, kx, ky, 4.2, 3.8, 6);
    fillEllipse(c, kx-0.4, ky-0.5, 3.6, 3.2, 7);
    fillEllipse(c, kx-0.8, ky-1.0, 2.6, 2.2, 8);
    setPx(c, kx-1.2, ky-1.4, 9);
  }
  drawOutline(c, 1);
  return { pixels: c, pal };
}

// 11. KERALA AYALA FISH FRY (Whole Spiced Fried Mackerel on Banana Leaf with Lime!)
function makeAyalaFishFry() {
  const c = createCanvas();
  const pal = [
    [0,0,0], [46,14,14],
    [22,94,38], [40,148,54], [74,192,72], [134,226,104],       // 2..5 banana leaf
    [122,26,16], [178,44,20], [224,82,28], [252,146,56],       // 6..9 spicy crimson-masala roasted fish!
    [255,222,96], [156,232,88], [250,244,236], [218,148,184],  // 10..11 lime wedge, 12..13 onion rings
    [26,118,40], [72,18,14],
  ];
  drawBananaLeaf(c);
  // Whole spiced fish diagonally across the banana leaf!
  fillEllipse(c, 15.5, 17.5, 8.8, 3.6, 6);
  fillEllipse(c, 15.0, 17.0, 7.8, 2.9, 7);
  fillEllipse(c, 14.5, 16.5, 6.2, 2.0, 8);
  // Tail fin on right
  for (let dy = -3; dy <= 3; dy++) { setPx(c, 24, 17 + dy, 6); setPx(c, 25, 17 + dy, 7); }
  // Diagonal masala score marks on fish body!
  for (const sx of [12, 15, 18]) { setPx(c, sx, 16, 15); setPx(c, sx+1, 17, 15); setPx(c, sx+2, 18, 15); }
  setPx(c, 9, 17, 12); // fish eye
  // Lime wedge & onion ring garnish!
  fillEllipse(c, 11, 21, 2.2, 1.5, 11); setPx(c, 11, 20.5, 10);
  setPx(c, 20, 13, 12); setPx(c, 21, 14, 13); setPx(c, 19, 14, 12);
  drawOutline(c, 1);
  return { pixels: c, pal };
}

// 12. CHICKEN BIRYANI / PRAWN BIRYANI in Brass Handi with Saffron Rice & Egg!
function makeBiryani(isPrawn = false) {
  const c = createCanvas();
  const pal = [
    [0,0,0], [48,18,14],
    [136,72,18], [192,118,32], [238,172,54], [255,220,108],    // 2..5 brass biryani handi
    [224,154,28], [248,196,52], [255,232,124], [255,248,218],  // 6..9 saffron-and-white biryani rice!
    isPrawn ? [232,68,38] : [148,46,20],
    isPrawn ? [255,134,68] : [196,82,32],                      // 10..11 spiced chicken / prawn pieces
    [42,162,56], [104,48,18], [255,255,255], [244,186,28],     // 12 mint, 13 fried birista onions, 14 boiled egg white, 15 yolk
  ];
  drawClayBowl(c);
  // Fluffy saffron & white long-grain biryani mound!
  fillEllipse(c, 16, 13.5, 9.4, 5.6, 6);
  fillEllipse(c, 16, 12.8, 8.8, 5.0, 7);
  fillEllipse(c, 15.5, 12.0, 7.6, 4.2, 8);
  // Saffron + white grain contrast + crispy brown birista onions!
  for (let y = 9; y <= 16; y += 2) {
    for (let x = 9; x <= 23; x += 2) {
      if (((x - 16) / 8.2) ** 2 + ((y - 12.5) / 4.4) ** 2 <= 1) {
        setPx(c, x, y, (x + y) % 3 === 0 ? 9 : 8);
        if ((x * 3 + y) % 5 === 0) setPx(c, x + 1, y, 13);
      }
    }
  }
  // Spiced meat/prawn pieces + half boiled egg + mint leaves!
  fillEllipse(c, 12, 13, 2.5, 1.8, 10); setPx(c, 11.5, 12.5, 11);
  fillEllipse(c, 19.5, 13.5, 2.4, 1.8, 14); setPx(c, 19.5, 13.5, 15); // boiled egg half!
  setPx(c, 15, 10, 12); setPx(c, 16, 9, 12); setPx(c, 17, 10, 12);
  drawOutline(c, 1);
  return { pixels: c, pal };
}

// 13. BOMBAY MASALA TOAST SANDWICH (Golden Grilled Triangular Sandwich with Green Chutney!)
function makeBombayToast() {
  const c = createCanvas();
  const pal = [
    [0,0,0], [46,18,14],
    [98,108,122], [148,160,174], [202,212,224], [244,248,255], // 2..5 steel plate
    [146,72,18], [198,118,32], [238,168,58], [255,214,104],    // 6..9 toasted golden grill bread!
    [48,176,62], [224,38,34], [255,232,124], [116,52,14],      // 10 mint chutney, 11 tomato, 12 cheese/potato, 13 grill marks
    [255,244,210], [82,36,12],
  ];
  drawSteelPlate(c);
  // Two crisp triangular grilled Bombay sandwiches!
  for (let dy = 0; dy <= 10; dy++) {
    const halfW = Math.round(dy * 0.85);
    for (let dx = -halfW; dx <= halfW; dx++) {
      const y = 10 + dy, x = 15 + dx;
      const isCrust = (dy === 10 || Math.abs(dx) >= halfW - 1);
      const isGrill = (dy % 3 === 0 && !isCrust);
      setPx(c, x, y, isCrust ? 6 : (isGrill ? 7 : 8));
    }
  }
  // Visible green chutney & tomato layers along bottom edge!
  for (let x = 9; x <= 21; x++) {
    setPx(c, x, 20, x % 2 === 0 ? 10 : 11);
    setPx(c, x, 21, 12);
  }
  // Chutney dip on side
  fillEllipse(c, 24, 20, 2.0, 1.4, 10);
  drawOutline(c, 1);
  return { pixels: c, pal };
}

// 14. TANDOORI PANEER PIZZA on Wooden/Steel Tray!
function makeTandooriPizza() {
  const c = createCanvas();
  const pal = [
    [0,0,0], [46,18,14],
    [98,108,122], [148,160,174], [202,212,224], [244,248,255], // 2..5 steel tray
    [168,94,28], [222,148,54], [255,214,82], [255,238,144],    // 6..9 crust & melted cheese
    [214,38,24], [252,244,220], [42,168,56], [198,64,22],      // 10 red tikka sauce, 11 paneer cubes, 12 capsicum, 13 tikka cube
    [132,68,18], [255,250,234],
  ];
  drawSteelPlate(c);
  fillEllipse(c, 16, 18.5, 10.0, 5.2, 6);
  fillEllipse(c, 16, 18.0, 9.2, 4.6, 7);
  fillEllipse(c, 16, 17.8, 7.8, 3.8, 10);
  fillEllipse(c, 16, 17.6, 7.0, 3.2, 8);
  // Paneer tikka cubes + green capsicum + red masala!
  for (const [x,y] of [[12,17],[16,16],[20,17],[14,19],[18,19]]) { setPx(c,x,y,13); setPx(c,x+1,y,11); }
  for (const [x,y] of [[14,16],[18,17],[15,18],[12,19]]) setPx(c,x,y,12);
  drawOutline(c, 1);
  return { pixels: c, pal };
}

// 15. PATHIRI / APPAM (Soft White Kerala Lace-Edged Appam with Curry Bowl on Banana Leaf!)
function makeAppam() {
  const c = createCanvas();
  const pal = [
    [0,0,0], [46,18,14],
    [22,94,38], [40,148,54], [74,192,72], [134,226,104],       // 2..5 banana leaf
    [186,138,68], [226,196,134], [246,240,224], [255,255,248], // 6..9 crispy golden-edged white Kerala Appam!
    [176,72,22], [226,118,32], [255,184,72], [244,244,244],    // 10..12 curry/stew cup
    [152,102,42], [255,255,255],
  ];
  drawBananaLeaf(c);
  // Crisp golden lacy Appam rim + soft fluffy white center!
  fillEllipse(c, 14, 18.5, 8.5, 4.8, 6);
  fillEllipse(c, 14, 18.0, 7.6, 4.2, 7);
  fillEllipse(c, 14, 17.8, 6.2, 3.4, 8);
  fillEllipse(c, 14, 17.6, 4.2, 2.4, 9);
  // Small curry bowl beside the appam!
  fillEllipse(c, 23.5, 18, 3.2, 2.4, 10);
  fillEllipse(c, 23.5, 17.5, 2.5, 1.7, 11);
  setPx(c, 23, 17, 12);
  drawOutline(c, 1);
  return { pixels: c, pal };
}

// =========================================================================
// WRITE 32x32 4BPP LINEAR NCBR ICON + DEDICATED 16-COLOR NCLR BANK
// =========================================================================
function writeFoodIcon(rom, ncbrOff, nclrOff, ncerOff, bankIdx, { pixels, pal }) {
  const kebc = ncerOff + 16;
  const numBanks = rom.readUInt16LE(kebc + 8);
  const bankEntrySize = rom.readUInt16LE(kebc + 10) === 1 ? 16 : 8;
  const bankDataOff = kebc + 8 + rom.readUInt32LE(kebc + 12);
  const blockSize = rom.readUInt32LE(kebc + 16);

  const entryOff = bankDataOff + bankIdx * bankEntrySize;
  const oamOff = bankDataOff + numBanks * bankEntrySize + rom.readUInt32LE(entryOff + 4);
  const a2 = rom.readUInt16LE(oamOff + 4);
  const tid = (a2 & 0x3ff) << blockSize;
  const pb = (a2 >> 12) & 0xf;

  // 1. Write 16-color palette into dedicated palette bank `pb`
  const palOff = nclrOff + 40 + pb * 32;
  for (let i = 1; i < 16; i++) {
    const [r, g, b] = pal[i] || [0, 0, 0];
    rom.writeUInt16LE(rgbToBgr555(r, g, b), palOff + i * 2);
  }

  // 2. Write 32x32 linear 4bpp pixels (512 bytes) into NCBR at tile offset `tid * 32`
  const baseOff = ncbrOff + 48 + tid * 32;
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x += 2) {
      const p0 = pixels[y * 32 + x] & 0xf;
      const p1 = pixels[y * 32 + x + 1] & 0xf;
      rom[baseOff + ((y * 32 + x) >> 1)] = p0 | (p1 << 4);
    }
  }
}

// Also update finished-dish photo menu_000a (Matta Rice): tint white rice -> Kerala Red Matta Rice!
function patchFinishedRicePhoto(rom) {
  // menu_000a.NCLR @ 0x449c00 (8bpp, 256 colors) — warm up pure-white rice shades slightly rosy-tan for Matta Rice
  // and replace pink chopsticks in menu_000a if desired, keeping table gingham intact.
  const nclrOff = 0x449c00;
  for (let i = 1; i < 256; i++) {
    const c = rom.readUInt16LE(nclrOff + 40 + i * 2);
    const r = ((c & 31) * 255 / 31) | 0;
    const g = (((c >> 5) & 31) * 255 / 31) | 0;
    const b = (((c >> 10) & 31) * 255 / 31) | 0;
    // Neutral grayish-white rice shades (not bright pink gingham where r > g+25)
    if (r > 165 && Math.abs(r - g) < 16 && Math.abs(g - b) < 18 && r < 245) {
      const nr = Math.min(255, r);
      const ng = Math.max(0, Math.round(g * 0.80));
      const nb = Math.max(0, Math.round(b * 0.72));
      rom.writeUInt16LE(rgbToBgr555(nr, ng, nb), nclrOff + 40 + i * 2);
    }
  }
}

export function patchIndianFoodIcons(rom) {
  const OJ1 = [0x992e00, 0x995200, 0x995000];
  const OJ2 = [0x995800, 0x997c00, 0x997a00];
  const OJ3 = [0x998200, 0x99a400, 0x99a200];
  const OJ4 = [0x99aa00, 0x99cc00, 0x99ca00];
  const OJ5 = [0x99d200, 0x99f200, 0x99f000];

  const patches = [
    // === ALL 10 PAGE-1 STARTER DISHES (immediately visible in Menu!) ===
    [OJ3, 11, makeBeefRoast()],         // Beef Roast (was Beef steak)
    [OJ4, 11, makeSeafoodBonda()],      // Seafood Bonda (was Takoyaki)
    [OJ1, 0,  makeMattaRice()],         // Matta Rice (was Boiled rice)
    [OJ3, 5,  makeChicken65()],         // Chicken 65 (was Fried chicken)
    [OJ4, 1,  makeAlooChaat()],         // Aloo Chaat (was Potato salad)
    [OJ1, 13, makeKeralaCutlet(false)], // Pork Cutlet (was Tonkatsu)
    [OJ2, 0,  makeKeralaCutlet(true)],  // Beef Cutlet (was Salisbury steak)
    [OJ1, 4,  makeKeralaSambar()],      // Kerala Sambar (was Miso soup)
    [OJ4, 10, makeVegUttapam()],        // Veg Uttapam (was Okonomiyaki)
    [OJ4, 5,  makeMasalaNoodles(false)],// Masala Noodles (was Spaghetti Neapolitan)

    // === ADDITIONAL KEY INDIAN / KERALA DISHES ACROSS PAGES 2–5 ===
    [OJ1, 1,  makeAppam()],             // Pathiri / Appam (was Mochi with chopsticks!)
    [OJ1, 5,  makeKeralaSambar()],      // Kerala Pork Stew / soup bowl
    [OJ1, 6,  makeBiryani(false)],      // Masala Rice / Biryani
    [OJ1, 7,  makeBiryani(false)],      // Crab Biryani
    [OJ1, 8,  makeBiryani(true)],       // Prawn Fried Rice / Biryani
    [OJ1, 9,  makeBiryani(false)],      // Chicken Biryani
    [OJ3, 12, makeBeefRoast()],         // Beef Pepper Fry
    [OJ4, 6,  makeMasalaNoodles(false)],// Keema Noodles
    [OJ4, 7,  makeMasalaNoodles(false)],// Prawn Noodles
    [OJ4, 12, makeMasalaNoodles(true)], // Masala Maggi (was Japanese cup noodle!)
    [OJ5, 0,  makeBombayToast()],       // Bombay Toast (was triangular white sandwich)
    [OJ5, 2,  makeTandooriPizza()],     // Tandoori Pizza
    [OJ5, 7,  makeMasalaNoodles(false)],// Hakka/Desi Noodles (was Soba bamboo mat!)
    [OJ5, 11, makeAyalaFishFry()],      // Ayala Fish Fry (whole Kerala spiced mackerel!)
    [OJ5, 13, makeKozhukatta()],        // Kozhukatta (was triangular nori Onigiri!)
  ];

  for (const [sheet, bankIdx, art] of patches) {
    writeFoodIcon(rom, sheet[0], sheet[1], sheet[2], bankIdx, art);
  }

  patchFinishedRicePhoto(rom);
  console.log(`Replaced ${patches.length} menu dish icons with custom 32x32 Indian/Kerala pixel art!`);
}

// Preview generator when run directly
if (process.argv[1] && process.argv[1].endsWith('patch-foods.mjs')) {
  const rom = Buffer.from(fs.readFileSync(process.env.BASE_ROM_PATH || 'public/rom/cooking_maamen.nds'));
  patchIndianFoodIcons(rom);

  const outDir = '../assets/dishes';
  fs.mkdirSync(outDir, { recursive: true });

  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0); const t = Buffer.from(type, 'ascii'); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(Buffer.concat([t, data])), 0); return Buffer.concat([len, t, data, c]); };
  const writePng = (filePath, w, h, rgba) => {
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
    const raw = Buffer.alloc(h * (1 + w * 4));
    for (let y = 0; y < h; y++) { raw[y * (1 + w * 4)] = 0; rgba.copy(raw, y * (1 + w * 4) + 1, y * w * 4, (y + 1) * w * 4); }
    fs.writeFileSync(filePath, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
  };

  // Render the exact 10 Page-1 Starter Dishes in a 5x2 Menu Shelf layout at 2x zoom!
  const starterList = [
    [0x998200, 0x99a400, 0x99a200, 11], // Beef Roast
    [0x99aa00, 0x99cc00, 0x99ca00, 11], // Seafood Bonda
    [0x992e00, 0x995200, 0x995000, 0],  // Matta Rice
    [0x998200, 0x99a400, 0x99a200, 5],  // Chicken 65
    [0x99aa00, 0x99cc00, 0x99ca00, 1],  // Aloo Chaat
    [0x992e00, 0x995200, 0x995000, 13], // Pork Cutlet
    [0x995800, 0x997c00, 0x997a00, 0],  // Beef Cutlet
    [0x992e00, 0x995200, 0x995000, 4],  // Kerala Sambar
    [0x99aa00, 0x99cc00, 0x99ca00, 10], // Veg Uttapam
    [0x99aa00, 0x99cc00, 0x99ca00, 5],  // Masala Noodles
  ];

  const cols = 5, rows = 2, scale = 2, cell = 44 * scale;
  const W = cols * cell, H = rows * cell;
  const rgba = Buffer.alloc(W * H * 4);
  // Warm yellow-pink shelf preview background
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const isShelf = (y % cell) > cell - 22;
    rgba[i] = isShelf ? 255 : 255;
    rgba[i + 1] = isShelf ? 204 : 244;
    rgba[i + 2] = isShelf ? 222 : 168;
    rgba[i + 3] = 255;
  }

  starterList.forEach(([ncbrOff, nclrOff, ncerOff, bankIdx], idx) => {
    const kebc = ncerOff + 16;
    const numBanks = rom.readUInt16LE(kebc + 8);
    const bankDataOff = kebc + 8 + rom.readUInt32LE(kebc + 12);
    const blockSize = rom.readUInt32LE(kebc + 16);
    const entryOff = bankDataOff + bankIdx * 16;
    const oamOff = bankDataOff + numBanks * 16 + rom.readUInt32LE(entryOff + 4);
    const a2 = rom.readUInt16LE(oamOff + 4);
    const tid = (a2 & 0x3ff) << blockSize;
    const pb = (a2 >> 12) & 0xf;
    const palOff = nclrOff + 40 + pb * 32;
    const baseOff = ncbrOff + 48 + tid * 32;

    const ox = (idx % cols) * cell + 6 * scale;
    const oy = Math.floor(idx / cols) * cell + 8 * scale;

    for (let py = 0; py < 32; py++) for (let px = 0; px < 32; px++) {
      const byte = rom[baseOff + ((py * 32 + px) >> 1)];
      const nib = (px & 1) ? (byte >> 4) : (byte & 0xf);
      if (nib === 0) continue;
      const c = rom.readUInt16LE(palOff + nib * 2);
      const r = ((c & 31) * 255 / 31) | 0, g = (((c >> 5) & 31) * 255 / 31) | 0, b = (((c >> 10) & 31) * 255 / 31) | 0;
      for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) {
        const di = ((oy + py * scale + sy) * W + (ox + px * scale + sx)) * 4;
        rgba[di] = r; rgba[di + 1] = g; rgba[di + 2] = b; rgba[di + 3] = 255;
      }
    }
  });

  writePng(outDir + '/indian_shelf_preview.png', W, H, rgba);
  console.log('Shelf preview written to', outDir + '/indian_shelf_preview.png');
}
