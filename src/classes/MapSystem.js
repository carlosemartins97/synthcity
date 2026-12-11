import { BASE_CARGO_RANGE, LONG_RANGE_RADAR, SIGNAL_BROKER } from '../data/commerce.js';
import {
  Group,
  MathUtils,
  Mesh,
  CylinderGeometry,
  TorusGeometry,
  OctahedronGeometry,
  MeshBasicMaterial,
  DoubleSide
} from 'three';

import { GeneratorUtils } from './GeneratorUtils.js';
import {
  getDistrictAt,
  isBlockInsideCity,
  isBoulevardBlock,
  isBoulevardX,
  isBoulevardZ,
  isBoulevardIntersection,
  CITY_HALF_BLOCKS,
  CITY_HALF_SIZE,
  DISTRICT_ZONES
} from '../data/districts.js';
import { getSkyDockAtBlock, isNearSkyDockBlock } from '../data/reactive_city.js';

const ROUTE_LABELS = { mission: 'MISSÃO', side: 'CONTRATO EXTRA', custom: 'PIN' };
const ROUTE_ORDER = Object.keys(ROUTE_LABELS);
const SIDE_COLOR = 0x4df3ff;
const SIGNAL_COLOR = 0xc56bff;
const HOSTILE_COLOR = '#ff786e';
const NO_HOSTILES = [];

function drawHostileMarker(ctx, x, y, id) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, Math.PI * 2);
  ctx.strokeStyle = '#190e16';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = HOSTILE_COLOR;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(6, 0);
  ctx.lineTo(0, 6);
  ctx.lineTo(-6, 0);
  ctx.closePath();
  ctx.fillStyle = HOSTILE_COLOR;
  ctx.fill();
  ctx.fillStyle = '#190e16';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 8px monospace';
  ctx.fillText(id, 0, 0.5);
  ctx.restore();
}

class MapSystem {

  constructor(params) {
    this.scene = params.scene;
    this.cityBlockSize = params.cityBlockSize;
    this.roadWidth = params.roadWidth;
    this.cellSize = this.cityBlockSize + this.roadWidth; // 152
    this.noise = params.noise;
    this.noiseFactor = params.noiseFactor;
    this.onCloseCallback = params.onClose || null;

    this.utils = new GeneratorUtils();

    // Deterministic cell cache: "gx,gz" -> { type, color }
    this.cellCache = new Map();
    this.maxCacheSize = 25000;

    // State
    this.isOpen = false;
    this.playerX = 0;
    this.playerZ = 0;
    this.playerY = 250;
    this.playerDir = 0;

    // Courier objectives and the personal pin keep independent routes.
    this.missionWaypoint = null; // { x, z, label, color, cssColor }
    this.sideWaypoint = null;
    this.customWaypoint = null;  // { x, z, label, color, cssColor }
    this.navPreference = 'mission';
    this.onWaypointReached = null;
    this.onSideWaypointReached = null;
    this.toastTimer = null;

    // Persistent GPS Avenue Route state (NEVER resets mid-block!)
    this.gpsPath = [];         // array of { x, z } world intersection coords
    this.routeTargetIdx = 1;   // current target vertex index along gpsPath
    this.routeGoalKey = '';    // only recompute when goal changes or player leaves the route

    // Full map camera (pan & zoom)
    this.mapCenterX = 0;
    this.mapCenterZ = 0;
    this.mapScale = 0.14; // pixels per world unit
    this.minMapScale = 0;
    this.maxMapScale = 0.9;
    this.isDragging = false;
    this.dragMoved = false;
    this.dragStartX = 0;
    this.dragStartY = 0;

    // Minimap DOM
    this.minimapContainer = document.getElementById('minimapContainer');
    this.minimapCanvas = document.getElementById('minimapCanvas');
    this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;
    this.minimapSectorEl = document.getElementById('minimapSector');
    this.minimapWaypointEl = document.getElementById('minimapWaypoint');
    this.minimapHostileEl = document.getElementById('minimapHostile');

    // Full map DOM
    this.fullMapOverlay = document.getElementById('fullMapOverlay');
    this.fullMapCanvas = document.getElementById('fullMapCanvas');
    this.fullMapCtx = this.fullMapCanvas ? this.fullMapCanvas.getContext('2d') : null;
    this.fullMapCoordsEl = document.getElementById('fullMapCoords');
    this.fullMapWaypointInfoEl = document.getElementById('fullMapWaypointInfo');
    this.fullMapHostileLegendEl = document.getElementById('fullMapHostileLegend');
    this.mapToastEl = document.getElementById('mapToast');

    // 3D Beacons: one for active mission, one for single custom pin
    this.missionBeacon = this.createBeacon(0xffaa33);
    this.missionBeacon.group.visible = false;
    this.scene.add(this.missionBeacon.group);

    this.customBeacon = this.createBeacon(0xff00ff);
    this.customBeacon.group.visible = false;
    this.scene.add(this.customBeacon.group);

    this.sideBeacon = this.createBeacon(SIDE_COLOR);
    this.sideBeacon.group.visible = false;
    this.scene.add(this.sideBeacon.group);

    this.beaconPulse = 0;

    this.bindFullMapEvents();
  }

