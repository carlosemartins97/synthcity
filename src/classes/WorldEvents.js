import { SALVAGE } from '../data/commerce.js';
import {
  Group,
  Mesh,
  SphereGeometry,
  BoxGeometry,
  CylinderGeometry,
  ConeGeometry,
  TorusGeometry,
  PlaneGeometry,
  MeshPhongMaterial,
  MeshBasicMaterial,
  ShaderMaterial,
  AdditiveBlending,
  Color,
  AudioContext as ThreeAudioContext,
  DoubleSide
} from 'three';

import { getDistrictAt, CITY_HALF_BLOCKS } from '../data/districts.js';

class WorldEvents {

  constructor(params) {
    this.scene = params.scene;
    this.assets = params.assets;
    this.mapSystem = params.mapSystem;
    this.courier = params.courier;
    this.progress = params.progress;

    // 1. Advertising Blimps patrolling the skyline
    this.blimps = [];
    this.initBlimps();

    // 2. Aerial Police Chase event state (pre-allocated pool -> zero mid-flight mesh/light/shader creation!)
    this.chase = null;
    this.nextChaseTimer = 18 + Math.random() * 14;
    this.sirenCtx = null;
    this.sirenOsc = null;
    this.sirenGain = null;
    this.sirenPhase = 0;
    this.chasePool = null;
    this.initChasePool();

    // 3. Optional S.O.S. Lost Cargo event state (pre-allocated pool -> zero mid-flight allocations!)
    this.lostCargo = null;
    this.nextCargoTimer = 22 + Math.random() * 15;
    this.pulseTime = 0;
    this.cargoPool = null;
    this.initCargoPool();

    // District border notification tracking
    this.currentDistrictId = null;
    this.hudDistrictEl = document.getElementById('hudDistrict');
  }

  /* =========================================================
     1. BLADE RUNNER ADVERTISING BLIMPS
     ========================================================= */

  initBlimps() {
    const configs = [
      { ox: 320, oz: 550, y: 255, speed: 0.28, dir: 0, color: 0x00fff7 },
      { ox: -480, oz: -320, y: 295, speed: 0.22, dir: Math.PI / 2, color: 0xff2a6d },
      { ox: 650, oz: -650, y: 330, speed: 0.25, dir: -Math.PI / 2, color: 0xffaa33 }
    ];

    const hullGeo = new SphereGeometry(1, 14, 10);
    const hullMat = new MeshPhongMaterial({ color: 0x161a28, shininess: 20 });
    const adGeo = new PlaneGeometry(56, 16);
    const coneGeo = new ConeGeometry(38, 185, 24, 1, true);
    coneGeo.translate(0, -92.5, 0); // apex at y=0 (uv.y=1), widens downward to y=-185 (uv.y=0)

    for (let i = 0; i < configs.length; i++) {
      const cfg = configs[i];
      const group = new Group();

      const hull = new Mesh(hullGeo, hullMat);
      hull.scale.set(15, 12, 44);
      group.add(hull);

      // Glowing neon belly stripe
      const stripeMat = new MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: 0.6
      });
      const stripe = new Mesh(new BoxGeometry(18, 2.2, 58), stripeMat);
      stripe.position.y = -8;
      group.add(stripe);

      // Side neon billboard screens
      const adMat = this.assets && this.assets.getMaterial('ads_large_0' + ((i % 5) + 1))
        ? this.assets.getMaterial('ads_large_0' + ((i % 5) + 1))
        : new MeshBasicMaterial({ color: cfg.color, side: DoubleSide, transparent: true, opacity: 0.7 });

      const adLeft = new Mesh(adGeo, adMat);
      adLeft.position.set(15.5, 0, 0);
      adLeft.rotation.y = Math.PI / 2;
      group.add(adLeft);

      const adRight = new Mesh(adGeo, adMat);
      adRight.position.set(-15.5, 0, 0);
      adRight.rotation.y = -Math.PI / 2;
      group.add(adRight);

