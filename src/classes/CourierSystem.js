import { DEFAULT_LOCALE, getStoryLocale } from '../data/story_ep01.js';
import { CITY_HALF_BLOCKS } from '../data/districts.js';

class CourierSystem {

  constructor(params) {
    this.progress = params.progress;
    this.mapSystem = params.mapSystem;
    this.dialogue = params.dialogue;
    this.weather = params.weather;
    this.player = params.player;
    this.locale = params.locale || DEFAULT_LOCALE;

    this.story = getStoryLocale(this.locale);

    // State: 'idle' | 'pickup' | 'dropoff' | 'debrief' | 'ending' | 'completed'
    this.state = 'idle';
    this.contractIndex = 0;
    this.completedCount = 0;
    this.ending = null;

    this.enRouteTriggered = false;
    this.dropoffStartDist = 0;
    this.pendingIntroLines = null;
    this.pendingDialogueComplete = null;

    // Airspace ceiling during courier shift (85m keeps player deep inside neon canyons between all buildings)
    this.courierMaxAltitude = 85;
    this.freeMaxAltitude = 800;

    // DOM elements
    this.hudEl = document.getElementById('missionHud');
    this.titleEl = document.getElementById('missionTitle');
    this.objectiveEl = document.getElementById('missionObjective');
    this.gpsArrowEl = document.getElementById('missionGpsArrow');
    this.gpsTextEl = document.getElementById('missionGpsText');
    this.ceilingEl = document.getElementById('missionCeiling');
    this.creditsEl = document.getElementById('missionCredits');
    this.promptEl = document.getElementById('missionPrompt');

    // Hook into MapSystem waypoint arrival & Dialogue choices
    if (this.mapSystem) {
      this.mapSystem.onWaypointReached = () => this.onMissionPointReached();
    }
    if (this.dialogue) {
      this.dialogue.onChoiceSelected = (choice) => this.onDialogueChoice(choice);
    }

    this.renderIdleHud();
  }

  get credits() {
    return this.progress.data.credits;
  }

  saveEpisode(changes = {}, reward = 0) {
    const waypoint = this.mapSystem.missionWaypoint;
    this.progress.commit({
      ...changes,
      episode: {
        state: this.state,
        contractIndex: this.contractIndex,
        ending: this.ending,
        dropoffStartDist: this.dropoffStartDist,
        waypoint: waypoint ? { x: waypoint.x, z: waypoint.z } : null
      }
    }, reward);
  }

  restoreEpisode() {
    const saved = this.progress.data.episode;
    const contract = this.story.contracts[saved.contractIndex];
    this.contractIndex = saved.contractIndex;
    this.state = saved.state;
    this.ending = saved.ending;
    this.dropoffStartDist = saved.dropoffStartDist;
    this.completedCount = saved.contractIndex + Number(['debrief', 'ending', 'completed'].includes(saved.state));

    if (this.state === 'completed' || (this.state === 'ending' && this.ending)) {
      this.finishEpisode();
      return;
    }

    this.player.maxAltitude = this.courierMaxAltitude;
    this.player.autoaltitude = false;
    if (this.state === 'debrief') {
      this.startContract(this.contractIndex + 1, true);
      return;
    }

    if (contract.weather) this.weather?.nudgeWeather(contract.weather);
    if (this.state === 'ending') {
      this.pendingIntroLines = contract.onDropoff;
      this.pendingDialogueComplete = () => this.finishEpisode();
    } else {
      const pickup = this.state === 'pickup';
      this.mapSystem.setMissionWaypoint(saved.waypoint.x, saved.waypoint.z,
        pickup ? this.story.ui.pickupObjective : this.story.ui.dropoffObjective,
        pickup ? 0xffaa33 : 0x00ff95);
    }
    this.updateHud();
  }

  setLocale(locale) {
    this.locale = locale;
    this.story = getStoryLocale(this.locale);
    if (this.dialogue) this.dialogue.setLocale(locale);
  }

  setHudVisible(visible) {
    if (this.hudEl) {
      this.hudEl.style.display = visible ? 'flex' : 'none';
    }
  }

