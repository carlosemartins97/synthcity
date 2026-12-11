import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DuelAudio } from './DuelAudio.js';
import { DuelImpactEffects } from './DuelImpactEffects.js';
import { DuelPursuit } from './DuelPursuit.js';

const ARENA_LABEL = 'DUELO EXPERIMENTAL · VIOLET';
const ARENA_COLOR = 0xffaf67;
const COCKPIT_ALIGNMENT = Math.cos(6 * Math.PI / 180);
const CHASE_ALIGNMENT = 0.922;
const ENEMY_RANGE = 105;
const ENEMY_HULL = 100;
const DRONE_COUNT = 2;
const PULSE_DAMAGE = 25;
const HIT_FEEDBACK_TIME = 0.5;
const ESCAPE_START_RANGE = 200;
const ESCAPE_KEEP_RANGE = 160;
const ESCAPE_TIME = 4;
const ESCAPE_DECAY_RATE = 2;
const WINDUP = 1.4;
const ATTACK_GAP = 1;
const UP = new Vector3(0, 1, 0);
const SPAWN_ANGLES = [0, 0.65, -0.65, 1.3, -1.3, Math.PI];

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function directionLabel(relative, heading) {
  const bearing = Math.atan2(relative.x, relative.z) - heading;
  const side = Math.sin(bearing);
  if (Math.cos(bearing) < -0.55) return 'ATRÁS';
  if (Math.abs(side) < 0.32) return 'À FRENTE';
  return side > 0 ? 'À ESQUERDA' : 'À DIREITA';
}

function makeInterceptor() {
  const group = new Group();
  const box = new BoxGeometry(1, 1, 1);
  const armor = new MeshBasicMaterial({ color: 0x596170 });
  const dark = new MeshBasicMaterial({ color: 0x242d40 });
  const lamp = new MeshBasicMaterial({ color: 0xffad62, toneMapped: false });
  const batches = new Map([[armor, []], [dark, []], [lamp, []]]);

  function add(material, x, y, z, width, height, length, yaw = 0) {
    batches.get(material).push(box.clone().scale(width, height, length).rotateY(yaw).translate(x, y, z));
  }

  add(armor, 0, 0, 0, 2.25, 0.78, 5.5);
  add(dark, 0, 0.54, 0.42, 1.52, 0.58, 2.68);
  add(armor, 0, -0.11, 2.85, 1.2, 0.48, 1.25);
  add(lamp, 0, 0.01, 3.48, 0.92, 0.12, 0.12);
  for (const side of [-1, 1]) {
    add(dark, side * 1.72, -0.1, 0, 1.08, 0.77, 4.08, side * -0.23);
    add(armor, side * 2.12, 0.04, -1.4, 0.78, 0.55, 2);
    add(lamp, side * 2.22, 0.05, -2.41, 0.48, 0.23, 0.17);
  }
  for (const [material, parts] of batches) {
    group.add(new Mesh(mergeGeometries(parts), material));
    parts.forEach(part => part.dispose());
  }
  box.dispose();
  group.visible = false;
  return group;
}

