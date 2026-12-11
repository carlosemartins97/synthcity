import {
  Clock,
  Scene,
  WebGLRenderer,
  ACESFilmicToneMapping,
  SRGBColorSpace,
  PerspectiveCamera,
  BufferGeometry,
  BoxGeometry,
  Group,
  Mesh,
  Vector2,
  Fog,
  DirectionalLight,
  AmbientLight,
  PointLight,
  Audio,
  AudioLoader,
  AudioListener
} from 'three';

import { PointerLockControls }  from 'three/examples/jsm/controls/PointerLockControls.js';

import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';

import { AssetManager } from './classes/AssetManager.js';
import { Shaders } from './classes/Shaders.js';

import { Player } from './classes/Player.js';
import { PlayerCar } from './classes/PlayerCar.js';
import { PlayerController } from './classes/PlayerController.js';

import { Radio } from './classes/Radio.js';
import { WeatherSystem } from './classes/Weather.js';
import { MapSystem } from './classes/MapSystem.js';
import { DialogueSystem } from './classes/DialogueSystem.js';
import { CourierSystem } from './classes/CourierSystem.js';
import { ProgressSave } from './classes/ProgressSave.js';
import { SideContracts } from './classes/SideContracts.js';
import { WorldEvents } from './classes/WorldEvents.js';
import { SpinnerDuel } from './classes/SpinnerDuel.js';
import { CityReactivity } from './classes/CityReactivity.js';
import { CANONICAL_WORLD_SEED, CITY_HALF_BLOCKS } from './data/districts.js';

import { Generator } from './classes/Generator.js';
import { GeneratorItem_CityBlock } from './classes/GeneratorItem_CityBlock.js';
import { GeneratorItem_CityLight } from './classes/GeneratorItem_CityLight.js';
import { GeneratorItem_Traffic } from './classes/GeneratorItem_Traffic.js';

import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { Collider } from './classes/Collider.js';

window.game = new Game();

class Game {

  constructor() {

    this.initialized = false;

    this.environment = this.getEnvironment('night');

    // query params

    const urlParams = new URLSearchParams(window.location.search);

    this.uiOnUnfocus = true;
    if (urlParams.has('uiOnUnfocus')) this.uiOnUnfocus = urlParams.get('uiOnUnfocus')==1 ? true : false;

    // elements

    this.blocker = document.getElementById( 'blocker' );
    this.enterBtn = document.getElementById( 'enterBtn' );
    this.canvas = document.getElementById('canvas');
    this.hud = document.getElementById('hud');
    this.clickToEngage = document.getElementById('clickToEngage');

    // Cyberpunk staged boot loader elements
    this.bootLoaderEl = document.getElementById('bootLoader');
    this.bootStageEl = document.getElementById('bootStage');
    this.bootPercentEl = document.getElementById('bootPercent');
    this.bootProgressBarEl = document.getElementById('bootProgressBar');
    this.bootDetailEl = document.getElementById('bootDetail');
    this.bootStartBtnEl = document.getElementById('bootStartBtn');
    this.bootReady = false;
    this.bootDismissed = false;

    if (this.bootStartBtnEl) {
      this.bootStartBtnEl.addEventListener('click', (e) => {
        e.stopPropagation();
        this.launchFromBootLoader();
      }, false);
    }
    if (this.bootLoaderEl) {
      this.bootLoaderEl.addEventListener('click', () => {
        if (this.bootReady && !this.bootDismissed) {
          this.launchFromBootLoader();
        }
      }, false);
    }
    document.addEventListener('keydown', (e) => {
      if (this.bootReady && !this.bootDismissed && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        this.launchFromBootLoader();
      }
    }, false);

    // Click anywhere on canvas (or the prompt) after boot to re-lock controls & ensure audio is active
    const engageHandler = () => {
      if (!this.initialized || !this.bootDismissed) return;
      if (!this.blocker.classList.contains('hide')) return;
      if (this.mapSystem && this.mapSystem.isOpen) return;
      this.initAudio();
      if (this.courier) this.courier.flushPendingIntro();
      if (this.clickToEngage) this.clickToEngage.style.display = 'none';
      if (!this.controls.isLocked) {
        this.controls.lock();
      }
    };
    this.canvas.addEventListener('click', engageHandler, false);
    if (this.clickToEngage) {
      this.clickToEngage.addEventListener('click', engageHandler, false);
    }

    // fade in / audio mixer (persisted in localStorage)

    this.canvasOpacity = 0;
    this.masterVolume = 0;
    this.userMasterVolume = 1;
    this.audioSettings = this.loadAudioSettings();
    this.sfxAmbientLoops = []; // Three.js Audio loops scaled by getSfxGain()

    // launch button

    this.enterBtn.addEventListener( 'click', () => this.onEnterClick(), false );

    // world settings (do not change)

    this.cityBlockSize = 128;
    this.roadWidth = 24;

    // collision

    BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
    BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
    Mesh.prototype.raycast = acceleratedRaycast;

    this.collider = new Collider();

  }