  isActive() {
    return this.state === 'pickup' || this.state === 'dropoff' || this.state === 'debrief' || this.state === 'ending';
  }

  startEpisode(options = {}) {
    if (this.isActive()) return;

    const newTurn = this.state === 'completed';
    const keepAutopilot = !!options.keepAutopilot;
    const deferIntro = !!options.deferIntro;

    this.story = getStoryLocale(this.locale);
    this.contractIndex = 0;
    this.completedCount = 0;
    this.ending = null;

    // Engage airspace ceiling (85m) so player flies inside the neon street canyons
    if (this.player) {
      this.player.maxAltitude = this.courierMaxAltitude;
      this.player.autoaltitude = false;
      // Start smoothly inside the canyon on auto-launch
      if (this.player.body.position.y > this.courierMaxAltitude) {
        this.player.body.position.y = 62;
      }
      if (!keepAutopilot && this.player.autopilot) {
        this.player.autopilot = false;
        this.player.car_dir_to = this.player.car_dir;
        this.player.car_pitch_to = 0;
      }
    }

    const turn = newTurn ? { earned: 0, spent: 0, turnSignals: 0 } : {};
    this.startContract(0, deferIntro, turn);
  }

  flushPendingIntro() {
    if (this.pendingIntroLines && this.dialogue) {
      const lines = this.pendingIntroLines;
      this.pendingIntroLines = null;
      this.dialogue.enqueue(lines, this.pendingDialogueComplete);
      this.pendingDialogueComplete = null;
    }
  }

  // Pick a guaranteed road-intersection coordinate at ~targetDist requiring real avenue turns
  pickAvenueDestination(originX, originZ, targetDist) {
    const start = this.mapSystem.worldToIntersection(originX, originZ);
    const totalBlocks = Math.max(8, Math.round(targetDist / this.mapSystem.cellSize));

    // Guarantee at least 35%-65% of blocks on BOTH X and Z axes so player cannot just fly straight
    const minAxis = Math.max(3, Math.floor(totalBlocks * 0.35));
    const maxAxis = Math.max(minAxis + 1, Math.floor(totalBlocks * 0.65));
    const dxBlocks = minAxis + Math.floor(Math.random() * (maxAxis - minAxis + 1));
    const dzBlocks = Math.max(3, totalBlocks - dxBlocks);

    // Guarantee destination stays strictly inside the 6km x 6km finite city AND outside Megabuildings
    const maxIdx = CITY_HALF_BLOCKS - 2;
    const signX = (start.ix > maxIdx - 6) ? -1 : ((start.ix < -maxIdx + 6) ? 1 : (Math.random() < 0.5 ? 1 : -1));
    const signZ = (start.iz > maxIdx - 6) ? -1 : ((start.iz < -maxIdx + 6) ? 1 : (Math.random() < 0.5 ? 1 : -1));

    let goalIx = Math.max(-maxIdx, Math.min(maxIdx, start.ix + dxBlocks * signX));
    let goalIz = Math.max(-maxIdx, Math.min(maxIdx, start.iz + dzBlocks * signZ));
    let guard = 0;
    while (this.mapSystem.isIntersectionBlockedByMega(goalIx, goalIz) && guard < 6) {
      goalIx = Math.max(-maxIdx, Math.min(maxIdx, goalIx + signX));
      goalIz = Math.max(-maxIdx, Math.min(maxIdx, goalIz + signZ));
      guard++;
    }

    return this.mapSystem.intersectionToWorld(goalIx, goalIz);
  }

  startContract(index, deferIntro = false, changes = {}) {
    const contract = this.story.contracts[index];
    if (!contract) {
      this.finishEpisode();
      return;
    }

    this.contractIndex = index;
    this.state = 'pickup';
    this.enRouteTriggered = false;

    // Smoothly nudge atmospheric weather for the contract (no hard jumps)
    if (contract.weather && this.weather) {
      this.weather.nudgeWeather(contract.weather);
    }

    // Place Pickup beacon (Amber) on a clear avenue intersection
    const pos = this.player.body.position;
    const dest = this.pickAvenueDestination(pos.x, pos.z, contract.pickupDist);
    this.mapSystem.setMissionWaypoint(dest.x, dest.z, this.story.ui.pickupObjective, 0xffaa33);

    this.saveEpisode(changes);
    this.mapSystem.showToast(contract.title);
    this.playChime(true);

    // Trigger intro comms (or defer until first user click unlocks Web Audio)
    if (this.dialogue && contract.intro) {
      if (deferIntro) {
        this.pendingIntroLines = contract.intro;
      } else {
        this.dialogue.enqueue(contract.intro);
      }
    }

    this.updateHud();
  }