export class SpinnerDuel {
  constructor(game) {
    this.game = game;
    this.player = game.player;
    this.map = game.mapSystem;
    this.pursuit = new DuelPursuit(this.map, game.collider);
    this.arena = this.map.intersectionToWorld(12, -1);
    const beamGeometry = new CylinderGeometry(1, 1, 1, 5);
    this.playerBeam = this.makeBeam(beamGeometry, 0x76f4ff);
    this.enemyBeam = this.makeBeam(beamGeometry, 0xff845c);
    const model = makeInterceptor();
    const markerTemplate = document.getElementById('duelMarkerTemplate');
    this.drones = Array.from({ length: DRONE_COUNT }, (_, index) => {
      const body = index === 0 ? model : model.clone();
      const marker = markerTemplate.content.firstElementChild.cloneNode(true);
      game.scene.add(body);
      markerTemplate.after(marker);
      return {
        id: index + 1, body, position: body.position, marker,
        markerLabel: marker.querySelector('.duel-marker-label'),
        hitLabel: marker.querySelector('.duel-hit-damage'),
        effects: new DuelImpactEffects(game.scene), hitTime: 0,
        hullPips: marker.querySelectorAll('.duel-marker-hull i'),
        velocity: new Vector3(), relative: new Vector3(), orbitSide: index % 2 === 0 ? 1 : -1,
        pursuit: this.pursuit.createState()
      };
    });
    this.hostiles = [];
    this.panel = document.getElementById('duelPanel');
    this.status = document.getElementById('duelStatus');
    this.hint = document.getElementById('duelHint');
    this.target = document.getElementById('duelTarget');
    this.aim = document.getElementById('duelAim');
    this.weapon = document.getElementById('duelWeapon');
    this.weaponState = document.getElementById('duelWeaponState');
    this.chargeBar = document.querySelector('#duelCharge i');
    this.attackMeter = document.getElementById('duelAttackTimer');
    this.attackBar = this.attackMeter.querySelector('i');
    this.escapeMeter = document.getElementById('duelEscape');
    this.escapeLabel = this.escapeMeter.querySelector('strong');
    this.escapeBar = this.escapeMeter.querySelector('i');
    this.reticle = document.getElementById('duelReticle');
    this.audio = new DuelAudio(game);

    this.forward = new Vector3();
    this.shotDirection = new Vector3();
    this.direction = new Vector3();
    this.origin = new Vector3();
    this.destination = new Vector3();
    this.attackAim = new Vector3();
    this.cameraPoint = new Vector3();
    this.reticlePosition = new Vector3();
    this.active = false;
  }

  makeBeam(geometry, color) {
    const mesh = new Mesh(geometry, new MeshBasicMaterial({
      color, transparent: true, depthWrite: false, toneMapped: false
    }));
    mesh.visible = false;
    this.game.scene.add(mesh);
    return { mesh, remaining: 0, duration: 0.15 };
  }

  handleShortcut(controller) {
    if (!controller.enabled || !controller.key_pressed_h) return;
    if (this.active) {
      this.finish('cancelled');
      return;
    }
    if (this.game.courier.isActive() || this.game.sideContracts.active) {
      this.map.showToast('>> TERMINE O CONTRATO ATIVO PARA TESTAR O DUELO <<');
      return;
    }

    const { x, y, z } = this.player.body.position;
    if (Math.hypot(x - this.arena.x, z - this.arena.z) > 105 || y < 30 || y > 85) {
      this.map.setCustomWaypoint(this.arena.x, this.arena.z, ARENA_LABEL, ARENA_COLOR);
      this.map.selectRoute('custom');
      this.arenaPin = this.map.customWaypoint;
      this.map.showToast('>> VIOLET: SIGA O GPS, VOE ENTRE 30 E 85 M E APERTE H <<');
      return;
    }
    if (this.player.hull <= 15) {
      this.map.showToast('>> REPARE O CASCO ANTES DE INICIAR O DUELO <<');
      return;
    }
    if (!this.findSpawns()) {
      this.map.showToast('>> DRONES SEM ACESSO · SIGA ATÉ O CENTRO DA AVENIDA E TENTE H <<');
      return;
    }
    this.start();
  }

  findSpawns() {
    for (const drone of this.drones) {
      const first = drone.id === 1;
      if (this.placeDrone(drone, first ? 84 : 118, first ? 0 : 0.35, drone.id - 1)) continue;
      // If a building blocks the offset approach, try the same avenue closer in.
      if (!first && this.placeDrone(drone, 52, 0, drone.id - 1)) continue;
      return false;
    }
    return true;
  }

  placeDrone(drone, range, lateralAngle, altitudeOffset) {
    const player = this.player.body.position;
    for (const offset of SPAWN_ANGLES) {
      const yaw = this.player.car_dir + offset + lateralAngle;
      drone.position.set(player.x - Math.sin(yaw) * range, player.y + 2 + altitudeOffset * 3,
        player.z - Math.cos(yaw) * range);
      if (this.game.collider.intersectsSphere(drone.position, 5) || !this.pursuit.hasLine(player, drone.position)) continue;
      drone.body.rotation.y = Math.atan2(player.x - drone.position.x, player.z - drone.position.z);
      return true;
    }
    return false;
  }