  createBeacon(colorHex = 0xff00ff) {
    const group = new Group();

    // Subtle translucent outer beam (normal blending + low opacity so night bloom never washes out the car)
    const outerGeo = new CylinderGeometry(2.4, 2.4, 900, 14, 1, true);
    const outerMat = new MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: DoubleSide,
      fog: false
    });
    const outerBeam = new Mesh(outerGeo, outerMat);
    outerBeam.position.y = 450;
    group.add(outerBeam);

    // Crisp thin center laser line (fades out cleanly as player approaches)
    const innerGeo = new CylinderGeometry(0.35, 0.35, 900, 10, 1, true);
    const innerMat = new MeshBasicMaterial({
      color: 0x00fff7,
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
      side: DoubleSide,
      fog: false
    });
    const innerBeam = new Mesh(innerGeo, innerMat);
    innerBeam.position.y = 450;
    group.add(innerBeam);

    // Holographic checkpoint assembly (rings + spinning wireframe diamond)
    const holoGroup = new Group();
    holoGroup.position.y = 55;

    const ringGeo = new TorusGeometry(13, 0.32, 8, 48);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      fog: false
    });
    const ring = new Mesh(ringGeo, ringMat);
    holoGroup.add(ring);

    const innerRingGeo = new TorusGeometry(8.5, 0.22, 8, 36);
    innerRingGeo.rotateX(Math.PI / 2);
    const innerRingMat = new MeshBasicMaterial({
      color: 0x00fff7,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      fog: false
    });
    const innerRing = new Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.z = 0.25;
    holoGroup.add(innerRing);

    const diamondGeo = new OctahedronGeometry(2.6, 0);
    const diamondMat = new MeshBasicMaterial({
      color: colorHex,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      fog: false
    });
    const diamond = new Mesh(diamondGeo, diamondMat);
    holoGroup.add(diamond);

    group.add(holoGroup);

    return { group, outerMat, innerMat, holoGroup, ring, ringMat, innerRing, diamond, diamondMat };
  }

  getActiveNavTarget() {
    return this[this.navPreference + 'Waypoint']
      || this.missionWaypoint || this.sideWaypoint || this.customWaypoint;
  }

  selectRoute(route) {
    this.navPreference = route;
    this.computeGpsRoute(true);
    this.updateWaypointLabels();
  }

  toggleActiveRoute() {
    const routes = ROUTE_ORDER.filter(route => this[route + 'Waypoint']);
    if (routes.length === 0) return;
    const current = routes.findIndex(route => this[route + 'Waypoint'] === this.getActiveNavTarget());
    const next = routes[(current + 1) % routes.length];
    this.selectRoute(next);
    this.showToast(`>> ROTA ATIVA: ${ROUTE_LABELS[next]} <<`);
  }

  // Distance from point (px, pz) to line segment A -> B, plus projection factor t in [0, 1]
  projectOnSegment(px, pz, ax, az, bx, bz) {
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    let t = 0;
    if (lenSq > 0.0001) {
      t = ((px - ax) * abx + (pz - az) * abz) / lenSq;
      t = Math.max(0, Math.min(1, t));
    }
    const projX = ax + abx * t;
    const projZ = az + abz * t;
    return {
      projX,
      projZ,
      t,
      dist: Math.hypot(px - projX, pz - projZ)
    };
  }

  // Check if vertex idx in gpsPath is a 90° turn
  isRouteCorner(idx) {
    if (!this.gpsPath || idx <= 0 || idx >= this.gpsPath.length - 1) return false;
    const p0 = this.gpsPath[idx - 1];
    const p1 = this.gpsPath[idx];
    const p2 = this.gpsPath[idx + 1];
    const v1x = p1.x - p0.x, v1z = p1.z - p0.z;
    const v2x = p2.x - p1.x, v2z = p2.z - p1.z;
    return Math.abs(v1x * v2z - v1z * v2x) > 100;
  }

  // Advance routeTargetIdx ONLY when physically reaching the intersection center (<= 3.0m for 90° corners!)
  updateRouteProgress() {
    const navTarget = this.getActiveNavTarget();
    if (!navTarget) {
      this.gpsPath = [];
      this.routeGoalKey = '';
      return;
    }

    const goal = this.worldToIntersection(navTarget.x, navTarget.z);
    const goalKey = `${goal.ix},${goal.iz}`;

    // Recompute if goal changed or path is empty
    if (goalKey !== this.routeGoalKey || this.gpsPath.length === 0) {
      this.computeGpsRoute(true);
      return;
    }

    // Check if player strayed far off the current segment (e.g. manual flight onto another street)
    if (this.gpsPath.length >= 2) {
      const idx = Math.min(Math.max(1, this.routeTargetIdx), this.gpsPath.length - 1);
      const prevPt = this.gpsPath[idx - 1];
      const currPt = this.gpsPath[idx];
      const segProj = this.projectOnSegment(this.playerX, this.playerZ, prevPt.x, prevPt.z, currPt.x, currPt.z);
      if (segProj.dist > 45) {
        this.computeGpsRoute(true);
        return;
      }
    }

    // Advance along vertices ONLY when the car arrives at the vertex!
    while (this.routeTargetIdx < this.gpsPath.length - 1) {
      const targetPt = this.gpsPath[this.routeTargetIdx];
      const dist = Math.hypot(targetPt.x - this.playerX, targetPt.z - this.playerZ);
      const isCorner = this.isRouteCorner(this.routeTargetIdx);
      // For 90° corners: MUST reach within 3.2m of exact intersection center before switching to perpendicular street!
      // For straight-through intersections: advance smoothly at 14m.
      const threshold = isCorner ? 3.2 : 14.0;
      if (dist <= threshold) {
        this.routeTargetIdx++;
      } else {
        break;
      }
    }
  }

  // Exact centerline & 90°-corner-locked target for GPS Autopilot
  getAutopilotTargetPoint(px, pz) {
    const navTarget = this.getActiveNavTarget();
    if (!navTarget) return null;

    this.updateRouteProgress();

    if (!this.gpsPath || this.gpsPath.length === 0) {
      return { x: navTarget.x, z: navTarget.z, cornerDist: 999, isCorner: false };
    }
    if (this.gpsPath.length === 1) {
      const d = Math.hypot(this.gpsPath[0].x - px, this.gpsPath[0].z - pz);
      return { x: this.gpsPath[0].x, z: this.gpsPath[0].z, cornerDist: d, isCorner: false };
    }

    const idx = Math.min(Math.max(1, this.routeTargetIdx), this.gpsPath.length - 1);
    const a = this.gpsPath[idx - 1];
    const b = this.gpsPath[idx];
    const isCorner = this.isRouteCorner(idx);

    // Distance to the next 90° corner ahead along the current straightaway
    let cornerDist = 999;
    for (let c = idx; c < this.gpsPath.length - 1; c++) {
      if (this.isRouteCorner(c)) {
        cornerDist = Math.hypot(this.gpsPath[c].x - px, this.gpsPath[c].z - pz);
        break;
      }
    }

    // Project car onto current avenue segment A -> B and aim 24m ahead ALONG the exact centerline (clamped at B!)
    const proj = this.projectOnSegment(px, pz, a.x, a.z, b.x, b.z);
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    if (segLen > 0.001) {
      const stepT = Math.min(1.0, proj.t + 24.0 / segLen);
      return {
        x: a.x + (b.x - a.x) * stepT,
        z: a.z + (b.z - a.z) * stepT,
        cornerDist,
        isCorner
      };
    }

    return { x: b.x, z: b.z, cornerDist, isCorner };
  }

  // Classify a procedural city block deterministically using the exact same Perlin noise as GeneratorItem_CityBlock
  getCellInfo(gx, gz) {
    const key = gx + ',' + gz;
    let info = this.cellCache.get(key);
    if (info) return info;

    if (isBoulevardBlock(gx, gz)) {
      info = { type: 'boulevard', bX: isBoulevardX(gx), bZ: isBoulevardZ(gz) };
      if (this.cellCache.size >= this.maxCacheSize) this.cellCache.clear();
      this.cellCache.set(key, info);
      return info;
    }

    const skyDock = getSkyDockAtBlock(gx, gz);
    if (skyDock) {
      info = { type: 'skydock', cssColor: skyDock.cssColor };
      if (this.cellCache.size >= this.maxCacheSize) this.cellCache.clear();
      this.cellCache.set(key, info);
      return info;
    }

    const wx = gx * this.cellSize;
    const wz = gz * this.cellSize;
    const typeNoise = this.utils.fixNoise(this.noise.noise(wx * this.noiseFactor, wz * this.noiseFactor));

    let type = 'medium';

    // Check rare mega building (matches GeneratorItem_CityBlock lines 30-37)
    const xOff = this.cityBlockSize / 2;
    const isMegaGrid = (wx % (this.cellSize * 6) === 0 && wz % (this.cellSize * 6) === 0);
    const clearOfSpawnRoad = !(wx + xOff < 128 && wx + xOff > -128);

    if (typeNoise < 0.2 && isMegaGrid && clearOfSpawnRoad && !isNearSkyDockBlock(gx, gz, 1)) {
      type = 'mega';
    } else if (typeNoise < 0.1) {
      type = 'plaza';
    } else if (typeNoise < 0.45) {
      type = 'low';
    } else if (typeNoise < 0.8) {
      type = 'medium';
    } else if (typeNoise <= 0.975) {
      type = 'high';
    } else {
      type = 'tower';
    }

    info = { type };
    if (this.cellCache.size >= this.maxCacheSize) {
      this.cellCache.clear();
    }
    this.cellCache.set(key, info);
    return info;
  }

  // Draw a clean architectural blueprint footprint for a city block
  drawBlockFootprint(ctx, sx, sy, blockPx, cell, detailed) {
    const type = cell.type;
    if (type === 'plaza') return; // open breathing space

    if (type === 'skydock') {
      ctx.fillStyle = '#142238';
      ctx.fillRect(sx, sy, blockPx, blockPx);
      if (blockPx >= 5) {
        ctx.strokeStyle = cell.cssColor || '#00fff7';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(sx, sy, blockPx, blockPx);
      }
      return;
    }

    if (type === 'boulevard') {
      // Wide Grand Express Boulevard corridor with glowing center lane divider
      ctx.fillStyle = 'rgba(0, 210, 245, 0.13)';
      ctx.fillRect(sx, sy, blockPx, blockPx);
      if (blockPx >= 5) {
        ctx.strokeStyle = 'rgba(0, 255, 247, 0.42)';
        ctx.lineWidth = Math.max(0.8, blockPx * 0.05);
        if (cell.bX) {
          ctx.beginPath();
          ctx.moveTo(sx + blockPx * 0.5, sy);
          ctx.lineTo(sx + blockPx * 0.5, sy + blockPx);
          ctx.stroke();
        }
        if (cell.bZ) {
          ctx.beginPath();
          ctx.moveTo(sx, sy + blockPx * 0.5);
          ctx.lineTo(sx + blockPx, sy + blockPx * 0.5);
          ctx.stroke();
        }
      }
      return;
    }

    if (type === 'low' || type === 'medium') {
      const fill = type === 'low' ? '#0e192b' : '#13233b';
      const stroke = type === 'low' ? 'rgba(65, 125, 175, 0.35)' : 'rgba(85, 165, 215, 0.48)';

      if (detailed && blockPx >= 10) {
        // Real 2x2 building subdivision with inner alleys
        const gap = Math.max(1.2, blockPx * 0.11);
        const sub = (blockPx - gap) * 0.5;
        ctx.fillStyle = fill;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 0.8;

        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 2; c++) {
            const bx = sx + c * (sub + gap);
            const by = sy + r * (sub + gap);
            ctx.fillRect(bx, by, sub, sub);
            if (blockPx >= 16) ctx.strokeRect(bx, by, sub, sub);
          }
        }
      } else {
        ctx.fillStyle = fill;
        ctx.fillRect(sx, sy, blockPx, blockPx);
      }
      return;
    }

    if (type === 'high') {
      ctx.fillStyle = '#193050';
      ctx.fillRect(sx, sy, blockPx, blockPx);
      if (blockPx >= 6) {
        ctx.strokeStyle = 'rgba(110, 195, 240, 0.55)';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(sx, sy, blockPx, blockPx);
      }
      return;
    }

    if (type === 'tower') {
      ctx.fillStyle = '#203e66';
      ctx.fillRect(sx, sy, blockPx, blockPx);
      if (blockPx >= 6) {
        ctx.strokeStyle = 'rgba(140, 225, 255, 0.72)';
        ctx.lineWidth = 1;
        ctx.strokeRect(sx, sy, blockPx, blockPx);
        // Inner rooftop crown outline
        if (detailed && blockPx >= 12) {
          const inset = blockPx * 0.24;
          ctx.strokeStyle = 'rgba(0, 255, 247, 0.45)';
          ctx.lineWidth = 0.8;
          ctx.strokeRect(sx + inset, sy + inset, blockPx - inset * 2, blockPx - inset * 2);
        }
      }
      return;
    }

    if (type === 'mega') {
      ctx.fillStyle = '#283655';
      ctx.fillRect(sx, sy, blockPx, blockPx);
      ctx.strokeStyle = '#ffaa33';
      ctx.lineWidth = Math.max(1.2, Math.min(2, blockPx * 0.08));
      ctx.strokeRect(sx, sy, blockPx, blockPx);

      // Subtle diamond landmark emblem at center
      if (blockPx >= 8) {
        const mx = sx + blockPx * 0.5;
        const my = sy + blockPx * 0.5;
        const d = Math.max(2.5, blockPx * 0.22);
        ctx.beginPath();
        ctx.moveTo(mx, my - d);
        ctx.lineTo(mx + d, my);
        ctx.lineTo(mx, my + d);
        ctx.lineTo(mx - d, my);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255, 170, 51, 0.85)';
        ctx.fill();
      }
    }
  }

  setMissionWaypoint(x, z, label = 'MISSION', colorHex = 0xffaa33) {
    const cssColor = '#' + colorHex.toString(16).padStart(6, '0');
    this.missionWaypoint = { x, z, label, color: colorHex, cssColor };
    if (!this.sideWaypoint) this.navPreference = 'mission';
    this.missionBeacon.group.position.set(x, 0, z);
    this.missionBeacon.group.visible = true;
    this.missionBeacon.outerMat.color.setHex(colorHex);
    this.missionBeacon.ringMat.color.setHex(colorHex);
    this.missionBeacon.diamondMat.color.setHex(colorHex);
    this.computeGpsRoute(true);
    this.updateWaypointLabels();
  }

  clearMissionWaypoint() {
    this.missionWaypoint = null;
    this.missionBeacon.group.visible = false;
    this.computeGpsRoute(true);
    this.updateWaypointLabels();
  }

  setSideWaypoint(x, z, label) {
    this.sideWaypoint = { x, z, label, color: SIDE_COLOR, cssColor: '#4df3ff' };
    this.sideBeacon.group.position.set(x, 0, z);
    this.sideBeacon.group.visible = true;
    this.selectRoute('side');
  }

  clearSideWaypoint() {
    this.sideWaypoint = null;
    this.sideBeacon.group.visible = false;
    this.selectRoute('mission');
  }

  // Single custom pin: placing a new pin moves/replaces only the custom pin (never touches the mission)
  setCustomWaypoint(x, z, label = 'PIN', colorHex = 0xff00ff) {
    const cssColor = '#' + colorHex.toString(16).padStart(6, '0');
    this.customWaypoint = { x, z, label, color: colorHex, cssColor };
    this.customBeacon.group.position.set(x, 0, z);
    this.customBeacon.group.visible = true;
    this.customBeacon.outerMat.color.setHex(colorHex);
    this.customBeacon.ringMat.color.setHex(colorHex);
    this.customBeacon.diamondMat.color.setHex(colorHex);
    if (!this.missionWaypoint && !this.sideWaypoint) {
      this.navPreference = 'custom';
    }
    this.computeGpsRoute(true);
    this.updateWaypointLabels();
  }

  clearCustomWaypoint() {
    this.customWaypoint = null;
    this.customBeacon.group.visible = false;
    if (this.navPreference === 'custom') {
      this.navPreference = this.missionWaypoint ? 'mission' : 'side';
    }
    this.computeGpsRoute(true);
    this.updateWaypointLabels();
  }

  clearWaypoint() {
    this.clearCustomWaypoint();
  }

  // Snap world coordinate to nearest road intersection index (avenue centers are at i * cellSize - roadWidth / 2)
  worldToIntersection(wx, wz) {
    const halfRoad = this.roadWidth * 0.5;
    return {
      ix: Math.round((wx + halfRoad) / this.cellSize),
      iz: Math.round((wz + halfRoad) / this.cellSize)
    };
  }

  intersectionToWorld(ix, iz) {
    const halfRoad = this.roadWidth * 0.5;
    return {
      x: ix * this.cellSize - halfRoad,
      z: iz * this.cellSize - halfRoad
    };
  }

  // Check if an avenue intersection (ix, iz) is swallowed inside a 380m Megabuilding footprint
  isIntersectionBlockedByMega(ix, iz) {
    const mgx = Math.round(ix / 6) * 6;
    const mgz = Math.round(iz / 6) * 6;
    if (this.getCellInfo(mgx, mgz).type !== 'mega') return false;

    const pt = this.intersectionToWorld(ix, iz);
    const megaCenterX = mgx * this.cellSize + this.cityBlockSize * 0.5;
    const megaCenterZ = mgz * this.cellSize + this.cityBlockSize * 0.5;
    return Math.abs(pt.x - megaCenterX) < 215 && Math.abs(pt.z - megaCenterZ) < 215;
  }

  // Find the two avenue intersections (nodeA, nodeB) bounding the exact road block the player is currently in
  getCurrentRoadSegmentNodes(px, pz) {
    const halfRoad = this.roadWidth * 0.5;
    const nearestIx = Math.round((px + halfRoad) / this.cellSize);
    const nearestIz = Math.round((pz + halfRoad) / this.cellSize);
    const distToNSRoad = Math.abs(px - (nearestIx * this.cellSize - halfRoad));
    const distToEWRoad = Math.abs(pz - (nearestIz * this.cellSize - halfRoad));

    if (distToNSRoad <= distToEWRoad) {
      // Player is on North-South avenue `nearestIx`
      const izLow = Math.floor((pz + halfRoad) / this.cellSize);
      return {
        nodeA: { ix: nearestIx, iz: izLow },
        nodeB: { ix: nearestIx, iz: izLow + 1 }
      };
    } else {
      // Player is on East-West avenue `nearestIz`
      const ixLow = Math.floor((px + halfRoad) / this.cellSize);
      return {
        nodeA: { ix: ixLow, iz: nearestIz },
        nodeB: { ix: ixLow + 1, iz: nearestIz }
      };
    }
  }

  // Persistent A* on the avenue grid: starts from the exact road block containing the player,
  // preserves incoming segment so upcoming corners are NEVER deleted mid-block, and avoids Megabuildings!
  computeGpsRoute(force = false) {
    const navTarget = this.getActiveNavTarget();
    if (!navTarget) {
      this.gpsPath = [];
      this.routeGoalKey = '';
      return;
    }

    const goal = this.worldToIntersection(navTarget.x, navTarget.z);
    const goalKey = `${goal.ix},${goal.iz}`;
    if (!force && goalKey === this.routeGoalKey && this.gpsPath.length > 0) return;
    this.routeGoalKey = goalKey;

    const { nodeA, nodeB } = this.getCurrentRoadSegmentNodes(this.playerX, this.playerZ);
    const wA = this.intersectionToWorld(nodeA.ix, nodeA.iz);
    const wB = this.intersectionToWorld(nodeB.ix, nodeB.iz);

    const encode = (ix, iz) => ix + ',' + iz;
    const keyA = encode(nodeA.ix, nodeA.iz);
    const keyB = encode(nodeB.ix, nodeB.iz);
    const goalIdxKey = encode(goal.ix, goal.iz);

    // Trivial case: goal is already one of the current road block endpoints
    if (goalIdxKey === keyA) {
      this.gpsPath = [wB, wA];
      this.routeTargetIdx = 1;
      return;
    }
    if (goalIdxKey === keyB) {
      this.gpsPath = [wA, wB];
      this.routeTargetIdx = 1;
      return;
    }

    const manhattan = Math.abs(goal.ix - nodeA.ix) + Math.abs(goal.iz - nodeA.iz);
    if (manhattan > 56) {
      const corner = this.intersectionToWorld(goal.ix, nodeB.iz);
      const goalW = this.intersectionToWorld(goal.ix, goal.iz);
      this.gpsPath = [wA, wB, corner, goalW];
      this.routeTargetIdx = 1;
      return;
    }

    const minX = Math.max(-CITY_HALF_BLOCKS, Math.min(nodeA.ix, nodeB.ix, goal.ix) - 5);
    const maxX = Math.min(CITY_HALF_BLOCKS, Math.max(nodeA.ix, nodeB.ix, goal.ix) + 5);
    const minZ = Math.max(-CITY_HALF_BLOCKS, Math.min(nodeA.iz, nodeB.iz, goal.iz) - 5);
    const maxZ = Math.min(CITY_HALF_BLOCKS, Math.max(nodeA.iz, nodeB.iz, goal.iz) + 5);

    const gA = Math.hypot(this.playerX - wA.x, this.playerZ - wA.z) / this.cellSize;
    const gB = Math.hypot(this.playerX - wB.x, this.playerZ - wB.z) / this.cellSize;
    const hA = Math.abs(goal.ix - nodeA.ix) + Math.abs(goal.iz - nodeA.iz);
    const hB = Math.abs(goal.ix - nodeB.ix) + Math.abs(goal.iz - nodeB.iz);

    // Initial travel direction along the current block so A* counts a 90° turn at nodeA/nodeB properly
    const dirA = (nodeA.ix < nodeB.ix) ? 1 : (nodeA.ix > nodeB.ix ? 0 : (nodeA.iz < nodeB.iz ? 3 : 2));
    const dirB = (nodeB.ix > nodeA.ix) ? 0 : (nodeB.ix < nodeA.ix ? 1 : (nodeB.iz > nodeA.iz ? 2 : 3));

    const open = [
      { ix: nodeA.ix, iz: nodeA.iz, key: keyA, f: gA + hA, dir: dirA, root: 'A' },
      { ix: nodeB.ix, iz: nodeB.iz, key: keyB, f: gB + hB, dir: dirB, root: 'B' }
    ];
    const gScore = new Map([[keyA, gA], [keyB, gB]]);
    const cameFrom = new Map();
    const closed = new Set();

    const dirs = [
      { dx: 1, dz: 0, id: 0 },
      { dx: -1, dz: 0, id: 1 },
      { dx: 0, dz: 1, id: 2 },
      { dx: 0, dz: -1, id: 3 }
    ];

    let found = false;
    let expansions = 0;

    while (open.length > 0 && expansions < 2600) {
      expansions++;
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestIdx].f) bestIdx = i;
      }
      const curr = open.splice(bestIdx, 1)[0];

      if (curr.key === goalIdxKey) {
        found = true;
        break;
      }
      if (closed.has(curr.key)) continue;
      closed.add(curr.key);

      const currG = gScore.get(curr.key);

      for (let d = 0; d < 4; d++) {
        const nx = curr.ix + dirs[d].dx;
        const nz = curr.iz + dirs[d].dz;
        if (nx < minX || nx > maxX || nz < minZ || nz > maxZ) continue;

        const nKey = encode(nx, nz);
        if (closed.has(nKey)) continue;

        // Avoid routing through 380m Megabuildings (unless goal itself was placed there)
        if (nKey !== goalIdxKey && this.isIntersectionBlockedByMega(nx, nz)) continue;

        // Prefer Grand Express Boulevards (cost 0.72) & penalize unnecessary turns for clean high-speed routes
        const onBoulevard = isBoulevardIntersection(nx, nz);
        const turnPenalty = (curr.dir !== -1 && curr.dir !== dirs[d].id) ? 0.18 : 0;
        const tentativeG = currG + (onBoulevard ? 0.72 : 1.0) + turnPenalty;

        if (!gScore.has(nKey) || tentativeG < gScore.get(nKey)) {
          gScore.set(nKey, tentativeG);
          cameFrom.set(nKey, { ix: curr.ix, iz: curr.iz, key: curr.key });
          const h = (Math.abs(goal.ix - nx) + Math.abs(goal.iz - nz)) * 0.72;
          open.push({ ix: nx, iz: nz, key: nKey, f: tentativeG + h, dir: dirs[d].id });
        }
      }
    }

    if (!found) {
      const corner = this.intersectionToWorld(goal.ix, nodeB.iz);
      this.gpsPath = [wA, wB, corner, { x: navTarget.x, z: navTarget.z }];
      this.routeTargetIdx = 1;
      return;
    }

    // Reconstruct path back to whichever root (keyA or keyB) won
    const rev = [];
    let k = goalIdxKey;
    let node = { ix: goal.ix, iz: goal.iz };
    while (k && k !== keyA && k !== keyB) {
      rev.push(this.intersectionToWorld(node.ix, node.iz));
      const prev = cameFrom.get(k);
      if (!prev) break;
      node = prev;
      k = prev.key;
    }

    if (k === keyA) {
      rev.push(wA);
      rev.push(wB); // wB is behind, wA is ahead: segment 0 is wB -> wA!
    } else {
      rev.push(wB);
      rev.push(wA); // wA is behind, wB is ahead: segment 0 is wA -> wB!
    }
    rev.reverse();

    this.gpsPath = rev;
    this.routeTargetIdx = 1;
  }

  // Turn-by-turn GPS guidance for the Mission HUD
  getNextTurnInfo() {
    const navTarget = this.getActiveNavTarget();
    if (!navTarget) return null;

    const totalDist = Math.round(Math.hypot(navTarget.x - this.playerX, navTarget.z - this.playerZ));
    if (totalDist < 120 || this.gpsPath.length < 2) {
      return { action: 'ARRIVING', dist: totalDist };
    }

    // Start from current active route vertex ahead of player (never look behind!)
    let targetIdx = Math.min(Math.max(1, this.routeTargetIdx), this.gpsPath.length - 1);

    const nextPt = this.gpsPath[targetIdx];
    const distToNext = Math.round(Math.hypot(nextPt.x - this.playerX, nextPt.z - this.playerZ));

    // Check if there is a turn at targetIdx (compare incoming segment vs outgoing segment)
    const fx = Math.sin(this.playerDir);
    const fz = Math.cos(this.playerDir);
    const toNextX = nextPt.x - this.playerX;
    const toNextZ = nextPt.z - this.playerZ;
    const toNextLen = Math.hypot(toNextX, toNextZ) || 1;
    const nx = toNextX / toNextLen;
    const nz = toNextZ / toNextLen;

    const dotHeading = fx * nx + fz * nz;
    const crossHeading = fx * nz - fz * nx; // < 0 is LEFT, > 0 is RIGHT

    // If player is facing away from the immediate next route point, guide them onto the route
    if (dotHeading < -0.35) {
      return { action: 'TURN_AROUND', dist: distToNext };
    }
    if (dotHeading < 0.72) {
      return { action: crossHeading < 0 ? 'LEFT' : 'RIGHT', dist: distToNext };
    }

    // Otherwise look ahead along the straightaway for the next corner
    for (let i = targetIdx; i < this.gpsPath.length - 1; i++) {
      const a = this.gpsPath[i - 1];
      const b = this.gpsPath[i];
      const c = this.gpsPath[i + 1];
      const v1x = b.x - a.x;
      const v1z = b.z - a.z;
      const v2x = c.x - b.x;
      const v2z = c.z - b.z;
      const crossCorner = v1x * v2z - v1z * v2x;
      if (Math.abs(crossCorner) > 100) {
        const distToCorner = Math.round(Math.hypot(b.x - this.playerX, b.z - this.playerZ));
        if (distToCorner < 260) {
          return { action: crossCorner < 0 ? 'LEFT' : 'RIGHT', dist: distToCorner };
        }
        return { action: 'STRAIGHT', dist: distToCorner };
      }
    }

    return { action: 'STRAIGHT', dist: totalDist };
  }

  updateWaypointLabels() {
    if (this.fullMapWaypointInfoEl) {
      const parts = [];
      const active = this.getActiveNavTarget();
      for (const route of ROUTE_ORDER) {
        const waypoint = this[route + 'Waypoint'];
        if (!waypoint) continue;
        const dist = Math.round(Math.hypot(waypoint.x - this.playerX, waypoint.z - this.playerZ));
        const star = waypoint === active ? ' ★' : '';
        parts.push(`${ROUTE_LABELS[route]}${star}: ${dist}M`);
      }
      const hint = parts.length > 1 ? ' · [N] TROCAR ROTA ATIVA' : ' · CLIQUE NO MAPA P/ MARCAR PIN';
      this.fullMapWaypointInfoEl.textContent = parts.length > 0
        ? parts.join(' | ') + hint
        : 'CLIQUE NO MAPA P/ MARCAR PIN · ARRASTE PAN · SCROLL ZOOM';
    }
  }

  showToast(message) {
    if (!this.mapToastEl) return;
    this.mapToastEl.textContent = message;
    this.mapToastEl.classList.add('show');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.mapToastEl.classList.remove('show');
    }, 2600);
  }

  openFullMap() {
    if (!this.fullMapOverlay) return;
    this.isOpen = true;
    this.mapCenterX = this.playerX;
    this.mapCenterZ = this.playerZ;
    this.fullMapOverlay.style.display = 'flex';
    this.resizeFullMap();
    this.renderFullMap();
  }

  closeFullMap() {
    if (!this.fullMapOverlay) return;
    this.isOpen = false;
    this.isDragging = false;
    this.fullMapOverlay.style.display = 'none';
  }

  setMinimapVisible(visible) {
    if (this.minimapContainer) {
      this.minimapContainer.style.display = visible ? 'flex' : 'none';
    }
  }

  resizeFullMap() {
    if (!this.fullMapCanvas) return;
    const rect = this.fullMapCanvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const width = Math.floor(rect.width);
      const height = Math.floor(rect.height);
      if (this.fullMapCanvas.width !== width) this.fullMapCanvas.width = width;
      if (this.fullMapCanvas.height !== height) this.fullMapCanvas.height = height;
      this.minMapScale = Math.max(width, height) / (CITY_HALF_SIZE * 2);
      this.setFullMapView(this.mapScale, this.mapCenterX, this.mapCenterZ);
    }
  }

  setFullMapView(scale, centerX, centerZ) {
    const { width, height } = this.fullMapCanvas;
    this.mapScale = MathUtils.clamp(scale, this.minMapScale, Math.max(this.minMapScale, this.maxMapScale));
    const limitX = Math.max(0, CITY_HALF_SIZE - width / (2 * this.mapScale));
    const limitZ = Math.max(0, CITY_HALF_SIZE - height / (2 * this.mapScale));
    this.mapCenterX = MathUtils.clamp(centerX, -limitX, limitX);
    this.mapCenterZ = MathUtils.clamp(centerZ, -limitZ, limitZ);
  }

  bindFullMapEvents() {
    if (!this.fullMapCanvas) return;

    const centerBtn = document.getElementById('mapCenterBtn');
    const clearWpBtn = document.getElementById('mapClearWpBtn');
    const closeBtn = document.getElementById('mapCloseBtn');

    if (centerBtn) {
      centerBtn.addEventListener('click', () => {
        this.setFullMapView(this.mapScale, this.playerX, this.playerZ);
        this.renderFullMap();
      });
    }
    if (clearWpBtn) {
      clearWpBtn.addEventListener('click', () => {
        this.clearWaypoint();
        this.renderFullMap();
      });
    }
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        if (this.onCloseCallback) this.onCloseCallback();
      });
    }

    this.fullMapCanvas.addEventListener('mousedown', (e) => {
      if (!this.isOpen || e.button !== 0) return;
      this.isDragging = true;
      this.dragMoved = false;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isOpen || !this.isDragging) return;
      const dxPx = e.clientX - this.dragStartX;
      const dyPx = e.clientY - this.dragStartY;
      if (!this.dragMoved && Math.hypot(dxPx, dyPx) <= 4) return;
      this.dragMoved = true;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;

      // Remember: screen +X is world -X, screen +Y is world -Z
      this.setFullMapView(this.mapScale, this.mapCenterX + dxPx / this.mapScale,
        this.mapCenterZ + dyPx / this.mapScale);
    });

    window.addEventListener('mouseup', (e) => {
      if (!this.isOpen || !this.isDragging || e.button !== 0) return;
      this.isDragging = false;

      // Clean click: select Mission or Custom Pin if clicked nearby, otherwise place/move the single Custom Pin
      if (!this.dragMoved && e.target === this.fullMapCanvas) {
        const rect = this.fullMapCanvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const cx = this.fullMapCanvas.width * 0.5;
        const cy = this.fullMapCanvas.height * 0.5;

        const hit = (x, z, radius) => Math.hypot(
          mx - (cx - (x - this.mapCenterX) * this.mapScale),
          my - (cy - (z - this.mapCenterZ) * this.mapScale)
        ) <= radius;

        for (const route of ROUTE_ORDER) {
          const waypoint = this[route + 'Waypoint'];
          if (waypoint && hit(waypoint.x, waypoint.z, 16)) {
            this.selectRoute(route);
            this.renderFullMap();
            return;
          }
        }

        const signals = window.game?.cityReactivity?.hiddenSignals ?? [];
        const intel = window.game?.progress?.data.signalIntel;
        const revealed = signals.find(({cfg, collected}) =>
          !collected && intel?.[cfg.id] === 'exact' && hit(cfg.x, cfg.z, 13));
        if (revealed) {
          const { x, z, code, id } = revealed.cfg;
          this.setCustomWaypoint(x, z, code, SIGNAL_COLOR);
          this.customWaypoint.signalId = id;
          this.selectRoute('custom');
          this.renderFullMap();
          return;
        }

        // Otherwise place/move the single Custom Pin (clamped strictly inside the 6km city & snapped to avenue intersection)
        const wx = this.mapCenterX - (mx - cx) / this.mapScale;
        const wz = this.mapCenterZ - (my - cy) / this.mapScale;
        const maxPinIdx = CITY_HALF_BLOCKS - 1;
        const rawInter = this.worldToIntersection(wx, wz);
        const clampedIx = Math.max(-maxPinIdx, Math.min(maxPinIdx, rawInter.ix));
        const clampedIz = Math.max(-maxPinIdx, Math.min(maxPinIdx, rawInter.iz));
        const snapped = this.intersectionToWorld(clampedIx, clampedIz);
        this.setCustomWaypoint(snapped.x, snapped.z, 'PIN', 0xff00ff);
        this.renderFullMap();
      }
    });

    this.fullMapCanvas.addEventListener('wheel', (e) => {
      if (!this.isOpen || e.deltaY === 0) return;
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.15 : 0.87;
      this.setFullMapView(this.mapScale * zoomFactor, this.mapCenterX, this.mapCenterZ);
      this.renderFullMap();
    }, { passive: false });

    const mapResizeObserver = new ResizeObserver(() => {
      if (this.isOpen) {
        this.resizeFullMap();
        this.renderFullMap();
      }
    });
    mapResizeObserver.observe(this.fullMapCanvas);
  }

  animateBeacon(beacon, wx, wz, dt) {
    const dist = Math.hypot(wx - this.playerX, wz - this.playerZ);
    const beamFade = Math.max(0, Math.min(1, (dist - 40) / 140));
    beacon.outerMat.opacity = 0.14 * beamFade;
    beacon.innerMat.opacity = 0.28 * beamFade;

    const ringScale = 1 + Math.sin(this.beaconPulse) * 0.14;
    beacon.ring.scale.set(ringScale, 1, ringScale);
    beacon.ring.rotation.y += dt * 0.7;
    beacon.innerRing.rotation.y -= dt * 1.1;
    beacon.diamond.rotation.y += dt * 1.4;
    beacon.diamond.rotation.x += dt * 0.6;
    beacon.holoGroup.position.y = Math.max(25, Math.min(80, this.playerY)) + Math.sin(this.beaconPulse * 0.8) * 2.5;
    return dist;
  }

  cargoRadarRange() {
    const radarOwned = window.game?.progress?.hasEquipment(LONG_RANGE_RADAR.id);
    return radarOwned ? LONG_RANGE_RADAR.cargoRange : BASE_CARGO_RANGE;
  }

  update(playerPos, playerDir, delta) {
    this.playerX = playerPos.x;
    this.playerY = playerPos.y;
    this.playerZ = playerPos.z;
    this.playerDir = playerDir;

    const dt = delta || 0.016;
    this.beaconPulse += dt * 2.4;

    if (this.getActiveNavTarget()) {
      this.updateRouteProgress();
    }

    // Animate & check active mission beacon
    if (this.missionWaypoint && this.missionBeacon.group.visible) {
      const dist = this.animateBeacon(this.missionBeacon, this.missionWaypoint.x, this.missionWaypoint.z, dt);
      if (dist < 42 && this.getActiveNavTarget() !== this.sideWaypoint && this.onWaypointReached) {
        this.onWaypointReached(this.missionWaypoint);
      }
    }

    if (this.sideWaypoint) {
      const { x, z } = this.sideWaypoint;
      const dist = this.animateBeacon(this.sideBeacon, x, z, dt);
      if (dist < 42 && this.playerY <= 85 && this.getActiveNavTarget() === this.sideWaypoint) {
        this.onSideWaypointReached?.();
      }
    }

    // Animate & check single custom pin beacon
    if (this.customWaypoint && this.customBeacon.group.visible) {
      const dist = this.animateBeacon(this.customBeacon, this.customWaypoint.x, this.customWaypoint.z, dt);
      if (dist < 42 && this.getActiveNavTarget() === this.customWaypoint) {
        this.clearCustomWaypoint();
        this.showToast('>> PIN ALCANÇADO — MODO MANUAL <<');
        if (window.game && window.game.player && typeof window.game.player.disengageAutopilotAndHover === 'function') {
          window.game.player.disengageAutopilotAndHover();
        }
        if (window.game && window.game.player && window.game.player.soundChimeUp) {
          const s = window.game.player.soundChimeUp;
          if (s.isPlaying) s.stop();
          s.play();
        }
      }
    }

    // Render circular minimap throttled to ~24 FPS (saves ~60% of 2D Canvas CPU time)
    if (this.minimapContainer && this.minimapContainer.style.display !== 'none') {
      this.minimapAccum = (this.minimapAccum || 0) + (dt || 0.016);
      if (this.minimapAccum >= 0.042) {
        this.minimapAccum = 0;
        this.renderMinimap();
      }
    }

    // Render full map when open
    if (this.isOpen) {
      this.renderFullMap();
    }
  }

  renderMinimap() {
    const ctx = this.minimapCtx;
    if (!ctx) return;

    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const radius = Math.min(cx, cy) - 4;
    const hostiles = window.game?.spinnerDuel?.hostiles ?? NO_HOSTILES;
    const scale = hostiles.length > 0 ? 0.26 : 0.095; // tighter radar scale during combat

    ctx.clearRect(0, 0, w, h);

    ctx.save();
    // Circular clip
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    // Radar background
    ctx.fillStyle = 'rgba(6, 10, 20, 0.86)';
    ctx.fillRect(0, 0, w, h);

    // Heading-up world transform
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.playerDir);

    const worldRadius = (radius / scale) + this.cellSize * 2;
    const minGx = Math.floor((this.playerX - worldRadius) / this.cellSize);
    const maxGx = Math.floor((this.playerX + worldRadius) / this.cellSize);
    const minGz = Math.floor((this.playerZ - worldRadius) / this.cellSize);
    const maxGz = Math.floor((this.playerZ + worldRadius) / this.cellSize);
    const blockPx = this.cityBlockSize * scale;
    const roadHalf = this.roadWidth * 0.5;

    // 1. Subtle road & major skyway grid
    const spanPx = (worldRadius + this.cellSize) * scale;
    for (let gx = minGx; gx <= maxGx + 1; gx++) {
      const roadX = gx * this.cellSize - roadHalf;
      const sx = -(roadX - this.playerX) * scale;
      const isSkyway = (gx % 6 === 0);
      ctx.strokeStyle = isSkyway ? 'rgba(0, 225, 245, 0.26)' : 'rgba(40, 75, 115, 0.28)';
      ctx.lineWidth = isSkyway ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(sx, -spanPx);
      ctx.lineTo(sx, spanPx);
      ctx.stroke();
    }
    for (let gz = minGz; gz <= maxGz + 1; gz++) {
      const roadZ = gz * this.cellSize - roadHalf;
      const sy = -(roadZ - this.playerZ) * scale;
      const isSkyway = (gz % 6 === 0);
      ctx.strokeStyle = isSkyway ? 'rgba(0, 225, 245, 0.26)' : 'rgba(40, 75, 115, 0.28)';
      ctx.lineWidth = isSkyway ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(-spanPx, sy);
      ctx.lineTo(spanPx, sy);
      ctx.stroke();
    }

    // 2. Architectural building footprints (finite 6km x 6km city)
    for (let gx = minGx; gx <= maxGx; gx++) {
      for (let gz = minGz; gz <= maxGz; gz++) {
        if (!isBlockInsideCity(gx, gz)) continue;
        const cell = this.getCellInfo(gx, gz);
        const wx = gx * this.cellSize;
        const wz = gz * this.cellSize;

        // Top-down: screen +X = world -X, screen +Y = world -Z
        const sx = -(wx + this.cityBlockSize - this.playerX) * scale;
        const sy = -(wz + this.cityBlockSize - this.playerZ) * scale;

        this.drawBlockFootprint(ctx, sx, sy, blockPx, cell, true);
      }
    }

    // 3. Draw remaining GPS avenue route polyline ahead of the player (no software shadowBlur!)
    const navTarget = this.getActiveNavTarget();
    if (navTarget && this.gpsPath.length > 0) {
      ctx.save();
      ctx.strokeStyle = navTarget.cssColor || '#ff00ff';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      const startDrawIdx = Math.min(Math.max(1, this.routeTargetIdx), this.gpsPath.length - 1);
      for (let i = startDrawIdx; i < this.gpsPath.length; i++) {
        const pt = this.gpsPath[i];
        ctx.lineTo(-(pt.x - this.playerX) * scale, -(pt.z - this.playerZ) * scale);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 4. Draw all waypoints (custom pins + mission waypoint on top)
    const edgeArrows = [];
    const drawPinOnRadar = (wp, isPrimary) => {
      const dx = wp.x - this.playerX;
      const dz = wp.z - this.playerZ;
      const sx = -dx * scale;
      const sy = -dz * scale;
      const distPx = Math.hypot(sx, sy);

      if (distPx <= radius - 10) {
        ctx.beginPath();
        ctx.arc(sx, sy, isPrimary ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fillStyle = wp.cssColor || '#ff00ff';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = isPrimary ? 1.6 : 1;
        ctx.stroke();
      } else {
        const cosD = Math.cos(this.playerDir);
        const sinD = Math.sin(this.playerDir);
        const rx = sx * cosD - sy * sinD;
        const ry = sx * sinD + sy * cosD;
        edgeArrows.push({ angle: Math.atan2(ry, rx), color: wp.cssColor || '#ff00ff', isPrimary });
      }
    };

    if (this.customWaypoint) {
      drawPinOnRadar(this.customWaypoint, navTarget === this.customWaypoint);
    }
    if (this.sideWaypoint) {
      drawPinOnRadar(this.sideWaypoint, navTarget === this.sideWaypoint);
    }
    if (this.missionWaypoint) {
      drawPinOnRadar(this.missionWaypoint, navTarget === this.missionWaypoint);
    }

    // Draw optional S.O.S. Lost Cargo diamond on circular minimap
    const sosCargo = (window.game && window.game.worldEvents) ? window.game.worldEvents.lostCargo : null;
    if (sosCargo) {
      const sdx = sosCargo.x - this.playerX;
      const sdz = sosCargo.z - this.playerZ;
      const ssx = -sdx * scale;
      const ssy = -sdz * scale;
      if (Math.hypot(ssx, ssy) <= radius - 10) {
        ctx.save();
        ctx.translate(ssx, ssy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#ffd24d';
        ctx.fillRect(-3.5, -3.5, 7, 7);
        ctx.strokeStyle = '#00d9ff';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-3.5, -3.5, 7, 7);
        ctx.restore();
      } else if (Math.hypot(sdx, sdz) <= this.cargoRadarRange()) {
        const cosD = Math.cos(this.playerDir);
        const sinD = Math.sin(this.playerDir);
        const rx = ssx * cosD - ssy * sinD;
        const ry = ssx * sinD + ssy * cosD;
        edgeArrows.push({ angle: Math.atan2(ry, rx), color: '#ffd24d', isPrimary: false });
      }
    }

    // Draw nearby Sky-Docks on circular minimap
    const skyDocksMini = (window.game && window.game.cityReactivity) ? window.game.cityReactivity.skyDocks : null;
    if (skyDocksMini) {
      for (let i = 0; i < skyDocksMini.length; i++) {
        const cfg = skyDocksMini[i].cfg;
        const ddx = cfg.x - this.playerX;
        const ddz = cfg.z - this.playerZ;
        const dsx = -ddx * scale;
        const dsy = -ddz * scale;
        if (Math.hypot(dsx, dsy) <= radius - 10) {
          ctx.save();
          ctx.translate(dsx, dsy);
          ctx.fillStyle = 'rgba(6, 12, 24, 0.9)';
          ctx.fillRect(-4.5, -4.5, 9, 9);
          ctx.strokeStyle = cfg.cssColor;
          ctx.lineWidth = 1.4;
          ctx.strokeRect(-4.5, -4.5, 9, 9);
          ctx.fillStyle = cfg.cssColor;
          ctx.fillRect(-1.5, -1.5, 3, 3);
          ctx.restore();
        }
      }
    }

    let nearestHostile = null;
    let nearestDistance = Infinity;
    for (const contact of hostiles) {
      const { x, y, z } = contact.position;
      const dx = x - this.playerX;
      const dz = z - this.playerZ;
      const distance = Math.hypot(dx, y - this.playerY, dz);
      if (distance < nearestDistance) {
        nearestHostile = contact;
        nearestDistance = distance;
      }
      const markerScale = Math.min(scale, (radius - 12) / Math.max(1, Math.hypot(dx, dz)));
      drawHostileMarker(ctx, -dx * markerScale, -dz * markerScale, contact.id);
    }

    ctx.restore(); // end world rotation

    // Subtle radar range rings
    ctx.strokeStyle = 'rgba(0, 255, 247, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    // North indicator on radar rim
    const northAngle = this.playerDir - Math.PI / 2;
    const nx = cx + Math.cos(northAngle) * (radius - 11);
    const ny = cy + Math.sin(northAngle) * (radius - 11);
    ctx.fillStyle = '#00fff7';
    ctx.font = 'bold 10px "Share Tech Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny);

    // Off-screen waypoint arrows on circular rim
    for (let i = 0; i < edgeArrows.length; i++) {
      const ea = edgeArrows[i];
      const ax = cx + Math.cos(ea.angle) * (radius - 8);
      const ay = cy + Math.sin(ea.angle) * (radius - 8);
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(ea.angle + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, ea.isPrimary ? -7 : -5);
      ctx.lineTo(ea.isPrimary ? 5.5 : 4, ea.isPrimary ? 5.5 : 4);
      ctx.lineTo(0, 2);
      ctx.lineTo(ea.isPrimary ? -5.5 : -4, ea.isPrimary ? 5.5 : 4);
      ctx.closePath();
      ctx.fillStyle = ea.color;
      ctx.fill();
      ctx.restore();
    }

    // Player arrow at center (always pointing UP in heading-up mode)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fillStyle = '#00fff7';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    ctx.restore(); // end circular clip

    // Outer neon border
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 255, 247, 0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (this.minimapHostileEl) {
      this.minimapHostileEl.hidden = !nearestHostile;
      if (nearestHostile) {
        const vertical = Math.round(nearestHostile.position.y - this.playerY);
        const altitude = vertical === 0 ? 'MESMA ALT' : `${vertical > 0 ? '↑' : '↓'} ${Math.abs(vertical)} M`;
        const readout = `COMBATE · #${nearestHostile.id} ${Math.round(nearestDistance)} M · ${altitude}`;
        if (this.minimapHostileEl.textContent !== readout) this.minimapHostileEl.textContent = readout;
      }
    }

    // Update minimap text readouts
    if (this.minimapSectorEl) {
      const secX = Math.floor(this.playerX / this.cellSize);
      const secZ = Math.floor(this.playerZ / this.cellSize);
      this.minimapSectorEl.textContent = `SEC [${secX}, ${secZ}]`;
    }
    if (this.minimapWaypointEl) {
      if (navTarget) {
        const navDist = Math.round(Math.hypot(navTarget.x - this.playerX, navTarget.z - this.playerZ));
        this.minimapWaypointEl.style.display = 'block';
        this.minimapWaypointEl.style.borderColor = navTarget.cssColor;
        this.minimapWaypointEl.textContent = `${navTarget.label}: ${navDist}M`;
      } else {
        this.minimapWaypointEl.style.display = 'none';
      }
    }
  }

  renderFullMap() {
    const ctx = this.fullMapCtx;
    if (!ctx) return;

    const w = this.fullMapCanvas.width;
    const h = this.fullMapCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const scale = this.mapScale;

    // Helper: convert world (wx, wz) to full-map canvas (sx, sy)
    const toScreenX = (wx) => cx - (wx - this.mapCenterX) * scale;
    const toScreenY = (wz) => cy - (wz - this.mapCenterZ) * scale;

    // 0. Draw the city floor across the viewport
    const cityLeft = toScreenX(CITY_HALF_SIZE);
    const cityRight = toScreenX(-CITY_HALF_SIZE);
    const cityTop = toScreenY(CITY_HALF_SIZE);
    const cityBottom = toScreenY(-CITY_HALF_SIZE);
    ctx.fillStyle = '#070c18';
    ctx.fillRect(0, 0, w, h);

    // 1. Draw the 4 distinct District Zone fills
    for (let i = 0; i < DISTRICT_ZONES.length; i++) {
      const zone = DISTRICT_ZONES[i];
      ctx.beginPath();
      for (let p = 0; p < zone.polygon.length; p++) {
        const px = toScreenX(zone.polygon[p].x);
        const py = toScreenY(zone.polygon[p].z);
        if (p === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = zone.district.mapTint;
      ctx.fill();
    }

    // Visible world bounds clamped to the 6km x 6km city blocks
    const halfW = (w * 0.5) / scale + this.cellSize * 2;
    const halfH = (h * 0.5) / scale + this.cellSize * 2;
    const minGx = Math.max(-CITY_HALF_BLOCKS, Math.floor((this.mapCenterX - halfW) / this.cellSize));
    const maxGx = Math.min(CITY_HALF_BLOCKS - 1, Math.floor((this.mapCenterX + halfW) / this.cellSize));
    const minGz = Math.max(-CITY_HALF_BLOCKS, Math.floor((this.mapCenterZ - halfH) / this.cellSize));
    const maxGz = Math.min(CITY_HALF_BLOCKS - 1, Math.floor((this.mapCenterZ + halfH) / this.cellSize));
    const blockPx = Math.max(1, this.cityBlockSize * scale);
    const roadHalf = this.roadWidth * 0.5;

    // 2. Road network & major Skyways inside city limits
    for (let gx = minGx; gx <= maxGx + 1; gx++) {
      const isSkyway = (gx % 6 === 0);
      if (!isSkyway && scale < 0.09) continue;
      const roadX = gx * this.cellSize - roadHalf;
      const sx = toScreenX(roadX);
      ctx.strokeStyle = isSkyway ? 'rgba(0, 225, 245, 0.24)' : 'rgba(38, 70, 108, 0.26)';
      ctx.lineWidth = isSkyway ? Math.max(1.4, this.roadWidth * scale * 0.42) : 1;
      ctx.beginPath();
      ctx.moveTo(sx, cityTop);
      ctx.lineTo(sx, cityBottom);
      ctx.stroke();
    }
    for (let gz = minGz; gz <= maxGz + 1; gz++) {
      const isSkyway = (gz % 6 === 0);
      if (!isSkyway && scale < 0.09) continue;
      const roadZ = gz * this.cellSize - roadHalf;
      const sy = toScreenY(roadZ);
      ctx.strokeStyle = isSkyway ? 'rgba(0, 225, 245, 0.24)' : 'rgba(38, 70, 108, 0.26)';
      ctx.lineWidth = isSkyway ? Math.max(1.4, this.roadWidth * scale * 0.42) : 1;
      ctx.beginPath();
      ctx.moveTo(cityLeft, sy);
      ctx.lineTo(cityRight, sy);
      ctx.stroke();
    }

    // 3. Architectural building footprints inside the 6km x 6km city
    const detailed = scale >= 0.09;
    for (let gx = minGx; gx <= maxGx; gx++) {
      for (let gz = minGz; gz <= maxGz; gz++) {
        if (!isBlockInsideCity(gx, gz)) continue;
        const cell = this.getCellInfo(gx, gz);
        const wx = gx * this.cellSize;
        const wz = gz * this.cellSize;

        const sx = toScreenX(wx + this.cityBlockSize);
        const sy = toScreenY(wz + this.cityBlockSize);

        this.drawBlockFootprint(ctx, sx, sy, blockPx, cell, detailed);
      }
    }

    // 4. Crisp glowing District Zone borders & badges so every sector is unmistakably clear!
    for (let i = 0; i < DISTRICT_ZONES.length; i++) {
      const zone = DISTRICT_ZONES[i];
      ctx.save();
      ctx.beginPath();
      for (let p = 0; p < zone.polygon.length; p++) {
        const px = toScreenX(zone.polygon[p].x);
        const py = toScreenY(zone.polygon[p].z);
        if (p === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = zone.district.borderCss;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 5]);
      ctx.stroke();
      ctx.restore();

      // District name pill label
      const lx = toScreenX(zone.labelPos.x);
      const ly = toScreenY(zone.labelPos.z);
      if (lx > -160 && lx < w + 160 && ly > -50 && ly < h + 50) {
        ctx.save();
        ctx.font = 'bold 13px "Share Tech Mono", monospace';
        const textW = ctx.measureText(zone.district.name).width;
        ctx.fillStyle = 'rgba(6, 10, 22, 0.78)';
        ctx.fillRect(lx - textW * 0.5 - 8, ly - 10, textW + 16, 20);
        ctx.strokeStyle = zone.district.borderCss;
        ctx.lineWidth = 1;
        ctx.strokeRect(lx - textW * 0.5 - 8, ly - 10, textW + 16, 20);
        ctx.fillStyle = zone.district.primaryCss;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(zone.district.name, lx, ly);
        ctx.restore();
      }
    }

    // 5. Outer 6KM City Airspace Perimeter frame
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 255, 247, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cityLeft, cityTop, cityRight - cityLeft, cityBottom - cityTop);
    ctx.restore();

    // Draw GPS avenue route from player to primary nav target
    const px = cx - (this.playerX - this.mapCenterX) * scale;
    const py = cy - (this.playerZ - this.mapCenterZ) * scale;
    const navTarget = this.getActiveNavTarget();

    if (navTarget) {
      const wpColor = navTarget.cssColor || '#ff00ff';
      const wpx = cx - (navTarget.x - this.mapCenterX) * scale;
      const wpy = cy - (navTarget.z - this.mapCenterZ) * scale;

      ctx.save();
      ctx.strokeStyle = wpColor;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.shadowColor = wpColor;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(px, py);
      if (this.gpsPath.length > 0) {
        const startDrawIdx = Math.min(Math.max(1, this.routeTargetIdx), this.gpsPath.length - 1);
        for (let i = startDrawIdx; i < this.gpsPath.length; i++) {
          const pt = this.gpsPath[i];
          ctx.lineTo(cx - (pt.x - this.mapCenterX) * scale, cy - (pt.z - this.mapCenterZ) * scale);
        }
      } else {
        ctx.lineTo(wpx, wpy);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Helper to draw any waypoint marker on full map
    const drawFullMapMarker = (wp, isMission) => {
      const wpx = cx - (wp.x - this.mapCenterX) * scale;
      const wpy = cy - (wp.z - this.mapCenterZ) * scale;
      const wpColor = wp.cssColor || '#ff00ff';
      const isActiveTarget = (navTarget === wp);

      if (isActiveTarget && this.missionWaypoint && this.customWaypoint) {
        // Highlight whichever route (Mission or Custom Pin) is currently active for GPS/Autopilot
        ctx.beginPath();
        ctx.arc(wpx, wpy, 14, 0, Math.PI * 2);
        ctx.strokeStyle = '#00fff7';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(wpx, wpy, isMission ? 10 : 7.5, 0, Math.PI * 2);
      ctx.strokeStyle = wpColor;
      ctx.lineWidth = (isMission || isActiveTarget) ? 2.2 : 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(wpx, wpy, isMission ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      const dist = Math.round(Math.hypot(wp.x - this.playerX, wp.z - this.playerZ));
      const tag = isActiveTarget ? ' ★' : '';
      ctx.fillStyle = wpColor;
      ctx.font = ((isMission || isActiveTarget) ? 'bold 12px' : '11px') + ' "Share Tech Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${wp.label}${tag} (${dist}M)`, wpx + 14, wpy + 4);
    };

    if (this.customWaypoint) {
      drawFullMapMarker(this.customWaypoint, false);
    }
    if (this.sideWaypoint) {
      drawFullMapMarker(this.sideWaypoint, false);
    }
    if (this.missionWaypoint) {
      drawFullMapMarker(this.missionWaypoint, true);
    }

    // Draw Sky-Docks & Hidden Black Box approximate search zones on Full Map
    const reactivity = (window.game && window.game.cityReactivity) ? window.game.cityReactivity : null;
    if (reactivity) {
      const intel = reactivity.progress.data.signalIntel;
      // Uncollected signals show the best information available to the player.
      for (let i = 0; i < reactivity.hiddenSignals.length; i++) {
        const sig = reactivity.hiddenSignals[i];
        if (sig.collected) continue;
        const knowledge = intel[sig.cfg.id];
        if (knowledge === 'exact') {
          if (this.customWaypoint?.signalId !== sig.cfg.id) {
            const { x, z, code } = sig.cfg;
            drawFullMapMarker({ x, z, label: code, cssColor: '#c56bff' }, false);
          }
          continue;
        }
        const refined = knowledge === 'area';
        const x = refined ? sig.cfg.x + sig.cfg.searchOffsetX * 0.35 : sig.searchX;
        const z = refined ? sig.cfg.z + sig.cfg.searchOffsetZ * 0.35 : sig.searchZ;
        const sx = toScreenX(x);
        const sy = toScreenY(z);
        const rPx = Math.max(5, (refined ? SIGNAL_BROKER.leadRadius : sig.searchRadius) * scale);
        ctx.save();
        ctx.beginPath();
        ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(197, 107, 255, 0.08)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0, 255, 149, 0.55)';
        ctx.lineWidth = 1.3;
        ctx.setLineDash([5, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#00ff95';
        ctx.font = 'bold 11px "Share Tech Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(refined ? sig.cfg.code + ' · PISTA' : '? SINAL', sx, sy);
        ctx.restore();
      }

      // Sky-Docks (Neon Repair / Drive-Thru pads)
      for (let i = 0; i < reactivity.skyDocks.length; i++) {
        const cfg = reactivity.skyDocks[i].cfg;
        const dx = cx - (cfg.x - this.mapCenterX) * scale;
        const dy = cy - (cfg.z - this.mapCenterZ) * scale;
        ctx.save();
        ctx.translate(dx, dy);
        ctx.fillStyle = 'rgba(6, 12, 24, 0.92)';
        ctx.fillRect(-6, -6, 12, 12);
        ctx.strokeStyle = cfg.cssColor;
        ctx.lineWidth = 1.8;
        ctx.strokeRect(-6, -6, 12, 12);
        ctx.fillStyle = cfg.cssColor;
        ctx.font = 'bold 9px "Share Tech Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('H', 0, 0.5);
        ctx.restore();

        ctx.fillStyle = cfg.cssColor;
        ctx.font = '10px "Share Tech Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(cfg.name, dx + 10, dy + 3);
      }
    }

    // Draw optional S.O.S. Lost Cargo marker on Full Map
    const sosCargoFull = (window.game && window.game.worldEvents) ? window.game.worldEvents.lostCargo : null;
    if (sosCargoFull) {
      const sx = cx - (sosCargoFull.x - this.mapCenterX) * scale;
      const sy = cy - (sosCargoFull.z - this.mapCenterZ) * scale;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ffd24d';
      ctx.fillRect(-5, -5, 10, 10);
      ctx.strokeStyle = '#00d9ff';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-5, -5, 10, 10);
      ctx.restore();

      const sdist = Math.round(Math.hypot(sosCargoFull.x - this.playerX, sosCargoFull.z - this.playerZ));
      ctx.fillStyle = '#ffd24d';
      ctx.font = 'bold 11px "Share Tech Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`S.O.S. (${sdist}M · ALT ${sosCargoFull.y}M · ${Math.ceil(sosCargoFull.timeLeft)}S)`, sx + 12, sy + 4);
    }

    const hostiles = window.game?.spinnerDuel?.hostiles ?? NO_HOSTILES;
    if (this.fullMapHostileLegendEl) this.fullMapHostileLegendEl.hidden = hostiles.length === 0;
    for (const contact of hostiles) {
      const x = toScreenX(contact.position.x);
      const y = toScreenY(contact.position.z);
      drawHostileMarker(ctx, x, y, contact.id);
      ctx.save();
      ctx.fillStyle = '#ffd0ca';
      ctx.strokeStyle = '#190e16';
      ctx.lineWidth = 3;
      ctx.font = 'bold 12px "Share Tech Mono", monospace';
      ctx.textAlign = x > w * 0.75 ? 'right' : 'left';
      ctx.textBaseline = 'middle';
      const labelX = x + (ctx.textAlign === 'right' ? -13 : 13);
      const label = `DRONE ${contact.id} · ALT ${Math.round(contact.position.y)} M`;
      const labelY = y + (contact.id % 2 === 1 ? -14 : 14);
      ctx.strokeText(label, labelX, labelY);
      ctx.fillText(label, labelX, labelY);
      ctx.restore();
    }

    // Player arrow (rotated to heading on North-up map)
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-this.playerDir);
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(7, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fillStyle = '#00fff7';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Update header readouts
    if (this.fullMapCoordsEl) {
      const secX = Math.floor(this.playerX / this.cellSize);
      const secZ = Math.floor(this.playerZ / this.cellSize);
      this.fullMapCoordsEl.textContent = `POS: (${Math.round(this.playerX)}, ${Math.round(this.playerZ)}) | SECTOR [${secX}, ${secZ}] | ZOOM: ${Math.round(scale * 100)}%`;
    }
    this.updateWaypointLabels();
  }

}

export { MapSystem };
