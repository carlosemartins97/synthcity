import { SpinnerCockpit } from './SpinnerCockpit.js';
import { buildCourierRack, buildSpinnerModel } from './SpinnerModels.js';
import { getSpinner, getSpinnerTurbo, TURBO_DRAIN_PER_SECOND } from '../data/spinner_vehicles.js';
import { getSpinnerLoadout } from '../data/spinner_cosmetics.js';
import { PARTS_FACTORY } from '../data/commerce.js';
import {
  Mesh,
  PointLight,
  SpotLight,
  PerspectiveCamera,
  Object3D,
  Vector3,
  CylinderGeometry,
  ConeGeometry,
  BufferGeometry,
  BufferAttribute,
  Points,
  PointsMaterial,
  MeshBasicMaterial,
  MeshPhongMaterial,
  ShaderMaterial,
  AdditiveBlending,
  DoubleSide,
  Color
} from 'three';

import { CITY_HALF_SIZE } from '../data/districts.js';

const up = new Vector3(0, 1, 0);
const forward = new Vector3(0, 0, 1);
const left = new Vector3(-1, 0, 0);
const MIN_FLIGHT_PITCH = -0.42;
const MAX_FLIGHT_PITCH = 0.52;
const CHASE_PITCH = 0.16;

class PlayerCar {

