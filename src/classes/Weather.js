import {
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
  Color,
  DirectionalLight
} from 'three';

class WeatherSystem {

  constructor(params) {
    this.scene = params.scene;
    this.assets = params.assets;
    this.sunLight = params.sunLight;
    this.ambientLight = params.ambientLight;
    this.bloomPass = params.bloomPass;
    this.cityLights = params.cityLights || [];
    this.nightEnv = params.nightEnv;
    this.dayEnv = params.dayEnv;

    // modes: timeMode ('night' | 'day' | 'dynamic'), weatherMode ('clear' | 'rain' | 'storm')
    this.timeMode = params.timeMode || 'night';
    this.weatherMode = params.weatherMode || 'clear';

    // 0 = full night, 1 = full day
    this.dayFactor = this.timeMode === 'day' ? 1 : 0;
    this.dynamicPhase = this.timeMode === 'day' ? Math.PI : 0;
    this.dynamicSpeed = 0.04; // full cycle ~2.5 minutes

    // pre-allocated colors for smooth interpolation
    this.nightFogColor = new Color(this.nightEnv.fog.color);
    this.dayFogColor = new Color(this.dayEnv.fog.color);
    this.stormFogColor = new Color(0x0b0f1c);
    this.currentFogColor = new Color();

    this.nightSunColor = new Color(this.nightEnv.sun.color);
    this.daySunColor = new Color(this.dayEnv.sun.color);
    this.nightAmbientColor = new Color(this.nightEnv.ambient.color);
    this.dayAmbientColor = new Color(this.dayEnv.ambient.color);

    // lightning
    this.lightningLight = new DirectionalLight(0xcce6ff, 0);
    this.lightningLight.position.set(0.3, 1, 0.2);
    this.scene.add(this.lightningLight);
    this.lightningIntensity = 0;
    this.nextLightningTimer = 2 + Math.random() * 4;
    this.lightningDoubleFlash = false;

    // rain streaks
    this.rainCount = 1600;
    this.rainArea = 160;
    this.rainHeight = 110;
    this.rainOffsets = new Float32Array(this.rainCount * 3);
    this.rainSpeeds = new Float32Array(this.rainCount);
    this.rainPositions = new Float32Array(this.rainCount * 6); // 2 vertices per streak

    for (let i = 0; i < this.rainCount; i++) {
      this.rainOffsets[i * 3] = (Math.random() - 0.5) * this.rainArea;
      this.rainOffsets[i * 3 + 1] = (Math.random() - 0.5) * this.rainHeight;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * this.rainArea;
      this.rainSpeeds[i] = 1.6 + Math.random() * 1.4;
    }

    this.rainGeometry = new BufferGeometry();
    this.rainGeometry.setAttribute('position', new Float32BufferAttribute(this.rainPositions, 3));
    this.rainMaterial = new LineBasicMaterial({
      color: 0x88ccff,
      transparent: true,
      opacity: 0.35,
      depthWrite: false
    });

    this.rainLines = new LineSegments(this.rainGeometry, this.rainMaterial);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);

    // HUD elements
    this.hudTimeEl = document.getElementById('hudTime');
    this.hudWeatherEl = document.getElementById('hudWeather');

