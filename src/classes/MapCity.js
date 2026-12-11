import { BOULEVARD_X_INDICES, BOULEVARD_Z_INDICES, CITY_HALF_BLOCKS, CITY_HALF_SIZE, DISTRICT_ZONES } from '../data/districts.js';

export const CITY_MAP_FLOOR = '#142235';
const STREET = '#2b3d50';
const EXPRESS_EDGE = '#609eaa';
const EXPRESS_FILL = '#255461';
const BUILDING_FILL = {
  low: '#3e5267', medium: '#465b70', high: '#4f657b', tower: '#597189',
  skydock: '#465b70', mega: '#485873'
};

export class FullMapCity {
  draw(target, map) {
    const { width, height } = target.canvas;
    const { mapScale: scale, mapCenterX: centerX, mapCenterZ: centerZ } = map;
    const key = `${width}:${height}:${scale}:${centerX}:${centerZ}`;
    if (key !== this.key) {
      this.canvas ??= document.createElement('canvas');
      if (this.canvas.width !== width) this.canvas.width = width;
      if (this.canvas.height !== height) this.canvas.height = height;
      this.renderBase(this.canvas.getContext('2d'), map);
      this.key = key;
    }
    target.drawImage(this.canvas, 0, 0);
  }

  renderBase(ctx, map) {
    const { width, height } = ctx.canvas;
    const { mapScale: scale, mapCenterX: centerX, mapCenterZ: centerZ } = map;
    const x = world => width * 0.5 - (world - centerX) * scale;
    const y = world => height * 0.5 - (world - centerZ) * scale;
    ctx.fillStyle = CITY_MAP_FLOOR;
    ctx.fillRect(0, 0, width, height);
    for (const zone of DISTRICT_ZONES) {
      ctx.beginPath();
      for (const [index, point] of zone.polygon.entries()) {
        if (index === 0) ctx.moveTo(x(point.x), y(point.z));
        else ctx.lineTo(x(point.x), y(point.z));
      }
      ctx.closePath();
      ctx.fillStyle = zone.district.mapTint;
      ctx.fill();
      ctx.strokeStyle = zone.district.mapTint;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    drawCityGeometry(ctx, map, {
      centerX, centerZ, scale, halfWidth: width * 0.5, halfHeight: height * 0.5, x, y
    });
    drawMapLabels(ctx, x, y, scale);
  }
}

export function drawCityGeometry(ctx, map, { centerX, centerZ, scale, halfWidth, halfHeight, x, y, compact = false }) {
  const { cellSize, cityBlockSize, roadWidth } = map;
  const left = x(CITY_HALF_SIZE);
  const right = x(-CITY_HALF_SIZE);
  const top = y(CITY_HALF_SIZE);
  const bottom = y(-CITY_HALF_SIZE);
  const radiusX = halfWidth / scale;
  const radiusZ = halfHeight / scale;
  // Include nearby megabuildings whose footprint overlaps the viewport.
  const firstX = Math.max(-CITY_HALF_BLOCKS, Math.floor((centerX - radiusX) / cellSize) - 2);
  const lastX = Math.min(CITY_HALF_BLOCKS - 1, Math.floor((centerX + radiusX) / cellSize) + 2);
  const firstZ = Math.max(-CITY_HALF_BLOCKS, Math.floor((centerZ - radiusZ) / cellSize) - 2);
  const lastZ = Math.min(CITY_HALF_BLOCKS - 1, Math.floor((centerZ + radiusZ) / cellSize) + 2);

  const roadPx = roadWidth * scale;
  ctx.fillStyle = STREET;
  for (let i = Math.max(firstX, -CITY_HALF_BLOCKS + 1); i <= lastX + 1; i++) {
    ctx.fillRect(x(i * cellSize), top, roadPx, bottom - top);
  }
  for (let i = Math.max(firstZ, -CITY_HALF_BLOCKS + 1); i <= lastZ + 1; i++) {
    ctx.fillRect(left, y(i * cellSize), right - left, roadPx);
  }

  // Draw the edges first, then the union of all travel lanes so their
  // junctions read as part of the same express network.
  const expressPx = cellSize * scale;
  const setback = roadWidth * 0.5;
  for (const edge of [1.15, 0]) {
    ctx.fillStyle = edge ? EXPRESS_EDGE : EXPRESS_FILL;
    for (const column of BOULEVARD_X_INDICES) {
      ctx.fillRect(x(column * cellSize + cityBlockSize + setback) - edge, top,
        expressPx + edge * 2, bottom - top);
    }
    for (const row of BOULEVARD_Z_INDICES) {
      ctx.fillRect(left, y(row * cellSize + cityBlockSize + setback) - edge,
        right - left, expressPx + edge * 2);
    }
  }

  const blockPx = cityBlockSize * scale;
  const detailed = !compact && blockPx >= 25;
  const megas = [];
  for (let gx = firstX; gx <= lastX; gx++) {
    for (let gz = firstZ; gz <= lastZ; gz++) {
      const { type } = map.getCellInfo(gx, gz);
      if (type === 'boulevard') continue;
      const sx = x(gx * cellSize + cityBlockSize);
      const sy = y(gz * cellSize + cityBlockSize);
      if (type === 'mega') {
        megas.push([sx + blockPx * 0.5, sy + blockPx * 0.5]);
      } else {
        drawBlock(ctx, sx, sy, blockPx, type, detailed);
      }
    }
  }
  for (const [sx, sy] of megas) {
    const size = 380 * scale;
    drawRoof(ctx, sx - size * 0.5, sy - size * 0.5, size, 'mega', !compact);
  }

  ctx.strokeStyle = '#5a7589';
  ctx.lineWidth = 1;
  ctx.strokeRect(left, top, right - left, bottom - top);
}

function drawBlock(ctx, x, y, width, type, detailed) {
  if (type === 'plaza') {
    ctx.fillStyle = '#24413e';
    ctx.fillRect(x + width * 0.08, y + width * 0.08, width * 0.84, width * 0.84);
    return;
  }
  if (detailed && (type === 'low' || type === 'medium')) {
    const inset = width * 0.08;
    const roof = width * 0.5 - 2 * inset;
    for (const dx of [inset, width * 0.5 + inset]) {
      for (const dy of [inset, width * 0.5 + inset]) {
        drawRoof(ctx, x + dx, y + dy, roof, type, true);
      }
    }
    return;
  }
  const inset = width * (detailed ? 0.12 : 0.07);
  drawRoof(ctx, x + inset, y + inset, width - 2 * inset, type, detailed);
}

function drawRoof(ctx, x, y, width, type, detailed) {
  ctx.fillStyle = BUILDING_FILL[type];
  ctx.fillRect(x, y, width, width);
  if (!detailed) return;
  ctx.fillStyle = '#708499';
  ctx.fillRect(x, y, width, 1);
  if (type === 'tower' || type === 'mega') {
    const inset = width * 0.23;
    ctx.fillStyle = '#293c51';
    ctx.fillRect(x + inset, y + inset, width - 2 * inset, width - 2 * inset);
  }
}

function drawMapLabels(ctx, x, y, scale) {
  const { width, height } = ctx.canvas;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = CITY_MAP_FLOOR;
  if (scale < 0.36) {
    ctx.font = 'bold 13px "Share Tech Mono", monospace';
    for (const { district, labelPos } of DISTRICT_ZONES) {
      const sx = x(labelPos.x);
      const sy = y(labelPos.z);
      const halfText = ctx.measureText(district.name).width * 0.5;
      if (sx < halfText + 8 || sx > width - halfText - 8 || sy < 16 || sy > height - 20) continue;
      ctx.fillStyle = district.primaryCss;
      ctx.strokeText(district.name, sx, sy);
      ctx.fillText(district.name, sx, sy);
    }
  }

  ctx.font = '12px "Share Tech Mono", monospace';
  ctx.fillStyle = '#c9dbe9';
  ctx.strokeText('N ↑', width - 24, 16);
  ctx.fillText('N ↑', width - 24, 16);
  const meters = scale >= 0.38 ? 200 : scale >= 0.15 ? 500 : 1000;
  const endX = 16 + meters * scale;
  ctx.fillRect(16, height - 16, endX - 16, 1);
  ctx.fillRect(16, height - 19, 1, 7);
  ctx.fillRect(endX, height - 19, 1, 7);
  const label = meters === 1000 ? '1 km' : `${meters} m`;
  ctx.strokeText(label, (16 + endX) * 0.5, height - 26);
  ctx.fillText(label, (16 + endX) * 0.5, height - 26);
}
