import {
  Group,
  Mesh,
  CylinderGeometry,
  TorusGeometry,
  OctahedronGeometry,
  MeshBasicMaterial,
  DoubleSide
} from 'three';

import { GeneratorUtils } from './GeneratorUtils.js';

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

    // Waypoint system:
    // - missionWaypoint: protected active courier objective (never overwritten by user clicks)
    // - customWaypoints: array of user-placed pins added on the full map
    this.missionWaypoint = null; // { x, z, label, color, cssColor }
    this.customWaypoints = [];   // [{ id, x, z, label, color, cssColor, beacon }]
    this.customWpCounter = 0;
    this.onWaypointReached = null;
    this.toastTimer = null;

    // GPS Avenue Route cache (follows missionWaypoint if active, else latest customWaypoint)
    this.gpsPath = []; // array of { x, z } world intersection coords
    this.lastRouteKey = '';

    // Full map camera (pan & zoom)
    this.mapCenterX = 0;
    this.mapCenterZ = 0;
    this.mapScale = 0.22; // pixels per world unit
    this.minMapScale = 0.04;
    this.maxMapScale = 0.9;
    this.isDragging = false;
    this.dragMoved = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.dragOriginCenterX = 0;
    this.dragOriginCenterZ = 0;

    // Minimap DOM
    this.minimapContainer = document.getElementById('minimapContainer');
    this.minimapCanvas = document.getElementById('minimapCanvas');
    this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;
    this.minimapSectorEl = document.getElementById('minimapSector');
    this.minimapWaypointEl = document.getElementById('minimapWaypoint');

    // Full map DOM
    this.fullMapOverlay = document.getElementById('fullMapOverlay');
    this.fullMapCanvas = document.getElementById('fullMapCanvas');
    this.fullMapCtx = this.fullMapCanvas ? this.fullMapCanvas.getContext('2d') : null;
    this.fullMapCoordsEl = document.getElementById('fullMapCoords');
    this.fullMapWaypointInfoEl = document.getElementById('fullMapWaypointInfo');
    this.mapToastEl = document.getElementById('mapToast');

    // 3D Beacon for active mission waypoint
    this.missionBeacon = this.createBeacon(0xffaa33);
    this.missionBeacon.group.visible = false;
    this.scene.add(this.missionBeacon.group);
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
    if (this.missionWaypoint) return this.missionWaypoint;
    if (this.customWaypoints.length > 0) return this.customWaypoints[this.customWaypoints.length - 1];
    return null;
  }

  // Classify a procedural city block deterministically using the exact same Perlin noise as GeneratorItem_CityBlock
  getCellInfo(gx, gz) {
    const key = gx + ',' + gz;
    let info = this.cellCache.get(key);
    if (info) return info;

    const wx = gx * this.cellSize;
    const wz = gz * this.cellSize;
    const typeNoise = this.utils.fixNoise(this.noise.noise(wx * this.noiseFactor, wz * this.noiseFactor));

    let type = 'medium';

    // Check rare mega building (matches GeneratorItem_CityBlock lines 30-37)
    const xOff = this.cityBlockSize / 2;
    const isMegaGrid = (wx % (this.cellSize * 6) === 0 && wz % (this.cellSize * 6) === 0);
    const clearOfSpawnRoad = !(wx + xOff < 128 && wx + xOff > -128);

    if (typeNoise < 0.2 && isMegaGrid && clearOfSpawnRoad) {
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
  drawBlockFootprint(ctx, sx, sy, blockPx, type, detailed) {
    if (type === 'plaza') return; // open breathing space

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
    this.missionBeacon.group.position.set(x, 0, z);
    this.missionBeacon.group.visible = true;
    this.missionBeacon.outerMat.color.setHex(colorHex);
    this.missionBeacon.ringMat.color.setHex(colorHex);
    this.missionBeacon.diamondMat.color.setHex(colorHex);
    this.lastRouteKey = '';
    this.computeGpsRoute();
    this.updateWaypointLabels();
  }

  clearMissionWaypoint() {
    this.missionWaypoint = null;
    this.missionBeacon.group.visible = false;
    this.lastRouteKey = '';
    this.computeGpsRoute();
    this.updateWaypointLabels();
  }

  addCustomWaypoint(x, z, label = null, colorHex = 0xff00ff) {
    this.customWpCounter++;
    const cssColor = '#' + colorHex.toString(16).padStart(6, '0');
    const beacon = this.createBeacon(colorHex);
    beacon.group.position.set(x, 0, z);
    this.scene.add(beacon.group);

    const wp = {
      id: this.customWpCounter,
      x,
      z,
      label: label || `PIN #${this.customWpCounter}`,
      color: colorHex,
      cssColor,
      beacon
    };
    this.customWaypoints.push(wp);
    this.lastRouteKey = '';
    this.computeGpsRoute();
    this.updateWaypointLabels();
  }

  removeCustomWaypoint(id) {
    const idx = this.customWaypoints.findIndex(w => w.id === id);
    if (idx === -1) return;
    const wp = this.customWaypoints[idx];
    if (wp.beacon && wp.beacon.group) {
      this.scene.remove(wp.beacon.group);
    }
    this.customWaypoints.splice(idx, 1);
    this.lastRouteKey = '';
    this.computeGpsRoute();
    this.updateWaypointLabels();
  }

  // Clears ONLY user-placed custom pins (never removes the active mission!)
  clearCustomWaypoints() {
    for (let i = 0; i < this.customWaypoints.length; i++) {
      const wp = this.customWaypoints[i];
      if (wp.beacon && wp.beacon.group) {
        this.scene.remove(wp.beacon.group);
      }
    }
    this.customWaypoints = [];
    this.lastRouteKey = '';
    this.computeGpsRoute();
    this.updateWaypointLabels();
  }

  // Backwards-compatible alias for user clicks
  setWaypoint(x, z, label = null, colorHex = 0xff00ff) {
    this.addCustomWaypoint(x, z, label, colorHex);
  }

  clearWaypoint() {
    this.clearCustomWaypoints();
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

  // Lightweight A* on the infinite avenue grid (prefers Skyways every 6 blocks & straight corridors)
  computeGpsRoute() {
    const navTarget = this.getActiveNavTarget();
    if (!navTarget) {
      this.gpsPath = [];
      return;
    }

    const start = this.worldToIntersection(this.playerX, this.playerZ);
    const goal = this.worldToIntersection(navTarget.x, navTarget.z);
    const routeKey = `${start.ix},${start.iz}->${goal.ix},${goal.iz}`;
    if (routeKey === this.lastRouteKey && this.gpsPath.length > 0) return;
    this.lastRouteKey = routeKey;

    const manhattan = Math.abs(goal.ix - start.ix) + Math.abs(goal.iz - start.iz);
    if (manhattan === 0) {
      this.gpsPath = [{ x: navTarget.x, z: navTarget.z }];
      return;
    }

    // For very distant custom waypoints (> 48 blocks), build a fast L-route along avenues
    if (manhattan > 48) {
      const corner = this.intersectionToWorld(goal.ix, start.iz);
      const startW = this.intersectionToWorld(start.ix, start.iz);
      const goalW = this.intersectionToWorld(goal.ix, goal.iz);
      this.gpsPath = [startW, corner, goalW, { x: navTarget.x, z: navTarget.z }];
      return;
    }

    const minX = Math.min(start.ix, goal.ix) - 4;
    const maxX = Math.max(start.ix, goal.ix) + 4;
    const minZ = Math.min(start.iz, goal.iz) - 4;
    const maxZ = Math.max(start.iz, goal.iz) + 4;

    const encode = (ix, iz) => ix + ',' + iz;
    const startKey = encode(start.ix, start.iz);
    const goalKey = encode(goal.ix, goal.iz);

    const open = [{ ix: start.ix, iz: start.iz, key: startKey, f: manhattan, dir: -1 }];
    const gScore = new Map([[startKey, 0]]);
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

    while (open.length > 0 && expansions < 2200) {
      expansions++;
      // pop lowest f
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestIdx].f) bestIdx = i;
      }
      const curr = open.splice(bestIdx, 1)[0];

      if (curr.key === goalKey) {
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

        // Skyways (every 6th avenue) have slightly lower travel cost
        const onSkyway = (dirs[d].dx !== 0 && nz % 6 === 0) || (dirs[d].dz !== 0 && nx % 6 === 0);
        const turnPenalty = (curr.dir !== -1 && curr.dir !== dirs[d].id) ? 0.12 : 0;
        const stepCost = (onSkyway ? 0.85 : 1.0) + turnPenalty;
        const tentativeG = currG + stepCost;

        if (!gScore.has(nKey) || tentativeG < gScore.get(nKey)) {
          gScore.set(nKey, tentativeG);
          cameFrom.set(nKey, { ix: curr.ix, iz: curr.iz, key: curr.key });
          const h = (Math.abs(goal.ix - nx) + Math.abs(goal.iz - nz)) * 0.85;
          open.push({ ix: nx, iz: nz, key: nKey, f: tentativeG + h, dir: dirs[d].id });
        }
      }
    }

    if (!found) {
      const corner = this.intersectionToWorld(goal.ix, start.iz);
      this.gpsPath = [this.intersectionToWorld(start.ix, start.iz), corner, { x: navTarget.x, z: navTarget.z }];
      return;
    }

    // Reconstruct path
    const rev = [];
    let k = goalKey;
    let node = { ix: goal.ix, iz: goal.iz };
    while (k && k !== startKey) {
      rev.push(this.intersectionToWorld(node.ix, node.iz));
      const prev = cameFrom.get(k);
      if (!prev) break;
      node = prev;
      k = prev.key;
    }
    rev.push(this.intersectionToWorld(start.ix, start.iz));
    rev.reverse();

    // Ensure final exact waypoint coordinate is at the end
    const last = rev[rev.length - 1];
    if (Math.hypot(last.x - navTarget.x, last.z - navTarget.z) > 10) {
      rev.push({ x: navTarget.x, z: navTarget.z });
    }
    this.gpsPath = rev;
  }

  // Turn-by-turn GPS guidance for the Mission HUD
  getNextTurnInfo() {
    const navTarget = this.getActiveNavTarget();
    if (!navTarget) return null;

    const totalDist = Math.round(Math.hypot(navTarget.x - this.playerX, navTarget.z - this.playerZ));
    if (totalDist < 120 || this.gpsPath.length < 2) {
      return { action: 'ARRIVING', dist: totalDist };
    }

    // Find next meaningful target point ahead of player
    let targetIdx = 1;
    while (targetIdx < this.gpsPath.length - 1) {
      const p = this.gpsPath[targetIdx];
      if (Math.hypot(p.x - this.playerX, p.z - this.playerZ) > 55) break;
      targetIdx++;
    }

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
      if (this.missionWaypoint) {
        const md = Math.round(Math.hypot(this.missionWaypoint.x - this.playerX, this.missionWaypoint.z - this.playerZ));
        parts.push(`MISSÃO: ${md}M`);
      }
      if (this.customWaypoints.length > 0) {
        parts.push(`PINS: ${this.customWaypoints.length}`);
      }
      this.fullMapWaypointInfoEl.textContent = parts.length > 0
        ? parts.join(' · ') + ' · CLICK TO ADD PIN'
        : 'CLICK MAP TO ADD WAYPOINT · DRAG PAN · SCROLL ZOOM';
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
      this.fullMapCanvas.width = Math.floor(rect.width);
      this.fullMapCanvas.height = Math.floor(rect.height);
    }
  }

  bindFullMapEvents() {
    if (!this.fullMapCanvas) return;

    const centerBtn = document.getElementById('mapCenterBtn');
    const clearWpBtn = document.getElementById('mapClearWpBtn');
    const closeBtn = document.getElementById('mapCloseBtn');

    if (centerBtn) {
      centerBtn.addEventListener('click', () => {
        this.mapCenterX = this.playerX;
        this.mapCenterZ = this.playerZ;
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
      if (!this.isOpen) return;
      this.isDragging = true;
      this.dragMoved = false;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.dragOriginCenterX = this.mapCenterX;
      this.dragOriginCenterZ = this.mapCenterZ;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.isOpen || !this.isDragging) return;
      const dxPx = e.clientX - this.dragStartX;
      const dyPx = e.clientY - this.dragStartY;
      if (Math.hypot(dxPx, dyPx) > 4) this.dragMoved = true;

      // Remember: screen +X is world -X, screen +Y is world -Z
      this.mapCenterX = this.dragOriginCenterX + dxPx / this.mapScale;
      this.mapCenterZ = this.dragOriginCenterZ + dyPx / this.mapScale;
    });

    window.addEventListener('mouseup', (e) => {
      if (!this.isOpen || !this.isDragging) return;
      this.isDragging = false;

      // Treat clean click (no drag) as adding a custom pin (never replaces active mission!)
      if (!this.dragMoved && e.target === this.fullMapCanvas) {
        const rect = this.fullMapCanvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const cx = this.fullMapCanvas.width * 0.5;
        const cy = this.fullMapCanvas.height * 0.5;
        const wx = this.mapCenterX - (mx - cx) / this.mapScale;
        const wz = this.mapCenterZ - (my - cy) / this.mapScale;
        this.addCustomWaypoint(wx, wz, null, 0xff00ff);
        this.renderFullMap();
      }
    });

    this.fullMapCanvas.addEventListener('wheel', (e) => {
      if (!this.isOpen) return;
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.15 : 0.87;
      this.mapScale = Math.min(this.maxMapScale, Math.max(this.minMapScale, this.mapScale * zoomFactor));
      this.renderFullMap();
    }, { passive: false });

    window.addEventListener('resize', () => {
      if (this.isOpen) {
        this.resizeFullMap();
        this.renderFullMap();
      }
    });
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

  update(playerPos, playerDir, delta) {
    this.playerX = playerPos.x;
    this.playerY = playerPos.y;
    this.playerZ = playerPos.z;
    this.playerDir = playerDir;

    const dt = delta || 0.016;
    this.beaconPulse += dt * 2.4;

    if (this.getActiveNavTarget()) {
      this.computeGpsRoute();
    }

    // Animate & check active mission beacon
    if (this.missionWaypoint && this.missionBeacon.group.visible) {
      const dist = this.animateBeacon(this.missionBeacon, this.missionWaypoint.x, this.missionWaypoint.z, dt);
      if (dist < 42 && this.onWaypointReached) {
        this.onWaypointReached(this.missionWaypoint);
      }
    }

    // Animate & check custom user-placed beacons
    for (let i = this.customWaypoints.length - 1; i >= 0; i--) {
      const wp = this.customWaypoints[i];
      const dist = this.animateBeacon(wp.beacon, wp.x, wp.z, dt);
      if (dist < 42) {
        this.removeCustomWaypoint(wp.id);
        this.showToast(`>> ${wp.label} REACHED <<`);
        if (window.game && window.game.player && window.game.player.soundChimeUp) {
          const s = window.game.player.soundChimeUp;
          if (s.isPlaying) s.stop();
          s.play();
        }
      }
    }

    // Render circular minimap when visible
    if (this.minimapContainer && this.minimapContainer.style.display !== 'none') {
      this.renderMinimap();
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
    const scale = 0.095; // pixels per world unit (~900 units visible radius)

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

    // 2. Architectural building footprints
    for (let gx = minGx; gx <= maxGx; gx++) {
      for (let gz = minGz; gz <= maxGz; gz++) {
        const cell = this.getCellInfo(gx, gz);
        const wx = gx * this.cellSize;
        const wz = gz * this.cellSize;

        // Top-down: screen +X = world -X, screen +Y = world -Z
        const sx = -(wx + this.cityBlockSize - this.playerX) * scale;
        const sy = -(wz + this.cityBlockSize - this.playerZ) * scale;

        this.drawBlockFootprint(ctx, sx, sy, blockPx, cell.type, true);
      }
    }

    // 3. Draw GPS avenue route polyline for primary nav target
    const navTarget = this.getActiveNavTarget();
    if (navTarget && this.gpsPath.length > 0) {
      ctx.save();
      ctx.strokeStyle = navTarget.cssColor || '#ff00ff';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.shadowColor = navTarget.cssColor || '#ff00ff';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let i = 0; i < this.gpsPath.length; i++) {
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

    for (let i = 0; i < this.customWaypoints.length; i++) {
      drawPinOnRadar(this.customWaypoints[i], false);
    }
    if (this.missionWaypoint) {
      drawPinOnRadar(this.missionWaypoint, true);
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

    ctx.fillStyle = '#060a14';
    ctx.fillRect(0, 0, w, h);

    // Visible world bounds
    const halfW = (w * 0.5) / scale + this.cellSize * 2;
    const halfH = (h * 0.5) / scale + this.cellSize * 2;
    const minGx = Math.floor((this.mapCenterX - halfW) / this.cellSize);
    const maxGx = Math.floor((this.mapCenterX + halfW) / this.cellSize);
    const minGz = Math.floor((this.mapCenterZ - halfH) / this.cellSize);
    const maxGz = Math.floor((this.mapCenterZ + halfH) / this.cellSize);
    const blockPx = Math.max(1, this.cityBlockSize * scale);
    const roadHalf = this.roadWidth * 0.5;

    // 1. Road network & major Skyways (every 6 blocks)
    for (let gx = minGx; gx <= maxGx + 1; gx++) {
      const isSkyway = (gx % 6 === 0);
      if (!isSkyway && scale < 0.08) continue;
      const roadX = gx * this.cellSize - roadHalf;
      const sx = cx - (roadX - this.mapCenterX) * scale;
      ctx.strokeStyle = isSkyway ? 'rgba(0, 225, 245, 0.24)' : 'rgba(38, 70, 108, 0.28)';
      ctx.lineWidth = isSkyway ? Math.max(1.5, this.roadWidth * scale * 0.45) : 1;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, h);
      ctx.stroke();
    }
    for (let gz = minGz; gz <= maxGz + 1; gz++) {
      const isSkyway = (gz % 6 === 0);
      if (!isSkyway && scale < 0.08) continue;
      const roadZ = gz * this.cellSize - roadHalf;
      const sy = cy - (roadZ - this.mapCenterZ) * scale;
      ctx.strokeStyle = isSkyway ? 'rgba(0, 225, 245, 0.24)' : 'rgba(38, 70, 108, 0.28)';
      ctx.lineWidth = isSkyway ? Math.max(1.5, this.roadWidth * scale * 0.45) : 1;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(w, sy);
      ctx.stroke();
    }

    // 2. Architectural building footprints
    const detailed = scale >= 0.09;
    for (let gx = minGx; gx <= maxGx; gx++) {
      for (let gz = minGz; gz <= maxGz; gz++) {
        const cell = this.getCellInfo(gx, gz);
        const wx = gx * this.cellSize;
        const wz = gz * this.cellSize;

        const sx = cx - (wx + this.cityBlockSize - this.mapCenterX) * scale;
        const sy = cy - (wz + this.cityBlockSize - this.mapCenterZ) * scale;

        this.drawBlockFootprint(ctx, sx, sy, blockPx, cell.type, detailed);
      }
    }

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
        for (let i = 0; i < this.gpsPath.length; i++) {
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

      ctx.beginPath();
      ctx.arc(wpx, wpy, isMission ? 10 : 7.5, 0, Math.PI * 2);
      ctx.strokeStyle = wpColor;
      ctx.lineWidth = isMission ? 2.2 : 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(wpx, wpy, isMission ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      const dist = Math.round(Math.hypot(wp.x - this.playerX, wp.z - this.playerZ));
      ctx.fillStyle = wpColor;
      ctx.font = (isMission ? 'bold 12px' : '11px') + ' "Share Tech Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${wp.label} (${dist}M)`, wpx + 13, wpy + 4);
    };

    for (let i = 0; i < this.customWaypoints.length; i++) {
      drawFullMapMarker(this.customWaypoints[i], false);
    }
    if (this.missionWaypoint) {
      drawFullMapMarker(this.missionWaypoint, true);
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