    this.lastSkyIsDay = null;
    this.applyEnvironment(0);
    this.updateHud();
  }

  cycleTimeMode() {
    const order = ['night', 'day', 'dynamic'];
    const idx = order.indexOf(this.timeMode);
    this.timeMode = order[(idx + 1) % order.length];
    if (this.timeMode === 'night') {
      this.dayFactor = 0;
    } else if (this.timeMode === 'day') {
      this.dayFactor = 1;
    } else {
      // start dynamic smoothly from current dayFactor
      this.dynamicPhase = Math.acos(1 - 2 * this.dayFactor);
    }
    this.updateHud();
  }

  cycleWeatherMode() {
    const order = ['clear', 'rain', 'storm'];
    const idx = order.indexOf(this.weatherMode);
    this.weatherMode = order[(idx + 1) % order.length];
    this.nextLightningTimer = 1.2 + Math.random() * 2.5;
    this.updateHud();
  }

  update(delta, playerPos) {
    const dt = Math.min(delta || 0.016, 0.1);

    // 1. Update dayFactor
    if (this.timeMode === 'dynamic') {
      this.dynamicPhase += dt * this.dynamicSpeed;
      this.dayFactor = (1 - Math.cos(this.dynamicPhase)) * 0.5;
    } else {
      const target = this.timeMode === 'day' ? 1 : 0;
      this.dayFactor += (target - this.dayFactor) * Math.min(1, dt * 3.5);
    }

    // 2. Update lightning in storm mode
    if (this.weatherMode === 'storm') {
      this.nextLightningTimer -= dt;
      if (this.nextLightningTimer <= 0) {
        this.lightningIntensity = 4.0 + Math.random() * 4.0;
        if (!this.lightningDoubleFlash && Math.random() < 0.5) {
          this.lightningDoubleFlash = true;
          this.nextLightningTimer = 0.12 + Math.random() * 0.12;
        } else {
          this.lightningDoubleFlash = false;
          this.nextLightningTimer = 3.0 + Math.random() * 6.5;
        }
      }
      this.lightningIntensity = Math.max(0, this.lightningIntensity - dt * 18);
    } else {
      this.lightningIntensity = 0;
    }
    this.lightningLight.intensity = this.lightningIntensity;

    // 3. Apply environment lighting, fog, sky, bloom, emissive
    this.applyEnvironment(this.lightningIntensity);

    // 4. Update rain particles
    if (this.weatherMode === 'clear') {
      this.rainLines.visible = false;
    } else {
      this.rainLines.visible = true;
      const isStorm = this.weatherMode === 'storm';
      const activeCount = isStorm ? this.rainCount : Math.floor(this.rainCount * 0.55);
      const speedMult = isStorm ? 1.8 : 1.0;
      const streakLen = isStorm ? 4.8 : 2.8;
      const windX = isStorm ? 0.55 : 0.12;
      const windZ = isStorm ? 0.25 : 0.05;

      this.rainMaterial.opacity = isStorm ? 0.5 : 0.32;
      this.rainMaterial.color.setHex(this.dayFactor > 0.5 ? 0xd9c2b0 : 0x88d4ff);

      const halfArea = this.rainArea * 0.5;
      const halfHeight = this.rainHeight * 0.5;
      const posAttr = this.rainGeometry.attributes.position;
      const arr = posAttr.array;

      for (let i = 0; i < this.rainCount; i++) {
        const idx6 = i * 6;
        if (i >= activeCount) {
          arr[idx6] = arr[idx6 + 1] = arr[idx6 + 2] = 0;
          arr[idx6 + 3] = arr[idx6 + 4] = arr[idx6 + 5] = 0;
          continue;
        }

        const idx3 = i * 3;
        let ox = this.rainOffsets[idx3] + windX * speedMult;
        let oy = this.rainOffsets[idx3 + 1] - this.rainSpeeds[i] * speedMult;
        let oz = this.rainOffsets[idx3 + 2] + windZ * speedMult;

        if (oy < -halfHeight) oy += this.rainHeight;
        if (ox > halfArea) ox -= this.rainArea;
        if (ox < -halfArea) ox += this.rainArea;
        if (oz > halfArea) oz -= this.rainArea;
        if (oz < -halfArea) oz += this.rainArea;

        this.rainOffsets[idx3] = ox;
        this.rainOffsets[idx3 + 1] = oy;
        this.rainOffsets[idx3 + 2] = oz;

        const wx = playerPos.x + ox;
        const wy = playerPos.y + oy;
        const wz = playerPos.z + oz;

        arr[idx6] = wx;
        arr[idx6 + 1] = wy;
        arr[idx6 + 2] = wz;
        arr[idx6 + 3] = wx - windX * 1.4;
        arr[idx6 + 4] = wy + streakLen;
        arr[idx6 + 5] = wz - windZ * 1.4;
      }

      posAttr.needsUpdate = true;
    }
  }

  applyEnvironment(lightningBoost) {
    const t = this.dayFactor;
    const isDaySky = t > 0.5;

    // Sky texture
    if (this.lastSkyIsDay !== isDaySky) {
      this.scene.background = this.assets.getTexture(isDaySky ? this.dayEnv.sky : this.nightEnv.sky);
      this.lastSkyIsDay = isDaySky;
    }

    // Fog color & near/far
    this.currentFogColor.copy(this.nightFogColor).lerp(this.dayFogColor, t);
    if (this.weatherMode === 'storm') {
      this.currentFogColor.lerp(this.stormFogColor, 0.35);
    }
    if (lightningBoost > 0.05) {
      this.currentFogColor.lerp(new Color(0x99ccff), Math.min(0.45, lightningBoost * 0.08));
    }
    if (this.scene.fog) {
      this.scene.fog.color.copy(this.currentFogColor);
      this.scene.fog.near = this.nightEnv.fog.start + (this.dayEnv.fog.start - this.nightEnv.fog.start) * t;
      const weatherFogFar = this.weatherMode === 'storm' ? 1900 : (this.weatherMode === 'rain' ? 2250 : this.nightEnv.fog.end);
      this.scene.fog.far = weatherFogFar;
    }

    // Sun & ambient lights
    if (this.sunLight) {
      this.sunLight.color.copy(this.nightSunColor).lerp(this.daySunColor, t);
      this.sunLight.intensity = this.nightEnv.sun.intensity + (this.dayEnv.sun.intensity - this.nightEnv.sun.intensity) * t;
      this.sunLight.position.set(
        this.nightEnv.sun.x + (this.dayEnv.sun.x - this.nightEnv.sun.x) * t,
        this.nightEnv.sun.y + (this.dayEnv.sun.y - this.nightEnv.sun.y) * t,
        this.nightEnv.sun.z + (this.dayEnv.sun.z - this.nightEnv.sun.z) * t
      );
    }
    if (this.ambientLight) {
      this.ambientLight.color.copy(this.nightAmbientColor).lerp(this.dayAmbientColor, t);
      this.ambientLight.intensity = this.nightEnv.ambient.intensity + (this.dayEnv.ambient.intensity - this.nightEnv.ambient.intensity) * t;
    }

    // Bloom strength (strong neon glow at night, subtle haze at day)
    if (this.bloomPass) {
      const baseBloom = 7.0 * (1 - t) + 0.35 * t;
      this.bloomPass.strength = baseBloom + Math.min(2.0, lightningBoost * 0.25);
    }

    // City lights intensity (fade out during day)
    for (let i = 0; i < this.cityLights.length; i++) {
      this.cityLights[i].light.intensity = 100 * (1 - t);
    }

    // Building windows emissive intensity (fade smoothly between night 1.5 and day 0.05)
    const winEmissive = 1.5 * (1 - t) + 0.05 * t;
    if (this.assets && this.assets.materials) {
      if (this.assets.materials['storefronts']) {
        this.assets.materials['storefronts'].emissiveIntensity = winEmissive;
      }
      if (this.assets.materials['mega_building_01']) {
        this.assets.materials['mega_building_01'].emissiveIntensity = winEmissive;
      }
      if (this.assets.materials['ground']) {
        this.assets.materials['ground'].emissiveIntensity = 0.2 * (1 - t);
      }
      for (let i = 1; i <= 10; i++) {
        const key = 'building_' + String(i).padStart(2, '0');
        if (this.assets.materials[key]) {
          this.assets.materials[key].emissiveIntensity = winEmissive;
        }
      }
    }
  }

  updateHud() {
    if (this.hudTimeEl) {
      this.hudTimeEl.textContent = this.timeMode.toUpperCase();
    }
    if (this.hudWeatherEl) {
      this.hudWeatherEl.textContent = this.weatherMode.toUpperCase();
    }
  }

}

export { WeatherSystem };