  start() {
    if (this.arenaPin && this.map.customWaypoint === this.arenaPin) this.map.clearCustomWaypoint();
    this.arenaPin = null;
    this.game.cityReactivity.closeDockMenu();
    this.player.disengageAutopilotAndHover();
    this.active = true;
    this.tuning = this.player.vehicle.combat;
    this.hostiles.push(...this.drones);
    for (const drone of this.hostiles) {
      drone.body.visible = true;
      drone.hull = ENEMY_HULL;
      drone.effects.clear();
      drone.hitTime = 0;
      this.updateEnemyHullIndicator(drone);
      drone.velocity.set(0, 0, 0);
      drone.attackDelay = 2.6 + (drone.id - 1) * 0.8;
      drone.courseYaw = drone.body.rotation.y;
      this.pursuit.reset(drone, this.player.body.position);
    }
    this.cooldown = 0;
    this.attacker = null;
    this.windup = 0;
    this.attackGap = 0;
    this.escapeProgress = 0;
    this.escaping = false;
    this.feedback = '';
    this.feedbackTime = 0;
    this.damageCueTime = 0;
    this.hitCueTime = 0;
    this.lockedTarget = null;
  }

  flash(beam, from, to, width) {
    const direction = this.direction.subVectors(to, from);
    const length = direction.length();
    if (length < 0.01) return;
    beam.mesh.position.copy(from).lerp(to, 0.5);
    beam.mesh.quaternion.setFromUnitVectors(UP, direction.divideScalar(length));
    beam.mesh.scale.set(width, length, width);
    beam.remaining = beam.duration;
    beam.mesh.material.opacity = 0.9;
    beam.mesh.visible = true;
  }

  fadeBeam(beam, dt) {
    beam.remaining = Math.max(0, beam.remaining - dt);
    beam.mesh.visible = beam.remaining > 0;
    beam.mesh.material.opacity = 0.9 * beam.remaining / beam.duration;
  }

  shoot(target) {
    this.cooldown = this.tuning.recharge;
    this.audio.play('pulse');
    this.origin.copy(this.player.body.position);
    if (!this.firstPerson) this.origin.addScaledVector(this.forward, 3.6);
    const hit = target && this.pursuit.hasLine(this.origin, target.position);
    if (hit) {
      this.shotDirection.subVectors(target.position, this.origin);
      const distance = this.shotDirection.length();
      this.shotDirection.normalize();
      this.destination.copy(target.position);
      if (distance > 2) this.destination.addScaledVector(this.shotDirection, -1.8);
    } else {
      this.shotDirection.copy(this.forward);
      const wall = this.game.collider.raycastFirst(this.origin, this.shotDirection, this.tuning.range);
      this.destination.copy(this.origin).addScaledVector(this.shotDirection, wall?.distance ?? this.tuning.range);
    }
    if (this.firstPerson) {
      const muzzleOffset = Math.min(3.6, this.origin.distanceTo(this.destination) * 0.5);
      this.origin.addScaledVector(this.shotDirection, muzzleOffset);
    }
    this.flash(this.playerBeam, this.origin, this.destination, 0.15);
    if (hit) {
      target.hull = Math.max(0, target.hull - PULSE_DAMAGE);
      this.updateEnemyHullIndicator(target);
      const destroyed = target.hull === 0;
      const impactPosition = destroyed ? target.body.position : this.destination;
      const light = this.game.settings.renderScaling <= 0.75;
      const impactDirection = this.firstPerson ? this.shotDirection : this.forward;
      target.effects.burst(impactPosition, target.velocity, impactDirection, destroyed, light);
      this.audio.play(destroyed ? 'explosion' : 'impact', target.distance);
      this.hitCueTime = 0.22;
      if (destroyed) {
        target.body.visible = false;
        target.marker.hidden = true;
        this.hostiles.splice(this.hostiles.indexOf(target), 1);
        if (this.attacker === target) {
          this.attacker = null;
          this.windup = 0;
          this.attackGap = ATTACK_GAP;
        }
        this.message(`DRONE ${target.id} DESATIVADO`);
      } else {
        target.hitTime = HIT_FEEDBACK_TIME;
        setText(target.hitLabel, `−${PULSE_DAMAGE}`);
        this.message(`DRONE ${target.id} · −${PULSE_DAMAGE} CASCO`);
      }
    } else {
      this.message('PULSO SEM ACERTO');
    }
  }

