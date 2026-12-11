import {
  BufferGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  LineSegments,
  Color,
  DirectionalLight
} from 'three';

import { getDistrictAt } from '../data/districts.js';

const LIGHT_CYCLE = [
  { min: 480, max: 600, from: 0, to: 0 }, // Night
  { min: 30, max: 30, from: 0, to: 1 }, // Dawn
  { min: 60, max: 90, from: 1, to: 1 }, // Day
  { min: 30, max: 30, from: 1, to: 0 } // Dusk
];
const AMBIENT_CLEAR_SECONDS = [300, 480];
const AMBIENT_RAIN_SECONDS = [25, 40];
const AMBIENT_STORM_CHANCE = 0.2;
const CONTRACT_WEATHER_SECONDS = 50;
const WEATHER_STATES = ['clear', 'rain', 'storm'];

function between(min, max) {
  return min === max ? min : min + Math.random() * (max - min);
}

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

    // modes: timeMode ('dynamic' | 'night' | 'day'), weatherMode ('dynamic' | 'clear' | 'rain' | 'storm')
    this.timeMode = params.timeMode || 'dynamic';
    this.weatherMode = params.weatherMode || 'dynamic';

    // 0 = full night, 1 = full day (start at cyberpunk night and smoothly progress)
    this.dayFactor = this.timeMode === 'day' ? 1 : 0;
    this.setLightPhase(this.timeMode === 'day' ? 2 : 0);

    // Continuous weather intensities for butter-smooth transitions (zero hard cuts)
    this.rainIntensity = this.weatherMode === 'storm' ? 1.0 : (this.weatherMode === 'rain' ? 0.55 : 0.0);
    this.stormIntensity = this.weatherMode === 'storm' ? 1.0 : 0.0;

    this.startClearInterval();

    // Pre-allocated colors for smooth interpolation
    this.nightFogColor = new Color(this.nightEnv.fog.color);
    this.districtFogColor = new Color(this.nightEnv.fog.color);
    this.targetDistrictFogColor = new Color(this.nightEnv.fog.color);
    this.twilightFogColor = new Color(0x4b2152); // rich synthwave dusk/dawn haze
    this.dayFogColor = new Color(this.dayEnv.fog.color);
    this.stormFogColor = new Color(0x0b0f1c);
    this.lightningFogColor = new Color(0x99ccff);
    this.currentFogColor = new Color();

    this.nightSunColor = new Color(this.nightEnv.sun.color);
    this.twilightSunColor = new Color(0xff5e7e);
    this.daySunColor = new Color(this.dayEnv.sun.color);
    this.nightAmbientColor = new Color(this.nightEnv.ambient.color);
    this.dayAmbientColor = new Color(this.dayEnv.ambient.color);

    // Lightning
    this.lightningLight = new DirectionalLight(0xcce6ff, 0);
    this.lightningLight.position.set(0.3, 1, 0.2);
    this.scene.add(this.lightningLight);
    this.lightningIntensity = 0;
    this.nextLightningTimer = 2 + Math.random() * 4;
    this.lightningDoubleFlash = false;

    // Procedural Web Audio API for Rain & Thunder (zero external files, smooth intensity scaling)
    this.audioCtx = null;
    this.rainGainNode = null;
    this.rainFilterNode = null;
    this.audioStarted = false;
    this.noiseBuffer = null;

    // Rain streaks
    this.rainCount = 1600;
    this.rainArea = 160;
    this.rainHeight = 110;
    this.rainOffsets = new Float32Array(this.rainCount * 3);
    this.rainSpeeds = new Float32Array(this.rainCount);
    this.rainPositions = new Float32Array(this.rainCount * 6);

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
      opacity: 0.0,
      depthWrite: false
    });

    this.rainLines = new LineSegments(this.rainGeometry, this.rainMaterial);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);

    // HUD elements
    this.hudTimeEl = document.getElementById('hudTime');
    this.hudWeatherEl = document.getElementById('hudWeather');
    this.hudUpdateTimer = 0;

    this.lastSkyIsDay = null;
    this.applyEnvironment(0);
    this.updateHud();
  }

  cycleTimeMode() {
    const order = ['dynamic', 'night', 'day'];
    const idx = order.indexOf(this.timeMode);
    this.timeMode = order[(idx + 1) % order.length];
    if (this.timeMode === 'dynamic') {
      const day = Math.max(0, Math.min(1, this.dayFactor));
      if (day === 0 || day === 1) {
        this.setLightPhase(day === 0 ? 0 : 2);
      } else {
        this.setLightPhase(1);
        // Start the sunrise at the current brightness when leaving a fixed mode.
        this.lightPhaseElapsed = this.lightPhaseDuration * Math.acos(1 - 2 * day) / Math.PI;
      }
    }
    this.updateHud();
  }

  cycleWeatherMode() {
    const order = ['dynamic', 'clear', 'rain', 'storm'];
    const idx = order.indexOf(this.weatherMode);
    this.weatherMode = order[(idx + 1) % order.length];
    if (this.weatherMode === 'dynamic') this.startClearInterval();
    this.nextLightningTimer = 1.5 + Math.random() * 2.5;
    this.updateHud();
  }

  setLightPhase(index) {
    this.lightPhaseIndex = index;
    this.lightPhaseElapsed = 0;
    const phase = LIGHT_CYCLE[index];
    this.lightPhaseDuration = between(phase.min, phase.max);
  }

  updateDayFactor(dt) {
    if (this.timeMode !== 'dynamic') {
      const targetDay = this.timeMode === 'day' ? 1 : 0;
      this.dayFactor += (targetDay - this.dayFactor) * Math.min(1, dt * 0.65);
      return;
    }

    this.lightPhaseElapsed += dt;
    if (this.lightPhaseElapsed >= this.lightPhaseDuration) {
      const overflow = this.lightPhaseElapsed - this.lightPhaseDuration;
      this.setLightPhase((this.lightPhaseIndex + 1) % LIGHT_CYCLE.length);
      this.lightPhaseElapsed = overflow;
    }
    const { from, to } = LIGHT_CYCLE[this.lightPhaseIndex];
    const mix = from === to ? 0 : (1 - Math.cos(Math.PI * this.lightPhaseElapsed / this.lightPhaseDuration)) * 0.5;
    this.dayFactor = from + (to - from) * mix;
  }

  startClearInterval() {
    this.dynamicWeatherState = 'clear';
    this.dynamicWeatherTimer = between(...AMBIENT_CLEAR_SECONDS);
  }

  // Contracts can set the next 50 seconds in dynamic mode. Any timed wet
  // weather is followed by a fresh clear interval.
  nudgeWeather(targetState) {
    if (this.weatherMode !== 'dynamic' || !WEATHER_STATES.includes(targetState)) return;
    if (targetState === 'clear') {
      this.startClearInterval();
    } else {
      this.dynamicWeatherState = targetState;
      this.dynamicWeatherTimer = CONTRACT_WEATHER_SECONDS;
    }
    this.updateHud();
  }

  getActiveWeatherState() {
    return this.weatherMode === 'dynamic' ? this.dynamicWeatherState : this.weatherMode;
  }

  updateDynamicWeather(dt) {
    if (this.weatherMode !== 'dynamic') return;
    this.dynamicWeatherTimer -= dt;
    if (this.dynamicWeatherTimer > 0) return;

    if (this.dynamicWeatherState !== 'clear') {
      this.startClearInterval();
    } else {
      this.dynamicWeatherState = Math.random() < AMBIENT_STORM_CHANCE ? 'storm' : 'rain';
      this.dynamicWeatherTimer = between(...AMBIENT_RAIN_SECONDS);
    }
  }

  update(delta, playerPos) {
    const dt = Math.min(delta || 0.016, 0.1);
    this.updateDayFactor(dt);
    this.updateDynamicWeather(dt);

    const activeWeather = this.getActiveWeatherState();
    const targetRain = activeWeather === 'storm' ? 1.0 : (activeWeather === 'rain' ? 0.55 : 0.0);
    const targetStorm = activeWeather === 'storm' ? 1.0 : 0.0;

    // Gradual atmospheric easing (~4-6 seconds for full clear <-> storm transition)
    this.rainIntensity += (targetRain - this.rainIntensity) * Math.min(1, dt * 0.35);
    this.stormIntensity += (targetStorm - this.stormIntensity) * Math.min(1, dt * 0.30);
    if (this.rainIntensity < 0.004 && targetRain === 0) this.rainIntensity = 0;
    if (this.stormIntensity < 0.004 && targetStorm === 0) this.stormIntensity = 0;

    // 3. Lightning + synchronized thunder rumble in storm conditions
    if (this.stormIntensity > 0.55) {
      this.nextLightningTimer -= dt;
      if (this.nextLightningTimer <= 0) {
        this.lightningIntensity = (3.5 + Math.random() * 4.0) * this.stormIntensity;
        if (!this.lightningDoubleFlash) {
          // Trigger distant thunder clap/rumble 0.25s-0.75s after primary lightning strike
          this.triggerThunder(this.stormIntensity);
        }
        if (!this.lightningDoubleFlash && Math.random() < 0.5) {
          this.lightningDoubleFlash = true;
          this.nextLightningTimer = 0.12 + Math.random() * 0.12;
        } else {
          this.lightningDoubleFlash = false;
          this.nextLightningTimer = 3.2 + Math.random() * 6.5;
        }
      }
      this.lightningIntensity = Math.max(0, this.lightningIntensity - dt * 16);
    } else {
      this.lightningIntensity = Math.max(0, this.lightningIntensity - dt * 16);
    }
    this.lightningLight.intensity = this.lightningIntensity;

    // Update continuous rain sound level smoothly with rainIntensity
    this.updateRainAudio();

    // Smoothly blend district fog palette as player flies between city sectors
    if (playerPos) {
      const district = getDistrictAt(playerPos.x, playerPos.z);
      this.targetDistrictFogColor.setHex(district.fogTintHex);
      this.districtFogColor.lerp(this.targetDistrictFogColor, Math.min(1, dt * 0.8));
    }

    // 4. Apply environment lighting, fog, twilight haze, sky, bloom, emissive
    this.applyEnvironment(this.lightningIntensity);

    // 5. Update rain streaks continuously based on rainIntensity
    if (this.rainIntensity <= 0.005) {
      this.rainLines.visible = false;
    } else {
      this.rainLines.visible = true;
      const activeCount = Math.floor(this.rainCount * this.rainIntensity);
      const speedMult = 0.9 + this.rainIntensity * 0.95;
      const streakLen = 2.0 + this.rainIntensity * 2.8;
      const windX = 0.08 + this.stormIntensity * 0.50;
      const windZ = 0.03 + this.stormIntensity * 0.22;

      this.rainMaterial.opacity = Math.min(0.52, this.rainIntensity * 0.52);
      this.rainMaterial.color.setHex(this.dayFactor > 0.55 ? 0xd9c2b0 : 0x88d4ff);

      const halfArea = this.rainArea * 0.5;
      const halfHeight = this.rainHeight * 0.5;
      const posAttr = this.rainGeometry.attributes.position;
      const arr = posAttr.array;

      // Only iterate & draw active rain streaks (zero wasted CPU/GPU vertices in light rain!)
      this.rainGeometry.setDrawRange(0, activeCount * 2);

      for (let i = 0; i < activeCount; i++) {
        const idx6 = i * 6;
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

    // Refresh HUD text periodically in dynamic modes
    this.hudUpdateTimer += dt;
    if (this.hudUpdateTimer >= 0.5) {
      this.hudUpdateTimer = 0;
      this.updateHud();
    }
  }

  applyEnvironment(lightningBoost) {
    const t = this.dayFactor;
    // Bell curve peaking at 1.0 around twilight (t = 0.5) to mask sky transition smoothly
    const twilight = Math.sin(t * Math.PI);
    const isDaySky = t > 0.52;

    if (this.lastSkyIsDay !== isDaySky) {
      this.scene.background = this.assets.getTexture(isDaySky ? this.dayEnv.sky : this.nightEnv.sky);
      this.lastSkyIsDay = isDaySky;
    }

    // Smooth fog color: District Night Palette -> Twilight -> Day, plus smooth storm darkening & lightning lift
    this.currentFogColor.copy(this.districtFogColor).lerp(this.dayFogColor, t);
    this.currentFogColor.lerp(this.twilightFogColor, twilight * 0.45);
    if (this.stormIntensity > 0.01) {
      this.currentFogColor.lerp(this.stormFogColor, 0.38 * this.stormIntensity);
    }
    if (lightningBoost > 0.05) {
      this.currentFogColor.lerp(this.lightningFogColor, Math.min(0.45, lightningBoost * 0.08));
    }
    if (this.scene.fog) {
      this.scene.fog.color.copy(this.currentFogColor);
      this.scene.fog.near = this.nightEnv.fog.start + (this.dayEnv.fog.start - this.nightEnv.fog.start) * t;
      // Smoothly tighten visibility as rain/storm intensifies + slight twilight mist
      const rainFogOffset = this.rainIntensity * 450 + this.stormIntensity * 400 + twilight * 200;
      this.scene.fog.far = Math.max(1750, this.nightEnv.fog.end - rainFogOffset);
    }

    // Sun & ambient lights with warm twilight tint
    if (this.sunLight) {
      this.sunLight.color.copy(this.nightSunColor).lerp(this.daySunColor, t).lerp(this.twilightSunColor, twilight * 0.35);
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

    // Smooth bloom curve
    if (this.bloomPass) {
      const baseBloom = 7.0 * (1 - t) + 0.35 * t;
      this.bloomPass.strength = baseBloom + Math.min(2.0, lightningBoost * 0.25);
    }

    // City lights fade smoothly with night
    for (let i = 0; i < this.cityLights.length; i++) {
      this.cityLights[i].light.intensity = 100 * (1 - t);
    }

    // Building windows emissive fade smoothly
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

  // Initialize procedural rain & thunder audio graph after first user gesture
  initAudio() {
    if (this.audioStarted) return;
    if (window.game && window.game.settings && !window.game.settings.soundFx) return;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.audioCtx = new AudioCtx();
      const ctx = this.audioCtx;

      // Create a 3-second seamless pink-ish noise buffer shared by rain loop & thunder claps
      const bufferSize = ctx.sampleRate * 3;
      this.noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
        b6 = white * 0.115926;
      }

      // Continuous rain ambient loop
      const rainSource = ctx.createBufferSource();
      rainSource.buffer = this.noiseBuffer;
      rainSource.loop = true;

      const rainBandpass = ctx.createBiquadFilter();
      rainBandpass.type = 'bandpass';
      rainBandpass.frequency.value = 1100;
      rainBandpass.Q.value = 0.65;
      this.rainFilterNode = rainBandpass;

      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      this.rainGainNode = rainGain;

      rainSource.connect(rainBandpass);
      rainBandpass.connect(rainGain);
      rainGain.connect(ctx.destination);
      rainSource.start();

      this.audioStarted = true;
    } catch (e) {
      // ignore autoplay restrictions
    }
  }

  updateRainAudio() {
    if (!this.audioStarted || !this.audioCtx || !this.rainGainNode) return;
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    const sfxGain = (window.game && typeof window.game.getSfxGain === 'function')
      ? (Math.min(window.game.masterVolume, 1) * window.game.getSfxGain())
      : 1;
    const targetGain = this.rainIntensity * 0.42 * sfxGain;
    const now = this.audioCtx.currentTime;
    this.rainGainNode.gain.setTargetAtTime(targetGain, now, 0.15);
    if (this.rainFilterNode) {
      // Deeper, fuller rain roar during storms
      const targetFreq = 1350 - this.stormIntensity * 450;
      this.rainFilterNode.frequency.setTargetAtTime(targetFreq, now, 0.25);
    }
  }

  triggerThunder(intensity = 1.0) {
    if (!this.audioStarted || !this.audioCtx || !this.noiseBuffer) return;
    if (window.game && window.game.settings && !window.game.settings.soundFx) return;

    const ctx = this.audioCtx;
    const delaySec = 0.25 + Math.random() * 0.55;
    const duration = 2.4 + Math.random() * 1.4;
    const startTime = ctx.currentTime + delaySec;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240 + Math.random() * 110, startTime);
    lp.frequency.exponentialRampToValueAtTime(48, startTime + duration);

    const sfxGain = (window.game && typeof window.game.getSfxGain === 'function')
      ? (Math.min(window.game.masterVolume, 1) * window.game.getSfxGain())
      : 1;
    const peakVol = Math.min(0.95, 0.55 * intensity * sfxGain);
    if (peakVol <= 0.001) return;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakVol, startTime + 0.09);
    // Secondary rumble swell for realistic rolling thunder
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peakVol * 0.45), startTime + 0.65);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, peakVol * 0.62), startTime + 0.95);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    src.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);

    src.start(startTime);
    src.stop(startTime + duration + 0.1);
  }

  updateHud() {
    if (this.hudTimeEl) {
      if (this.timeMode === 'dynamic') {
        const phaseLabel = this.dayFactor < 0.28 ? 'NIGHT' : (this.dayFactor > 0.72 ? 'DAY' : 'DUSK');
        this.hudTimeEl.textContent = `DYNAMIC (${phaseLabel})`;
      } else {
        this.hudTimeEl.textContent = this.timeMode.toUpperCase();
      }
    }
    if (this.hudWeatherEl) {
      if (this.weatherMode === 'dynamic') {
        const wLabel = this.stormIntensity > 0.55 ? 'STORM' : (this.rainIntensity > 0.2 ? 'RAIN' : 'CLEAR');
        this.hudWeatherEl.textContent = `DYNAMIC (${wLabel})`;
      } else {
        this.hudWeatherEl.textContent = this.weatherMode.toUpperCase();
      }
    }
  }

}

export { WeatherSystem };
