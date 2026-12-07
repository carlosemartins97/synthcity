import {
  Group,
  Mesh,
  CylinderGeometry,
  TorusGeometry,
  MeshBasicMaterial,
  AdditiveBlending,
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

    // Waypoint system (shared by minimap, full map, 3D beacon, and future delivery missions)
    this.waypoint = null; // { x, z, label, color }
    this.toastTimer = null;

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

    // 3D Beacon
    this.beaconGroup = this.createBeacon();
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);
    this.beaconPulse = 0;

    this.bindFullMapEvents();
  }

  createBeacon() {
    const group = new Group();

    // Outer translucent neon beam
    const outerGeo = new CylinderGeometry(5.5, 5.5, 1600, 16, 1, true);
    const outerMat = new MeshBasicMaterial({
      color: 0xff00ff,
      transparent: true,
      opacity: 0.35,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      fog: false
    });
    const outerBeam = new Mesh(outerGeo, outerMat);
    outerBeam.position.y = 800;
    group.add(outerBeam);

    // Bright inner core beam
    const innerGeo = new CylinderGeometry(1.4, 1.4, 1600, 12, 1, true);
    const innerMat = new MeshBasicMaterial({
      color: 0x00fff7,
      transparent: true,
      opacity: 0.75,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      fog: false
    });
    const innerBeam = new Mesh(innerGeo, innerMat);
    innerBeam.position.y = 800;
    group.add(innerBeam);

    // Pulsing horizontal target ring
    const ringGeo = new TorusGeometry(18, 1.2, 10, 32);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new MeshBasicMaterial({
      color: 0xff00ff,
      transparent: true,
      opacity: 0.85,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false
    });
    this.beaconRing = new Mesh(ringGeo, ringMat);
    this.beaconRing.position.y = 200;
    group.add(this.beaconRing);

    return group;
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

  setWaypoint(x, z, label = 'CUSTOM WAYPOINT') {
    this.waypoint = { x, z, label };
    this.beaconGroup.position.set(x, 0, z);
    this.beaconGroup.visible = true;
    this.updateWaypointLabels();
  }

  clearWaypoint() {
    this.waypoint = null;
    this.beaconGroup.visible = false;
    this.updateWaypointLabels();
  }

  updateWaypointLabels() {
    if (this.fullMapWaypointInfoEl) {
      if (this.waypoint) {
        const dist = Math.round(Math.hypot(this.waypoint.x - this.playerX, this.waypoint.z - this.playerZ));
        this.fullMapWaypointInfoEl.textContent = `WAYPOINT: ${dist}M [CLICK TO MOVE]`;
      } else {
        this.fullMapWaypointInfoEl.textContent = 'CLICK MAP TO SET WAYPOINT';
      }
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

      // Treat clean click (no drag) as placing a waypoint
      if (!this.dragMoved && e.target === this.fullMapCanvas) {
        const rect = this.fullMapCanvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const cx = this.fullMapCanvas.width * 0.5;
        const cy = this.fullMapCanvas.height * 0.5;
        const wx = this.mapCenterX - (mx - cx) / this.mapScale;
        const wz = this.mapCenterZ - (my - cy) / this.mapScale;
        this.setWaypoint(wx, wz, 'CUSTOM WAYPOINT');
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

  update(playerPos, playerDir, delta) {
    this.playerX = playerPos.x;
    this.playerY = playerPos.y;
    this.playerZ = playerPos.z;
    this.playerDir = playerDir;

    // Animate 3D beacon and check arrival
    if (this.waypoint && this.beaconGroup.visible) {
      this.beaconPulse += (delta || 0.016) * 3.0;
      const ringScale = 1 + Math.sin(this.beaconPulse) * 0.25;
      this.beaconRing.scale.set(ringScale, 1, ringScale);
      this.beaconRing.position.y = Math.max(40, Math.min(650, this.playerY));

      const dist = Math.hypot(this.waypoint.x - this.playerX, this.waypoint.z - this.playerZ);
      if (dist < 65) {
        this.clearWaypoint();
        this.showToast('>> WAYPOINT REACHED <<');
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

    // Draw waypoint marker if inside minimap
    let wpOffEdge = false;
    let wpEdgeAngle = 0;
    let wpDist = 0;

    if (this.waypoint) {
      const dx = this.waypoint.x - this.playerX;
      const dz = this.waypoint.z - this.playerZ;
      wpDist = Math.round(Math.hypot(dx, dz));
      const sx = -dx * scale;
      const sy = -dz * scale;
      const distPx = Math.hypot(sx, sy);

      if (distPx <= radius - 10) {
        ctx.beginPath();
        ctx.arc(sx, sy, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#ff00ff';
        ctx.fill();
        ctx.strokeStyle = '#00fff7';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        wpOffEdge = true;
        // Rotate (sx, sy) into screen space for edge arrow
        const cosD = Math.cos(this.playerDir);
        const sinD = Math.sin(this.playerDir);
        const rx = sx * cosD - sy * sinD;
        const ry = sx * sinD + sy * cosD;
        wpEdgeAngle = Math.atan2(ry, rx);
      }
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

    // Off-screen waypoint arrow on circular rim
    if (wpOffEdge) {
      const ax = cx + Math.cos(wpEdgeAngle) * (radius - 8);
      const ay = cy + Math.sin(wpEdgeAngle) * (radius - 8);
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(wpEdgeAngle + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(5, 5);
      ctx.lineTo(0, 2);
      ctx.lineTo(-5, 5);
      ctx.closePath();
      ctx.fillStyle = '#ff00ff';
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
      if (this.waypoint) {
        this.minimapWaypointEl.style.display = 'block';
        this.minimapWaypointEl.textContent = `WP: ${wpDist}M`;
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

    // Draw line from player to waypoint
    const px = cx - (this.playerX - this.mapCenterX) * scale;
    const py = cy - (this.playerZ - this.mapCenterZ) * scale;

    if (this.waypoint) {
      const wpx = cx - (this.waypoint.x - this.mapCenterX) * scale;
      const wpy = cy - (this.waypoint.z - this.mapCenterZ) * scale;

      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = 'rgba(255, 0, 255, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(wpx, wpy);
      ctx.stroke();
      ctx.restore();

      // Waypoint pulse ring
      ctx.beginPath();
      ctx.arc(wpx, wpy, 9, 0, Math.PI * 2);
      ctx.strokeStyle = '#ff00ff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(wpx, wpy, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#00fff7';
      ctx.fill();

      const dist = Math.round(Math.hypot(this.waypoint.x - this.playerX, this.waypoint.z - this.playerZ));
      ctx.fillStyle = '#ff00ff';
      ctx.font = '12px "Share Tech Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`WP (${dist}M)`, wpx + 13, wpy + 4);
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