  onMissionPointReached() {
    const contract = this.story.contracts[this.contractIndex];
    if (!contract || !['pickup', 'dropoff'].includes(this.state)) return;

    // Stop autopilot and hand control back to player in Manual hover mode on every objective arrival
    if (this.player && typeof this.player.disengageAutopilotAndHover === 'function') {
      this.player.disengageAutopilotAndHover();
    }

    this.playChime(true);

    if (this.state === 'pickup') {
      this.state = 'dropoff';
      this.enRouteTriggered = false;

      const pos = this.player.body.position;
      const dest = this.pickAvenueDestination(pos.x, pos.z, contract.dropoffDist);
      this.dropoffStartDist = Math.hypot(dest.x - pos.x, dest.z - pos.z);
      this.mapSystem.setMissionWaypoint(dest.x, dest.z, this.story.ui.dropoffObjective, 0x00ff95);

      this.saveEpisode();
      this.mapSystem.showToast('>> ' + this.story.ui.dropoffObjective + ' <<');

      if (this.dialogue && contract.onPickup) {
        this.dialogue.enqueue(contract.onPickup);
      }
      this.updateHud();
    } else if (this.state === 'dropoff') {
      this.mapSystem.clearMissionWaypoint();
      this.completedCount++;

      const isLast = (this.contractIndex === this.story.contracts.length - 1);
      this.state = isLast ? 'ending' : 'debrief';
      this.saveEpisode({ commerceUnlocked: true }, contract.reward);

      if (this.dialogue && contract.onDropoff) {
        this.dialogue.enqueue(contract.onDropoff, () => {
          if (isLast) {
            this.finishEpisode();
          } else {
            this.startContract(this.contractIndex + 1);
          }
        });
      } else {
        if (isLast) this.finishEpisode();
        else this.startContract(this.contractIndex + 1);
      }
      this.updateHud();
    }
  }

  onDialogueChoice(choice) {
    if (this.state === 'ending' && choice.ending && !this.ending) {
      this.ending = choice.ending;
      this.saveEpisode({}, choice.bonusCredits || 0);
    }
    this.updateHud();
  }

  finishEpisode() {
    this.state = 'completed';
    this.saveEpisode();
    if (this.player) {
      this.player.maxAltitude = this.freeMaxAltitude;
    }

    const endingLabel = this.ending === 'rebel'
      ? this.story.ui.endingRebel
      : this.story.ui.endingCorp;

    this.mapSystem.showToast(`${this.story.ui.episodeCompleteTitle} | ${this.credits}₵`);
    this.renderCompletedHud(endingLabel);
  }

  playChime(up = true) {
    if (!this.player) return;
    const sound = up ? this.player.soundChimeUp : this.player.soundChimeDown;
    if (sound) {
      if (sound.isPlaying) sound.stop();
      sound.play();
    }
  }

  update(delta, controller) {
    // Press J to start (or restart after completion) Episode 01
    if (controller && controller.key_pressed_j) {
      if (this.state === 'idle' || this.state === 'completed') {
        this.startEpisode();
      }
    }

    // Trigger en-route banter halfway through drop-off leg
    if (this.state === 'dropoff' && !this.enRouteTriggered && this.mapSystem.missionWaypoint) {
      const dist = Math.hypot(
        this.mapSystem.missionWaypoint.x - this.player.body.position.x,
        this.mapSystem.missionWaypoint.z - this.player.body.position.z
      );
      if (this.dropoffStartDist > 0 && dist < this.dropoffStartDist * 0.62 && (!this.dialogue || !this.dialogue.isActive())) {
        this.enRouteTriggered = true;
        const contract = this.story.contracts[this.contractIndex];
        if (contract && contract.enRoute && this.dialogue) {
          this.dialogue.enqueue(contract.enRoute);
        }
      }
    }

    if (this.isActive()) {
      this.updateHud();
    }
  }

