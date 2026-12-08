import { BoxGeometry, ExtrudeGeometry, Shape } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function plate(points, base, depth, bevel = 0.06) {
  const shape = new Shape();
  for (const [index, [x, z]] of points.entries()) {
    if (index === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  }
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, base, 0);
  return geometry;
}

function buildInterceptor() {
  const dark = [
    plate([[-1.35, -2.5], [1.35, -2.5], [1.24, 1.65], [0.57, 3.2], [-0.57, 3.2], [-1.24, 1.65]], -0.78, 0.22),
    new BoxGeometry(1.5, 0.4, 0.27).translate(0, -0.27, 0.88),
    new BoxGeometry(3.6, 0.16, 0.23).translate(0, 0.15, -2.38)
  ];
  const painted = [
    plate([[-1.28, -2.65], [1.28, -2.65], [1.22, 1.65], [0.76, 3.38], [-0.76, 3.38], [-1.22, 1.65]], -0.59, 0.32, 0.14)
  ];
  for (const side of [-1, 1]) {
    painted.push(
      plate([[side * 0.89, -2.83], [side * 1.86, -2.91], [side * 1.77, 0.55], [side * 1.19, 1.98]], -0.61, 0.42, 0.1),
      new BoxGeometry(0.2, 0.55, 0.74).translate(side * 1.56, -0.07, -2.32)
    );
    dark.push(new BoxGeometry(0.47, 0.37, 0.2).translate(side * 1.40, -0.40, -2.98));
  }

  const canopy = plate([[-0.83, -1.72], [0.83, -1.72], [0.78, -0.20], [0.51, 1.06], [-0.51, 1.06], [-0.78, -0.20]], -0.19, 0.58, 0.12);
  return { body: mergeSpinnerBody(dark, painted), canopy, trim: 0x222c3d, thrusters: [[-1.4, -0.4, -3.05], [1.4, -0.4, -3.05]] };
}

function combine(parts) {
  const compatible = parts.map(part => part.index ? part.toNonIndexed() : part);
  const geometry = mergeGeometries(compatible, false);
  for (const part of new Set([...parts, ...compatible])) part.dispose();
  return geometry;
}

function mergeSpinnerBody(dark, painted) {
  // One draw call per material, regardless of how many panels form the body.
  const trim = combine(dark);
  const shell = combine(painted);
  const body = mergeGeometries([trim, shell], true);
  trim.dispose();
  shell.dispose();
  return body;
}

const TIER_MODELS = {
  kestrel: {
    outline: [[-0.83,-2.68], [0.83,-2.68], [1.04,-0.18], [0.49,2.2], [0,3.7], [-0.49,2.2], [-1.04,-0.18]],
    wing: [[0.72,-2.55], [2.15,-2.5], [1.47,-0.49], [0.65,1.52]],
    canopy: [[-0.55,-1.6], [0.55,-1.6], [0.59,-0.59], [0.36,1.22], [-0.36,1.22], [-0.59,-0.59]],
    engine: [1.68, -2.73], trim: 0x23464a, deck: 0.34, wingDepth: 0.19
  },
  aegis: {
    outline: [[-1.3,-2.63], [1.3,-2.63], [1.53,-0.88], [1.45,1.65], [0.92,2.9], [-0.92,2.9], [-1.45,1.65], [-1.53,-0.88]],
    wing: [[1.04,-2.78], [1.89,-2.78], [2.02,-0.12], [1.87,1.77], [1.2,2.12]],
    canopy: [[-0.95,-1.75], [0.95,-1.75], [0.88,0.05], [0.66,1.26], [-0.66,1.26], [-0.88,0.05]],
    engine: [1.55, -2.94], trim: 0x4d3628, deck: 0.53, wingDepth: 0.57
  },
  specter: {
    outline: [[-0.88,-2.36], [0.88,-2.36], [0.74,-0.85], [0.89,0.88], [0.45,2.75], [0,3.42], [-0.45,2.75], [-0.89,0.88], [-0.74,-0.85]],
    wing: [[0.65,-1.52], [2.68,-2.53], [2.49,-0.61], [1.10,0.26], [0.78,1.08]],
    canopy: [[-0.61,-1.32], [0.61,-1.32], [0.58,-0.23], [0.47,1.23], [-0.47,1.23], [-0.58,-0.23]],
    engine: [2.32, -3.16], trim: 0x493855, deck: 0.31, wingDepth: 0.24
  },
  zenith: {
    outline: [[-1.07,-3.06], [1.07,-3.06], [1.37,-1.1], [1.24,0.85], [0.93,3.87], [0.47,3.56], [0.2,2.46], [-0.2,2.46], [-0.47,3.56], [-0.93,3.87], [-1.24,0.85], [-1.37,-1.1]],
    wing: [[0.94,-2.94], [2.14,-3.34], [1.81,-1.42], [1.56,1.96], [1.06,2.8]],
    canopy: [[-0.64,-1.92], [0.64,-1.92], [0.63,0.06], [0.43,1.48], [0,1.98], [-0.43,1.48], [-0.63,0.06]],
    engine: [1.69, -3.4], trim: 0x4b4c5b, deck: 0.38, wingDepth: 0.31
  }
};

export function buildSpinnerModel(id) {
  if (id === 'interceptor') return buildInterceptor();

  const form = TIER_MODELS[id];
  const [engineX, engineZ] = form.engine;
  const painted = [plate(form.outline, -0.66, form.deck, 0.13)];
  const dark = [
    plate(form.outline.map(([x, z]) => [x * 0.94, z * 0.97]), -0.87, 0.18),
    new BoxGeometry(1.22, 0.29, 0.28).translate(0, -0.28, 0.82)
  ];
  for (const side of [-1, 1]) {
    painted.push(plate(form.wing.map(([x, z]) => [x * side, z]), -0.69, form.wingDepth, 0.11));
    const nacelleLength = id === 'specter' ? 2.18 : 1.18;
    const nacelle = [
      [0.31, -0.1], [0.38, 0.38], [0.22, nacelleLength],
      [-0.22, nacelleLength], [-0.38, 0.38], [-0.31, -0.1]
    ].map(([x, z]) => [side * engineX + x, engineZ + z]);
    dark.push(plate(nacelle, -0.49, 0.36, 0.075));
    painted.push(new BoxGeometry(0.30, 0.12, nacelleLength * 0.58).translate(side * engineX, -0.08, engineZ + nacelleLength * 0.55));
    if (id === 'aegis') {
      for (let index = 0; index < 3; index++) {
        dark.push(new BoxGeometry(0.46, 0.10, 0.21).translate(side * 1.65, -0.01, 0.18 + index * 0.44));
      }
    }
  }

  return {
    body: mergeSpinnerBody(dark, painted),
    canopy: plate(form.canopy, -0.20, 0.51, 0.11),
    trim: form.trim,
    thrusters: [[-engineX, -0.35, engineZ - 0.15], [engineX, -0.35, engineZ - 0.15]]
  };
}