  updateEnemyAttack(dt) {
    for (const drone of this.hostiles) drone.attackDelay -= dt;
    this.attackGap = Math.max(0, this.attackGap - dt);
    if (this.attacker) {
      this.windup = Math.max(0, this.windup - dt);
      if (this.windup > 0) return;

      const attacker = this.attacker;
      const playerPosition = this.player.body.position;
      const enemyPosition = attacker.position;
      this.audio.play('enemyPulse');
      this.destination.copy(attacker.relative).negate().normalize();
      const aligned = this.attackAim.dot(this.destination) > 0.988;
      const hit = attacker.distance <= ENEMY_RANGE && aligned && this.pursuit.hasLine(enemyPosition, playerPosition);
      if (hit) {
        this.destination.copy(playerPosition);
        const damage = Math.min(this.player.hull, this.tuning.hitDamage);
        this.player.applyCombatDamage(damage);
        this.audio.play('damage');
        this.damageCueTime = 0.4;
        this.message(`CASCO ATINGIDO · −${Math.ceil(damage)}`);
      } else {
        const wall = this.game.collider.raycastFirst(enemyPosition, this.attackAim, ENEMY_RANGE);
        this.destination.copy(enemyPosition).addScaledVector(this.attackAim, wall?.distance ?? ENEMY_RANGE);
        this.message('DISPARO EVITADO');
      }
      this.flash(this.enemyBeam, enemyPosition, this.destination, 0.22);
      attacker.attackDelay = 2.2;
      this.attacker = null;
      this.attackGap = ATTACK_GAP;
    } else if (this.attackGap === 0) {
      const next = this.hostiles.find(drone => drone.attackDelay <= 0 &&
        drone.distance <= ENEMY_RANGE && drone.lineOfSight);
      if (!next) return;
      this.attacker = next;
      this.attackAim.copy(next.relative).negate().normalize();
      this.windup = WINDUP;
      this.audio.play('charge');
    }
  }

  updateEnemyHullIndicator(drone) {
    const remaining = Math.ceil(drone.hull / PULSE_DAMAGE);
    drone.hullPips.forEach((pip, index) => pip.classList.toggle('duel-pip-spent', index >= remaining));
  }

  message(text) {
    this.feedback = text;
    this.feedbackTime = 0.85;
  }

  finish(result) {
    this.active = false;
    for (const drone of this.drones) {
      drone.body.visible = false;
      drone.marker.hidden = true;
    }
    this.hostiles.length = 0;
    this.panel.hidden = true;
    if (result !== 'disabled') {
      this.playerBeam.remaining = 0;
      this.playerBeam.mesh.visible = false;
    }
    this.enemyBeam.remaining = 0;
    this.enemyBeam.mesh.visible = false;

    if (result === 'defeat') this.game.cityReactivity.restoreCheckpoint();
    const messages = {
      disabled: 'DRONES DESATIVADOS',
      escaped: 'PERSEGUIÇÃO DESPISTADA',
      cancelled: 'DUELO ENCERRADO',
      defeat: 'SPINNER INCAPACITADO · RETORNO À CÁPSULA'
    };
    this.map.showToast(`>> ${messages[result]} <<`);
  }