  renderIdleHud() {
    if (this.titleEl) this.titleEl.textContent = this.story.ui.episodeTitle;
    if (this.objectiveEl) this.objectiveEl.style.display = 'none';
    if (this.gpsArrowEl) this.gpsArrowEl.parentElement.style.display = 'none';
    if (this.ceilingEl) this.ceilingEl.style.display = 'none';
    if (this.creditsEl) this.creditsEl.textContent = `${this.story.ui.creditsLabel}: ${this.credits}₵`;
    if (this.promptEl) {
      this.promptEl.style.display = 'block';
      this.promptEl.textContent = this.story.ui.startPrompt;
    }
  }

  renderCompletedHud(endingLabel) {
    if (this.titleEl) this.titleEl.textContent = this.story.ui.episodeCompleteTitle;
    if (this.objectiveEl) {
      this.objectiveEl.style.display = 'block';
      this.objectiveEl.textContent = endingLabel;
      this.objectiveEl.className = 'mission-obj c3';
    }
    if (this.gpsArrowEl) this.gpsArrowEl.parentElement.style.display = 'none';
    if (this.ceilingEl) this.ceilingEl.style.display = 'none';
    if (this.creditsEl) this.creditsEl.textContent = `${this.story.ui.creditsLabel}: ${this.credits}₵`;
    if (this.promptEl) {
      this.promptEl.style.display = 'block';
      this.promptEl.textContent = '[J] JOGAR NOVAMENTE';
    }
  }

  updateCreditsHud() {
    if (this.creditsEl) {
      const label = `${this.story.ui.creditsLabel}: ${this.credits}₵`;
      if (this.creditsEl.textContent !== label) this.creditsEl.textContent = label;
    }
  }

  updateHud() {
    const contract = this.story.contracts[this.contractIndex];
    if (!contract) return;

    if (this.promptEl) this.promptEl.style.display = 'none';
    if (this.titleEl) this.titleEl.textContent = contract.title;
    if (this.ceilingEl) {
      this.ceilingEl.style.display = 'inline-block';
      this.ceilingEl.textContent = this.story.ui.airspaceCeiling;
    }
    this.updateCreditsHud();

    if (this.objectiveEl && !this.mapSystem.missionWaypoint) this.objectiveEl.style.display = 'none';
    if (this.objectiveEl && this.mapSystem.missionWaypoint) {
      const dist = Math.round(Math.hypot(
        this.mapSystem.missionWaypoint.x - this.player.body.position.x,
        this.mapSystem.missionWaypoint.z - this.player.body.position.z
      ));
      const label = this.state === 'pickup'
        ? this.story.ui.pickupObjective
        : this.story.ui.dropoffObjective;
      this.objectiveEl.style.display = 'block';
      this.objectiveEl.textContent = `${label} · ${dist}M`;
      this.objectiveEl.className = this.state === 'pickup' ? 'mission-obj obj-pickup' : 'mission-obj obj-dropoff';
    }

    // GPS Turn-by-turn indicator
    if (this.gpsArrowEl && this.gpsTextEl) {
      const turn = this.mapSystem.getNextTurnInfo();
      if (turn) {
        this.gpsArrowEl.parentElement.style.display = 'flex';
        const ui = this.story.ui;
        let arrow = '↑';
        let label = ui.gpsStraight;

        if (turn.action === 'LEFT') { arrow = '↰'; label = ui.gpsLeft; }
        else if (turn.action === 'RIGHT') { arrow = '↱'; label = ui.gpsRight; }
        else if (turn.action === 'TURN_AROUND') { arrow = '↺'; label = ui.gpsTurnAround; }
        else if (turn.action === 'ARRIVING') { arrow = '◎'; label = ui.gpsArriving; }

        this.gpsArrowEl.textContent = arrow;
        this.gpsTextEl.textContent = `${label} (${turn.dist}M)`;
      } else {
        this.gpsArrowEl.parentElement.style.display = 'none';
      }
    }
  }

}

export { CourierSystem };
