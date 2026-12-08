// Canonical 6km x 6km Finite SynthCity Map & Districts
// Aligned to cellSize = 152m: 40x40 city blocks ([-3040m, +3040m] = 6.08km x 6.08km)

export const CANONICAL_WORLD_SEED = 9746;
export const CITY_HALF_BLOCKS = 20;                    // blocks gx, gz in [-20, 19]
export const CITY_HALF_SIZE = CITY_HALF_BLOCKS * 152;  // 3040m from center (6.08km total width)
export const CORE_HALF_SIZE = 7 * 152;                 // 1064m central Neon Core (2.1km x 2.1km)

// Grand Express Boulevards (wide 152m building-free skyway corridors with 2-way traffic & mega arches)
// Central cross (0) + Neon Core ring beltway (-8, 7)
export const BOULEVARD_X_INDICES = new Set([-8, 0, 7]);
export const BOULEVARD_Z_INDICES = new Set([-8, 0, 7]);

export function isBoulevardX(gx) {
  return BOULEVARD_X_INDICES.has(gx);
}

export function isBoulevardZ(gz) {
  return BOULEVARD_Z_INDICES.has(gz);
}

export function isBoulevardBlock(gx, gz) {
  return BOULEVARD_X_INDICES.has(gx) || BOULEVARD_Z_INDICES.has(gz);
}

export function isBoulevardIntersection(ix, iz) {
  return BOULEVARD_X_INDICES.has(ix) || BOULEVARD_X_INDICES.has(ix - 1) ||
         BOULEVARD_Z_INDICES.has(iz) || BOULEVARD_Z_INDICES.has(iz - 1);
}

export const DISTRICTS = {
  neon_core: {
    id: 'neon_core',
    name: 'NEON CORE',
    primaryHex: 0x00fff7,
    secondaryHex: 0xff00ff,
    primaryCss: '#00fff7',
    borderCss: 'rgba(0, 255, 247, 0.75)',
    fogTintHex: 0x121432,
    mapTint: 'rgba(0, 225, 245, 0.08)',
    lightHueMin: 0.48,
    lightHueMax: 0.86
  },
  emerald_spire: {
    id: 'emerald_spire',
    name: 'EMERALD SPIRE',
    primaryHex: 0x00ff95,
    secondaryHex: 0x00b8d4,
    primaryCss: '#00ff95',
    borderCss: 'rgba(0, 255, 149, 0.72)',
    fogTintHex: 0x0b2522,
    mapTint: 'rgba(0, 255, 149, 0.08)',
    lightHueMin: 0.36,
    lightHueMax: 0.54
  },
  crimson_sector: {
    id: 'crimson_sector',
    name: 'CRIMSON SECTOR',
    primaryHex: 0xff2a6d,
    secondaryHex: 0xffaa33,
    primaryCss: '#ff4375',
    borderCss: 'rgba(255, 67, 117, 0.75)',
    fogTintHex: 0x2a0f22,
    mapTint: 'rgba(255, 42, 109, 0.09)',
    lightHueMin: 0.94,
    lightHueMax: 1.08
  },
  violet_industrial: {
    id: 'violet_industrial',
    name: 'VIOLET INDUSTRIAL',
    primaryHex: 0xb94dff,
    secondaryHex: 0xff7b29,
    primaryCss: '#c56bff',
    borderCss: 'rgba(197, 107, 255, 0.75)',
    fogTintHex: 0x1f0f30,
    mapTint: 'rgba(185, 77, 255, 0.09)',
    lightHueMin: 0.74,
    lightHueMax: 0.90
  }
};

export function isInsideCityBounds(wx, wz, margin = 0) {
  const limit = CITY_HALF_SIZE - margin;
  return wx >= -limit && wx <= limit && wz >= -limit && wz <= limit;
}

export function isBlockInsideCity(gx, gz) {
  return gx >= -CITY_HALF_BLOCKS && gx < CITY_HALF_BLOCKS &&
         gz >= -CITY_HALF_BLOCKS && gz < CITY_HALF_BLOCKS;
}

// Clean, non-overlapping geometric districts inside the 6km x 6km metropolis:
// Remember top-down map orientation: +Z = North (UP), -Z = South (DOWN), -X = East (RIGHT), +X = West (LEFT)
export function getDistrictAt(wx, wz) {
  // 1. Central Downtown: Neon Core ([-1064, +1064] x [-1064, +1064])
  if (Math.abs(wx) <= CORE_HALF_SIZE && Math.abs(wz) <= CORE_HALF_SIZE) {
    return DISTRICTS.neon_core;
  }
  // 2. North Belt: Emerald Spire (z > +1064)
  if (wz > CORE_HALF_SIZE) {
    return DISTRICTS.emerald_spire;
  }
  // 3. East Sector: Crimson Sector (x < -1064 and z <= +1064)
  if (wx < -CORE_HALF_SIZE) {
    return DISTRICTS.crimson_sector;
  }
  // 4. South & West Sector: Violet Industrial
  return DISTRICTS.violet_industrial;
}

// World-space polygon outlines & label centers for rendering crisp district zones on the Full Map (M)
export const DISTRICT_ZONES = [
  {
    district: DISTRICTS.neon_core,
    labelPos: { x: 0, z: 0 },
    polygon: [
      { x: -CORE_HALF_SIZE, z: -CORE_HALF_SIZE },
      { x: CORE_HALF_SIZE, z: -CORE_HALF_SIZE },
      { x: CORE_HALF_SIZE, z: CORE_HALF_SIZE },
      { x: -CORE_HALF_SIZE, z: CORE_HALF_SIZE }
    ]
  },
  {
    district: DISTRICTS.emerald_spire,
    labelPos: { x: 0, z: 2050 },
    polygon: [
      { x: -CITY_HALF_SIZE, z: CORE_HALF_SIZE },
      { x: CITY_HALF_SIZE, z: CORE_HALF_SIZE },
      { x: CITY_HALF_SIZE, z: CITY_HALF_SIZE },
      { x: -CITY_HALF_SIZE, z: CITY_HALF_SIZE }
    ]
  },
  {
    district: DISTRICTS.crimson_sector,
    labelPos: { x: -2050, z: -980 },
    polygon: [
      { x: -CITY_HALF_SIZE, z: -CITY_HALF_SIZE },
      { x: -CORE_HALF_SIZE, z: -CITY_HALF_SIZE },
      { x: -CORE_HALF_SIZE, z: CORE_HALF_SIZE },
      { x: -CITY_HALF_SIZE, z: CORE_HALF_SIZE }
    ]
  },
  {
    district: DISTRICTS.violet_industrial,
    labelPos: { x: 1400, z: -2050 },
    polygon: [
      { x: -CORE_HALF_SIZE, z: -CITY_HALF_SIZE },
      { x: CITY_HALF_SIZE, z: -CITY_HALF_SIZE },
      { x: CITY_HALF_SIZE, z: CORE_HALF_SIZE },
      { x: CORE_HALF_SIZE, z: CORE_HALF_SIZE },
      { x: CORE_HALF_SIZE, z: -CORE_HALF_SIZE },
      { x: -CORE_HALF_SIZE, z: -CORE_HALF_SIZE }
    ]
  }
];