  update(delta, controller) {
    const dt = Math.min(delta, 0.05);
    if (controller.enabled) {
      if (this.playerBeam.remaining > 0) this.fadeBeam(this.playerBeam, dt);
      for (const drone of this.drones) {
        drone.effects.advance(dt, this.player.camera);
        drone.hitTime = Math.max(0, drone.hitTime - dt);
      }
    }

    const visible = this.active && controller.enabled;
    this.firstPerson = this.player.cameraMode === 'first';
    this.freeLook = this.firstPerson && this.player.freeLook;
    if (this.firstPerson) {
      this.player.getNoseDirection(this.forward);
    } else {
      this.forward.set(Math.sin(this.player.car_dir), 0, Math.cos(this.player.car_dir));
    }
    this.panel.hidden = !visible;
    if (!visible) {
      for (const drone of this.hostiles) drone.marker.hidden = true;
      if (controller.enabled && this.firstPerson && !this.game.cityReactivity.isMenuOpen()) {
        this.renderReticle(false, false, true);
      } else {
        this.reticle.hidden = true;
      }
      return;
    }

    this.fadeBeam(this.enemyBeam, dt);
    this.feedbackTime -= dt;
    this.damageCueTime -= dt;
    this.hitCueTime -= dt;
    this.cooldown = Math.max(0, this.cooldown - dt);

    if (this.player.hull <= 0) return this.finish('defeat');
    const player = this.player.body.position;
    const escapeRange = this.escapeProgress > 0 ? ESCAPE_KEEP_RANGE : ESCAPE_START_RANGE;
    this.escaping = true;
    this.nearest = null;
    const previousTarget = this.lockedTarget;
    this.lockedTarget = null;
    const range = this.tuning.range;
    const minimumAlignment = this.firstPerson ? COCKPIT_ALIGNMENT : CHASE_ALIGNMENT;
    const switchMargin = this.firstPerson ? 0.001 : 0.025;
    let bestAlignment = minimumAlignment;
    for (const drone of this.hostiles) {
      this.pursuit.update(drone, player, this.hostiles, dt, range + 12, ESCAPE_KEEP_RANGE);
      drone.relative.subVectors(drone.position, player);
      drone.distance = drone.relative.length();
      if (!this.nearest || drone.distance < this.nearest.distance) this.nearest = drone;
      if (!drone.inCover || drone.distance < escapeRange) this.escaping = false;
      if (!this.freeLook && drone.lineOfSight && drone.distance > 0 && drone.distance <= range) {
        const alignment = this.forward.dot(drone.relative) / drone.distance;
        const score = alignment + (drone === previousTarget ? switchMargin : 0);
        if (alignment >= minimumAlignment && score >= bestAlignment) {
          bestAlignment = score;
          this.lockedTarget = drone;
        }
      }
    }

    const escapeDelta = this.escaping ? dt : -dt * ESCAPE_DECAY_RATE;
    this.escapeProgress = Math.max(0, this.escapeProgress + escapeDelta);
    if (this.escapeProgress >= ESCAPE_TIME) return this.finish('escaped');

    if (!this.freeLook && controller.mb_left_pressed && this.cooldown === 0) this.shoot(this.lockedTarget);
    if (this.hostiles.length === 0) return this.finish('disabled');
    if (this.lockedTarget?.hull === 0) this.lockedTarget = null;
    if (this.nearest.hull === 0) this.nearest = this.hostiles[0];

    this.updateEnemyAttack(dt);
    if (this.player.hull <= 0) return this.finish('defeat');
    this.renderHud();
  }