  loadAudioSettings() {
    const defaults = { master: 0.5, radio: 0.5, voices: 0.5, sfx: 0.5, muted: false };
    try {
      const raw = window.localStorage.getItem('synthcity_audio_v2');
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        master: typeof parsed.master === 'number' ? Math.max(0, Math.min(1, parsed.master)) : 0.5,
        radio: typeof parsed.radio === 'number' ? Math.max(0, Math.min(1, parsed.radio)) : 0.5,
        voices: typeof parsed.voices === 'number' ? Math.max(0, Math.min(1, parsed.voices)) : 0.5,
        sfx: typeof parsed.sfx === 'number' ? Math.max(0, Math.min(1, parsed.sfx)) : 0.5,
        muted: !!parsed.muted
      };
    } catch (e) {
      return defaults;
    }
  }

  saveAudioSettings() {
    try {
      window.localStorage.setItem('synthcity_audio_v2', JSON.stringify(this.audioSettings));
    } catch (e) {}
  }

  getMasterGain() {
    return this.audioSettings.muted ? 0 : this.audioSettings.master;
  }

  getRadioGain() {
    return this.getMasterGain() * this.audioSettings.radio;
  }

  getVoicesGain() {
    return this.getMasterGain() * this.audioSettings.voices;
  }

  getSfxGain() {
    return this.getMasterGain() * this.audioSettings.sfx;
  }

  setAudioSetting(key, value) {
    if (!this.audioSettings.hasOwnProperty(key)) return;
    if (key === 'muted') {
      this.audioSettings.muted = !!value;
    } else {
      this.audioSettings[key] = Math.max(0, Math.min(1, parseFloat(value)));
    }
    this.saveAudioSettings();
    this.applyAudioSettings();
  }

  resetAudioSettings() {
    this.audioSettings = { master: 0.5, radio: 0.5, voices: 0.5, sfx: 0.5, muted: false };
    this.saveAudioSettings();
    this.applyAudioSettings();
  }

  applyAudioSettings() {
    // Sync Radio volume & HUD
    if (this.radio) {
      this.radio.userVolume = this.audioSettings.radio;
      this.radio.applyVolume();
      this.radio.updateVolumeHud();
    }
    // Sync active voice gain
    if (this.dialogue && typeof this.dialogue.applyLiveVolume === 'function') {
      this.dialogue.applyLiveVolume();
    }
    // Sync rain audio
    if (this.weather && typeof this.weather.updateRainAudio === 'function') {
      this.weather.updateRainAudio();
    }
    // Sync ambient Three.js SFX loops
    const sfxGain = this.getSfxGain();
    for (let i = 0; i < this.sfxAmbientLoops.length; i++) {
      this.sfxAmbientLoops[i].setVolume(sfxGain);
    }
    if (this.player) {
      if (this.player.soundChimeUp) this.player.soundChimeUp.setVolume(sfxGain);
      if (this.player.soundChimeDown) this.player.soundChimeDown.setVolume(sfxGain);
      if (this.player.soundCrash) this.player.soundCrash.setVolume(sfxGain * 0.55);
    }
    // Sync Esc settings UI sliders if open
    if (typeof window.syncAudioSettingsUI === 'function') {
      window.syncAudioSettingsUI(this.audioSettings);
    }
  }

  load() {

    this.assets = new AssetManager();
    this.assets.setPath('assets/');
    this.assets.load();

  }

  updateBootProgress(pct, stageText, detailText) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    if (this.bootPercentEl) this.bootPercentEl.textContent = clamped + '%';
    if (this.bootProgressBarEl) this.bootProgressBarEl.style.width = clamped + '%';
    if (stageText && this.bootStageEl) this.bootStageEl.textContent = stageText;
    if (detailText && this.bootDetailEl) this.bootDetailEl.textContent = detailText;
  }

  onAssetProgress(url, itemsLoaded, itemsTotal) {
    const ratio = itemsTotal > 0 ? (itemsLoaded / itemsTotal) : 0;
    const pct = Math.round(ratio * 56);
    const shortUrl = String(url || '').replace(/^assets\//, '');
    this.updateBootProgress(
      pct,
      `CARREGANDO MODELOS 3D & TEXTURAS (${itemsLoaded}/${itemsTotal})`,
      `>> ${shortUrl}`
    );
  }

  launchFromBootLoader() {
    if (!this.bootReady || this.bootDismissed) return;
    this.bootDismissed = true;

    if (this.bootLoaderEl) {
      this.bootLoaderEl.classList.add('fade-out');
      setTimeout(() => {
        if (this.bootLoaderEl) this.bootLoaderEl.style.display = 'none';
      }, 460);
    }

    this.blocker.classList.add('hide');

    this.initAudio();
    this.masterVolume = 1;
    if (this.courier) {
      this.courier.setHudVisible(true);
      this.courier.flushPendingIntro();
    }
    if (this.hud && this.settings.mode === 'drive') {
      this.hud.style.display = 'flex';
    }
    if (this.mapSystem) {
      this.mapSystem.setMinimapVisible(true);
    }
    if (!this.controls.isLocked) {
      this.controls.lock();
    }
  }

  onLoad() {
    this.blocker.classList.add('hide');

    // Run staged async boot: WebGL setup -> 100% 1,600-block prebuild -> VRAM & Shader compile -> Bloom warmup!
    this.runStagedBoot();
  }

  async runStagedBoot() {
    if (this.initialized) return;
    const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));

    this.updateBootProgress(58, 'INICIALIZANDO MOTOR WEBGL & ILUMINAÇÃO...', '>> configurando cena, neblina e pós-processamento');
    await nextFrame();

    this.initCoreScene();

    // Pre-build 100% of the finite 40x40 (6km x 6km) canonical city blocks into cache across frames!
    // Guarantees ZERO procedural block generation or Perlin noise spikes ever happen during flight!
    const cellStep = this.cityBlockSize + this.roadWidth;
    const totalBlocks = (CITY_HALF_BLOCKS * 2) * (CITY_HALF_BLOCKS * 2); // 1600
    let built = 0;

    for (let gx = -CITY_HALF_BLOCKS; gx < CITY_HALF_BLOCKS; gx += 2) {
      const gxEnd = Math.min(CITY_HALF_BLOCKS, gx + 2);
      for (let xIdx = gx; xIdx < gxEnd; xIdx++) {
        const wx = xIdx * cellStep;
        for (let gz = -CITY_HALF_BLOCKS; gz < CITY_HALF_BLOCKS; gz++) {
          const b = new GeneratorItem_CityBlock(wx, gz * cellStep);
          b.remove(); // hide until Generator activates cells inside active horizon radius
          built++;
        }
      }
      const stagePct = 60 + (built / totalBlocks) * 28; // 60% -> 88%
      this.updateBootProgress(
        stagePct,
        'CONSTRUINDO METRÓPOLE 6KM × 6KM...',
        `>> quarteirões pré-gerados em cache: ${built} / ${totalBlocks}`
      );
      await nextFrame();
    }

    this.updateBootProgress(91, 'ATIVANDO TRÁFEGO AÉREO & DISTRITOS...', '>> posicionando fluxos das Grand Express Boulevards');
    await nextFrame();

    this.initGenerators();

    this.updateBootProgress(95, 'COMPILANDO SHADERS WEBGL & TEXTURAS VRAM...', '>> aquecendo materiais, mipmaps e placas neon dos Sky-Docks');
    await nextFrame();

    this.prewarmGpu();

    this.updateBootProgress(98, 'CALIBRANDO UNREAL BLOOM & ROTA COURIER...', '>> preparando Episódio 01: Turno da Meia-Noite');
    await nextFrame();

    if (this.courier) {
      if (this.progress.data.episode) {
        this.cityReactivity.restoreCheckpoint();
        this.courier.restoreEpisode();
      } else {
        this.courier.startEpisode({ keepAutopilot: true, deferIntro: true });
      }
      this.sideContracts.restoreRoute();
    }

    this.canvasOpacity = 1;
    this.canvas.style.opacity = 1;
    this.finalizeInitLoop();

    // Render one full composer pass behind the loader so UnrealBloom mip buffers are 100% hot!
    this.composer.render();
    await nextFrame();

    this.bootReady = true;
    this.updateBootProgress(
      100,
      'SISTEMAS ONLINE — PRONTO PARA DECOLAGEM',
      `>> ${totalBlocks} quarteirões + 100% das texturas e shaders aquecidos na GPU`
    );
    if (this.bootStartBtnEl) {
      this.bootStartBtnEl.style.display = 'block';
    }
  }

  initCoreScene() {

    if (this.initialized) return;
    this.initialized = true;

    console.log('Game: Initializing');

    /*----- user settings -----*/

    // defaults (worldSeed is locked to CANONICAL_WORLD_SEED so every player shares the exact same SynthCity map)
    this.settings = {
      mode: 'drive',
      worldSeed: CANONICAL_WORLD_SEED,
      music: true,
      soundFx: true,
      windshieldShader: 'simple',
      renderScaling: 0.75, // default quality = LEVE on first launch
      timeMode: 'dynamic',
      weatherMode: 'dynamic'
    };

    if (window.userSettings.hasOwnProperty('mode')) this.settings.mode = window.userSettings.mode;
    if (window.userSettings.hasOwnProperty('music')) this.settings.music = window.userSettings.music;
    if (window.userSettings.hasOwnProperty('soundFx')) this.settings.soundFx = window.userSettings.soundFx;
    if (window.userSettings.hasOwnProperty('renderScaling')) {
      this.settings.renderScaling = parseFloat(window.userSettings.renderScaling);
    } else {
      try {
        const savedScale = parseFloat(window.localStorage.getItem('synthcity_render_scale_v1'));
        if (!isNaN(savedScale) && savedScale >= 0.5 && savedScale <= 2.0) {
          this.settings.renderScaling = savedScale;
        }
      } catch (e) {}
    }
    if (window.userSettings.hasOwnProperty('windshieldShader')) this.settings.windshieldShader = window.userSettings.windshieldShader;
    if (window.userSettings.hasOwnProperty('timeMode')) this.settings.timeMode = window.userSettings.timeMode;
    if (window.userSettings.hasOwnProperty('weatherMode')) this.settings.weatherMode = window.userSettings.weatherMode;
    this.settings.worldSeed = CANONICAL_WORLD_SEED;

    console.log('Game: World seed: '+this.settings.worldSeed);

    /*----- setup -----*/

    // audio loader

    this.audioLoader = new AudioLoader();
    this.audioListener = null;
    this.audioInitialized = false;

    // renderer (cap base HiDPI DPR to 1.5 so Retina displays don't 4x over-shade 5 UnrealBloom passes!)

    this.renderer = new WebGLRenderer({ canvas: this.canvas, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio( this.getEffectivePixelRatio() );
    this.renderer.setSize( window.innerWidth, window.innerHeight );
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = SRGBColorSpace;
    document.body.appendChild( this.renderer.domElement );

    // scene

    this.scene = new Scene();

    // camera (for pointer lock controls, player creates own camera)

    this.camera = new PerspectiveCamera( 45, window.innerWidth / window.innerHeight, 1, 1000 );

    // controls

    this.controls = new PointerLockControls( this.camera, document.body );
    this.playerController = new PlayerController();

    // create player

    if (this.settings.mode=='drive') {
      this.player = new PlayerCar({
        scene: this.scene,
        renderer: this.renderer,
        controller: this.playerController,
        x: -this.roadWidth/2,
        z: 0
      });
    }
    else {
      this.player = new Player({
        scene: this.scene,
        renderer: this.renderer,
        controller: this.playerController,
        x: 0,
        z: 0
      });
    }

    // radio

    this.radio = null;

    /*----- post processing -----*/

    this.composer = new EffectComposer( this.renderer );

    // render pass
    this.composer.addPass(  new RenderPass( this.scene, this.player.camera ) );

    // anti aliasing
    this.fxaaPass = new ShaderPass( FXAAShader );
    const pixelRatio = this.renderer.getPixelRatio();
    this.fxaaPass.material.uniforms[ 'resolution' ].value.x = 1 / ( window.innerWidth * pixelRatio );
    this.fxaaPass.material.uniforms[ 'resolution' ].value.y = 1 / ( window.innerHeight * pixelRatio );
    this.composer.addPass( this.fxaaPass );

    // bloom
    this.bloomPass = new UnrealBloomPass( new Vector2( window.innerWidth, window.innerHeight ), 0, 0, 0 );
    if (this.environment.name=='night') {
      this.bloomPass.threshold = 0.0;
      this.bloomPass.strength = 7.0;
      this.bloomPass.radius = 1.0;
    }
    else if (this.environment.name=='day') {
      this.bloomPass.threshold = 0;
      this.bloomPass.strength = 0.35;
      this.bloomPass.radius = 1;
    }
    this.composer.addPass( this.bloomPass );

    /*----- environment -----*/

    // sky and fog

    this.scene.background = this.assets.getTexture(this.environment.sky);

    // this.scene.environment = this.assets.getTexture(this.environment.environmentMap);
    
    this.scene.fog = new Fog(this.environment.fog.color, this.environment.fog.start, this.environment.fog.end);

    // lights

    this.sunLight = new DirectionalLight( this.environment.sun.color, this.environment.sun.intensity );
    this.sunLight.castShadow = false;
    this.sunLight.position.x = this.environment.sun.x;
    this.sunLight.position.y = this.environment.sun.y;
    this.sunLight.position.z = this.environment.sun.z;
    this.scene.add( this.sunLight );
    this.scene.add( this.sunLight.target );

    this.ambientLight = new AmbientLight( this.environment.ambient.color, this.environment.ambient.intensity );
    this.scene.add( this.ambientLight );

    /*----- city noise & lighting pool -----*/

    this.cityBlockNoise = new Perlin(this.settings.worldSeed);
    this.cityBlockNoise.noiseDetail(8, 0.5);
    this.cityBlockNoiseFactor = 0.0017;

    this.generatorCityBlock = null;
    this.generatorTraffic = null;
    this.cityLights = [];
    this.generatorCityLights = null;
    if (this.environment.cityLights) {
      for (let i=0; i<5; i++) {
        let light = new PointLight( 0x000000, 100, 2000 );
        light.decay = 1;
        let l = {
          light: light,
          free: true
        };
        this.scene.add(l.light);
        this.cityLights.push(l);
      }
    }

    // weather & dynamic day/night system
    this.weather = new WeatherSystem({
      scene: this.scene,
      assets: this.assets,
      sunLight: this.sunLight,
      ambientLight: this.ambientLight,
      bloomPass: this.bloomPass,
      cityLights: this.cityLights,
      nightEnv: this.getEnvironment('night'),
      dayEnv: this.getEnvironment('day'),
      timeMode: this.settings.timeMode,
      weatherMode: this.settings.weatherMode
    });

    // circular minimap, full tactical map & 3D waypoint beacon
    this.mapSystem = new MapSystem({
      scene: this.scene,
      cityBlockSize: this.cityBlockSize,
      roadWidth: this.roadWidth,
      noise: this.cityBlockNoise,
      noiseFactor: this.cityBlockNoiseFactor,
      onClose: () => this.toggleFullMap(false)
    });

    // Cloudpunk-style dialogue & Courier Episode 01 system (Drive mode)
    this.dialogue = null;
    this.courier = null;
    if (this.settings.mode === 'drive') {
      this.progress = new ProgressSave(() => {
        this.mapSystem.showToast('>> SAVE INDISPONÍVEL NO NAVEGADOR · PROGRESSO APENAS NESTA SESSÃO <<');
      });
      this.player.applySpinnerBuild(this.progress);
      this.dialogue = new DialogueSystem({ locale: 'pt-BR' });
      this.courier = new CourierSystem({
        progress: this.progress,
        mapSystem: this.mapSystem,
        dialogue: this.dialogue,
        weather: this.weather,
        player: this.player,
        locale: 'pt-BR'
      });
      this.sideContracts = new SideContracts({
        progress: this.progress, mapSystem: this.mapSystem, player: this.player, courier: this.courier
      });
    }

    // Living world events: advertising blimps, aerial police chases, S.O.S. lost cargo & district tracker
    this.worldEvents = new WorldEvents({
      progress: this.progress,
      scene: this.scene,
      assets: this.assets,
      mapSystem: this.mapSystem,
      courier: this.courier
    });

    // Reactive city: Sky-Docks, Hidden Black Boxes, contextual NORA-7 & Synth FM 104.9 live bulletins
    this.cityReactivity = null;
    if (this.settings.mode === 'drive') {
      this.cityReactivity = new CityReactivity({
        progress: this.progress,
        sideContracts: this.sideContracts,
        scene: this.scene,
        player: this.player,
        dialogue: this.dialogue,
        courier: this.courier,
        mapSystem: this.mapSystem,
        weather: this.weather,
        worldEvents: this.worldEvents
      });
      this.spinnerDuel = new SpinnerDuel(this);
    }
  }

  initGenerators() {
    this.generatorCityBlock = new Generator({
      camera: this.player.camera,
      cell_size: this.cityBlockSize + this.roadWidth,
      cell_count: 34,
      max_spawns_per_frame: 12, // instant O(1) cache reactivation!
      spawn_obj: GeneratorItem_CityBlock
    });

    if (this.environment.cityLights) {
      this.generatorCityLights = new Generator({
        camera: this.player.camera,
        cell_size: (this.cityBlockSize + this.roadWidth) * 4,
        cell_count: 8,
        spawn_obj: GeneratorItem_CityLight
      });
    }

    this.generatorTraffic = new Generator({
      camera: this.player.camera,
      cell_size: this.cityBlockSize + this.roadWidth,
      cell_count: 12,
      max_spawns_per_frame: 4,
      debug: false,
      spawn_obj: GeneratorItem_Traffic
    });
  }

  finalizeInitLoop() {
    this.clock = new Clock();
    this.clockDelta = 0;

    this.animate();

    /*----- event listeners -----*/

    window.addEventListener( 'resize', () => this.onWindowResize(), false );

    this.controls.addEventListener( 'lock', () => this.onControlsLock(), false );
    this.controls.addEventListener( 'unlock', () => this.onControlsUnlock(), false );

    document.addEventListener( 'keydown', (event) => {
      if (!this.initialized || !this.mapSystem || this.cityReactivity?.garage.isOpen) return;
      if (event.code === 'KeyM' && !event.repeat) {
        // ignore if boot terminal is visible
        if (!this.blocker.classList.contains('hide')) return;
        this.toggleFullMap(!this.mapSystem.isOpen);
      } else if (event.code === 'KeyN' && !event.repeat && this.mapSystem.isOpen) {
        this.mapSystem.toggleActiveRoute();
        this.mapSystem.renderFullMap();
      } else if (event.code === 'Escape' && this.mapSystem.isOpen) {
        this.toggleFullMap(false);
      }
    }, false );

  }

  initAudio() {

    const self = this;

    if (!this.audioInitialized) {

      this.audioListener = new AudioListener();
      this.player.camera.add( this.audioListener );

      // music
      if ( this.settings.music == 1 ) {
        this.radio = new Radio({
          audioListener: this.audioListener,
          controller: this.playerController
        });
      }
      // sound effects
      if ( this.settings.soundFx == 1 ) {
        // traffic ambient
        const soundTrafficAmbient = new Audio( this.audioListener );
        this.audioLoader.load( 'assets/sounds/traffic_ambient.wav', function( buffer ) {
          soundTrafficAmbient.setBuffer( buffer );
          soundTrafficAmbient.setLoop(true);
          soundTrafficAmbient.setVolume(self.getSfxGain());
          soundTrafficAmbient.play();
          self.sfxAmbientLoops.push(soundTrafficAmbient);
        });
        // car sounds
        if ( this.settings.mode == 'drive' ) {
          const soundCarAmbient = new Audio( this.audioListener );
          this.audioLoader.load( 'assets/sounds/car_ambient.wav', function( buffer ) {
            soundCarAmbient.setBuffer( buffer );
            soundCarAmbient.setLoop(true);
            soundCarAmbient.setPlaybackRate(self.player.enginePitch);
            soundCarAmbient.setVolume(self.getSfxGain());
            soundCarAmbient.play();
            self.sfxAmbientLoops.push(soundCarAmbient);
            self.player.soundEngine = soundCarAmbient;
          });
          const soundCarWind = new Audio( this.audioListener );
          this.audioLoader.load( 'assets/sounds/car_wind.wav', function( buffer ) {
            soundCarWind.setBuffer( buffer );
            soundCarWind.setLoop(true);
            soundCarWind.setVolume(0);
            soundCarWind.play();
            self.player.soundWind = soundCarWind;
          });
          const soundCarStress = new Audio( this.audioListener );
          this.audioLoader.load( 'assets/sounds/car_stress.wav', function( buffer ) {
            soundCarStress.setBuffer( buffer );
            soundCarStress.setLoop(true);
            soundCarStress.setVolume(0);
            soundCarStress.play();
            self.player.soundStress = soundCarStress;
          });
          const soundCarChimeUp = new Audio( this.audioListener );
          this.audioLoader.load( 'assets/sounds/chime_up.wav', function( buffer ) {
            soundCarChimeUp.setBuffer( buffer );
            soundCarChimeUp.setLoop(false);
            soundCarChimeUp.setVolume(self.getSfxGain());
            self.player.soundChimeUp = soundCarChimeUp;
          });
          const soundCarChimeDown = new Audio( this.audioListener );
          this.audioLoader.load( 'assets/sounds/chime_down.wav', function( buffer ) {
            soundCarChimeDown.setBuffer( buffer );
            soundCarChimeDown.setLoop(false);
            soundCarChimeDown.setVolume(self.getSfxGain());
            self.player.soundChimeDown = soundCarChimeDown;
          });
          const soundCarCrash = new Audio( this.audioListener );
          this.audioLoader.load( 'assets/sounds/crash.wav', function( buffer ) {
            soundCarCrash.setBuffer( buffer );
            soundCarCrash.setLoop(false);
            soundCarCrash.setVolume(self.getSfxGain() * 0.55);
            self.player.soundCrash = soundCarCrash;
          });
        }
        // city sounds
        else {
          const soundCityAmbient = new Audio( this.audioListener );
          this.audioLoader.load( 'assets/sounds/city_ambient.wav', function( buffer ) {
            soundCityAmbient.setBuffer( buffer );
            soundCityAmbient.setLoop(true);
            soundCityAmbient.setVolume(0);
            soundCityAmbient.play();
            self.player.soundCityAmbient = soundCityAmbient;
          });
          const soundWind = new Audio( this.audioListener );
          this.audioLoader.load( 'assets/sounds/car_wind.wav', function( buffer ) {
            soundWind.setBuffer( buffer );
            soundWind.setLoop(true);
            soundWind.setVolume(0);
            soundWind.play();
            self.player.soundWind = soundWind;
          });
        }
      }

      this.audioInitialized = true;

      // Unlock procedural rain & thunder audio
      if (this.weather && typeof this.weather.initAudio === 'function') {
        this.weather.initAudio();
      }

    }

  }

  animate(now) {

    // animate

    requestAnimationFrame(() => this.animate());
    let delta = this.clock.getDelta(); // seconds
    this.clockDelta += delta;

    // fade in

    if (this.canvasOpacity<1) {
      // canvas
      this.canvasOpacity += this.clockDelta*0.005;
      this.canvas.style.opacity = this.canvasOpacity;
      // audio
      this.masterVolume += this.clockDelta*0.005;
    }

    // master fade-in volume (radio +/- is handled independently inside Radio.js)
    if (this.audioListener) {
      this.audioListener.setMasterVolume(Math.min(this.masterVolume, 1));
    }

    if (this.cityReactivity?.garage.isOpen) return;

    // Dynamic day/night & continuous weather simulation (locked to dynamic mode)
    if (this.weather) {
      this.weather.update(delta, this.player.body.position);
    }

    // update

    const duel = this.spinnerDuel;
    duel?.handleShortcut(this.playerController);
    if (duel?.active) this.playerController.key_pressed_x = false;
    if (!duel?.active || this.playerController.enabled) this.player.update(delta);
    if (this.radio) this.radio.update();
    if (this.dialogue) this.dialogue.update(delta, this.playerController);
    if (this.courier && !duel?.active) this.courier.update(delta, this.playerController);
    if (this.worldEvents) this.worldEvents.update(delta, this.player.body.position);
    if (this.cityReactivity) {
      this.cityReactivity.update(delta, this.player.body.position, this.playerController, !duel?.active);
    }
    duel?.update(delta, this.playerController);
    this.playerController.update();

    if (this.mapSystem) {
      if (this.playerController.key_pressed_n) {
        this.mapSystem.toggleActiveRoute();
      }
      const heading = (this.settings.mode === 'drive')
        ? this.player.car_dir
        : (this.player.camera.rotation.y - Math.PI);
      this.mapSystem.update(this.player.body.position, heading, delta);
    }

    this.generatorCityBlock.update();
    if (this.generatorCityLights!==null) this.generatorCityLights.update();
    this.generatorTraffic.update();

    // render

    this.composer.render();
    this.player.cockpit?.render(this.renderer, this.player.camera);
    // this.renderer.render(this.scene, this.player.camera);

    // start collision checking
    if (!this.collider.enabled) this.collider.enabled = true;

  }

  getEnvironment(id) {

    const environments = {
      night: {
        name: 'night',
        sky: 'sky_night',
        environmentMap: 'env_night',
        cityLights: true,
        windowLights: true,
        spotLights: true,
        fog: {
          color: 0x12122a,
          start: 0,
          end: 2700
        },
        sun: {
          color: 0x8b79ff,
          intensity: 0.1,
          x: 1,
          y: 0.5,
          z: 0.25,
        },
        ambient: {
          color: 0x1b2c80,
          intensity: 0.5,
        }
      },
      day: {
        name: 'day',
        sky: 'sky_day',
        environmentMap: 'env_day',
        cityLights: false,
        windowLights: false,
        spotLights: false,
        fog: {
          color: 0xaf6a3b,
          start: -500,
          end: 2700
        },
        sun: {
          color: 0xffa25e,
          intensity: 2,
          x: 1,
          y: 0.2,
          z: 0.65,
        },
        ambient: {
          color: 0x825233,
          intensity: 0.65,
        }
      }
    };

    return environments[id];

  }

  // event listener callbacks

  prewarmGpu() {
    if (!this.renderer || !this.scene || !this.player) return;
    try {
      // 1. Force upfront VRAM upload + mipmap generation for every asset texture
      if (this.assets && this.assets.textures) {
        const texList = Object.values(this.assets.textures);
        for (let i = 0; i < texList.length; i++) {
          if (texList[i]) this.renderer.initTexture(texList[i]);
        }
      }

      // 2. Force upfront VRAM upload for all procedural Sky-Dock CanvasTextures
      if (this.cityReactivity && this.cityReactivity.skyDocks) {
        for (let i = 0; i < this.cityReactivity.skyDocks.length; i++) {
          const texArr = this.cityReactivity.skyDocks[i].textures || [];
          for (let j = 0; j < texArr.length; j++) {
            if (texArr[j]) this.renderer.initTexture(texArr[j]);
          }
        }
      }

      // 3. Place tiny dummy meshes for every AssetManager material so even rare towers/mega/ads compile now
      const warmupGroup = new Group();
      const dummyGeo = new BoxGeometry(0.1, 0.1, 0.1);
      if (this.assets && this.assets.materials) {
        const matList = Object.values(this.assets.materials);
        for (let i = 0; i < matList.length; i++) {
          if (!matList[i]) continue;
          const m = new Mesh(dummyGeo, matList[i]);
          m.frustumCulled = false;
          warmupGroup.add(m);
        }
      }
      this.scene.add(warmupGroup);

      // Temporarily unhide pooled event groups so their shaders compile upfront too
      const chasePool = this.worldEvents && this.worldEvents.chasePool;
      const cargoPool = this.worldEvents && this.worldEvents.cargoPool;
      if (chasePool) {
        chasePool.fugitive.visible = true;
        for (let i = 0; i < chasePool.cops.length; i++) chasePool.cops[i].group.visible = true;
      }
      if (cargoPool) cargoPool.group.visible = true;

      // Compile all scene WebGLPrograms synchronously during boot
      this.renderer.compile(this.scene, this.player.camera);

      // Restore pooled event visibility & clean up dummy group
      if (chasePool) {
        chasePool.fugitive.visible = false;
        for (let i = 0; i < chasePool.cops.length; i++) chasePool.cops[i].group.visible = false;
      }
      if (cargoPool) cargoPool.group.visible = false;

      this.scene.remove(warmupGroup);
      dummyGeo.dispose();
    } catch (e) {
      console.warn('GPU prewarm skipped:', e);
    }
  }

  getEffectivePixelRatio() {
    const baseDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    return Math.max(0.5, Math.min(2.25, baseDpr * (this.settings ? this.settings.renderScaling : 1.0)));
  }

  setRenderScaling(scale) {
    const parsed = parseFloat(scale);
    if (isNaN(parsed)) return;
    if (this.settings) {
      this.settings.renderScaling = Math.max(0.5, Math.min(2.0, parsed));
    }
    try {
      window.localStorage.setItem('synthcity_render_scale_v1', String(parsed));
    } catch (e) {}
    if (!this.renderer || !this.composer) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const pr = this.getEffectivePixelRatio();
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(width, height);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(width, height);
    if (this.fxaaPass) {
      this.fxaaPass.material.uniforms['resolution'].value.x = 1 / (width * pr);
      this.fxaaPass.material.uniforms['resolution'].value.y = 1 / (height * pr);
    }
  }

  onWindowResize() {

    const width = window.innerWidth;
    const height = window.innerHeight;
    const pr = this.renderer.getPixelRatio();

    this.renderer.setSize( width, height );
    this.composer.setSize( width, height );
    if (this.fxaaPass) {
      this.fxaaPass.material.uniforms['resolution'].value.x = 1 / (width * pr);
      this.fxaaPass.material.uniforms['resolution'].value.y = 1 / (height * pr);
    }

    this.player.onWindowResize();

  }

  toggleFullMap(open) {
    if (!this.mapSystem) return;
    if (open) {
      this.mapSystem.openFullMap();
      this.mapSystem.setMinimapVisible(false);
      if (this.hud) this.hud.style.display = 'none';
      if (this.courier) this.courier.setHudVisible(false);
      if (this.cityReactivity) this.cityReactivity.closeDockMenu();
      const radarEl = document.getElementById('signalRadar');
      if (radarEl) radarEl.style.display = 'none';
      if (this.controls.isLocked) {
        this.controls.unlock();
      }
    } else {
      this.mapSystem.closeFullMap();
      this.controls.lock();
    }
  }

  onEnterClick() {
    if (!this.initialized) return;
    if (!this.bootDismissed) {
      this.launchFromBootLoader();
      return;
    }
    this.initAudio();
    this.blocker.classList.add('hide');
    if (this.clickToEngage) this.clickToEngage.style.display = 'none';
    if (this.courier) this.courier.flushPendingIntro();
    if (this.mapSystem && this.mapSystem.isOpen) {
      this.mapSystem.closeFullMap();
    }
    this.controls.lock();
  }
  onControlsLock() {
    this.playerController.enabled = true;
    if (this.clickToEngage) this.clickToEngage.style.display = 'none';
    if (this.hud && this.settings.mode == 'drive') {
      this.hud.style.display = 'flex';
    }
    if (this.courier) {
      this.courier.setHudVisible(true);
    }
    if (this.mapSystem) {
      this.mapSystem.closeFullMap();
      this.mapSystem.setMinimapVisible(true);
    }
  }
  onControlsUnlock() {
    this.playerController.enabled = false;
    this.playerController.reset();
    if (this.hud) {
      this.hud.style.display = 'none';
    }
    if (this.courier) {
      this.courier.setHudVisible(false);
    }
    const inGarage = this.cityReactivity?.garage.isOpen;
    if (!inGarage) this.cityReactivity?.closeDockMenu();
    const radarEl = document.getElementById('signalRadar');
    if (radarEl) radarEl.style.display = 'none';
    if (this.mapSystem && this.mapSystem.isOpen) {
      // keep full map open instead of showing boot terminal
      this.mapSystem.setMinimapVisible(false);
      return;
    }
    if (this.mapSystem) {
      this.mapSystem.setMinimapVisible(false);
    }
    if (!inGarage && this.uiOnUnfocus) {
      this.blocker.classList.remove('hide');
    }
  }

}