  constructor(params) {

    // params

    this.scene = params.scene;
    this.renderer = params.renderer;
    this.controller = params.controller;

    // settings

    this.player_height = 200;
    this.minAltitude = 15;
    this.maxAltitude = 800;
    this.mouse_sensitivity = 0.001;
    this.look_smooth = 0.1;
    this.look_roll_factor = -0.065;
    this.max_look_speed = 200;

    this.move_accel = 0.02;

    this.brake_speed = 0.4;
    this.walk_speed = 0.8;
    this.run_speed = 2.2;

    // manual keyboard flight settings
    this.manual_max_speed = 1.2;
    this.manual_min_max_speed = 0.4;
    this.manual_max_speed_limit = 3.5;
    this.manual_speed_step = 0.2;
    this.manual_accel = 0.04;
    this.manual_drag = 0.94;
    this.manual_turn_accel = 0.0022;
    this.manual_turn_damping = 0.9;
    this.manual_turn_max_v = 0.04;
    this.manual_vertical_accel = 0.04;
    this.manual_vertical_max_speed = 1.0;

    // turbo (nitro) settings
    this.turbo = 100;
    this.turboMax = 100;
    this.turboDrainRate = TURBO_DRAIN_PER_SECOND; // energy units per second
    this.turboRechargeRate = 19.2;
    this.impactDamageMultiplier = 1;
    this.turboCooldown = false;
    this.turboActive = false;
    this.turboMultiplier = 2.1;
    this.turboMaxSpeedCap = 4.6;
    this.turboFovBoost = 16;

    // camera mode ('first' | 'third')
    this.cameraMode = 'first';
    this.cockpit = new SpinnerCockpit();
    this.cockpitOffset = new Vector3();
    this.lookYaw = 0;
    this.freeLook = false;
    this.lookPitch = 0;
    this.orbitYaw = 0;
    this.orbitPitch = CHASE_PITCH;
    this.orbitViewYaw = 0;
    this.orbitViewPitch = this.orbitPitch;
    this.orbitDistance = 11.5;
    this.lookTarget = new Vector3();

    // bouncing collision & hull integrity state (no game over)
    this.prevPosition = new Vector3(params.x, this.player_height, params.z);
    this.bounceShake = 0;
    this.lastBounceTime = 0;
    this.lastDamageTime = 0;
    this.lastPerimeterToastTime = 0;
    this.hull = 100;
    this.hullMax = 100;
    this.hullCritical = false;
    this.hullCriticalNotified = false;
    this.criticalSparkTimer = 0;
    this.turboBuffTimer = 0;
    this.sparks = [];
    this.sparkGeo = new BufferGeometry();
    this.sparkPositions = new Float32Array(60 * 3);
    this.sparkGeo.setAttribute('position', new BufferAttribute(this.sparkPositions, 3));
    this.sparkMat = new PointsMaterial({
      color: 0xffaa33,
      size: 0.42,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    this.sparkPoints = new Points(this.sparkGeo, this.sparkMat);
    this.sparkPoints.frustumCulled = false;
    this.sparkPoints.visible = false;
    this.scene.add(this.sparkPoints);

    // headlights state ([L] toggle)
    this.headlightsOn = true;

    // autopilot 3D obstacle avoidance ray helpers (smoothed to prevent abrupt jerks)
    this.avoidRayDir = new Vector3();
    this.avoidOrigin = new Vector3();
    this.avoidAltOffset = 0;
    this.smoothAvoidYaw = 0;
    this.smoothAvoidY = 0;
    this.smoothSpeedFactor = 1.0;
    this.avoidFrameToggle = 0;
    this.cachedAvoidResult = { avoidYaw: 0, avoidY: 0, speedFactor: 1.0 };

    // hud elements
    this.hudModeEl = document.getElementById('hudMode');
    this.hudSpinnerEl = document.getElementById('hudSpinner');
    this.hudSpinnerDetails = document.getElementById('hudSpinnerDetails');
    this.hudCamEl = document.getElementById('hudCam');
    this.hudSpeedEl = document.getElementById('hudSpeed');
    this.hudMaxSpeedEl = document.getElementById('hudMaxSpeed');
    this.hudAltEl = document.getElementById('hudAlt');
    this.hudTurboBarEl = document.getElementById('hudTurboBar');
    this.hudTurboValEl = document.getElementById('hudTurboVal');
    this.hudHullBarEl = document.getElementById('hudHullBar');
    this.hudHullValEl = document.getElementById('hudHullVal');
    this.hudLightsEl = document.getElementById('hudLights');
    this.hudBuffEl = document.getElementById('hudBuff');
    this.turboOverlayEl = document.getElementById('turboOverlay');

    // car cabin/thruster light
    this.light = new PointLight(0x00d2ed, 0.25, 6);
    this.light.decay = 1;
    this.scene.add(this.light);

    this.colorCyan = new Color(0x00e5ff);
    this.colorTurbo = new Color(0xff00ff);

    // audio

    this.soundEngine = null;
    this.enginePitch = 1;
    this.soundWind = null;
    this.soundStress = null;
    this.soundChimeUp = null;
    this.soundChimeDown = null;
    this.soundCrash = null;

    // init

    this.car = new Mesh(
      window.game.assets.getModel('spinner'),
      [window.game.assets.getMaterial('spinner_interior'), window.game.assets.getMaterial('spinner_exterior').clone()]
    );
    const windowsMat = window.game.settings.windshieldShader == 'advanced'
      ? window.game.assets.getMaterial('spinner_windows_advanced')
      : window.game.assets.getMaterial('spinner_windows_simple');
    this.car_windows = new Mesh(window.game.assets.getModel('spinner_windows'), windowsMat);
    this.spinnerModels = {
      courier: {
        body: this.car.geometry, canopy: this.car_windows.geometry, materials: this.car.material,
        windowMaterial: windowsMat, thrusters: [[-1.42, -0.36, -2.95], [0.16, -0.36, -2.95]]
      }
    };
    this.exteriorLamps = new MeshBasicMaterial({vertexColors:true, toneMapped:false});
    this.cargoFinish = new MeshPhongMaterial({color:0x9b7661, shininess:12});
    this.spinnerModels.courier.fittings = buildCourierRack();
    this.spinnerModels.courier.fittingMaterial = this.cargoFinish;
    this.exteriorFittings = new Mesh(this.spinnerModels.courier.fittings, this.cargoFinish);
    this.car.add(this.exteriorFittings);
    this.vehicle = getSpinner('courier');
    if (this.car) this.scene.add(this.car);
    if (this.car_windows) this.scene.add(this.car_windows);

    // thruster light trails (attached to rear of spinner)
    this.thrusterMat = new MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.0,
      blending: AdditiveBlending,
      depthWrite: false
    });
    const trailGeo = new CylinderGeometry(0.16, 0.01, 1, 8, 1, true);
    trailGeo.translate(0, -0.5, 0);
    trailGeo.rotateX(Math.PI / 2); // extends along -Z (behind the car)

    this.thrusterLeft = new Mesh(trailGeo, this.thrusterMat);
    this.thrusterLeft.position.set(-1.42, -0.36, -2.95);
    this.car.add(this.thrusterLeft);

    this.thrusterRight = new Mesh(trailGeo, this.thrusterMat);
    this.thrusterRight.position.set(0.16, -0.36, -2.95);
    this.car.add(this.thrusterRight);

    // Spinner front headlights: gentle soft-penumbra SpotLight + custom Fresnel volumetric haze shader ([L])
    this.headlightSpot = new SpotLight(0xffe8c8, 18, 220, Math.PI / 4.2, 0.92, 1.35);
    this.headlightSpot.position.set(-0.63, -0.22, 2.75);
    this.headlightTarget = new Object3D();
    this.headlightTarget.position.set(-0.63, -4.5, 55);
    this.car.add(this.headlightSpot);
    this.car.add(this.headlightTarget);
    this.headlightSpot.target = this.headlightTarget;

    const beamGeo = new ConeGeometry(7.2, 54, 24, 1, true);
    beamGeo.translate(0, -27, 0);
    beamGeo.rotateX(-Math.PI / 2); // apex at z=0 (uv.y=1), widens softly along +Z (uv.y=0)

    this.headlightBeamMat = new ShaderMaterial({
      uniforms: {
        uColor: { value: new Color(0x7aa0b8) },
        uIntensity: { value: 0.085 }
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
          float nearFade = smoothstep(0.0, 0.14, t);
          float farFade = pow(1.0 - t, 2.45);
          vec3 n = normalize(vNormalView);
          vec3 v = normalize(-vViewPos);
          float edge = pow(abs(dot(n, v)), 2.5);
          float camFade = smoothstep(3.0, 12.0, length(vViewPos));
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

    this.headlightBeamLeft = new Mesh(beamGeo, this.headlightBeamMat);
    this.headlightBeamLeft.position.set(-1.35, -0.34, 2.8);
    this.car.add(this.headlightBeamLeft);

    this.headlightBeamRight = new Mesh(beamGeo, this.headlightBeamMat);
    this.headlightBeamRight.position.set(0.08, -0.34, 2.8);
    this.car.add(this.headlightBeamRight);

    this.camera_fov = 50;
    this.camera_fov_to = this.camera_fov;

    this.camera = new PerspectiveCamera(this.camera_fov, window.innerWidth / window.innerHeight, 0.15, 2800);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = Math.PI;
    this.camera.position.y = this.player_height;

    this.camera_target = new Object3D();
    this.camera_target.rotation.order = 'YXZ';
    this.camera_target.rotation.y = Math.PI;

    this.body = new Object3D();
    this.body.position.x = params.x;
    this.body.position.z = params.z;
    this.body.position.y = this.player_height;

    this.noise_shake = new Perlin();
    this.noise_shake.noiseDetail(8, 0.5);

    this.car_dir = 0;
    this.car_dir_v = 0;
    this.reverseSteering = false;
    this.car_dir_to = 0;
    this.car_pitch = 0;
    this.car_pitch_v = 0;
    this.car_pitch_to = 0;

    this.velocity = new Vector3();
    this.move_max_speed = 0;
    this.move_max_speed_current = 0;
    this.autopilot = true;
    this.autoaltitude = true;

    this.height_step = Math.PI;
  }

  update(delta = 1 / 60) {
    const elapsed = Math.min(delta, 0.1);
    if (this.controller.key_pressed_i) this.hudSpinnerDetails.hidden = !this.hudSpinnerDetails.hidden;

    /*--- CAMERA MODE TOGGLE (V / C) ---*/

    if (this.controller.key_pressed_camera) {
      if (this.cameraMode === 'first') {
        this.cameraMode = 'third';
        this.orbitYaw = 0;
        this.orbitPitch = CHASE_PITCH;
        this.orbitViewYaw = this.orbitYaw;
        this.orbitViewPitch = this.orbitPitch;
        this.orbitDistance = 11.5;
      } else {
        this.cameraMode = 'first';
        this.lookYaw = 0;
        this.lookPitch = 0;
        this.car_pitch_to = this.clamp(this.car_pitch, MIN_FLIGHT_PITCH, MAX_FLIGHT_PITCH);
        this.car_pitch_v = 0;
      }
    }

    /*--- HEADLIGHTS TOGGLE (L) ---*/

    if (this.controller.key_pressed_l) {
      this.headlightsOn = !this.headlightsOn;
      if (!this.headlightsOn) {
        // Keep SpotLight visible=true with intensity=0 so Three.js NEVER recompiles city shaders!
        this.headlightSpot.intensity = 0;
        this.headlightBeamLeft.visible = false;
        this.headlightBeamRight.visible = false;
      }
      if (window.game && window.game.mapSystem) {
        window.game.mapSystem.showToast(this.headlightsOn ? '>> FAROL: LIGADO <<' : '>> FAROL: DESLIGADO <<');
      }
    }

    // Smoothly adapt headlight illumination & volumetric haze to Day/Night cycle, Rain, and Camera mode
    // IMPORTANT: Never toggle headlightSpot.visible — keep NUM_SPOT_LIGHTS constant to avoid shader recompilation hitches!
    if (this.headlightsOn) {
      const dayFactor = (window.game && window.game.weather) ? window.game.weather.dayFactor : 0;
      const rainFactor = (window.game && window.game.weather) ? window.game.weather.rainIntensity : 0;
      const nightFactor = 1.0 - dayFactor; // 1 = full night, 0 = bright day

      this.headlightSpot.intensity = nightFactor < 0.05 ? 0 : (3 + nightFactor * 19);

      const camMult = this.cameraMode === 'first' ? 0.65 : 1.0;
      const beamAlpha = (0.006 + nightFactor * (0.058 + rainFactor * 0.036)) * camMult;
      this.headlightBeamMat.uniforms.uIntensity.value = beamAlpha;
      this.headlightBeamLeft.visible = nightFactor > 0.04;
      this.headlightBeamRight.visible = nightFactor > 0.04;
    }

    /*--- HULL CRITICAL & TURBO BUFF TIMERS ---*/

    if (this.turboBuffTimer > 0) {
      this.turboBuffTimer = Math.max(0, this.turboBuffTimer - elapsed);
    }
    this.hullCritical = this.hull <= 15;
    if (this.hullCritical) {
      this.criticalSparkTimer += 0.016;
      if (this.criticalSparkTimer >= 0.45) {
        this.criticalSparkTimer = 0;
        this.spawnSparks(this.body.position, 6);
      }
    }

    /*--- TURBO (NITRO) STATE ---*/

    const hasBuff = this.turboBuffTimer > 0;
    const drainRate = hasBuff ? this.turboDrainRate * 0.8 : this.turboDrainRate;
    const rechargeRate = hasBuff ? this.turboRechargeRate * 1.4 : this.turboRechargeRate;
    const wantsTurbo = !this.hullCritical && this.controller.key_shift && (this.autopilot || this.controller.key_up || this.velocity.length() > 0.05);

    if (wantsTurbo && !this.turboCooldown && this.turbo > 0) {
      this.turboActive = true;
      this.turbo = Math.max(0, this.turbo - drainRate * elapsed);
      if (this.turbo <= 0) {
        this.turboActive = false;
        this.turboCooldown = true;
      }
    } else {
      this.turboActive = false;
      this.turbo = Math.min(this.turboMax, this.turbo + rechargeRate * elapsed);
      if (this.turboCooldown && this.turbo >= this.turboMax * 0.2) {
        this.turboCooldown = false;
      }
    }

    /*--- AUTOPILOT TOGGLE (X) ---*/

    if (this.controller.key_pressed_x) {
      if (!this.autopilot) {
        this.car_dir_to = this.car_dir;
        this.car_pitch_to = 0;
        this.velocity.y = 0;
        if (this.soundChimeUp !== null) {
          if (this.soundChimeUp.isPlaying) this.soundChimeUp.stop();
          this.soundChimeUp.play();
        }
      } else {
        this.car_dir_to = this.car_dir;
        this.car_pitch_to = 0;
        if (this.soundChimeDown !== null) {
          if (this.soundChimeDown.isPlaying) this.soundChimeDown.stop();
          this.soundChimeDown.play();
        }
      }
      this.autoaltitude = false;
      this.autopilot = !this.autopilot;
    }

    const firstPerson = this.cameraMode === 'first';
    const wasFreeLook = this.freeLook;
    this.freeLook = firstPerson && this.controller.key_free_look;
    const releasedFreeLook = firstPerson && wasFreeLook && !this.freeLook;
    const movementX = releasedFreeLook ? 0 : this.clamp(this.controller.mouse_move_x, -this.max_look_speed, this.max_look_speed);
    const movementY = releasedFreeLook ? 0 : this.clamp(this.controller.mouse_move_y, -this.max_look_speed, this.max_look_speed);
    if (firstPerson && this.autopilot && !this.freeLook && !this.controller.key_pressed_x &&
        Math.hypot(movementX, movementY) > 2) {
      this.disengageAutopilotAndHover();
    }

    /*--- UPDATE CAR STEERING & ORIENTATION ---*/

    let autopilotGpsTurnSlowdown = 1.0;
    let autopilotHasGpsTarget = false;
    let mouseTurn = 0;

    if (this.autopilot) {
      if (this.reverseSteering) {
        this.reverseSteering = false;
        this.car_dir_v = 0;
      }
      const apTarget = (window.game && window.game.mapSystem)
        ? window.game.mapSystem.getAutopilotTargetPoint(this.body.position.x, this.body.position.z)
        : null;

      if (apTarget) {
        autopilotHasGpsTarget = true;
        // 1. Exact avenue centerline heading (never turns early — routeTargetIdx only advances at <= 3.2m of intersection center)
        const desiredDir = Math.atan2(apTarget.x - this.body.position.x, apTarget.z - this.body.position.z);

        // 2. Vertical 3D BVH obstacle avoidance ONLY (bridges, tramways, overhead beams).
        // Zero lateral yaw push so asymmetric building setbacks NEVER push the car off the exact avenue centerline!
        const avoid = this.computeAutopilotAvoidance();
        this.smoothAvoidYaw = 0;
        this.smoothAvoidY += (avoid.avoidY - this.smoothAvoidY) * 0.18;
        this.smoothSpeedFactor += (avoid.speedFactor - this.smoothSpeedFactor) * 0.16;

        this.car_dir_to = desiredDir;
        this.car_pitch_to = this.clamp(this.smoothAvoidY * 0.22, -0.16, 0.16);

        // Crisp, critically-damped yaw alignment
        const angleErr = this.angle_dist(this.car_dir, this.car_dir_to);
        const targetTurnRate = this.clamp(angleErr * 0.12, -0.055, 0.055);
        this.car_dir_v += (targetTurnRate - this.car_dir_v) * 0.35;

        this.car_pitch_v += this.angle_dist(this.car_pitch, this.car_pitch_to) * 0.014;
        this.car_pitch_v *= 0.86;

        // 3. Brake smoothly straight into the center of the 90° intersection, then hover-pivot in place (0 speed!)
        const absErr = Math.abs(angleErr);
        let cornerSlow = 1.0;
        if (apTarget.cornerDist !== undefined && apTarget.cornerDist < 52) {
          cornerSlow = this.clamp(0.14 + (apTarget.cornerDist / 52) * 0.86, 0.14, 1.0);
        }
        let turnSlow = 1.0;
        if (absErr > 0.14) {
          // True zero-radius VTOL hover-pivot right at the center of the intersection until aligned!
          turnSlow = 0.0;
        } else if (absErr > 0.04) {
          turnSlow = this.clamp(1.0 - (absErr - 0.04) * 7.0, 0.25, 1.0);
        }
        autopilotGpsTurnSlowdown = Math.min(cornerSlow, turnSlow, this.smoothSpeedFactor);

        // 4. Maintain safe canyon altitude + smooth vertical dodge over/under bridges & beams
        if (Math.abs(this.smoothAvoidY) > 0.03) {
          this.avoidAltOffset = this.clamp(this.avoidAltOffset + this.smoothAvoidY * 1.4, -38, 22);
        } else {
          this.avoidAltOffset *= 0.99;
        }
        const baseCruiseY = Math.min(58, this.maxAltitude - 17);
        const targetCruiseY = this.clamp(baseCruiseY + this.avoidAltOffset, this.minAltitude + 8, this.maxAltitude - 5);
        this.body.position.y += (targetCruiseY - this.body.position.y) * 0.05;
      } else {
        // Free-cruise autopilot when no mission or custom pin is active
        if (this.autoaltitude) {
          this.height_step += 0.001;
          this.body.position.y = (((Math.cos(this.height_step)) + 1) * 150) + 115;
        }

        this.car_dir_v += this.angle_dist(this.car_dir, this.car_dir_to) * 0.001;
        this.car_pitch_v += this.angle_dist(this.car_pitch, this.car_pitch_to) * 0.004;
        this.car_dir_v *= 0.965;
        this.car_pitch_v *= 0.965;
      }

      this.car_dir += this.car_dir_v;
      this.car_pitch += this.car_pitch_v;

    } else {
      // Invert steering only while reverse thrust is requested and braking is done.
      // Drop the previous turn rate when the steering direction changes.
      const forwardSpeed = this.velocity.x * Math.sin(this.car_dir) + this.velocity.z * Math.cos(this.car_dir);
      const wantsReverse = this.controller.key_down && !this.controller.key_up && !this.turboActive;
      const reverseSteering = wantsReverse && forwardSpeed <= 0.01;
      if (reverseSteering !== this.reverseSteering) {
        this.reverseSteering = reverseSteering;
        this.car_dir_v = 0;
      }
      const turnAccel = reverseSteering ? -this.manual_turn_accel : this.manual_turn_accel;
      if (this.controller.key_left) this.car_dir_v += turnAccel;
      if (this.controller.key_right) this.car_dir_v -= turnAccel;
      this.car_dir_v *= this.manual_turn_damping;
      this.car_dir_v = this.clamp(this.car_dir_v, -this.manual_turn_max_v, this.manual_turn_max_v);
      if (Math.abs(this.car_dir_v) < 0.00005) this.car_dir_v = 0;

      if (firstPerson) {
        if (!this.freeLook) {
          mouseTurn = -movementX * this.mouse_sensitivity;
          this.car_pitch_to = this.clamp(this.car_pitch_to - movementY * this.mouse_sensitivity,
            MIN_FLIGHT_PITCH, MAX_FLIGHT_PITCH);
        }
        this.car_pitch += (this.car_pitch_to - this.car_pitch) * (1 - Math.exp(-18 * elapsed));
      } else {
        if (this.controller.key_space) this.car_pitch_to = 0.12;
        else if (this.controller.key_ctrl) this.car_pitch_to = -0.12;
        else this.car_pitch_to = 0;

        this.car_pitch_v += this.angle_dist(this.car_pitch, this.car_pitch_to) * 0.012;
        this.car_pitch_v *= 0.88;
        this.car_pitch += this.car_pitch_v;
      }
      this.car_dir += this.car_dir_v + mouseTurn;

    }

    /*--- UPDATE CAR POSITION & VELOCITY ---*/

    // store safe position before moving (used for bouncing collision)
    this.prevPosition.copy(this.body.position);

    if (this.autopilot) {
      let accel = this.turboActive ? this.move_accel * 3.0 : this.move_accel;

      this.move_max_speed = this.walk_speed * autopilotGpsTurnSlowdown;
      if (this.turboActive) this.move_max_speed = this.run_speed * 1.65 * autopilotGpsTurnSlowdown;
      else if (this.controller.key_up) this.move_max_speed = this.run_speed * autopilotGpsTurnSlowdown;
      else if (this.controller.key_down) this.move_max_speed = this.brake_speed;
      this.move_max_speed *= (1 + (-this.car_pitch / Math.PI) * 2);

      if (autopilotHasGpsTarget) {
        // Zero lateral skid on GPS autopilot; instant stop when hover-pivoting 90° at intersection center!
        const currentSpeed = Math.hypot(this.velocity.x, this.velocity.z);
        const easeRate = this.move_max_speed < currentSpeed ? 0.35 : 0.10;
        const nextSpeed = this.move_max_speed <= 0.005
          ? 0
          : currentSpeed + (this.move_max_speed - currentSpeed) * easeRate;
        this.velocity.x = Math.sin(this.car_dir) * nextSpeed;
        this.velocity.z = Math.cos(this.car_dir) * nextSpeed;
        this.velocity.y = 0;
        this.move_max_speed_current = this.move_max_speed;
      } else {
        this.velocity.z -= Math.cos(-this.car_dir + Math.PI) * Math.cos(this.car_pitch) * accel;
        this.velocity.x += Math.sin(-this.car_dir + Math.PI) * Math.cos(this.car_pitch) * accel;
        this.velocity.y += Math.sin(this.car_pitch) * accel;

        if (this.move_max_speed_current < this.move_max_speed) this.move_max_speed_current = this.move_max_speed;
        if (this.move_max_speed_current >= this.move_max_speed) this.move_max_speed_current -= this.move_accel * 2;

        this.velocity.clampLength(0, this.move_max_speed_current);
      }
    } else {
      const forwardX = Math.sin(this.car_dir);
      const forwardZ = Math.cos(this.car_dir);
      const hullSpeedMult = this.hullCritical ? 0.75 : 1.0;
      const activeMaxSpeed = (this.turboActive
        ? Math.min(this.manual_max_speed * this.turboMultiplier, this.turboMaxSpeedCap)
        : this.manual_max_speed) * hullSpeedMult;
      const accel = this.turboActive ? this.manual_accel * 2.4 : this.manual_accel;

      if (this.controller.key_up || this.turboActive) {
        this.velocity.x += forwardX * accel;
        this.velocity.z += forwardZ * accel;

        // gentle lateral grip toward heading for crisp turning
        const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
        if (horizSpeed > 0.01) {
          this.velocity.x += (forwardX * horizSpeed - this.velocity.x) * 0.15;
          this.velocity.z += (forwardZ * horizSpeed - this.velocity.z) * 0.15;
        }
      } else if (this.controller.key_down) {
        this.velocity.x -= forwardX * accel;
        this.velocity.z -= forwardZ * accel;

        // Guide the tail along the turn once S has finished braking.
        const reverseSpeed = -(this.velocity.x * forwardX + this.velocity.z * forwardZ);
        if (reverseSpeed > 0.01) {
          this.velocity.x += (-forwardX * reverseSpeed - this.velocity.x) * 0.15;
          this.velocity.z += (-forwardZ * reverseSpeed - this.velocity.z) * 0.15;
        }
      } else {
        // hover in place when W/S released
        this.velocity.x *= this.manual_drag;
        this.velocity.z *= this.manual_drag;
        if (Math.hypot(this.velocity.x, this.velocity.z) < 0.002) {
          this.velocity.x = 0;
          this.velocity.z = 0;
        }
      }

      // lock horizontal speed to activeMaxSpeed (or reverse cap)
      const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      const forwardDot = this.velocity.x * forwardX + this.velocity.z * forwardZ;
      const maxSpeed = (this.controller.key_down && forwardDot < 0 && !this.turboActive)
        ? Math.min(activeMaxSpeed * 0.5, 1.0)
        : activeMaxSpeed;
      const maxHoriz = firstPerson ? maxSpeed * Math.cos(this.car_pitch) : maxSpeed;

      if (horizSpeed > maxHoriz && horizSpeed > 0) {
        const scale = maxHoriz / horizSpeed;
        this.velocity.x *= scale;
        this.velocity.z *= scale;
      }

      const keyboardLift = this.controller.key_space || this.controller.key_ctrl;
      if (keyboardLift) {
        this.velocity.y += this.controller.key_space ? this.manual_vertical_accel : -this.manual_vertical_accel;
      } else if (firstPerson && (this.controller.key_up || this.controller.key_down || this.turboActive)) {
        const alongHeading = this.velocity.x * forwardX + this.velocity.z * forwardZ;
        const climb = alongHeading * Math.tan(this.car_pitch);
        this.velocity.y += (climb - this.velocity.y) * 0.18;
      } else {
        this.velocity.y *= this.manual_drag;
        if (Math.abs(this.velocity.y) < 0.002) this.velocity.y = 0;
      }
      if (!firstPerson || keyboardLift) {
        this.velocity.y = this.clamp(this.velocity.y, -this.manual_vertical_max_speed, this.manual_vertical_max_speed);
      }
    }

    // apply movement
    this.body.position.x += this.velocity.x;
    this.body.position.z += this.velocity.z;
    this.body.position.y += this.velocity.y;

    // Enforce 6km x 6km finite city airspace perimeter
    const cityLimit = CITY_HALF_SIZE - 24;
    let hitPerimeter = false;
    if (this.body.position.x > cityLimit) {
      this.body.position.x = cityLimit;
      if (this.velocity.x > 0) this.velocity.x = -this.velocity.x * 0.35;
      hitPerimeter = true;
    } else if (this.body.position.x < -cityLimit) {
      this.body.position.x = -cityLimit;
      if (this.velocity.x < 0) this.velocity.x = -this.velocity.x * 0.35;
      hitPerimeter = true;
    }
    if (this.body.position.z > cityLimit) {
      this.body.position.z = cityLimit;
      if (this.velocity.z > 0) this.velocity.z = -this.velocity.z * 0.35;
      hitPerimeter = true;
    } else if (this.body.position.z < -cityLimit) {
      this.body.position.z = -cityLimit;
      if (this.velocity.z < 0) this.velocity.z = -this.velocity.z * 0.35;
      hitPerimeter = true;
    }
    if (hitPerimeter) {
      const now = performance.now();
      if (now - this.lastPerimeterToastTime > 3000 && window.game && window.game.mapSystem) {
        this.lastPerimeterToastTime = now;
        window.game.mapSystem.showToast('>> LIMITE DO ESPAÇO AÉREO DE SYNTHCITY (6KM) <<');
      }
    }

    // min / max altitude (respects dynamic airspace ceiling during courier contracts)
    if (this.body.position.y < this.minAltitude) {
      this.body.position.y = this.minAltitude;
      if (this.velocity.y < 0) this.velocity.y = 0;
    }
    if (this.body.position.y > this.maxAltitude) {
      if (this.body.position.y > this.maxAltitude + 2) {
        // smooth descent if airspace ceiling engages while player is high
        this.body.position.y -= Math.min(1.5, (this.body.position.y - this.maxAltitude) * 0.08);
      } else {
        this.body.position.y = this.maxAltitude;
      }
      if (this.velocity.y > 0) this.velocity.y = 0;
    }

    /*--- BOUNCING COLLISION (NO DAMAGE / NO RESET) ---*/

    if (window.game.collider.intersectsSphere(this.body.position, 1.5)) {
      this.handleBounceCollision();
    }

    // decay impact shake & update 3D collision sparks
    if (this.bounceShake > 0) {
      this.bounceShake = Math.max(0, this.bounceShake - 0.07);
    }
    this.updateSparks();

    /*--- UPDATE CAR MESH, SHAKE & THRUSTER TRAILS ---*/

    this.car.rotation.set(0, this.car_dir, 0);
    const keyboardBank = this.car_dir_v * (this.reverseSteering ? 20 : -20);
    if (firstPerson) {
      // Bank around the pitched nose so roll does not move the sightline.
      this.car.rotateOnAxis(left, this.car_pitch);
      this.car.rotateOnAxis(forward, this.clamp(keyboardBank - mouseTurn * 6, -0.8, 0.8));
    } else {
      this.car.rotateOnAxis(forward, keyboardBank);
      this.car.rotateOnAxis(left, this.car_pitch);
    }
    this.car.position.copy(this.body.position);
    if (!firstPerson && !this.autopilot && this.velocity.length() > 0.2) {
      this.car_pitch += (this.noise_shake.noise(this.body.position.x * 0.01, this.body.position.z * 0.01) - 0.5) * 0.0012;
    }

    const noise = (this.noise_shake.noise(this.body.position.x * 0.0005, this.body.position.z * 0.0005) - 0.5);
    const speed_noise = (this.noise_shake.noise(this.body.position.x * 0.005, this.body.position.z * 0.005) - 0.5);
    const speed_noise2 = (this.noise_shake.noise(-this.body.position.x * 0.005, -this.body.position.z * 0.005) - 0.5);
    const speed_factor = this.clamp(this.velocity.length() - this.walk_speed, 0, 2);
    const impactJitter = this.bounceShake * 0.5;

    this.car.position.x += noise * 0.15 + speed_noise * speed_factor * 0.1 + (Math.random() - 0.5) * impactJitter;
    this.car.position.z += noise * 0.15 + speed_noise2 * speed_factor * 0.1 + (Math.random() - 0.5) * impactJitter;
    this.car.position.y += noise * 0.25 + speed_noise * speed_factor * 0.1 + (Math.random() - 0.5) * impactJitter;

    const insideNewCockpit = this.cameraMode === 'first' && this.cockpit.active !== null;
    this.car.layers.set(insideNewCockpit ? 1 : 0);
    this.car_windows.visible = !insideNewCockpit;
    this.exteriorFittings.visible = this.cameraMode !== 'first';
    this.cockpit.root.visible = insideNewCockpit;
    if (insideNewCockpit) this.cockpit.update(this, elapsed);

    // windows
    if (this.car_windows) {
      this.car_windows.position.copy(this.car.position);
      this.car_windows.rotation.copy(this.car.rotation);
    }

    // thruster trails & light
    const speedLen = this.velocity.length();
    const trailLen = this.turboActive
      ? 6.5 + speedLen * 2.2 + Math.random() * 1.5
      : Math.max(0.01, speedLen * 1.4);
    const trailOpacity = this.turboActive
      ? 0.85
      : this.clamp((speedLen - 0.15) * 0.35, 0, 0.45);

    this.thrusterMat.opacity = trailOpacity;
    this.thrusterMat.color.copy(this.turboActive ? this.colorTurbo : this.colorCyan);
    const trailScaleXY = this.turboActive ? 1.45 : 0.9;
    this.thrusterLeft.scale.set(trailScaleXY, trailScaleXY, trailLen);
    this.thrusterRight.scale.set(trailScaleXY, trailScaleXY, trailLen);

    this.light.position.copy(this.car.position);
    this.light.color.copy(this.turboActive ? this.colorTurbo : this.colorCyan);
    this.light.intensity = this.turboActive ? 1.4 : 0.25;

    /*--- UPDATE CAMERA ---*/

    // zoom + dynamic turbo FOV
    let mouse_wheel_delta = this.controller.get_mouse_wheel();
    if (mouse_wheel_delta !== 0) {
      this.camera_fov_to += mouse_wheel_delta * 0.05;
      this.camera_fov_to = this.clamp(this.camera_fov_to, 30, 75);
    }
    const baseFov = this.cameraMode === 'third' ? Math.max(this.camera_fov_to, 60)
      : insideNewCockpit ? Math.max(43, this.camera_fov_to) : this.camera_fov_to;
    const targetFov = baseFov + (this.turboActive ? this.turboFovBoost : 0);
    this.camera.fov += (targetFov - this.camera.fov) * 0.12;
    this.camera.updateProjectionMatrix();

    if (this.cameraMode === 'first') {
      if (this.freeLook) {
        const yaw = this.lookYaw - movementX * this.mouse_sensitivity;
        this.lookYaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
        const minimumPitch = insideNewCockpit ? MIN_FLIGHT_PITCH : -Math.PI / 2 + 0.1;
        const maximumPitch = insideNewCockpit ? MAX_FLIGHT_PITCH : Math.PI / 2 - 0.1;
        this.lookPitch = this.clamp(this.lookPitch - movementY * this.mouse_sensitivity,
          minimumPitch - this.car_pitch, maximumPitch - this.car_pitch);
      } else {
        this.lookYaw = 0;
        this.lookPitch = 0;
      }

      this.camera.position.copy(this.body.position);
      if (insideNewCockpit) {
        this.cockpitOffset.copy(this.cockpit.eye).applyAxisAngle(left, this.car_pitch).applyAxisAngle(up, this.car_dir);
        this.camera.position.add(this.cockpitOffset);
      }
      if (this.bounceShake > 0) {
        this.camera.position.x += (Math.random() - 0.5) * this.bounceShake * 0.4;
        this.camera.position.y += (Math.random() - 0.5) * this.bounceShake * 0.4;
      }

      this.camera_target.rotation.set(this.car_pitch + this.lookPitch, this.car_dir + Math.PI + this.lookYaw, 0);
      if (this.freeLook) {
        this.camera.quaternion.slerp(this.camera_target.quaternion, this.look_smooth);
      } else {
        this.camera.quaternion.copy(this.camera_target.quaternion);
      }
    } else {
      // Smooth the orbit in spinner coordinates so forward motion cannot drag the
      // camera behind the vehicle while the player is trying to look aft.
      const yaw = this.orbitYaw - movementX * 0.0045;
      this.orbitYaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      this.orbitPitch = this.clamp(this.orbitPitch + movementY * this.mouse_sensitivity * 1.2, -0.22, 0.65);

      const blend = 1 - Math.exp(-16 * elapsed);
      const yawDelta = this.orbitYaw - this.orbitViewYaw;
      const smoothedYaw = this.orbitViewYaw + Math.atan2(Math.sin(yawDelta), Math.cos(yawDelta)) * blend;
      this.orbitViewYaw = Math.atan2(Math.sin(smoothedYaw), Math.cos(smoothedYaw));
      this.orbitViewPitch += (this.orbitPitch - this.orbitViewPitch) * blend;
      this.orbitDistance += ((this.turboActive ? 13.9 : 11.5) - this.orbitDistance) * blend;

      const camAngle = this.car_dir + this.orbitViewYaw;
      const horizDist = this.orbitDistance * Math.cos(this.orbitViewPitch);
      const chaseHeight = 2.8 + Math.sin(this.orbitViewPitch) * this.orbitDistance;
      this.camera.position.set(
        this.body.position.x - Math.sin(camAngle) * horizDist,
        this.body.position.y + chaseHeight,
        this.body.position.z - Math.cos(camAngle) * horizDist
      );
      if (this.bounceShake > 0) {
        this.camera.position.x += (Math.random() - 0.5) * this.bounceShake * 0.5;
        this.camera.position.y += (Math.random() - 0.5) * this.bounceShake * 0.5;
      }

      this.lookTarget.copy(this.body.position);
      this.lookTarget.y += 0.9;
      this.camera.lookAt(this.lookTarget);
    }

    /*--- UPDATE AUDIO ---*/

    const sfxGain = (window.game && typeof window.game.getSfxGain === 'function')
      ? window.game.getSfxGain()
      : 1;

    if (this.soundEngine) {
      const throttle = Math.min(1, speedLen / this.manual_max_speed);
      const targetPitch = this.enginePitch * (this.turboActive ? 1.24 : 1 + throttle * 0.12);
      if (Math.abs(targetPitch - this.soundEngine.playbackRate) > 0.009) this.soundEngine.setPlaybackRate(targetPitch);
    }
    if (this.soundWind) {
      const windVol = (this.turboActive
        ? 1.0
        : this.clamp(speedLen - this.walk_speed * 0.7, 0, 0.85)) * sfxGain;
      this.soundWind.setVolume(windVol);
      if (this.soundWind.buffer && typeof this.soundWind.setPlaybackRate === 'function') {
        const targetRate = this.turboActive ? 1.38 : 1.0 + this.clamp(speedLen * 0.08, 0, 0.2);
        this.soundWind.setPlaybackRate(targetRate);
      }
    }
    if (this.soundStress) {
      const turnStress = Math.max(Math.abs(this.car_dir_v), Math.abs(this.car_pitch_v)) * 40;
      const turboStress = this.turboActive ? 0.55 : 0;
      this.soundStress.setVolume(this.clamp(Math.max(turnStress, turboStress), 0, 1) * sfxGain);
    }

    /*--- UPDATE HUD ---*/

    if (this.hudModeEl) {
      this.hudModeEl.textContent = this.autopilot ? 'AUTOPILOT' : 'MANUAL';
      this.hudModeEl.className = this.autopilot ? 'c1' : 'c2';
    }
    if (this.hudCamEl) {
      this.hudCamEl.textContent = this.cameraMode === 'first' ? '1ST PERSON' : '3RD PERSON';
    }
    if (this.hudSpeedEl) {
      this.hudSpeedEl.textContent = Math.round(speedLen * 100);
    }
    if (this.hudAltEl) {
      this.hudAltEl.textContent = Math.round(this.body.position.y);
    }
    if (this.hudTurboBarEl) {
      this.hudTurboBarEl.style.width = Math.round(this.turbo / this.turboMax * 100) + '%';
      this.hudTurboBarEl.classList.toggle('active', this.turboActive);
      this.hudTurboBarEl.classList.toggle('cooldown', this.turboCooldown);
    }
    if (this.hudTurboValEl) {
      this.hudTurboValEl.textContent = this.hullCritical ? 'LOCKED' : (Math.round(this.turbo / this.turboMax * 100) + '%');
    }
    if (this.hudHullBarEl) {
      const hullPct = Math.round(this.hull);
      this.hudHullBarEl.style.width = hullPct + '%';
      this.hudHullBarEl.classList.toggle('warn', hullPct <= 45 && hullPct > 15);
      this.hudHullBarEl.classList.toggle('critical', hullPct <= 15);
    }
    if (this.hudHullValEl) {
      const hullPct = Math.round(this.hull);
      this.hudHullValEl.textContent = this.hullCritical ? (hullPct + '% CRIT') : (hullPct + '%');
      this.hudHullValEl.className = hullPct <= 15 ? 'c-crit' : (hullPct <= 45 ? 'c3' : 'c1');
    }
    if (this.hudLightsEl) {
      this.hudLightsEl.textContent = this.headlightsOn ? 'ON' : 'OFF';
      this.hudLightsEl.className = this.headlightsOn ? 'c1' : 'c4';
    }
    if (this.hudBuffEl) {
      if (this.turboBuffTimer > 0) {
        const mins = Math.floor(this.turboBuffTimer / 60);
        const secs = Math.floor(this.turboBuffTimer % 60);
        this.hudBuffEl.style.display = 'inline';
        this.hudBuffEl.textContent = `⚡ OVERCLOCK ${mins}:${secs < 10 ? '0' : ''}${secs}`;
      } else {
        this.hudBuffEl.style.display = 'none';
      }
    }
    if (this.turboOverlayEl) {
      this.turboOverlayEl.classList.toggle('active', this.turboActive);
    }

  }

  getNoseDirection(out) {
    const horizontal = Math.cos(this.car_pitch);
    return out.set(Math.sin(this.car_dir) * horizontal, Math.sin(this.car_pitch),
      Math.cos(this.car_dir) * horizontal);
  }

  // Cleanly disengage autopilot and smoothly brake to a hover stop in Manual mode
  disengageAutopilotAndHover() {
    if (!this.autopilot) return;
    this.autopilot = false;
    this.autoaltitude = false;
    this.car_dir_to = this.car_dir;
    if (this.cameraMode === 'first') {
      this.car_pitch_to = this.clamp(this.car_pitch, MIN_FLIGHT_PITCH, MAX_FLIGHT_PITCH);
      this.car_pitch_v = 0;
    } else {
      this.car_pitch_to = 0;
    }
    this.car_dir_v = 0;
    this.avoidAltOffset = 0;
    this.smoothAvoidYaw = 0;
    this.smoothAvoidY = 0;
    this.smoothSpeedFactor = 1.0;
    this.avoidFrameToggle = 0;
    this.cachedAvoidResult = { avoidYaw: 0, avoidY: 0, speedFactor: 1.0 };
    this.velocity.multiplyScalar(0.22);
    if (this.soundChimeDown !== null) {
      if (this.soundChimeDown.isPlaying) this.soundChimeDown.stop();
      this.soundChimeDown.play();
    }
  }

  // Throttled vertical BVH raycasts (every 2 frames, zero lateral rays) to dodge bridges/tramways cleanly
  computeAutopilotAvoidance() {
    this.avoidFrameToggle = (this.avoidFrameToggle + 1) & 1;
    if (this.avoidFrameToggle !== 0) {
      return this.cachedAvoidResult;
    }

    const result = this.cachedAvoidResult;
    result.avoidYaw = 0;
    result.avoidY = 0;
    result.speedFactor = 1.0;

    if (!window.game || !window.game.collider || !window.game.collider.enabled) return result;

    const collider = window.game.collider;
    const origin = this.body.position;
    const dir = this.car_dir;

    const probe = (pitchOffset, maxDist, yOff = 0) => {
      const cosP = Math.cos(pitchOffset);
      this.avoidOrigin.set(origin.x, origin.y + yOff, origin.z);
      this.avoidRayDir.set(Math.sin(dir) * cosP, Math.sin(pitchOffset), Math.cos(dir) * cosP).normalize();
      const hit = collider.raycastFirst(this.avoidOrigin, this.avoidRayDir, maxDist);
      return hit?.distance ?? maxDist;
    };

    // Check forward at 3 heights (-1.6m, 0m, +1.6m) so thin bridges/beams cannot slip past the hull
    const cMid = probe(0, 74, 0);
    const cTop = probe(0, 70, 1.6);
    const cBot = probe(0, 70, -1.6);
    const centerDist = Math.min(cMid, cTop, cBot);

    // Bridge / overhead beam / frontal obstacle detection
    if (centerDist < 68) {
      const upDist = probe(0.32, 74, 1.0);
      const downDist = probe(-0.32, 74, -1.0);

      const canGoUp = origin.y < this.maxAltitude - 8;
      const canGoDown = origin.y > this.minAltitude + 10;

      if (canGoUp && (!canGoDown || upDist >= downDist)) {
        result.avoidY = 0.95;
      } else if (canGoDown) {
        result.avoidY = -0.95;
      }

      if (centerDist < 42) {
        result.speedFactor = this.clamp(centerDist / 42, 0.22, 1.0);
      }
    }

    return result;
  }

  handleBounceCollision() {
    const moveVec = new Vector3().subVectors(this.body.position, this.prevPosition);
    const moveLen = moveVec.length();

    // revert to last safe position
    this.body.position.copy(this.prevPosition);

    let normal = null;
    if (moveLen > 0.0001) {
      const rayDir = moveVec.clone().normalize();
      const hit = window.game.collider.raycastFirst(this.prevPosition, rayDir);
      if (hit?.face) {
        normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
      }
    }

    if (normal) {
      this.velocity.reflect(normal).multiplyScalar(0.6);
      // guarantee a clean push-off so the car never gets stuck on a surface
      if (this.velocity.dot(normal) < 0.4) {
        this.velocity.addScaledVector(normal, 0.45);
      }
      this.body.position.addScaledVector(normal, 1.2);
    } else {
      // fallback push-back opposite to velocity
      const fallbackDir = moveLen > 0.0001
        ? moveVec.clone().normalize().negate()
        : new Vector3(-Math.sin(this.car_dir), 0, -Math.cos(this.car_dir));
      this.velocity.copy(fallbackDir).multiplyScalar(Math.max(this.velocity.length() * 0.6, 0.45));
      this.body.position.addScaledVector(fallbackDir, 1.2);
    }

    this.bounceShake = 1.0;

    // Hull integrity damage + 3D sparks (no game over; cooldown avoids scraping drain)
    const now = performance.now();
    if (now - this.lastDamageTime > 450) {
      this.lastDamageTime = now;
      const dmg = Math.round(this.clamp(5 + moveLen * 8, 5, 18));
      this.applyHullDamage(dmg * this.impactDamageMultiplier * this.vehicle.impact);
      this.spawnSparks(this.body.position, 24);
    }

    // play soft impact sound with cooldown to prevent audio spam
    if (this.soundCrash && (now - this.lastBounceTime > 350)) {
      this.lastBounceTime = now;
      if (this.soundCrash.isPlaying) this.soundCrash.stop();
      const sfxGain = (window.game && typeof window.game.getSfxGain === 'function')
        ? window.game.getSfxGain()
        : 1;
      this.soundCrash.setVolume(0.55 * sfxGain);
      this.soundCrash.play();
    }
  }

  spawnSparks(origin, count = 20) {
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= 60) this.sparks.shift();
      this.sparks.push({
        x: origin.x + (Math.random() - 0.5) * 2.2,
        y: origin.y + (Math.random() - 0.5) * 1.4,
        z: origin.z + (Math.random() - 0.5) * 2.2,
        vx: (Math.random() - 0.5) * 0.9,
        vy: (Math.random() - 0.2) * 0.7,
        vz: (Math.random() - 0.5) * 0.9,
        life: 0.45 + Math.random() * 0.35
      });
    }
  }

  updateSparks() {
    if (this.sparks.length === 0) {
      this.sparkPoints.visible = false;
      return;
    }
    this.sparkPoints.visible = true;
    const posArr = this.sparkPositions;
    let writeIdx = 0;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= 0.016;
      if (s.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.vy -= 0.025;
      s.x += s.vx;
      s.y += s.vy;
      s.z += s.vz;
      posArr[writeIdx * 3] = s.x;
      posArr[writeIdx * 3 + 1] = s.y;
      posArr[writeIdx * 3 + 2] = s.z;
      writeIdx++;
    }
    // Hide unused slots far away
    for (let i = writeIdx; i < 60; i++) {
      posArr[i * 3] = 0;
      posArr[i * 3 + 1] = -9999;
      posArr[i * 3 + 2] = 0;
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
  }

  applyHullDamage(amount) {
    this.hull = Math.max(0, this.hull - amount);
    if (this.hull <= 15 && !this.hullCriticalNotified) {
      this.hullCriticalNotified = true;
      window.game?.mapSystem?.showToast('>> CASCO CRÍTICO! TURBO BLOQUEADO — PROCURE UM SKY-DOCK <<');
      window.game?.cityReactivity?.onHullCritical();
    }
  }

  applyCombatDamage(amount) {
    this.applyHullDamage(amount);
    this.bounceShake = Math.max(this.bounceShake, 0.44);
    this.spawnSparks(this.body.position, 12);
  }

  repairHull(amount = 100) {
    this.hull = Math.min(this.hullMax, this.hull + amount);
    if (this.hull > 15) {
      this.hullCritical = false;
      this.hullCriticalNotified = false;
    }
  }

  getSpinnerModel(id) {
    const key = getSpinner(id).id;
    if (!this.spinnerModels[key]) {
      const variant = buildSpinnerModel(key);
      this.spinnerModels[key] = {
        ...variant,
        fittings: variant.lamps, fittingMaterial: this.exteriorLamps,
        materials: [
          new MeshPhongMaterial({ color: variant.trim, shininess: 26 }),
          new MeshPhongMaterial({ color: 0xffffff, shininess: 25 })
        ],
        windowMaterial: new MeshPhongMaterial({ color: 0x294664, shininess: 80, transparent: true, opacity: 0.72 })
      };
    }
    return this.spinnerModels[key];
  }

  applySpinnerBuild(progress) {
    this.vehicle = getSpinner(progress.data.activeSpinner);
    this.cockpit.select(this.vehicle.id);
    const model = this.getSpinnerModel(this.vehicle.id);
    this.car.geometry = model.body;
    this.car.material = model.materials;
    this.exteriorFittings.geometry = model.fittings;
    this.exteriorFittings.material = model.fittingMaterial;
    this.car_windows.geometry = model.canopy;
    this.car_windows.material = model.windowMaterial;
    this.thrusterLeft.position.fromArray(model.thrusters[0]);
    this.thrusterRight.position.fromArray(model.thrusters[1]);
    this.manual_max_speed = this.vehicle.cruise;
    this.manual_accel = this.vehicle.acceleration;
    this.manual_turn_accel = this.vehicle.steering;
    this.manual_drag = this.vehicle.drag;
    this.turboMultiplier = this.vehicle.boost / this.vehicle.cruise;
    this.walk_speed = this.vehicle.autoCruise;
    this.run_speed = this.vehicle.autoRun;
    this.move_accel = this.vehicle.autoAcceleration;
    this.applyPartUpgrades(progress);
    const build = progress.spinnerBuild();
    this.applySpinnerCosmetics(build.equipped, build.colors);
  }

  applySpinnerCosmetics(equipped, colors) {
    const { neon, skin, engine } = getSpinnerLoadout(equipped, colors);
    this.colorCyan.setHex(neon.cruise);
    this.colorTurbo.setHex(neon.boost);
    this.car.material[1].color.setHex(skin.paint);
    this.car.material[1].shininess = skin.gloss;
    this.enginePitch = engine.pitch;
    this.soundEngine?.setPlaybackRate(this.enginePitch);
  }

  applyPartUpgrades(progress) {
    const [capacity, recharge, armor] = PARTS_FACTORY.upgrades;
    const chargeRatio = this.turbo / this.turboMax;
    const turbo = getSpinnerTurbo(this.vehicle, progress, capacity, recharge);
    this.turboMax = turbo.capacity;
    this.turboRechargeRate = turbo.recharge;
    this.impactDamageMultiplier = progress.hasEquipment(progress.partKey(armor.id)) ? armor.multiplier : 1;
    const topCruise = Math.round(this.vehicle.cruise * 100);
    const topBoost = Math.round(this.vehicle.boost * 100);
    const seconds = (this.turboMax / this.turboDrainRate).toFixed(1).replace('.', ',');
    this.hudSpinnerEl.textContent = this.vehicle.name.toUpperCase();
    this.hudSpinnerDetails.textContent = `CRUZEIRO ${topCruise} · TURBO ${topBoost} · CARGA ${seconds}S`;
    this.turbo = this.turboMax * chargeRatio;
  }

  refillTurbo() {
    this.turbo = this.turboMax;
    this.turboCooldown = false;
  }

  applyTurboBuff(seconds = 180) {
    this.turboBuffTimer = Math.max(this.turboBuffTimer, seconds);
  }

  // window resize callback
  onWindowResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
  }

  /*----- UTILS -----*/

  angle_dist(a, b) {
    var posDist, negDist;
    a = this.fix_angle(a);
    b = this.fix_angle(b);
    if (b > a) {
      posDist = b - a;
      negDist = a + ((Math.PI * 2) - b);
    } else {
      posDist = b + ((Math.PI * 2) - a);
      negDist = a - b;
    }
    if (posDist < negDist) {
      return posDist;
    } else {
      return -negDist;
    }
  }

  fix_angle(a) {
    return a - (Math.PI * 2) * Math.floor(a / (Math.PI * 2));
  }

  clamp(num, min, max) {
    return Math.min(Math.max(num, min), max);
  }

}

export { PlayerCar };