  renderHud() {
    const aimed = this.lockedTarget !== null;
    const focus = this.lockedTarget || this.nearest;
    const { distance, relative } = focus;
    const direction = directionLabel(relative, this.player.car_dir);

    const threat = this.windup > 0;
    this.panel.classList.toggle('duel-threat', threat);
    const ready = !this.freeLook && this.cooldown === 0;
    this.aim.classList.toggle('duel-locked', aimed);
    this.weapon.classList.toggle('duel-ready', ready);
    this.panel.classList.toggle('duel-damage', this.damageCueTime > 0);
    this.chargeBar.style.transform = `scaleX(${1 - this.cooldown / this.tuning.recharge})`;
    const aimLabel = this.freeLook ? 'OLHAR LIVRE' : aimed ? 'ALVO EM MIRA'
      : distance > this.tuning.range ? 'FORA DO ALCANCE' : !focus.lineOfSight ? 'ALVO ENCOBERTO' : 'ALINHE A PROA';
    setText(this.aim, aimLabel);
    setText(this.weaponState, this.freeLook ? 'EM ESPERA' : ready ? (aimed ? 'ATIRAR' : 'PULSO PRONTO') : 'RECARREGANDO');
    setText(this.hint, this.firstPerson ? '[SEGURE ALT] OLHAR LIVRE · [H] ENCERRAR' : '[H] ENCERRAR');
    setText(this.target, `${this.hostiles.length}/${DRONE_COUNT} DRONES · #${focus.id} · ${Math.round(distance)} M · ${direction}`);
    this.attackMeter.hidden = !threat;
    if (threat) {
      const attackerDirection = directionLabel(this.attacker.relative, this.player.car_dir);
      setText(this.status, `#${this.attacker.id} · ${attackerDirection} · ATAQUE EM ${this.windup.toFixed(1)} S`);
      this.attackBar.style.transform = `scaleX(${1 - this.windup / WINDUP})`;
    } else if (this.feedbackTime > 0) {
      setText(this.status, this.feedback);
    } else {
      setText(this.status, this.hostiles.some(drone => drone.pursuit.tracking)
        ? 'DRONES EM PERSEGUIÇÃO' : 'CONTATO PERDIDO · DRONES EM BUSCA');
    }
    const escapingStarted = this.escapeProgress > 0;
    const allCovered = this.hostiles.every(drone => drone.inCover);
    this.escapeMeter.hidden = !escapingStarted && !allCovered;
    if (!this.escapeMeter.hidden) {
      const requiredRange = escapingStarted ? ESCAPE_KEEP_RANGE : ESCAPE_START_RANGE;
      const tooClose = this.nearest.distance < requiredRange;
      this.escapeMeter.classList.toggle('duel-escape-losing', escapingStarted && !this.escaping);
      this.escapeBar.style.transform = `scaleX(${this.escapeProgress / ESCAPE_TIME})`;
      setText(this.escapeLabel, this.escaping
        ? `DESPISTANDO · ${Math.max(0, ESCAPE_TIME - this.escapeProgress).toFixed(1)} S`
        : tooClose ? `ABRA ${requiredRange} M DE DISTÂNCIA` : 'RECUPERE A COBERTURA');
    }

    const camera = this.player.camera;
    this.renderReticle(aimed, this.hitCueTime > 0, false);
    for (const drone of this.hostiles) {
      if (!drone.lineOfSight) {
        drone.marker.hidden = true;
        continue;
      }
      this.placeHudMarker(drone.marker, drone.position, camera);
      const locked = drone === this.lockedTarget;
      drone.marker.classList.toggle('duel-locked', locked);
      drone.marker.classList.toggle('duel-attacking', drone === this.attacker);
      setText(drone.markerLabel, locked ? `#${drone.id} EM MIRA` : `DRONE ${drone.id}`);
      drone.hitLabel.hidden = drone.hitTime <= 0;
      if (drone.hitTime > 0) {
        const remaining = drone.hitTime / HIT_FEEDBACK_TIME;
        drone.hitLabel.style.opacity = Math.min(1, remaining * 2);
        drone.hitLabel.style.transform = `translateY(${-18 * (1 - remaining)}px)`;
      }
    }
  }

  renderReticle(locked, hit, cruise) {
    const camera = this.player.camera;
    camera.updateMatrixWorld();
    if (this.freeLook) {
      this.reticle.hidden = true;
      return;
    }
    this.reticlePosition.copy(this.player.body.position).addScaledVector(this.forward, 100);
    this.placeHudMarker(this.reticle, this.reticlePosition, camera);
    this.reticle.classList.toggle('duel-locked', locked);
    this.reticle.classList.toggle('duel-hit-confirmed', hit);
    this.reticle.classList.toggle('cruise-reticle', cruise);
  }

  placeHudMarker(element, position, camera) {
    if (this.cameraPoint.copy(position).applyMatrix4(camera.matrixWorldInverse).z >= 0) {
      element.hidden = true;
      return;
    }
    this.cameraPoint.copy(position).project(camera);
    const { x, y, z } = this.cameraPoint;
    element.hidden = Math.abs(x) > 0.93 || Math.abs(y) > 0.88 || z > 1;
    if (!element.hidden) {
      element.style.left = `${50 + 50 * x}%`;
      element.style.top = `${50 - 50 * y}%`;
    }
  }
}