      // Ultra-soft volumetric searchlight shader (Fresnel edge fade + smooth vertical dissipation, zero hard cone!)
      const softTint = new Color(cfg.color).multiplyScalar(0.55);
      const coneMat = new ShaderMaterial({
        uniforms: {
          uColor: { value: softTint },
          uIntensity: { value: 0.068 }
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          void main() {
            vUv = uv;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vViewPos = mvPos.xyz;
            vNormalView = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          varying vec3 vNormalView;
          varying vec3 vViewPos;
          uniform vec3 uColor;
          uniform float uIntensity;
          void main() {
            float t = clamp(1.0 - vUv.y, 0.0, 1.0);
            float nearFade = smoothstep(0.0, 0.11, t);
            float farFade = pow(1.0 - t, 2.4);
            vec3 n = normalize(vNormalView);
            vec3 v = normalize(-vViewPos);
            float edge = pow(abs(dot(n, v)), 2.55);
            float camFade = smoothstep(8.0, 28.0, length(vViewPos));
            float alpha = nearFade * farFade * edge * camFade * uIntensity;
            if (alpha < 0.001) discard;
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending
      });
      const searchlight = new Mesh(coneGeo, coneMat);
      searchlight.position.set(0, -9.5, 10);
      group.add(searchlight);

      group.position.set(cfg.ox, cfg.y, cfg.oz);
      group.rotation.y = cfg.dir;
      this.scene.add(group);

      this.blimps.push({
        group,
        searchlight,
        coneMat,
        speed: cfg.speed,
        dir: cfg.dir,
        y: cfg.y,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  updateBlimps(dt, playerPos) {
    const dayFactor = (window.game && window.game.weather) ? window.game.weather.dayFactor : 0;
    const rainFactor = (window.game && window.game.weather) ? window.game.weather.rainIntensity : 0;
    const nightFactor = 1.0 - dayFactor;
    const beamIntensity = 0.005 + nightFactor * (0.064 + rainFactor * 0.032);

    for (let i = 0; i < this.blimps.length; i++) {
      const b = this.blimps[i];
      b.phase += dt * 0.7;
      b.group.position.x += Math.sin(b.dir) * b.speed;
      b.group.position.z += Math.cos(b.dir) * b.speed;
      b.group.position.y = b.y + Math.sin(b.phase * 0.5) * 4;

      if (b.coneMat) {
        b.coneMat.uniforms.uIntensity.value = beamIntensity;
        b.searchlight.visible = nightFactor > 0.05;
      }

      // Gently sweep searchlight across buildings below
      b.searchlight.rotation.z = Math.sin(b.phase) * 0.35;
      b.searchlight.rotation.x = Math.cos(b.phase * 0.7) * 0.25;

      // Wrap smoothly around player horizon if blimp drifts > 1900m away
      const dist = Math.hypot(b.group.position.x - playerPos.x, b.group.position.z - playerPos.z);
      if (dist > 1900) {
        const angle = Math.random() * Math.PI * 2;
        const spawnR = 1150 + Math.random() * 400;
        b.group.position.x = playerPos.x + Math.cos(angle) * spawnR;
        b.group.position.z = playerPos.z + Math.sin(angle) * spawnR;
        b.dir = angle + Math.PI + (Math.random() - 0.5) * 0.8;
        b.group.rotation.y = b.dir;
      }
    }
  }

  /* =========================================================
     2. AERIAL POLICE CHASE (SPINNER CHASE + SIREN)
     ========================================================= */

  initChasePool() {
    const carGeo = this.assets ? this.assets.getModel('car_03') : new BoxGeometry(3, 1.5, 6);
    const carMat = this.assets ? this.assets.getMaterial('cars') : new MeshBasicMaterial({ color: 0xffffff });

    const fugitive = new Group();
    fugitive.add(new Mesh(carGeo, carMat));
    const fugTrailGeo = new CylinderGeometry(0.18, 0.02, 24, 5, 1, true);
    fugTrailGeo.rotateX(Math.PI / 2);
    const fugTrail = new Mesh(
      fugTrailGeo,
      new MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0.65, depthWrite: false })
    );
    fugTrail.position.z = -14;
    fugitive.add(fugTrail);
    fugitive.visible = false;
    this.scene.add(fugitive);

    const barGeo = new BoxGeometry(1.1, 0.55, 0.9);
    const haloGeo = new SphereGeometry(3.8, 10, 8);
    const cops = [];
    for (let i = 0; i < 2; i++) {
      const cop = new Group();
      cop.add(new Mesh(carGeo, carMat));

      const redBar = new Mesh(barGeo, new MeshBasicMaterial({ color: 0xff1133 }));
      redBar.position.set(-0.7, 1.2, 0);
      cop.add(redBar);

      const blueBar = new Mesh(barGeo, new MeshBasicMaterial({ color: 0x0088ff }));
      blueBar.position.set(0.7, 1.2, 0);
      cop.add(blueBar);

      // Soft unlit additive strobe halo (zero PointLight -> NEVER triggers WebGL shader recompilation!)
      const strobeHaloMat = new MeshBasicMaterial({
        color: 0xff1133,
        transparent: true,
        opacity: 0.14,
        blending: AdditiveBlending,
        depthWrite: false
      });
      const strobeHalo = new Mesh(haloGeo, strobeHaloMat);
      strobeHalo.position.set(0, 1.4, 0);
      cop.add(strobeHalo);

      cop.visible = false;
      this.scene.add(cop);
      cops.push({ group: cop, redBar, blueBar, strobeHaloMat });
    }

    this.chasePool = { fugitive, cops };
  }

  spawnPoliceChase(playerPos) {
    if (!this.mapSystem || !this.chasePool) return;
    const cell = this.mapSystem.cellSize;
    const halfRoad = this.mapSystem.roadWidth * 0.5;

    const pIx = Math.round((playerPos.x + halfRoad) / cell);
    const pIz = Math.round((playerPos.z + halfRoad) / cell);
    const alongZ = Math.random() < 0.5;
    const dirSign = Math.random() < 0.5 ? 1 : -1;
    const offsetBlocks = (Math.random() < 0.5 ? 1 : -1) * (Math.random() < 0.6 ? 1 : 0);

    let startX, startZ, vx, vz, heading;
    const speed = 3.1;

    if (alongZ) {
      startX = (pIx + offsetBlocks) * cell - halfRoad;
      startZ = playerPos.z - dirSign * 700;
      vx = 0;
      vz = dirSign * speed;
      heading = dirSign > 0 ? 0 : Math.PI;
    } else {
      startX = playerPos.x - dirSign * 700;
      startZ = (pIz + offsetBlocks) * cell - halfRoad;
      vx = dirSign * speed;
      vz = 0;
      heading = dirSign > 0 ? Math.PI / 2 : -Math.PI / 2;
    }

    const alt = 44 + Math.random() * 28;
    const { fugitive, cops } = this.chasePool;

    fugitive.position.set(startX, alt, startZ);
    fugitive.rotation.y = heading;
    fugitive.visible = true;

    for (let i = 0; i < 2; i++) {
      const lag = 34 + i * 26;
      const sideOff = i === 0 ? -3.5 : 3.5;
      cops[i].group.position.set(
        startX - Math.sin(heading) * lag + Math.cos(heading) * sideOff,
        alt + (i === 0 ? 1.5 : -1.5),
        startZ - Math.cos(heading) * lag - Math.sin(heading) * sideOff
      );
      cops[i].group.rotation.y = heading;
      cops[i].group.visible = true;
    }

    this.chase = {
      fugitive,
      cops,
      vx,
      vz,
      life: 16,
      strobeTimer: 0,
      strobeFlip: false
    };
  }

  updatePoliceChase(dt, playerPos) {
    if (!this.chase) {
      this.stopSiren();
      this.nextChaseTimer -= dt;
      if (this.nextChaseTimer <= 0) {
        this.spawnPoliceChase(playerPos);
      }
      return;
    }

    const c = this.chase;
    c.life -= dt;
    c.fugitive.position.x += c.vx;
    c.fugitive.position.z += c.vz;

    c.strobeTimer += dt;
    if (c.strobeTimer >= 0.12) {
      c.strobeTimer = 0;
      c.strobeFlip = !c.strobeFlip;
    }

    let minDist = Infinity;
    for (let i = 0; i < c.cops.length; i++) {
      const cop = c.cops[i];
      cop.group.position.x += c.vx;
      cop.group.position.z += c.vz;

      const isRed = (i % 2 === 0) ? c.strobeFlip : !c.strobeFlip;
      cop.redBar.visible = isRed;
      cop.blueBar.visible = !isRed;
      cop.strobeHaloMat.color.setHex(isRed ? 0xff1133 : 0x0088ff);

      const d = Math.hypot(cop.group.position.x - playerPos.x, cop.group.position.z - playerPos.z);
      if (d < minDist) minDist = d;
    }

    this.updateSirenAudio(dt, minDist);

    if (c.life <= 0 || minDist > 1300) {
      c.fugitive.visible = false;
      for (let i = 0; i < c.cops.length; i++) {
        c.cops[i].group.visible = false;
      }
      this.chase = null;
      this.stopSiren();
      this.nextChaseTimer = 32 + Math.random() * 24;
    }
  }

  updateSirenAudio(dt, dist) {
    if (!window.game || !window.game.audioInitialized || !window.game.settings.soundFx) {
      this.stopSiren();
      return;
    }
    if (dist > 480) {
      if (this.sirenGain && this.sirenCtx) {
        this.sirenGain.gain.setTargetAtTime(0.0001, this.sirenCtx.currentTime, 0.15);
      }
      return;
    }

    try {
      if (!this.sirenCtx) {
        this.sirenCtx = ThreeAudioContext.getContext();
      }
      if (this.sirenCtx.state === 'suspended') {
        this.sirenCtx.resume().catch(() => {});
      }
      if (!this.sirenOsc) {
        this.sirenOsc = this.sirenCtx.createOscillator();
        this.sirenGain = this.sirenCtx.createGain();
        this.sirenOsc.type = 'triangle';
        this.sirenGain.gain.value = 0.0001;
        this.sirenOsc.connect(this.sirenGain);
        this.sirenGain.connect(this.sirenCtx.destination);
        this.sirenOsc.start();
      }

      this.sirenPhase += dt * 5.2;
      const freq = 660 + Math.sin(this.sirenPhase) * 210;
      const prox = Math.max(0, 1 - dist / 480);
      const sfxGain = (window.game && typeof window.game.getSfxGain === 'function')
        ? (Math.min(window.game.masterVolume, 1) * window.game.getSfxGain())
        : 1;
      const vol = prox * prox * 0.065 * sfxGain;

      const now = this.sirenCtx.currentTime;
      this.sirenOsc.frequency.setTargetAtTime(freq, now, 0.04);
      this.sirenGain.gain.setTargetAtTime(Math.max(0.0001, vol), now, 0.08);
    } catch (e) {
      // ignore audio restrictions
    }
  }

  stopSiren() {
    if (this.sirenOsc) {
      try {
        this.sirenOsc.stop();
        this.sirenOsc.disconnect();
      } catch (e) {}
      this.sirenOsc = null;
    }
    if (this.sirenGain) {
      try { this.sirenGain.disconnect(); } catch (e) {}
      this.sirenGain = null;
    }
  }

  /* =========================================================
     3. OPTIONAL S.O.S. LOST CARGO EVENT
     ========================================================= */

  initCargoPool() {
    const y = 52;
    const group = new Group();
    group.visible = false;

    const crate = new Mesh(
      new BoxGeometry(4.6, 3.2, 4.6),
      new MeshBasicMaterial({ color: 0xffd24d, wireframe: true })
    );
    crate.position.y = y;
    group.add(crate);

    const crateCore = new Mesh(
      new BoxGeometry(3.2, 2.2, 3.2),
      new MeshBasicMaterial({ color: 0x00d9ff, transparent: true, opacity: 0.55 })
    );
    crate.add(crateCore);

    const ringGeo = new TorusGeometry(10, 0.28, 8, 36);
    ringGeo.rotateX(Math.PI / 2);
    const ring = new Mesh(ringGeo, new MeshBasicMaterial({
      color: 0xffd24d,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      fog: false
    }));
    ring.position.y = y;
    group.add(ring);

    const beamOuterMat = new MeshBasicMaterial({
      color: 0x00d9ff,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: DoubleSide,
      fog: false
    });
    const beamOuter = new Mesh(new CylinderGeometry(1.8, 1.8, 700, 12, 1, true), beamOuterMat);
    beamOuter.position.y = 350;
    group.add(beamOuter);

    const beamInnerMat = new MeshBasicMaterial({
      color: 0xffd24d,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      side: DoubleSide,
      fog: false
    });
    const beamInner = new Mesh(new CylinderGeometry(0.28, 0.28, 700, 8, 1, true), beamInnerMat);
    beamInner.position.y = 350;
    group.add(beamInner);

    this.scene.add(group);
    this.cargoPool = { y, group, crate, ring, beamOuterMat, beamInnerMat };
  }

  spawnLostCargo(playerPos) {
    if (!this.mapSystem || !this.cargoPool) return;
    const start = this.mapSystem.worldToIntersection(playerPos.x, playerPos.z);

    const maxIdx = CITY_HALF_BLOCKS - 2;
    let gx = Math.max(-maxIdx, Math.min(maxIdx, start.ix + (Math.random() < 0.5 ? 1 : -1) * (2 + Math.floor(Math.random() * 3))));
    let gz = Math.max(-maxIdx, Math.min(maxIdx, start.iz + (Math.random() < 0.5 ? 1 : -1) * (2 + Math.floor(Math.random() * 3))));
    let guard = 0;
    while (this.mapSystem.isIntersectionBlockedByMega(gx, gz) && guard < 6) {
      gx = Math.max(-maxIdx, Math.min(maxIdx, gx + (gx > 0 ? -1 : 1)));
      guard++;
    }

    const pos = this.mapSystem.intersectionToWorld(gx, gz);
    const { y, group, crate, ring, beamOuterMat, beamInnerMat } = this.cargoPool;
    group.position.set(pos.x, 0, pos.z);
    group.visible = true;

    this.lostCargo = {
      x: pos.x,
      y,
      z: pos.z,
      timeLeft: 75,
      group,
      crate,
      ring,
      beamOuterMat,
      beamInnerMat
    };

    if (this.mapSystem) {
      const dist = Math.round(Math.hypot(pos.x - playerPos.x, pos.z - playerPos.z));
      this.mapSystem.showToast(`>> SINAL S.O.S.: CARGA A ${dist}M · ALT ${y}M <<`);
    }
  }

  clearLostCargo() {
    if (!this.lostCargo) return;
    this.lostCargo.group.visible = false;
    this.lostCargo = null;
  }

  updateLostCargo(dt, playerPos) {
    if (!this.lostCargo) {
      this.nextCargoTimer -= dt;
      if (this.nextCargoTimer <= 0) {
        this.spawnLostCargo(playerPos);
      }
      return;
    }

    const lc = this.lostCargo;
    lc.timeLeft -= dt;

    // Animate crate & ring
    lc.crate.rotation.y += dt * 1.3;
    lc.crate.rotation.x += dt * 0.5;
    lc.crate.position.y = lc.y + Math.sin(this.pulseTime * 2.2) * 2.2;
    lc.ring.position.y = lc.crate.position.y;
    lc.ring.rotation.y -= dt * 1.1;

    const dist = Math.hypot(lc.x - playerPos.x, lc.z - playerPos.z);
    const beamFade = Math.max(0, Math.min(1, (dist - 35) / 130));
    lc.beamOuterMat.opacity = 0.12 * beamFade;
    lc.beamInnerMat.opacity = 0.25 * beamFade;

    // Salvage only while the signal is active and the spinner is near the crate.
    if (lc.timeLeft > 0 && dist < 42 && Math.abs(playerPos.y - lc.y) < 30) {
      this.clearLostCargo();
      this.nextCargoTimer = 45 + Math.random() * 30;
      let rewardLabel = 'CARGA PERDIDA RECOLHIDA';
      if (this.progress) {
        const { salvagedCargo, scrap, recordCopies } = this.progress.data;
        const total = salvagedCargo + 1;
        const foundRecord = total % SALVAGE.recoveriesPerRecord === 0;
        this.progress.commit({
          salvagedCargo: total,
          scrap: scrap + SALVAGE.scrapPerCargo,
          recordCopies: recordCopies + Number(foundRecord)
        }, 250);
        this.courier.updateCreditsHud();
        rewardLabel += ` · +250₵ · +${SALVAGE.scrapPerCargo} SUCATAS`;
        if (foundRecord) rewardLabel += ' · +1 CÓPIA DE REGISTRO';
      }
      this.mapSystem?.showToast(`>> ${rewardLabel} <<`);
      if (window.game && window.game.player && window.game.player.soundChimeUp) {
        const s = window.game.player.soundChimeUp;
        if (s.isPlaying) s.stop();
        s.play();
      }
      return;
    }

    // Expire if timer runs out or player flies very far away
    if (lc.timeLeft <= 0 || dist > 2600) {
      this.clearLostCargo();
      this.nextCargoTimer = 40 + Math.random() * 25;
    }
  }

  /* =========================================================
     4. DISTRICT TRACKING & MAIN UPDATE
     ========================================================= */

  updateDistrictTracking(playerPos) {
    const district = getDistrictAt(playerPos.x, playerPos.z);
    if (this.currentDistrictId !== district.id) {
      const hadPrev = this.currentDistrictId !== null;
      this.currentDistrictId = district.id;

      if (this.hudDistrictEl) {
        this.hudDistrictEl.textContent = district.name;
        this.hudDistrictEl.style.color = district.primaryCss;
      }
      if (hadPrev && this.mapSystem) {
        this.mapSystem.showToast(`>> DISTRITO: ${district.name} <<`);
      }
      if (hadPrev && window.game && window.game.cityReactivity && typeof window.game.cityReactivity.onDistrictChanged === 'function') {
        window.game.cityReactivity.onDistrictChanged(district.id);
      }
    }
  }

  update(delta, playerPos) {
    const dt = Math.min(delta || 0.016, 0.1);
    this.pulseTime += dt;

    this.updateDistrictTracking(playerPos);
    this.updateBlimps(dt, playerPos);
    this.updatePoliceChase(dt, playerPos);
    this.updateLostCargo(dt, playerPos);
  }

}

export { WorldEvents };
