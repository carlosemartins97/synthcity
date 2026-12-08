import {
  Group,
  Mesh,
  BoxGeometry,
  CylinderGeometry,
  PlaneGeometry,
  TorusGeometry,
  MeshPhongMaterial,
  MeshBasicMaterial,
  PointLight,
  CanvasTexture,
  SRGBColorSpace,
  DoubleSide
} from 'three';

// Procedural high-detail Cyberpunk Rooftop Shop & Landing Pad builder
// Calibrated specifically for SynthCity's strong night UnrealBloomPass (strength = 7.0)
// using dark architectural surfaces + controlled emissiveMap intensities (0.14 - 0.42).

function createHelipadTexture(cfg) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Dark weathered concrete/tarmac base
  ctx.fillStyle = '#0e1320';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle concrete panel grid lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 2;
  for (let i = 64; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0); ctx.lineTo(i, 512);
    ctx.moveTo(0, i); ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Outer dashed safety border
  ctx.strokeStyle = cfg.cssColor;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 6;
  ctx.setLineDash([28, 16]);
  ctx.strokeRect(24, 24, 464, 464);
  ctx.setLineDash([]);

  // Corner hazard brackets (amber)
  ctx.strokeStyle = '#d49a2a';
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 10;
  const corners = [
    [24, 24, 1, 1],
    [488, 24, -1, 1],
    [24, 488, 1, -1],
    [488, 488, -1, -1]
  ];
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * 48, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + sy * 48);
    ctx.stroke();
  }

  // Central landing circle
  ctx.strokeStyle = cfg.cssColor;
  ctx.globalAlpha = 0.72;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(256, 256, 138, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.45;
  ctx.beginPath();
  ctx.arc(256, 256, 152, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp "H" parking emblem
  ctx.fillStyle = cfg.cssColor;
  ctx.globalAlpha = 0.78;
  ctx.fillRect(198, 178, 24, 156);
  ctx.fillRect(290, 178, 24, 156);
  ctx.fillRect(198, 244, 116, 24);

  // Stencil labels
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = '#c8d8e8';
  ctx.font = 'bold 22px "Share Tech Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SKY-DOCK // PARK HERE', 256, 74);
  ctx.fillText('DRIVE-THRU · REPAIR', 256, 456);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function createMainSignTexture(cfg) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 224;
  const ctx = canvas.getContext('2d');

  // Deep matte dark signboard backing
  ctx.fillStyle = '#060a14';
  ctx.fillRect(0, 0, 1024, 224);

  // Subtle horizontal scanlines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let y = 0; y < 224; y += 6) {
    ctx.fillRect(0, y, 1024, 2);
  }

  // Outer neon frame
  ctx.strokeStyle = cfg.cssColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 1000, 200);

  // Inner thin accent frame
  ctx.strokeStyle = '#d49a2a';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, 976, 176);

  // Left stylized icon emblem per district
  ctx.save();
  ctx.translate(112, 112);
  ctx.strokeStyle = cfg.cssColor;
  ctx.fillStyle = cfg.cssColor;
  ctx.lineWidth = 5;
  if (cfg.id === 'dock_core' || cfg.id === 'dock_crimson') {
    // Stylized neon Ramen / Noodle bowl + chopsticks
    ctx.beginPath();
    ctx.arc(0, 14, 42, 0, Math.PI);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-48, 14); ctx.lineTo(48, 14);
    ctx.moveTo(-18, -10); ctx.lineTo(36, -42);
    ctx.moveTo(-8, -4); ctx.lineTo(42, -26);
    ctx.stroke();
    // Steam wisps
    ctx.strokeStyle = '#e0a848';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-24, -18); ctx.quadraticCurveTo(-30, -34, -20, -48);
    ctx.moveTo(0, -24); ctx.quadraticCurveTo(-6, -40, 4, -52);
    ctx.stroke();
  } else if (cfg.id === 'dock_emerald') {
    // Steaming Espresso cup
    ctx.strokeRect(-32, -10, 56, 48);
    ctx.beginPath();
    ctx.arc(24, 14, 16, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-42, 46); ctx.lineTo(36, 46);
    ctx.stroke();
    ctx.strokeStyle = '#e0a848';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-12, -22); ctx.quadraticCurveTo(-18, -36, -8, -48);
    ctx.moveTo(8, -22); ctx.quadraticCurveTo(2, -36, 12, -48);
    ctx.stroke();
  } else {
    // Garage Wrench + Bolt
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e0a848';
    ctx.beginPath();
    ctx.moveTo(6, -30);
    ctx.lineTo(-18, 4);
    ctx.lineTo(-2, 4);
    ctx.lineTo(-8, 30);
    ctx.lineTo(18, -4);
    ctx.lineTo(2, -4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Main Shop Name
  ctx.fillStyle = cfg.cssColor;
  ctx.font = 'bold 64px "Share Tech Mono", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(cfg.name, 200, 88);

  // Subtitle + Japanese cyberpunk flavor tag
  const jpTags = {
    dock_core: 'ラーメン · 24H',
    dock_emerald: 'コーヒー · 24H',
    dock_crimson: '麺バー · 24H',
    dock_violet: '修理ドック · 24H'
  };
  ctx.fillStyle = '#e0a848';
  ctx.font = 'bold 30px "Share Tech Mono", monospace';
  ctx.fillText(`${cfg.subtitle}   //   ${jpTags[cfg.id] || '24H'}`, 202, 156);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function createStorefrontWindowTexture(cfg) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  // Warm inviting interior glow gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, '#1a1420');
  grad.addColorStop(0.45, '#3b2416');
  grad.addColorStop(1, '#120d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 160);

  // Back wall menu monitors
  ctx.fillStyle = '#09121e';
  ctx.fillRect(36, 22, 120, 44);
  ctx.fillRect(196, 22, 120, 44);
  ctx.fillRect(356, 22, 120, 44);
  ctx.strokeStyle = cfg.cssColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 22, 120, 44);
  ctx.strokeRect(196, 22, 120, 44);
  ctx.strokeRect(356, 22, 120, 44);

  // Menu lines inside screens
  ctx.fillStyle = cfg.cssColor;
  ctx.globalAlpha = 0.7;
  for (const bx of [46, 206, 366]) {
    ctx.fillRect(bx, 32, 72, 4);
    ctx.fillRect(bx, 42, 92, 4);
    ctx.fillRect(bx, 52, 58, 4);
  }
  ctx.globalAlpha = 1;

  // Warm interior pendant lamps
  ctx.fillStyle = '#d49a42';
  for (let x = 80; x <= 440; x += 90) {
    ctx.fillRect(x - 10, 0, 20, 8);
    ctx.beginPath();
    ctx.arc(x, 12, 7, 0, Math.PI);
    ctx.fill();
  }

  // Shelves & glowing bottles/cups
  ctx.fillStyle = '#1b1622';
  ctx.fillRect(20, 86, 472, 6);
  for (let x = 35; x < 480; x += 22) {
    ctx.fillStyle = (x % 44 === 0) ? cfg.cssColor : '#c98838';
    ctx.globalAlpha = 0.65;
    ctx.fillRect(x, 70, 9, 16);
  }
  ctx.globalAlpha = 1;

  // Service counter top & dark window mullions
  ctx.fillStyle = '#141824';
  ctx.fillRect(0, 124, 512, 36);
  ctx.fillStyle = '#0a0e18';
  ctx.fillRect(0, 0, 10, 160);
  ctx.fillRect(168, 0, 8, 160);
  ctx.fillRect(336, 0, 8, 160);
  ctx.fillRect(502, 0, 10, 160);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function createBladeSignTexture(cfg) {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, 160, 512);

  ctx.strokeStyle = cfg.cssColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 144, 496);

  // Vertical letters: S K Y - D O C K
  const letters = ['S', 'K', 'Y', '·', 'D', 'O', 'C', 'K'];
  ctx.fillStyle = cfg.cssColor;
  ctx.font = 'bold 42px "Share Tech Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < letters.length; i++) {
    ctx.fillText(letters[i], 80, 52 + i * 48);
  }

  // Bottom "OPEN 24H" amber pill
  ctx.fillStyle = '#d49a2a';
  ctx.fillRect(20, 444, 120, 40);
  ctx.fillStyle = '#070b14';
  ctx.font = 'bold 22px "Share Tech Mono", monospace';
  ctx.fillText('OPEN 24H', 80, 465);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function createVendingTexture(cfg) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#0e1422';
  ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = cfg.cssColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 116, 244);

  // Drink display rows
  for (let r = 0; r < 4; r++) {
    ctx.fillStyle = '#182438';
    ctx.fillRect(16, 20 + r * 36, 96, 26);
    for (let c = 0; c < 5; c++) {
      ctx.fillStyle = (c + r) % 2 === 0 ? cfg.cssColor : '#d49a2a';
      ctx.globalAlpha = 0.7;
      ctx.fillRect(22 + c * 18, 26 + r * 36, 10, 16);
    }
    ctx.globalAlpha = 1;
  }

  // Dispenser slot
  ctx.fillStyle = '#050810';
  ctx.fillRect(20, 184, 88, 46);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export function buildSkyDockShop(cfg) {
  const group = new Group();
  // Base sits directly on the 52m rooftop of the dedicated low-rise building
  group.position.set(cfg.x, 52.05, cfg.z);

  // Shared dark metallic/architectural materials (never self-bloom!)
  const darkMetalMat = new MeshPhongMaterial({ color: 0x151c2c, shininess: 22 });
  const roofTrimMat = new MeshPhongMaterial({ color: 0x202a40, shininess: 30 });
  const awningMat = new MeshPhongMaterial({ color: 0x1b2234, shininess: 12 });
  const crateMat = new MeshPhongMaterial({ color: 0x232a38, shininess: 10 });

  /* --- 1. PAINTED ROOFTOP HELIPAD & PARKING DECK --- */
  const padTex = createHelipadTexture(cfg);
  const padMat = new MeshPhongMaterial({
    map: padTex,
    emissive: 0xffffff,
    emissiveMap: padTex,
    emissiveIntensity: 0.14, // crisp & legible at night, zero bloom glare!
    shininess: 8
  });
  const padMesh = new Mesh(new PlaneGeometry(54, 54), padMat);
  padMesh.rotation.x = -Math.PI / 2;
  padMesh.position.set(0, 0.15, 14);
  group.add(padMesh);

  // 4 discreet corner runway bollard lights (tiny blinking beacons, never blinding)
  const strobeMats = [];
  const postGeo = new CylinderGeometry(0.32, 0.42, 2.2, 8);
  const bulbGeo = new CylinderGeometry(0.36, 0.36, 0.55, 8);
  const padCorners = [
    [-25, 14 - 25],
    [25, 14 - 25],
    [-25, 14 + 25],
    [25, 14 + 25]
  ];
  for (let i = 0; i < padCorners.length; i++) {
    const [px, pz] = padCorners[i];
    const post = new Mesh(postGeo, darkMetalMat);
    post.position.set(px, 1.1, pz);
    group.add(post);

    const bulbMat = new MeshBasicMaterial({
      color: cfg.colorHex,
      transparent: true,
      opacity: 0.35
    });
    const bulb = new Mesh(bulbGeo, bulbMat);
    bulb.position.set(px, 2.3, pz);
    group.add(bulb);
    strobeMats.push(bulbMat);
  }

  /* --- 2. CYBERPUNK ROOFTOP SHOP / KIOSK BUILDING --- */
  const shopZ = -24;

  // Main kiosk structure
  const shopBody = new Mesh(new BoxGeometry(36, 11, 15), darkMetalMat);
  shopBody.position.set(0, 5.5, shopZ);
  group.add(shopBody);

  // Raised roof overhang cap
  const shopRoof = new Mesh(new BoxGeometry(38, 1.4, 17), roofTrimMat);
  shopRoof.position.set(0, 11.5, shopZ);
  group.add(shopRoof);

  // Warm illuminated storefront window & service counter
  const winTex = createStorefrontWindowTexture(cfg);
  const winMat = new MeshPhongMaterial({
    map: winTex,
    emissive: 0xffffff,
    emissiveMap: winTex,
    emissiveIntensity: 0.32,
    shininess: 40
  });
  const winMesh = new Mesh(new PlaneGeometry(26, 5.4), winMat);
  winMesh.position.set(-1.5, 4.7, shopZ + 7.56);
  group.add(winMesh);

  // External drive-thru counter ledge
  const counterLedge = new Mesh(new BoxGeometry(27, 0.65, 2.4), roofTrimMat);
  counterLedge.position.set(-1.5, 2.1, shopZ + 8.6);
  group.add(counterLedge);

  // Slanted corrugated awning over the service counter
  const awning = new Mesh(new BoxGeometry(30, 0.5, 5.6), awningMat);
  awning.position.set(-1.5, 8.2, shopZ + 9.8);
  awning.rotation.x = 0.28;
  group.add(awning);

  // Subtle awning accent trim strip
  const trimMat = new MeshPhongMaterial({
    color: cfg.colorHex,
    emissive: cfg.colorHex,
    emissiveIntensity: 0.25
  });
  const awningTrim = new Mesh(new BoxGeometry(30.2, 0.35, 0.35), trimMat);
  awningTrim.position.set(-1.5, 7.45, shopZ + 12.45);
  group.add(awningTrim);

  // 5 Hanging Izakaya / Cyberpunk Lanterns under the awning
  const lanterns = [];
  const lanternGeo = new CylinderGeometry(0.45, 0.45, 1.45, 10);
  const lanternColor = cfg.id === 'dock_emerald' ? 0x00d988 : (cfg.id === 'dock_violet' ? 0xaa55ff : 0xe07830);
  const lanternMat = new MeshPhongMaterial({
    color: lanternColor,
    emissive: lanternColor,
    emissiveIntensity: 0.34
  });
  const cordGeo = new CylinderGeometry(0.05, 0.05, 1.1, 4);
  for (let i = 0; i < 5; i++) {
    const lx = -13.5 + i * 6.0;
    const holder = new Group();
    holder.position.set(lx, 7.35, shopZ + 11.6);

    const cord = new Mesh(cordGeo, darkMetalMat);
    cord.position.y = -0.55;
    holder.add(cord);

    const bulb = new Mesh(lanternGeo, lanternMat);
    bulb.position.y = -1.6;
    holder.add(bulb);

    group.add(holder);
    lanterns.push(holder);
  }

  // Cyber Vending Machine next to the service counter
  const vendTex = createVendingTexture(cfg);
  const vendFrontMat = new MeshPhongMaterial({
    map: vendTex,
    emissive: 0xffffff,
    emissiveMap: vendTex,
    emissiveIntensity: 0.26
  });
  const vendBody = new Mesh(new BoxGeometry(2.6, 5.2, 2.2), darkMetalMat);
  vendBody.position.set(14.8, 2.6, shopZ + 8.6);
  group.add(vendBody);
  const vendFace = new Mesh(new PlaneGeometry(2.3, 4.8), vendFrontMat);
  vendFace.position.set(14.8, 2.6, shopZ + 9.73);
  group.add(vendFace);

  // Side cargo crates & mechanical detail on rooftop
  const crate1 = new Mesh(new BoxGeometry(4.2, 3.0, 4.2), crateMat);
  crate1.position.set(-21.5, 1.5, shopZ + 3);
  group.add(crate1);
  const crate2 = new Mesh(new BoxGeometry(3.2, 2.4, 3.2), crateMat);
  crate2.position.set(-21.2, 4.2, shopZ + 2.8);
  crate2.rotation.y = 0.35;
  group.add(crate2);

  // Rooftop HVAC / AC units on top of the kiosk
  const hvac1 = new Mesh(new BoxGeometry(6.5, 3.0, 5.0), roofTrimMat);
  hvac1.position.set(-10, 13.7, shopZ - 2);
  group.add(hvac1);
  const hvac2 = new Mesh(new BoxGeometry(5.0, 2.4, 4.4), roofTrimMat);
  hvac2.position.set(-2.5, 13.4, shopZ - 2.5);
  group.add(hvac2);

  // Exhaust chimney pipe
  const pipe = new Mesh(new CylinderGeometry(0.6, 0.6, 6.5, 8), darkMetalMat);
  pipe.position.set(7, 15.2, shopZ - 3.5);
  group.add(pipe);

  /* --- 3. CUSTOM HIGH-RES NEON MAIN SIGNBOARD --- */
  const signTex = createMainSignTexture(cfg);
  const signFaceMat = new MeshPhongMaterial({
    map: signTex,
    emissive: 0xffffff,
    emissiveMap: signTex,
    emissiveIntensity: 0.38, // calibrated sweet spot: vibrant neon, crystal clear text!
    shininess: 20
  });

  const signBacking = new Mesh(new BoxGeometry(32.8, 7.2, 1.0), darkMetalMat);
  signBacking.position.set(0, 15.8, shopZ + 7.2);
  group.add(signBacking);

  const signFront = new Mesh(new PlaneGeometry(32, 6.6), signFaceMat);
  signFront.position.set(0, 15.8, shopZ + 7.75);
  group.add(signFront);

  const signBack = new Mesh(new PlaneGeometry(32, 6.6), signFaceMat);
  signBack.position.set(0, 15.8, shopZ + 6.65);
  signBack.rotation.y = Math.PI;
  group.add(signBack);

  /* --- 4. LANDMARK VERTICAL BLADE SIGN TOWER ("SKY-DOCK // OPEN 24H") --- */
  // Replaces the old blinding vertical beam — easily visible from the Grand Boulevard!
  const pylonX = 21.5;
  const pylonZ = shopZ + 5;
  const mast = new Mesh(new CylinderGeometry(0.55, 0.85, 28, 8), darkMetalMat);
  mast.position.set(pylonX, 14, pylonZ);
  group.add(mast);

  const bladeTex = createBladeSignTexture(cfg);
  const bladeMat = new MeshPhongMaterial({
    map: bladeTex,
    emissive: 0xffffff,
    emissiveMap: bladeTex,
    emissiveIntensity: 0.36,
    side: DoubleSide
  });

  const bladeFrame = new Mesh(new BoxGeometry(0.7, 17.4, 5.6), darkMetalMat);
  bladeFrame.position.set(pylonX, 18.5, pylonZ);
  group.add(bladeFrame);

  const bladeLeft = new Mesh(new PlaneGeometry(5.2, 16.8), bladeMat);
  bladeLeft.position.set(pylonX + 0.4, 18.5, pylonZ);
  bladeLeft.rotation.y = Math.PI / 2;
  group.add(bladeLeft);

  const bladeRight = new Mesh(new PlaneGeometry(5.2, 16.8), bladeMat);
  bladeRight.position.set(pylonX - 0.4, 18.5, pylonZ);
  bladeRight.rotation.y = -Math.PI / 2;
  group.add(bladeRight);

  // Subtle rotating holographic landmark halo at top of pylon (very soft opacity)
  const haloMat = new MeshBasicMaterial({
    color: cfg.colorHex,
    transparent: true,
    opacity: 0.16,
    depthWrite: false
  });
  const haloRing = new Mesh(new TorusGeometry(4.2, 0.16, 8, 28), haloMat);
  haloRing.position.set(pylonX, 28.5, pylonZ);
  haloRing.rotation.x = Math.PI / 3;
  group.add(haloRing);

  // Soft warm local shop light under the awning (illuminates the counter & landing apron gently)
  const shopLight = new PointLight(0xffcf88, 5.5, 42, 1.5);
  shopLight.position.set(-1.5, 6.2, shopZ + 11.5);
  group.add(shopLight);

  return {
    cfg,
    group,
    strobeMats,
    lanterns,
    haloRing,
    haloMat
  };
}
